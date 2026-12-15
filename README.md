<div align="center">

# Primesupa

**A thoughtful AI workspace with a UML speciality.**

Chat · Learn · Research · Create diagrams · Work with images and PDFs

[Open Primesupa](https://uml-studio-6lko.onrender.com) · [Source repository](https://github.com/Primesupa/Ai-Agent)

</div>

---

## Overview

Primesupa is a general-purpose AI assistant backed by Google Gemini, with deeper curated guidance for UML, object-oriented programming, software engineering and PlantUML modelling. It combines a responsive chat workspace with image editing, generated images, PDF workflows, web research and account-backed conversation history.

The product is designed to help people understand a problem, explore options and produce useful technical artifacts—not to replace verification or professional judgement.

## Product highlights

| Workspace | What it does |
|---|---|
| **AI chat** | General questions, study help, writing, programming and reasoning with persistent conversations. |
| **UML Studio** | Create and review use-case, class, sequence, activity and state-machine diagrams; preview and export PlantUML. |
| **Image Studio** | Edit images in the browser, then export and attach the result to a conversation. |
| **Research** | Search the public web through the configured provider and present source previews and citations. |
| **Files and PDFs** | Upload supported PDFs, request document generation and retrieve generated files from an authenticated session. |
| **Personal workspace** | Account settings, chat history, theme preferences, data export and account controls. |

## Screenshots

The following capture shows the deployed Primesupa workspace. It is included as a real product screenshot (not a mockup); account contact details have been obscured.

![Primesupa workspace home](docs/screenshots/workspace-home.webp)

The live application is available at [uml-studio-6lko.onrender.com](https://uml-studio-6lko.onrender.com).

## Architecture

```mermaid
flowchart LR
  U[Browser workspace] -->|HTTPS / JSON| S[Java ChatServer]
  S --> A[Authentication and session services]
  S --> G[Gemini client]
  G --> T[Allow-listed tool registry]
  T --> W[Web research]
  T --> C[Calculator and unit conversion]
  T --> I[Optional image generation]
  S --> D[(MongoDB)]
  S --> P[PlantUML workspace and renderer]
  S --> F[PDF generation and file storage]
```

### Request lifecycle

1. The browser sends the current prompt, bounded recent history and supported attachments to the Java API.
2. The server validates the request, checks the authenticated session and applies request/domain safeguards.
3. The Gemini client receives the prompt, curated knowledge and allow-listed function declarations.
4. When a tool is needed, the server validates and executes it, then returns bounded tool results to Gemini.
5. The response and eligible metadata are persisted to the owner-scoped conversation store and returned to the browser.

### Repository layout

| Path | Responsibility |
|---|---|
| `backend/` | Java API, Gemini integration, authentication, tools, storage, PlantUML and PDF services. |
| `frontend/` | Static browser application, workspace UI, styles and legal pages. |
| `knowledge/` | Curated UML, OOP, software engineering, programming and learning context. |
| `docs/` | Architecture, security, product decisions and implementation notes. |
| `examples/` | Editable PlantUML learning examples. |
| `workspace/` | Runtime UML artifacts; keep generated/private data out of source control. |

## Technology

- **Backend:** Java 17, Maven, built-in HTTP server and MongoDB integration.
- **AI:** Google Gemini API with bounded function calling.
- **Frontend:** HTML, CSS and vanilla JavaScript; no frontend framework build step.
- **Diagrams:** PlantUML source validation, rendering and export.
- **Deployment:** Docker on Render, automatically deployed from `main`.
- **Quality gate:** Java compile and tests, JavaScript syntax checks, and sign-in startup smoke tests.

## Local development

### Requirements

- Java 17
- Maven
- Node.js (for the frontend syntax/startup checks)
- MongoDB connection and a Google Gemini API key

### Setup

1. Clone the repository.
2. Copy `.env.example` to `.env`.
3. Configure at least `GEMINI_API_KEY` and the required database settings.
4. Build and test:

   ```bash
   mvn --batch-mode -f backend/pom.xml clean verify
   ```

5. Start the application:

   ```bash
   mvn --batch-mode -f backend/pom.xml exec:java
   ```

6. Open [http://localhost:8080](http://localhost:8080).

Optional integrations are disabled unless their server-side environment variables are configured. See `.env.example` and the feature notes below.

## Configuration

- `GEMINI_API_KEY` — required for Gemini-backed assistant responses.
- `TAVILY_API_KEY` — enables authenticated web research; availability also depends on the provider.
- `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` — enable optional image generation.
- `IMAGE_DAILY_CAP` — application-level image-generation safety cap.

Keep all credentials in server-side environment variables. Never add real secrets to the repository, browser bundle, README or CI logs.

## Security and privacy

- Authenticated conversations and generated files are scoped to their owner.
- Tool execution is allow-listed and bounded; arbitrary shell execution is not exposed.
- Generated artifacts must remain inside the configured workspace or owner-scoped storage.
- Provider credentials stay on the server.
- Review the [Privacy Policy](https://uml-studio-6lko.onrender.com/privacy) and [Terms of Service](https://uml-studio-6lko.onrender.com/terms) for the current application disclosures.

## Important limitations

Primesupa is an application powered by Gemini; it is not a separately trained or fine-tuned foundation model. Curated knowledge and system instructions improve consistency but cannot guarantee correctness. AI-generated diagrams, code, citations, calculations and documents must be reviewed before use.

Provider availability, free-tier quotas, model context limits and external service policies can change. Optional integrations remain unavailable when their server-side configuration is missing. The Image Studio editor and KaTeX stylesheet currently load from their documented upstream hosts and require an internet connection.

## Contributing and release process

- Production changes are made directly on `main` using forward-only commits.
- Do not amend commits, force-push or deploy an unverified partial change.
- Before pushing, inspect the current workflow and latest CI logs.
- The required GitHub Actions gate runs frontend syntax checks, the sign-in startup smoke test and the complete Maven verification suite.
- Render deploys from `main` after the configured checks pass.

## License

No open-source license is currently declared. Unless a license is added by the repository owner, the source remains subject to applicable copyright law and is not automatically licensed for reuse.
