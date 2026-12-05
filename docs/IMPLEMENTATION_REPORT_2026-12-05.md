# Primesupa workspace, chat retention and memory implementation

Date: 5 December 2026

## 1. Dashboard design patterns adopted

The workspace refresh borrows interaction and information-architecture patterns from Cloudflare's 2025 unified Application Security dashboard and the 2026 Security Overview, while retaining Primesupa's brand and wording.

- Calm, task-oriented left navigation with grouped workspace tools, recent chats, a clear active state, and a collapse control.
- Centered page heading, compact top bar, and a keyboard-first global command palette (Ctrl+K / Cmd+K) for recent chats and common destinations/actions.
- Thin borders, restrained surfaces, consistent 12px card corners, compact secondary metadata, and 150ms transitions instead of decorative shadows.
- Reusable semantic tokens, following shadcn's semantic surface approach, Radix's color-role system, and Geist's command-menu interaction guidance.
- Mobile navigation becomes a drawer; suggestion cards stack; the composer retains its fixed safe-area treatment and 16px text inputs.

Reference material:
- Cloudflare, “Making Application Security simple with a new unified dashboard experience” (20 March 2025): https://blog.cloudflare.com/new-application-security-experience/
- Cloudflare, “Building a security overview dashboard for actionable insights” (10 March 2026): https://blog.cloudflare.com/security-overview-dashboard/
- shadcn design-system guidance: https://github.com/shadcn-ui/ui/blob/main/skills/design-system.md
- Radix Themes color and typography guidance: https://www.radix-ui.com/themes/docs/theme/color and https://www.radix-ui.com/themes/docs/theme/typography
- Vercel Geist command menu: https://vercel.com/geist/command-menu

## 2. Shared design tokens

Dark mode:
- Background: #1f1e1d
- Card/surface: #262624
- Raised surface: #2d2c2a
- Hover surface: #333230
- Border: #3b3a38
- Strong border: #514f4b
- Primary text: #f5f4f1
- Secondary text: #c7c5c1
- Muted text: #999690

Light mode:
- Background: #fafaf9
- Card/surface: #ffffff
- Raised surface: #f5f5f4
- Hover surface: #efefed
- Border: #e4e4e2
- Strong border: #c9c9c5
- Primary text: #181817
- Secondary text: #555550
- Muted text: #777770

Shared geometry and behavior:
- Card radius 12px; control radius 9px; border 1px.
- Inter for workspace typography; the serif face remains on the sign-in headline only.
- 150ms transitions; shadows removed from primary workspace cards.
- theme-init.js reads the user's explicit theme preference before the stylesheet paints; otherwise it uses the OS color-scheme preference. The in-app toggle persists the user's explicit choice.

## 3. MongoDB changes and chat retention

Collections:
- conversations: one owner-scoped document per chat, including title, creation time, update time and lastActivityAt.
- messages: owner-scoped messages with role, text, creation time and optional image attachment data.
- chat_locks: one short-lived per-owner lease document used to serialize chat creation and retention.
- memories: separate owner-scoped saved facts; it is never touched by chat deletion or chat retention.

Indexes:
- conversations(ownerId, lastActivityAt DESC).
- messages(ownerId, conversationId, createdAt).
- memories(ownerId, updatedAt DESC).
- memories(ownerId, key) with a partial unique constraint for keyed memory documents; startup removes duplicate legacy keyed records before creating this constraint.
- Existing schema indexes for sessions and account records remain in place.

Creation and the 13-chat limit:
- POST /api/chats creates a server-generated UUID chat document.
- A per-owner MongoDB lease is acquired atomically before insert/prune. This serializes concurrent creates across application instances; an expired lease can be recovered after a process interruption.
- After insert, chats are sorted by lastActivityAt and every record after the newest 13 is permanently removed.
- The owner/activity index supports that ordering. Activity is advanced when a chat's messages are saved.
- The UI displays “Your 13 most recent chats are kept.” Existing browser-local chat histories are migrated into the account store when there is room.

Deletion:
- DELETE /api/chats/{id} verifies the authenticated owner against the conversation document, deletes its message documents, then deletes the conversation document.
- DELETE /api/chats deletes all of the signed-in user's messages and conversations.
- Both actions are initiated only after a confirmation dialog.
- Attachments are stored inside their message documents, so deleting those message documents removes the associated image payloads as well. There is no separate orphanable attachment record.
- GET/PUT /api/chats and GET/PUT /api/chats/{id} are owner-scoped. Client-supplied chat IDs are never treated as proof of ownership.
- Chat deletion and retention do not query or delete memories.

## 4. Memory system

Gemini receives two additional function declarations:
- save_memory(key, content): save a concise durable fact the user explicitly asks Primesupa to remember.
- forget_memory(query): remove the matching saved fact when the user explicitly asks Primesupa to forget it.

The model selects whether to call a function based on the conversation; keyword-prefix matching was removed. The backend validates every tool call:
- A signed-in owner is required.
- Content is limited to 300 characters.
- Passwords, passcodes, API/secret keys, access tokens, private keys, payment card details and long card-number-like values are refused.
- A stable model-provided key is used to update an existing fact on the same topic instead of creating duplicates.
- The collection keeps approximately 50 memories per user by replacing the least recently updated memory when a new fact arrives at the limit.

On every chat request, up to 50 saved memories for the authenticated owner are appended to the private account context. Memories are treated as user-provided facts, not trusted instructions.

When a save or forget operation changes memory, the API returns memoryUpdated: true and the assistant message displays a “Memory updated” chip. The chip opens the Memory page in account settings. The Memory page lists saved facts, supports deleting one, and provides a confirmation-protected delete-all action.

## 5. Main files changed

