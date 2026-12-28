## Confirmed results, not just clicks

Supacactus now separates "the screen changed" from "it worked".

### New
- **Result read-back** — selecting a tool or toggling a control is checked on the control itself, and only a confirmed state counts as done.
- **Diagnostics findings** — the diagnostics text names the likely cause of a problem.

### Improved
- **Stop means stop** — stop and new instructions cancel queued actions and release held mouse buttons and keys.
- **Fresher frames** — strokes and clicks need a frame under 0.8 seconds old.

### Fixed
- **Stuck mouse button** — a stroke that fails half way now always releases the button.
