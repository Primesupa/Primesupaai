<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/brand-mark-sm.svg">
  <img src="frontend/brand-mark-sm-light.svg" alt="Primesupa" width="84">
</picture>

# Primesupa

### A calmer, more capable space to think, build, and create.

**AI workspace · UML specialist · Voice dictation · Image & PDF tools · Desktop app**

[Launch Primesupa](https://uml-studio-6lko.onrender.com) · [Download the desktop app](#download) · [Releases](https://github.com/Primesupa/Ai-Agent/releases) · [Report an issue](https://github.com/Primesupa/Ai-Agent/issues)

<br>

[![CI](https://github.com/Primesupa/Ai-Agent/actions/workflows/java-build.yml/badge.svg?branch=main)](https://github.com/Primesupa/Ai-Agent/actions/workflows/java-build.yml)
[![Latest release](https://img.shields.io/github/v/release/Primesupa/Ai-Agent?style=flat-square&label=desktop&color=111111)](https://github.com/Primesupa/Ai-Agent/releases/latest)
![Java 17](https://img.shields.io/badge/Java-17-111111?style=flat-square&logo=openjdk&logoColor=white)
![Vanilla JavaScript](https://img.shields.io/badge/Frontend-Vanilla_JS-111111?style=flat-square&logo=javascript&logoColor=F7DF1E)
![Electron](https://img.shields.io/badge/Desktop-Electron-111111?style=flat-square&logo=electron&logoColor=9FEAF9)
![Render](https://img.shields.io/badge/Deploy-Render-111111?style=flat-square&logo=render&logoColor=white)

</div>

---

## Contents

[The idea](#the-idea) · [Download](#download) · [At a glance](#at-a-glance) · [Product tour](#product-tour) · [How it works](#how-it-works) · [Technology](#technology) · [Run locally](#run-locally) · [Configuration](#configuration) · [Security](#security-principles) · [Releases and versioning](#releases-and-versioning) · [Repository map](#repository-map) · [Contributing](#contributing-and-release-workflow)

## The idea

Primesupa is a general-purpose AI workspace built around a simple principle: useful intelligence should help people move from a question to a clear result.

Powered by the **Fleurbyte engine**, Primesupa combines everyday assistance with a deeper speciality in **UML, object-oriented programming, software engineering, and PlantUML modelling**. It brings conversations, diagrams, research, voice input, images, and documents into one responsive workspace.

The Fleurbyte engine is the application layer that the Fleurbyte team designs and builds: curated UML and software-engineering knowledge, bounded tool use, safety and rate limits, account and data controls, and the workspace itself. It runs on third-party AI model providers; Primesupa does not train its own foundation model. The providers used are listed in the [Privacy Policy](https://uml-studio-6lko.onrender.com/privacy).

## Built by

Primesupa is built by the **Fleurbyte** team and was founded by **Supacactus**.

## Download

Primesupa runs in any modern browser at **[uml-studio-6lko.onrender.com](https://uml-studio-6lko.onrender.com)**. The desktop app opens the same workspace in its own window, with its own taskbar icon, saved window size, and links that open in your normal browser.

| Platform | Installer |
|---|---|
| **Windows** 10 / 11 (64-bit) | [`Primesupa-win-x64.exe`](https://github.com/Primesupa/Ai-Agent/releases/latest/download/Primesupa-win-x64.exe) |
| **macOS** Apple Silicon | [`Primesupa-mac-arm64.dmg`](https://github.com/Primesupa/Ai-Agent/releases/latest/download/Primesupa-mac-arm64.dmg) |
| **macOS** Intel | [`Primesupa-mac-x64.dmg`](https://github.com/Primesupa/Ai-Agent/releases/latest/download/Primesupa-mac-x64.dmg) |
| **Linux** x64 | [`Primesupa-linux-x64.AppImage`](https://github.com/Primesupa/Ai-Agent/releases/latest/download/Primesupa-linux-x64.AppImage) |

All installers, checksums and release notes are on the [Releases page](https://github.com/Primesupa/Ai-Agent/releases).

**First launch.** The installers are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper show a warning the first time. On Windows choose **More info → Run anyway**. On macOS open the app with **right-click → Open**. Verify a download against the `SHA256SUMS.txt` file attached to each release if you want to be sure it is untouched.

**What the desktop app is.** A thin, sandboxed shell around the hosted service. It contains no server code and no secrets, and it needs an internet connection. Sign-in and data stay on the hosted service. Source and build notes: [`desktop/`](desktop/README.md).

## At a glance

| Capability | What you can do |
|---|---|
| **AI conversations** | Ask questions, learn concepts, write, reason, and work through programming problems. |
| **UML Studio** | Design and review use-case, class, sequence, activity, state-machine, component, deployment, and package diagrams. |
| **Voice dictation** | Speak naturally and see a rolling transcript preview while recording; the final transcription is authoritative. |
| **Living Orb** | Enable an optional animated, WebGL2-powered visual experience, with reduced-motion and static fallbacks. |
| **Image Studio** | Open the integrated image editor, make changes, and bring the result back into a conversation. |
| **Image generation** | Generate images with Cloudflare Workers AI when configured. |
| **Orb shape generation** | Cloudflare Workers AI interprets image prompts and generates bounded 3D geometry for the Living Orb; it uses a separate provider from the main assistant. |
| **PDF workflows** | Attach supported PDFs for analysis and create downloadable PDF documents. |
| **Web research** | Search the public web through the configured provider and work with source links and citations. |
| **Sign-in options** | Email and password, plus Google, GitHub and Discord when enabled by the deployment owner, with verified-email account linking. |
| **Desktop app** | Install Primesupa as a native window on Windows, macOS and Linux. |
| **Personal workspace** | Manage conversations, appearance, account settings, sessions, usage, and data controls. |

## Product tour

### The workspace

The main workspace is designed to keep the conversation central while making common tools easy to reach. The sidebar provides quick access to new chats, Image Studio, UML starters, and recent conversations.

![Primesupa workspace](docs/screenshots/workspace-current.webp)

<sub>Current Primesupa workspace capture, supplied from the live application on 18 December 2026. It shows the updated pure-black theme, starfield welcome surface, refreshed sidebar, and current composer layout.</sub>

### Voice dictation

Primesupa supports browser microphone recording with a rolling transcription preview:

- Audio is recorded in short browser chunks.
- While recording, the browser periodically submits a rolling preview for transcription.
- The visible transcript can be revised as later previews improve recognition.
- The final transcription remains authoritative when recording stops.
- Recording is bounded to 90 seconds; rolling previews pause after 60 seconds.

**Important:** this is periodic rolling-preview transcription, not a continuous WebSocket speech stream. Audio is processed by the configured online provider; this is not yet an offline/local transcription mode.

### Living Orb

The optional Living Orb is a real-time visual effect rendered with WebGL2. It can respond to application states and support transitions into the Primesupa identity. The feature respects reduced-motion preferences and provides a static fallback when animation is disabled or WebGL2 is unavailable.

### UML and software design

Primesupa's curated UML guidance covers structural and behavioural modelling, including:

- Use-case diagrams and actor relationships, including `include` and `extend`.
- Class diagrams, attributes, operations, inheritance, associations, and multiplicities.
- Sequence and activity diagrams for workflows and interactions.
- State-machine diagrams and state transitions.
- Component, deployment, and package views.
- PlantUML source generation, review, and export workflows.

Treat generated models as drafts: verify requirements, notation, and domain assumptions before relying on them.

### Images and documents

- **Image Studio** provides an integrated editing surface.
- Optional image generation is enabled only when the server-side provider credentials are configured.
- Supported PDFs can be attached for analysis.
- PDF generation and authenticated file retrieval are available through the application.

### Account, appearance, and privacy controls

The application includes email-based account access and supported identity-provider sign-in, account settings, dark/light appearance, conversation management, session controls, usage information, data export, and account deletion controls.

The interface includes responsive glass-style surfaces and an optional dark presentation. Appearance and animation preferences should not interfere with reduced-motion accessibility settings.

## How it works

```mermaid
flowchart LR
    B[Browser workspace] -->|HTTPS / JSON| API[Java API]
    API --> AUTH[Authentication and sessions]
    API --> AI[Model client]
    AI <--> TOOLS[Allow-listed tools]
    TOOLS --> WEB[Web research]
    TOOLS --> CALC[Calculator]
    API --> UML[PlantUML workspace]
    API --> FILES[Image and PDF workflows]
    API --> DB[(MongoDB)]
```

### Request lifecycle

1. The browser submits a prompt, bounded conversation context, and supported attachments.
2. The Java server validates the request, checks the authenticated session, and applies request limits and safeguards.
3. The model client receives the prompt and relevant curated knowledge.
4. If a tool is needed, the server validates the requested tool against its allow-list and executes it within the application's limits.
5. The response and eligible conversation metadata are returned to the browser and persisted to the configured conversation store.

## Technology

| Layer | Implementation |
|---|---|
| Backend | Java 17, Maven, built-in Java HTTP server |
| AI | Fleurbyte engine: curated knowledge and bounded tool calling over third-party model providers |
| Frontend | HTML, CSS, and vanilla JavaScript |
| Diagrams | PlantUML source workflows |
| Data | MongoDB integration for persistent application data |
| Voice | Browser MediaRecorder with authenticated server-side transcription |
| Visual effects | WebGL2 with accessibility fallbacks |
| Sign-in | Server-side OAuth (authorization code with PKCE) for GitHub and Discord, Google identity sign-in, email and password |
| Desktop | Electron shell, built with GitHub Actions, published through GitHub Releases |
| Deployment | Docker on Render, deployed from `main` |
| Quality checks | Maven verification, Java tests, JavaScript checks, and sign-in startup smoke test |

## Run locally

### Requirements

- Java 17
- Maven
- Node.js (for frontend checks)
- A Google Gemini API key
- MongoDB connection details when using persistent database features

### Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/Primesupa/Ai-Agent.git
   cd Ai-Agent
   ```

2. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

3. Add your own `GEMINI_API_KEY` and configure the database and any optional integrations you intend to use. Keep real credentials in your local environment only.

4. Build and run the verification suite:

   ```bash
   mvn --batch-mode -f backend/pom.xml clean verify
   ```

5. Start the application:

   ```bash
   mvn --batch-mode -f backend/pom.xml exec:java
   ```

6. Open [http://localhost:8080](http://localhost:8080).

The Dockerfile and Render configuration define the production container workflow. Optional integrations remain unavailable until their server-side settings are configured.

## Configuration

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Required for Gemini-backed assistant responses. |
| `GEMINI_MODEL` | Optional model override; defaults to the model configured by the application. |
| `MONGODB_URI` | Optional MongoDB connection string for persistent storage. |
| `MONGODB_DATABASE` | MongoDB database name. |
| `TAVILY_API_KEY` | Optional web research integration. |
| `GITHUB_RELEASE_TOKEN` | Optional server-only fine-grained GitHub token with Contents: Read-only access to this private repository; used only by the authenticated desktop update proxy. Never put it in the desktop app or frontend. |
| `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` | Cloudflare Workers AI credentials for image and prompt-driven orb-shape generation; token needs Workers AI Read permission. |
| `CLOUDFLARE_SHAPE_MODEL` | Optional Workers AI model override; defaults to `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (JSON Mode supported). |
| `IMAGE_DAILY_CAP` | Application-level image-generation cap. |
| `PORT` | HTTP port; defaults to the application configuration. |
| `WORKSPACE_DIR` | Runtime workspace directory. |

See [`.env.example`](.env.example) for the complete list. Never commit real API keys, OAuth secrets, database credentials, session tokens, or private user data.

## Security principles

- Provider credentials remain on the server and are not exposed in the browser bundle.
- Authenticated routes apply session and request-origin protections.
- Tool execution is allow-listed and bounded; arbitrary shell execution is not exposed to the assistant.
- Audio and transcript content are not intentionally written to application logs or retained as user files by the dictation flow.
- Generated files and account data must remain scoped to the authenticated owner.
- AI-generated answers, diagrams, citations, code, and documents require human review.

Read the [Privacy Policy](https://uml-studio-6lko.onrender.com/privacy) and [Terms of Service](https://uml-studio-6lko.onrender.com/terms) for the application's current disclosures.

## Known boundaries

- The desktop installers are unsigned and online-only; signing and automatic updates are planned, not yet available.
- Google sign-in may be refused by Google inside embedded app windows; GitHub, Discord and email sign-in are unaffected.
- Voice transcription currently uses periodic rolling previews; it is not true continuous streaming.
- Rolling previews pause after 60 seconds, while final recording is limited to 90 seconds.
- Voice transcription is online and provider-dependent; offline desktop inference is not part of the current web application.
- AI output can be incomplete or incorrect. Verify important technical, academic, and professional work.
- Optional provider features depend on account configuration, quotas, availability, and provider terms.
- The Image Studio editor and KaTeX stylesheet load from their documented upstream hosts and require an internet connection.

## Releases and versioning

- The web application version lives in the root [`VERSION`](VERSION) file and is shown in Settings and the Help Center. Every change to `frontend/` or `backend/` must bump it (patch for a fix, minor for a feature, major for a redesign); CI enforces this.
- Notable changes are recorded in the [`CHANGELOG`](CHANGELOG.md) and in the in-app release notes.
- **Web releases** are tagged `vX.Y.Z` and describe the hosted application, which is deployed continuously from `main`.
- **Desktop releases** are tagged `desktop-vX.Y.Z`. Pushing such a tag runs the [Desktop build](.github/workflows/desktop.yml) workflow, which builds the Windows, macOS and Linux installers, writes `SHA256SUMS.txt` and publishes them on the Releases page.

## Repository map

| Path | Purpose |
|---|---|
| `backend/` | Java API, authentication, Gemini integration, tools, storage, transcription, PlantUML, and PDF services. |
| `frontend/` | Browser application, UI, themes, dictation, orb, editor, and legal pages. |
| `desktop/` | Electron desktop shell, navigation policy, offline page and installer configuration. |
| `scripts/` | Repository checks such as the VERSION bump guard. |
| `knowledge/` | Curated UML, OOP, software engineering, programming, and learning material. |
| `docs/` | Architecture, security, product decisions, implementation notes, and screenshots. |
| `examples/` | UML and PlantUML learning examples. |
| `workspace/` | Runtime UML artifacts; keep private/generated data out of source control. |

## Contributing and release workflow

- Production work is made on `main` with forward-only commits.
- Do not amend commits, force-push, or deploy an unverified partial change.
- Run and inspect the required checks before pushing.
- The required CI gate covers Maven verification, Java tests, JavaScript checks, and the existing sign-in startup smoke test.
- Browser screenshot/visual tests are not part of the blocking CI gate.
- Desktop shell guard tests (`desktop/`) run in the same gate; installers are built separately by the Desktop build workflow.
- Render automatically deploys from `main` after the configured checks pass.

## License

No open-source license is currently declared. Unless the repository owner adds a license, the source remains subject to applicable copyright law and is not automatically licensed for reuse.

---

<div align="center">

**Primesupa** · Founded by Supacactus · A Fleurbyte project

[Launch the workspace](https://uml-studio-6lko.onrender.com)

</div>
