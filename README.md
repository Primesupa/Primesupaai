# Primesupa — AI assistant with a UML speciality

Primesupa is a general-purpose AI chat application backed by Google Gemini. It can answer everyday questions and help with maths, programming, writing and study tasks, with deeper curated guidance for UML, object-oriented programming, software engineering and PlantUML modelling.

## Current capabilities
- Responsive chat interface with dark and light themes.
- KaTeX-powered inline and display mathematics for readable educational answers.
- Integrated miniPaint Image Studio for layered browser-based image editing; export and attach edited images back to a conversation.
- Curated Open Source Society University computer-science learning roadmap for structured self-study guidance.
- Google Gemini API integration using `gemini-3.5-flash-lite` on the free tier; no paid-provider fallback is configured.
- General-purpose conversation; ordinary questions are not blocked by a UML-only keyword filter.
- Project identity: Primesupa introduces itself as Primesupa and identifies Supacactus as the creator/owner. It does not volunteer the model provider; if directly asked, it transparently identifies Google Gemini as the current provider.
- Beginner-friendly teaching instructions with English/French support and guidance for common Arabic/French technical vocabulary.
- Curated UML, OOP, requirements, behavioural diagrams, PlantUML, programming/debugging, general learning and critical-thinking notes loaded from `knowledge/*.md` at server startup.
- Deterministic project-owner identity answer (Supacactus).
- Safe deterministic calculator for basic arithmetic expressions.
- Allow-listed unit converter for common distance, mass and temperature conversions.
- PlantUML generation and validated saving of complete `.puml` blocks to the configured workspace.
- Gemini-selected Tavily web research: Gemini decides when live or externally verifiable information is needed.
- Native Gemini function calling with a bounded multi-step agent loop, allow-listed tool registry, tool-result feedback, source citations and untrusted-content handling.
- Follow-up conversations can refer to the preceding research summary and citations through chat history.
- UML use-case, class, sequence, activity and state-machine reference examples.
- No arbitrary shell execution exposed by the web application.

## Tools currently available
1. Assistant identity — introduces Primesupa consistently, identifies Supacactus as creator/owner, and only discusses the Gemini provider when directly asked.
2. Calculator — supports +, -, *, /, %, parentheses and decimal arithmetic. It does not execute code.
3. Unit converter — common km/mi, m/cm/mm, kg/lb, g/kg and Celsius/Fahrenheit conversions.
4. PlantUML workspace writer — validates the @startuml/@enduml wrapper and stores generated source inside the workspace.
5. Web research — searches Tavily, reads extracted page content, and provides grounded sources to the model for synthesis. Requires `TAVILY_API_KEY`.

The assistant must not claim to browse, run arbitrary code, render diagrams, or access arbitrary files unless the corresponding tool is configured and reports success. Web research uses the Tavily Search API; it can attempt keyless access, while `TAVILY_API_KEY` enables authenticated usage.

## Run locally
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`; set `TAVILY_API_KEY` to enable web research.
2. Build and test: `mvn --batch-mode -f backend/pom.xml verify`.
3. Run: `mvn --batch-mode -f backend/pom.xml exec:java`.
4. Open http://localhost:8080.

## Repository structure
- `backend/` — Java API, Google Gemini client, identity handler, calculator, unit converter, domain compatibility guard and PlantUML workspace writer.
- `frontend/` — static browser chat application.
- `knowledge/` — curated UML, OOP, requirements, general learning, programming and reasoning notes injected into the assistant context.
- `workspace/` — generated UML artifacts at runtime.
- `examples/address-book/` — editable PlantUML course examples.
- `docs/` — architecture, security, requirements and integration notes.
- `teacher-materials/` — notes about the supplied course archives.

## Important limitations
This is still a compact chat-completion application, not a fully trained or fine-tuned foundation model. The knowledge notes and system instructions improve consistency but do not guarantee correctness. Gemini free-tier models have variable availability, context limits and rate limits. When the free quota is exhausted, requests fail clearly; the app does not switch to paid models. The DevHarness-inspired tool-calling loop is now implemented with bounded Gemini function calling. Persistent memory, context compaction and sub-agent architecture are still future work. Diagram rendering/preview, server-side conversation persistence, workspace read/list tools, persistent memory, multi-step tool calling and diagram rendering/preview remain future work. Web research attempts keyless access when `TAVILY_API_KEY` is absent; availability and limits depend on the search provider. The current automated unit suite runs during the Docker build. The miniPaint editor is loaded from its official upstream GitHub Pages host and requires an internet connection; users must export an edited image before attaching it back to Primesupa. KaTeX assets are loaded from a pinned jsDelivr release. Full DOCX/XLSX/PDF editing is not yet integrated.

## Security
Never commit API keys or private environment files. Do not expose arbitrary shell execution to the public web application. Generated artifacts must remain inside the configured workspace. The current public demo has no user authentication or per-user storage isolation; do not use it for confidential material.
