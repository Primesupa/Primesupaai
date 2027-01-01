# Changelog

## 1.12.42

- Agent dropdown is now placed by measuring the space around the composer: it opens above or below, is capped in height and scrolls inside, and follows window resizes and sidebar changes.
- Removed the old glowing scroll rail and logo orb on the right of the conversation.
- The composer disclaimer is generic by default; the diagram warning appears only when the chat contains a diagram.
- Conversation and composer share one wider column that adapts to the window.
- Compact composer (52px), smaller controls, multi-line input capped with internal scrolling.

## 1.12.41

- Fix: synchronize the live dictation script cache key in the main app with VERSION; retain the existing dictation regression assertion.

## 1.12.40

- Fix: synchronize the desktop download page JavaScript and CSS cache keys with VERSION; keep the existing regression test enforcing both references.

## 1.12.39

- Fix: synchronize the Help Center content cache key and frontend asset cache keys with VERSION after CI exposed a stale Help Center reference.
## 1.12.38

- Fix: synchronize all frontend asset cache keys with VERSION, including the live dictation bundle; CI exposed a stale cache key in the dictation regression test.

## 1.12.37

- Fix: synchronize the standalone Help Center content cache key with VERSION; add a regression-checked release commit.

## 1.12.36

- Release: include the chat auto-follow reliability changes in a versioned frontend commit so the required build guard can validate the release.

## 1.12.35

- Chat: harden automatic following after viewport and message layout changes, and prevent stale programmatic-scroll tracking from masking later manual input.

## 1.12.34

- Desktop: synchronize the download page asset cache versions with the current release.


## 1.12.33

- Chat: make the conversation wrapper a flex scroll viewport, pause auto-follow on every real upward scroll (even within the near-bottom tolerance), and synchronize the Help Center asset cache with the release version.


## 1.12.32

- Chat: make the message pane the single vertical scroll owner, allow wheel/touchpad/keyboard/scrollbar input over all message content, and follow streamed replies only while the reader remains near the bottom. Code panes retain horizontal scrolling without trapping vertical page movement.


## 1.12.31

- Agents: the composer now has an agent selector (Auto, Research, Coding, Computer, Planning, Security, Creative) in place of the old mode picker. Auto reads the intent of each request with a short routing call and picks one specialist, or several coordinated by the Planning Agent; a manual choice stays until you change it. The reply shows which agents, specialists and skills ran.
- Plugins: a new Plugins entry in the sidebar (below Image Studio) opens a workspace with Explore, Installed, Agents, Skills and Tools & Integrations. Install, uninstall, turn on or off, and add custom instructions to an agent. State is saved on your account and read by the agent runtime on every chat.
- 54 skills and 23 specialists adapted from Everything Claude Code (MIT) are available, with a safety scan on import. Only their written instructions are used; no scripts, hooks or commands from it run. Two were refused by the scan.
- Turning a built-in tool off (for example Web search) removes it from what the model can call.
- American Era is removed everywhere: the picker, the settings, the backend prompt and mode update, and the help text. Older chats still load.

## 1.12.30

- Supacactus notes are now a plain floating text bubble with one small dot on its edge. While the words are being written the dot travels around the edge; when the text is complete it glides to a resting place beside the note and stays still. No icons, labels or close button (clicking an information note dismisses it; permission requests use plain-text answers).
- Conversation versus action: the live model decides from intent (not keywords) whether to answer in a note (`notify_user` kind `answer`, up to 600 characters) or work silently. Mixed requests act first, then answer. Notes can also sit left or right of the capsule and avoid the mouse pointer.
- The capsule is smaller, and its X now quits: it stops any running task and hides the capsule.
- Image Studio is now a full-screen editor: top bar (Image, Fit, Download, Share, Adjust, Close), a floating tool bar (Markup, Comment, Remove BG, Erase, Resize, Undo, Redo, Reset) and a Describe edits composer that sends the picture to chat. All earlier controls (rotate, flip, crop, sliders, filters) live in the Adjust panel.

## 1.12.29

