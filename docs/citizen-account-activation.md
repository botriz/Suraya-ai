# Citizen account verification activation

The account verification API and browser flow are deployed separately from the external delivery credentials. Until a provider is configured, the API intentionally fails closed and does not issue pretend verification codes.

## Gmail email delivery (no custom domain required)

Use a dedicated Gmail sender account, not the user's personal password.

1. Enable 2-Step Verification on the sender Gmail account.
2. Create a Google App Password for mail. Google may restrict this option for some account types.
3. In the Render service environment, add:
   - SURAYA_SMTP_HOST = smtp.gmail.com
   - SURAYA_SMTP_PORT = 465
   - SURAYA_SMTP_SECURE = true
   - SURAYA_SMTP_USER = the sender Gmail address
   - SURAYA_SMTP_PASS = the 16-character Google App Password
   - SURAYA_EMAIL_FROM = the same sender Gmail address
   - SURAYA_OTP_PEPPER = a separate random secret of at least 32 bytes
4. Save the environment changes and wait for the service restart.
5. Test delivery with an account you control before enabling the entry gate.

Never paste the App Password or OTP pepper into chat, GitHub, source files, screenshots or logs. Add them only as secret environment values in Render.

Resend can be used instead of Gmail SMTP by configuring RESEND_API_KEY and SURAYA_EMAIL_FROM with a sender address/domain verified in Resend.

## Iranian mobile delivery with Kavenegar

The application includes the Kavenegar VerifyLookup adapter. Configure:
- KAVENEGAR_API_KEY = the API key from the Kavenegar account;
- SURAYA_KAVENEGAR_TEMPLATE = the approved Kavenegar verification template name;
- SURAYA_OTP_PEPPER = the same independent random secret used for OTP hashing.

The template must be configured to accept the verification code token. The app uses Kavenegar's VerifyLookup endpoint, not bulk SMS. A provider account, template approval and any required credit are external prerequisites; none are purchased or activated by this code change.

An alternate SMS gateway can be integrated using SURAYA_SMS_API_URL and SURAYA_SMS_API_TOKEN, with the JSON request contract implemented in world/world-api.js.

## Enabling mandatory verification for new accounts

Only after email or SMS delivery has been tested successfully, set:
- SURAYA_REQUIRE_VERIFIED_CONTACTS = true

This gate applies to citizens created after migration 028 was installed. Older citizens are not locked out. New accounts can create their self-controlled identity and verify their contact on the identity page before requesting an online game session.

Do not enable the gate while delivery is unconfigured or untested; otherwise new citizens will be unable to enter the game.

## Device uniqueness

Browser storage and browser fingerprints are not reliable proof of a physical handset. The next security phase should enroll a device-held cryptographic key, rate-limit new account creation, and use risk-based checks. Strict one-human/one-phone enforcement requires stronger platform attestation or a suitable identity-proofing process and cannot be guaranteed by cookies alone.
