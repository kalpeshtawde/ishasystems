# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

---

## Contact form email delivery

The contact form (`POST /api/contact` in `backend/app.py`) sends mail **synchronously** with a 15s SMTP timeout and returns `200` only when the mail server accepts the message. Failures return `500` and are logged as `[contact] Error sending email: <type>: <detail>`.

### Production setup (current)

Container egress to SMTP ports is blocked on the VPS, and Zoho rejects mail claiming to be from `ishasystems.com` when sent by a third-party server (`554 5.7.7`). The working setup relays through **Zoho's own authenticated SMTP** via a Postfix container:

```
Browser form → backend (Flask) → mailrelay (Postfix container) → smtp.zoho.com:465 (SMTPS) → support@ishasystems.com
```

- `docker-compose.prod.yml` runs a `mailrelay` service (`boky/postfix`) on `ishasystems-network`:
  - `RELAYHOST=[smtp.zoho.com]:465` with `POSTFIX_smtp_tls_wrappermode=yes`
  - SASL auth as `support@ishasystems.com` using a **Zoho app password** (`ZOHO_APP_PASSWORD` in `.env`)
  - `ALLOWED_SENDER_DOMAINS=ishasystems.com`
- Backend env:
  ```
  SMTP_HOST=mailrelay
  SMTP_PORT=25
  SMTP_NO_TLS=1
  SMTP_NO_AUTH=1
  EMAIL_FROM=support@ishasystems.com
  EMAIL_TO=support@ishasystems.com
  ```
  Docker-network traffic bypasses the host firewall, so no ufw rules are needed for the relay.

### Other supported modes

- **Direct SMTP**: set `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS`. Optional flags:
  - `SMTP_NO_TLS=1` — skip STARTTLS (e.g. a local mail server on port 25)
  - `SMTP_NO_AUTH=1` — skip SMTP AUTH (e.g. a local relay)
  - `SMTP_TLS_HOSTNAME=<name>` — connect to an IP but verify the certificate against this hostname
- **HTTPS email APIs** (work when SMTP egress is blocked): set one of `RESEND_API_KEY`, `SENDGRID_API_KEY`, or `MAILGUN_API_KEY` + `MAILGUN_DOMAIN`. These take precedence over SMTP.

### Verification

```bash
docker logs --tail 20 ishasystems-backend | grep contact   # "[contact] Email sent via SMTP"
docker logs --tail 20 ishasystems-mailrelay                 # "status=sent (250 ...)"
```

### Gotchas learned the hard way

- **`ufw reload` wipes Docker's iptables rules.** After any `ufw reload` / `ufw enable`, run `sudo systemctl restart docker && docker-compose up -d`, or container egress/host access silently breaks.
- **Zoho blocks its own hosted domain** (`554 5.7.7 Email policy violation`) for mail sent by non-Zoho servers, regardless of SPF/DKIM/DMARC. Use Zoho's authenticated SMTP (the relay above) or a sender domain Zoho does not own.
- **Zoho requires an app password** (not the account password) for SMTP. Enable 2FA, then generate one under Security → App Passwords.
- **Postal** (the server's other mail server) re-adds recipients to its suppression list after hard failures. Clear it in the `postal-server-1` database:
  `DELETE FROM suppressions WHERE address='…';`
- **Zoho port 587** may not offer STARTTLS to some clients; use **465 with wrappermode** (SMTPS).
