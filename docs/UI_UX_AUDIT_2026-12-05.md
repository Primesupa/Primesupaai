# Primesupa UI/UX audit — 5 December 2026

## Scope and method

This is a source-level audit of the current production frontend, not a claim that every state has been manually inspected in a live browser. Reviewed the static application shell, authentication flow, workspace/chat rendering, navigation/history, account surfaces, file/image editing overlays, theme tokens, responsive CSS, and the existing Playwright smoke/screenshot tests. The Java 17 HTTP server, account endpoints, MongoDB ownership model, and chat APIs are intentionally unchanged.

## Architecture constraints retained

- Static HTML, CSS and browser JavaScript; no framework migration or runtime dependency added.
- Existing Java 17 backend, authentication/session endpoints, CSRF handling, account APIs, chat persistence and memory ownership remain unchanged.
- Existing selectors, IDs, data attributes, API payloads, and DOM insertion patterns are preserved.
- UI-only changes remain client-side. No database migration or production data mutation is required.

## Surface-by-surface findings

| Surface | Audit result | Action / remaining work |
|---|---|---|
| Welcome screen | Existing greeting, composer and four task shortcuts form a clear entry point; recent work already corrected desktop/mobile card fit. | Preserve layout; existing screenshot test continues to guard desktop and mobile geometry. |
| Active conversation | Existing message rendering supports code, math, attachments, retry, save-response and memory-update affordances. | Preserve response and transport logic. A future dedicated pass should cover long tables, large code blocks, and very long conversations with browser fixtures. |
| Sidebar and history | Existing active route, recent/pinned/archived groups, per-chat actions, mobile drawer, and 13-chat retention note are present. | Preserve retention and deletion flows; existing navigation/history behavior remains unchanged. |
| Account menu | Menu has semantic menu roles and account destinations. | Preserve existing actions and account data. |
| Settings | Current settings panel exposes theme preference; personalization links to the separate memory manager. | Keep scope honest: do not imply unsupported settings such as language or notification preferences. |
| Personalization and memory | Memory list, per-item deletion, delete-all confirmation, and separate retention lifecycle are present. | No memory API or persistence changes. Destructive actions remain confirmation-protected. |
| Image Studio | External miniPaint is lazy-loaded in a modal overlay; edited images must be exported before re-import. | Keep the explicit export/re-import workflow and lazy loading. Improve keyboard dismissal and initial focus. |
| Local file editor | Browser-local image/text editor exposes save and attach actions. | Preserve local-only handling and existing file validation; improve initial focus and keyboard containment. |
| Login and registration | Existing email/Google flows, verification/recovery states, CAPTCHA integration, and mobile-specific layout are already implemented. | No authentication changes in this UI pass; existing auth browser test remains the regression guard. |
| Mobile layouts | Existing responsive breakpoints, mobile drawer, safe-area-aware composer and phone-sized auth rules are present. | Preserve geometry and current mobile screenshot assertions. |
| Loading, empty and error states | Startup loader, chat-history retry, assistant retry, auth status messages, and empty history copy are present. | Preserve existing recovery behavior and keep failures visible rather than silently dropping the user into a broken state. |

## Issues fixed in this pass

1. **Modal keyboard containment:** account, profile, chat action, command, file editor, and Image Studio dialogs now keep Tab / Shift+Tab focus within the active dialog. This prevents keyboard users from tabbing into obscured background controls.
2. **Consistent Escape dismissal:** Escape now closes the topmost supported modal using its existing close control. Existing click/backdrop close behavior remains intact.
3. **Predictable initial focus:** opening account settings, the local file editor, or Image Studio moves focus to the dialog's close control. Existing focused inputs in profile, command palette, and chat confirmation dialogs remain intact.
4. **Reduced-motion support:** a shared final CSS rule honors the operating-system reduced-motion preference across all UI transitions and animations, not only selected home components.
5. **Visible keyboard focus:** keyboard focus indicators now cover generic focusable controls consistently, including controls added with tabindex.

## Regression strategy

- Add a Playwright browser test for account-panel focus wrapping, Escape dismissal, Image Studio Escape dismissal, and profile-dialog Escape dismissal.
- Keep the existing desktop/mobile screenshot tests and authentication startup tests.
- Keep Java/Maven CI unchanged; no backend behavior is altered.
- Verify the deployed Render service only after the complete main-branch commit passes CI.

## Known limitations (not silently represented as complete)

- No live manual inspection of every account/memory state or the cross-origin miniPaint editor is claimed.
- No automated visual baseline currently covers every individual settings, memory, file-editor, or in-progress assistant state.
- Conversation search is currently title-based in the command palette; searching message contents requires a separate product/data decision.
- The settings panel currently offers appearance only; language, notification, and density controls are not implemented and are not presented as existing features.
- No new persistence semantics, account settings APIs, or server-side behavior are introduced by this audit.


## Follow-up UI pass — 5 December 2026

The second grouped pass addresses the highest-impact remaining client-side gaps while keeping the existing Java 17 backend and static frontend unchanged.

1. **Conversation reading:** Markdown pipe tables now render as semantic tables inside their own horizontal scroll region. Table cells wrap safely, the wrapper is keyboard-focusable, and wide tables no longer force the conversation or page wider.
2. **Large code samples:** code panes now have a viewport-relative maximum height and their own scroll area. Copy controls have an explicit accessible label.
3. **Scroll stability:** new messages follow the latest response only when the reader is already near the bottom. Restoring a saved conversation no longer calls `scrollIntoView` for every historical message; it renders the history and moves the message scroller to the end once.
4. **Draft recovery:** unsent text is saved in `sessionStorage`, scoped to the authenticated account, and restored after a reload in the same tab. It is never sent to the server as a draft. Sending or clearing the text removes the stored draft. Attachments are intentionally not persisted.
5. **Mobile composer clearance:** a `ResizeObserver` measures the actual composer height and updates the mobile content reserve, including when the textarea or pending-image preview grows. This reduces the chance that the last response is hidden behind the fixed composer.
6. **Memory feedback:** memory loading now has explicit loading, empty, ready and error states plus a retry action. Memory deletion now asks for confirmation, and failure messages remain actionable without exposing raw server errors.

## Follow-up regression coverage

- Playwright verifies a wide Markdown table stays in its own horizontal scroller, a code pane is height-bounded, and the page does not gain horizontal overflow at 390×844.
- Playwright verifies an account-scoped unsent draft survives a reload in the same tab.
- Existing auth, profile, dialog, sidebar and desktop/mobile screenshot tests remain in place.

## Remaining product decisions

- Full-text search across message bodies still requires a deliberate data/indexing decision; the current command palette searches chat titles and commands.
- Conversation virtualization is not introduced: the app intentionally retains its existing 13-chat sidebar and per-chat history model. If very large single-chat histories become common, measure real performance before adding windowing.
- Attachments are not included in draft recovery; they remain in the existing in-memory attachment flow.
- Settings remain appearance-only; no unsupported language, notification, or density controls are implied.
