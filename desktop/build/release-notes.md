## Supacactus engine rebuild

Supacactus now runs on a new task engine, inspired by the open-source BUA Dive agent architecture (MIT, credited in the app files).

### New
- **Real-time steering** — while Supacactus works, say "stop", "pause", "continue", or give a correction. It changes the running task instead of starting a second one.
- **Cancellation generations** — an action that was planned before you stopped or changed the task is dropped before it is sent, and held keys and buttons are released.
- **Action ledger and verification** — every click, drag and typed action is recorded as verified, uncertain or failed.
- **Local quick commands** — scroll, common shortcuts, minimise and maximise run instantly without waiting for the model.
- **Session memory** — a short local history of the current session; text typed into password-like fields is never stored.

### Unchanged
- Supacactus name, capsule, notes, permissions and everything else you already use.
