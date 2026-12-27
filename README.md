<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/brand-mark-sm.svg">
  <img src="frontend/brand-mark-sm-light.svg" alt="Primesupa" width="84">
</picture>

# Primesupa

### A calmer, more capable space to think, build, and create.

An AI workspace for the web, and **Supacactus**, a desktop agent that sees your screen, listens, and works across your apps with you.

[![Made in Algeria](https://img.shields.io/badge/made%20in-Algeria-ffffff?style=flat-square&labelColor=006233&color=ffffff)](https://en.wikipedia.org/wiki/Algeria)
[![Built by Fleurbyte](https://img.shields.io/badge/built%20by-the%20Fleurbyte%20team-111111?style=flat-square&labelColor=F6821F&color=111111)](#credits)

[**Launch Primesupa**](https://primesupa.onrender.com) &nbsp;·&nbsp; [Download the desktop app](https://primesupa.onrender.com/desktop-download.html) &nbsp;·&nbsp; [Releases](https://github.com/Primesupa/Primesupaai/releases) &nbsp;·&nbsp; [Report an issue](https://github.com/Primesupa/Primesupaai/issues)

<br>

[![CI](https://github.com/Primesupa/Primesupaai/actions/workflows/java-build.yml/badge.svg?branch=main)](https://github.com/Primesupa/Primesupaai/actions/workflows/java-build.yml)
[![Desktop build](https://github.com/Primesupa/Primesupaai/actions/workflows/desktop.yml/badge.svg)](https://github.com/Primesupa/Primesupaai/actions/workflows/desktop.yml)
[![Latest desktop release](https://img.shields.io/github/v/release/Primesupa/Primesupaai?filter=desktop-v*&label=desktop&style=flat-square&color=111111)](https://github.com/Primesupa/Primesupaai/releases/latest)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-111111?style=flat-square)
![Java 17](https://img.shields.io/badge/Java-17-111111?style=flat-square&logo=openjdk&logoColor=white)
![Vanilla JavaScript](https://img.shields.io/badge/Frontend-Vanilla_JS-111111?style=flat-square&logo=javascript&logoColor=F7DF1E)
![Electron](https://img.shields.io/badge/Desktop-Electron-111111?style=flat-square&logo=electron&logoColor=9FEAF9)
![Render](https://img.shields.io/badge/Deploy-Render-111111?style=flat-square&logo=render&logoColor=white)

<br>

<img src="docs/media/orb-states.gif" alt="The Supacactus orb: idle, thinking, listening, a wave line while someone is talking, and musical notes turning on a round staff while a song plays" width="520">

<sub>The Supacactus orb changes with what is happening: it breathes when idle, spins while thinking, becomes a wave line while someone talks, and turns into notes on a round staff while music plays.</sub>

</div>

> [!NOTE]
> **Status.** Primesupa is under active development and is released continuously. The web app is deployed from `main`; desktop installers are published as GitHub Releases. See the [changelog](CHANGELOG.md) for what changed and [Known boundaries](#known-boundaries) for what to expect.

---

## Contents

[Overview](#overview) · [Supacactus desktop agent](#supacactus-desktop-agent) · [The workspace](#the-workspace) · [Features](#features) · [Desktop app](#desktop-app) · [How it works](#how-it-works) · [Technology](#technology) · [Getting started](#getting-started) · [Configuration](#configuration) · [Deploying](#deploying-on-render) · [Security](#security-principles) · [Releases](#releases-and-versioning) · [Repository map](#repository-map) · [Contributing](#contributing) · [Known boundaries](#known-boundaries) · [Credits](#credits)

## Overview

Primesupa is a general-purpose AI workspace built around one principle: useful intelligence should help people move from a question to a clear result. Conversations, diagrams, research, voice input, images and documents live together in one fast, responsive interface.

It is powered by the **Fleurbyte engine**, the application layer that the Fleurbyte team designs and builds: curated UML and software-engineering knowledge, bounded tool use, safety and rate limits, account and data controls, and the workspace itself. How your data is processed is described in the [Privacy Policy](https://primesupa.onrender.com/privacy).

| | |
|---|---|
| 🌐 **Web workspace** | Chat, UML Studio, voice dictation, image and PDF workflows, web research. |
| 🖥️ **Desktop app** | The same workspace in its own window for Windows, macOS and Linux, with automatic updates. |
| 🌵 **Supacactus** | A desktop agent: press <kbd>Ctrl</kbd> + <kbd>0</kbd>, then type or talk, and it works across your apps. |

## Supacactus desktop agent

Supacactus is a small orb that lives on your desktop. Click it (or press <kbd>Ctrl</kbd> + <kbd>0</kbd>), then type or talk. It sees your screen in real time, opens apps, clicks, scrolls, types and draws, and you stay in control the whole time. It never opens on its own at startup.

<div align="center">
<img src="docs/screenshots/agent-live.webp" alt="Supacactus typing bar showing a reply and its recent actions with timings" width="760">
</div>

### Quick start

1. Install the desktop app and sign in.
2. A short **welcome tour** explains what Supacactus can and cannot do and how to open it.
3. Press **Allow** once on the permission screen (screen and computer access, plus an optional microphone).
4. Press <kbd>Ctrl</kbd> + <kbd>0</kbd> anywhere, or use the **Supacactus** button at the bottom left of the sidebar, next to your profile.
5. Click the orb, type or talk, and watch it work.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/agent-welcome.webp" alt="Welcome tour"><br><sub><b>First-run tour.</b> What it can do, how to open it, and how to speak or type.</sub></td>
<td width="50%"><img src="docs/screenshots/agent-setup.webp" alt="One-time permission screen"><br><sub><b>One-time permission.</b> A single Allow, with a Learn more link to the privacy policy and terms.</sub></td>
</tr>
</table>

### What it can do

| | | |
|---|---|---|
| 🪐 | **Orb interface** | Just the orb until you need it. Click it for a small typing bar; a Listening, Working or Speaking badge sits under it while it runs. |
| 🌊 | **Reacts to voice and music** | A Siri-style wave line while someone is talking, and musical notes turning on a round staff while a song plays. |
| 🎙️ | **Speak or type** | Talk through the microphone or type. You can type follow-ups while it works, even if you started with voice. |
| 👁️ | **Sees your screen** | The whole screen is shared live at about two small frames per second, only while a session is active. |
| 🚀 | **Opens apps and games** | Finds installed apps, Desktop shortcuts and Start-menu entries (including games), or opens the website instead. |
| 🪟 | **Knows which window you mean** | Tracks the window you were in when you asked, tells several windows of one app apart, and can maximize, minimize, restore, focus and close windows. |
| 🖱️ | **Mouse and keyboard** | A small visible cursor glides to each target, then it clicks, drags and traces curves (to draw detailed pictures in Paint), scrolls, types and uses keyboard shortcuts, including a safe set of Windows-key shortcuts and Alt+Tab. |
| ⚡ | **Fast multi-step work** | Plans the whole job and sends several steps in one go, preferring keyboard shortcuts over hunting for buttons. |
| 🎓 | **Teach me** | Ask it to show you how, and it draws pointers and short notes on screen, one step at a time. |
| 🧠 | **Local memory** | Remembers your recent actions on this computer only, so you can say "go back" or "do that again". Typed text is never stored. |
| ✍️ | **Annotates the screen** | Circles, arrows, labels and notes on a click-through overlay. |

### Settings

<table>
<tr>
<td width="55%" valign="top"><img src="docs/screenshots/agent-settings.webp" alt="Supacactus settings"></td>
<td valign="top">

- **Hotkey:** Ctrl + 0 by default, with four alternatives.
- **Model speed:** Fastest, Balanced or Thorough.
- **Mouse speed:** Slow, Default or Fast.
- **Pointer:** Your mouse (default, most reliable) or Background (experimental).
- **Custom instructions:** tell it how you like things done (up to 600 characters).
- **Memory:** on or off, with a one-click Clear.
- **Access:** turn screen, computer and microphone access off at any time.

</td>
</tr>
</table>

### Always in control

- **Take over any time.** **Stop** cancels the task, and pressing <kbd>Esc</kbd> twice within one second stops it from anywhere. When it uses your real mouse it waits until you stop moving yours.
- **Nothing starts without consent.** Screen, computer and microphone access are separate switches that you can turn off at any moment in Settings.
- **Sensitive things ask first.** Deleting, paying, uninstalling and sending messages to other people are confirmed with you before they happen.
- **Private by design.** Passwords and other sensitive fields are never typed into. Text from your screen is treated as untrusted and cannot give the agent new instructions. Audio, transcripts and model output are not written to application logs.
- **No arbitrary shell.** App launching picks from the list of apps and shortcuts your system reports, every action is validated before it runs, and the Windows key is limited to a safe set of shortcuts (Run, Win+X and lock are not available).

<table>
<tr>
<td width="50%"><img src="docs/screenshots/agent-confirm.webp" alt="Confirmation for a sensitive action"><br><sub><b>Asks before sensitive actions.</b> An approval applies to that one action only.</sub></td>
<td width="50%" valign="top">

**Pointer modes**

- **Your mouse** (default): the cursor moves and clicks like a person would, so every app responds.
- **Background** (experimental): clicks and scrolls are sent straight to older desktop windows so your own mouse stays free. Modern apps such as Paint, browsers and games ignore this, so Supacactus uses your mouse for them automatically.

Windows has a single real pointer, so Supacactus cannot run a second mouse beside yours.

</td>
</tr>
</table>

### Platform support

| | Windows 10 / 11 | macOS | Linux |
|---|---|---|---|
| Live screen vision, voice, on-screen guidance | ✅ | ✅ | ✅ |
| Open apps and websites | ✅ | basic | website only |
| Mouse, keyboard, window control and memory | ✅ | not yet | not yet |

> [!IMPORTANT]
> Computer control is built and tested for **Windows** first. Apps that expose accessible controls are driven precisely; everything else (browsers, chat apps, games) is driven by looking at the screen and clicking where it needs to, which can occasionally miss. The per-action timings shown in the typing bar help when reporting slowness or a missed click.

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
| 🌵 | **Supacactus** *(desktop)* | A desktop agent that sees your screen, listens and works across your apps. See [Supacactus](#supacactus-desktop-agent). |
| 🔐 | **Sign-in** | Email and password, plus Google, GitHub and Discord when enabled, with verified-email account linking. |
| ⚙️ | **Personal workspace** | Manage conversations, appearance (dark and light), sessions, usage and data controls. |

<details>
<summary><b>UML and software design</b></summary>

<br>

Primesupa's curated guidance covers structural and behavioural modelling:

- Use-case diagrams and actor relationships, including `include` and `extend`.
- Class diagrams: attributes, operations, inheritance, associations and multiplicities.
- Sequence and activity diagrams for workflows and interactions.
- State-machine diagrams and transitions.
- Component, deployment and package views.
- PlantUML source generation, review and export.

Treat generated models as drafts: verify requirements, notation and domain assumptions before relying on them.

</details>

<details>
<summary><b>Voice dictation</b></summary>

<br>

- Audio is recorded in short browser chunks and previewed with a rolling transcription; later previews can revise earlier text.
- The final transcription is authoritative when recording stops.
- Recording is limited to 90 seconds, and rolling previews pause after 60.

This is periodic rolling-preview transcription, not a continuous WebSocket speech stream, and audio is processed online by the Fleurbyte engine.

</details>

<details>
<summary><b>Living Orb</b></summary>

<br>

A real-time WebGL2 effect that reacts to application states. Ask it for a shape and the Fleurbyte engine describes the parts of the subject, which are then rendered as bounded 3D geometry. It respects reduced-motion preferences and has a static fallback.

</details>

<details>
<summary><b>Accounts and privacy</b></summary>

<br>

Email-based access and supported identity-provider sign-in, account settings, session controls, usage information, data export and account deletion. Account data stays scoped to its owner.

</details>

## Desktop app

The desktop app opens the same workspace in its own native window for **Windows**, **macOS** and **Linux**.

- **Frameless glass window** with theme-aware window controls and a first-launch welcome screen.
- **Sign in through your normal browser**, in the same layout as the website, with one-click Google, GitHub and Discord options. A short-lived, single-use code hands the session back to the app (PKCE-style); the app never sees your provider password.
- **Supacactus** is built in: a launcher button in the sidebar and the <kbd>Ctrl</kbd> + <kbd>0</kbd> hotkey. It runs in its own small windows, so your main app stays where it is.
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

Older versions are on the [Releases](https://github.com/Primesupa/Primesupaai/releases) page. You can also get the installer from the signed-in [download page](https://primesupa.onrender.com/desktop-download.html).

> [!WARNING]
> **First launch.** The installers are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper show a warning the first time. On Windows choose **More info → Run anyway**. On macOS open the app with **right-click → Open**. Verify a download against `SHA256SUMS.txt` if you want to be sure it is untouched.

> [!NOTE]
> The macOS installers are built by a separate workflow and can appear on a release a few minutes after the Windows and Linux files.

**Design.** The desktop app is a thin, sandboxed shell around the hosted service. It contains no server code and no secrets and needs an internet connection. Its narrow preload bridges expose only approved screen, permission, UI Automation and local-workspace operations; the main process re-checks sender, session state and permissions before acting. Details: [`desktop/`](desktop/README.md).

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

### Supacactus session

```mermaid
flowchart LR
    U[You: type or talk] --> BAR[Orb and typing bar]
    BAR --> HOST[Hidden session page]
    HOST -->|live screen and voice| API[Java API]
    API <--> ENGINE[Fleurbyte engine]
    ENGINE -->|tool calls| HOST
    HOST --> MAIN[Desktop main process]
    MAIN -->|validated actions| HELPER[Windows input and UI Automation helper]
    MAIN --> OVERLAY[Cursor and annotation overlay]
```

Every tool call passes through the desktop main process, which checks who sent it, whether a session is running and whether the permission was granted, validates the arguments, and only then hands a fixed, validated operation to the helper. Model text never becomes a command line.

## Technology

| Layer | Implementation |
|---|---|
| Backend | Java 17, Maven, built-in Java HTTP server |
| AI | Fleurbyte engine: curated knowledge, bounded tool calling, live voice and vision sessions |
| Frontend | HTML, CSS and vanilla JavaScript, with no build step and no CDN scripts |
| Diagrams | PlantUML source workflows |
| Data | MongoDB for persistent application data |
| Voice | Browser MediaRecorder with authenticated server-side transcription |
| Visual effects | WebGL2 with accessibility fallbacks; canvas orb for Supacactus |
| Sign-in | Server-side OAuth (authorization code with PKCE) for GitHub and Discord, Google identity sign-in, email and password |
| Desktop | Electron shell with a Windows UI Automation and input helper, built with GitHub Actions and published through GitHub Releases |
| Deployment | Docker on Render, deployed from `main` |
| Quality checks | Maven verification, Java tests, JavaScript checks, desktop guard tests and a sign-in startup smoke test |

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

See [`.env.example`](.env.example) for the complete list.

> [!CAUTION]
> Never commit real API keys, OAuth secrets, database credentials, session tokens or private user data. Secrets live in the host's environment settings only.

## Deploying on Render

The repository ships a [`Dockerfile`](Dockerfile) and a [`render.yaml`](render.yaml) blueprint.

1. In Render, create a **Web Service** (or a Blueprint) from this repository, runtime **Docker**, branch `main`, health check path `/api/health`.
2. Add the environment variables above in Render's dashboard. Secrets live only there.
3. Register each sign-in provider's callback address at your service's public address (Render detects the address automatically; set `PUBLIC_BASE_URL` for a custom domain).
4. Set **Auto-Deploy** to **After CI checks pass**, so every push to `main` is deployed only once the build is green. The Docker build also runs the Maven test suite.

## Security principles

- Engine and sign-in credentials remain on the server and are never exposed in the browser bundle or the desktop app.
- Authenticated routes apply session, CSRF and request-origin protections.
- Tool execution is allow-listed and bounded; arbitrary shell execution is not exposed to the assistant. Desktop input is validated and sent to a fixed helper as data, never as a command.
- Audio, transcripts and model output are not intentionally written to application logs.
- Supacactus keeps its local memory on your computer only, encrypted with the operating system's secure storage where available, and never stores typed text.
- Generated files and account data remain scoped to the authenticated owner.
- A strict Content Security Policy is used: no inline scripts or styles, no third-party script CDNs.
- AI-generated answers, diagrams, citations, code and documents require human review.

Found a vulnerability? Please read [`docs/SECURITY.md`](docs/SECURITY.md) and report it privately rather than in a public issue. The current disclosures are in the [Privacy Policy](https://primesupa.onrender.com/privacy) and [Terms of Service](https://primesupa.onrender.com/terms).

## Releases and versioning

- The web application version lives in the root [`VERSION`](VERSION) file and is shown in Settings and the Help Center. Every change to `frontend/` or `backend/` must bump it (patch for a fix, minor for a feature, major for a redesign); CI enforces this.
- Notable changes are recorded in the [`CHANGELOG`](CHANGELOG.md) and in the in-app release notes.
- **Web releases** describe the hosted application, which is deployed continuously from `main`.
- **Desktop releases** are tagged `desktop-vX.Y.Z`, where the number equals `desktop/package.json`. Pushing the tag runs the [Desktop build](.github/workflows/desktop.yml) workflow, which builds the Windows and Linux installers, writes `SHA256SUMS.txt` and publishes a GitHub Release that installed apps use for updates. A separate [macOS workflow](.github/workflows/desktop-mac.yml) builds the Mac installers and attaches them to the same release.

## Repository map

| Path | Purpose |
|---|---|
| `backend/` | Java API, authentication, model integrations, tools, storage, transcription, PlantUML and PDF services. |
| `frontend/` | Browser application: UI, themes, dictation, orb, editor and legal pages. |
| `desktop/` | Electron shell: navigation policy, sign-in handoff, screen sharing, Supacactus windows, input helper, updater and installer configuration. |
| `scripts/` | Repository checks such as the VERSION bump guard. |
| `knowledge/` | Curated UML, OOP, software-engineering and learning material. |
| `docs/` | Architecture, security, product decisions, screenshots and media. |
| `examples/` | UML and PlantUML learning examples. |

## Contributing

- Work happens on `main` with forward-only commits: no amended commits and no force-pushes.
- Run the checks before pushing: Maven verification and Java tests, the JavaScript syntax and guard tests, and the sign-in startup smoke test. Browser screenshot tests are not part of the blocking gate.
- Desktop guard tests (`desktop/`) run in the same gate; installers are built separately by the Desktop build workflows.
- Keep credentials out of the repository. Use the `.env.example` placeholders only.

## Known boundaries

- Desktop installers are not code-signed, so first-run warnings are expected. They are online-only. Windows and Linux update in-app after you approve; macOS requires replacing the app manually.
- Google sign-in can be refused inside embedded windows, so the desktop app signs in through your normal browser.
- Voice dictation in the web app uses periodic rolling previews, not true streaming, and needs an internet connection.
- Supacactus mouse, keyboard and window control is Windows-only for now. It has been verified on a limited set of apps, and apps without accessible controls are driven visually, so it can occasionally miss. Stop it any time with Stop or <kbd>Esc</kbd> twice.
- Windows has one real pointer. The experimental Background pointer mode only works in older desktop apps; modern apps get your real mouse.
- AI output can be incomplete or incorrect. Verify important technical, academic and professional work.
- Optional features depend on configuration, quotas and availability.
- The Image Studio editor and the KaTeX stylesheet load from their documented upstream hosts and need an internet connection.

## License

No open-source license is declared. The source is visible so the project can be reviewed and its builds run in the open, but unless the owner adds a license it remains under applicable copyright law and is not automatically licensed for reuse.

## Credits

**Primesupa** is created and maintained by the **Fleurbyte team**.

---

<div align="center">

**Primesupa** · Built by the Fleurbyte team

[Launch the workspace](https://primesupa.onrender.com)

</div>
