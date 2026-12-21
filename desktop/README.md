# Primesupa desktop

A small Electron shell that opens the hosted Primesupa app in its own window (Windows, macOS, Linux).
It contains no secrets and no server code: all data and sign-in stay on the hosted service.

## Run locally
    cd desktop
    npm install
    npm start                      # opens https://primesupa.onrender.com
    PRIMESUPA_URL=http://localhost:8080 npm start   # point at a local backend

## Build installers
Installers are built by the "Desktop build" GitHub Actions workflow:
- Manual run (Actions tab, "Desktop build", Run workflow) uploads installers and update metadata as workflow artifacts.
- Pushing a tag named `desktop-vX.Y.Z` publishes versionless installer filenames, platform update metadata and SHA256 checksums as a GitHub Release. The tag must match this folder's package.json version.
- Desktop versioning is independent of the hosted web app's root VERSION. Bump desktop/package.json for desktop releases.

## Automatic updates
- Packaged Windows (NSIS) and Linux (AppImage) builds check the authenticated Primesupa update service at startup and every six hours.
- Update checks run only after the user signs in to Primesupa. The Electron main process reads the HttpOnly session cookie from its own session store and sends it only to the same-origin update endpoint.
- The backend verifies the session, then reads the GitHub Releases of this repository (using the optional server-only `GITHUB_RELEASE_TOKEN` when one is set). That token is never shipped in the app, renderer, installer, or update metadata.
- The update window shows release notes and offers **Update now**, progress, **Restart and install**, and **Later**. Downloads start only after the user chooses Update now.
- macOS can download its DMG through the authenticated service. Because these builds are not code-signed, the user must open the DMG and manually replace Primesupa in Applications; automatic replacement is not enabled.
- New users download their first installer from the signed-in [Primesupa desktop download page](https://primesupa.onrender.com/desktop-download.html). Existing 1.0.0 and 1.0.1 desktop installs do not contain this authenticated feed integration and must be replaced once with 1.0.2; subsequent Windows/Linux releases can update in-app.

### Server setup
This repository is public, so release metadata is readable without a credential and **no token is required**. If you later make the repository private, create a fine-grained personal access token limited to it with **Contents: Read-only** permission and add it to the Render web service as `GITHUB_RELEASE_TOKEN`. Keep any such token only in Render's environment settings; never paste it into source files, desktop configuration, or frontend code.

The hosted update endpoint serves only stable `desktop-vX.Y.Z` release assets and only to authenticated Primesupa sessions. It does not expose GitHub release URLs or asset IDs to the app.

## Security model
Sandboxed renderer, context isolation and no Node integration. The hosted app window gets one small, frozen bridge (`app-preload.js`) that exposes only screen sharing (list, capture, live session), and every call is re-checked in the main process against the app origin. The separate local update window has a narrow contextBridge API for update actions only. Only the app origin and sign-in providers load inside the main window; all other links open in the system browser. Only microphone (for dictation) and clipboard write are granted, and only to the app origin.
