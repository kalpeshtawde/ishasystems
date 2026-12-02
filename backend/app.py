from flask import Flask, request, jsonify
from flask_cors import CORS
import smtplib
import socket
import ssl
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os
from dotenv import load_dotenv
import requests
import threading

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)

# SMTP Configuration
SMTP_HOST = os.getenv('SMTP_HOST', 'smtp.zoho.com')
SMTP_PORT = int(os.getenv('SMTP_PORT', 587))
SMTP_USER = os.getenv('SMTP_USER')
SMTP_PASS = os.getenv('SMTP_PASS')
EMAIL_FROM = os.getenv('EMAIL_FROM', SMTP_USER)
EMAIL_TO = os.getenv('EMAIL_TO', SMTP_USER)

# Optional SMTP TLS controls (for a local mail server like Postal reached via
# the Docker gateway IP, where the certificate's hostname differs).
SMTP_NO_TLS = os.getenv('SMTP_NO_TLS', '').lower() in ('1', 'true', 'yes')
SMTP_NO_AUTH = os.getenv('SMTP_NO_AUTH', '').lower() in ('1', 'true', 'yes')  # e.g. local relay
SMTP_TLS_HOSTNAME = os.getenv('SMTP_TLS_HOSTNAME')  # verify cert against this name

# Unsubscribe API configuration
UNSUBSCRIBE_API_URL = os.getenv('UNSUBSCRIBE_API_URL', 'http://100.122.15.22:8000/unsubscribe')
UNSUBSCRIBE_API_KEY = os.getenv('UNSUBSCRIBE_API_KEY', '6e2356ea367d2f17739b09744309f579a130382f1acb859512ddf56695310b85')

# HTTPS email providers (used when SMTP egress is blocked for containers).
RESEND_API_KEY = os.getenv('RESEND_API_KEY')
SENDGRID_API_KEY = os.getenv('SENDGRID_API_KEY')
MAILGUN_API_KEY = os.getenv('MAILGUN_API_KEY')
MAILGUN_DOMAIN = os.getenv('MAILGUN_DOMAIN')


def send_email_via_api(subject, text, html, reply_to):
    """Send an email over HTTPS (443). Returns True if a provider is configured
    and accepted the message; raises on provider errors. Returns False when no
    provider key is set (caller then falls back to SMTP)."""
    if RESEND_API_KEY:
        r = requests.post(
            'https://api.resend.com/emails',
            headers={'Authorization': f'Bearer {RESEND_API_KEY}', 'Content-Type': 'application/json'},
            json={'from': EMAIL_FROM, 'to': [EMAIL_TO], 'subject': subject,
                  'text': text, 'html': html, 'reply_to': reply_to},
            timeout=20,
        )
    elif SENDGRID_API_KEY:
        r = requests.post(
            'https://api.sendgrid.com/v3/mail/send',
            headers={'Authorization': f'Bearer {SENDGRID_API_KEY}', 'Content-Type': 'application/json'},
            json={'personalizations': [{'to': [{'email': EMAIL_TO}]}],
                  'from': {'email': EMAIL_FROM}, 'reply_to': {'email': reply_to},
                  'subject': subject,
                  'content': [{'type': 'text/plain', 'value': text},
                              {'type': 'text/html', 'value': html}]},
            timeout=20,
        )
    elif MAILGUN_API_KEY and MAILGUN_DOMAIN:
        r = requests.post(
            f'https://api.mailgun.net/v3/{MAILGUN_DOMAIN}/messages',
            auth=('api', MAILGUN_API_KEY),
            data={'from': EMAIL_FROM, 'to': EMAIL_TO, 'subject': subject,
                  'text': text, 'html': html, 'h:Reply-To': reply_to},
            timeout=20,
        )
    else:
        return False

    if r.status_code >= 300:
        raise RuntimeError(f'email API {r.status_code}: {r.text[:200]}')
    return True


class SMTPv4(smtplib.SMTP):
    """SMTP client that forces IPv4.

    Docker containers frequently lack working IPv6 egress; smtplib then
    resolves the host to an AAAA record and hangs until the socket timeout
    ("timed out" in the logs) even though the host machine can reach the
    same server over IPv4.
    """

    def _get_socket(self, host, port, timeout):
        ipv4 = socket.gethostbyname(host)
        return socket.create_connection((ipv4, port), timeout, self.source_address)


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok', 'message': 'Server is running'}), 200


