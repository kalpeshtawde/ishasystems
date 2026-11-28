#!/usr/bin/env python3
"""
Enrich the Atlanta's Best NDJSON leads with emails scraped from each business
website, using the `extract_emails` library.

Logic
-----
For every record in the input NDJSON:
  * If it already has an email (`email_canonical` is not null) -> written
    through unchanged.
  * If the email is null:
      - Look up `business.website`. If there is no website -> skip the record.
      - Run `extract_emails` against the website. The library returns a list of
        emails (possibly across several crawled pages).
      - If the list is empty -> skip the record.
      - Otherwise write ONE record per discovered email (the original record is
        duplicated, with `email_original` / `email_canonical` populated).

Output is written to a separate NDJSON file inside the scrapers folder.

Usage
-----
    python3 scrapers/enrich_emails.py \
        --in scrapers/atlantasbest_leads.ndjson \
        --out scrapers/atlantasbest_leads_emailed.ndjson \
        --delay 1
"""

import argparse
import copy
import json
import os
import re
import signal
import sys
import time
from datetime import datetime, timezone

import httpx
from extract_emails import DefaultWorker
from extract_emails.browsers import HttpxBrowser

# Silence the very chatty loguru output the library emits by default.
try:
    from loguru import logger
    logger.remove()
except Exception:  # noqa: BLE001 - logging is best-effort only
    pass


class TimeoutHttpxBrowser(HttpxBrowser):
    """HttpxBrowser with an explicit per-request timeout.

    The stock browser builds an httpx.Client without a timeout override, so a
    single slow/unresponsive website can hang the whole run. We rebuild the
    inner client with a hard timeout instead.
    """

    def __init__(self, headers=None, timeout=10.0):
        super().__init__(headers)
        self._timeout = timeout

    def start(self):
        super().start()
        # Replace the inner client with one bound to a hard timeout.
        try:
            self._sync_browser.client.__exit__(None, None, None)
        except Exception:  # noqa: BLE001 - best effort cleanup
            pass
        self._sync_browser.client = httpx.Client(
            headers=self.headers,
            follow_redirects=True,
            timeout=self._timeout,
        )
        self._sync_browser.client.__enter__()


def now_iso():
    """Current UTC time as Extended-JSON date."""
    return {"$date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")}


# Strict-ish email validation. Local part: letters/digits/._%+- ; domain with TLD.
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")

# Telemetry / asset / placeholder domains that should never count as a lead.
JUNK_DOMAINS = (
    "sentry.io",
    "sentry.wixpress.com",
    "sentry-next.wixpress.com",
    "wixpress.com",
    "example.com",
    "domain.com",
    "email.com",
    "sentry.local",
)

# Image/asset extensions sometimes mis-parsed as a local part (foo@2x.png, etc.)
ASSET_TLDS = ("png", "jpg", "jpeg", "gif", "webp", "svg", "css", "js")

# Social / aggregator hosts that won't expose a business email and are slow to
# crawl. When the "website" is one of these we skip extraction entirely.
SOCIAL_HOSTS = (
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "linkedin.com",
    "youtube.com",
    "tiktok.com",
    "yelp.com",
    "business.site",
    "google.com",
    "maps.google.com",
    "linktr.ee",
)


def is_social_url(url):
    """True if `url`'s host is a social/aggregator site we should not crawl."""
    if not url:
        return False
    host = re.sub(r"^https?://", "", url, flags=re.I).split("/", 1)[0].lower()
    host = host.split("@")[-1]  # drop any creds
    if host.startswith("www."):
        host = host[4:]
    return any(host == h or host.endswith("." + h) for h in SOCIAL_HOSTS)


def is_valid_business_email(email):
    """True if `email` looks like a real, contactable business address."""
    if not email:
        return False
    e = email.strip().strip("/").lower()
    if not EMAIL_RE.match(e):
        return False

    local, _, domain = e.partition("@")
    if domain in JUNK_DOMAINS:
        return False
    # Strip any *.wixpress.com / *.sentry.* telemetry hosts.
    if domain.endswith(".wixpress.com") or "sentry" in domain:
        return False
    if domain.rsplit(".", 1)[-1] in ASSET_TLDS:
        return False
    # 32-hex tracking tokens used as the local part (Wix/Sentry DSNs).
    if re.fullmatch(r"[0-9a-f]{32}", local):
        return False
    return True


def canonical_email(email):
    """Lowercase/trim an email for the canonical key (None if empty)."""
    if not email:
        return None
    e = email.strip().lower()
    return e or None


class TimeoutError(Exception):
    """Raised when a record-level timeout expires."""
    pass


def _timeout_handler(signum, frame):
    raise TimeoutError("Record-level timeout exceeded")