- Supacactus is now silent. Model audio is muted at the connection, the audio element and the host window, and the model's own words are no longer shown anywhere. Microphone input is unchanged.
- New structured note system: a communication hub (priority, de-duplication, one bubble at a time) feeds a single reused transparent, non-focusable overlay window beside the capsule. Permission requests and critical problems persist until answered; information notes dismiss themselves or on click. Completion notes appear only after the result is verified.
- New `notify_user` tool for the live model (discovery, approach, question, error, explanation). The capsule remembers its position and recovers when a monitor is unplugged.

## 1.12.28

- Fixed a crash that I introduced in 1.12.27: a mistyped variable (`guardNoteFull`) made every Supacactus mouse and keyboard action throw a ReferenceError after it ran, so actions that worked were reported as `internal-error`. The handler is now covered by a test that runs the real main process code with Electron stubbed.
- Input errors now carry their real reason (error name and message, and the action) instead of the generic "Error invoking remote method", and the panel shows it.
- The panel header, action chips and counts come from one result. "Verified" is only said when the screen check confirmed the result; actions that were sent but not checked count as "Sent", not verified.
- Screen frames: one failed or hung capture no longer silently stops all later frames or ends the session. Captures and frame decoding time out, failures are counted, capture restarts after 3 and 6 failures in a row, and the session only stops after 10. `look_now` no longer says frames were sent when none were, and every action result says whether a new frame was captured after it.
- `check_ready` samples must be new captures (new sequence numbers, taken after the call started); repeated or older samples are dropped and reported.
- The app now tracks real model requests: active, slow (8 s), timed out (45 s) and idle are different states in the panel.
- Updated the local-only visual test for the new welcome screen (no suggestion cards, "Message Primesupa" composer) and fixed a timing race in its Image Studio test. Eight other tests in that file were already failing before this change (sign-in, account menu, command palette, profile, dictation) and were not touched.

## 1.12.27

- Fixed the Notepad failure `focus · invalid-input`: window handles were checked with the small-number limit meant for coordinates, so any window whose handle was 100000 or more could not be focused, closed, maximised or minimised. They are now validated as real window handles, and the helper accepts the full range.
- open_application now reuses a window that is already open (and brings it to the front) instead of starting another copy; new_window true opens a second one on purpose. This stops the extra Notepad windows.
- The plan is real: task_status takes a plan (3 to 8 steps) and a completed count. The bar shows the steps as done, current and pending, and the app asks the model for a plan if it has acted twice without one.
- New check_ready tool: reads the pixels and the window title and answers blank, loading or ready (with a moving flag), so a page that is visibly loaded is no longer treated as still loading. It is generic and has no site-specific rules.
- The status line no longer says "Idle, waiting for the model" during a task. It shows how long the model has been quiet, and says so honestly when it is more than 20 seconds.
- New prompt rules for saving and verifying a file (one known path, reopen the same file, compare line by line) and for never guessing "still loading".
- Welcome screen: removed the four suggestion cards (the sidebar quick start stays). The composer placeholder is now "Message Primesupa".

## 1.12.26

- Message editing: your own messages now have Edit next to Copy. Editing opens the message in place, and saving cuts the conversation back to that message, removes the replies after it and asks again.
- Stop generating: the send button turns into a Stop square while a reply is being made. Click it or press Esc to cancel the request at once. Your message and attachments come back into the box.
- Toasts replace browser alert pop-ups, with success, info, warning and error styles. Tooltips show on hover and keyboard focus, with shortcuts where they exist. The chat history and opened chats show loading skeletons.
- Image Studio has a new layout: header, history bar, canvas, an inspector with Transform, Adjust and Filter, and a footer with Download and Attach. It fits phones. The editor itself is unchanged (this repository has no miniPaint; Image Studio is the built-in canvas editor). Ctrl+Z, Ctrl+Y and Esc work inside it.
- Supacactus (desktop 1.8.55): a live status panel in the bar showing what it sees (window and frames sent), the objective and plan the model declared, what it is doing now, the latest actions as running, done, unsure, failed, waiting or cancelled, and the last error. Every line comes from real agent events.
- Supacactus bar, setup and settings windows use the same colours, buttons and focus rings as the web app.

## 1.12.25

