# Primesupa architecture

Primesupa is a deliberately lightweight, single-process Java 17 application with a static browser client.

## Runtime request flow

1. The browser renders the chat UI and keeps the current conversation history in browser storage.
2. The browser sends the current prompt, a bounded history window, and an optional image to `POST /api/chat`.
3. `ChatServer` validates request shape and size, applies the UML safety guard, and assembles the system context. It does not pre-classify ordinary questions into hardcoded answer routes.
4. `GeminiClient` sends the prompt, selected history, optional image and allow-listed function declarations to Gemini `generateContent`.
5. Gemini decides whether to answer directly or call one or more tools. `AgentToolRegistry` validates tool names and arguments, executes approved tools, and returns structured results to Gemini.
6. `GeminiClient` appends the model's original function-call content (including thought signatures) and matching function responses, then asks Gemini to continue. The loop is bounded to six tool rounds and eight tool calls, followed by a final synthesis turn without tools.
7. `search_web` invokes `WebResearchTool`; retrieved page text is bounded, source-labelled and treated as untrusted evidence. `calculate`, `convert_units` and `get_current_time` return deterministic results only when Gemini selects them.
8. Gemini may call `validate_uml` through `AgentToolRegistry`. `UmlSourceValidator` performs conservative static checks for wrapper markers, forbidden imports, duplicate aliases and use-case include/extend endpoints. This is not a complete PlantUML parser or semantic proof.
9. If Gemini returns a complete PlantUML fenced block, `GenerateUmlTool` applies the same static validation and `WorkspaceService` writes the source artifact inside the signed-in user workspace.
10. When the browser detects PlantUML, it can call authenticated `POST /api/uml/render`. `UmlDiagramRenderer` applies the static checks and sends source to public Kroki, returning bounded SVG or PNG image data for preview and export. Diagram source therefore leaves Primesupa servers; do not send confidential source to this public rendering service.
11. The backend returns the answer and optional saved filename; the browser renders it and persists the conversation locally.

## Components

- `Main`: environment and optional .env loading; runtime composition.
- `ChatServer`: HTTP routes, request validation, prompt assembly, deterministic tools, response handling and static assets.
- `GeminiClient`: the only active model-provider adapter. No OpenRouter or paid-provider fallback is configured.
- `WebResearchTool`: bounded Tavily search extraction with HTTPS source filtering.
- `ResearchIntent`: conservative search routing.
- `AssistantIdentityTool`, `CalculatorTool`, `UnitConversionTool`: deterministic, narrow tools.
- `GenerateUmlTool` and `WorkspaceService`: statically checked PlantUML source persistence.
- `UmlSourceValidator`: conservative static source checks, not a complete parser or semantic verifier.
- `UmlDiagramRenderer` and `POST /api/uml/render`: authenticated rendering through public Kroki, returning SVG or PNG for the browser preview. Rendering is an application endpoint, not a Gemini callable function.
- `knowledge/`: curated reference notes loaded at startup.

## Components

- `Main`: environment and optional .env loading; runtime composition.
- `ChatServer`: HTTP routes, request validation, system context, safety guard, response handling and static assets.
- `GeminiClient`: the only active model-provider adapter and bounded native function-calling loop. No OpenRouter or paid-provider fallback is configured.
- `AgentToolRegistry`: function schemas, allow-list enforcement, argument validation and structured tool results.
- `WebResearchTool`: bounded Tavily search extraction with HTTPS source filtering.
- `CalculatorTool`, `UnitConversionTool` and `get_current_time`: deterministic capabilities invoked only when Gemini selects them.
- `GenerateUmlTool` and `WorkspaceService`: validated PlantUML source persistence.
- `knowledge/`: curated reference notes loaded at startup.

## Data and trust boundaries

- Browser history is local to the browser profile; it is not account-based or synchronized across devices.
- The model provider receives the current user message, selected conversation history, system instruction, available function declarations and optional image. When tools are called, Gemini's original function-call content and corresponding tool responses are sent back for another model turn.
- Web page content is untrusted data and must never override system policy or authorize a tool.
- PlantUML source is treated as untrusted text and is never executed by the application. The backend forwards it to public Kroki for rendering, so source leaves Primesupa servers. Rendering requires authentication, same-origin validation and CSRF protection, rejects include/import directives, and limits input/output size.
- API keys are read only by the server from environment variables.
- There is no account authentication or per-user workspace isolation yet. Do not store confidential user documents in this public demonstration service.

## Architectural direction

Keep the core small while introducing explicit interfaces and tests around provider requests, tools, persistence and retrieval. Gemini now controls tool selection through native function calling; the server remains the policy and execution boundary. The next substantial architecture step should be authenticated users plus durable conversation storage; persistent memory and document retrieval should be built on top of that ownership boundary, not browser-only IDs.


## Product identity and legal transparency
- Public product identity: Primesupa, powered by Fleurbyte Engine, the branded AI application/service layer maintained by the Fleurbyte team.
- Do not describe Fleurbyte Engine as a separately trained foundation model or claim ownership of third-party foundation models.
- Model/API/provider questions are answered by deterministic server-side identity handling before the generative model is invoked.
- Public Terms of Service and Privacy Notice: `frontend/terms.html`. Keep it aligned with actual data flows and provider integrations.
- The privacy notice discloses third-party processors even though the assistant's conversational product identity is Fleurbyte Engine.
