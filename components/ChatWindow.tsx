"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AgentType, ChatMessage as ChatMessageType, ChatSession, ProviderId, UploadedContextFile } from "@/lib/types";
import { activeInstruction, createEmptyChat, getActiveChatId, loadChats, loadSettings, saveChats, selectedModel, setActiveChatId, titleFromMessage, uid } from "@/lib/storage";
import { hydrateSettingsWithServerKeys } from "@/lib/settings-keys";
import { hydrateSettingsWithAgentPrompts } from "@/lib/settings-prompts";
import { chatModelOptions, normalizeChatModelChoice } from "@/lib/chat-models";
import { imageModelLabel, resolveImageModel } from "@/lib/image-generation";
import { OrchestrationAgent } from "@/lib/agent-registry";
import { planFromSteps, buildRuleBasedPlan, taskNeedsTeamOrchestration } from "@/lib/orchestrator";
import type { PlanStep } from "@/lib/orchestrator";
import { fileTextContext } from "@/lib/file-utils";
import type { AppSettings, ChatRequestMessage } from "@/lib/types";
import { DEFAULT_CONTEXT_TOKEN_BUDGET, trimMessagesForContext } from "@/lib/context-budget";
import { BRAND } from "@/lib/brand";
import AppShell from "./AppShell";
import Sidebar from "./Sidebar";
import TopNav from "./TopNav";
import ChatInput, { ChatInputHandle, ChatInputMode } from "./ChatInput";
import ChatMessageView from "./ChatMessage";
import OrchestrationFlow from "./OrchestrationFlow";
import PlanPreviewModal from "./PlanPreviewModal";
import type { CollabEvent } from "./AgentCollaboration";

type PendingRun = {
  plan: PlanStep[];
  chatId: string;
  latestSettings: AppSettings;
  apiMessages: ChatRequestMessage[];
};

