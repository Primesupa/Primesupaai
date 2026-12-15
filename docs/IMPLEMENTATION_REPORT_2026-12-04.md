# Implementation report — 4 December 2026

## Delivered
- Always-visible **Sign in with Google** option and official GIS button integration when configured.
- Clear fallback instructions until a real Google OAuth Web Client ID is supplied.
- Replaced the previous self-hosted ALTCHA implementation with Cloudflare Turnstile on email registration and password login. Google sign-in relies on server-verified Google ID tokens and does not require a Turnstile token.
- Added explicit widget rendering, responsive flexible sizing, theme-aware appearance, callback/retry handling and one-time token resets. The static authentication card renders before config or third-party scripts, with independent bounded script loading and inline fallbacks.
- Added backend Siteverify validation for email/password flows with a short timeout, client IP forwarding, hostname enforcement and fail-closed behavior. Added Turnstile and Google Identity Services CSP allow-list entries.
- Added Cloudflare's official always-pass and always-fail test-key pairs for local development.
- Improved phone layout, safe-area spacing, touch targets, message scrolling, account actions and mobile drawer navigation.
- Render Blueprint now waits for CI checks before auto-deploying.

## Required Google setup

Create a **Web application** OAuth 2.0 client in Google Cloud Console, authorize `https://uml-studio-6lko.onrender.com` as a JavaScript origin, then set the public client ID as Render's `GOOGLE_CLIENT_ID`. No client secret is needed for GIS ID-token sign-in. I cannot create credentials in your Google Cloud account without access to it.

## Deployment safety

Render was configured as `autoDeployTrigger: commit`, which caused intermediate commits to build before CI completed. The repository Blueprint now uses `checksPass`. Confirm the live service setting is **After CI Checks Pass** in Render if the Blueprint has not synchronized.

## Scaling note

Turnstile verification is performed by Cloudflare Siteverify on every protected authentication request; the previous local ALTCHA replay cache and challenge collection are removed.
