"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AgentType, ProviderId, ReasoningEffort, UploadedContextFile } from "@/lib/types";
import { parseClipboardItems, parseFiles } from "@/lib/file-utils";
import type { ChatModelOption } from "@/lib/chat-models";
import { modelById, PROVIDER_DOT_COLORS } from "@/lib/model-registry";
import FileUploader, { FileAttachmentList } from "./FileUploader";

const EFFORT_OPTIONS: { id: ReasoningEffort; label: string; hint: string }[] = [
  { id: "off", label: "Off", hint: "No extended thinking" },
  { id: "minimal", label: "Minimal", hint: "Fastest, least deliberate" },
  { id: "low", label: "Low", hint: "Light reasoning pass" },
  { id: "medium", label: "Medium", hint: "Balanced speed and depth" },
  { id: "high", label: "High", hint: "Slower, more thorough" },
  { id: "xhigh", label: "Extra high", hint: "Maximum deliberation" },
];

const AGENTS: { id: AgentType; label: string; hint: string; icon: string }[] = [
  { id: "auto", label: "Auto", hint: "Route by intent", icon: "M12 3v3m0 12v3m9-9h-3M6 12H3m14.5-6.5l-2.1 2.1M8.6 15.4l-2.1 2.1m0-11l2.1 2.1m6.8 6.8l2.1 2.1" },
  { id: "research", label: "Research", hint: "Deep analysis", icon: "M10.5 3a7.5 7.5 0 105.15 13.15l4.6 4.6M10.5 3a7.5 7.5 0 017.5 7.5" },
  { id: "code", label: "Code", hint: "Programming focus", icon: "M8 6l-5 6 5 6m8-12l5 6-5 6" },
  { id: "writer", label: "Writer", hint: "Polished prose", icon: "M4 20h4l11-11a2.1 2.1 0 00-3-3L5 17v3z" },
];

const PROMPT_GROUPS = [
  {
    label: "Clarity",
    chip: "bg-blue-50 text-blue-700",
    prompts: ["Summarize this clearly", "Explain step by step", "Rewrite professionally"],
  },
  {
    label: "Build",
    chip: "bg-violet-50 text-violet-700",
    prompts: ["Generate code", "Find issues and improvements", "Create a clean plan"],
  },
  {
    label: "Structure",
    chip: "bg-emerald-50 text-emerald-700",
    prompts: ["Extract data as table", "Compare options"],
  },
];

export type ChatInputHandle = {
  setDraft: (content: string, files?: UploadedContextFile[]) => void;
  focus: () => void;
};

