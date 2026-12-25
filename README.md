<p align="center">
  <img src="./logo.svg" width="92" alt="Synapse Swarm Operator logo" />
</p>

<h1 align="center">Swarm AI Operator</h1>

<p align="center">
  Multi-agent prompt-to-app workspace with a live sandboxed preview, 20 built-in interactive web apps, custom vector branding, and a Three.js WebGL particle home page.
</p>

<p align="center">
  <a href="https://synapse-swarm-operator.netlify.app">Live Home Page</a> &bull;
  <a href="https://synapse-swarm-operator.netlify.app/studio.html">Open Swarm Operator</a> &bull;
  <a href="https://github.com/tradyofficial6-cpu/swarm-ai-operator/releases/latest/download/_litho_20524287.apk">Download Android APK</a> &bull;
  <a href="https://synapse-swarm-operator.netlify.app/logo.svg">Logo SVG</a>
</p>

## Android App (APK)

Download the latest release asset directly from GitHub Releases:

- **Download**: [`_litho_20524287.apk` (31.62 MB)](https://github.com/tradyofficial6-cpu/swarm-ai-operator/releases/latest/download/_litho_20524287.apk)
- **Release**: [v1.0.0](https://github.com/tradyofficial6-cpu/swarm-ai-operator/releases/tag/v1.0.0)
- **SHA-256**: `087b7932a82003f8219d67600f78a4b867b5ed5c2c0c545aa8c23360635964f1`

## Highlights

- **Intercom × Swarm AI Interface (`studio.html`)**: Clean "New chat" prompt box with starter cards, collapsible conversation history (`localStorage`), dark obsidian dot-matrix styling, and a 3-agent **Architect / Builder / Critic** Swarm trace pipeline.
- **Prompt-Matched Live App Generator**: Works out of the box with **zero API key required** via 20 single-file, zero-dependency interactive templates plus a custom scaffold builder:
  - **Games**: Neon Highway Car Racer, Space Defender Shooter, Cyber Flappy Glide, Tic Tac Toe (Smart AI + 2P), Neon Snake, Memory Card Match, Trivia Quiz
  - **Utilities & Tools**: Simple Calculator, Swarm AI Telemetry Dashboard, Particle Orbit Clock, Precision Stopwatch, Task & Todo List, Weather Widget (animated sky canvas), Web Audio Synth Beat Pad, Neon Sketch Canvas, Unit Converter, WPM Typing Speed Test, Quick Notes Pad, Expense Tracker, Cyber Palette Generator
  - **Follow-up Tweaks**: `"change color to cyan"`, `"light mode"`, `"bigger font"`, `"faster"` / `"slower"`, `"rename title to ..."`
  - **Custom Prompts**: Generates a tailored interactive KPI + CRUD scaffold for arbitrary build prompts outside the built-in templates.
- **Live Split-Pane Sandbox**: Editable code pane alongside an isolated `<iframe sandbox="allow-scripts allow-forms allow-modals">` preview with viewport presets (`Full` / `Tab` / `Mob`), console log capture, `.html` download, pop-out tab, and saved app strip.
- **Litho 3D Particle Home Page (`index.html`)**: Interactive Three.js WebGL point-cloud showcase (`Arch` / `Dome` / `Pillar` / `Auto` / `Orbit` / `Burst`) paired with the ambient background layer (`litho-bg.html`).
- **Optional Gemini Interactions API Integration**: Runs live online multi-agent Swarm calls via `server.js` (locally) or Netlify Functions (`netlify/functions/`) when you provide your own Gemini API key.

## Project Structure

```text
index.html                  # Litho 3D WebGL home page
studio.html                 # Swarm AI Operator & live preview workspace
litho-bg.html               # Ambient Three.js particle background layer
logo.svg                    # Custom Swarm Synapse vector logo & favicon
server.js                   # Zero-dependency local Node.js server & Gemini proxy
netlify.toml                # Netlify build, redirects, headers & functions config
scripts/build-static.mjs    # Copies public static assets into dist/
netlify/functions/          # /api/health, /api/chat, /api/code-buddy, /api/swarm
netlify/lib/gemini.ts       # Shared Gemini Interactions API helper
.env.example                # Optional environment variable template
```

## Run Locally

Requires Node.js 18+.

```bash
npm start
```

Open:
- Home page: `http://127.0.0.1:8765/`
- Swarm Operator: `http://127.0.0.1:8765/studio.html`

To enable live online Gemini locally:

```bash
cp .env.example .env
# Set GEMINI_API_KEY=your_key_here
npm start
```

## Deploy to Netlify

1. Build command: `node scripts/build-static.mjs`
2. Publish directory: `dist`
3. Functions directory: `netlify/functions` (bundled with `esbuild`)

> **Note**: On Netlify, `netlify/lib/gemini.ts` intentionally skips Netlify AI Gateway's auto-injected token so public deployments stay in fast Local Swarm mode without consuming team credits. Set `GOOGLE_API_KEY` (scoped to **Functions**, marked secret) in Netlify environment variables to enable the direct Gemini Interactions API proxy.
