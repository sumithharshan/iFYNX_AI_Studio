# API Keys — local only (never commit api-keys.local.md)

Copy this file to `api-keys.local.md` in the project root and paste your keys.

```
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
XAI_API_KEY=
NVIDIA_API_KEY=
DEEPSEEK_API_KEY=
MOONSHOT_API_KEY=
```

The app reads `api-keys.local.md` on the server when you run `npm run dev`.
You can also load or save keys from **Settings → API keys file**.
