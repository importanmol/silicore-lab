# Silicore Lab

An interactive **3D Digital Electronics Lab Simulator** built for students who want to practice logic gates, breadboard wiring, and truth tables right in the browser — without waiting for a hardware trainer kit.

Modeled after the **Vinytics DL-ADTKP Digital Electronics Trainer Kit**, Silicore Lab lets you place 7400-series ICs on a dual breadboard, route bendable jumper wires, flip toggle switches, and verify every gate output against a live Boolean truth table.

---

## Why I Built This

In college digital electronics practicals, getting hands-on time with physical trainer kits before viva exams is always limited. Most online simulators are flat 2D diagrams that don't teach you which physical pin is `VCC` (Pin 14), which is `GND` (Pin 7), or how wires actually plug into breadboard rows and power rails.

Silicore Lab bridges that gap with a real-time 3D workbench, deterministic circuit simulation, and an optional **Bring-Your-Own-Key (BYOK)** Gemini tutor that explains concepts in natural Hinglish and Hindi voice.

---

## Key Features

- **Interactive 3D Trainer Kit (`Three.js`)**
  - Dual 60-column breadboards with `+5V` / `GND` power rails, 16 toggle switches (`I0`–`I15`), 16 output LEDs (`O0`–`O15`), 7-segment displays, clock generators, and a live logic probe.
  - Drag-and-drop or click-to-place components, bendable jumper wires with adjustable arch height, and a precision magnifier loupe while wiring.
  - 5 switchable workbench desk themes (Warm Oak, Graph Mat, ESD Blue, Carbon Slate, Blueprint) and hardware foley sound effects.
- **7400-Series IC & Component Library**
  - Includes `7400` (NAND), `7402` (NOR), `7404` (NOT), `7408` (AND), `7410`, `7411`, `7420`, `7432` (OR), `7486` (XOR), `74266` (XNOR), plus flip-flops, counters, shift registers, decoders, multiplexers, memory, and passive components.
  - Hover over any IC to inspect its pinout diagram, live pin voltage states (`HIGH 1`, `LOW 0`, `FLOAT`), and power checks.
- **Boolean Equation → Truth Table → Auto-Verification**
  - Type Boolean expressions (supporting `·`, `+`, `⊕`, `⊙`, `↑`, `↓`, `′`, and brackets) using the built-in symbol keypad.
  - Generates the full truth table with intermediate columns per gate, matched to the exact IC pin numbers on your breadboard.
- **Optional AI Tutor & Hindi Voice Guide (BYOK)**
  - **100% client-side**: Bring your own Google Gemini API key in **Settings** (`x-goog-api-key` sent directly from your browser to Google; never stored on any server).
  - Step-by-step guided circuit assembly with Hinglish captions on screen, Devanagari speech synthesis (Gemini TTS with automatic browser `hi-IN` fallback), and a Hinglish Doubt Chat with Markdown tables.
  - **Works without a key**: Manual wiring, simulation, truth tables, and offline template guides work completely offline with zero API key.
- **Offline-Ready PWA & Local Persistence**
  - Circuits, 30-step undo history, guide progress, and chat history are saved locally in **IndexedDB** (`Dexie`) with JSON backup export/import.
  - Installable as a Progressive Web App on Android, iOS, and desktop, with a Service Worker for offline use and near-zero repeat-visit bandwidth.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, `output: 'export'` static build), React 19, TypeScript
- **3D Graphics:** Three.js (render-on-demand loop, adaptive quality `Auto / High / Low`, WebGL fallback)
- **Styling:** Tailwind CSS v4 + scoped CSS Modules for the landing page
- **Persistence:** IndexedDB via Dexie + Web Storage
- **AI & Voice:** Direct browser REST calls to Google Gemini API (BYOK) + Web Audio API + `speechSynthesis`
- **Testing:** Vitest (`fake-indexeddb`, unit & worker parity tests)

---

## Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev
```

Open `http://localhost:3000` for the landing page, or `http://localhost:3000/lab` for the 3D workbench.

### Useful Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start local Next.js dev server |
| `npm run build` | Build static export (`out/`), stamp Service Worker, and check size budgets |
| `npm run check:static` | Verify `out/` has no server artifacts, `/api/` calls, or leaked secrets |
| `npm run check:perf` | Run static checks + bundle size budget enforcement |
| `npm run report:size` | Print raw, gzip, and brotli sizes for `out/` |
| `npx vitest run` | Run all unit tests |

---

## Deploy

Silicore Lab compiles to a 100% static site (`out/`) with no backend or environment variables required:

- **Vercel:** Import the GitHub repository (Framework Preset: **Next.js**) and deploy — no env vars needed. Security and caching headers are configured in [`vercel.json`](vercel.json).
- **Cloudflare Pages / Workers Static Assets:** Build with `npm run build` and publish `out/` (also configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers)).

### If Vercel Hobby Limits Are Hit

1. Keep your domain's DNS on **Cloudflare** so you can fail over in minutes without code changes.
2. Watch **70%** and **90%** usage alerts on Vercel's Usage tab (100 GB Fast Data Transfer / 1M CDN requests per month).
3. At **90%**, deploy `out/` to Cloudflare (`npx wrangler deploy`) and flip the DNS record until the billing cycle resets.

---

## Author

Built by **Anmol** ([@importanmol](https://github.com/importanmol))  
- GitHub: [github.com/importanmol](https://github.com/importanmol)  
- Telegram: [t.me/importanmol](https://t.me/importanmol)  
- Feedback: [importanmol@gmail.com](mailto:importanmol@gmail.com)
