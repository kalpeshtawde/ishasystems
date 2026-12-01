from flask import Flask, request, jsonify
from flask_cors import CORS
import smtplib
import socket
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

# Unsubscribe API configuration
UNSUBSCRIBE_API_URL = os.getenv('UNSUBSCRIBE_API_URL', 'http://100.122.15.22:8000/unsubscribe')
UNSUBSCRIBE_API_KEY = os.getenv('UNSUBSCRIBE_API_KEY', '6e2356ea367d2f17739b09744309f579a130382f1acb859512ddf56695310b85')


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

        # Send email via SMTP synchronously (with a hard 15s timeout) so the
        # form reports an honest success/failure. The socket timeout plus
        # gunicorn's 60s worker timeout keep a slow SMTP server from causing
        # the 502s that an unbounded call used to trigger.
        with SMTPv4(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            server.send_message(msg)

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
