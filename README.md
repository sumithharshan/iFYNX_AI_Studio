# Fynlaps Genesic AI Studio

**Plan a task, review the handoffs, and run specialist AI agents in one conversation.**

Fynlaps turns a product brief into a sequence of tasks. Review the plan, then follow the work from requirements to interface design to code. Each agent can use a different model and build on the previous reply.

[Try it locally](#run-locally) · [Follow a request](#how-a-request-runs) · [Run the tests](#verification) · [Review data handling](#credentials-and-data)

## Example workflow

Attach a file called `brief.md` containing **Flag duplicate check-ins.** Choose **Auto Router** and send this prompt.

> Design a check-in form and implement it in React.

Here is how the built-in rules handle that request. The model planner can propose a different sequence.

| Step | Agent | What to look for |
| --- | --- | --- |
| 1 | Research | Identify the duplicate check-in rule in the attached brief. |
| 2 | Designer | Show how the form should respond when someone has already checked in. |
| 3 | Coder | Implement the form with that state in React. |

Remove the attachment and the rules go straight to design and code. Choose **Designer** explicitly to keep the task with one specialist. The [planning tests](test/planning-flow.test.ts) cover all three paths without sending a request to a model.

## Run locally

Recommended setup is Node.js 22.19+ and npm. On Windows, choose a checkout path without `#` characters so Vitest can resolve the project files.

```bash
git clone https://github.com/sumithharshan/fynlaps-genesic-multi-agent-studio.git
cd fynlaps-genesic-multi-agent-studio
npm ci
npm run dev -- --hostname 127.0.0.1
```

1. Open [Settings](http://127.0.0.1:3000/settings) on a trusted computer. Read [Credentials and data](#credentials-and-data) before adding a key.
2. Enable one provider, enter a dedicated key, and select a model available to your account. Test the connection and save the settings.
3. Open [Chat](http://127.0.0.1:3000/chat). Try the example above or choose a specific agent for a single task.

**Supported providers**

OpenAI · Anthropic Claude · Google Gemini · xAI Grok · NVIDIA NIM · DeepSeek

Model availability depends on your provider account. One provider is enough to get started. To inspect the planning logic without an account, skip provider setup and run the tests below.

## How a request runs

```mermaid
flowchart TD
    A[Prompt and optional files] --> B{Does the task need a team?}
    B -->|No| C[Single specialist]
    B -->|Yes| D[Request a plan]
    D -->|Valid steps| E[Review agent steps]
    D -->|Unusable plan| F[Build a plan from rules]
    F --> E
    E -->|Cancel| G[Stop]
    E -->|Run plan| H[Run specialists in sequence]
    C --> I[Conversation]
    H --> I
```

- **Planning.** Auto Router can ask a model to break a task into steps. The parser filters unsupported roles and prevents the planner from assigning work to itself. If no usable plan remains, the app can build one from rules.
- **Handoffs.** Research, Designer, Coder, and Writer can use different models. Each specialist receives the earlier output as conversation context. The progress view shows which step is running.
- **Context.** The app extracts text from documents, accepts screenshots, and trims older messages against an estimated token budget. The estimate is a guide, so a large individual request can still exceed a model's limit.

**Review happens after planning.** A provider may charge for the initial planning request. Canceling at the review screen stops the specialist calls. A multi-step task may use several providers.

## Code guide

The studio uses the Next.js App Router, React, TypeScript, and Tailwind CSS. Start with the orchestration rules to trace a request without calling a provider.

| Question | Implementation |
| --- | --- |
| When does a task need multiple agents? | [Orchestration rules](lib/orchestrator.ts) · [Planning endpoint](app/api/orchestrate/plan/route.ts) |
| How does each role get a model? | [Role routing](lib/agent-routing.ts) · [Agent defaults](lib/agent-registry.ts) |
| Where do I change instructions? | [Planner](app/planner.agent.md) · [Designer](app/designer.agent.md) · [Coder](app/coder.agent.md) |
| How are files and long threads handled? | [File extraction](lib/file-utils.ts) · [Context budget](lib/context-budget.ts) |
| What calls the providers? | [Chat endpoint](app/api/chat/route.ts) · [Provider adapter](lib/pi-ai-adapter.ts) · [Image generation](app/api/generate-image/route.ts) |
| Where can I follow a run? | [Chat window](components/ChatWindow.tsx) · [Progress view](components/OrchestrationFlow.tsx) |

## Verification

Run these checks from the repository root. The Vitest suite runs without provider credentials.

```bash
npm test -- --run test/planning-flow.test.ts
npm test -- --run
npx tsc --noEmit
npm run build
```

The [test suite](test/) checks planning, routing, context budgeting, model selection, image-generation helpers, and key-encryption utilities. A passing suite does not verify live provider access or the quality of model responses. Lint runs separately. With the current dependency versions, `npm run lint` can stop while resolving `eslint-config-next/core-web-vitals` in [the ESLint configuration](eslint.config.mjs).

## Credentials and data

> [!WARNING]
> Keep the development server on loopback. In development, [the keys endpoint](app/api/keys/route.ts) can return full provider credentials to the browser, including keys resolved from the server environment. Do not expose it through a public tunnel or a shared network.

- **Browser storage.** [Chats and settings](lib/storage.ts) can persist in local storage, including provider keys. Use a trusted browser profile and a dedicated key with spending limits where available.
- **Local configuration.** For file-based setup, copy [the blank template](api-keys.example.md) to `api-keys.local.md` locally. The [key resolver](lib/server-api-keys.ts) checks an explicit request key, then the local file, then the environment. Keep real values out of tracked files, logs, screenshots, and issues.
- **Attachments.** Treat prompts, extracted file contents, images, and earlier replies as data that may reach a configured provider. Use synthetic or approved material for demos.

### Before hosting a shared instance

Production mode masks key values and disables writing the local key file through the API. Optional [Supabase page authentication](lib/supabase/middleware.ts) covers the chat and settings pages. Protect the API routes independently and enforce per-user request and spending limits before supplying shared server credentials.

For Cloudflare Workers, review [the OpenNext configuration](wrangler.jsonc) and [the Workers CI build script](scripts/workers-ci-build.mjs). Use `npm run build:cf` to build the Workers bundle or `npm run preview` to preview it locally.

---

Built by [Sumith Harshan](https://github.com/sumithharshan). When reporting a routing issue, include a sanitized prompt, the selected agent, and the expected and actual step order.