export type ChatInputMode = "chat" | "image";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="none"
      className={`shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
    >
      <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0 text-blue-600">
      <path d="M3 7.2l2.6 2.6L11 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ChatInput = forwardRef<
  ChatInputHandle,
  {
    onSend: (content: string, agent: AgentType, files: UploadedContextFile[], provider: ProviderId, mode: ChatInputMode) => void;
    disabled?: boolean;
    isGenerating?: boolean;
    onStop?: () => void;
    modelOptions: ChatModelOption[];
    selectedProvider: ProviderId;
    onProviderChange: (provider: ProviderId) => void;
    imageGenEnabled?: boolean;
    reasoningEffort: ReasoningEffort;
    onReasoningEffortChange: (effort: ReasoningEffort) => void;
  }
>(({ onSend, disabled, isGenerating, onStop, modelOptions, selectedProvider, onProviderChange, imageGenEnabled, reasoningEffort, onReasoningEffortChange }, ref) => {
  const [content, setContent] = useState("");
  const [agent, setAgent] = useState<AgentType>("auto");
  const [mode, setMode] = useState<ChatInputMode>("chat");
  const [files, setFiles] = useState<UploadedContextFile[]>([]);
  const [status, setStatus] = useState("");
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [effortMenuOpen, setEffortMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const promptsRef = useRef<HTMLDivElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const effortMenuRef = useRef<HTMLDivElement | null>(null);

  const activeModel = modelOptions.find((item) => item.id === selectedProvider) ?? modelOptions[0];
  const activeEffort = EFFORT_OPTIONS.find((item) => item.id === reasoningEffort) ?? EFFORT_OPTIONS[3];
  const canSend = Boolean(content.trim() || files.length);
  const fileWarning = files.find((file) => file.warning)?.warning;
  // Auto Router can land on any provider, so keep the effort control available;
  // for an explicit provider, only show it when that model actually supports reasoning.
  const supportsReasoning =
    selectedProvider === "auto" ||
    (activeModel?.provider && activeModel?.model
      ? Boolean(modelById(activeModel.provider, activeModel.model)?.capabilities.includes("reasoning"))
      : false);

  useImperativeHandle(ref, () => ({
    setDraft(nextContent, nextFiles = []) {
      setContent(nextContent);
      setFiles(nextFiles);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    focus() {
      textareaRef.current?.focus();
    },
  }));

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [content]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!promptsRef.current?.contains(target)) setPromptsOpen(false);
      if (!modelMenuRef.current?.contains(target)) setModelMenuOpen(false);
      if (!effortMenuRef.current?.contains(target)) setEffortMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function submit() {
    if (!canSend) return;
    onSend(
      content.trim() || (mode === "image" ? "Generate an image" : "Please analyze the attached files."),
      agent,
      files,
      selectedProvider,
      mode
    );
    setContent("");
    setFiles([]);
    setStatus("");
    setPromptsOpen(false);
  }

  function applyPreset(preset: string) {
    setContent((current) => (current ? `${current.trim()}\n\n${preset}` : preset));
    setPromptsOpen(false);
    textareaRef.current?.focus();
  }

  function clearDraft() {
    setContent("");
    setFiles([]);
    setStatus("");
    textareaRef.current?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
    if (event.key === "Escape") {
      setPromptsOpen(false);
      setModelMenuOpen(false);
      setEffortMenuOpen(false);
    }
  }

  async function onPaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const hasFile = Array.from(event.clipboardData.items).some((item) => item.kind === "file");
    if (!hasFile) return;
    event.preventDefault();
    const parsed = await parseClipboardItems(event.clipboardData.items);
    setFiles((current) => [...current, ...parsed]);
    setStatus(`${parsed.length} pasted image${parsed.length > 1 ? "s" : ""} added.`);
    window.setTimeout(() => setStatus(""), 2500);
  }

  async function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const parsed = await parseFiles(event.dataTransfer.files);
    if (parsed.length) {
      setFiles((current) => [...current, ...parsed]);
      setStatus(`${parsed.length} file${parsed.length > 1 ? "s" : ""} attached.`);
      window.setTimeout(() => setStatus(""), 2500);
    }
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={onDrop}
      className={`composer-surface relative rounded-[5px] transition ${
        isDragging ? "drag-overlay ring-2 ring-blue-400/50" : ""
      }`}
    >
      {/* Absolutely positioned relative to the outer card, so it must stay outside
          the overflow-hidden wrapper below (which only spans the top section) or
          it would get clipped to that smaller box instead of the full card. */}
      {isDragging ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[5px] bg-blue-50/85 backdrop-blur-[1px]">
          <p className="rounded-full border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm">
            Drop files to attach
          </p>
        </div>
      ) : null}

      {/* overflow-hidden + rounded-t-xl here (not on the outer card) so the status
          bar's square corners get clipped to the card's curve, without clipping the
          model/effort/prompts popovers rendered later, which need to escape the card. */}
      <div className="overflow-hidden rounded-t-[5px]">
        {(status || fileWarning) ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            {status || fileWarning}
          </div>
        ) : null}

        <FileAttachmentList files={files} setFiles={setFiles} />
      </div>

      <div className="px-5 pt-4">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          rows={2}
          placeholder={mode === "image" ? "Describe the image to generate… attach a reference image to edit/variate" : "Ask anything… paste images with Ctrl+V, or drop files here"}
          className="chat-composer-input max-h-[220px] min-h-[68px] w-full resize-none border-0 bg-transparent text-[15px] leading-7 text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>

      {/* Unified toolbar with independent wrapping groups so controls never clip. */}
      <div className="flex flex-col gap-2 border-t border-slate-100 px-3.5 pb-3.5 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <FileUploader files={files} setFiles={setFiles} compact />

        {mode === "chat" ? (
          <div className="relative" ref={promptsRef}>
            <button
              type="button"
              onClick={() => setPromptsOpen((open) => !open)}
              className={`flex h-8 w-8 items-center justify-center rounded-[5px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 ${
                promptsOpen ? "bg-slate-100 text-slate-900" : ""
              }`}
              title="Quick prompts"
              aria-expanded={promptsOpen}
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden>
                <path d="M4 7h7m-7 5h11m-11 5h7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>

            {promptsOpen ? (
              <div className="absolute bottom-[calc(100%+10px)] left-0 z-50 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-glow">
                <p className="mb-3 px-1 text-[11px] font-medium uppercase tracking-[0.2em] text-slate-500">
                  Quick prompts
                </p>
                <div className="space-y-3">
                  {PROMPT_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className={`mb-1.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${group.chip}`}>{group.label}</p>
                      <div className="flex flex-col gap-1">
                        {group.prompts.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => applyPreset(preset)}
                            className="rounded-md px-3 py-2 text-left text-xs leading-5 text-slate-700 transition hover:bg-slate-100"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden />

        {imageGenEnabled ? (
          <div className="inline-flex items-center rounded-[5px] bg-slate-100 p-0.5" role="tablist" aria-label="Chat mode">
            {([
              { id: "chat" as const, label: "Chat" },
              { id: "image" as const, label: "Image" },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                onClick={() => setMode(item.id)}
                className={`h-7 rounded-[4px] px-3 text-xs font-semibold transition ${
                  mode === item.id ? "bg-slate-900 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {mode === "chat" ? (
          <div className="inline-flex items-center gap-0.5 rounded-[5px] bg-slate-100 p-0.5" role="tablist" aria-label="Agent mode">
            {AGENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={agent === item.id}
                title={item.hint}
                onClick={() => setAgent(item.id)}
                className={`flex h-7 items-center gap-1 rounded-[4px] px-2.5 text-xs font-semibold transition sm:px-3 ${
                  agent === item.id ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 shrink-0" aria-hidden>
                  <path d={item.icon} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            ))}
          </div>
        ) : null}

        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:ml-auto">
          {mode === "chat" ? (
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((open) => !open)}
                disabled={disabled || isGenerating}
                title={activeModel?.detail}
                className="flex h-8 items-center gap-1.5 rounded-[5px] border border-slate-200 bg-white pl-2 pr-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                aria-expanded={modelMenuOpen}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: PROVIDER_DOT_COLORS[selectedProvider] }}
                  aria-hidden
                />
                <span className="max-w-[8rem] truncate sm:max-w-[11rem]">{activeModel?.label ?? "Select model"}</span>
                <Chevron open={modelMenuOpen} />
              </button>

              {modelMenuOpen ? (
                <div className="absolute bottom-[calc(100%+10px)] right-0 z-50 max-h-80 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-glow thin-scrollbar-light">
                  {modelOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      disabled={option.disabled}
                      onClick={() => {
                        onProviderChange(option.id);
                        setModelMenuOpen(false);
                      }}
                      title={option.detail}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: PROVIDER_DOT_COLORS[option.id] }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">{option.label}</span>
                        <span className="block truncate text-[11px] text-slate-400">{option.detail}</span>
                      </span>
                      {option.id === selectedProvider ? <Check /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <span className="inline-flex h-8 items-center rounded-full border border-violet-200 bg-violet-50 px-3 text-[11px] font-medium text-violet-700">
              Gemini image · tier from Settings
            </span>
          )}

          {mode === "chat" && supportsReasoning ? (
            <div className="relative" ref={effortMenuRef}>
              <button
                type="button"
                onClick={() => setEffortMenuOpen((open) => !open)}
                disabled={disabled || isGenerating}
                title="Reasoning effort for models that support extended thinking"
                className="flex h-8 items-center gap-1.5 rounded-[5px] border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                aria-expanded={effortMenuOpen}
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden>
                  <path d="M12 2v4m0 12v4m10-10h-4M6 12H2m15.07-7.07l-2.83 2.83M9.76 14.24l-2.83 2.83m0-11.31l2.83 2.83m7.31 7.31l-2.83-2.83" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                {activeEffort.label}
                <Chevron open={effortMenuOpen} />
              </button>

              {effortMenuOpen ? (
                <div className="absolute bottom-[calc(100%+10px)] right-0 z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-glow">
                  {EFFORT_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        onReasoningEffortChange(option.id);
                        setEffortMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">{option.label}</span>
                        <span className="block truncate text-[11px] text-slate-400">{option.hint}</span>
                      </span>
                      {option.id === reasoningEffort ? <Check /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {canSend && !isGenerating ? (
            <button
              type="button"
              onClick={clearDraft}
              className="btn-ghost hidden h-8 items-center rounded-[5px] px-3 text-xs sm:inline-flex"
              title="Clear message"
            >
              Clear
            </button>
          ) : null}

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
              title="Stop generating"
            >
              <span className="h-2.5 w-2.5 animate-pulse rounded-sm bg-rose-500" />
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled || !canSend}
              onClick={submit}
              title={mode === "image" ? "Generate" : "Send"}
              className="btn-primary flex h-10 w-10 items-center justify-center rounded-[5px] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden>
                <path d="M12 19V5m0 0l-6 6m6-6l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

ChatInput.displayName = "ChatInput";
export default ChatInput;