- Supacactus can now wait properly. A new wait_for_change tool watches the screen and the window list and returns when something meaningful changes and settles (an opponent moves, a page loads, a dialog opens). Animations and blinking cursors are ignored.
- The app keeps the task itself: objective, state (working, waiting, blocked, done) and the history of attempts. If the model goes quiet while the task is open and the screen has changed, the app tells it. This is limited so it cannot loop.
- Repeating the same failing action now triggers a change of method (click then click versus drag), and after five tries a request to tell you what is blocking.
- The bar shows the real phase: waiting for an outside event, change detected, verifying, task completed.

## 1.12.24

- Sidebar now has Search chats and Settings rows, plus a Supacactus row in the desktop app. They use the existing search, settings and Supacactus controls.
- Code blocks in chat are syntax-highlighted in dark and light themes. Copy code still copies the exact original text.

## 1.12.23

- Supacactus now tells apart three things: the screen changed, Windows accepted the action, and the control really reads as the intended state. Tool and brush selection is read back from the control, and only a confirmed state counts as done.
- Stop and new instructions now cancel running and queued actions and always let go of held mouse buttons and modifier keys, including a stroke that fails half way.
- Frames older than 0.8 s (strokes and clicks), 1.5 s (typing and keys) or 2.5 s (other actions) are refreshed before acting.
- Diagnostics now names the likely cause: stale screenshots, delivery, slow model, failed action, failed verification, or waiting on you.
- Added docs/WINDOWS_TEST_CHECKLIST.md with the expected result for every feature and what is not built yet.

## 1.12.22

- Diagnostics: type "diagnostics" in the Supacactus bar to see capture frames per second, frames handed to the model, frame age, model wait, action and verification times, and verified, uncertain and failed counts. Numbers only, nothing from the screen is kept.
- Before acting, Supacactus refreshes its view if the newest frame is more than 2.5 seconds old.

## 1.12.21

- Supacactus now checks the real screen after every click, drag, shape and drawing. The result says verified, uncertain or failed, and a drawing that left no marks is reported as failed so the agent stops and fixes the tool instead of claiming success.
- New 3D chessboard drawing template, web-image copy and paste workflow, and chess tips.

## 1.12.20
- New calmer look in the style of the ChatGPT desktop app: a lighter sidebar with plain rows, a roomier chat area, a single rounded message box with the attach button, microphone and send button inline, and suggestion chips instead of large cards.
- The animated stars and the arrival comet are gone. The background is now the still dark planet from the Terms and Privacy pages (plain white in light mode).

## 1.12.19
- Supacactus: it now really sees live. The video to the model was fixed at 1 frame per second no matter how fast frames were captured; every captured frame is now pushed to the model as soon as it is drawn.
- Supacactus: a new look-now tool and an evidence rule, so it checks the screen before saying something worked, exists, is cleared or is done, and answers are-you-sure questions from what it sees.
- Supacactus: prefers real named controls (invoke or select a control by name) over coordinate clicks, and has a drawing checklist (right tool selected, look after each layer, no done until every part is there).
- Supacactus: live frames are 768 by 432 again so small icons stay readable.

## 1.12.18
- Supacactus: learned app notes are now kept in a small file on your computer (shortcut hints only, 30 days) instead of browser storage.

## 1.12.17
- Supacactus: no longer limited to known apps. For an app it has never seen, app_help looks it up on the web, answers at once, and remembers the notes on this computer for 30 days. It also learns in the background when it opens an app or switches to a window.
- Supacactus: built in notes grow to 41 groups of apps and topics (chat apps, design tools, game engines, IDEs, media players, Settings, screenshots, PDF and more).
- Supacactus: new training for any app or website (universal patterns, inspect controls, cookie banners, never typing passwords), every language and script, and slowing down for things that cannot be undone.

