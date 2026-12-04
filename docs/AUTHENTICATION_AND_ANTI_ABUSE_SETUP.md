# Authentication and anti-abuse setup

Primesupa supports email/password accounts and Google sign-in through the official Google Identity Services (GIS) JavaScript library. Google ID tokens are verified on the backend against the configured Web OAuth client ID. The stable Google subject identifies the account; a browser-supplied email is never trusted.

## Google OAuth 2.0 setup

Google sign-in is integrated, but it cannot complete until a real OAuth client ID is configured.

1. Open the [Google Cloud Console OAuth clients page](https://console.cloud.google.com/auth/clients).
2. Select or create a Google Cloud project and configure the OAuth consent screen / audience for the application.
3. Create an OAuth client with application type **Web application**.
4. Add this exact Authorized JavaScript origin: `https://uml-studio-6lko.onrender.com`.
5. For local development, also add the origin you use, such as `http://localhost:8080`.
6. Copy the generated **Client ID** and add it to Render as `GOOGLE_CLIENT_ID`.
7. Redeploy after saving the variable.

This GIS ID-token flow does not request Gmail, Drive, Calendar or other API access. A client secret is not required and must never be placed in frontend code.

When `GOOGLE_CLIENT_ID` is absent, the sign-in screen still displays the Google option and explains the missing setup. Once configured, it is replaced with Google's official rendered **Sign in with Google** button. The backend verifies the returned credential before creating a session.

## Self-hosted ALTCHA CAPTCHA

Primesupa uses [ALTCHA](https://github.com/altcha-org/altcha), an MIT-licensed open-source proof-of-work CAPTCHA.

- ALTCHA v3.8.0 is bundled locally at `frontend/vendor/altcha.min.js`; the widget is not loaded from a third-party CDN.
- The backend creates signed challenges at `GET /api/auth/captcha/challenge`.
- The browser solves the challenge locally and submits the payload with registration, email login or Google login.
- The official `org.altcha:altcha:2.1.1` Java library verifies each payload.
- Challenges use PBKDF2-HMAC-SHA-256, are bound to the `auth` action, expire after five minutes and are accepted only once.
- No Cloudflare credentials or hosted CAPTCHA account are required.

The one-time replay cache is in memory because Render currently runs one instance. Before scaling horizontally, move it to a shared store such as MongoDB with a TTL index or Redis. Keep server-side rate limits; proof-of-work is an additional abuse barrier, not a guarantee against every bot.

The upstream widget MIT license is included at `frontend/vendor/ALTCHA-LICENSE.txt`.

## Session security

- Passwords use PBKDF2-HMAC-SHA-256 with 600,000 iterations and per-account salts.
- Session IDs are random opaque values; only SHA-256 hashes are stored in MongoDB.
- Cookies are HttpOnly, SameSite=Lax and Secure on HTTPS.
- Authentication mutations require same-origin and CSRF validation.
- Registration, password login and Google login use server-side rate limiting.
- Google accounts require a verified email. Existing accounts are linked only when Google's verified email matches.
- New email/password registrations remain pending until a six-digit email code is verified. Pending registration records expire after 30 minutes; verification and recovery codes expire after 10 minutes and are single-use.
- Codes are generated with a cryptographically secure random generator. MongoDB stores an HMAC digest, never the plaintext code; the digest is bound to the email address and purpose. Five incorrect attempts invalidate a code, and resend requests have a 60-second cooldown.
- Password reset uses a generic request response to avoid account enumeration. A successful reset changes the salted PBKDF2 password hash and revokes all existing sessions.
- Google sign-in continues to trust Google's verified ID token and does not ask Google users to complete a second email-verification step.

## Transactional email provider

Render's Free web services block outbound SMTP on ports 25, 465 and 587. A Gmail App Password therefore cannot be used directly from this deployment, even when the SMTP variables are correct. Primesupa uses the Brevo transactional email API over HTTPS (port 443) on the Free service. SMTP remains available if the service is moved to a paid Render plan.

1. Create a Brevo account and generate an API key in **Settings → SMTP & API → API Keys**.
2. In Brevo, register `hello.fleurbyte@gmail.com` as a sender using the name `Fleur Byte Team`.
3. Open the verification email sent to that Gmail inbox and verify the sender address. Brevo requires the sender to be registered and verified before it can be used.
4. Add the Brevo API key to Render as `BREVO_API_KEY`. Keep it secret.
5. Keep `EMAIL_PROVIDER=brevo`, `MAIL_FROM=hello.fleurbyte@gmail.com`, and `MAIL_FROM_NAME=Fleur Byte Team`.

The application checks the Brevo sender list at startup and confirms the configured sender is active, without sending a test email. Actual transactional messages are sent with `POST https://api.brevo.com/v3/smtp/email`. The app never returns API keys or SMTP credentials in health responses or logs. Domain authentication (SPF/DKIM) is recommended by the provider for better deliverability.

`APP_SECRET` is recommended as a stable random secret of at least 32 characters for OTP HMAC protection. If it is absent, the implementation derives the HMAC key from the configured email provider secret.

## Render deployment safety

The repository `render.yaml` now sets `autoDeployTrigger: checksPass`. For the existing service, also set **Settings → Auto-Deploy → After CI Checks Pass** if the live service setting has not been synchronized from the Blueprint.

## Workspace ownership

Generated PlantUML artifacts are isolated by the authenticated server-generated account UUID. Render's local filesystem remains ephemeral, so this is user isolation, not durable storage.
