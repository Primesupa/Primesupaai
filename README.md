# UML Studio — AI UML Assistant

UML Studio is a Java 17 web application for UML learning and software modelling. It combines a browser chat interface, an OpenRouter-backed assistant, backend UML-domain validation and PlantUML artifact saving.

## Current features
- Responsive browser-based chat interface.
- Java HTTP API and OpenRouter integration.
- UML-only request gate before model calls, with English/French UML vocabulary and ambiguous-topic rejection.
- UML-focused system instructions.
- PlantUML extraction and .puml saving in the configured workspace.
- Additional workspace-safe UML generation adapter.
- Address-book modelling examples: use-case, class, activity and sequence diagrams.
- No arbitrary shell execution exposed by the web application.

## Requirements
- JDK 17+
- Maven 3.9+
- OpenRouter API key

## Run locally
1. Copy .env.example to .env and set OPENROUTER_API_KEY.
2. Build: mvn -f backend/pom.xml clean verify.
3. Run: mvn -f backend/pom.xml exec:java.
4. Open http://localhost:8080.

## Repository structure
- backend/ — Java API, LLM client, domain gate, workspace and PlantUML tools.
- frontend/ — static browser chat application.
- workspace/ — generated UML artifacts at runtime.
- examples/address-book/ — editable PlantUML course examples.
- docs/ — architecture, security, requirements, source map and implementation status.
- teacher-materials/ — notes about the supplied course archives.

## Security notes
The web application does not expose the original DevHarness shell tool. Its allow-list is not a sandbox. Generated files are intended to stay within the configured workspace. Never commit API keys or private environment files.

## DevHarness integration status
The supplied DevHarness Java archive has been inspected and mapped. The current web API still uses a simple chat-completion request; the original multi-step agent/tool-calling loop, memory, context compaction and sub-agent architecture have not yet been fully ported. See docs/DEVHARNESS_SOURCE_MAP.md and docs/IMPLEMENTATION_STATUS.md.

This is an active development foundation, not a completed production release.
