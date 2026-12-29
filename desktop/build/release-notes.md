## Fixes input errors and lost frames

Fixes the mouse and keyboard failures from 1.8.56 and makes the status panel honest.

### New
- **Real error reasons** — a failed action now shows why it failed instead of a generic internal error.

### Improved
- **Frame recovery** — one failed screen capture no longer stops the picture; capture retries, restarts and only stops after repeated failures.
- **Honest status** — the header, action list and counts agree, and Verified only appears for checked results.

### Fixed
- **Every action reported internal-error** — a mistyped variable made each mouse and keyboard action throw after it ran; this is fixed and now tested against the real main process code.
