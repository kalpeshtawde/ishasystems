#!/usr/bin/env python3
"""Daily Near Insanity report.

Logs into the Near Insanity API, pulls /stats/, and emails a formatted report
through SMTP2GO. Designed to be run once a day from cron:

    # /etc/cron.d/nearinsanity-report  (runs 08:00 server time)
    0 8 * * * root cd /path/to/ishasystems && /usr/bin/python3 scripts/nearinsanity_daily_report.py >> /var/log/nearinsanity-report.log 2>&1

Requires: python3 + requests (apt install python3-requests).

Environment (read from .env in the repo root, or the process environment):
    NEARINSANITY_EMAIL      account used to log into the API
    NEARINSANITY_PASSWORD   its password
    SMTP2GO_API_KEY         SMTP2GO API key (HTTPS/443, no SMTP egress needed)
    EMAIL_FROM              sender address (default support@ishasystems.com)
    NEARINSANITY_REPORT_TO  recipient(s), comma separated
                            (default kalpeshtawde@outlook.com)
    NEARINSANITY_ADMIN_USERS  admin accounts excluded from the user total (default 1)

Usage:
    python3 scripts/nearinsanity_daily_report.py            # send the report
    python3 scripts/nearinsanity_daily_report.py --dry-run  # render only
    python3 scripts/nearinsanity_daily_report.py --to a@b.c # override recipient
"""

import argparse
import json
import os
import sys
from datetime import date, datetime, timezone

import requests

API_BASE = 'https://nearinsanity.com/api/v1'
SMTP2GO_ENDPOINT = 'https://api.smtp2go.com/v3/email/send'

DEFAULT_RECIPIENT = 'kalpeshtawde@outlook.com'
DEFAULT_SENDER = 'support@ishasystems.com'

# The API's `users` total includes the admin account(s), which are not real
# customers. Subtract them so the report only counts registered customers.
DEFAULT_ADMIN_USERS = 1

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_PATH = os.path.expanduser('~/.cache/ishasystems/nearinsanity-report.json')

# Order and wording of the headline numbers. Any key the API returns that is
# not listed here is still shown, in a secondary table, so new metrics appear
# on their own instead of being silently dropped.
METRICS = [
    ('users', 'Users', 'registered accounts'),
    ('subscriptions', 'Subscriptions', 'active'),
    ('gallery_images', 'Gallery images', 'uploaded'),
    ('published_gallery_images', 'Published images', 'live on the site'),
]

# Palette
INK = '#101828'
MUTED = '#667085'
BORDER = '#E4E7EC'
PAGE_BG = '#F2F4F7'
ACCENT = '#EA580C'
GOOD = '#0E9384'


def log(message):
    print(f'[{datetime.now(timezone.utc):%Y-%m-%d %H:%M:%SZ}] {message}', flush=True)


def load_env(path):
    """Read a .env file into a dict. Values already in the real environment
    win, so cron can override anything without editing the file."""
    env = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as handle:
            for line in handle:
                line = line.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                key, value = line.split('=', 1)
                env[key.strip()] = value.strip().strip('"').strip("'")
    env.update({k: v for k, v in os.environ.items() if k in env or k.startswith('NEARINSANITY_')})
    return env


def api_login(email, password):
    response = requests.post(
        f'{API_BASE}/auth/login/',
        json={'email': email, 'password': password},
        timeout=20,
    )
    if response.status_code != 200:
        raise RuntimeError(f'login failed: {response.status_code} {response.text[:200]}')
    token = response.json().get('token')
    if not token:
        raise RuntimeError('login succeeded but no token in response')
    return token


def fetch_stats(token):
    response = requests.get(
        f'{API_BASE}/stats/',
        headers={'Authorization': f'Token {token}'},
        timeout=20,
    )
    if response.status_code != 200:
        raise RuntimeError(f'stats failed: {response.status_code} {response.text[:200]}')
    return response.json()


def normalise_stats(stats, admin_users):
    """Drop the admin account(s) from the user total so the report only counts
    customers. Clamped at zero in case the admin has not been counted yet."""
    if admin_users <= 0 or not isinstance(stats.get('users'), int):
        return dict(stats)
    adjusted = dict(stats)
    adjusted['users'] = max(0, stats['users'] - admin_users)
    return adjusted


def read_state():
    try:
        with open(STATE_PATH, encoding='utf-8') as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return None


def write_state(stats):
    os.makedirs(os.path.dirname(STATE_PATH), exist_ok=True)
    with open(STATE_PATH, 'w', encoding='utf-8') as handle:
        json.dump({'date': date.today().isoformat(), 'stats': stats}, handle)


