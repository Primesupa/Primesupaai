# Primesupa architecture

Primesupa is a Java 17 server application with a static browser client. Gemini supplies language generation; server-side allow-listed tools, curated knowledge and application workflows provide additional capabilities. The repository does not contain a separately fine-tuned foundation model.

## Runtime chat flow

1. The browser sends a user message, bounded conversation history and optional image to `POST /api/chat`.
2. In the deployed application, `ChatServer` authenticates the session, checks request size and shape, gathers attachment context and prepares the system prompt.
3. `ChatServer` combines the core assistant instructions with the curated Markdown notes in `knowledge/`. UML notes are loaded first within a bounded 36,000-character budget.
4. `GeminiClient` sends the prompt, history, image and allow-listed function declarations to Gemini `generateContent`.
5. Gemini may answer directly or request a declared function. `AgentToolRegistry` validates the function name and arguments, runs the corresponding server-side capability and returns structured data.
6. `GeminiClient` preserves the model's original function-call message, including thought signatures, adds the matching function responses, and continues. The loop is bounded to six rounds and eight calls.
7. If the final answer contains a complete PlantUML fenced block, `GenerateUmlTool` validates it and saves it in the signed-in user's isolated workspace. The response includes `savedFile` only after a successful write.
8. The browser detects PlantUML blocks and requests an authenticated preview from `POST /api/uml/render`. It displays the PNG preview and offers zoom, fit, SVG/PNG export and source download.

## Main components

- `Main`: environment loading, database, authentication, email and Gemini composition.
- `ChatServer`: HTTP routes, authentication, request validation, prompt assembly, chat orchestration, workspace saving and static assets.
- `GeminiClient`: Gemini transport and bounded native function-calling loop.
- `AgentToolRegistry`: allow-listed function declarations, argument validation and structured execution.
- `WebResearchTool`: bounded public web research with source extraction.
- `CalculatorTool`, `UnitConversionTool`, `get_current_time`: deterministic utilities.
- `save_memory`, `forget_memory`: account-owned memory operations, subject to explicit user intent and secret checks.
- `validate_uml`: conservative static PlantUML checks, not a full parser or semantic proof.
- `GenerateUmlTool` and `WorkspaceService`: checked PlantUML source persistence and owner-scoped workspace directories.
- `UmlSourceValidator`: bounded static checks for wrapper markers, forbidden imports, duplicate aliases and use-case include/extend endpoints.
- `UmlDiagramRenderer`: source validation and SVG/PNG rendering through public Kroki.
- `knowledge/`: curated learning material loaded into the model's system context.

## UML rendering and trust boundaries

The renderer is an application endpoint, not a Gemini callable function. The browser sends source to the Primesupa backend; the backend sends it as plain text to the public Kroki service and returns bounded image data. Diagram source therefore leaves Primesupa infrastructure. Users should not send confidential diagram source to the public renderer.

The rendering route requires a signed-in user, same-origin validation and CSRF validation. The source validator rejects PlantUML include/import directives and limits source size. The renderer restricts output to SVG or PNG, applies timeouts and bounds response size. The browser uses an image element for the PNG preview rather than inserting returned SVG markup into the page.

Static validation is deliberately conservative. It does not prove that all PlantUML syntax is valid, that every relationship is semantically correct, or that the diagram satisfies the requirements. Kroki parser acceptance and human/model requirements review are separate validation levels.

## Persistence and ownership

- MongoDB stores account and application data, including conversations and account memories.
- Workspace files are stored under a canonical workspace root. `WorkspaceService.forOwner` creates a UUID-scoped directory and checks canonical paths.
- Browser conversation history supports the active interaction; authenticated conversation routes persist account conversations in MongoDB.
- API keys and provider configuration are read by the server from environment variables. Never include them in prompts, logs or client responses.

## UML package distinction

The active chat implementation is under `studio.uml`. A separate `devharness.uml` package contains earlier/parallel workspace and UML support code. Do not assume a class in the latter package is on the active chat path. Verify callers and tests before changing either implementation.

## Model improvement strategy

Primesupa is improved through curated knowledge, prompt design, retrieval, bounded tools, tests and feedback. This repository workflow does not fine-tune Gemini's model weights. The next high-value work is to improve the requirements-to-model pipeline, extend static checks carefully, and add parser-backed validation without confusing rendering success with semantic correctness.
