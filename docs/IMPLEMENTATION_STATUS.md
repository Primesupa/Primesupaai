# Implementation status

## Implemented
- Java 17 Maven backend and responsive browser chat interface.
- General-purpose Primesupa assistant prompt with a strong UML/software engineering speciality.
- General user questions are no longer rejected by a UML-only keyword gate.
- OpenRouter integration configured for the free model router by default.
- Curated UML, OOP, requirements-engineering, behavioural-diagram and PlantUML notes loaded into the system context.
- Safe deterministic arithmetic calculator (+, -, *, /, %, parentheses and decimals).
- PlantUML source extraction, basic wrapper validation and workspace-scoped file saving.
- English/French teaching guidance and beginner-friendly response patterns.
- Dark/light appearance preference and basic markdown/code display in the chat UI.
- No arbitrary shell execution exposed through the public web API.

## Current limitations
- This uses an existing hosted foundation model; prompt instructions and reference notes are not model fine-tuning and cannot guarantee every answer is correct.
- The application still uses a single OpenRouter chat-completion call rather than the full original DevHarness tool-calling loop.
- The currently wired tools are calculator and PlantUML workspace writer. General web browsing, arbitrary code execution, workspace read/list, persistent memory and sub-agent delegation are not exposed.
- PlantUML is saved as source; server-side diagram rendering/preview has not yet been integrated.
- Chat history currently lives in the browser session and is not a durable account-based memory system.
- Free model availability, speed, context limits and rate limits depend on OpenRouter's current free providers.

## Reference architecture and next work
- The supplied DevHarness Java archive was inspected and mapped. Its Agent, AgentFactory, ToolRegistry, context compaction, JSON memory and sub-agent patterns remain the reference for a future full integration.
- The original shell tool must not be exposed to the public web application: its command allow-list is not a true sandbox.
- Next useful work: port the multi-step tool loop with strict per-tool schemas, persistent user-controlled memory, workspace list/read, PlantUML rendering/preview, conversation persistence and broader integration tests.
