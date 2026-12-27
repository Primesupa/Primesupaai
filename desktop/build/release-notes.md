## Supacactus sees live and checks its work

Every captured frame now reaches the model, and it must look before saying something is done.

### New
- **Real live view** — the model used to get one frame a second whatever we captured. Each frame is now pushed the moment it is taken.
- **Look now** — a fresh look at the screen before it reports a result or answers are-you-sure.

### Improved
- **Accuracy** — it prefers named controls over guessed clicks, checks the right tool is selected, and looks after each drawing layer.
- **Readability** — live frames are 768 by 432 so small icons stay clear.

### Fixed
- **Saying done without checking** — it claimed a mouth, a cleared canvas and a volume change that never happened.
