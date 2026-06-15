# Unified AI Chat Studio

A professional multi-provider AI chat studio built with Next.js, TypeScript, and Tailwind CSS.

Supports:

- OpenAI / ChatGPT API
- Anthropic / Claude API
- Google Gemini API
- xAI / Grok API
- NVIDIA AI / NIM API

## Features

- Multi-provider settings page
- API key storage in browser localStorage (auto-synced from `api-keys.local.md` on load)
- Optional `api-keys.local.md` or `.env.local` server keys
- Multi-agent orchestration with plan preview for team tasks
- Agent prompts from `app/*.agent.md` files
- NVIDIA / OpenAI / xAI model availability check per API key
- Context window trimming with token estimate in the chat header
- Auto Router to pick the best provider for the task
- Manual provider selection
- Provider fallback if the selected provider fails
- Streaming responses with real-time typing effect
- Stop generation
- Edit user message and resend
- Regenerate assistant response
- Chat history in localStorage
- Upload TXT, Markdown, JSON, CSV, PDF, and images
- Paste screenshots directly into chat with Ctrl+V / Cmd+V
- Prompt preset chips
- Instruction profiles
- Upload instruction files as TXT, MD, or PDF
- Agent modes: Auto, Research, Code, Writer
- Markdown rendering
- Export chat as Markdown
- Dark modern UI with Inter font

## Run

```bash
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

## Windows PowerShell

```powershell
if (Test-Path .next) { Remove-Item -Recurse -Force .next }
npm install
npm run dev
```

## API keys (local)

**Recommended for local dev:** copy `api-keys.example.md` to `api-keys.local.md` and fill in your keys. The app loads them on startup and **saves them to browser localStorage** automatically.

```md
OPENAI_API_KEY=sk-...
NVIDIA_API_KEY=nvapi-...
```

You can also use **Settings → Load from file** / **Save to file**, or enter keys directly in Settings and click **Save settings**.

`api-keys.local.md` is gitignored — never commit it.

## Optional .env.local

For server-side fallback (and **required on Vercel/production**), create `.env.local`:

```env
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
GEMINI_API_KEY=your_gemini_key
XAI_API_KEY=your_xai_key
NVIDIA_API_KEY=your_nvidia_key
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
```

## Deploying (Vercel)

`api-keys.local.md` is **not** available on Vercel. Set the same variables in your project **Environment Variables** in the Vercel dashboard. In production, `/api/keys` returns masked keys only (not full values).

## Recommended setup

1. Copy `api-keys.example.md` → `api-keys.local.md` and add keys (or use Settings).
2. Open Settings — keys sync to localStorage on load.
3. Click **Refresh available models** for NVIDIA (and OpenAI/xAI) to avoid 404 model errors.
4. Test each provider.
5. Set Active Provider to `Auto Router`.
6. Keep Fallback Models enabled.

## Notes

Model IDs change over time. Use the Custom Model ID field when your provider gives a newer model name.