## 1.12.16
- Supacactus: built in know-how for about 25 apps and topics (Windows, Paint, browsers, YouTube, Spotify, Explorer, Word, Excel, PowerPoint, VS Code, terminal, Discord, FL Studio, Ableton and other music apps, Photoshop, video editors, OBS, Blender, Steam, Settings, mail, meetings) with hundreds of shortcuts, workflows and download pages, through a new instant app_help tool.
- Supacactus: when an app is not installed (for example asking for a beat with no music app), it opens a working web tool or the official download page and suggests alternatives instead of failing.
- Supacactus: long writing appears piece by piece while it is being written, in any language, and can be saved as a file. Text up to 6000 characters per call.
- Supacactus: smaller live frames (640 by 360) taken a little more often, and more typed commands run instantly (open YouTube, Gmail, GitHub and more, search Google or YouTube).

## 1.12.15
- Supacactus: no longer says a window is closed while a Save changes question is open. After a close it waits, reports any dialog that appeared, and asks you before choosing Do not save.
- Supacactus: sees more, sooner. Extra frames arrive right after each action and again half a second and one second later, the regular frames are a little faster, and a frame is no longer dropped when it lands just after another.
- Supacactus: new training on dialogs, closing with the visible cursor, trusting the newest frame, and fixing problems itself instead of asking you to repeat the command.

## 1.12.14
- Supacactus: a built in drawing library of 28 detailed subjects (cars, planes, skyscrapers, skylines, houses, trees, fire, explosions, smoke, faces, cats, rats with beards, birds, fish and more). Each one varies with a seed, so a picture is never the same twice, and scenes are built by layering them.
- Supacactus: drawings now keep true proportions on any screen, so wheels and suns stay round.
- Supacactus: stronger artist training for composing scenes.

## 1.12.13
- Supacactus: can now really draw. A new drawing tool traces curves, so a sports car gets a body, windows, wheels with spokes, lights and shading instead of a few squares and circles. It is trained to plan a picture in layers like an illustrator.
- Supacactus: typed commands such as open Spotify, open youtube.com, pause, next song and volume up now run instantly without waiting for the model.
- Supacactus: new training on colour, hatching shading, perspective and subject recipes (animals, vehicles, scenes).

## 1.12.12
- Supacactus: keeps working in the right window. If you switch away with Alt+Tab, it brings its task window back before the next action, so keys and clicks never land in another app.
- Supacactus: edits instead of drawing over. It now selects, confirms, then deletes as separate steps, replaces by deleting the old one first, and can move or undo.
- Supacactus: looks things up quietly when it does not know an app, through a new quick background search.
- Supacactus: much faster. The app list is saved and ready at once, screen frames are smaller and twice as frequent, and a fresh frame is taken right after every action.
- Supacactus: a new, clearer cursor with a name chip, and stronger training for shortcuts, tabs, settings and fixing problems.

## 1.12.11
- Supacactus: knows Windows far better. It opens apps and games from the Start menu and from Desktop shortcuts (Rocket League and similar), uses the Windows key, maximizes and minimizes windows directly, and knows which window you are in when two of the same app are open.
- Supacactus: a stop during start-up no longer blocks the next start, so reopening after Stop works.
- Supacactus: the orb turns into a Siri-style wave line while someone talks, and into notes turning on a round staff while music plays.
- Supacactus: guidance for typing in Paint, switching tabs, full-screen video and unfamiliar apps.

## 1.12.10
- Supacactus: clicks now use the real pointer by default. The background mode was ignored by modern apps such as Paint, so a click was reported as done without doing anything. Background is now an experimental option that skips modern apps.
- Supacactus: faster drawing and pointer moves (finer system timer, fewer pauses), and the assistant now checks the screen before saying it is done.

## 1.12.9

- Test update for the longer teaching-note text limit. No change for users.

## 1.12.8 — Visible cursor, less lag, teaching and memory

- **Cursor fix:** the Supacactus cursor never appeared because its script loaded before the cursor existed. It now shows, as a small black arrow with a white outline that glides fast and shrinks when it clicks, and fades away when idle.
- **Less lag:** Supacactus is told to act first and talk less, the mouse helper starts before the first action, timeouts follow the length of the action, and Fastest is the default model speed again. Each action chip now shows how long it took.
- **Teach me:** ask Supacactus to teach or show you and it draws step-by-step notes with a circle or arrow on the exact control, then offers to do it for you.
- **Memory:** it remembers your recent actions on this computer only (encrypted where Windows allows), so "go back" and "do that again" work. Turn it off or clear it in settings.
- **Faster releases:** the macOS build moved to its own workflow, so the Windows and Linux release no longer waits for the macOS queue.

