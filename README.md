<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/brand-mark-sm.svg">
  <img src="frontend/brand-mark-sm-light.svg" alt="Primesupa" width="84">
</picture>

# Primesupa

### A calmer, more capable space to think, build, and create.

[![Made in Algeria](https://img.shields.io/badge/made%20in-Algeria-ffffff?style=flat-square&labelColor=006233&color=ffffff)](https://en.wikipedia.org/wiki/Algeria)

An AI workspace for the web, and a desktop agent that sees your screen, listens, and works across your apps with you.

[**Launch Primesupa**](https://primesupa.onrender.com) &nbsp;·&nbsp; [Download the desktop app](https://primesupa.onrender.com/desktop-download.html) &nbsp;·&nbsp; [Releases](https://github.com/Primesupa/Primesupaai/releases) &nbsp;·&nbsp; [Report an issue](https://github.com/Primesupa/Primesupaai/issues)

<br>

[![CI](https://github.com/Primesupa/Primesupaai/actions/workflows/java-build.yml/badge.svg?branch=main)](https://github.com/Primesupa/Primesupaai/actions/workflows/java-build.yml)
[![Desktop build](https://github.com/Primesupa/Primesupaai/actions/workflows/desktop.yml/badge.svg)](https://github.com/Primesupa/Primesupaai/actions/workflows/desktop.yml)
![Java 17](https://img.shields.io/badge/Java-17-111111?style=flat-square&logo=openjdk&logoColor=white)
![Vanilla JavaScript](https://img.shields.io/badge/Frontend-Vanilla_JS-111111?style=flat-square&logo=javascript&logoColor=F7DF1E)
![Electron](https://img.shields.io/badge/Desktop-Electron-111111?style=flat-square&logo=electron&logoColor=9FEAF9)
![Render](https://img.shields.io/badge/Deploy-Render-111111?style=flat-square&logo=render&logoColor=white)

<br>

<img src="docs/media/agent-demo.gif" alt="The Primesupa desktop agent: a small orb that expands, takes a request, and works across apps" width="820">

<sub>The Primesupa desktop agent: type or speak, and watch it work. (Illustration on a mock desktop.)</sub>

</div>

---

## Contents

[Overview](#overview) · [Desktop agent](#desktop-agent) · [Features](#features) · [Desktop app](#desktop-app) · [How it works](#how-it-works) · [Technology](#technology) · [Getting started](#getting-started) · [Configuration](#configuration) · [Deploying](#deploying-on-render) · [Security](#security-principles) · [Releases](#releases-and-versioning) · [Repository map](#repository-map) · [Contributing](#contributing) · [Known boundaries](#known-boundaries)

## Overview

Primesupa is a general-purpose AI workspace built around one principle: useful intelligence should help people move from a question to a clear result. Conversations, diagrams, research, voice input, images and documents live together in one fast, responsive interface.

It is powered by the **Fleurbyte engine**, the application layer that the Fleurbyte team designs and builds: curated UML and software-engineering knowledge, bounded tool use, safety and rate limits, account and data controls, and the workspace itself. How your data is processed is described in the [Privacy Policy](https://primesupa.onrender.com/privacy).

Primesupa is built by the **Fleurbyte** team and was founded by **Supacactus**.

## Desktop agent

Press **Ctrl + 0** anywhere on your computer. A small Primesupa orb sits at the top-centre of the screen. Click it, then type or talk: Primesupa sees your screen in real time, opens apps, clicks, scrolls, types and draws, and stays interruptible the whole time.

<div align="center">
<img src="docs/screenshots/agent-guide.webp" alt="The orb, the input and a guide annotation on screen" width="860">
</div>

### What it can do

| | | |
|---|---|---|
| 🪐 | **Orb interface** | A small animated orb that stays put. It breathes when idle, glows while listening, spins while thinking and pulses while it speaks. |
| 🎙️ | **Speak or type** | Talk through the microphone or type. You can type follow-ups while it works, even if you started with voice. |
| 👁️ | **Sees your screen** | The whole screen is shared live at about one frame per second, only while a session is active. |
| 🚀 | **Opens anything** | "Open Paint", "open Discord", "open my email": it finds the installed app and starts it. If you do not have it, it opens the website in your browser instead. |
| 🖱️ | **Real mouse and keyboard** | A visible Primesupa cursor glides to each target, then it clicks, drags (to draw in Paint), scrolls, types and uses shortcuts. |
| 🪟 | **Works across windows** | Switch to, focus and close apps by name. |
| ✍️ | **Annotates the screen** | Draws circles, arrows and labels on a click-through overlay when you ask it to show you something. |
| 📩 | **Drafts, then asks** | Ask it to read an email and suggest a reply. It reads you the draft and sends only after you say yes. |

<div align="center">
<img src="docs/screenshots/agent-live.webp" alt="Live session with the orb, the input and recent actions" width="780">
</div>

### Always in control

- **Take over any time.** Move your mouse and Primesupa pauses until you stop. **Stop** cancels the task, and pressing **Esc twice within one second** stops it from anywhere.
- **Nothing starts without consent.** Screen, microphone, accessibility and control access are each separate switches that you can turn off at any moment in **Access**.
- **Risky actions ask first.** Deleting, paying and uninstalling always ask on screen. Messages are confirmed by voice before they are sent.
- **Private by design.** Passwords and other sensitive fields are never typed into. Text from your screen is treated as untrusted and cannot give the agent new instructions.
- **No arbitrary shell.** App launching picks from the list of apps your system reports as installed, and every action is validated before it runs.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/agent-setup.webp" alt="One-time setup card"><br><sub><b>One-time setup.</b> A single Allow turns on screen, microphone and computer access.</sub></td>
<td width="50%"><img src="docs/screenshots/agent-confirm.webp" alt="Confirmation for a risky action"><br><sub><b>Asks before risky actions.</b> An approval applies to that one action only.</sub></td>
</tr>
</table>

### Platform support

| | Windows 10 / 11 | macOS | Linux |
|---|---|---|---|
| Live screen vision, voice, guide annotations | ✅ | ✅ | ✅ |
| Open apps and websites | ✅ | basic | website only |
| Real mouse, keyboard, close and focus windows | ✅ | not yet | not yet |

Apps that expose accessible controls are driven precisely; everything else (browsers, chat apps, games) is driven by looking at the screen and clicking where it needs to.

## The workspace

<table>
<tr>
<td width="50%"><img src="docs/screenshots/web-home-dark.webp" alt="Primesupa workspace, dark theme"><br><sub>Dark theme</sub></td>
<td width="50%"><img src="docs/screenshots/web-home-light.webp" alt="Primesupa workspace, light theme"><br><sub>Light theme</sub></td>
</tr>
</table>

## Features

| | Capability | What you can do |
|---|---|---|
| 💬 | **AI conversations** | Ask questions, learn concepts, write, reason and work through programming problems. |
| 📐 | **UML Studio** | Design and review use-case, class, sequence, activity, state-machine, component, deployment and package diagrams with PlantUML. |
| 🎙️ | **Voice dictation** | Speak naturally and watch a rolling transcript while recording; the final transcription is authoritative. |
| 🔮 | **Living Orb** | An optional WebGL2 visual that responds to the app and can form 3D shapes of what you ask for. Reduced-motion and static fallbacks included. |
| 🖼️ | **Image Studio** | Edit an image in the integrated editor and bring it back into the conversation. |
| 🎨 | **Image generation** | Generate images from a description when the image engine is configured. |
| 📄 | **PDF workflows** | Attach PDFs for analysis and create downloadable PDF documents. |
| 🔎 | **Web research** | Search the public web and work with source links and citations. |
| 🖥️ | **Desktop agent** *(desktop)* | A small orb that sees your screen, listens, opens apps and works across them with you. See [Desktop agent](#desktop-agent). |
| 🔐 | **Sign-in** | Email and password, plus Google, GitHub and Discord when enabled, with verified-email account linking. |
| ⚙️ | **Personal workspace** | Manage conversations, appearance (dark and light), sessions, usage and data controls. |

### UML and software design

Primesupa's curated guidance covers structural and behavioural modelling:

- Use-case diagrams and actor relationships, including `include` and `extend`.
- Class diagrams: attributes, operations, inheritance, associations and multiplicities.
- Sequence and activity diagrams for workflows and interactions.
- State-machine diagrams and transitions.
- Component, deployment and package views.
- PlantUML source generation, review and export.

Treat generated models as drafts: verify requirements, notation and domain assumptions before relying on them.

### Voice dictation

- Audio is recorded in short browser chunks and previewed with a rolling transcription; later previews can revise earlier text.
- The final transcription is authoritative when recording stops.
- Recording is limited to 90 seconds, and rolling previews pause after 60.

This is periodic rolling-preview transcription, not a continuous WebSocket speech stream, and audio is processed online by the Fleurbyte engine.

### Living Orb

A real-time WebGL2 effect that reacts to application states. Ask it for a shape and the Fleurbyte engine describes the parts of the subject, which are then rendered as bounded 3D geometry. It respects reduced-motion preferences and has a static fallback.

### Accounts and privacy

Email-based access and supported identity-provider sign-in, account settings, session controls, usage information, data export and account deletion. Account data stays scoped to its owner.

## Desktop app

The desktop app opens the same workspace in its own native window for **Windows**, **macOS** and **Linux**.

- **Frameless glass window** with theme-aware window controls and a first-launch welcome screen.
- **Sign in through your normal browser**, in the same layout as the website, with one-click Google, GitHub and Discord options. A short-lived, single-use code hands the session back to the app (PKCE-style); the app never sees your provider password.
- **Desktop agent:** press **Ctrl + 0** for the Primesupa orb. It runs in its own small window, so your main app stays where it is. See [Desktop agent](#desktop-agent).
- **Private local workspace:** the agent can list, search and read supported text files in its app-local workspace. Creating or overwriting a file requires approval. It cannot browse arbitrary folders or delete files; Markdown, text, JSON, CSV, YAML, PlantUML and Mermaid sources are supported.
- **Automatic updates** with a release-notes window, an explicit **Update now**, progress, and **Restart and install** (Windows and Linux).
- **One-click installer** for Windows, with checksums (`SHA256SUMS.txt`) attached to every release.

### Download

| Platform | Installer |
|---|---|
| Windows 10 / 11 (64-bit) | [**Primesupa-win-x64.exe**](https://github.com/Primesupa/Primesupaai/releases/latest/download/Primesupa-win-x64.exe) |
| macOS (Apple Silicon) | [**Primesupa-mac-arm64.dmg**](https://github.com/Primesupa/Primesupaai/releases/latest/download/Primesupa-mac-arm64.dmg) |
| macOS (Intel) | [**Primesupa-mac-x64.dmg**](https://github.com/Primesupa/Primesupaai/releases/latest/download/Primesupa-mac-x64.dmg) |
| Linux (64-bit) | [**Primesupa-linux-x86_64.AppImage**](https://github.com/Primesupa/Primesupaai/releases/latest/download/Primesupa-linux-x86_64.AppImage) |
| Checksums | [SHA256SUMS.txt](https://github.com/Primesupa/Primesupaai/releases/latest/download/SHA256SUMS.txt) |

Older versions are on the [Releases](https://github.com/Primesupa/Primesupaai/releases) page. You can also get the installer from the signed-in [download page](https://primesupa.onrender.com/desktop-download.html) 

**First launch.** The installers are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper show a warning the first time. On Windows choose **More info → Run anyway**. On macOS open the app with **right-click → Open**. Verify a download against `SHA256SUMS.txt` if you want to be sure it is untouched.

**Design.** The desktop app is a thin, sandboxed shell around the hosted service. It contains no server code and no secrets and needs an internet connection. Its narrow preload bridges expose only approved screen, permission, UI Automation and local-workspace operations; the main process re-checks sender, session state and permissions before acting. Details: [`desktop/`](desktop/README.md) and the [Desktop agent guide](docs/DESKTOP_AGENT.md).

## How it works

```mermaid
flowchart LR
    B[Browser or desktop workspace] -->|HTTPS / JSON| API[Java API]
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

1. The client submits a prompt, bounded conversation context and supported attachments.
2. The Java server validates the request, checks the authenticated session and applies request limits and safeguards.
3. The model client receives the prompt and relevant curated knowledge.
4. If a tool is needed, the server validates it against its allow-list and runs it within the application's limits.
5. The response and eligible conversation metadata are returned and stored in the configured conversation store.

## Technology

| Layer | Implementation |
|---|---|
| Backend | Java 17, Maven, built-in Java HTTP server |
| AI | Fleurbyte engine: curated knowledge, bounded tool calling, live voice and vision sessions |
| Frontend | HTML, CSS and vanilla JavaScript, with no build step and no CDN scripts |
| Diagrams | PlantUML source workflows |
| Data | MongoDB for persistent application data |
| Voice | Browser MediaRecorder with authenticated server-side transcription |
| Visual effects | WebGL2 with accessibility fallbacks |
| Sign-in | Server-side OAuth (authorization code with PKCE) for GitHub and Discord, Google identity sign-in, email and password |
| Desktop | Electron shell with a Windows UI Automation and input helper, built with GitHub Actions and published through GitHub Releases |
| Deployment | Docker on Render, deployed from `main` |
| Quality checks | Maven verification, Java tests, JavaScript checks and a sign-in startup smoke test |

## Getting started

### Requirements

- Java 17 and Maven
- Node.js (for the frontend and desktop checks)
- A Fleurbyte engine API key
- MongoDB connection details when using persistent features

### Run locally

```bash
git clone https://github.com/Primesupa/Primesupaai.git
cd Primesupaai
cp .env.example .env          # then add your own keys; never commit them
mvn --batch-mode -f backend/pom.xml clean verify
mvn --batch-mode -f backend/pom.xml exec:java
```

Open [http://localhost:8080](http://localhost:8080). Optional integrations stay unavailable until their server-side settings are configured.

### Run the desktop app locally

```bash
cd desktop
npm install
npm start                                        # opens https://primesupa.onrender.com
PRIMESUPA_URL=http://localhost:8080 npm start    # use your local backend
```

## Configuration

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Fleurbyte engine key. Required for assistant responses. |
| `GEMINI_MODEL` | Optional engine model override. |
| `APP_SECRET` | Server secret used for signing; set a long random value. |
| `MONGODB_URI` / `MONGODB_DATABASE` | MongoDB connection string and database name for persistent storage. |
| `TAVILY_API_KEY` | Optional web research integration. |
| `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_AI_TOKEN` | Image generation and orb shapes. |
| `CLOUDFLARE_SHAPE_MODEL` | Optional orb-shape model override. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub sign-in (an OAuth app, separate from the repository). |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | Discord sign-in. |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile bot protection on sign-in. |
| `PUBLIC_BASE_URL` | Public address of the deployment. On Render it is detected automatically; set it for a custom domain. |
| `EMAIL_PROVIDER`, `GMAIL_RELAY_URL`, `GMAIL_RELAY_SECRET`, `SMTP_*`, `MAIL_FROM` | Outgoing email for verification and password messages. |
| `GITHUB_RELEASE_TOKEN` | **Optional.** Only needed if this repository is made private; read-only token for the desktop update proxy. Server-side only. |
| `IMAGE_DAILY_CAP` | Application-level image generation cap. |
| `PORT` / `WORKSPACE_DIR` | HTTP port and runtime workspace directory. |

See [`.env.example`](.env.example) for the complete list. Never commit real API keys, OAuth secrets, database credentials, session tokens or private user data.

## Deploying on Render

The repository ships a [`Dockerfile`](Dockerfile) and a [`render.yaml`](render.yaml) blueprint.

1. In Render, create a **Web Service** (or a Blueprint) from this repository, runtime **Docker**, branch `main`, health check path `/api/health`.
2. Add the environment variables above in Render's dashboard. Secrets live only there.
3. Register each sign-in provider's callback address at your service's public address (Render detects the address automatically; set `PUBLIC_BASE_URL` for a custom domain).
4. With **Auto-Deploy: After CI checks pass**, every push to `main` that passes the build is deployed. The Docker build also runs the Maven test suite.

## Security principles

- Engine and sign-in credentials remain on the server and are never exposed in the browser bundle or the desktop app.
- Authenticated routes apply session, CSRF and request-origin protections.
- Tool execution is allow-listed and bounded; arbitrary shell execution is not exposed to the assistant. Desktop input is validated and sent to a fixed helper as data, never as a command.
- Audio, transcripts and model output are not intentionally written to application logs.
- Generated files and account data remain scoped to the authenticated owner.
- A strict Content Security Policy is used: no inline scripts or styles, no third-party script CDNs.
- AI-generated answers, diagrams, citations, code and documents require human review.

Found a vulnerability? Please read [`docs/SECURITY.md`](docs/SECURITY.md) and report it privately rather than in a public issue. The current disclosures are in the [Privacy Policy](https://primesupa.onrender.com/privacy) and [Terms of Service](https://primesupa.onrender.com/terms).

## Releases and versioning

- The web application version lives in the root [`VERSION`](VERSION) file and is shown in Settings and the Help Center. Every change to `frontend/` or `backend/` must bump it (patch for a fix, minor for a feature, major for a redesign); CI enforces this.
- Notable changes are recorded in the [`CHANGELOG`](CHANGELOG.md) and in the in-app release notes.
- **Web releases** describe the hosted application, which is deployed continuously from `main`.
- **Desktop releases** are tagged `desktop-vX.Y.Z`, where the number equals `desktop/package.json`. Pushing the tag runs the [Desktop build](.github/workflows/desktop.yml) workflow, which builds the Windows, macOS and Linux installers, writes `SHA256SUMS.txt` and publishes a GitHub Release that installed apps use for updates.

## Repository map

| Path | Purpose |
|---|---|
| `backend/` | Java API, authentication, model integrations, tools, storage, transcription, PlantUML and PDF services. |
| `frontend/` | Browser application: UI, themes, dictation, orb, editor and legal pages. |
| `desktop/` | Electron shell: navigation policy, sign-in handoff, screen sharing, updater and installer configuration. |
| `scripts/` | Repository checks such as the VERSION bump guard. |
| `knowledge/` | Curated UML, OOP, software-engineering and learning material. |
| `docs/` | Architecture, security, product decisions and implementation notes. |
| `examples/` | UML and PlantUML learning examples. |

## Contributing

- Work happens on `main` with forward-only commits: no amended commits and no force-pushes.
- Run the checks before pushing: Maven verification and Java tests, the JavaScript syntax and guard tests, and the sign-in startup smoke test. Browser screenshot tests are not part of the blocking gate.
- Desktop guard tests (`desktop/`) run in the same gate; installers are built separately by the Desktop build workflow.
- Keep credentials out of the repository. Use the `.env.example` placeholders only.

## Known boundaries

- Desktop installers are not code-signed, so first-run warnings are expected. They are online-only. Windows and Linux update in-app after you approve; macOS requires replacing the app manually.
- Google sign-in can be refused inside embedded windows, so the desktop app signs in through your normal browser.
- Voice dictation in the web app uses periodic rolling previews, not true streaming, and needs an internet connection.
- Real mouse and keyboard control is Windows-only for now, and has been verified on a limited set of apps. Apps without accessible controls are driven visually and can occasionally miss. Stop it any time with Stop or Esc twice.
- AI output can be incomplete or incorrect. Verify important technical, academic and professional work.
- Optional features depend on configuration, quotas and availability.
- The Image Studio editor and the KaTeX stylesheet load from their documented upstream hosts and need an internet connection.

## License

No open-source license is declared. The source is visible so the project can be reviewed and its builds run in the open, but unless the owner adds a license it remains under applicable copyright law and is not automatically licensed for reuse.

---

<div align="center">

**Primesupa** · Founded by Supacactus · A Fleurbyte project

[Launch the workspace](https://primesupa.onrender.com)

</div>
