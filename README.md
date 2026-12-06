# Primesupa — AI assistant with a UML speciality

Primesupa is a general-purpose AI chat application backed by Google Gemini. It can answer everyday questions and help with maths, programming, writing and study tasks, with deeper curated guidance for UML, object-oriented programming, software engineering and PlantUML modelling.

## Current capabilities
- Responsive chat interface with dark and light themes.
- KaTeX-powered inline and display mathematics for readable educational answers.
- Integrated miniPaint Image Studio for layered browser-based image editing; export and attach edited images back to a conversation.
- Curated Open Source Society University computer-science learning roadmap for structured self-study guidance.
- Google Gemini API integration using `gemini-3.5-flash-lite` on the free tier; no paid-provider fallback is configured.
- General-purpose conversation; ordinary questions are not blocked by a UML-only keyword filter.
- Product identity: Primesupa introduces itself as Primesupa and presents Fleurbyte Engine as its public AI technology/application layer, developed and maintained by the Fleurbyte team. Model/API/provider identity questions receive a deterministic Fleurbyte Engine response; the engine is not claimed to be a separately trained foundation model. Technical provider integrations remain documented for developers and in the Privacy Notice.
- Beginner-friendly teaching instructions with English/French support and guidance for common Arabic/French technical vocabulary.
- Curated UML, OOP, requirements, behavioural diagrams, PlantUML, programming/debugging, general learning and critical-thinking notes loaded from `knowledge/*.md` at server startup.
- Product identity and creator information are provided to Gemini as trusted application context.
- Safe deterministic calculator for basic arithmetic expressions.
- Allow-listed unit converter for common distance, mass and temperature conversions.
- PlantUML generation and validated saving of complete `.puml` blocks to the configured workspace.
- Gemini-selected Tavily web research: Gemini decides when live or externally verifiable information is needed.
- Optional Cloudflare Workers AI image generation through the allow-listed `generate_image` function tool. It is offered only for authenticated, saved chats when both Cloudflare credentials are configured.
- Native Gemini function calling with a bounded multi-step agent loop, allow-listed tool registry, tool-result feedback, source citations and untrusted-content handling.
- Follow-up conversations can refer to the preceding research summary and citations through chat history.
- UML use-case, class, sequence, activity and state-machine reference examples.
- No arbitrary shell execution exposed by the web application.

## Image generation
- Optional Cloudflare Workers AI image generation using `@cf/black-forest-labs/flux-1-schnell`.
- Configure `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` on the server to enable it. Create a Workers AI API token in the Cloudflare dashboard, or grant a custom token both `Workers AI - Read` and `Workers AI - Edit` permissions. `IMAGE_DAILY_CAP` is an application safety cap (default 100), not a provider allowance. The feature remains disabled when either Cloudflare variable is missing.
- Generated images are stored in owner and chat scoped MongoDB documents and served only to the authenticated owner. No image bytes or provider credentials are stored in chat messages or sent to the browser as base64.
- Image generation has per-user hourly and daily limits and request safety checks.
- Cloudflare Workers AI currently documents a free allowance of 10,000 Neurons per day, not a published fixed image count. `IMAGE_DAILY_CAP` is Primesupa's independent application safety cap.

## Tools currently available

Gemini receives function declarations and decides which tools to use for each request:

1. `search_web` — searches the public web through Tavily and returns bounded, labelled sources for Gemini to synthesize.
2. `calculate` — evaluates safe arithmetic expressions without executing code.
3. `convert_units` — converts supported physical measurements.
4. `get_current_time` — retrieves the current time for an IANA time zone.
5. `generate_image` — optionally creates an image through Cloudflare Workers AI when configured. It is exposed only for signed-in users in an owned chat.
6. PlantUML workspace saving — validates and saves complete PlantUML blocks returned by Gemini.

Tool calls execute server-side through an allow-listed registry. Results are sent back to Gemini for another reasoning turn. The loop is limited to six tool rounds and eight tool calls per request. Arbitrary shell, SQL and unrestricted filesystem access are not exposed. Web search attempts keyless access when `TAVILY_API_KEY` is absent; the key enables authenticated usage.

## Legal and privacy
The public [Terms of Service & Privacy Notice](frontend/terms.html) explains acceptable use, AI limitations, Fleurbyte intellectual property, account data, conversation handling and third-party processors. The legal document is a project-specific draft and requires verified operator contact/legal details and qualified review before commercial publication.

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
This is a compact single-process AI application powered by Gemini; it is not a separately trained or fine-tuned foundation model. The knowledge notes and system instructions improve consistency but do not guarantee correctness. Gemini free-tier models have variable availability, context limits and rate limits. When the free quota is exhausted, requests fail clearly; the app does not switch to paid models. The DevHarness-inspired tool-calling loop is implemented with bounded Gemini function calling. Workspace read/list tools, context compaction, sub-agent delegation and broader integrations remain future work. Web research attempts keyless access when `TAVILY_API_KEY` is absent; availability and limits depend on the search provider. The current automated unit suite runs during the Docker build. The miniPaint editor is loaded from its official upstream GitHub Pages host and requires an internet connection; users must export an edited image before attaching it back to Primesupa. KaTeX assets are loaded from a pinned jsDelivr release. Full DOCX/XLSX/PDF editing is not yet integrated.

## Security
Never commit API keys or private environment files. Do not expose arbitrary shell execution to the public web application. Generated artifacts must remain inside the configured workspace. Account-backed chat, image and memory records are owner-scoped and require an authenticated session. Keep all provider credentials in server-side environment variables, never in the frontend or repository.
