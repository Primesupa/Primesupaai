## Primesupa desktop

A native window for the hosted Primesupa workspace on Windows, macOS and Linux.

### Install
- **Windows 10 / 11 (64-bit):** run `Primesupa-win-x64.exe`.
- **macOS:** open `Primesupa-mac-arm64.dmg` (Apple Silicon) or `Primesupa-mac-x64.dmg` (Intel) and drag Primesupa to Applications.
- **Linux (x64):** make `Primesupa-linux-x64.AppImage` executable and run it.

### First launch
These builds are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper warn on first run. On Windows choose **More info, then Run anyway**. On macOS use **right-click, then Open**.

### Verify your download
Compare the SHA-256 of the file you downloaded with `SHA256SUMS.txt` attached to this release.

### What is included
- Sandboxed window with context isolation and no Node integration.
- Only the Primesupa site and its sign-in providers load inside the window; every other link opens in your default browser.
- Microphone access for dictation is limited to the Primesupa site.
- Saved window size, single-instance behaviour and an automatic retry page when the service is starting up or you are offline.

### Known limits
- Requires an internet connection; there is no offline mode.
- Google may refuse sign-in inside embedded windows. GitHub, Discord and email sign-in are unaffected.
- No automatic updates yet: download the newest release to update.
