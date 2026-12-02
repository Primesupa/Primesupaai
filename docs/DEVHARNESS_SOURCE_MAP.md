# DevHarness source archive integration map

The uploaded `devharness-java(1).zip` is the original Java 17 Maven teaching harness. It contains 62 ZIP entries and these core packages:

- `devharness.agent`: `Agent`, `AgentFactory`, `CompactionMode`
- `devharness.context`: `AgentContext`, `Conversation`, and truncation/summary compaction strategies
- `devharness.llm`: OpenRouter client, messages, responses and tool-call records
- `devharness.tool`: tool interface, registry and support utilities
- `devharness.tool.file`: read, list and write workspace tools
- `devharness.tool.memory`: save, search and read memory tools
- `devharness.tool.agent`: sub-agent delegation
- `devharness.tool.shell`: shell tool and command policy
- `devharness.workspace`: workspace path validation
- `devharness.memory`: JSON-backed memory store
- `devharness.cli`: original terminal application

## Integration decisions

1. Preserve the original agent loop, context, tool registry, memory and compaction concepts as the reference architecture for the UML specialist.
2. Do not expose the original shell tool in the web application. Its command allow-list is not a true sandbox; the supplied harness README warns that commands may execute arbitrary code outside the workspace.
3. Retain workspace-scoped read/write/list capabilities only after path and symlink checks.
4. Apply the UML domain guard before every model request. A system prompt alone is not a security boundary.
5. Register UML generation as a first-class tool and save only validated PlantUML sources with the `.puml` extension.

## Current state

The repository has a Java HTTP backend and browser UI, a UML request guard, and PlantUML workspace adapters. The original DevHarness package tree has been inspected and mapped but is **not yet fully ported into the running server**. The web API currently uses a simple chat-completion call rather than the original multi-step tool-calling loop. This distinction is recorded so remaining integration work is visible rather than being claimed as complete.