## 1.12.7 — Supacactus uses its own pointer

- **Your mouse stays yours:** clicks and scrolls are now sent straight to the app under the target, so your own pointer does not move. The orange Supacactus cursor shows where it acts. If a click has no effect it retries once with the real pointer, and the Pointer setting can switch back to your mouse. Drawing still uses your mouse.
- **Faster:** no more waiting for you to stop moving your mouse for clicks and scrolls, shorter glides and clicks, and a new run_actions tool that runs up to 12 steps in one call (for example click, ctrl+a, backspace, type, enter).
- New Pointer option in Supacactus settings.

## 1.12.6 — Smarter Supacactus

- **Planning:** Supacactus now plans a multi-step request first and carries it out without stopping after each step.
- **Keyboard shortcuts first:** it knows the YouTube, browser and editing shortcuts (f fullscreen, m mute, space pause, ctrl+a, ctrl+backspace and more) and prefers them to aiming the mouse.
- **Deleting text:** clear a whole box with click, ctrl+a, backspace; delete one word with a double-click and backspace.
- **Games:** a new play_sequence tool holds several keys at once and moves the mouse, so movement is smooth instead of go-stop-go.
- **Orb colours:** sky blue and black.
- **Own cursor:** the orange Supacactus cursor shows when it acts and fades away when idle. Your pointer goes back to where it was after a drag.
- **Smarter default:** model speed now defaults to Balanced.

## 1.12.5 — Supacactus

- **Supacactus** is the new name for the desktop agent mode. It no longer opens at startup: press the hotkey (Ctrl+0 by default) or click the new Supacactus button at the bottom left of the app, next to your profile.
- A first-run welcome tour explains how to open it, what it can and cannot do, and asks for permission once on a single Allow screen with a Learn more link to the privacy page.
- The agent bar is now just the Primesupa orb. Click it for a small typing bar; a Listening badge with a stop button shows while it works.
- New Supacactus settings: choose the hotkey, model speed, mouse speed and custom instructions, turn access off, or replay the tour.
- Mouse fix: clicks and drags now use real pointer input, so drawing in Paint and clicking videos in a browser register properly.
- The live session accepts a model speed and short custom instructions from settings.

## 1.12.4 — 2026-12-25

- Desktop agent: opening apps and websites is much faster because it no longer takes a screenshot of every window to find the new one.
- Desktop agent: if the fast input helper does not respond, it automatically falls back to the slower one-action-at-a-time helper instead of failing and retrying forever.
- Desktop agent: a stuck action can no longer block the actions after it (30 second limit), and errors always show in the recent-actions list.

## 1.12.3 — 2026-12-25

- Desktop agent: it finishes the whole request (for example type a search, press Enter and read the results) instead of waiting for you to say "keep going".
- Desktop agent: shapes are drawn properly. A new draw-shape action holds the mouse and traces circles, squares, stars and more.
- Desktop agent: long text is pasted instead of typed key by key, so letters are no longer dropped.
- Desktop agent: actions are much faster because one helper stays running, and your own pointer returns to where it was after a click or scroll.
- Desktop agent: it can create, rename, open and list files on the Desktop, Documents and Downloads folders, and notes no longer time out waiting for a confirmation.
- Desktop agent: it can hold keys down for games, and it runs one action at a time so two requests cannot crash each other.
- Desktop agent: it now knows who built it and answers questions about Primesupa and the Fleurbyte team.

## 1.12.2 — 2026-12-25

- Fix the live desktop agent tool list so the new click, type and scroll tools build and deploy.

## 1.12.1 — 2026-12-25

- Desktop agent: it now really clicks, drags, scrolls, types and presses shortcuts, so it works in browsers, YouTube, Discord and Paint instead of only highlighting things.
- Desktop agent: it can close and focus apps by name.
- Desktop agent: ordinary actions no longer ask for confirmation. Only deleting, paying and uninstalling ask on screen, and messages are confirmed by voice before they are sent.
- Desktop agent: the Mute button now really mutes the microphone.
- Desktop agent: the toolbar rectangle is gone. The Primesupa orb stays in the same place and a slim input appears under it.

