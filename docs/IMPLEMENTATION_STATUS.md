# Implementation status

## Implemented

- Java 17 Maven backend and responsive static browser client.
- Primesupa general-purpose assistant identity with UML/software engineering speciality.
- Google Gemini API integration using `gemini-3.5-flash-lite` by default.
- No paid-provider fallback; free quota/rate-limit errors are surfaced to the user.
- Server-side identity, calculator and unit-conversion routes.
- Curated UML, OOP, requirements, behavioural-diagram, PlantUML, programming and learning notes loaded into the system context.
- Explicit/freshness-sensitive web research through the bounded Tavily integration.
- Optional image input through Gemini inline image data.
- PlantUML fenced-block extraction and workspace-scoped source saving.
- Dark/light theme, responsive chat layout, local recent-chat history and image editor integration.
- GitHub Actions workflow runs frontend JavaScript syntax validation and Maven clean verify.

## Current limitations (verified from source)

- Chat history is stored in browser localStorage; it is not durable server-side storage and does not synchronize between devices.
- There is no login, account identity, per-user authorization or per-user workspace isolation.
- Generated PlantUML files are local to the running container unless persistent storage is configured.
- The model integration is a single generateContent request, not a multi-step model-driven tool-call loop.
- Web research is an independent pre-model retrieval step; the model does not dynamically select tools.
- Image input is supported; general document extraction/RAG is not yet implemented.
- PlantUML source is saved, but diagrams are not rendered or visually validated server-side.
- The service is a public demonstration and must not be treated as a confidential personal workspace.

## Architecture priorities

1. Protect the public API from accidental abuse with bounded request concurrency and rate limits.
2. Add provider request-shaping tests and deterministic conversation-history tests.
3. Introduce authenticated users and durable conversations before adding persistent personal memory.
4. Add private document ingestion and retrieval with per-user authorization and source citations.
5. Add a typed, allow-listed tool registry with bounded execution, explicit approval for side effects and audit events.
6. Add diagram rendering in an isolated service only after validating resource limits and output sanitization.
7. Add production monitoring and persistent storage appropriate to the deployment platform.

## Open-source patterns studied

See [OPEN_SOURCE_INSPIRATION.md](OPEN_SOURCE_INSPIRATION.md). The current roadmap borrows architectural patterns from LibreChat and LobeChat while keeping Primesupa's own Java architecture and branding.
