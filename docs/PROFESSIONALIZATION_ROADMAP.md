# Primesupa Professionalization Roadmap

**Status:** Architecture review baseline  
**Reviewed:** 2026-12-03  
**Repository:** `Primesupa/Primesupaai`  
**Runtime:** Java 17, built-in `HttpServer`, static browser client, Google Gemini API, Render

This document separates verified current behavior from recommended future architecture. It is a planning document, not a claim that the future controls are already implemented.

## 1. Executive assessment

Primesupa is a compact, understandable modular-monolith prototype. Its strengths are a small dependency footprint, a server-side provider key, bounded prompt and image sizes, a Gemini-driven bounded function-calling loop, an allow-listed tool registry, a non-executing PlantUML writer, and a responsive browser UI.

It is not yet a production-ready multi-user assistant. The main blockers are not the choice of Java or the absence of a large framework. They are the absence of authenticated identity, server-owned conversation persistence, tenant authorization, durable private storage, shared abuse controls, and operational observability.

**Recommendation:** retain the Java modular-monolith approach for now. Establish clear interfaces and ownership boundaries before adding persistent memory, RAG, or a large framework. Do not add features that persist user data until identity and authorization exist.

## 2. Verified current architecture

### Request path

1. The browser stores recent conversations in `localStorage` and submits the current message, up to 16 history entries, and an optional image to `POST /api/chat`.
2. `ChatServer` validates request size and supported image data, applies the UML safety guard, and assembles the system context.
3. `GeminiClient` sends the user prompt, bounded history, optional image and tool declarations to Gemini `generateContent`.
4. Gemini chooses whether to answer directly or invoke one or more declared functions. The server executes only tools registered in `AgentToolRegistry`.
5. The tool results are sent back to Gemini with the original model function-call content so Gemini can continue and produce the user-facing answer.
6. The orchestration loop is bounded to six tool rounds and eight calls, followed by a final synthesis request with tools disabled.
7. `search_web` retrieves bounded, labelled sources through `WebResearchTool`; calculator, unit conversion and current-time tools return deterministic results only when Gemini selects them.
8. A complete PlantUML fenced block in the final answer may be validated and written to the configured workspace.
9. The response returns to the browser, which renders it and persists the chat locally.

### Component responsibilities

| Component | Current responsibility |
|---|---|
| `Main` | Loads environment and optional dotenv values; composes the runtime |
| `ChatServer` | HTTP routes, request validation, system context, UML safety guard, response serialization and static files |
| `GeminiClient` | Gemini REST request construction, history normalization and bounded native function-calling loop |
| `AgentToolRegistry` | Function schemas, allow-list enforcement, argument validation and structured tool results |
| `WebResearchTool` | Tavily request, bounded source extraction and HTTPS source filtering |
| `CalculatorTool` / `UnitConversionTool` / current-time tool | Deterministic capabilities invoked only when Gemini selects them |
| `GenerateUmlTool` / `WorkspaceService` | PlantUML wrapper validation and workspace-scoped source persistence |
| `knowledge/*.md` | Curated reference notes loaded into the system instruction |
| `frontend/app.js` | Chat UI, local history, file editor, image input and rendering |

### Current data and trust boundaries

- Browser chat history is per-browser-profile data, not an account or synchronized conversation store.
- The server has no verified user identity and no per-user authorization boundary.
- The model provider receives the active system instruction, selected history, current prompt, tool declarations and optional image. Function-call turns and their responses are returned to Gemini for synthesis.
- Text/code files are read in the browser and inserted into the prompt (currently capped at 10,000 characters); they are not durable uploaded documents. Images use a separate inline-image path.
- Research content and user-supplied text are untrusted. Prompt wording is guidance, not an authorization control.
- Generated PlantUML is saved as text. The application does not execute it or render/visually validate it.
- Workspace files are local to the running container unless persistent storage is configured.
- The public demo has no login, user data isolation, or server-side conversation persistence.

## 3. Findings from source review

### Priority 0 — resolve before describing the service as multi-user or private

1. **No authentication or ownership model.** Anyone who can reach the public endpoint can submit prompts and consume the shared provider quota. There is no user identity to authorize conversations, attachments or artifacts.
2. **No durable conversation store.** Browser storage can be cleared, is device-local, and is not a trustworthy source of server-side ownership or audit history.
3. **No shared abuse controls.** The HTTP server uses a fixed thread pool, whose standard executor uses an unbounded work queue. There is no demonstrated per-IP/user rate limit, provider concurrency budget, or global quota guard.
4. **No per-user workspace isolation.** Generated files share one workspace directory. The current service has no authenticated ownership boundary for artifacts.
5. **No durable private file lifecycle.** There is no document storage, extraction pipeline, retention policy, deletion workflow, or access-control model for user documents.

