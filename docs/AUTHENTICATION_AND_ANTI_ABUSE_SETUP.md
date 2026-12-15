# Authentication and anti-abuse setup

Primesupa supports email/password accounts and Google sign-in through the official Google Identity Services (GIS) JavaScript library. The custom Google button uses the OAuth 2.0 authorization-code popup flow (`google.accounts.oauth2.initCodeClient`), not One Tap. The backend exchanges the one-time authorization code using the Web OAuth client secret, then verifies Google's ID token (signature, audience, issuer, expiry and verified email). The stable Google subject identifies the account; a browser-supplied email is never trusted.

## Google OAuth 2.0 setup

Google sign-in is integrated, but it cannot complete until a real OAuth client ID is configured.

1. Open the [Google Cloud Console OAuth clients page](https://console.cloud.google.com/auth/clients).
2. Select or create a Google Cloud project and configure the OAuth consent screen / audience for the application.
3. Create an OAuth client with application type **Web application**.
4. Add this exact Authorized JavaScript origin: `https://uml-studio-6lko.onrender.com`.
5. For local development, also add the origin you use, such as `http://localhost:8080`.
6. Copy the **Client ID** and add it to Render as `GOOGLE_CLIENT_ID`.
7. Under the same OAuth client, reveal/copy the **Client secret** and add it to Render as `GOOGLE_CLIENT_SECRET`. Keep this secret only on the backend; never put it in frontend code, HTML, JavaScript, or a committed file.
8. Save both variables and wait for Render to redeploy.

For this popup authorization-code flow, add `https://uml-studio-6lko.onrender.com` to **Authorized JavaScript origins** and also to **Authorized redirect URIs** (the same origin, no extra callback path). GIS popup mode defaults `redirect_uri` to the calling page's origin; the backend sends that exact origin during the token exchange. No separate callback endpoint URL or path is needed. The browser only receives the public client ID; `GOOGLE_CLIENT_SECRET` is read by the Java backend.

Google's popup flow also requires the `X-Requested-With: XmlHttpRequest` header to be checked server-side and the `Cross-Origin-Opener-Policy: same-origin-allow-popups` response header. Primesupa sends and validates that header and sets the required COOP policy. The existing CSP already permits Google's GIS script, frame and connection origins; the popup token exchange is server-to-server, so no additional browser CSP origin is needed.

## Cloudflare Turnstile

Primesupa uses Cloudflare Turnstile as a hosted verification service. It is not a bundled open-source CAPTCHA library.

- Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in Render. The site key is public and is returned by `GET /api/auth/config`; the secret is read only by the Java backend.
- The frontend loads Cloudflare's official `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` script asynchronously and explicitly renders the widget in step 2 of the email sign-in/sign-up flow, after the step transition completes.
- The widget uses the dark theme, flexible sizing, English, full card width, and `always` appearance so the visible widget box is present before submission. Returning to step 1 resets the widget token; returning to step 2 resets and reuses the widget. Success, error, expiration and timeout callbacks update the form state. The authentication card is rendered from static HTML before configuration or third-party scripts are requested, so blocked Turnstile cannot hide the form.
- Registration and email/password login send the callback token to the backend. Google login intentionally does not require Turnstile: its authorization code is exchanged server-side and the resulting ID token is independently verified against Google's signature, audience, issuer, expiry and verified-email claims.
- The backend checks both `success` and the returned hostname for email/password flows. The only hostname exception is Cloudflare's exact documented test-key pairs, which always report `example.com`.
- Tokens are limited to 2,048 characters, expire after five minutes and are single-use. The widget is reset after every failed authentication attempt.

### Local development and tests

When running through `Main` outside Render/production, missing Turnstile environment variables default to Cloudflare's official always-passes pair:

- Site key: `1x00000000000000000000AA`
- Secret key: `1x0000000000000000000000000000000AA`

To exercise the always-fails case, set both local variables to the matching pair:

- Site key: `2x00000000000000000000AB`
- Secret key: `2x0000000000000000000000000000000AA`

Do not use test keys in production. Production fails closed if either Render key is missing. Never put `TURNSTILE_SECRET_KEY` in frontend code or commit it to Git.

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

## Gmail delivery on Render Free

Render Free web services block outbound SMTP on ports 25, 465 and 587. A Gmail App Password therefore cannot be used directly from this deployment, even when the SMTP variables are correct. Instead, Primesupa sends through a small Google Apps Script relay over HTTPS (port 443), so the email is sent by the actual `hello.fleurbyte@gmail.com` account. No paid Render plan or third-party email provider is required.

### One-time Gmail relay setup

1. Sign in to Google as `hello.fleurbyte@gmail.com` and open [Google Apps Script](https://script.google.com/).
2. Create a new project and copy the contents of `scripts/gmail-relay/Code.gs` from this repository into its editor.
3. In **Project Settings → Script Properties**, add `RELAY_SECRET` with a randomly generated secret of at least 32 characters. Keep it private.
4. In **Deploy → New deployment**, select **Web app**, set **Execute as: Me**, and allow access to **Anyone**. Deploy and authorize the requested mail-sending permission as the Gmail owner.
5. Copy the deployed Web app URL ending in `/exec`.
6. In Render, set `EMAIL_PROVIDER=gmail_relay`, `GMAIL_RELAY_URL` to that Web app URL, and `GMAIL_RELAY_SECRET` to the same secret used in Script Properties. Keep `MAIL_FROM=hello.fleurbyte@gmail.com` and `MAIL_FROM_NAME=Fleur Byte Team`.

The relay checks the shared secret before sending and uses Google's `MailApp` service. Its GET readiness check does not send an email. Consumer Gmail Apps Script quotas currently allow 100 email recipients per day; quotas can change and are enforced by Google. This is suitable for a small early user base. If the relay URL or secret is missing, registration fails closed rather than creating an unverified active account.

SMTP settings can remain in Render, but they are not used while `EMAIL_PROVIDER=gmail_relay`. On a paid Render plan, `EMAIL_PROVIDER=smtp` can be selected instead.

## Render deployment safety

The repository `render.yaml` now sets `autoDeployTrigger: checksPass`. For the existing service, also set **Settings → Auto-Deploy → After CI Checks Pass** if the live service setting has not been synchronized from the Blueprint.

## Workspace ownership

Generated PlantUML artifacts are isolated by the authenticated server-generated account UUID. Render's local filesystem remains ephemeral, so this is user isolation, not durable storage.
