# Fynlaps Genesic AI Studio

**Fynlaps Genesic AI** is a local-first, multi-provider AI workspace with intelligent **multi-agent orchestration**. Route prompts across OpenAI, Claude, Gemini, Grok/xAI, and NVIDIA NIM — or let the studio coordinate a team of specialist agents (Planner, Research, Coder, Writer, Designer) that hand off context to each other.

> **Repository:** [github.com/sumithharshan/FYNLAPS-GENESIC-AI-STUDIO](https://github.com/sumithharshan/FYNLAPS-GENESIC-AI-STUDIO)  
> **Branch `V2-orchestration`:** multi-agent pipeline, plan preview, file-based keys, model availability checks.

---

## Table of contents

1. [What this app does](#what-this-app-does)
2. [Architecture overview](#architecture-overview)
3. [Agent system](#agent-system)
4. [Supported providers](#supported-providers)
5. [Quick start](#quick-start)
6. [API keys & security](#api-keys--security)
7. [Settings guide](#settings-guide)
8. [Multi-agent orchestration](#multi-agent-orchestration)
9. [Agent prompt files](#agent-prompt-files)
10. [API routes](#api-routes)
11. [Development](#development)
12. [Testing](#testing)
13. [Deploying (Vercel)](#deploying-vercel)
14. [Troubleshooting](#troubleshooting)
15. [Project structure](#project-structure)
16. [License & contributions](#license--contributions)

---

## What this app does

| Capability | Description |
|------------|-------------|
| **Unified chat** | One interface for five major AI providers |
| **Smart routing** | Auto-picks provider/model based on task type, files, and which keys you have |
| **Agent orchestration** | Complex tasks split across Planner → Research → Coder → Designer (etc.) |
| **Plan preview** | Review multi-step agent plans before execution |
| **Fallback** | If primary provider fails, tries other keyed providers |
| **Streaming** | Real-time token streaming with stop button |
| **File context** | Upload TXT, MD, JSON, CSV, PDF, images; paste screenshots |
| **Image generation** | Gemini Flash Image (free tier) or Pro/Imagen (paid tier) via chat Image mode |
| **Local persistence** | Chats and settings in browser `localStorage` |
| **Key file sync** | Optional `api-keys.local.md` for dev (gitignored) |

---

## Architecture overview

```text
┌─────────────────────────────────────────────────────────────┐
│  Browser (React / Next.js client)                           │
│  ChatWindow → resolvePlan → executePlanStep (per agent)     │
│  Settings → localStorage + hydrate from /api/keys           │
└──────────────────────────┬──────────────────────────────────┘
                           │ POST /api/chat, /api/orchestrate/plan
┌──────────────────────────▼──────────────────────────────────┐
│  Next.js API (Node.js runtime)                              │
│  lib/server-api-keys.ts  ← api-keys.local.md + .env.local   │
│  lib/orchestrator.ts     ← rule-based + LLM planner         │
│  lib/agent-routing.ts    ← provider/model per agent role    │
└──────────────────────────┬──────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         ▼                 ▼                 ▼
     OpenAI           Anthropic          Gemini / xAI / NVIDIA NIM
```

**Key design choices**

- LLM calls go through the **`@earendil-works/pi-ai`** unified engine (`lib/pi-ai-adapter.ts`); set `AI_ENGINE=native` to use the legacy built-in fetch path
- API keys resolve in order: **browser Settings → `api-keys.local.md` → `.env.local`** and are always passed explicitly to the engine (never auto-read)
- NVIDIA uses your **Settings model** (not hardcoded role models) to avoid 404 “model not on account” errors
- Context is **trimmed** (~12k token budget) before long chats are sent
- Production `/api/keys` returns **masked keys only** (GET) and **rejects writes** (POST → `403`)

---

## Agent system

| Agent | Role | Typical trigger |
|-------|------|-----------------|
| **Planner** | Implementation plans, no code | `plan`, `strategy`, `roadmap` |
| **Research** | Analysis, summaries, file review | Documents, long context |
| **Coder** | Code, bugs, implementation | `code`, `fix`, `react`, `typescript` |
| **Writer** | Copy, emails, content | `write`, `blog`, `caption` |
| **Designer** | UI/UX, layout, visual direction | `design`, `ui`, `mockup` |
| **Auto** | Routes to best single agent or triggers team orchestration | Default |

**Team orchestration** runs when Auto mode detects a multi-domain task (e.g. “design a UI and implement it in React”). Steps execute **sequentially**; each agent receives prior assistant output as context.

**Orchestration UI** shows agent handoffs, provider, model, and live status in the flow bar above the chat.

---

## Supported providers

| Provider | Settings ID | Default model (configurable) |
|----------|-------------|------------------------------|
| OpenAI | `openai` | GPT-4.1 |
| Anthropic | `anthropic` | Claude Sonnet 4.5 |
| Google Gemini | `gemini` | Gemini 2.5 Flash |
| xAI / Grok | `xai` | Grok 4 |
| NVIDIA NIM | `nvidia` | Nemotron 70B |

Use **Settings → Refresh available models** for NVIDIA, OpenAI, and xAI to see which registry models your API key can actually call.

---

## Quick start

### Prerequisites

- **Node.js** 22.19+ (required by the `@earendil-works/pi-ai` engine)
- npm
- At least one provider API key

### Install & run

```bash
git clone https://github.com/sumithharshan/FYNLAPS-GENESIC-AI-STUDIO.git
cd FYNLAPS-GENESIC-AI-STUDIO
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) → redirects to `/chat`.

### Windows PowerShell

```powershell
if (Test-Path .next) { Remove-Item -Recurse -Force .next }
npm install
npm run dev
```

### First-time setup (5 minutes)

1. Copy `api-keys.example.md` → `api-keys.local.md` and add your keys (see below).
2. Open **Settings** — keys auto-sync to `localStorage` on load.
3. For **NVIDIA**: click **Refresh available models**, pick a model with ✓.
4. Click **Test** per provider.
5. Set **Active provider** to **Auto Router**.
6. Keep **Fallback models** enabled.

---

## API keys & security

### Never commit secrets

These files are **gitignored** and must **never** be pushed:

| File | Purpose |
|------|---------|
| `api-keys.local.md` | Local dev key file |
| `.env.local` | Server env vars |
| `.env` | Environment secrets |
| `*.zip` | Archives (e.g. `fynlaps-ai-studio.zip`) |

Only `api-keys.example.md` (empty template) is committed.

### Option A — `api-keys.local.md` (recommended for local dev)

```md
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=...
XAI_API_KEY=...
NVIDIA_API_KEY=nvapi-...
```

On startup the app loads these via `GET /api/keys` and **saves them to browser localStorage**.

### Option B — Settings UI

Enter keys in **Settings**, click **Save settings**, or use **Load from file** / **Save to file**.

### Option C — `.env.local` (server fallback / Vercel)

```env
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
GEMINI_API_KEY=your_gemini_key
XAI_API_KEY=your_xai_key
NVIDIA_API_KEY=your_nvidia_key
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
```

---

## Settings guide

| Section | What it controls |
|---------|------------------|
| **Provider tabs** | API key, enable/disable, model per provider |
| **Refresh available models** | Live check against provider API (NVIDIA/OpenAI/xAI) |
| **API keys file** | Load/save `api-keys.local.md` |
| **Chat behavior** | Active provider, fallback, streaming, temperature, max tokens |
| **Instruction profiles** | Global system instructions (upload MD/PDF/TXT) |
| **Agent prompts** | Per-agent system prompts; **Sync from .agent.md** loads `app/*.agent.md` |

---

## Multi-agent orchestration

### When it triggers

- Agent mode = **Auto**
- Task spans multiple domains (design + code, files + implementation, long multi-step prompts)

### Flow

1. User sends message
2. App builds a **plan** (LLM planner via `/api/orchestrate/plan`, or rule-based fallback)
3. If 2+ steps → **Plan preview modal** (approve or cancel)
4. Each step calls `/api/chat` with agent-specific system prompt and chained messages
5. **Orchestration flow** UI shows progress and handoffs

### Customizing behavior

- Edit `app/planner.agent.md`, `app/coder.agent.md`, `app/designer.agent.md`
- Click **Settings → Sync from .agent.md**
- Or edit prompts directly in Settings → Agent prompts

See `app/orchestrator.agent.md` and `app/ainstall.md` for the VS Code–style orchestration reference this studio is based on.

---

## Agent prompt files

| File | Maps to agent |
|------|----------------|
| `app/planner.agent.md` | `planner` |
| `app/coder.agent.md` | `code` |
| `app/designer.agent.md` | `designer` |

Frontmatter is stripped; markdown body becomes the system prompt.

---

## API routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/chat` | POST | Main chat completion (all providers) |
| `/api/generate-image` | POST | Gemini image generation (free/paid tier from Settings) |
| `/api/orchestrate/plan` | POST | LLM planner → JSON steps |
| `/api/keys` | GET/POST | Read/write `api-keys.local.md` (POST returns `403` in production) |
| `/api/models` | POST | List models available for your key |
| `/api/agent-prompts` | GET | Load prompts from `app/*.agent.md` |
| `/api/test-provider` | POST | Connection test for Settings |

---

## Development

```bash
npm run dev      # Development server
npm run build    # Production build
npm run start    # Start production server
npm run lint     # ESLint
npm test         # Vitest unit tests
```

### Tech stack

- **Next.js 15** (App Router)
- **React 19** + TypeScript
- **[@earendil-works/pi-ai](https://www.npmjs.com/package/@earendil-works/pi-ai)** unified LLM engine
- **Tailwind CSS 4**
- **Vitest** for orchestrator/context tests

### Branding

Centralized in `lib/brand.ts`:

- Product: **Fynlaps Genesic AI Studio**
- Assistant: **Fynlaps Genesic AI**

---

## Testing

```bash
npx vitest run
```

Tests cover orchestrator planning, agent routing, and context window trimming.

---

## Deploying (Vercel)

1. Push repo to GitHub (do **not** include `api-keys.local.md`).
2. Import project in Vercel.
3. Set the project **Node.js version to 22.x** (Settings → General) — required by the pi-ai engine.
4. Add environment variables (same as `.env.local`). **Required for image generation:** `GEMINI_API_KEY`.
5. Deploy.

`api-keys.local.md` does **not** exist on Vercel — use **Environment Variables** only.

In production, `GET /api/keys` returns masked keys (`sk-…xxxx`), not full values.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| **NVIDIA 404 / model not found** | Settings → Refresh available models → pick model with ✓ (e.g. Nemotron) |
| **Missing API key** | Add to `api-keys.local.md`, Settings, or `.env.local`; restart `npm run dev` |
| **Gemini works, NVIDIA doesn’t** | Different models per account; use availability check |
| **Planner returns invalid JSON** | Falls back to rule-based plan automatically |
| **Keys not persisting** | Open Settings once (auto-hydrate) or click Save settings |
| **Build: globals.css** | Run clean build: delete `.next`, `npm run build` |

---

## Project structure

```text
app/
  api/chat/              # Provider proxy
  api/orchestrate/plan/  # LLM planner
  api/keys/              # Key file I/O
  api/models/            # Model availability
  api/agent-prompts/     # Load .agent.md files
  *.agent.md             # Agent system prompts
  chat/                  # Main chat page
  settings/              # Settings page
components/              # UI (ChatWindow, OrchestrationFlow, etc.)
lib/
  orchestrator.ts        # Plan building & execution helpers
  pi-ai-adapter.ts       # Maps app types ↔ @earendil-works/pi-ai engine
  agent-registry.ts      # Agent defaults & NVIDIA preferences
  agent-routing.ts       # Provider/model per role
  server-api-keys.ts     # Parse api-keys.local.md
  brand.ts               # Product naming
  storage.ts             # localStorage settings/chats
test/                    # Vitest tests
api-keys.example.md      # Key template (safe to commit)
api-keys.local.md        # YOUR keys (gitignored)
```

---

## Branches

| Branch | Description |
|--------|-------------|
| `main` | Stable release |
| `V2-orchestration` | Multi-agent orchestration, key file sync, model checks, plan preview |

---

## License & contributions

Private / personal project by default. Do not commit API keys. Fork and PRs welcome on the GitHub repository.

---

**Fynlaps Genesic AI Studio** — *Multi-agent. Multi-model. One studio.*
