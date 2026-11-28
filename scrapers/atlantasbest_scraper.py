#!/usr/bin/env python3
"""
Scrape the Atlanta's Best business directory (https://atlantasbest.com/directory/)
and emit MongoDB-importable documents.

Each /directory/?page=N page embeds a
    <script id="boa-candidates-data" type="application/json">[...]</script>
block containing up to 12 business records. Pagination metadata lives in
    <script id="boa-pagination-data" type="application/json">{...}</script>

Output: newline-delimited Extended-JSON (one document per line), ready for:
    mongoimport --uri "<your-uri>" --db <db> --collection <collection> \
                --file atlantasbest_leads.ndjson

The document shape keeps the core "lead" fields consistent with the existing
lead collection and nests business-specific data under `business`.
"""

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone

import requests

BASE_URL = "https://atlantasbest.com/directory/"
DIRECTORY_DETAIL = "https://atlantasbest.com/directory/{slug}/"
SOURCE_SITE = "atlantasbest.com"

CANDIDATES_RE = re.compile(
    r'<script[^>]*id="boa-candidates-data"[^>]*>(.*?)</script>', re.S
)
PAGINATION_RE = re.compile(
    r'<script[^>]*id="boa-pagination-data"[^>]*>(.*?)</script>', re.S
)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml",
}


def now_iso():
    """Current UTC time as Extended-JSON date."""
    return {"$date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")}


def fetch_page(session, page, retries=3, backoff=2.0):
    """Fetch a single directory page's HTML, with simple retry/backoff."""
    url = f"{BASE_URL}?page={page}"
    last_err = None
    for attempt in range(1, retries + 1):
        try:
            resp = session.get(url, headers=HEADERS, timeout=20)
            resp.raise_for_status()
            return resp.text
        except Exception as e:  # noqa: BLE001 - we want to retry on anything
            last_err = e
            print(f"  [page {page}] attempt {attempt}/{retries} failed: {e}",
                  file=sys.stderr, flush=True)
            time.sleep(backoff * attempt)
    raise RuntimeError(f"Failed to fetch page {page}: {last_err}")


def extract_json(pattern, html):
    """Pull and parse a JSON <script> block by regex; return None if absent."""
    m = pattern.search(html)
    if not m:
        return None
    raw = m.group(1).strip()
    if not raw:
        return None
    return json.loads(raw)


def canonical_email(email):
    """Lowercase/trim an email for the canonical key (None if empty)."""
    if not email:
        return None
    e = email.strip().lower()
    return e or None


def first_location(biz):
    """Return the first usable location dict for a business, or {}."""
    locs = biz.get("locations") or []
    return locs[0] if locs else {}


def map_business(biz, created):
    """Map a raw directory record to our MongoDB lead document."""
    email = (biz.get("email") or "").strip()
    loc = first_location(biz)
    place = (loc.get("googlePlaceDetails") or {}).get("location") or {}

    categories = [c.get("name") for c in (biz.get("categories") or []) if c.get("name")]
    groups = biz.get("groups") or []

    # Core "lead" fields (kept consistent with the existing lead schema)
    doc = {
        "email_canonical": canonical_email(email),
        "email_original": email or None,
        "source_site": SOURCE_SITE,
        "name": biz.get("name"),
        "category": (groups[0] if groups else None),
        "sub_category": (categories[0] if categories else None),
        "cell_phone": None,
        "home_phone": None,
        "work_phone": biz.get("phone") or None,
        "phone": biz.get("phone") or None,
        "created_at": created,
        "updated_at": created,
        # Business-specific payload nested to avoid polluting core fields
        "business": {
            "directory_id": biz.get("id"),
            "candidate_id": biz.get("candidate_id"),
            "slug": biz.get("slug"),
            "directory_url": DIRECTORY_DETAIL.format(slug=biz.get("slug"))
            if biz.get("slug") else None,
            "description": biz.get("description") or None,
            "logo": biz.get("logo") or None,
            "website": biz.get("website") or None,
            "rating": biz.get("rating"),
            "review_count": biz.get("reviewCount"),
            "cities": biz.get("cities") or [],
            "categories": categories,
            "groups": groups,
            "address": {
                "street": loc.get("addressStreet"),
                "street2": loc.get("addressStreet2"),
                "city": loc.get("addressCity"),
                "region": loc.get("addressRegion"),
                "postal_code": loc.get("addressPostalCode"),
                "latitude": place.get("latitude"),
                "longitude": place.get("longitude"),
            },
            "socials": biz.get("socials") or {},
            "is_verified": biz.get("is_verified"),
            "claimed_status": biz.get("claimed_status"),
            "winner_years": biz.get("winner_years") or [],
            "finalist_years": biz.get("finalist_years") or [],
            "nominated_years": biz.get("nominated_years") or [],
            "api_updated_at": biz.get("api_updated_at"),
        },
    }
    return doc


def main():
    parser = argparse.ArgumentParser(description="Scrape Atlanta's Best directory.")
    parser.add_argument("--start", type=int, default=1, help="First page (default 1)")
    parser.add_argument("--end", type=int, default=None,
                        help="Last page (default: auto-detect from pagination)")
    parser.add_argument("--out", default="atlantasbest_leads.ndjson",
                        help="Output NDJSON file path")
    parser.add_argument("--delay", type=float, default=1.0,
                        help="Seconds to wait between pages (politeness)")
    parser.add_argument("--emails-only", action="store_true",
                        help="Only write records that have an email")
    args = parser.parse_args()

    session = requests.Session()

    # Determine the end page from page 1's pagination block if not specified.
    print(f"Fetching page {args.start} to detect pagination...", flush=True)
    html = fetch_page(session, args.start)
    pagination = extract_json(PAGINATION_RE, html) or {}
    total_pages = args.end or pagination.get("total_pages")
    total_items = pagination.get("total_items")
    if not total_pages:
        print("Could not detect total_pages; defaulting to 562.", file=sys.stderr)
        total_pages = 562
    print(f"Total items: {total_items}, total pages: {total_pages}", flush=True)

    seen_ids = set()
    written = 0
    skipped_no_email = 0

    with open(args.out, "w", encoding="utf-8") as fh:
        for page in range(args.start, total_pages + 1):
            if page != args.start:
                html = fetch_page(session, page)
            candidates = extract_json(CANDIDATES_RE, html) or []
            created = now_iso()

            page_written = 0
            for biz in candidates:
                bid = biz.get("candidate_id") or biz.get("id")
                if bid in seen_ids:
                    continue
                seen_ids.add(bid)

                doc = map_business(biz, created)
                if args.emails_only and not doc["email_canonical"]:
                    skipped_no_email += 1
                    continue

                fh.write(json.dumps(doc, ensure_ascii=False) + "\n")
                written += 1
                page_written += 1

            print(f"  page {page}/{total_pages}: {page_written} written "
                  f"(total {written})", flush=True)

            if page < total_pages:
                time.sleep(args.delay)

    print(f"\nDone. Wrote {written} documents to {args.out}", flush=True)
    if args.emails_only:
        print(f"Skipped {skipped_no_email} records without an email.", flush=True)
    print("\nImport with:")
    print(f'  mongoimport --uri "<your-uri>" --db <db> --collection <collection> '
          f'--file {args.out}')


if __name__ == "__main__":
    main()
