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
- Manual run (Actions tab, "Desktop build", Run workflow) uploads installers and update metadata as workflow artifacts.
- Pushing a tag named \`desktop-vX.Y.Z\` publishes installers, platform update metadata and SHA256 checksums on a GitHub Release. The tag must match this folder's package.json version.
- Desktop versioning is independent of the hosted web app's root VERSION. Bump desktop/package.json for desktop releases.

## Automatic updates
- Packaged Windows (NSIS) and Linux (AppImage) builds check GitHub release metadata when they start and every six hours.
- The app shows a Primesupa update window with the release notes, download progress, **Update now**, and **Later**. It downloads only after the user chooses Update now; **Restart and install** applies the completed download.
- The updater needs internet to check GitHub and download an update. Existing app features may still require their own internet connection.
- macOS builds can detect and announce releases, but automatic installation is disabled until the app is code-signed. The update window opens the release page instead.
- Existing 1.0.0 desktop installs do not contain the updater. They must install 1.0.1 manually once; later Windows/Linux releases can update in-app.

Update metadata is currently unsigned. electron-updater verifies each downloaded artifact's SHA-512 hash, while HTTPS protects the metadata feed. Before broad public distribution, add an Ed25519 update-manifest signing key as a GitHub Actions secret and embed its public key in future builds.

## Security model
Sandboxed renderer, context isolation, no Node integration, no preload for the hosted app window. The separate local update window has a narrow contextBridge API for update actions only. Only the app origin and sign-in providers load inside the main window; all other links open in the system browser. Only microphone (for dictation) and clipboard write are granted, and only to the app origin.