### Priority 1 — harden the existing public demo

1. **Validate request schemas strictly.** Validate root JSON type, history array length, role allow-list, content type/length, image data length, and unknown or malformed fields before routing. Reject malformed requests with consistent 4xx responses.
2. **Bound concurrency and queueing.** Replace unbounded executor queueing with an explicitly bounded executor and a clear overload response. Add a separate provider concurrency limit and protect research requests from exhausting all request capacity.
3. **Set end-to-end deadlines.** Coordinate HTTP request, research and model timeouts so the caller does not wait beyond a predictable deadline. Handle interruption/cancellation and release capacity in every path.
4. **Add abuse telemetry.** Record request IDs, route, duration, status, provider outcome and coarse usage metadata. Do not log API keys, full prompts, images, or raw provider error bodies.
5. **Review static and edge security.** Add/verify HSTS at the HTTPS edge, an explicit `frame-ancestors` policy, a deliberate `Permissions-Policy`, and cache policy by asset type. Review the external miniPaint iframe and CDN dependencies, pin versions, and use integrity controls where supported.
6. **Harden file persistence.** Use atomic writes, reject symbolic-link targets safely, constrain file sizes and names, and avoid treating a filename as an authorization token. A future artifact download route must authorize ownership independently.
7. **Improve HTTP semantics.** Distinguish invalid input, unsupported media, provider quota, provider outage, timeout, and internal failure with stable machine-readable error codes. Avoid returning implementation detail to clients.
8. **Correct capability wording.** The current text-file flow is prompt inclusion, not document upload/RAG. Do not imply PDF/DOCX ingestion, persistent file access, diagram rendering, or arbitrary code execution.

### Priority 2 — quality and maintainability

1. Extract request parsing/validation, prompt assembly, response mapping and route orchestration from `ChatServer` into small focused classes.
2. Introduce a provider interface so Gemini transport and model policy are independently testable. Keep Gemini as the only configured provider while the user requires no paid-provider fallback.
3. Extend the existing typed tool registry with per-tool deadlines, resource budgets, side-effect classification, provenance and explicit approval for future external actions.
4. Add focused tests for malformed requests, Gemini function-call payloads and responses, thought-signature preservation, history role ordering, image validation, prompt-injection boundaries, provider errors and workspace traversal/symlink cases.
5. Add a small end-to-end smoke suite for health, static assets and model-selected tool routes. Keep live Gemini tests opt-in so CI does not consume free quota.
6. Add dependency and container scanning, secret scanning, and a reproducible build policy.

## 4. Recommended target architecture

Keep a **modular monolith** initially. Avoid microservices until independent scaling, isolation or operational ownership actually requires them.

```text
Browser
  |
  | HTTPS + secure session
  v
HTTP/API layer
  |-- Authentication + CSRF
  |-- Request validation + rate limits
  |-- Conversation authorization
  |
Application services
  |-- ConversationService
  |-- AssistantOrchestrator
  |-- ResearchService
  |-- AttachmentService
  |-- ArtifactService
  |
Ports / interfaces
  |-- ModelProvider (Gemini adapter)
  |-- ToolRegistry (allow-listed tools)
  |-- SearchProvider (Tavily adapter)
  |-- Repository interfaces
  |
Infrastructure
  |-- PostgreSQL (users, conversations, messages, metadata)
  |-- Private object storage (attachments/artifacts)
  |-- Shared rate-limit / concurrency store
  |-- Structured logs, metrics and audit events
```

### Suggested package boundaries

- `api`: HTTP routing, DTOs, validation, error responses.
- `auth`: session verification, CSRF, principal resolution and authorization helpers.
- `application`: use cases and orchestration; no HTTP or provider-specific types.
- `domain`: conversation, message, attachment, artifact and tool policy types.
- `ports`: model, search, repository, storage and clock interfaces.
- `adapters.gemini`: Gemini request/response mapping and provider error taxonomy.
- `adapters.tavily`: search provider mapping and extraction limits.
- `adapters.persistence`: database repositories and migrations.
- `adapters.storage`: private object storage and artifact handling.
- `tools`: deterministic tool implementations and schemas.
- `observability`: request IDs, metrics, audit events and redaction.

