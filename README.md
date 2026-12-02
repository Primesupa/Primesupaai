# UML Studio — AI UML Assistant

A Java 17 application inspired by the supplied DevHarness teaching project. It provides a browser chat interface for UML modelling, a strict UML-domain gate, PlantUML generation, and workspace-scoped file operations.

## Structure
- `backend/` — Java HTTP API, OpenRouter client, UML guard, PlantUML and workspace services.
- `frontend/` — browser-based chat application.
- `workspace/` — generated UML artifacts (created at runtime).
- `docs/` — architecture, security, teacher brief and setup notes.
- `examples/` — UML examples for the address-book modelling scenario.

## Requirements
JDK 17+, Maven 3.9+, and an OpenRouter API key.

## Run
1. Copy `.env.example` to `.env` and set `OPENROUTER_API_KEY`.
2. Run `mvn -f backend/pom.xml clean package`.
3. Run `mvn -f backend/pom.xml exec:java`.
4. Open http://localhost:8080.

File operations are confined to the configured workspace. Arbitrary shell execution is not exposed. Never commit API keys or private environment files.

## UML scope
Use-case, class, sequence, activity, state-machine, component, package and deployment diagrams; PlantUML generation and analysis; object-oriented modelling concepts. Non-UML requests are rejected by a backend guard before reaching the LLM.

## Status
Initial project foundation. See `docs/IMPLEMENTATION_STATUS.md` for implemented features and remaining work.