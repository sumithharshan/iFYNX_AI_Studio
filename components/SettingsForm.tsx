"use client";

import WorkspaceShell from "./WorkspaceShell";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppSettings, ProviderId } from "@/lib/types";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, selectedModel, uid } from "@/lib/storage";
import { readKeyStatus, withKeyStatus } from "@/lib/settings-keys";
import { hydrateSettingsWithAgentPrompts } from "@/lib/settings-prompts";
import { MODELS, PROVIDER_LABELS, modelsForProvider } from "@/lib/model-registry";
import { imageModelsForTier } from "@/lib/image-generation";
import { isModelAvailable, loadModelAvailability, saveModelAvailability } from "@/lib/model-availability";
import { providerReady } from "@/lib/agent-routing";
import { parseFiles } from "@/lib/file-utils";

type Provider = Exclude<ProviderId, "auto">;
const PROVIDERS: Provider[] = ["openai", "anthropic", "gemini", "xai", "nvidia", "deepseek", "kimi"];
const REASONING_EFFORTS: AppSettings["reasoningEffort"][] = ["off", "minimal", "low", "medium", "high", "xhigh"];

export default function SettingsForm() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<Provider>("openai");
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState("");
  const [writable, setWritable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modelAvailability, setModelAvailability] = useState(loadModelAvailability());

  useEffect(() => {
    let active = true;
    (async () => {
      const initial = await hydrateSettingsWithAgentPrompts(loadSettings());
      const data = await readKeyStatus().catch(() => null);
      if (!active) return;
      setSettings(data ? withKeyStatus(initial, data) : initial);
      setWritable(data?.writable === true);
      if (!data) setStatus("Unable to check provider keys. Refresh to retry.");
      setModelAvailability(loadModelAvailability());
    })();
    return () => { active = false; };
  }, []);

  const activeProviderSettings = settings.providers[activeTab];
  const activeModels = useMemo(() => modelsForProvider(activeTab), [activeTab]);

  function updateProvider(provider: Provider, patch: Partial<AppSettings["providers"][Provider]>) {
    setSettings((prev) => ({ ...prev, providers: { ...prev.providers, [provider]: { ...prev.providers[provider], ...patch } } }));
  }

  /** Only one provider can be enabled at a time; disabling never touches saved API keys. */
  function setProviderEnabled(provider: Provider, enabled: boolean) {
    setSettings((prev) => ({
      ...prev,
      providers: Object.fromEntries(
        PROVIDERS.map((item) => [
          item,
          { ...prev.providers[item], enabled: item === provider ? enabled : enabled ? false : prev.providers[item].enabled },
        ])
      ) as AppSettings["providers"],
    }));
  }

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const keys = Object.fromEntries(PROVIDERS.map((id) => [id, settings.providers[id].apiKey.trim()])
        .filter(([, value]) => value));
      let next = settings;
      if (Object.keys(keys).length) {
        if (!writable) throw new Error("Use server configuration for provider keys.");
        const response = await fetch("/api/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys }),
        });
        if (!response.ok) throw new Error("Could not save keys. Check your entries and try again.");
        next = withKeyStatus(settings, await response.json());
        for (const id of PROVIDERS) next.providers[id].apiKey = "";
        setShowKeys({});
        setSettings(next);
      }
      saveSettings(next);
      setStatus(Object.keys(keys).length ? "Keys saved on this computer. Preferences saved in this browser." : "Preferences saved in this browser.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    const resetSettings = withKeyStatus(DEFAULT_SETTINGS, {
      writable,
      status: Object.fromEntries(PROVIDERS.map((id) => [id, settings.providers[id].serverConfigured])),
    });
    setSettings(resetSettings);
    saveSettings(resetSettings);
    setStatus("Preferences reset. Server keys are unchanged.");
  }

  async function refreshKeyStatus() {
    try {
      const data = await readKeyStatus();
      setSettings((current) => withKeyStatus(current, data));
      setWritable(data.writable);
      setStatus("Provider status refreshed.");
    } catch {
      setStatus("Unable to check provider keys. Try again.");
    }
  }

  async function syncAgentPrompts() {
    setStatus("Syncing agent prompts from app/*.agent.md...");
    try {
      const merged = await hydrateSettingsWithAgentPrompts(settings, { persist: true, force: true });
      setSettings(merged);
      setStatus("Agent prompts synced from planner.agent.md, coder.agent.md, and designer.agent.md.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to sync agent prompts.");
    }
  }

  async function refreshAvailableModels(provider: Provider) {
    setStatus(`Checking models available for ${PROVIDER_LABELS[provider]}...`);
    try {
      const response = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey: settings.providers[provider].apiKey }),
      });
      if (!response.ok) throw new Error(await response.text());
      const data = await response.json();
      const list = (data.registryAvailable?.length ? data.registryAvailable : data.models) as string[];
      const next = { ...loadModelAvailability(), [provider]: list };
      saveModelAvailability(next);
      setModelAvailability(next);
      setStatus(`${PROVIDER_LABELS[provider]}: ${list.length} models available for your key.`);
    } catch (error) {
      setStatus(error instanceof Error ? `${PROVIDER_LABELS[provider]} model check failed: ${error.message}` : "Model check failed.");
    }
  }

  async function test(provider: Provider) {
    setStatus(`Testing ${PROVIDER_LABELS[provider]}...`);
    try {
      const response = await fetch("/api/test-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model: selectedModel(settings, provider), apiKey: settings.providers[provider].apiKey }),
      });
      if (!response.ok) throw new Error(await response.text());
      saveSettings(settings);
      setStatus(`${PROVIDER_LABELS[provider]} connection successful. Settings saved.`);
    } catch (error) {
      setStatus(error instanceof Error ? `${PROVIDER_LABELS[provider]} failed: ${error.message}` : `${PROVIDER_LABELS[provider]} failed.`);
    }
  }

  async function uploadInstruction(event: React.ChangeEvent<HTMLInputElement>) {
    if (!event.target.files?.length) return;
    const parsed = await parseFiles(event.target.files);
    const content = parsed.map((file) => file.text || file.warning || "").join("\n\n").slice(0, 24000);
    const fileName = parsed[0]?.name?.replace(/\.[^.]+$/, "") || "Uploaded Instructions";
    setSettings((prev) => ({
      ...prev,
      instructionProfiles: [...prev.instructionProfiles.map((item) => ({ ...item, active: false })), { id: uid("inst"), name: fileName, content, active: true }],
    }));
    event.target.value = "";
  }

  function updateInstruction(id: string, patch: Partial<AppSettings["instructionProfiles"][number]>) {
    setSettings((prev) => ({ ...prev, instructionProfiles: prev.instructionProfiles.map((profile) => profile.id === id ? { ...profile, ...patch } : profile) }));
  }

  function addInstruction() {
    setSettings((prev) => ({ ...prev, instructionProfiles: [...prev.instructionProfiles.map((item) => ({ ...item, active: false })), { id: uid("inst"), name: "New profile", content: "", active: true }] }));
  }

  function removeInstruction(id: string) {
    setSettings((prev) => ({ ...prev, instructionProfiles: prev.instructionProfiles.filter((item) => item.id !== id) }));
  }

  return (
    <WorkspaceShell
      eyebrow="Workspace controls"
      title="Settings"
      description="Configure providers, models, keys, generation behavior, instruction profiles, and specialist agent prompts from one secure workspace."
      action={<Link href="/chat" className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"><span aria-hidden>←</span> Open chat</Link>}
    >
        <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr]">
          <section className="settings-card rounded-2xl p-5 sm:p-6">
            <div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-1.5">
              {PROVIDERS.map((provider) => (
                <button key={provider} onClick={() => setActiveTab(provider)} className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${activeTab === provider ? "border-indigo-200 bg-white text-indigo-700 shadow-sm" : "border-transparent text-slate-500 hover:bg-white/70 hover:text-slate-900"}`}>{PROVIDER_LABELS[provider]}</button>
              ))}
            </div>

            <div className="space-y-5">
              <label className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm font-medium text-slate-700">
                Enable {PROVIDER_LABELS[activeTab]}
                <input type="checkbox" checked={activeProviderSettings.enabled} onChange={(event) => setProviderEnabled(activeTab, event.target.checked)} />
              </label>
              <p className="-mt-2 text-xs text-slate-500">Enabling a provider disables the others (only one is active at a time); their saved API keys are kept.</p>

              <div>
                <label htmlFor="provider-key" className="mb-2 block text-sm font-medium text-slate-600">API key {activeProviderSettings.serverConfigured && "· Configured"}</label>
                <div className="flex gap-2">
                  <input
                    id="provider-key" autoComplete="off" spellCheck={false} disabled={!writable || saving}
                    value={activeProviderSettings.apiKey}
                    onChange={(event) => updateProvider(activeTab, { apiKey: event.target.value })}
                    type={showKeys[activeTab] ? "text" : "password"}
                    placeholder={!writable ? "Managed on the server" : activeProviderSettings.serverConfigured ? "Leave blank to keep the current key" : "Enter a key to save on this computer"}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none"
                  />
                  <button disabled={!writable || !activeProviderSettings.apiKey} onClick={() => setShowKeys((prev) => ({ ...prev, [activeTab]: !prev[activeTab] }))} className="rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">{showKeys[activeTab] ? "Hide" : "Show"}</button>
                </div>
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-sm font-medium text-slate-600">Model</label>
                  <button
                    type="button"
                    onClick={() => refreshAvailableModels(activeTab)}
                    className="rounded-md border border-slate-200 px-3 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    Refresh available models
                  </button>
                </div>
                <select value={activeProviderSettings.model} onChange={(event) => updateProvider(activeTab, { model: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none">
                  {activeModels.map((model) => {
                    const available = isModelAvailable(activeTab, model.id, modelAvailability);
                    return (
                      <option key={model.id} value={model.id}>
                        {model.label}{available === false ? " (not on your account)" : available ? " ✓" : ""}
                      </option>
                    );
                  })}
                  <option value="custom">Custom model ID</option>
                </select>
                {activeProviderSettings.model === "custom" ? <input value={activeProviderSettings.customModel} onChange={(event) => updateProvider(activeTab, { customModel: event.target.value })} placeholder="Exact model ID" className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none" /> : null}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {MODELS.filter((model) => model.provider === activeTab).map((model) => (
                    <div key={model.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/40">
                      <div className="text-sm font-semibold text-slate-900">{model.label}</div>
                      <div className="mt-1 text-xs leading-5 text-slate-500">{model.description}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">{model.capabilities.map((cap) => <span key={cap} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-500">{cap}</span>)}</div>
                    </div>
                  ))}
                </div>
              </div>

              <button onClick={() => test(activeTab)} className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:border-indigo-200 hover:bg-indigo-50">Test {PROVIDER_LABELS[activeTab]}</button>
            </div>
          </section>

          <aside className="space-y-6">
            <section className="settings-card rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">Provider connections</h2>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {writable ? "Save settings writes only newly entered keys to api-keys.local.md on this computer. Blank fields keep existing keys." : "Set provider keys in the server environment."} Saved values stay on the server.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={refreshKeyStatus} className="rounded-md border border-slate-200 px-4 py-2 text-xs text-slate-700 hover:bg-slate-100">Refresh status</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {PROVIDERS.map((provider) => (
                  <span key={provider} className={`rounded-md border px-2 py-0.5 text-[10px] ${settings.providers[provider].serverConfigured ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-500"}`}>
                    {PROVIDER_LABELS[provider]}{settings.providers[provider].serverConfigured ? " ✓" : ""}
                  </span>
                ))}
              </div>
            </section>

            <section className="settings-card rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">Chat behavior</h2>
              <div className="mt-4 space-y-3">
                <label className="block text-sm text-slate-600">Active provider</label>
                <select value={settings.activeProvider} onChange={(event) => update("activeProvider", event.target.value as ProviderId)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none">
                  <option value="auto">Auto Router</option>
                  {PROVIDERS.filter((provider) => settings.providers[provider].enabled).map((provider) => (
                    <option key={provider} value={provider} disabled={!providerReady(settings, provider)}>
                      {PROVIDER_LABELS[provider]}{providerReady(settings, provider) ? "" : " (no key)"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">Enabled providers also appear in the chat model picker.</p>
                <div>
                  <label className="mb-2 block text-sm text-slate-600">Default reasoning effort</label>
                  <select
                    value={settings.reasoningEffort}
                    onChange={(event) => update("reasoningEffort", event.target.value as AppSettings["reasoningEffort"])}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none"
                  >
                    {REASONING_EFFORTS.map((effort) => (
                      <option key={effort} value={effort} className="capitalize">{effort === "xhigh" ? "Extra high" : effort[0].toUpperCase() + effort.slice(1)}</option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">Only applied to reasoning-capable models (e.g. Claude Fable 5, GPT-5.6 Sol, Grok 4.5, Kimi K3). Ignored otherwise. Also selectable per-message in the chat model bar.</p>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-700">Fallback models <input type="checkbox" checked={settings.fallbackEnabled} onChange={(event) => update("fallbackEnabled", event.target.checked)} /></label>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-700">Streaming <input type="checkbox" checked={settings.streaming} onChange={(event) => update("streaming", event.target.checked)} /></label>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"><div className="mb-2 flex justify-between text-sm text-slate-700"><span>Temperature</span><span>{settings.temperature}</span></div><input type="range" min="0" max="1" step="0.1" value={settings.temperature} onChange={(event) => update("temperature", Number(event.target.value))} className="w-full" /></div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"><div className="mb-2 flex justify-between text-sm text-slate-700"><span>Max tokens</span><span>{settings.maxTokens}</span></div><input type="range" min="256" max="8192" step="128" value={settings.maxTokens} onChange={(event) => update("maxTokens", Number(event.target.value))} className="w-full" /></div>
              </div>
            </section>

            <section className="settings-card rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">Image generation</h2>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Uses your Gemini API key. Free accounts use Flash Image models; switch to Paid after enabling billing for Pro / Imagen.
              </p>
              <div className="mt-4 space-y-3">
                <label className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                  Enable image generation in chat
                  <input
                    type="checkbox"
                    checked={settings.imageGeneration.enabled}
                    onChange={(event) =>
                      setSettings((prev) => ({
                        ...prev,
                        imageGeneration: { ...prev.imageGeneration, enabled: event.target.checked },
                      }))
                    }
                  />
                </label>
                <div>
                  <label className="mb-2 block text-sm text-slate-600">Account tier</label>
                  <select
                    value={settings.imageGeneration.accountTier}
                    onChange={(event) =>
                      setSettings((prev) => ({
                        ...prev,
                        imageGeneration: {
                          ...prev.imageGeneration,
                          accountTier: event.target.value as "free" | "paid",
                        },
                      }))
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none"
                  >
                    <option value="free">Free (Google AI Studio)</option>
                    <option value="paid">Paid (billing enabled)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm text-slate-600">Free-tier image model</label>
                  <select
                    value={settings.imageGeneration.freeModel}
                    onChange={(event) =>
                      setSettings((prev) => ({
                        ...prev,
                        imageGeneration: { ...prev.imageGeneration, freeModel: event.target.value },
                      }))
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none"
                  >
                    {imageModelsForTier("free").map((model) => (
                      <option key={model.id} value={model.id}>{model.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm text-slate-600">Paid-tier image model</label>
                  <select
                    value={settings.imageGeneration.paidModel}
                    onChange={(event) =>
                      setSettings((prev) => ({
                        ...prev,
                        imageGeneration: { ...prev.imageGeneration, paidModel: event.target.value },
                      }))
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none"
                  >
                    {imageModelsForTier("paid").map((model) => (
                      <option key={model.id} value={model.id}>{model.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          </aside>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="settings-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold text-slate-900">Instruction profiles</h2><button onClick={addInstruction} className="btn-ghost rounded-md px-3 py-2 text-xs">Add</button></div>
            <label className="btn-ghost mt-3 inline-flex cursor-pointer rounded-md px-3 py-2 text-xs">Upload instruction file<input type="file" className="hidden" accept=".txt,.md,.pdf" onChange={uploadInstruction} /></label>
            <div className="mt-4 space-y-4">
              {settings.instructionProfiles.map((profile) => (
                <div key={profile.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center gap-2"><input type="checkbox" checked={profile.active} onChange={(event) => updateInstruction(profile.id, { active: event.target.checked })} /><input value={profile.name} onChange={(event) => updateInstruction(profile.id, { name: event.target.value })} className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none" /><button onClick={() => removeInstruction(profile.id)} className="text-xs text-rose-600">Remove</button></div>
                  <textarea value={profile.content} onChange={(event) => updateInstruction(profile.id, { content: event.target.value.slice(0, 24000) })} rows={5} className="w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-700 outline-none" />
                  <div className="mt-1 text-right text-[10px] text-slate-500">{profile.content.length.toLocaleString()} / 24,000</div>
                </div>
              ))}
            </div>
          </section>

          <section className="settings-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">Agent prompts</h2>
              <button onClick={syncAgentPrompts} className="btn-ghost rounded-md px-3 py-2 text-xs">Sync from .agent.md</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">Loads planner.agent.md, coder.agent.md, designer.agent.md from the app folder.</p>
            <div className="mt-4 space-y-3">
              {(["planner", "research", "code", "writer", "designer"] as const).map((agent) => <div key={agent}><label className="mb-1 block text-xs font-semibold capitalize text-slate-500">{agent}</label><textarea value={settings.systemPrompts[agent]} onChange={(event) => setSettings((prev) => ({ ...prev, systemPrompts: { ...prev.systemPrompts, [agent]: event.target.value } }))} rows={4} className="w-full resize-none rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-700 outline-none" /></div>)}
            </div>
          </section>
        </div>

        <div className="settings-card mt-6 rounded-2xl p-4 shadow-glow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="status" className="text-sm text-slate-600">{status || "Remember to save settings after changes."}</div>
            <div className="flex gap-2">
              <button onClick={reset} className="rounded-md border border-rose-200 px-5 py-3 text-sm text-rose-700 hover:bg-rose-50">
                Reset
              </button>
              <button disabled={saving} onClick={save} className="btn-primary rounded-md px-5 py-3 text-sm font-semibold">
                Save settings
              </button>
            </div>
          </div>
        </div>
    </WorkspaceShell>
  );
}
