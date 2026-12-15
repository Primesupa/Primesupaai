# Primesupa implementation report — 3 December 2026

## Delivered in this phase

- Added MongoDB Atlas-backed user records and sessions.
- Added email/password registration and login. Passwords use PBKDF2-HMAC-SHA-256 with 600,000 iterations and a per-account random salt.
- Added random 256-bit opaque sessions; only SHA-256 token hashes are stored. Sessions expire after 30 days and MongoDB TTL cleanup is enabled.
- Added Google Identity Services sign-in. Google ID tokens are verified server-side against the configured Web OAuth client ID. Google identity is keyed by the stable subject; only verified Google emails can be linked to an existing email account.
- Added Cloudflare Turnstile integration. Browser tokens are verified server-side using Siteverify; hostname and action are checked when configured. Partial configuration fails closed.
- Added same-origin and CSRF checks for authentication mutations, HttpOnly/SameSite cookies, Secure cookies on HTTPS, per-IP and per-account attempt limits, and security response headers.
- Protected the chat endpoint behind a valid server-side session.
- Partitioned browser-local chat history by authenticated account to prevent different users on one browser from seeing each other's local history.
- Isolated generated PlantUML files in a canonical per-user workspace directory.
- Added MongoDB schema indexes for users, sessions, conversations, messages, memories, pending actions and audit events. Only account/session records are currently written; conversation and memory persistence are not yet implemented.
- Made schema initialization retry in the background so a transient Atlas outage does not prevent the web process from starting.
- Added an architecture audit and an authentication setup guide.

## External provider configuration still required

The code is deployed with provider integration support, but production Google and CAPTCHA buttons are only activated when the following environment variables are set in Render:

- `GOOGLE_CLIENT_ID`: create a Google Cloud OAuth client of type Web application and allow the origin `https://uml-studio-6lko.onrender.com`.
- `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`: create a Cloudflare Turnstile Managed widget and allow the hostname `uml-studio-6lko.onrender.com`.
- `TURNSTILE_HOSTNAME=uml-studio-6lko.onrender.com`.

These are account-specific provider credentials. They cannot safely be fabricated or derived from the Gemini or MongoDB credentials. Until the real keys are installed, email/password sign-in remains available with rate limiting, but Google sign-in and CAPTCHA are not active. Do not use provider test keys in production.

## Not yet delivered

- Email verification and password-reset delivery: requires a transactional email provider and credentials.
- Cloud-synced conversation history and long-term memory: authentication and ownership foundations exist, but message/memory APIs and management UI are not yet implemented.
- Durable workspace object storage: current Render filesystem is ephemeral, though generated files are now separated by account.
- Code execution sandbox, generalized integration manager and approval workflow: still in the roadmap.
- Atlas network allowlist is currently broad (`0.0.0.0/0`); tighten it once the Render egress strategy is established.

## Verification

- Render deployment for commit `dd70c18` is live.
- Render application logs confirm MongoDB schema indexes initialized successfully on the live instance.
- Maven verification passed with 25 tests, 0 failures, 0 errors and 0 skipped. This includes five authentication policy tests and two per-account workspace isolation tests.
- The account-scoped PlantUML workspace implementation is included in the live deployment.


## User-facing behavior

- Opening the app now presents the account sign-in screen. Registration and sign-in use the email/password flow immediately; the Google button and Turnstile widget appear automatically when their real provider keys are configured.
- Signing out clears the server session cookie. The interface now reports a sign-out failure instead of pretending logout succeeded.
- Existing anonymous browser history is left untouched in its old local-storage key; it is not automatically imported into an account. Authenticated local history is stored under a separate key per account.