def extract_site_emails(url, timeout=10.0, depth=2, max_links=10, record_timeout=30.0):
    """Return a de-duplicated list of emails found on `url` (order preserved).

    `depth`/`max_links` cap the crawl so a single site can't fetch hundreds of
    pages, `timeout` bounds each HTTP request, and `record_timeout` bounds the
    entire crawl for this business.
    """
    found = []
    seen = set()

    # Set a hard record-level timeout (Unix/macOS only).
    old_handler = None
    if record_timeout > 0:
        old_handler = signal.signal(signal.SIGALRM, _timeout_handler)
        signal.alarm(int(record_timeout))

    try:
        with TimeoutHttpxBrowser(timeout=timeout) as browser:
            worker = DefaultWorker(url, browser, depth=depth,
                                   max_links_from_page=max_links)
            for page in worker.get_data():
                for email in (page.data or {}).get("email", []) or []:
                    clean = email.strip().strip("/")
                    if not is_valid_business_email(clean):
                        continue
                    key = clean.lower()
                    if key not in seen:
                        seen.add(key)
                        found.append(clean)
    except TimeoutError:
        # Record-level timeout hit — return whatever we have so far.
        pass
    finally:
        # Cancel the alarm and restore the old handler.
        if record_timeout > 0 and old_handler is not None:
            signal.alarm(0)
            signal.signal(signal.SIGALRM, old_handler)

    return found


def make_email_record(record, email, stamp):
    """Clone `record` and populate its email fields with `email`."""
    new = copy.deepcopy(record)
    new["email_original"] = email
    new["email_canonical"] = canonical_email(email)
    new["updated_at"] = stamp
    return new


def main():
    parser = argparse.ArgumentParser(
        description="Populate null email fields by scraping business websites."
    )
    parser.add_argument("--in", dest="infile", default="atlantasbest_leads.ndjson",
                        help="Input NDJSON file (default: atlantasbest_leads.ndjson)")
    parser.add_argument("--out", dest="outfile",
                        default="scrapers/atlantasbest_leads_emailed.ndjson",
                        help="Output NDJSON file (default: scrapers/atlantasbest_leads_emailed.ndjson)")
    parser.add_argument("--delay", type=float, default=1.0,
                        help="Seconds to wait between website fetches (politeness)")
    parser.add_argument("--limit", type=int, default=None,
                        help="Only process the first N input records (debugging)")
    parser.add_argument("--timeout", type=float, default=10.0,
                        help="Per-request HTTP timeout in seconds (default 10)")
    parser.add_argument("--depth", type=int, default=2,
                        help="Max crawl depth per website (default 2)")
    parser.add_argument("--max-links", type=int, default=10,
                        help="Max contact links followed per page (default 10)")
    parser.add_argument("--record-timeout", type=float, default=30.0,
                        help="Max seconds to spend crawling a single business (default 30)")
    args = parser.parse_args()

    if not os.path.exists(args.infile):
        print(f"Input file not found: {args.infile}", file=sys.stderr)
        sys.exit(1)

    os.makedirs(os.path.dirname(args.outfile) or ".", exist_ok=True)

    total = 0          # input records read
    passthrough = 0    # already had an email
    enriched = 0       # null-email records that yielded >=1 email
    new_records = 0    # email records written from enrichment
    skipped_no_site = 0
    skipped_no_email = 0
    errors = 0

    with open(args.infile, encoding="utf-8") as fin, \
            open(args.outfile, "w", encoding="utf-8") as fout:
        for line in fin:
            line = line.strip()
            if not line:
                continue
            if args.limit is not None and total >= args.limit:
                break
            total += 1

            record = json.loads(line)

            # Already has an email -> pass through unchanged.
            if record.get("email_canonical"):
                fout.write(json.dumps(record, ensure_ascii=False) + "\n")
                passthrough += 1
                continue

            website = (record.get("business") or {}).get("website")
            name = record.get("name")
            if not website:
                skipped_no_site += 1
                print(f"  [{total}] no website, skip: {name}", flush=True)
                continue

            if is_social_url(website):
                skipped_no_site += 1
                print(f"  [{total}] social URL, skip: {name} ({website})", flush=True)
                continue

            try:
                emails = extract_site_emails(
                    website, timeout=args.timeout,
                    depth=args.depth, max_links=args.max_links,
                    record_timeout=args.record_timeout,
                )
            except Exception as e:  # noqa: BLE001 - never let one site kill the run
                errors += 1
                print(f"  [{total}] ERROR {website}: {e}", file=sys.stderr, flush=True)
                emails = []

            if not emails:
                skipped_no_email += 1
                print(f"  [{total}] no email found, skip: {name} ({website})",
                      flush=True)
            else:
                stamp = now_iso()
                for email in emails:
                    fout.write(
                        json.dumps(make_email_record(record, email, stamp),
                                   ensure_ascii=False) + "\n"
                    )
                    new_records += 1
                enriched += 1
                print(f"  [{total}] {len(emails)} email(s) for {name}: "
                      f"{', '.join(emails)}", flush=True)
                fout.flush()

            time.sleep(args.delay)

    print("\nDone.")
    print(f"  Input records read         : {total}")
    print(f"  Passed through (had email) : {passthrough}")
    print(f"  Enriched (null -> emails)  : {enriched}")
    print(f"  New email records written  : {new_records}")
    print(f"  Skipped (no website)       : {skipped_no_site}")
    print(f"  Skipped (no email found)   : {skipped_no_email}")
    print(f"  Errors                     : {errors}")
    print(f"  Output                     : {args.outfile}")


if __name__ == "__main__":
    main()
