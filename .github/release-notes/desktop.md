## Primesupa desktop

A native window for the hosted Primesupa workspace on Windows, macOS and Linux.

### What's new in the updater-enabled desktop line
- Checks published GitHub release metadata at startup and periodically while online.
- Displays release notes in a dedicated Primesupa update window.
- Downloads only after the user chooses **Update now**, with visible progress.
- Installs after the user chooses **Restart and install**.
- Supports automatic updates on Windows NSIS and Linux AppImage; macOS release detection is available, while installation awaits code signing.

### Install
- **Windows 10 / 11 (64-bit):** run the Primesupa Windows installer.
- **macOS:** open the matching Apple Silicon or Intel DMG and drag Primesupa to Applications.
- **Linux (x64):** make the AppImage executable and run it.

### Verify your download
Compare the SHA-256 of the file you downloaded with SHA256SUMS.txt attached to the release.

### Known limits
- Internet is required for release checks and update downloads.
- These builds are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper may warn on first run.
