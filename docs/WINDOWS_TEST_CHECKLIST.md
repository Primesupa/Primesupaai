# Supacactus: Windows 11 test checklist

Status key: **Built** means the code exists and local automated tests pass. **Windows-tested** is filled in only after
it has been run on a real Windows 11 desktop. Nothing below is complete until that column says PASS.

Before testing: install the newest desktop build, finish setup, turn on Control mode, and set the pointer to "your mouse".
To see the numbers behind any result, type `diagnostics` in the Supacactus bar.

| # | Feature | Built | How to test | Expected result | Windows-tested |
|---|---------|-------|-------------|-----------------|----------------|
| 1 | Screen check after click, drag, shape, drawing | Yes | In Paint choose the **Select** tool, then ask "draw a circle". | The agent reports the drawing failed (nothing appeared), stops, and checks the tool. It does not say "done". | not yet |
| 2 | Same check, good case | Yes | Choose Pencil, ask for a circle. | Marks appear; the agent says it drew it, then looks at the picture. | not yet |
| 3 | Control state read-back (select/toggle/invoke) | Yes | Ask "select the Brushes tool" in Paint, then ask "which tool is selected?". | Result says result-confirmed only when the control reads as selected. If you pre-select another tool and it fails, it says unconfirmed. | not yet |
| 4 | Click that misses | Yes | Ask it to click a spot where nothing is clickable (empty desktop area). | Result is uncertain ("screen did not change"); the agent says it cannot confirm and looks. | not yet |
| 5 | Stale-frame refresh | Yes | Run any task, then `diagnostics`. | "refreshed stale frames" is 0 normally. Pause the PC's capture (lock screen briefly) and ask for a click: the count goes up. | not yet |
| 6 | Freshness limits by action | Yes | Drags, draws and clicks use 0.8 s; typing and keys 1.5 s; others 2.5 s. | Visible only through the stale-frame count in `diagnostics`. | not yet |
| 7 | Frame numbers | Yes | Run a task for 20 s, then `diagnostics`. | Capture frames/s, delivered frames/s and frame age are all shown. Capture near 2 to 5 per second is expected, not 10 to 15. | not yet |
| 8 | Model actually uses the latest frame | **No** | There is no test yet. "Delivered" only means handed to the live connection. | A separate probe is planned. Do not rely on this. | not built |
| 9 | Cancel on stop | Yes | Ask for a large drawing, press STOP mid-stroke, then click around on the desktop. | Drawing stops. Your mouse is not stuck pressed (no accidental dragging or selecting). Shift, Ctrl and Alt behave normally. | not yet |
| 10 | Cancel on a new typed instruction | Yes | While it draws, type "open notepad" in the bar. | The drawing stops, queued strokes are dropped, Notepad opens. Diagnostics shows "cancelled-obsolete" if any queued step was dropped. | not yet |
| 11 | Spoken interruptions | **No** | Say "stop" while it works. | Not supported as an instant stop: speech is only understood by the model, so it reacts after it hears you. Use the STOP button. | n/a |
| 12 | Diagnostics findings | Yes | Run a task with the Select tool wrongly chosen, then `diagnostics`. | A line "Finding (verification-failed)". Waiting on the mouse shows "Finding (waiting)". | not yet |
| 13 | Close with Save dialog | Yes (earlier) | Draw in Paint, ask it to close Paint. | It reports the Save dialog and asks you; it never picks "Don't save". | not yet |
| 14 | Window maximize / minimize / restore | Partly | Ask it to maximize, minimize and restore Notepad. | Window really changes state. Verification by window bounds is **not built yet**; the agent must look. | not yet |
| 15 | YouTube pause, resume, volume | **No** | Ask to pause a video. | Works through keys and clicks, but verification is a screen check only. Browser state (playing or paused, volume level) is **not built yet**. | not yet |
| 16 | DPI 125% and 150%, multiple monitors | **No** | Change display scale and click targets. | A central coordinate layer is **not built yet**. Existing mapping may be right or wrong; test and report where it misses. | not yet |
| 17 | Chess legal-move validation | **No** | Ask it to play a move on chess.com. | No rules engine yet. It reads the board by eye. | not built |
| 18 | Adaptive capture rate | **No** | n/a | Capture is a fixed ~400 ms loop. | not built |
| 19 | Structured world state | **No** | n/a | Not built. | not built |

Report any row that does not match, with the `diagnostics` text.
