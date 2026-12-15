# Primesupa architecture audit and implementation roadmap

Last reviewed: 2026-12-03

## Current architecture (verified from source)

- Java 17 Maven backend using the JDK HTTP server and HTTP client.
- Static HTML/CSS/JavaScript frontend; browser chat history is currently stored in localStorage.
- Gemini `generateContent` transport with a bounded native function-calling loop.
- Allow-listed server-side tools: web research, arithmetic, unit conversion and time lookup.
- PlantUML output is validated and written to a single local workspace directory.
- MongoDB Atlas connectivity is configured through `MONGODB_URI`; the live health endpoint has confirmed `databaseConnected: true`.
- Render runs a single free Docker web service. Its local filesystem is ephemeral; MongoDB Atlas is the durable store.
- No account authentication, user identity, server-side conversation persistence, persistent memory, approval workflow, or isolated code-execution service exists yet.

## Risks and gaps

1. **No identity boundary:** the public chat endpoint is anonymous. Storing private conversations or memories now would mix unrelated visitors. Do not enable personal persistence until authentication and owner checks exist.
2. **Client-authoritative history:** the browser sends recent history with each request. It can be edited by the client and is not a durable conversation record.
3. **Single local workspace:** PlantUML files are not user-scoped and Render's local disk is ephemeral. Do not add read/list/delete operations until workspace ownership and path policy exist.
4. **No execution sandbox:** generated code must never execute inside the application JVM or Render web process.
5. **No action approval model:** external write/delete operations must not be exposed until approval state, expiry, exact-argument binding and audit are implemented.
6. **Operational resilience:** the HTTP server uses a fixed thread pool with an unbounded work queue; provider requests have bounded timeouts but no end-to-end request deadline/cancellation.
7. **Frontend dependencies:** KaTeX and miniPaint are loaded from external hosts. Their current use is documented; pinning alone does not remove supply-chain or availability risk.
8. **Database readiness:** a successful ping verifies connectivity only. It does not mean account, chat or memory features are implemented.

## Target architecture

- **Identity:** email/password registration and login (PBKDF2-HMAC-SHA-256 with per-user random salt and constant-time verification), opaque random session tokens, only token hashes stored, HttpOnly/Secure/SameSite cookies, CSRF/origin checks, rate limiting, logout and session expiry. Account recovery requires a separately configured email provider; do not invent one.
- **Persistence:** users, sessions, conversations, messages, memories, pending actions, integration connections and audit events. Every private document carries an immutable owner ID. Every read/update/delete query includes that owner ID.
- **Conversation lifecycle:** server-generated conversation IDs; append user/assistant/tool messages; list, rename, archive and delete; bounded history retrieval and summarization. The server, not the browser, becomes authoritative.
- **Memory:** user-visible memory proposals; explicit approval before saving; view/edit/delete; relevance-based retrieval; sensitive data excluded by default. Start with Mongo text indexes and metadata filters; embeddings are a later optional enhancement.
- **Workspace:** per-user logical roots, normalized relative paths, traversal/symlink protection, file type and size caps, atomic writes, versions and audit. Ask approval for overwrites/deletes initially.
- **Code execution:** separate disposable sandbox service, no host filesystem access, no secrets, strict CPU/memory/time/output quotas, network disabled by default, ephemeral working directory and process/container isolation. Gemini's built-in Python execution may be evaluated separately for supported models; do not claim multi-language execution.
- **Integrations:** explicit adapter registry, per-user scoped credentials encrypted at rest, OAuth state/PKCE where relevant, narrow scopes, revocation and tool-level authorization.
- **Approvals:** persist immutable action name/arguments/hash, owner, expiry and status; display exact effects; single-use approval; re-authorize at execution time; append audit events. The model cannot approve its own action.
- **Operations:** bounded request queue, request IDs, structured redacted logs, metrics, readiness/liveness separation, database retry/backoff and graceful shutdown.

## Delivery sequence

### Phase 0 — database foundation (current)
- Verify Atlas connection.
- Establish indexes for the future owner-scoped collections.
- Add tests for disabled configuration and invalid URI handling.
- Do not write personal data yet.

### Phase 1 — identity and security
- Implement registration/login/logout and session cookies.
- Add CSRF/origin enforcement and rate limits.
- Add tests for password verification, token hashing, expiry and cross-user denial.
- Keep anonymous demo mode read-only/ephemeral until identity is established.

### Phase 2 — server-side conversations
- Persist conversations/messages only for authenticated owners.
- Migrate local browser history after login with explicit user consent.
- Add pagination, rename/archive/delete and export.

### Phase 3 — long-term memory
- Add explicit save proposal and memory management interface.
- Retrieve only the current owner's relevant memories.
- Add retention and deletion controls.

### Phase 4 — workspace and approvals
- Add owner-scoped file list/read/write/version tools.
- Add approval workflow before overwrite/delete and external writes.

### Phase 5 — sandbox and integrations
- Deploy isolated execution separately from the web server.
- Add scoped integration adapters and encrypted credential storage.

### Phase 6 — reliability and product polish
- Bound concurrency/queues, deadlines and cancellation.
- Add observability, operational alerts, dependency review, accessibility and frontend performance work.

## Non-goals and safety constraints

- No second LLM provider fallback; keep the current Gemini-only policy.
- No generated code execution inside the Render JVM.
- No personal memory writes before authentication and owner isolation.
- No paid infrastructure, external email provider, OAuth app or new cloud service without explicit cost/provider approval.
- Preserve current chat and UML workflows during incremental rollout.