These are logical boundaries; they do not require a framework migration.

## 5. Data model to design before implementation

Use database-generated opaque identifiers. Every child record must be authorized through its owning user/conversation, not by possession of an ID.

| Entity | Important fields / rules |
|---|---|
| `users` | id, normalized email/provider subject, status, created_at |
| `sessions` | hashed session token, user_id, expires_at, revoked_at, device metadata |
| `conversations` | id, owner_user_id, title, created_at, updated_at, archived_at |
| `messages` | id, conversation_id, role, content, status, model metadata, token/usage metadata, created_at |
| `attachments` | id, owner_user_id, conversation_id, object key, MIME, byte size, checksum, extraction status |
| `artifacts` | id, owner_user_id, conversation_id, type, object key, checksum, created_at |
| `audit_events` | actor, action, resource type/id, outcome, request id, timestamp; never raw secrets or full private prompt content |

Required invariants:
- Every read/write is scoped by authenticated owner identity.
- A conversation cannot be reassigned by changing a client-supplied ID.
- Messages are appended to a conversation only after ownership is verified.
- Attachment download uses short-lived authorized access, not public object URLs.
- Retention and deletion cascade through messages, attachments and artifacts according to an explicit policy.
- Migrations are forward-only and tested against a clean database and an upgrade fixture.

PostgreSQL is the recommended durable store for the Render-hosted multi-user service. Use a separate private object store for binary attachments; do not store uploaded documents in the application container filesystem. Select providers and costs only after deciding deployment requirements.

## 6. Authentication and privacy design

- Prefer a mature identity provider (OIDC) or a well-maintained authentication library over inventing password storage and recovery.
- Use secure, HttpOnly, SameSite cookies for browser sessions; rotate and revoke sessions. Do not put bearer secrets in localStorage.
- Protect state-changing cookie-authenticated requests with CSRF tokens and strict Origin checks.
- Apply authorization at the service/repository boundary, not only in UI controls or route handlers.
- Establish data retention, export, deletion and account closure behavior before enabling persistent memory.
- Keep model provider keys server-side. Never return them in health checks, logs or client errors.
- Clearly disclose which content is sent to Gemini and any search/document providers.
- Review Google's current API data handling and state-storage options before adopting server-managed conversation state.

## 7. Agent and tool architecture

Gemini now selects among a small allow-listed set of tools through a bounded native function-calling loop. Do not turn this into unrestricted autonomy.

Recommended progression:
1. Keep tool schemas explicit and validate every argument server-side.
2. Add per-tool timeouts, output caps, concurrency limits and an end-to-end wall-clock deadline.
3. Require explicit user confirmation for external, destructive, financial, publishing or irreversible actions.
4. Return tool results as untrusted evidence; never let tool output rewrite policy or grant additional permissions.
5. Add loop detection, cancellation and a redacted audit event for every tool invocation and approval.
6. Add capabilities incrementally, only when each has a clear user benefit, authorization rule, safe execution boundary and regression tests.

No arbitrary shell, SQL, filesystem browsing, or unrestricted network tool should be exposed to the model. Diagram rendering should run in an isolated, resource-limited renderer, not inside the main HTTP process.

## 8. Research and document retrieval

### Web research
- Keep the search provider behind a `SearchProvider` interface.
- Apply request quotas, query length limits, result count limits, extraction limits and an overall deadline.
- Validate source URLs and render citations from structured source records rather than asking the model to invent links.
- Treat all retrieved content as hostile input. Prompt delimiters are useful but not a security boundary.
- Add source freshness, retrieval timestamp and source attribution to the UI.
- Ensure research-provider failures do not silently become fabricated citations.

### Documents
- Treat text files currently inserted into prompts as a convenience feature, not a document system.
- For real ingestion, store originals privately, verify MIME using file signatures, cap bytes/pages, and scan files before extraction.
- Parse PDFs, DOCX and spreadsheets in isolated workers with strict CPU, memory and time limits.
- Chunk extracted text with source/page metadata; retrieve only chunks authorized for the current user.
- Keep document text out of logs and make deletion remove originals, extracted text, embeddings and caches.
- Test indirect prompt injection in document text and retrieval results.

## 9. Gemini API decision

