"use client";

import Image from "next/image";

import { ChatMessage as ChatMessageType } from "@/lib/types";
import { BRAND } from "@/lib/brand";
import MarkdownRenderer from "./MarkdownRenderer";
import ProviderBadge from "./ProviderBadge";

export default function ChatMessage({ message, isStreaming, onEdit, onRegenerate }: {
  message: ChatMessageType;
  isStreaming?: boolean;
  onEdit?: (message: ChatMessageType) => void;
  onRegenerate?: () => void;
}) {
  const isUser = message.role === "user";

  async function copy() {
    await navigator.clipboard.writeText(message.content);
  }

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[92%] overflow-visible rounded-2xl p-4 sm:max-w-[84%] sm:p-5 ${
          isUser
            ? "border border-indigo-500/20 bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-[0_18px_40px_-26px_rgba(15,23,42,0.9)]"
            : "panel-surface"
        }`}
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${isUser ? "text-indigo-200" : "text-slate-400"}`}>{isUser ? "You" : BRAND.aiAssistantName}</span>
            {!isUser && message.agent ? <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] capitalize text-slate-600">{message.agent}</span> : null}
            {!isUser && message.provider ? <ProviderBadge provider={message.provider} model={message.model} /> : null}
            {message.stopped ? <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-700">Stopped</span> : null}
          </div>
          <div className="flex shrink-0 gap-2">
            {isUser && onEdit ? <button onClick={() => onEdit(message)} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-slate-300 transition hover:bg-white/10 hover:text-white">Edit</button> : null}
            {!isUser && onRegenerate ? <button onClick={onRegenerate} className="btn-ghost rounded-md px-2.5 py-1 text-[11px]">Regenerate</button> : null}
            <button onClick={copy} className={isUser ? "rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-slate-300 transition hover:bg-white/10 hover:text-white" : "btn-ghost rounded-lg px-2.5 py-1 text-[10px]"}>Copy</button>
          </div>
        </div>

        {message.files?.length ? (
          <div className={`mb-3 flex flex-wrap gap-2 ${isUser ? "" : ""}`}>
            {message.files.map((file) => (
              <div key={file.id} className="overflow-hidden rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
                {file.dataUrl ? (
                  <Image unoptimized width={0} height={0} style={isUser ? undefined : { width: "auto", height: "auto" }}
                    src={file.dataUrl}
                    alt={file.name}
                    className={`mb-2 rounded-md object-cover ${isUser ? "h-32 w-44" : "max-h-80 max-w-full"}`}
                  />
                ) : null}
                <div className="max-w-[220px] truncate">{file.name}</div>
              </div>
            ))}
          </div>
        ) : null}

        {isUser ? (
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-100">{message.content}</p>
        ) : message.content ? (
          <MarkdownRenderer content={message.content} typing={isStreaming} />
        ) : isStreaming ? (
          <div className="flex items-center gap-1 py-2 text-slate-400">
            <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-.2s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-.1s]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
