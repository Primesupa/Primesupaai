# Primesupa desktop computer-use agent

The desktop agent is a permission-gated assistant that lives in a compact, always-on-top floating bar. It uses the hosted Primesupa service and Gemini Live; it is not an offline model.

## Start and stop

- Press **Ctrl + 0** to show or hide the floating bar.
- Enter a task by text or use the optional microphone.
- Choose **Guide** or **Control** before starting a session.
- Select the exact screen or application window and confirm the preview before streaming.
- Press **STOP** or **Escape** to end a session. In Control Mode, moving the mouse also ends the session so the user can take over immediately.

## Guide Mode

Guide Mode is the default and does not send mouse or keyboard input. The assistant can explain the selected screen and draw temporary circles, arrows and labels on a transparent, click-through overlay. Annotations are bounded, contain plain text only, and clear automatically after a short interval.

If a selected app exposes no accessible controls (for example, some games, canvases or custom-rendered surfaces), Control Mode must not guess coordinates or inject pointer events. Switch to Guide Mode and follow the visual instructions yourself.

## Control Mode on Windows

Control Mode is currently supported only on Windows builds that include the PowerShell Windows UI Automation helper.

It requires all three local grants:

1. Screen capture consent.
2. Accessibility consent for the Windows UI Automation helper.
3. Separate Control Mode consent.

The agent is restricted to the user-selected application window. It can inspect a bounded accessibility tree and use supported controls: invoke buttons and links, set text in ordinary edit fields, scroll, toggle checkboxes, select list/tree/tab items, expand/collapse supported controls, and press a small allowlist of single keys. It can open only the approved applications: Notepad, Calculator, Paint, File Explorer, Microsoft Edge, Google Chrome and Firefox.

**A one-time confirmation is required before invoking a control, changing a toggle/selection/expanded state, pressing a key, launching an app, or writing a local file.** Ordinary text entry and scrolling are limited to the selected window and active Control Mode session. Password fields, one-time codes, payment details and other password-like fields are blocked. Key combinations and arbitrary shortcuts are not available.

The helper does not read text-field values. It reports bounded control names, types, automation IDs and screen bounds. After acting, the assistant should inspect the controls again rather than assume success.

Control Mode is not currently available on macOS or Linux. Those platforms can use Guide Mode.

## Local agent workspace

The desktop app stores a separate workspace under its application user-data directory (the `agent-workspace` folder). It is not a full-disk file browser.

Supported text formats include Markdown, plain text, JSON, CSV, YAML, PlantUML (`.puml`) and Mermaid (`.mmd`). The agent can list, search and read files in this workspace. Creating or overwriting a file requires an explicit one-time approval. There is no delete operation and no access to arbitrary folders through these tools.

## Live capture and privacy

- The app captures only the screen or window that the user explicitly selects.
- Live Vision streams frames at approximately one frame per second while the session is active; it is not snapshot-on-send.
- Frames and optional microphone audio are sent to the configured online model service to answer the task. Stop the session when finished.
- The workspace is stored locally. When the user asks the agent to read or search a workspace file, the relevant file content is sent to the online model as part of that task.
- The desktop agent does not intentionally log prompts, captured frames, microphone audio or transcripts.
- Permission revocation, STOP, Escape and Control Mode mouse takeover stop the session and cancel pending approvals.

## Current boundaries

- Control Mode uses Windows UI Automation; it does not yet provide arbitrary coordinate clicking, drag-and-drop, unrestricted keyboard shortcuts, or access to elevated/system-protected windows.
- Some browser pages and custom-rendered apps expose incomplete accessibility trees. Use Guide Mode for those surfaces.
- The app needs an internet connection and a signed-in Primesupa account. The hosted model is not bundled locally.

## Orb interface (1.12.0)

The agent is a small orb at the top-centre of the screen. Click it or press Ctrl+0 to expand it; type or tap the mic. The live session runs in a hidden window, so the main app is never brought forward.

- **Open apps**: the launcher picks from the apps Windows reports as installed and starts the match. Model text is never passed to a shell. If no app matches, the assistant opens a website in the default browser.
- **Visible cursor**: an overlay cursor glides to each control before the action. Actions use Windows UI Automation, so your real mouse stays free.
- **Taking over**: moving the mouse pauses actions until you stop. Stop, or Esc twice within one second, cancels.
- **Limits**: Windows first. Apps without accessible controls can only be driven with keyboard keys. macOS and Linux get Guide mode only. Typing in another app does not pause the agent; use Stop or Esc twice.