def number(value):
    if isinstance(value, bool):
        return 'Yes' if value else 'No'
    if isinstance(value, int):
        return f'{value:,}'
    if isinstance(value, float):
        return f'{value:,.2f}'
    return str(value)


def delta_html(current, previous):
    """Small green/red pill showing the change since the last report."""
    if previous is None or not isinstance(current, (int, float)) or not isinstance(previous, (int, float)):
        return ''
    change = current - previous
    if change == 0:
        return f'<span style="color:{MUTED};font-size:12px;">no change</span>'
    colour = GOOD if change > 0 else '#D92D20'
    arrow = '&#9650;' if change > 0 else '&#9660;'
    return (
        f'<span style="color:{colour};font-size:12px;font-weight:600;">'
        f'{arrow} {number(abs(change))} since last report</span>'
    )


def build_metrics(stats, previous):
    """Split the payload into headline cards plus a catch-all list."""
    cards, extras = [], []
    for key, label, hint in METRICS:
        if key in stats:
            cards.append({
                'key': key,
                'label': label,
                'hint': hint,
                'value': number(stats[key]),
                'delta': delta_html(stats[key], (previous or {}).get(key)),
            })
    known = {key for key, _, _ in METRICS}
    for key, value in stats.items():
        if key in known or isinstance(value, (dict, list)):
            continue
        extras.append((key.replace('_', ' ').capitalize(), number(value)))
    return cards, extras


