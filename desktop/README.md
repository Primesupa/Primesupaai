# Primesupa desktop

A small Electron shell that opens the hosted Primesupa app in its own window (Windows, macOS, Linux).
It contains no secrets and no server code: all data and sign-in stay on the hosted service.

## Run locally
    cd desktop
    npm install
    npm start                      # opens https://uml-studio-6lko.onrender.com
    PRIMESUPA_URL=http://localhost:8080 npm start   # point at a local backend

## Build installers
Installers are built by the "Desktop build" GitHub Actions workflow:
- Manual run (Actions tab, "Desktop build", Run workflow) uploads installers as workflow artifacts.
- Pushing a tag named `desktop-vX.Y.Z` also publishes them, with `SHA256SUMS.txt`, on a GitHub Release.

Installers are unsigned, so Windows SmartScreen and macOS Gatekeeper show a warning on first run.
Signing needs a paid certificate; add it later through repository secrets (never commit it).

## Security model
Sandboxed renderer, context isolation, no Node integration, no preload. Only the app origin and the
sign-in providers load in the window; all other links open in the system browser. Only microphone
(for dictation) and clipboard write are granted, and only to the app origin.
