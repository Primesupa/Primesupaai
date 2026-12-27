## Supacactus sees dialogs and finishes properly

Closing an app now waits for the Save changes question, and it looks again right after each action.

### New
- **Close with a check** — after closing it reports whether the window closed or a dialog appeared, and asks you before choosing Do not save.
- **Late looks** — extra frames right after each action, then at half a second and one second.

### Improved
- **Live view** — regular frames are a little faster and none are dropped when two land close together.
- **Training** — dialogs, closing with the cursor, trusting the newest frame, and recovering without asking you to repeat.

### Fixed
- **Closing Paint** — it said it was done while Save changes was still open.