def render_html(stats, previous, report_date):
    cards, extras = build_metrics(stats, previous)
    pretty_date = report_date.strftime('%A, %d %B %Y')

    cells = []
    for index, card in enumerate(cards):
        right_edge = 'padding-right:6px;' if index % 2 == 0 else 'padding-left:6px;'
        cells.append(f'''
              <td width="50%" valign="top" style="{right_edge}padding-bottom:12px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid {BORDER};border-radius:12px;">
                  <tr>
                    <td style="padding:18px 18px 16px;">
                      <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:{MUTED};font-weight:700;">{card['label']}</div>
                      <div style="font-size:34px;line-height:1.15;color:{INK};font-weight:700;margin-top:6px;">{card['value']}</div>
                      <div style="font-size:12px;color:{MUTED};margin-top:2px;">{card['hint']}</div>
                      <div style="margin-top:8px;">{card['delta']}</div>
                    </td>
                  </tr>
                </table>
              </td>''')

    rows = []
    for index in range(0, len(cells), 2):
        rows.append(f'<tr>{"".join(cells[index:index + 2])}</tr>')

    extras_html = ''
    if extras:
        body = ''.join(
            f'<tr><td style="padding:10px 0;border-bottom:1px solid {BORDER};color:{INK};font-size:14px;">{label}</td>'
            f'<td align="right" style="padding:10px 0;border-bottom:1px solid {BORDER};color:{INK};font-size:14px;font-weight:700;">{value}</td></tr>'
            for label, value in extras
        )
        extras_html = f'''
              <div style="font-size:13px;font-weight:700;color:{INK};margin:24px 0 4px;">More metrics</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">{body}</table>'''

    return f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Near Insanity — Daily Report</title>
  </head>
  <body style="margin:0;padding:0;background:{PAGE_BG};">
    <div style="display:none;font-size:1px;color:{PAGE_BG};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
      Users, subscriptions and gallery images for {pretty_date}.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{PAGE_BG};padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">

            <!-- Header -->
            <tr>
              <td style="background:{INK};border-radius:14px 14px 0 0;padding:24px 28px;">
                <div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#98A2B3;font-weight:700;">Near Insanity</div>
                <div style="font-size:24px;line-height:1.25;color:#FFFFFF;font-weight:700;margin-top:6px;">Daily report</div>
                <div style="font-size:13px;color:#98A2B3;margin-top:4px;">{pretty_date}</div>
              </td>
            </tr>

            <!-- Body -->
            <tr>
              <td style="background:#F9FAFB;border-left:1px solid {BORDER};border-right:1px solid {BORDER};padding:24px 28px 8px;">
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:{MUTED};">
                  Here is how the site is doing today. Numbers come straight from the
                  Near Insanity admin API, so no manual counting.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  {''.join(rows)}
                </table>
                {extras_html}
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background:#FFFFFF;border:1px solid {BORDER};border-top:none;border-radius:0 0 14px 14px;padding:18px 28px;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:{MUTED};">
                  Generated automatically by ISHA Systems on {datetime.now(timezone.utc):%d %b %Y at %H:%M} UTC.<br>
                  Questions about these numbers? Reply to this email.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>'''


def render_text(stats, previous, report_date):
    cards, extras = build_metrics(stats, previous)
    lines = [
        'NEAR INSANITY — DAILY REPORT',
        report_date.strftime('%A, %d %B %Y'),
        '',
    ]
    for card in cards:
        current = stats.get(card['key'])
        before = (previous or {}).get(card['key'])
        change = ''
        if isinstance(current, (int, float)) and isinstance(before, (int, float)):
            change = f'  ({current - before:+} since last report)'
        lines.append(f"{card['label']}: {card['value']}{change}")
    if extras:
        lines += ['', 'More metrics:']
        lines.extend(f'  {label}: {value}' for label, value in extras)
    lines += ['', 'Generated automatically by ISHA Systems.']
    return '\n'.join(lines)


def send_email(api_key, sender, recipients, subject, html, text):
    payload = {
        'api_key': api_key,
        'sender': sender,
        'to': recipients,
        'subject': subject,
        'html_body': html,
        'text_body': text,
    }
    response = requests.post(SMTP2GO_ENDPOINT, json=payload, timeout=30)
    try:
        body = response.json()
    except ValueError:
        raise RuntimeError(f'SMTP2GO returned non-JSON: {response.status_code} {response.text[:200]}')

    data = body.get('data') or {}
    if response.status_code != 200 or data.get('failed') or not data.get('succeeded'):
        raise RuntimeError(f'SMTP2GO rejected the message: {json.dumps(body)[:300]}')
    return data.get('email_id')


def main():
    parser = argparse.ArgumentParser(description='Email the daily Near Insanity report.')
    parser.add_argument('--dry-run', action='store_true', help='render the email but do not send it')
    parser.add_argument('--out', default='/tmp/nearinsanity-report.html', help='where --dry-run writes the HTML')
    parser.add_argument('--to', help='override recipient(s), comma separated')
    parser.add_argument('--env', default=os.path.join(REPO_ROOT, '.env'), help='path to the .env file')
    parser.add_argument(
        '--admin-users',
        type=int,
        default=None,
        help=f'admin accounts to exclude from the user total (default {DEFAULT_ADMIN_USERS}, '
             'or NEARINSANITY_ADMIN_USERS)',
    )
    args = parser.parse_args()

    env = load_env(args.env)
    missing = [key for key in ('NEARINSANITY_EMAIL', 'NEARINSANITY_PASSWORD') if not env.get(key)]
    if missing:
        log(f'missing credentials in {args.env}: {", ".join(missing)}')
        return 2

    recipients = [
        address.strip()
        for address in (args.to or env.get('NEARINSANITY_REPORT_TO') or DEFAULT_RECIPIENT).split(',')
        if address.strip()
    ]
    sender = env.get('EMAIL_FROM') or DEFAULT_SENDER
    report_date = date.today()

    admin_users = args.admin_users
    if admin_users is None:
        try:
            admin_users = int(env.get('NEARINSANITY_ADMIN_USERS', DEFAULT_ADMIN_USERS))
        except ValueError:
            admin_users = DEFAULT_ADMIN_USERS

    try:
        token = api_login(env['NEARINSANITY_EMAIL'], env['NEARINSANITY_PASSWORD'])
        stats = fetch_stats(token)
    except Exception as error:  # noqa: BLE001 - cron only needs a clear log line
        log(f'could not fetch stats: {error}')
        return 1

    log(f'raw stats: {json.dumps(stats)}')
    stats = normalise_stats(stats, admin_users)
    if admin_users:
        log(f'excluded {admin_users} admin account(s) from the user total')
    log(f'reported stats: {json.dumps(stats)}')
    previous_state = read_state()
    previous = (previous_state or {}).get('stats')

    html = render_html(stats, previous, report_date)
    text = render_text(stats, previous, report_date)
    subject = f'Near Insanity — Daily Report — {report_date:%d %b %Y}'

    if args.dry_run:
        with open(args.out, 'w', encoding='utf-8') as handle:
            handle.write(html)
        log(f'dry run: wrote {args.out} (not sent)')
        print(text)
        return 0

    api_key = env.get('SMTP2GO_API_KEY')
    if not api_key:
        log(f'missing SMTP2GO_API_KEY in {args.env}')
        return 2

    try:
        email_id = send_email(api_key, sender, recipients, subject, html, text)
    except Exception as error:  # noqa: BLE001
        log(f'send failed: {error}')
        return 1

    write_state(stats)
    log(f'sent to {", ".join(recipients)} from {sender} — SMTP2GO email_id {email_id}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