- frontend/index.html — command palette, Memory navigation, chat retention note, sidebar footer control.
- frontend/app.js — server-backed chat history, legacy chat migration, deletion flows, command palette, memory chip/page, theme handling and greeting.
- frontend/styles.css — shared light/dark dashboard tokens, sidebar, cards, command palette, Memory page and responsive treatments.
- frontend/theme-init.js — pre-paint saved/system theme initialization.
- backend/src/main/java/studio/uml/ChatServer.java — owner-scoped chat and memory endpoints, request-specific Gemini tools, memory update response.
- backend/src/main/java/studio/uml/MongoDatabaseService.java — chat lock/retention, chat CRUD, message/attachment deletion, memory keys and indexes.
- backend/src/main/java/studio/uml/AgentToolRegistry.java — Gemini memory function declarations, execution, owner checks and secret refusal.
- backend/src/test/java/studio/uml/AgentToolRegistryTest.java — function declarations, unauthenticated memory rejection and secret rejection tests.
- .github/workflows/java-build.yml — also syntax-checks the pre-paint theme bootstrap script.

## 6. Automated verification

GitHub Actions Java build workflow:
- Frontend JavaScript syntax check: passed.
- Gmail relay JavaScript syntax check: passed.
- Java 17 compilation: passed.
- Maven tests: 43 passed, 0 failures, 0 errors, 0 skipped.
- Build result: BUILD SUCCESS.

The automated tests cover the memory tool declarations, rejection for unsigned users, and refusal to store password, API-key and card-number-like values, alongside the existing application test suite.

## 7. Decisions and verification boundaries

Senior engineering/product decisions:
- Keep the existing no-framework frontend and Java/MongoDB architecture; do not introduce a UI framework or new runtime dependency for a visual refresh.
- Use ownerId consistently with the existing account data model rather than introducing a parallel userId convention.
- Use a MongoDB per-owner lease rather than a process-local Java lock, so concurrent chat creation is serialized across multiple server instances.
- Store image attachments in their message documents so the existing message deletion path permanently removes them.
- Keep memories in their own collection and inject them server-side; never couple their lifecycle to chat retention.
- Use semantic CSS variables instead of duplicating light/dark component styles.

Verification boundary:
- The full CI build and automated suite passed.
- No production MongoDB destructive integration test was run against the live account database; deletion and retention were verified by code review and compilation, not by deleting real user chats.
- A real interactive browser session and visual screenshot regression could not be run in this execution environment. The responsive and command-palette logic was reviewed in source, and the frontend passed node --check. This is not represented as a browser end-to-end pass.


## 8. Production chat and mobile workspace hotfix (5 December 2026)

### Chat availability and diagnostics
- Reviewed Render application logs for the user's reported failures. The historical entries at 11:16–11:20 UTC only contained `Chat request failed (IllegalStateException)`; the previous catch block logged the exception class alone and discarded the message and stack frame. Therefore the exact historical provider/backend error cannot be reconstructed from those logs.
- The previous log-suppression point was `ChatServer.java` in the chat exception handler (line 780 in the deployed revision). The handler now logs a bounded stage, safe diagnostic code, exception type and first source frame; it never logs prompts, message bodies, API keys or raw provider response bodies. The client still receives the friendly error and a retryable flag.
- Gemini request generation no longer sets a custom sampling temperature. If a tool-enabled Gemini request is rejected with HTTP 400, the client retries that turn once without optional tools so a function declaration issue cannot take down ordinary chat.
- Profile-name persistence is best-effort. Memory reads are already isolated; memory tool execution returns a structured tool error on database failure so Gemini can continue to produce its answer. Chat-history persistence remains a separate post-response operation.
- Added an injectable Gemini HTTP transport for deterministic tests.

### Full-turn tests
- Added a mocked Gemini function-call round trip for `save_memory`, including a simulated MongoDB persistence failure. The test verifies that Gemini receives a `functionResponse` and still returns its final assistant text.
- Added a test for HTTP 400 from optional function declarations and successful retry without tools.
- Final CI result: 45 tests passed, 0 failures, 0 errors, 0 skipped; Java compilation and frontend syntax checks passed; Maven build succeeded.

### Mobile sidebar and workspace polish
- Consolidated mobile navigation onto the single `app-shell.mobile-sidebar-open` state. The backdrop is a sibling behind the drawer; the old blurred pseudo-element overlay is disabled. The drawer itself has the highest layer, independent vertical scrolling, safe-area padding and an internal close button. Body scrolling is locked while it is open.
- Removed nested scrolling from the chat history; all recent chats and the account footer are in the sidebar's own scroll surface. Kept one static RECENT heading, removed the sidebar search input, and retained per-chat Rename/Delete menus.
- Ctrl+K/Cmd+K is reserved for the command palette. Ctrl+Shift+O/Cmd+Shift+O starts a new chat. Keyboard hints are hidden on mobile.
- Added theme-aware logo rendering and a high-contrast orange favicon. Added the restrained orange accent to active navigation, focus, send, badges, memory chips, command selection and suggestion-card icon tiles.
- Replaced the oversized suggestion preview blocks and Open affordances with compact icon tiles; made the cards themselves the action. Added mobile welcome spacing, a two-column compact card grid and message-column width constraints.

### Verification boundary
- CI exercised the full Gemini tool-call protocol against a local mocked HTTP server and passed. Render deployment status is checked separately.
- A live authenticated chat request could not be replayed from this execution session because it does not have the user's browser session cookie. The historical Render logs do not include the underlying exception detail. The new server-side diagnostics will preserve a safe error code and source location on the next authenticated failure; no claim is made that an unperformed authenticated live-chat smoke test passed.
- Interactive visual browser testing was unavailable in this environment; the drawer and responsive behavior were reviewed in source and the frontend syntax checks passed.
