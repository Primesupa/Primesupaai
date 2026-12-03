# Authentication and anti-abuse setup

The application supports local email/password accounts and Google Sign-In through Google Identity Services. The chat endpoint requires a valid server-side session; local browser chat history is partitioned by authenticated account to prevent accidental cross-account display. The chat endpoint requires a valid server-side session; local browser chat history is partitioned by authenticated account to prevent accidental cross-account display. Google ID tokens are verified server-side against the configured web OAuth client ID; the verified Google subject, not an email address supplied by the browser, identifies the federated account.

Cloudflare Turnstile is integrated as a managed anti-bot challenge. The browser widget is not trusted by itself: the backend validates its one-use token with Siteverify, and checks hostname/action when Cloudflare returns them. Authentication endpoints also have server-side rate limiting. Until production Turnstile keys are configured, rate limiting remains active but CAPTCHA is not enforced.

## Render environment variables

- `GOOGLE_CLIENT_ID`: OAuth 2.0 Client ID for a Web application in Google Cloud Console.
- `TURNSTILE_SITE_KEY`: Cloudflare Turnstile widget sitekey.
- `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile secret key (server only).
- `TURNSTILE_HOSTNAME`: expected production hostname, e.g. `uml-studio-6lko.onrender.com`.

Do not place Google client secrets, Turnstile secrets, MongoDB URIs or API keys in frontend files or Git.

## Google Cloud Console

Create/select a project, configure the OAuth consent screen and create an OAuth Client ID of type **Web application**. Add `https://uml-studio-6lko.onrender.com` as an authorized JavaScript origin. This implementation uses Google Identity Services ID-token sign-in (authentication-only scopes: openid/email/profile); it does not request Google Drive, Gmail or Calendar access and does not need a client secret. Add the resulting client ID to Render as `GOOGLE_CLIENT_ID`.

## Cloudflare Turnstile

Create a Managed widget and allow the production hostname. Add its sitekey and secret to the two Render variables above and set `TURNSTILE_HOSTNAME`. Keep the secret only in Render. Turnstile tokens expire after five minutes and are single-use; the server rejects invalid/replayed tokens.

## Important account lifecycle limitations

- Passwords are hashed with PBKDF2-HMAC-SHA-256 (600,000 iterations, per-account random salt).
- Session IDs are random opaque values; only SHA-256 hashes are stored in MongoDB. Cookies are HttpOnly, SameSite=Lax and Secure on HTTPS.
- Email/password accounts are not email-verified because no email delivery provider is configured. Password reset, email verification and account deletion are not advertised as available until a transactional email workflow and account lifecycle UI are implemented.
- Google accounts require a verified Google email. Existing email accounts are linked only when Google's verified email matches.
- CAPTCHA is not active until the production sitekey and secret are configured in Render. A production deployment must not be described as fully bot-protected before then.


## CAPTCHA activation

Turnstile is wired into registration and login and validated server-side. Until production keys are configured, server-side rate limiting remains active but CAPTCHA is not enforced. Create a real Cloudflare Managed widget and set the Render variables before claiming CAPTCHA is active. Never use Cloudflare dummy test keys in production.


## Database startup resilience

MongoDB index initialization runs in a retrying background task. The web process can start while Atlas is temporarily unreachable, but account and chat endpoints remain unavailable until the owner-scoped indexes are ready. This avoids a transient Atlas network timeout causing repeated Render crash/restart cycles.


## Workspace ownership

Generated PlantUML artifacts are now stored under a canonical per-account directory keyed by the server-generated UUID. Each request uses the authenticated session owner; client-supplied IDs are never used to select a workspace. The workspace root rejects non-UUID owner identifiers and canonicalizes the directory before writing. Render's local filesystem remains ephemeral, so this isolates users but does not provide durable file storage across instance replacement/redeploy. Durable workspace storage remains a later object-storage integration.


## Current deployment status

The authentication backend, account-scoped local chat history, and per-owner PlantUML workspace are deployed. MongoDB schema initialization has succeeded on the live Render instance. Google and Turnstile remain dormant until their real provider credentials are configured as described above. The app does not claim to provide email verification or password recovery until an email delivery provider is configured.