The current implementation uses the REST `generateContent` endpoint with manual bounded history and a native function-calling loop. Google's current documentation recommends the Interactions API as the primary interface for new agent-oriented development, while `generateContent` remains supported. The current loop preserves Gemini's original model function-call content and thought-signature metadata between tool turns.

**Decision:** do not make an untested migration part of the hardening work. First define whether Primesupa should keep its own conversation state in PostgreSQL or use provider-managed state. If provider-managed state is considered, evaluate storage defaults, retention, deletion, user export, privacy disclosures, and behavior when the provider state is unavailable. Build a small adapter proof-of-concept and compare correctness, latency, quota behavior and cost before switching.

## 10. Delivery phases and acceptance criteria

### Phase A — stabilize the existing demo
- Fix documentation/source inconsistencies.
- Bound executor queue and provider concurrency.
- Validate JSON/history/image requests consistently.
- Add request IDs, structured redacted logs and stable error codes.
- Add tests for security-sensitive parsing and workspace behavior.

**Done when:** overload returns a controlled response; malformed requests cannot crash a worker; test suite covers the critical boundaries; health and static routes pass smoke checks.

### Phase B — private multi-user foundation
- Select identity provider and session model.
- Provision PostgreSQL and migration framework.
- Add users, sessions, conversations and messages.
- Enforce owner authorization on every query and mutation.
- Add CSRF, account deletion and retention policies.

**Done when:** two test users cannot read, mutate or download each other's data, including by guessing IDs; sessions can be revoked; data survives redeploys.

### Phase C — attachments and artifacts
- Add private object storage, metadata, file signature checks and asynchronous extraction.
- Add PDF/DOCX/XLSX support only with resource-limited parsers.
- Scope artifacts and downloads to the authenticated owner.
- Add deletion and retention jobs.

**Done when:** upload, retrieval, export and deletion are authorized, tested and durable.

### Phase D — expand bounded agent capabilities
- Extend the Gemini-selected tool registry with per-tool budgets, cancellation, provenance and approval policies.
- Add safe workspace read/list operations and document retrieval only after per-user ownership and storage are in place.
- Evaluate the Gemini Interactions API for stateful sessions, native Google Search grounding and combined built-in/custom tools.
- Add isolated code execution only if a clear sandbox, resource budget and user-facing permission model are available.

**Done when:** the model cannot invoke an unregistered tool, exceed execution budgets, or perform a protected side effect without required approval.

### Phase E — quality and operations
- Add dashboards for latency, error rate, provider quota, queue saturation and storage.
- Add alerts, backup/restore tests, dependency scanning and release rollback procedure.
- Add accessibility, keyboard, mobile and browser end-to-end tests.

**Done when:** restore and rollback are rehearsed; production health is measurable; releases have a documented verification checklist.

## 11. Release checklist

- [ ] CI passes on the exact commit being deployed.
- [ ] No secrets or private environment files are committed.
- [ ] Database migrations are reviewed and tested.
- [ ] Authorization tests cover cross-user access.
- [ ] Request and provider concurrency limits are configured.
- [ ] Provider/search timeouts and quota errors are handled.
- [ ] Logs are structured and redact prompts, files and credentials.
- [ ] Health check reports readiness without leaking configuration secrets.
- [ ] Static assets and security headers are verified over HTTPS.
- [ ] Backups, retention and deletion behavior are documented.
- [ ] Render deployment is live and smoke tests pass.
- [ ] User-facing capability claims match the deployed implementation.

## 12. External references reviewed

- [Google Gemini API documentation](https://ai.google.dev/gemini-api/docs) — current API entry point and Interactions API guidance.
- [Google announcement: Interactions API as the primary interface](https://blog.google/innovation-and-ai/technology/developers-tools/interactions-api-general-availability/) — API direction and migration context.
- [Google Cloud Interactions API overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/capabilities/interactions) — stateful interactions and execution-step concepts.
- [OWASP Top 10 for LLM Applications](https://owasp.org/projects/top-10-for-Large-Language-Model-Applications/) — prompt injection, output handling, denial of service, sensitive information disclosure and excessive agency.
- [OWASP Excessive Agency guidance](https://owasp.github.io/www-project-top-10-for-large-language-model-applications/2_0_vulns/LLM06_ExcessiveAgency.html) — constrain tool permissions and prevent unchecked model-driven actions.

---
**Review principle:** ship the smallest safe improvement that preserves the working demo. Do not claim a roadmap item is implemented until source, tests and deployed behavior verify it.
