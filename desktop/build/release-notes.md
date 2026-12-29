## Reliable focus, real plans and a ready check

Fixes the Notepad and chess problems found in testing on Windows.

### New
- **Ready check** — Supacactus reads the screen to tell blank, loading and ready apart, instead of guessing that a page is still loading.
- **Real plan** — the bar lists the plan steps as done, current and pending.

### Improved
- **Reuses open apps** — asking for an app that is already open brings its window forward instead of opening another copy.
- **Honest waiting** — the status shows how long the model has been quiet instead of a fixed idle message.

### Fixed
- **Window focus failed** — focusing, closing and resizing windows was rejected for most windows because their handles were checked as if they were coordinates.
