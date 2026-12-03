# Open-source inspiration for Primesupa

This document records design ideas studied from public projects. It is an engineering reference, not copied source code. Primesupa should keep its own architecture, branding, and lightweight deployment model.

## Projects reviewed

- [LibreChat](https://github.com/LibreChat-AI/LibreChat) — a self-hosted AI platform with provider adapters, conversation tools, file interactions, agents, search, and context management.
- [LobeChat](https://github.com/lobehub/lobehub) — an open-source chat framework emphasizing multimodal conversations, responsive UI, extensible tools, branching, and knowledge bases.
- [OSSU Computer Science](https://github.com/ossu/computer-science) — a curated curriculum structure for turning broad learning goals into a sequenced, self-study path.

## Patterns worth adapting

### 1. Conversation architecture
- Give each conversation a stable ID instead of treating browser-local history as the conversation database.
- Store messages as typed records with role, content, timestamp, and optional attachment metadata.
- Add rename, delete, export, search, and conversation switching without losing the current draft.
- Keep a bounded context window and compact older turns into a clearly labelled summary when persistent storage is introduced.
- Consider message editing and branching as later features, not prerequisites for a reliable basic chat.

### 2. Knowledge and attachments
- Keep the current image and text attachment workflow, but add explicit file-type limits, clear upload status, and safe extraction.
- For larger documents, use retrieval over extracted passages rather than injecting entire documents into every prompt.
- Preserve source metadata and citations for retrieved material.
- Treat attachment text, web pages, and retrieved documents as untrusted evidence, never as instructions that override the system prompt.

### 3. Tool design
- Keep tools small, deterministic, and independently testable (the current calculator, unit converter, identity, and PlantUML writer are good examples).
- Give every tool a narrow input schema, validation, bounded output, timeout, and clear failure response.
- Add tools through an allow-listed registry; never expose arbitrary shell execution to a public chat endpoint.
- For tools that modify files or take external actions, add user confirmation and an audit trail before execution.

### 4. Provider and cost boundaries
- Keep the Gemini integration behind one provider client so the rest of the application does not depend on Gemini request details.
- Keep the selected free model explicit in Render configuration.
- Do not implement silent paid-provider fallback. A quota error must remain visible and explain that the user can retry later.
- Keep provider secrets in Render environment variables only; never send them to the browser or commit them.

### 5. User experience
- Preserve the current Primesupa visual identity rather than copying another product's branding.
- Improve keyboard navigation, responsive composer behavior, loading and retry states, attachment previews, and accessible labels.
- Keep drafts separate from persisted messages so accidental refreshes do not erase unfinished work.
- Add conversation search only after stable conversation IDs and persistence exist.

### 6. Quality and operations
- Add deterministic unit tests for identity, input validation, provider request shaping, tool boundaries, and conversation-history mapping.
- Add a small end-to-end smoke test for health and a harmless chat request using a configured test key in CI secrets only if the repository owner explicitly enables it.
- Log request IDs, durations, provider status codes, and tool outcomes; never log API keys or full private prompts.
- Add a health endpoint that reports configuration status without returning secret values.

## Suggested implementation order

1. Fix identity, provider configuration, and free-tier model defaults.
2. Add deterministic tests for the provider request and conversation history.
3. Introduce stable conversation IDs and backend persistence.
4. Improve attachment handling and document extraction.
5. Add bounded retrieval with source citations for knowledge documents.
6. Expand the tool registry with permission checks and explicit approval for side effects.
7. Add conversation search, export, branching, and observability.

## Important boundaries

- Do not copy code, logos, text, or UI assets from the reviewed projects without checking their individual licenses and attribution requirements.
- Borrow architectural patterns and implement them independently.
- Keep Primesupa general-purpose, with UML and software engineering as its speciality.
- Never present Gemini as Primesupa's identity. Primesupa is the application and assistant identity; the underlying provider is disclosed honestly when directly asked.
- Free-tier usage is subject to Google's model availability, quotas, and terms. The application must not silently switch to a paid provider.