## 1.12.0 — 2026-12-24

- Desktop agent: a new small orb at the top-centre of the screen replaces the big toolbar. Click it or press Ctrl + 0 to talk or type.
- Desktop agent: the assistant runs in the background, so typing a request no longer pulls the main app to the front or loses your text.
- Desktop agent: say "open Paint" or "open Discord" and Primesupa finds the installed app and opens it. If it isn't installed, it opens the website in your browser instead.
- Desktop agent: a visible Primesupa cursor glides to each control before it acts. Moving your mouse pauses it until you stop.
- Desktop agent: the whole screen is shared at a higher quality, and it can work across several windows, including zooming Maps with the + and - keys.
- Desktop agent: Esc twice within a second stops it. Sending a reply or message asks you first.
- Desktop agent: one Allow button sets up screen, microphone and computer access.

## 1.11.59 — 2026-12-24

- Desktop agent: the floating bar no longer opens partly off the right edge of the screen; it grows leftwards and stays fully visible.
- Desktop agent: the shortcut to show or hide the bar is now **Ctrl + 0**.

## 1.11.58 — 2026-12-23

- Desktop agent workspace: folder containment is checked with a case-insensitive relative path, so Windows drive-letter and short-name differences cannot cause false "invalid path" errors.

## 1.11.57 — 2026-12-23

- Desktop agent workspace: folder containment now uses the operating system's own real path on both sides, fixing "invalid path" errors on Windows.

## 1.11.56 — 2026-12-23

- Desktop agent: the private agent workspace works on Windows folders whose real path differs from the stored one (short 8.3 names, symlinks, drive-letter case). Reads and writes were rejected as "invalid path" there.

## 1.11.55 — 2026-12-23

- Desktop agent: Control Mode's **Allow once / Cancel** buttons now work. A scoping mistake meant the approval never reached the app, so every action timed out as denied.
- Desktop agent: the live session can now reach the model service. The page's content policy was blocking the connection.
- Desktop agent: **Escape** is only claimed while an agent session is running. Before, it was taken away from every other app all the time.
- Desktop agent: the floating bar grows to fit its content, so the confirmation prompt is never cut off when Access or the action log is open.
- Desktop agent: Guide overlay labels are readable and circles stay round on widescreen displays (they were drawn on a stretched grid).
- Desktop agent: square-edged bar with an orange accent, matching the rest of the app.

## 1.11.1 — 2026-12-23

- Fixed: asking "What are you seeing on my screen?" no longer returns the standard "I'm Primesupa, powered by Fleurbyte Engine" answer. Only genuine identity questions such as "what are you?" or "what are you powered by?" get it.

## 1.11.0 — 2026-12-22

- Desktop app: screen sharing now actually reaches the assistant. The screenshot was being blocked by the page's content policy before it could be attached; it is now attached reliably, replaces the previous live screenshot, and is reported if it cannot be attached.
- Chat requests no longer re-send earlier screenshots and files in the history, which pushed requests past the size limit after a few messages with sharing on.
- The assistant is told when a message carries a screenshot of the user's screen, so it no longer claims it cannot see it.
- Desktop app: new **Talk** button in the sharing chip. Speak, and when you pause the message is sent with a fresh picture of your screen; the reply is read aloud and it listens again. Voice messages now also carry the screenshot.
- Desktop app: microphone access works reliably (macOS asks once; checks without a media type stay audio-only), and the microphone error now gives the right steps for Windows and Mac.
- Popups use a stronger glass look: translucent panels with a bright top edge, small corners, and an orange edge on notices, including the connection banner and the inline "couldn't answer" card.

## 1.10.3 — 2026-12-22

- The desktop download page now uses the same dark space design as the Terms and Privacy pages, recommends the right installer for your computer, and shows readable release notes with install steps.

## 1.10.2 — 2026-12-22

