# Implementation status

## In the current repository
- Java 17 Maven backend and responsive browser chat UI.
- OpenRouter chat-completion integration.
- UML-only backend request gate; unrelated prompts are rejected before the provider call.
- UML-specific system prompt in the HTTP server.
- PlantUML extraction and workspace save in the web API.
- Additional workspace-safe PlantUML adapter under `devharness.uml`.
- Dedicated `GenerateUmlTool` adapters for validated `.puml` output.
- Positive/negative domain-guard tests and PlantUML workspace tests added.
- Address-book use-case, class, activity and sequence PlantUML examples.
- Security, architecture, teacher requirements and DevHarness source-map documentation.
- Arbitrary shell execution is not exposed by the web server.

## Still required before calling this a completed DevHarness-based agent
- Port the actual DevHarness `Agent`, `AgentFactory`, `ToolRegistry`, tool-calling loop, conversation context, compaction and JSON memory into the running server. The present web API still uses a simple completion request and does not yet preserve the original agent runtime.
- Register UML generation in the ported DevHarness tool registry and wire workspace read/list/write tools.
- Import or otherwise preserve the supplied Modelio project archive in a usable repository form.
- Add conversation persistence/session handling, diagram rendering/preview and downloadable artifacts.
- Add complete integration tests and verify Maven build/runtime using JDK 17+.

Do not treat this as a production release until the remaining items are implemented and verified.
