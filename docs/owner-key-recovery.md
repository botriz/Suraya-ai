# Owner security-key recovery

The owner profile supports one-time-code recovery. Codes are sent only to owner recovery destinations preconfigured in the Render service environment; a requester cannot supply or change the destination.

## Required security secret
- `SURAYA_OTP_PEPPER`: independent random secret of at least 32 bytes. Never reuse the owner key or an email/SMS provider credential.

## Email channel
Set `SURAYA_OWNER_RECOVERY_EMAIL` to the owner's already-controlled email address and configure one delivery provider:
- Gmail SMTP: `SURAYA_SMTP_HOST=smtp.gmail.com`, `SURAYA_SMTP_PORT=465`, `SURAYA_SMTP_SECURE=true`, `SURAYA_SMTP_USER`, `SURAYA_SMTP_PASS` (Google App Password), and `SURAYA_EMAIL_FROM`; or
- Resend: `RESEND_API_KEY` and `SURAYA_EMAIL_FROM` with an approved sender.

## Iranian mobile channel
Set `SURAYA_OWNER_RECOVERY_PHONE` to the owner's controlled Iranian mobile number in international format (for example, +989xxxxxxxxx), then configure `KAVENEGAR_API_KEY` and an approved `SURAYA_KAVENEGAR_TEMPLATE`. The app uses Kavenegar VerifyLookup. No account, credit, or paid provider is purchased by this change.

## Recovery behavior
- Six-digit code expires after 10 minutes; at most five attempts.
- At most three code requests per channel in 30 minutes.
- A verified code grants a separate one-time reset ticket valid for 10 minutes.
- The browser generates a new 256-bit owner key; only its SHA-256 hash is stored in PostgreSQL.
- The new key is shown once. Save it securely before leaving the page.
- The previous environment owner key is no longer accepted after a recovered credential is stored.
- Recovery events are logged without storing the code, ticket, destination, or plaintext key.

If no recovery destination or delivery provider is configured, recovery fails closed. Configure secrets only in Render's environment settings, never in GitHub or chat.