@app.route('/api/unsubscribe', methods=['POST'])
def unsubscribe():
    """Proxy unsubscribe request to external API with API key."""
    try:
        data = request.get_json(silent=True) or {}
        email = data.get('email', '').strip()
        reason = data.get('reason', 'too many emails').strip()

        if not email:
            return jsonify({
                'success': False,
                'error': 'Email is required'
            }), 400

        # Forward request to external unsubscribe API with API key
        payload = {
            'email': email,
            'source_site': 'ishasystems.com',
            'reason': reason
        }

        headers = {
            'accept': 'application/json',
            'x-api-key': UNSUBSCRIBE_API_KEY,
            'Content-Type': 'application/json'
        }

        print(f'[unsubscribe] Forwarding to {UNSUBSCRIBE_API_URL} payload={payload}', flush=True)

        # Fire-and-forget: run the external call in a background thread so the
        # endpoint returns immediately and is not dependent on how slow the
        # external API is to respond.
        def _forward():
            try:
                resp = requests.post(UNSUBSCRIBE_API_URL, json=payload, headers=headers, timeout=30)
                print(f'[unsubscribe] External API status={resp.status_code} body={resp.text}', flush=True)
            except Exception as e:
                print(f'[unsubscribe] External API call failed (background): {str(e)}', flush=True)

        threading.Thread(target=_forward, daemon=True).start()

        return jsonify({
            'success': True,
            'message': 'Unsubscribe request processed'
        }), 200

    except Exception as e:
        print(f'[unsubscribe] Error processing unsubscribe: {str(e)}', flush=True)
        return jsonify({
            'success': False,
            'error': 'Failed to process unsubscribe request'
        }), 500


@app.route('/api/contact', methods=['POST'])
def send_contact_email():
    try:
        data = request.get_json(silent=True) or {}

        # Validate required fields (matches the website contact form)
        business_name = data.get('businessName', '').strip()
        name = data.get('yourName', '').strip()
        email = data.get('yourEmail', '').strip()
        phone = data.get('phone', '').strip()
        message = data.get('businessDo', '').strip()

        if not name or not email or not message:
            return jsonify({
                'success': False,
                'error': 'Name, email, and message are required'
            }), 400

        # Create email message
        msg = MIMEMultipart('alternative')
        msg['Subject'] = f'New Contact Request from {name}' + (f' ({business_name})' if business_name else '')
        msg['From'] = EMAIL_FROM
        msg['To'] = EMAIL_TO
        msg['Reply-To'] = email

        # Plain text version
        text_content = f"""
New Contact Form Submission

Business Name: {business_name if business_name else 'Not provided'}
Name: {name}
Email: {email}
Phone: {phone if phone else 'Not provided'}

What their business does:
{message}

---
This email was sent from the Isha Systems website contact form.
        """

        # HTML version
        html_content = f"""
        <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f1f4d;">
                <h2 style="color: #f97316;">New Contact Request</h2>
                <p><strong>Business Name:</strong> {business_name if business_name else 'Not provided'}</p>
                <p><strong>Name:</strong> {name}</p>
                <p><strong>Email:</strong> {email}</p>
                <p><strong>Phone:</strong> {phone if phone else 'Not provided'}</p>
                <p><strong>What their business does:</strong></p>
                <p style="background-color: #f8fafc; padding: 15px; border-left: 4px solid #f97316;">
                    {message.replace(chr(10), '<br>')}
                </p>
                <hr style="border: none; border-top: 1px solid #e2edf7; margin: 20px 0;">
                <p style="color: #64748b; font-size: 12px;">
                    <em>This email was sent from the Isha Systems website contact form.</em>
                </p>
            </body>
        </html>
        """

        # Attach both versions
        part1 = MIMEText(text_content, 'plain')
        part2 = MIMEText(html_content, 'html')
        msg.attach(part1)
        msg.attach(part2)

        # Prefer an HTTPS email API when configured — container SMTP egress (587)
        # is often blocked even when the host can reach it. Otherwise fall back
        # to SMTP with a hard 15s timeout so the form reports honestly.
        if send_email_via_api(msg['Subject'], text_content, html_content, email):
            print('[contact] Email sent via HTTPS API', flush=True)
        else:
            with SMTPv4(SMTP_HOST, SMTP_PORT, timeout=15) as server:
                if not SMTP_NO_TLS:
                    if SMTP_TLS_HOSTNAME:
                        # Connect to the local IP but verify the certificate
                        # against the real hostname (e.g. mail.ishasystems.com).
                        original_host = server._host
                        server._host = SMTP_TLS_HOSTNAME
                        try:
                            server.starttls(context=ssl.create_default_context())
                        finally:
                            server._host = original_host
                    else:
                        server.starttls()
                server.login(SMTP_USER, SMTP_PASS) if not SMTP_NO_AUTH else None
                server.send_message(msg)
            print('[contact] Email sent via SMTP', flush=True)

        print(f'[contact] Email sent successfully from {email}', flush=True)

        return jsonify({
            'success': True,
            'message': 'Email sent successfully'
        }), 200

    except Exception as e:
        print(f'[contact] Error sending email: {type(e).__name__}: {e}', flush=True)
        return jsonify({
            'success': False,
            'error': 'Failed to send email. Please try again later.'
        }), 500


if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
