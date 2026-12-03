# Implementation status

## Implemented

- Java 17 Maven backend and responsive static browser client.
- Primesupa general-purpose assistant identity with UML/software engineering speciality.
- Google Gemini API integration using `gemini-3.5-flash-lite` by default.
- No paid-provider fallback; free quota/rate-limit errors are surfaced to the user.
- Gemini-selected, allow-listed calculator and unit-conversion tools.
- Curated UML, OOP, requirements, behavioural-diagram, PlantUML, programming and learning notes loaded into the system context.
- Gemini-selected web research through the bounded Tavily integration.\n- Native Gemini function calling with a six-round/eight-call orchestration budget and server-side allow-list enforcement.
- Optional image input through Gemini inline image data.
- PlantUML fenced-block extraction and workspace-scoped source saving.
- Dark/light theme, responsive chat layout, local recent-chat history and image editor integration.
- GitHub Actions workflow runs frontend JavaScript syntax validation and Maven clean verify.

## Current limitations (verified from source)

- Chat history is stored in browser localStorage; it is not durable server-side storage and does not synchronize between devices.
- There is no login, account identity, per-user authorization or per-user workspace isolation.
- Generated PlantUML files are local to the running container unless persistent storage is configured.
- Gemini uses a bounded native function-calling loop with up to six tool rounds and eight tool calls per request.
- Gemini dynamically selects among the declared tools; the server validates and executes only allow-listed functions.
- Image input is supported; general document extraction/RAG is not yet implemented.
- PlantUML source is saved, but diagrams are not rendered or visually validated server-side.
- The service is a public demonstration and must not be treated as a confidential personal workspace.

## Architecture priorities

1. Protect the public API from accidental abuse with bounded request concurrency and rate limits.
2. Add Gemini request/response contract tests, simulated tool-call loop tests and deterministic conversation-history tests.
3. Introduce authenticated users and durable conversations before adding persistent personal memory.
4. Add private document ingestion and retrieval with per-user authorization and source citations.
5. Extend the tool registry with per-tool deadlines, resource budgets, provenance and approval policies for future side effects.
6. Add diagram rendering in an isolated service only after validating resource limits and output sanitization.
7. Add production monitoring and persistent storage appropriate to the deployment platform.

## Open-source patterns studied

See [OPEN_SOURCE_INSPIRATION.md](OPEN_SOURCE_INSPIRATION.md). The current roadmap borrows architectural patterns from LibreChat and LobeChat while keeping Primesupa's own Java architecture and branding.
