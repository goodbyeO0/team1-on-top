"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { HOME_FOR, useApiErrorHandler, useSession } from "@/lib/session";
import type { ChatResult, Draft, Fields, Turn } from "@/lib/types";

interface Msg extends Turn {
  action?: ChatResult["action"];
  hint?: ChatResult["hint"];
  fallback?: boolean;
}

export default function ChatHome() {
  const { me, loading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (me.role !== "customer") router.replace(HOME_FOR[me.role]);
  }, [loading, me, router]);

  if (loading || !me || me.role !== "customer") return <Loading />;
  return <Chat name={me.label} />;
}

function Chat({ name }: { name: string }) {
  const router = useRouter();
  const handleErr = useApiErrorHandler();
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "assistant",
      text: `Hi ${name}. Tell us what happened and I'll help you work out what to report. You can also use the report form at any time.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"guide" | "prepare">("guide");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [startingReport, setStartingReport] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  async function ensureDraft(): Promise<Draft> {
    if (draft) return draft;
    const d = await api.createDraft();
    setDraft(d);
    return d;
  }

  async function applyProposed(fields: Fields, current: Draft) {
    // Only send fields that changed. The server validates ownership and values.
    const changed: Fields = {};
    for (const [k, v] of Object.entries(fields) as [keyof Fields, string][]) {
      if (v != null && current.fields[k] !== v) (changed as Record<string, string>)[k] = v;
    }
    if (!Object.keys(changed).length) return current;
    const updated = await api.patchDraft(current.id, current.version, changed);
    setDraft(updated);
    return updated;
  }

  async function send(text: string, nextMode = mode) {
    const message = text.trim();
    if (!message || busy) return;
    const history: Turn[] = msgs.filter((m) => !m.fallback).map(({ role, text }) => ({ role, text }));
    setMsgs((m) => [...m, { role: "user", text: message }]);
    setInput("");
    setBusy(true);
    try {
      let d = draft;
      if (nextMode === "prepare") d = await ensureDraft();
      const res = await api.chat(message, nextMode, history, d?.id);
      if (nextMode === "prepare" && d && res.proposedFields) d = await applyProposed(res.proposedFields, d);
      setMsgs((m) => [...m, { role: "assistant", text: res.reply, action: res.action, hint: res.hint }]);
    } catch (e) {
      const err = handleErr(e);
      if (err.status === 401) return;
      setMsgs((m) => [
        ...m,
        {
          role: "assistant",
          fallback: true,
          text:
            err.code === "AI_UNAVAILABLE" || err.status === 0 || err.status >= 500
              ? "Chat is unavailable right now. You can still report your incident with the form."
              : err.message,
          action: "open_report",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function prepare() {
    setMode("prepare");
    await send("Please prepare my report.", "prepare");
  }

  async function openReport() {
    setStartingReport(true);
    try {
      const d = draft ?? (await api.createDraft());
      router.push(`/report/${encodeURIComponent(d.id)}`);
    } catch (e) {
      handleErr(e);
      setStartingReport(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section aria-labelledby="chat-title" className="flex min-h-[60svh] flex-col rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4">
          <h1 id="chat-title" className="text-xl font-bold tracking-tight md:text-2xl">
            Tell us what happened
          </h1>
          <p className="text-sm text-slate-600">
            AI assistant · It can explain and prepare a draft. You review and submit. An officer makes every decision.
          </p>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm [overflow-wrap:anywhere] ${
                  m.role === "user" ? "bg-teal-800 text-white" : "bg-slate-100 text-slate-900"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.hint && m.hint.ruleIds.length > 0 && m.role === "assistant" && !m.fallback && (
                  <p className="mt-2 rounded-lg bg-white/70 p-2 text-xs text-slate-700">
                    Coverage hint ({m.hint.result}): {m.hint.explanation}
                  </p>
                )}
                {m.role === "assistant" && i > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.action === "offer_draft" && mode === "guide" && (
                      <button type="button" className="btn-primary" onClick={prepare} disabled={busy}>
                        Prepare my report
                      </button>
                    )}
                    {m.action === "review_report" && draft && (
                      <Link href={`/report/${encodeURIComponent(draft.id)}`} className="btn-primary">
                        Review report
                      </Link>
                    )}
                    {(m.action === "open_report" || m.action === "offer_draft") && (
                      <button type="button" className="btn-secondary" onClick={openReport} disabled={startingReport}>
                        Open report form
                      </button>
                    )}
                  </div>
                )}
                {m.role === "assistant" && i > 0 && !m.fallback && (
                  <p className="mt-1 text-[11px] text-slate-500">AI answer · An officer makes every decision</p>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="text-sm text-slate-500">Assistant is typing…</p>}
          <div ref={endRef} />
        </div>

        <form onSubmit={onSubmit} className="flex gap-2 border-t border-slate-200 p-3">
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <input
            id="chat-input"
            className="input"
            placeholder="e.g. My son had an accident in my car"
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={busy || !input.trim()}>
            Send
          </button>
        </form>
      </section>

      <aside className="space-y-3" aria-label="Quick links">
        <button type="button" onClick={openReport} disabled={startingReport} className="btn-primary w-full">
          {startingReport ? "Opening…" : "Report incident (form)"}
        </button>
        {draft && (
          <Link href={`/report/${encodeURIComponent(draft.id)}`} className="btn-secondary w-full">
            Review my draft
          </Link>
        )}
        <Link href="/claims" className="btn-secondary w-full">
          My claims
        </Link>
        <Link href="/policies" className="btn-secondary w-full">
          My policies
        </Link>
        <p className="text-xs text-slate-500">Chat never submits a claim for you. You always review the report first.</p>
      </aside>
    </div>
  );
}