export default function ChatWindow() {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [settings, setSettings] = useState(loadSettings());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const isUserScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastPromptRef = useRef<{ content: string; files: UploadedContextFile[]; agent: AgentType; provider: ProviderId } | null>(null);
  const inputRef = useRef<ChatInputHandle | null>(null);
  const [collabEvents, setCollabEvents] = useState<CollabEvent[]>([]);
  const [pendingPlan, setPendingPlan] = useState<PendingRun | null>(null);
  const [contextTokens, setContextTokens] = useState(0);
  const [contextTrimmed, setContextTrimmed] = useState(0);
  const [chatProvider, setChatProvider] = useState<ProviderId>(() => normalizeChatModelChoice(loadSettings(), loadSettings().activeProvider));

  const activeChat = chats.find((chat) => chat.id === activeId);
  const modelOptions = useMemo(() => chatModelOptions(settings), [settings]);
  const activeProvider = chatProvider;
  const activeModel = useMemo(() => {
    if (chatProvider === "auto") return "Smart routing";
    return selectedModel(settings, chatProvider);
  }, [chatProvider, settings]);
  const instructionsActive = Boolean(activeInstruction(settings));

  useEffect(() => {
    (async () => {
      const withKeys = await hydrateSettingsWithServerKeys(loadSettings());
      const merged = await hydrateSettingsWithAgentPrompts(withKeys);
      setSettings(merged);
      setChatProvider((current) => normalizeChatModelChoice(merged, current));
    })();
    const stored = loadChats();
    const active = getActiveChatId();
    if (stored.length) {
      setChats(stored);
      setActiveId(active && stored.some((chat) => chat.id === active) ? active : stored[0].id);
    } else {
      const chat = createEmptyChat();
      setChats([chat]);
      setActiveId(chat.id);
      saveChats([chat]);
      setActiveChatId(chat.id);
    }
  }, []);

  useEffect(() => {
    setChatProvider((current) => normalizeChatModelChoice(settings, current));
  }, [settings]);

  // Smart auto-scroll: only scroll if user is already near bottom
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || isUserScrollingRef.current) return;
    
    const nearBottom = container.scrollHeight - (container.scrollTop + container.clientHeight) < 120;
    if (nearBottom) {
      setTimeout(() => {
        container.scrollTop = container.scrollHeight;
      }, 0);
    }
  }, [activeChat?.messages, loading]);

  // Track when user is manually scrolling
  const handleScroll = () => {
    isUserScrollingRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isUserScrollingRef.current = false;
    }, 1500);
  };

  function commit(nextChats: ChatSession[]) {
    setChats(nextChats);
    saveChats(nextChats);
  }

  function updateChatById(chatId: string, updater: (chat: ChatSession) => ChatSession) {
    setChats((current) => {
      const next = current.map((chat) => chat.id === chatId ? updater(chat) : chat);
      saveChats(next);
      return next;
    });
  }

  function newChat() {
    const chat = createEmptyChat();
    commit([chat, ...chats]);
    setActiveId(chat.id);
    setActiveChatId(chat.id);
  }

  function selectChat(id: string) {
    setActiveId(id);
    setActiveChatId(id);
  }

  function deleteChat(id: string) {
    const next = chats.filter((chat) => chat.id !== id);
    if (!next.length) {
      const chat = createEmptyChat();
      commit([chat]);
      setActiveId(chat.id);
      return;
    }
    commit(next);
    if (activeId === id) setActiveId(next[0].id);
  }

  function buildCurrentUserPayload(content: string, files: UploadedContextFile[]) {
    const text = `${content}${fileTextContext(files)}`.trim();
    const imageFiles = files.filter((file) => file.dataUrl?.startsWith("data:image"));
    if (!imageFiles.length) return text;
    return [
      { type: "text" as const, text: text || "Please analyze the attached image." },
      ...imageFiles.map((file) => ({ type: "image_url" as const, image_url: { url: file.dataUrl! } })),
    ];
  }


  async function resolvePlan(
    latestSettings: ReturnType<typeof loadSettings>,
    content: string,
    files: UploadedContextFile[],
    apiMessages: ChatRequestMessage[],
    override: AgentType
  ): Promise<PlanStep[]> {
    if (taskNeedsTeamOrchestration(content, files, override)) {
      try {
        const response = await fetch("/api/orchestrate/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings: latestSettings, content, files, messages: apiMessages }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.ok && Array.isArray(data.steps) && data.steps.length) {
            return planFromSteps(latestSettings, apiMessages, data.steps);
          }
        }
      } catch {
        // fall through to rule-based plan
      }
    }
    return buildRuleBasedPlan(latestSettings, content, files, apiMessages, override);
  }

  async function executePlanStep(
    chatId: string,
    step: PlanStep,
    latestSettings: ReturnType<typeof loadSettings>,
    controller: AbortController,
    pushEvent: (e: CollabEvent) => void,
    previousAgent: string | null
  ): Promise<{ content: string; provider: string; model: string; agent: OrchestrationAgent } | null> {
    const { provider, model, agent } = step;
    const stepMessages = step.messages;
    const providerConfig = latestSettings.providers[provider];

    if (!providerConfig.enabled) {
      const err = `Error: ${provider} is disabled in Settings.`;
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: err, agent, provider, model, createdAt: new Date().toISOString() }],
        updatedAt: new Date().toISOString(),
      }));
      pushEvent({ id: uid("event"), agent, role: "assistant", content: err, status: "error", createdAt: new Date().toISOString(), provider, model });
      return { content: err, provider, model, agent };
    }

    if (!providerConfig.apiKey?.trim()) {
      const err = `Error: Missing ${provider} API key. Add it in Settings, api-keys.local.md, or .env.local.`;
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: err, agent, provider, model, createdAt: new Date().toISOString() }],
        updatedAt: new Date().toISOString(),
      }));
      pushEvent({ id: uid("event"), agent, role: "assistant", content: err, status: "error", createdAt: new Date().toISOString(), provider, model });
      return { content: err, provider, model, agent };
    }

    if (previousAgent && previousAgent !== agent) {
      pushEvent({ id: uid("event"), agent: previousAgent as OrchestrationAgent, role: "assistant", content: `(handoff to ${agent})`, status: "done", createdAt: new Date().toISOString() });
    }

    const assistantId = uid("msg");
    updateChatById(chatId, (chat) => ({
      ...chat,
      messages: [...chat.messages, { id: assistantId, role: "assistant", content: "", agent, provider, model, createdAt: new Date().toISOString() }],
      updatedAt: new Date().toISOString(),
    }));

    const eventId = uid("event");
    pushEvent({ id: eventId, agent, role: "assistant", content: "", status: "pending", createdAt: new Date().toISOString(), provider, model });
    setStreamingMessageId(assistantId);

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        model,
        apiKey: providerConfig.apiKey,
        messages: stepMessages,
        systemPrompt: step.systemPrompt,
        temperature: step.temperature,
        maxTokens: step.maxTokens,
        stream: step.stream,
        fallbackEnabled: step.fallbackEnabled,
        fallbackProviders: step.fallbackProviders,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const err = await response.text();
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) => message.id === assistantId ? { ...message, content: err, provider, model } : message),
        updatedAt: new Date().toISOString(),
      }));
      pushEvent({ id: eventId, agent, role: "assistant", content: err, status: "error", createdAt: new Date().toISOString(), provider, model });
      setStreamingMessageId(null);
      return { content: err, provider, model, agent };
    }
    const usedProvider = (response.headers.get("x-ai-provider") || provider) as typeof provider;
    const usedModel = response.headers.get("x-ai-model") || model;

    let full = "";
    if (latestSettings.streaming && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      setCollabEvents((prev) => prev.map((ev) => ev.id === eventId ? { ...ev, status: "streaming" } : ev));
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) {
          await reader.cancel();
          break;
        }
        full += decoder.decode(value, { stream: true });
        updateChatById(chatId, (chat) => ({
          ...chat,
          messages: chat.messages.map((message) => message.id === assistantId ? { ...message, content: full, provider: usedProvider, model: usedModel } : message),
          updatedAt: new Date().toISOString(),
        }));
        setCollabEvents((prev) => prev.map((ev) => ev.id === eventId ? { ...ev, content: full, provider: usedProvider, model: usedModel } : ev));
      }
      setCollabEvents((prev) => prev.map((ev) => ev.id === eventId ? { ...ev, status: "done" } : ev));
    } else {
      const data = await response.json();
      full = data.content || "No response received.";
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) => message.id === assistantId ? { ...message, content: full, provider: usedProvider, model: usedModel } : message),
        updatedAt: new Date().toISOString(),
      }));
      setCollabEvents((prev) => prev.map((ev) => ev.id === eventId ? { ...ev, content: full, provider: usedProvider, model: usedModel, status: "done" } : ev));
    }

    setStreamingMessageId(null);
    return { content: full, provider: usedProvider, model: usedModel, agent };
  }

  async function runPlan(
    plan: PlanStep[],
    chatId: string,
    latestSettings: AppSettings,
    apiMessages: ChatRequestMessage[],
    controller: AbortController
  ) {
    function pushEvent(e: CollabEvent) {
      setCollabEvents((prev) => [...prev, e]);
    }

    let workingMessages = apiMessages;
    let previousAgent: string | null = null;

    for (const step of plan) {
      const stepWithMessages = { ...step, messages: workingMessages };
      const result = await executePlanStep(chatId, stepWithMessages, latestSettings, controller, pushEvent, previousAgent);
      if (!result) continue;
      workingMessages = [...workingMessages, { role: "assistant", content: result.content }];
      previousAgent = result.agent;
    }
  }

  async function sendImageMessage(
    content: string,
    files: UploadedContextFile[],
    latestSettings: AppSettings,
    chatId: string,
    controller: AbortController
  ) {
    if (!latestSettings.imageGeneration.enabled) {
      const err = "Image generation is disabled. Enable it in Settings → Image generation.";
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: err, provider: "gemini", createdAt: new Date().toISOString() }],
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    const geminiKey = latestSettings.providers.gemini.apiKey?.trim();
    if (!geminiKey) {
      const err = "Missing Gemini API key. Add GEMINI_API_KEY in Settings for image generation.";
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: err, provider: "gemini", createdAt: new Date().toISOString() }],
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    const modelId = resolveImageModel(latestSettings.imageGeneration);
    const assistantId = uid("msg");
    updateChatById(chatId, (chat) => ({
      ...chat,
      messages: [...chat.messages, { id: assistantId, role: "assistant", content: "Generating image…", provider: "gemini", model: modelId, createdAt: new Date().toISOString() }],
      updatedAt: new Date().toISOString(),
    }));
    setStreamingMessageId(assistantId);

    const referenceDataUrl = files.find((file) => file.dataUrl?.startsWith("data:image"))?.dataUrl;

    try {
      const response = await fetch("/api/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: content,
          apiKey: geminiKey,
          imageGeneration: latestSettings.imageGeneration,
          referenceDataUrl,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const err = await response.text();
        updateChatById(chatId, (chat) => ({
          ...chat,
          messages: chat.messages.map((message) => message.id === assistantId ? { ...message, content: err } : message),
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      const data = await response.json() as {
        images?: Array<{ mimeType: string; dataUrl: string }>;
        text?: string;
        model?: string;
        modelLabel?: string;
        tier?: string;
      };

      const generatedFiles: UploadedContextFile[] = (data.images || []).map((image, index) => ({
        id: uid("img"),
        name: `generated-${index + 1}.${image.mimeType.split("/")[1] || "png"}`,
        type: image.mimeType,
        size: 0,
        dataUrl: image.dataUrl,
      }));

      const caption = [
        data.text,
        `Generated with **${data.modelLabel || imageModelLabel(modelId)}** (${data.tier || latestSettings.imageGeneration.accountTier} tier).`,
      ].filter(Boolean).join("\n\n");

      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) =>
          message.id === assistantId
            ? { ...message, content: caption, model: data.model || modelId, files: generatedFiles }
            : message
        ),
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      const message = error instanceof Error ? error.message : "Image generation failed.";
      updateChatById(chatId, (chat) => ({
        ...chat,
        messages: chat.messages.map((item) => item.id === assistantId ? { ...item, content: `Error: ${message}` } : item),
        updatedAt: new Date().toISOString(),
      }));
    } finally {
      setStreamingMessageId(null);
    }
  }

  async function sendMessage(
    content: string,
    override: AgentType,
    files: UploadedContextFile[],
    providerChoice: ProviderId = chatProvider,
    mode: ChatInputMode = "chat",
    seedMessages?: ChatMessageType[]
  ) {
    let latestSettings = await hydrateSettingsWithServerKeys(loadSettings());
    latestSettings = await hydrateSettingsWithAgentPrompts(latestSettings, { persist: false });
    setSettings(latestSettings);
    setChatProvider(normalizeChatModelChoice(latestSettings, providerChoice));
    if (!activeChat) return;

    const effectiveProvider = normalizeChatModelChoice(latestSettings, providerChoice);
    const effectiveSettings: AppSettings =
      effectiveProvider === "auto"
        ? latestSettings
        : { ...latestSettings, activeProvider: effectiveProvider };

    const chatId = activeChat.id;
    const previousMessages = seedMessages ?? activeChat.messages;
    const now = new Date().toISOString();
    const userMessage: ChatMessageType = { id: uid("msg"), role: "user", content, files, createdAt: now };

    lastPromptRef.current = { content, files, agent: override, provider: effectiveProvider };

    updateChatById(chatId, (chat) => ({
      ...chat,
      title: chat.messages.length ? chat.title : titleFromMessage(content || files[0]?.name || "New chat"),
      messages: seedMessages ? [...seedMessages, userMessage] : [...chat.messages, userMessage],
      updatedAt: now,
    }));

    setLoading(true);
    setCollabEvents([]);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      if (mode === "image") {
        await sendImageMessage(content, files, latestSettings, chatId, controller);
        return;
      }

      const apiMessages: ChatRequestMessage[] = [
        ...previousMessages.filter((message) => message.role === "user" || message.role === "assistant").map((message) => ({ role: message.role as "user" | "assistant", content: message.content })),
        { role: "user", content: buildCurrentUserPayload(content, files) },
      ];

      const { messages: trimmedMessages, trimmed, tokens } = trimMessagesForContext(apiMessages, DEFAULT_CONTEXT_TOKEN_BUDGET);
      setContextTokens(tokens);
      setContextTrimmed(trimmed);

      const explicitProvider = effectiveProvider !== "auto";
      const plan = explicitProvider || override !== "auto"
        ? buildRuleBasedPlan(effectiveSettings, content, files, trimmedMessages, override)
        : await resolvePlan(effectiveSettings, content, files, trimmedMessages, override);

      if (plan.length > 1 && !explicitProvider && taskNeedsTeamOrchestration(content, files, override)) {
        setPendingPlan({ plan, chatId, latestSettings: effectiveSettings, apiMessages: trimmedMessages });
        setLoading(false);
        return;
      }

      await runPlan(plan, chatId, effectiveSettings, trimmedMessages, controller);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      const message = error instanceof Error ? error.message : "Something went wrong.";
      updateChatById(chatId, (chat) => ({ ...chat, messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: `Error: ${message}`, createdAt: new Date().toISOString() }], updatedAt: new Date().toISOString() }));
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
      setStreamingMessageId(null);
    }
  }

  function cancelPendingPlan() {
    setPendingPlan(null);
    setLoading(false);
  }

  async function confirmPendingPlan() {
    if (!pendingPlan) return;
    const pending = pendingPlan;
    setPendingPlan(null);
    setLoading(true);
    setCollabEvents([]);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      await runPlan(pending.plan, pending.chatId, pending.latestSettings, pending.apiMessages, controller);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      const message = error instanceof Error ? error.message : "Something went wrong.";
      updateChatById(pending.chatId, (chat) => ({
        ...chat,
        messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: `Error: ${message}`, createdAt: new Date().toISOString() }],
        updatedAt: new Date().toISOString(),
      }));
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
      setStreamingMessageId(null);
    }
  }

  function stopGeneration() {
    abortControllerRef.current?.abort();
    if (streamingMessageId) {
      updateChatById(activeId, (chat) => ({ ...chat, messages: chat.messages.map((message) => message.id === streamingMessageId ? { ...message, stopped: true } : message) }));
    }
    if (lastPromptRef.current) inputRef.current?.setDraft(lastPromptRef.current.content, lastPromptRef.current.files);
  }

  function editUserMessage(message: ChatMessageType) {
    if (!activeChat) return;
    const index = activeChat.messages.findIndex((item) => item.id === message.id);
    if (index < 0) return;
    updateChatById(activeChat.id, (chat) => ({ ...chat, messages: chat.messages.slice(0, index), updatedAt: new Date().toISOString() }));
    inputRef.current?.setDraft(message.content, message.files || []);
  }

  function regenerate() {
    if (!activeChat) return;
    const lastUserIndex = [...activeChat.messages].map((m, i) => ({ m, i })).reverse().find((item) => item.m.role === "user")?.i;
    if (lastUserIndex === undefined) return;
    const lastUser = activeChat.messages[lastUserIndex];
    const seed = activeChat.messages.slice(0, lastUserIndex);
    updateChatById(activeChat.id, (chat) => ({ ...chat, messages: seed, updatedAt: new Date().toISOString() }));
    sendMessage(lastUser.content, "auto", lastUser.files || [], chatProvider, "chat", seed);
  }

  function clearActiveChat() {
    if (!activeChat) return;
    updateChatById(activeChat.id, (chat) => ({ ...chat, messages: [], title: "New chat", updatedAt: new Date().toISOString() }));
  }

  function exportChat() {
    if (!activeChat) return;
    const text = activeChat.messages.map((message) => `${message.role.toUpperCase()}${message.provider ? ` [${message.provider} ${message.model || ""}]` : ""}:\n${message.content}\n`).join("\n---\n\n");
    const blob = new Blob([text], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeChat.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "chat"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell>
      <div className="relative z-10 flex min-h-screen">
        <Sidebar
          chats={chats}
          activeId={activeId}
          onNew={newChat}
          onSelect={selectChat}
          onDelete={deleteChat}
          mobileOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <section className="relative flex h-screen min-h-0 min-w-0 flex-1 flex-col">
          <TopNav
            provider={activeProvider}
            model={activeModel}
            instructionsActive={instructionsActive}
            fallback={settings.fallbackEnabled}
            contextTokens={contextTokens}
            contextBudget={DEFAULT_CONTEXT_TOKEN_BUDGET}
            contextTrimmed={contextTrimmed}
            onExport={exportChat}
            onClear={clearActiveChat}
            onMenuClick={() => setSidebarOpen(true)}
          />
          <PlanPreviewModal
            plan={pendingPlan?.plan || []}
            open={Boolean(pendingPlan)}
            onConfirm={confirmPendingPlan}
            onCancel={cancelPendingPlan}
          />
          <div className="flex flex-col min-h-0 flex-1 w-full">
            <div className="flex-shrink-0 mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 border-b border-white/5">
              <OrchestrationFlow events={collabEvents} />
            </div>

            <div ref={messagesContainerRef} onScroll={handleScroll} className="thin-scrollbar flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 flex flex-col gap-5">
                {activeChat?.messages.length ? (
                  activeChat.messages.map((message) => (
                    <ChatMessageView
                      key={message.id}
                      message={message}
                      isStreaming={message.id === streamingMessageId}
                      onEdit={editUserMessage}
                      onRegenerate={message.role === "assistant" ? regenerate : undefined}
                    />
                  ))
                ) : (
                  <div className="panel-surface my-auto rounded-[2rem] p-8 text-center shadow-glow sm:p-10">
                    <p className="text-xs font-medium uppercase tracking-[0.32em] text-blue-300">{BRAND.productName}</p>
                    <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                      One workspace for {BRAND.aiAssistantName}
                    </h1>
                    <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-400">
                      {BRAND.tagline} Route across OpenAI, Claude, Gemini, Grok, and NVIDIA with planner, coder, and designer agents.
                    </p>
                    <div className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-3">
                      {[
                        ["Auto routing", "Pick the best provider per message"],
                        ["File context", "PDFs, images, and pasted screenshots"],
                        ["Local settings", "API keys stay in your browser"],
                      ].map(([title, detail]) => (
                        <div key={title} className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
                          <p className="text-sm font-semibold text-slate-100">{title}</p>
                          <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="relative z-20 mx-auto w-full max-w-6xl shrink-0 border-t border-white/8 bg-[#060a12]/92 px-4 pb-4 pt-3 backdrop-blur-xl sm:px-6">
            <ChatInput
              ref={inputRef}
              onSend={sendMessage}
              disabled={loading}
              isGenerating={loading}
              onStop={stopGeneration}
              modelOptions={modelOptions}
              selectedProvider={chatProvider}
              onProviderChange={(provider) => setChatProvider(normalizeChatModelChoice(settings, provider))}
              imageGenEnabled={settings.imageGeneration?.enabled ?? true}
            />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
