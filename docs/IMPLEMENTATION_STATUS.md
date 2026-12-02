# Implementation status

## In this first foundation
- Java 17 Maven backend structure.
- Browser chat interface with responsive layout.
- UML-only backend keyword guard.
- UML-specific system prompt.
- OpenRouter chat completion client.
- PlantUML fenced-block extraction and workspace save.
- No arbitrary shell command tool.
- Setup, architecture, security and teacher-requirements documentation.

## Still to complete
- Import/port the actual DevHarness source from the uploaded ZIP and preserve its Agent/AgentFactory, ToolRegistry, conversation, compaction, memory and sub-agent architecture. The ZIP archives themselves have not yet been committed to GitHub.
- Implement a dedicated `GenerateUmlTool` registered with the agent tool registry.
- Improve domain classification with positive and negative test cases; keyword matching is intentionally a starter heuristic.
- Add authenticated multi-user sessions and persistent conversation history.
- Add PlantUML rendering/preview and downloadable files.
- Add unit and integration tests, screenshots, deployment configuration and CI.
- Verify build and runtime using JDK 17+ and Maven.

Do not treat this foundation as a completed production release.