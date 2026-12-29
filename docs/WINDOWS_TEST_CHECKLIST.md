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
| 20 | Waiting is active, not terminal | Yes | Start a game against a computer opponent on a chess site and ask it to play. After its move, do not say anything. | It calls wait_for_change; when the opponent moves it looks again and plays on without being told. The bar shows "Waiting for an outside event" then "Change detected, checking". | not yet |
| 21 | Safety net for a quiet model | Yes | Same game; if the model stops without calling wait, watch the bar. | Within about 6 to 20 seconds of a settled screen change the app wakes it ("Screen changed, asking to continue"). Never more than 3 times in a row; none after the task is marked done. | not yet |
| 22 | Repeated failing action | Yes | Ask it to move a piece where clicking does nothing (or toggle between click and drag). | After 3 identical tries with no confirmed result the result tells it to switch method (click then click versus drag). After 5 it must tell you what blocks it. | not yet |
| 23 | New or closed window detected while waiting | Yes | Ask it to wait for a Save dialog or a download window. | The wait returns changed and names the new window. | not yet |
| 24 | Animation is ignored | Yes | Ask it to wait while a video plays in a corner. | It does not wake on every frame; a screen that keeps moving returns "never settled" instead of a false change. | not yet |
| 25 | Task state follows reality | Yes | Give a two-step task and interrupt it with a new typed instruction. | Old objective is replaced; the bar phase changes to "New instruction received". | not yet |
| 26 | Focus an existing Notepad window | Yes | Open Notepad by hand, then ask it to focus Notepad. | Notepad comes to the front; the panel shows `focus` as Verified or Sent, never `internal-error`. | not yet |
| 27 | Type into Notepad | Yes | Ask it to type three lines. | The text appears exactly; the action chip is not Failed. | not yet |
| 28 | Click a known coordinate | Yes | Ask it to click a visible button (for example Notepad's File menu). | The menu opens; verification is Verified. | not yet |
| 29 | Key and shortcut | Yes | Ask it to press Enter, then Ctrl+S. | A new line appears, then the Save dialog. | not yet |
| 30 | Held keys and buttons are released | Yes | Start a drag or a held key, then press STOP. | Afterwards Shift and the mouse buttons are not stuck. | not yet |
| 31 | Browser focus and click | Yes | With Chrome open, ask it to focus the browser and click a visible link. | The link opens; the panel names the browser window. | not yet |
| 32 | Drag | Yes | In Paint, ask it to drag a line. | A line appears; verification is Verified. | not yet |
| 33 | A new frame follows every action | Yes | Do any action, then type `diagnostics`. | Frames keep arriving after the action (no "stale" growth); the result carries a fresh frame. If not, the action says so. | not yet |
| 34 | Open app twice | Yes | Open Notepad, then ask it to open Notepad again. | The same window is reused; a second one opens only when asked for a new window. | not yet |
| 35 | Panel agrees with itself | Yes | Run any task with one failing action. | The header, the action chips and the counts say the same thing; "Verified" appears only for actions that were verified. | not yet |

Report any row that does not match, with the `diagnostics` text.