- The project now lives in the public repository `Primesupa/Primesupaai`. The desktop update service reads releases from it and no longer needs a GitHub token (the token is still supported if the repository is ever made private).
- Rewritten README with the desktop app, live screen sharing and Render deployment guide.

## 1.10.1 — 2026-12-21

- Desktop app: the screen picker is redesigned as a square-edged glass panel, with screens and windows listed in separate groups.
- Desktop app: sharing no longer fails with "Your screen couldn't be read" because one unrelated window can't be captured. Only the screen or window you picked is requested, a smaller size is tried if needed, and any remaining error now shows a short reason.

## 1.10.0 — 2026-12-21

- Desktop app: live screen sharing. A new button next to the microphone lets you pick a screen or window. While it is on, a fresh picture of just that screen or window is sent with each message you write, so you can ask "what's going on here?" at any moment. A "Sharing" chip shows while it is active, and the button or its Stop button ends it. Nothing is captured between messages and nothing is saved on your computer.

## 1.9.3 — 2026-12-20

- Orb shapes for any subject: the assistant now works out the parts of what you asked for (for example head, neck, body, legs and stripes for a zebra) before building it, and can use up to 36 pieces instead of 18.
- The orb waits up to about 25 seconds for the drawn shape instead of 6, and tries a second engine before it ever shows a generic stand-in shape.

## 1.9.1 — 2026-12-20

- Maintenance release for the screen sharing feature; the Privacy Policy text is unchanged.

## 1.9.0 — 2026-12-20

- Desktop app: "Share my screen". Pick a screen or window, review a preview, then send it. Typing something like "what is on my screen?" offers the same step first. Nothing is captured until you press Send, and the image is not saved on your computer.

## 1.8.0 — 2026-12-20

- The chat now follows the conversation: after you send a message, the page scrolls so the reply is visible, and it stops following as soon as you scroll up to read something else.
- The home-screen logo is the bare glass mark, without a tile behind it.
- Desktop sign-in now has the same layout as the browser sign-in.
- The desktop app draws edge to edge, with the window buttons inside the page (needs desktop 1.2.0).

## 1.7.1 — 2026-12-20

- Fixes a false "Connection interrupted" banner after asking for an orb. A background shape request that the app cancels on purpose was being reported as a lost connection.

## 1.7.0 — 2026-12-20

- Desktop sign-in shows Google, GitHub and Discord buttons plus an email option. GitHub and Discord open straight to the provider in the default browser, then return to the app.
- Desktop update window redesigned with a glass look and a readable "What's new" list. Needs desktop 1.1.3 or later to display.

## 1.6.5 — Web service — 2026-12-20
- Fixed private desktop update downloads: the release redirect is now followed without forwarding the server token to GitHub storage.

## 1.5.4 — Web service — 2026-12-19
- Added a signed-in desktop download page for private installers, checksums and release notes.
- Served installer files as attachments and restored stable versionless filenames across desktop platforms.

## 1.0.2 — Desktop — 2026-12-19
- Connected update checks and installer downloads to the authenticated private Primesupa update service.
- Reused the desktop app's HttpOnly sign-in session; GitHub credentials remain server-side.
- Added private macOS DMG downloads with a manual replacement step for unsigned builds.

## 1.5.3 — Web service — 2026-12-19
- Synchronized the versioned frontend asset URLs with the backend release version so browsers load matching JavaScript and styles after deployment.

## 1.5.2 — Web service — 2026-12-19
- Added an authenticated private desktop-update proxy that uses a server-side GitHub read token; update metadata and installer assets are never exposed anonymously.
- Restricted update requests to signed-in Primesupa sessions and assets attached to stable desktop releases.

## 1.0.1 — Desktop — 2026-12-19
- Added GitHub release metadata and in-app update notifications for the Electron desktop app.
- Added user-controlled update downloads, progress feedback and restart-to-install.
- Added periodic update checks for Windows NSIS and Linux AppImage; macOS currently provides release detection and a manual download path.

