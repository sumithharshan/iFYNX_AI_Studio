# iFYNX AI Studio

**A workspace for trying different AI models on the same task, with a plan I can review before the agents get to work.**

[![CI](https://img.shields.io/github/actions/workflow/status/sumithharshan/iFYNX_AI_Studio/ci.yml?branch=main&label=CI&style=flat-square)](https://github.com/sumithharshan/iFYNX_AI_Studio/actions/workflows/ci.yml)
[![Line coverage](docs/coverage.svg)](#run-the-checks)
[![App version](https://img.shields.io/github/package-json/v/sumithharshan/iFYNX_AI_Studio?style=flat-square)](package.json)
[![Last commit](https://img.shields.io/github/last-commit/sumithharshan/iFYNX_AI_Studio?style=flat-square)](https://github.com/sumithharshan/iFYNX_AI_Studio/commits/main/)
[![Published security advisories](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2Fsumithharshan%2FiFYNX_AI_Studio%2Fsecurity-advisories%3Fper_page%3D100&query=%24.length&label=Security%20advisories&style=flat-square&color=2563eb)](https://github.com/sumithharshan/iFYNX_AI_Studio/security/advisories)
[![Cloudflare Worker deployment check](https://img.shields.io/github/check-runs/sumithharshan/iFYNX_AI_Studio/main?nameFilter=Workers%20Builds%3A%20fynlaps-genesic-multi-agent-studio&label=Deployment&style=flat-square)](https://github.com/sumithharshan/iFYNX_AI_Studio/commits/main/)
[![Open issues](https://img.shields.io/github/issues-raw/sumithharshan/iFYNX_AI_Studio?style=flat-square)](https://github.com/sumithharshan/iFYNX_AI_Studio/issues)

![iFYNX AI Studio — multi-agent workflows across seven AI providers, built with Next.js and TypeScript](docs/images/ifynx-ai-studio.png)

[Run locally](#run-locally) · [Try a handoff](#try-a-handoff) · [Explore the code](#explore-the-code) · [Run the checks](#run-the-checks)

When I hand a model a brief and get a working form back, the first thing I check is what it missed. I built iFYNX so I could see where a requirement dropped out, from the first reading of the brief to the final code.

I can give one specialist a task or let the router propose a sequence. I can see the order, cancel a plan, and follow each handoff in the same conversation.

**Next.js 16** · **React 19** · **TypeScript** · **Tailwind CSS** · **Vitest**

## Try a handoff

Here's the small example I use to check the routing. Create a file called `brief.md` with one line, **Flag duplicate check-ins.** Attach it in Chat, choose **Auto Router**, and send this request.

> Design a check-in form and implement it in React.

| Step | What I look for |
| --- | --- |
| Research | Does the agent pick up the duplicate check-in requirement? |
| Designer | Can the person at the desk tell that a guest has already checked in? |
| Coder | Does the React form handle that state? |

The built-in rules choose those three steps. With no attachment, they skip research. If I choose Designer myself, I get a single design step. A model-generated plan can differ.

[Run the example as a test](test/planning-flow.test.ts) to see those decisions without paying for a model call. The test checks step order. Reviewing the quality of the generated form is a separate task.

## Run locally

Use Node.js 22.19 or newer and npm. From the project root, run the following commands.

```sh
npm ci
npm run dev
```

Open [Chat](http://127.0.0.1:3000/chat) or [Settings](http://127.0.0.1:3000/settings). On Windows the launcher uses a temporary drive letter when the parent path contains `#`. It leaves the project in place and releases the alias when the command exits normally.

1. In Settings, pick a provider and a model available to your account.
2. Enter a dedicated provider key and choose **Save settings**. Alternatively, copy [the blank template](api-keys.example.md) to `api-keys.local.md` and fill it in locally, or configure the provider in `.env.local`.
3. Choose **Refresh status** to check configuration. The connection test sends a real request and may incur a charge.
4. Open Chat, choose a model or Auto Router, and try the brief above.

| Supported providers | What I use them for |
| --- | --- |
| OpenAI · Anthropic Claude · Google Gemini · xAI Grok | Chat and specialist tasks |
| NVIDIA NIM · DeepSeek · Moonshot Kimi | Additional routing choices |
| Google Gemini | Image generation with a supported model |

You only need one provider to start. In Settings, switching on one provider switches the others off. Saved keys stay in place. Model access and image support depend on your account.

## How a request moves through the studio

```mermaid
flowchart LR
    A[Message and files] --> B{Task}
    B -->|One role| C[Specialist]
    B -->|Several roles| D[Planner]
    D -->|Valid steps| E[Review plan]
    D -->|Unusable plan| F[Local rules]
    F --> E
    E -->|Run plan| G[Sequential handoffs]
    E -->|Cancel| H[Stop]
    C --> I[Conversation]
    G --> I
```

The planner can make a paid request before the review screen appears. Canceling there stops the specialist calls. When the plan runs, each step can use earlier replies as context. The app trims older conversation history to fit an estimated token budget.

### Beyond chat

- **Agents and knowledge.** Set instructions, choose a model, and attach a collection of documents to an agent. The workspace uses text search and selected document excerpts.
- **Workflows and runs.** Chain agent steps, add a condition, or pause for human approval. The run view records each step's input, output, and status.
- **Prompts and usage.** Reuse prompt templates and inspect estimated token usage. Use your provider's records for billing.

Workspace data and chat history live in this browser. Scheduled and webhook trigger settings are configuration only. The local runner executes workflows from the UI.

## Explore the code

| Engineering question | Where I would start |
| --- | --- |
| How does a brief become a plan? | [Orchestration](lib/orchestrator.ts) · [Planner endpoint](app/api/orchestrate/plan/route.ts) |
| Which provider handles each role? | [Agent routing](lib/agent-routing.ts) · [Chat adapter](lib/pi-ai-adapter.ts) |
| What happens to an attachment? | [File parsing](lib/file-utils.ts) · [Context budget](lib/context-budget.ts) |
| How does a run pause and resume? | [Workflow execution](lib/workspace-workflow-runtime.ts) · [Workspace store](lib/workspace-store.ts) |
| Where do I change the instructions? | [Planner](app/planner.agent.md) · [Designer](app/designer.agent.md) · [Coder](app/coder.agent.md) |
| How are provider keys handled? | [Access checks](lib/studio-access.ts) · [Key status](app/api/keys/route.ts) · [Server resolution](lib/server-api-keys.ts) |

## Privacy and hosting

> [!IMPORTANT]
> Keep the development server on loopback. Prompts, attachments, and previous replies may go to a configured provider. Use sample data when demonstrating the project.

- **Keys.** The local development UI writes new keys to a gitignored file in plain text. A blank field keeps the current value. The status endpoint returns configuration flags. Model preferences stay in the browser. On first use, the studio removes key values cached by earlier versions of the settings screen.
- **Upgrading.** If your only copy of a key is in an older browser profile, make sure you can reissue it from the provider before upgrading. Keep local files and environment values out of commits and screenshots.
- **Hosting.** The local launchers bind to `127.0.0.1`. Hosted provider routes require a verified Supabase session. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` and supply provider secrets through the host. File writes are disabled in production. Restrict account access, set request quotas and spending limits, and review [the Workers configuration](wrangler.jsonc) before sharing a deployment.

## Run the checks

GitHub Actions runs these checks for pull requests targeting `main` and for pushes to that branch. Select the badge to inspect the latest run or a failed step.

```sh
npm run lint
npx --no-install next typegen
npm run typecheck
npm run coverage
npm run build:cf
npx --no-install wrangler deploy --dry-run
```

Vitest measures lines across the app, components, library and middleware, including files the tests never import. CI requires line, branch, function and statement coverage to each exceed 60%. Open `coverage/index.html` for the local report. Commit `docs/coverage.svg` when the result changes. CI checks the badge against a fresh run and reports branch and function coverage in the job summary.

The Cloudflare Workers Builds integration handles deployment from `main`. GitHub Actions builds the Worker and checks the bundle without deployment credentials.

The [tests](test/) run without paid credentials. They cover routing, planner output, model selection, workflow helpers, and the boundary between browser settings and server credentials. To run only the handoff example, use `npm test -- --run test/planning-flow.test.ts`.

---

Built by [Sumith Harshan](https://github.com/sumithharshan) · [Portfolio](https://harshan.dev)
