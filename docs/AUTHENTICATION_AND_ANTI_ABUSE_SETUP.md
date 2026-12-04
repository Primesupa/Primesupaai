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

## SMTP configuration

Configure these variables in the Render service's Environment settings. Never commit or share the password or application secret.

| Variable | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USERNAME` | Your Gmail sender address |
| `SMTP_PASSWORD` | A Google App Password (not the normal Gmail password) |
| `MAIL_FROM` | The same sender address |
| `MAIL_FROM_NAME` | `Fleur Byte Team` |
| `APP_SECRET` | Recommended: a stable random secret of at least 32 characters |

If `APP_SECRET` is not set, the current implementation derives the OTP HMAC key from `SMTP_PASSWORD`. Setting a separate stable `APP_SECRET` is recommended so changing the Gmail App Password does not invalidate outstanding codes. The app exposes only a boolean email-configuration status at `GET /api/health`; it never returns secret values.

The sender uses authenticated SMTP with required STARTTLS and bounded connection/read/write timeouts. If email delivery is unavailable, email/password registration fails closed: it does not create an active account or issue a session.

## Render deployment safety

The repository `render.yaml` now sets `autoDeployTrigger: checksPass`. For the existing service, also set **Settings → Auto-Deploy → After CI Checks Pass** if the live service setting has not been synchronized from the Blueprint.

## Workspace ownership

Generated PlantUML artifacts are isolated by the authenticated server-generated account UUID. Render's local filesystem remains ephemeral, so this is user isolation, not durable storage.
