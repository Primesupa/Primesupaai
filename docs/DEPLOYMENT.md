# Deployment notes

Primesupa runs as a single Java 17 process in a Docker container on Render.

## Render environment

Set these in the Render service environment. Never put real keys in GitHub:

- `GEMINI_API_KEY` — required for model replies; create it in Google AI Studio.
- `GEMINI_MODEL` — defaults to `gemini-3.5-flash-lite`.
- `TAVILY_API_KEY` — optional; enables authenticated web research. The current integration can also attempt keyless search.
- `PORT` — supplied by Render (the Blueprint uses 10000).
- `WORKSPACE_DIR` — defaults to `workspace`.
- `SUPPORT_EMAIL` — optional support inbox override; defaults to `hello.fleurbyte@gmail.com`.
- Signed-out support requests use the existing `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` settings. Signed-in users skip the challenge.
- Support email delivery uses the existing email configuration. If email delivery is not configured, tickets are still stored and the form reports that the email notice is delayed.

The Render Blueprint is configured for Gemini only. There is no OpenRouter client in the active request path and no paid-provider fallback. A Gemini quota error is returned to the user rather than switching providers.

## Local

1. Copy `.env.example` to `.env`.
2. Add a Google AI Studio key as `GEMINI_API_KEY`.
3. Optionally add `TAVILY_API_KEY`.
4. Build and test: `mvn --batch-mode -f backend/pom.xml clean verify`.
5. Run: `mvn --batch-mode -f backend/pom.xml exec:java`.

The HTTP server can start without a Gemini key so the static UI and health endpoint remain available; chat requests return a clear configuration error until the key is set.

## Current deployment limitations

- Render free instances may sleep and need time to wake.
- The process uses local workspace storage; generated files are not guaranteed to survive redeploys or instance replacement.
- Browser chat history is local to one browser profile and is not synchronized.
- There is no account authentication or per-user data isolation. Treat this as a public demo, not a private multi-user workspace.
- Rate limiting and abuse monitoring need production-grade shared storage before horizontal scaling.
- Verify model availability, free-tier quotas and Google's current data-use terms before changing model configuration.