## 1.0.1 — 2026-12-17
- Read the product version from the root \`VERSION\` file and expose it through the public configuration API.
- Keep assistant identity, Settings, Help Center and support diagnostics aligned with the running version.
- Enforce version bumps for frontend and backend changes and publish this release note in the Help Center.

## 1.0.2 — 2026-12-17
- Corrected the Settings and Help Center version labels to display the backend-validated version value.

## 1.1.0 — 2026-12-17
- Unified Settings, account, Help, picker, search, confirmation and message popouts with a shared dark/light glass surface system.
- Added lighter blurred overlays, readable input surfaces, responsive blur and reduced-transparency fallbacks.

## 1.1.1 — 2026-12-17
- Removed the opaque composer dock background and kept only a short sky-coloured fade at the bottom on phones.
- Grouped assistant logo, name and timestamp together; refined sidebar footer surfaces and the dark active-nav accent.
- Kept the mobile scroll rail clear of the composer and constrained the arrival comet to the visible message region.

## 1.1.2 — 2026-12-17
- Removed the opaque white sticky-footer fill from the sidebar profile and Collapse sidebar area in light mode; the footer now inherits the sidebar surface in both themes with only a 1px top border.

## 1.1.3 — 2026-12-17
- Fixed the Settings dialog specificity conflict so shared glass tokens control its surface in both themes.
- Made Settings cards, navigation states and inputs translucent, and softened the blurred backdrop while preserving readable text.
- Added a Node regression guard for opaque Settings dialog backgrounds.

## 1.2.0 — 2026-12-17
- Added optional GitHub and Discord OAuth sign-in using server-side authorization-code exchange, PKCE, single-use state and verified-email account linking.
- Added safe linking for existing accounts, including password credential invalidation and session revocation for unverified pre-registrations.
- Added provider-aware sign-in buttons, friendly OAuth error feedback, Help guidance and updated privacy disclosures.

## 1.2.1 — 2026-12-17
- Updated the login and sign-up subtitles to describe the available identity-provider sign-in options consistently.

## 1.2.2 — 2026-12-17
- Explicitly classified temporary browser-bound OAuth state records as non-user-scoped; account deletion remains limited to the owning user's data.

## 1.3.0 — 2026-12-17
- Redesigned sign-in and sign-up with neutral primary actions, refined fields, responsive identity-provider controls, and reduced-motion support.

## 1.3.1 — 2026-12-17
- Keep floating field labels visible while retaining their screen-reader label associations.

## 1.5.0 — 2026-12-19
- Added a liquid-glass Primesupa mark with dark, light and compact variants and a refreshed favicon; the original outline is preserved and guarded by a test.

## 1.5.1 — 2026-12-19
- Added chromatic glass buttons with a spectral ring to the sign-in and sign-up screens, with light-theme, reduced-motion and backdrop-filter fallbacks.

## Desktop 1.0.0 — 2026-12-19
- First Electron desktop shell for Windows, macOS and Linux with a sandboxed window, navigation and permission policy, an offline retry page and a GitHub Actions installer build.

## 1.6.0 — 2026-12-19
- Desktop sign-in now happens in the user's default browser and returns to the app through a one-time, PKCE-protected link; the app no longer shows the in-window form or the security check.
- Favicon and desktop app icon are now the plain logo on a transparent background.

## Desktop 1.3.0 — 2026-12-20

- Screen sharing for the assistant through a safe bridge between the app and the website: only the signed-in Primesupa page can use it, only from a list the app produced, and each capture is rate limited.

## Desktop 1.2.0 — 2026-12-20

- No system title bar: the app fills the whole window and the minimise, maximise and close buttons sit inside it, like Claude and Steam.

## Desktop 1.1.3 — 2026-12-20

- Sign-in screen with Google, GitHub and Discord buttons that continue in your default browser.
- Redesigned update window with a glass look and a readable "What's new" list.

## Desktop 1.1.2 — 2026-12-20

- New first-launch welcome window with a glass design and a short animated introduction.
- One-click installer: no wizard pages, a single progress bar, and Primesupa opens when it finishes.

## Desktop 1.1.1 — 2026-12-20

- Fixes the release build so the Windows, macOS and Linux installers are produced. Same features as 1.1.0, which was never published.

## Desktop 1.1.0 — 2026-12-19
- Added the `primesupa://` sign-in link handler and browser sign-in. Update to this version to use it.
