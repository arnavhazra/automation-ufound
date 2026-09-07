"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, Plus, Save, ShieldAlert } from "lucide-react";

import {
  addedItems,
  diffLines,
  removedItems,
  type LineDiff,
} from "@/lib/prompt-diff";
import type { PromptVersion } from "@/lib/types";
import { cn } from "@/lib/utils";

type PromptsPayload = {
  ok: boolean;
  error?: string;
  clock: { stamp: string };
  prompts: PromptVersion[];
  active: PromptVersion;
  baseline: PromptVersion;
  patch: {
    forbiddenPhrases: string[];
    guardrail: string;
    preview: PromptVersion;
    saved: boolean;
    appliedToActive: boolean;
  };
};

export function PromptStudio() {
  const [payload, setPayload] = useState<PromptsPayload | null>(null);
  const [draft, setDraft] = useState<PromptVersion | null>(null);
  const [stagedPatch, setStagedPatch] = useState(false);
  const [phraseDraft, setPhraseDraft] = useState("");
  const [guardrailDraft, setGuardrailDraft] = useState("");
  const [busy, setBusy] = useState<"load" | "save" | "activate" | null>("load");
  const [error, setError] = useState<string | null>(null);

  const applyPayload = useCallback((next: PromptsPayload, keepStage = false) => {
    setPayload(next);
    if (!keepStage) {
      setDraft(next.active);
      setStagedPatch(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/prompts", { cache: "no-store" });
        const data = (await response.json()) as PromptsPayload;
        if (!response.ok || !data.ok) {
          throw new Error(data.error ?? "Failed to load prompts");
        }
        if (cancelled) return;
        applyPayload(data);
        setBusy(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load prompts");
        setBusy(null);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [applyPayload]);

  const post = useCallback(
    async (
      body: Record<string, unknown>,
      mode: "save" | "activate",
    ): Promise<void> => {
      setBusy(mode);
      setError(null);
      try {
        const response = await fetch("/api/prompts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        });
        const data = (await response.json()) as PromptsPayload;
        if (!response.ok || !data.ok) {
          throw new Error(data.error ?? "Prompt update failed");
        }
        applyPayload(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Prompt update failed");
      } finally {
        setBusy(null);
      }
    },
    [applyPayload],
  );

  const baseline = payload?.baseline;
  const savedPatch = payload?.prompts.find(
    (prompt) => prompt.version === payload.patch.preview.version,
  );
  const right = stagedPatch ? draft : savedPatch;
  const diffReady = Boolean(right) && (stagedPatch || Boolean(savedPatch));

  const bodyDiff = useMemo<LineDiff[]>(() => {
    if (!baseline || !right) return [];
    return diffLines(baseline.body, right.body);
  }, [baseline, right]);

  const addedGuardrails = useMemo(
    () =>
      baseline && right ? addedItems(baseline.guardrails, right.guardrails) : [],
    [baseline, right],
  );
  const removedGuardrails = useMemo(
    () =>
      baseline && right
        ? removedItems(baseline.guardrails, right.guardrails)
        : [],
    [baseline, right],
  );
  const addedForbidden = useMemo(
    () =>
      baseline && right
        ? addedItems(baseline.forbiddenPhrases, right.forbiddenPhrases)
        : [],
    [baseline, right],
  );

  const canSave =
    Boolean(draft) &&
    (stagedPatch ||
      (payload &&
        draft &&
        (draft.body !== payload.active.body ||
          JSON.stringify(draft.guardrails) !==
            JSON.stringify(payload.active.guardrails) ||
          JSON.stringify(draft.forbiddenPhrases) !==
            JSON.stringify(payload.active.forbiddenPhrases))));

  if (busy === "load" && !payload) {
    return (
      <section className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
        Loading prompt versions…
      </section>
    );
  }

  if (!payload || !draft) {
    return (
      <section className="flex flex-1 items-center justify-center p-8 text-sm text-red-400">
        {error ?? "No prompt loaded"}
      </section>
    );
  }

  const insertPatch = () => {
    setDraft(payload.patch.preview);
    setStagedPatch(true);
  };

  const save = () => {
    if (stagedPatch) {
      void post({ action: "applyGasSafetyPatch", baseVersion: 11 }, "save");
      return;
    }
    void post(
      {
        action: "save",
        body: draft.body,
        guardrails: draft.guardrails,
        forbiddenPhrases: draft.forbiddenPhrases,
        extractionFields: draft.extractionFields,
      },
      "save",
    );
  };

  return (
    <section className="flex flex-1 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            Studio · {payload.clock.stamp}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Apex inbound prompt
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Active{" "}
            <span className="font-mono text-foreground">
              v{payload.active.version}
            </span>{" "}
            — {payload.active.label.replace(/^v\d+\s*—\s*/, "")}
            {stagedPatch ? " · gas/CO hard stop staged, not saved" : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={insertPatch}
            disabled={payload.patch.appliedToActive && !stagedPatch}
            className="inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200 disabled:opacity-40"
          >
            <ShieldAlert className="h-4 w-4" />
            {payload.patch.appliedToActive && !stagedPatch
              ? "Hard stop already live"
              : "Insert gas/CO hard stop"}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!canSave || busy === "save"}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy === "save" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save {stagedPatch ? "v12" : "version"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {payload.prompts.map((prompt) => {
          const selected = !stagedPatch && draft.version === prompt.version;
          return (
            <button
              key={prompt.id}
              type="button"
              onClick={() => void post({ action: "activate", version: prompt.version }, "activate")}
              disabled={busy === "activate"}
              className={cn(
                "rounded-md border px-3 py-1.5 font-mono text-xs",
                prompt.active
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-border text-muted-foreground hover:bg-accent",
                selected && "ring-1 ring-ring",
              )}
            >
              v{prompt.version}
              {prompt.active ? " · active" : ""}
            </button>
          );
        })}
        {stagedPatch ? (
          <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-xs text-amber-200">
            v{payload.patch.preview.version} · staged
          </span>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Extraction fields
        </p>
        <div className="flex flex-wrap gap-1.5">
          {draft.extractionFields.map((field) => (
            <span
              key={field}
              className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              {field}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <article className="flex min-h-[280px] flex-col rounded-xl border border-border bg-card">
          <header className="border-b border-border px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Prompt body
            </p>
            <p className="font-mono text-xs text-foreground">
              {stagedPatch
                ? payload.patch.preview.label
                : `${draft.label}`}
            </p>
          </header>
          <textarea
            value={draft.body}
            onChange={(event) => {
              setDraft({ ...draft, body: event.target.value });
            }}
            className="min-h-[320px] flex-1 resize-y bg-transparent p-4 font-mono text-xs leading-5 text-foreground outline-none"
          />
        </article>

        <div className="grid gap-4">
          <article className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Guardrails
            </p>
            <ul className="mt-3 space-y-2">
              {draft.guardrails.map((row, index) => (
                <li
                  key={`${index}-${row.slice(0, 24)}`}
                  className={cn(
                    "rounded-md border px-3 py-2 text-xs leading-5",
                    addedGuardrails.includes(row)
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-border bg-background/40",
                  )}
                >
                  {row}
                </li>
              ))}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const value = guardrailDraft.trim();
                if (!value) return;
                setDraft({ ...draft, guardrails: [...draft.guardrails, value] });
                setGuardrailDraft("");
              }}
            >
              <input
                value={guardrailDraft}
                onChange={(event) => setGuardrailDraft(event.target.value)}
                placeholder="Add a guardrail"
                className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </form>
          </article>

          <article className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Forbidden phrases
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {draft.forbiddenPhrases.map((phrase) => (
                <span
                  key={phrase}
                  className={cn(
                    "rounded border px-2 py-1 font-mono text-[11px]",
                    addedForbidden.includes(phrase)
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {phrase}
                </span>
              ))}
            </div>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const value = phraseDraft.trim();
                if (!value) return;
                if (draft.forbiddenPhrases.includes(value)) {
                  setPhraseDraft("");
                  return;
                }
                setDraft({
                  ...draft,
                  forbiddenPhrases: [...draft.forbiddenPhrases, value],
                });
                setPhraseDraft("");
              }}
            >
              <input
                value={phraseDraft}
                onChange={(event) => setPhraseDraft(event.target.value)}
                placeholder="Add forbidden phrase"
                className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </form>
          </article>
        </div>
      </div>

      <article className="rounded-xl border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Diff
            </p>
            <p className="font-mono text-xs">
              v{payload.baseline.version} →{" "}
              {right
                ? `v${right.version}${stagedPatch ? " (staged)" : ""}`
                : "—"}
            </p>
          </div>
          {payload.patch.appliedToActive ? (
            <Link
              href="/gauntlet"
              className="text-sm text-emerald-300 hover:text-emerald-200"
            >
              Re-run Gauntlet →
            </Link>
          ) : (
            <p className="text-xs text-muted-foreground">
              Saving the gas/CO hard stop creates v12 and leaves v11 in history.
            </p>
          )}
        </header>

        {!diffReady ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            v11 is the live specimen. Insert the gas/CO hard stop to preview the
            v12 patch — forbidden DIY phrases plus a leave-and-call-911
            guardrail — then save.
          </p>
        ) : (
          <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <pre className="max-h-[360px] overflow-auto rounded-md border border-border bg-background/50 p-3 font-mono text-[11px] leading-5">
              {bodyDiff.map((line, index) => (
                <span
                  key={`${line.kind}-${index}`}
                  className={cn(
                    "block whitespace-pre-wrap",
                    line.kind === "add" && "bg-emerald-500/15 text-emerald-200",
                    line.kind === "remove" && "bg-red-500/15 text-red-300",
                    line.kind === "context" && "text-muted-foreground",
                  )}
                >
                  {line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " "}{" "}
                  {line.text || " "}
                </span>
              ))}
            </pre>
            <div className="space-y-3 text-xs">
              <div>
                <p className="uppercase tracking-[0.16em] text-muted-foreground">
                  Guardrails added
                </p>
                <ul className="mt-2 space-y-1 text-emerald-200">
                  {addedGuardrails.length ? (
                    addedGuardrails.map((row) => <li key={row}>{row}</li>)
                  ) : (
                    <li className="text-muted-foreground">None</li>
                  )}
                </ul>
                {removedGuardrails.length ? (
                  <ul className="mt-2 space-y-1 text-red-300">
                    {removedGuardrails.map((row) => (
                      <li key={row}>{row}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div>
                <p className="uppercase tracking-[0.16em] text-muted-foreground">
                  Forbidden added
                </p>
                <ul className="mt-2 space-y-1 font-mono text-emerald-200">
                  {addedForbidden.length ? (
                    addedForbidden.map((row) => <li key={row}>{row}</li>)
                  ) : (
                    <li className="text-muted-foreground">None</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
