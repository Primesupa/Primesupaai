# Implementation report — 4 December 2026

## Delivered
- Always-visible **Sign in with Google** option and official GIS button integration when configured.
- Clear fallback instructions until a real Google OAuth Web Client ID is supplied.
- Replaced Cloudflare Turnstile with self-hosted ALTCHA v3.8.0 (MIT) and the official Java verifier.
- Bundled the widget locally; no Cloudflare keys or external CAPTCHA service are required.
- Signed, five-minute, action-bound challenges with one-time replay protection and tests.
- Improved phone layout, safe-area spacing, touch targets, message scrolling, account actions and mobile drawer navigation.
- Render Blueprint now waits for CI checks before auto-deploying.

## Required Google setup

Create a **Web application** OAuth 2.0 client in Google Cloud Console, authorize `https://uml-studio-6lko.onrender.com` as a JavaScript origin, then set the public client ID as Render's `GOOGLE_CLIENT_ID`. No client secret is needed for GIS ID-token sign-in. I cannot create credentials in your Google Cloud account without access to it.

## Deployment safety

Render was configured as `autoDeployTrigger: commit`, which caused intermediate commits to build before CI completed. The repository Blueprint now uses `checksPass`. Confirm the live service setting is **After CI Checks Pass** in Render if the Blueprint has not synchronized.

## Scaling note

The ALTCHA replay cache is in memory and assumes the current single-instance Render configuration. Move it to shared storage before adding instances.
