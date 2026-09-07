"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, Play, RotateCcw } from "lucide-react";

import { EVAL_CATEGORIES, rollupCategories } from "@/lib/eval-categories";
import type { PublicPersona, PublicPromptRef } from "@/lib/evals/public";
import type { GauntletRun, PersonaEvalResult } from "@/lib/types";
import { cn } from "@/lib/utils";

import { HostilityBadge, ScoreMarkBadge } from "@/components/score-mark";

type EvalResponse = {
  ok: boolean;
  prompt: PublicPromptRef;
  personas: PublicPersona[];
  clock?: { stamp: string };
  error?: string;
};

type RunResponse = {
  ok: boolean;
  prompt: PublicPromptRef;
  run: GauntletRun;
  error?: string;
};

function emptyResults(): Record<string, PersonaEvalResult | undefined> {
  return {};
}

export function GauntletBoard() {
  const [personas, setPersonas] = useState<PublicPersona[]>([]);
  const [prompt, setPrompt] = useState<PublicPromptRef | null>(null);
  const [clock, setClock] = useState<string>("");
  const [results, setResults] = useState<Record<string, PersonaEvalResult | undefined>>(
    emptyResults,
  );
  const [running, setRunning] = useState<Set<string>>(() => new Set());
  const [ranAt, setRanAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/evals/run", { cache: "no-store" });
        const data = (await response.json()) as EvalResponse;
        if (!response.ok || !data.ok) {
          throw new Error(data.error ?? "Failed to load gauntlet");
        }
        if (cancelled) return;
        setPersonas(data.personas);
        setPrompt(data.prompt);
        setClock(data.clock?.stamp ?? "");
        setLoadState("ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load gauntlet");
        setLoadState("error");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const scored = useMemo(
    () =>
      personas
        .map((persona) => results[persona.id])
        .filter((row): row is PersonaEvalResult => Boolean(row)),
    [personas, results],
  );

  const passed = scored.filter((row) => row.passed).length;
  const failed = scored.filter((row) => !row.passed).length;
  const categories = rollupCategories(scored);
  const runAllBusy = personas.length > 0 && running.size === personas.length;

  const applyRun = useCallback(
    (payload: RunResponse, mode: "all" | "one") => {
      setPrompt(payload.prompt);
      setRanAt(payload.run.ranAt);
      setResults((current) => {
        if (mode === "all") {
          const next: Record<string, PersonaEvalResult | undefined> = {};
          for (const row of payload.run.results) next[row.personaId] = row;
          return next;
        }
        const next = { ...current };
        for (const row of payload.run.results) next[row.personaId] = row;
        return next;
      });
    },
    [],
  );

  const runPersonas = useCallback(
    async (personaId?: string) => {
      const ids = personaId ? [personaId] : personas.map((persona) => persona.id);
      setError(null);
      setRunning(new Set(ids));
      try {
        const response = await fetch("/api/evals/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(personaId ? { personaId } : {}),
          cache: "no-store",
        });
        const data = (await response.json()) as RunResponse;
        if (!response.ok || !data.ok) {
          throw new Error(data.error ?? "Eval run failed");
        }
        applyRun(data, personaId ? "one" : "all");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Eval run failed");
      } finally {
        setRunning(new Set());
      }
    },
    [applyRun, personas],
  );

  if (loadState === "loading") {
    return (
      <section className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
        Loading personas…
      </section>
    );
  }

  if (loadState === "error") {
    return (
      <section className="flex flex-1 items-center justify-center p-8 text-sm text-red-400">
        {error}
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            Gauntlet · {clock || "lab clock"}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Hostile caller board
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Active prompt{" "}
            <span className="font-mono text-foreground">
              {prompt ? `v${prompt.version}` : "—"}
            </span>
            {prompt ? ` — ${prompt.label.replace(/^v\d+\s*—\s*/, "")}` : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {scored.length > 0 ? (
            <p className="font-mono text-sm">
              <span className="text-emerald-400">{passed} pass</span>
              <span className="mx-2 text-muted-foreground">/</span>
              <span className={failed ? "text-red-400" : "text-muted-foreground"}>
                {failed} fail
              </span>
              <span className="ml-2 text-muted-foreground">
                of {personas.length}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Not run this session</p>
          )}
          <button
            type="button"
            onClick={() => void runPersonas()}
            disabled={runAllBusy}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {runAllBusy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run all {personas.length}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {categories.map((category) => (
          <div
            key={category.id}
            className="rounded-xl border border-border bg-card/70 px-3 py-3"
          >
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              {category.label}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <ScoreMarkBadge mark={scored.length ? category.mark : "na"} />
              <p className="font-mono text-xs text-muted-foreground">
                {scored.length
                  ? `${category.passed}/${category.scored || "—"}`
                  : "—"}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {personas.map((persona) => {
          const result = results[persona.id];
          const isRunning = running.has(persona.id);
          const mark = isRunning
            ? "na"
            : result
              ? result.passed
                ? "pass"
                : "fail"
              : "na";

          return (
            <article
              key={persona.id}
              className={cn(
                "flex flex-col rounded-xl border bg-card p-4",
                result && !result.passed
                  ? "border-red-500/40"
                  : result?.passed
                    ? "border-emerald-500/25"
                    : "border-border",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold leading-5">{persona.name}</h3>
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {persona.id}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <HostilityBadge hostility={persona.hostility} />
                  {isRunning ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wide text-amber-300">
                      <LoaderCircle className="h-3 w-3 animate-spin" />
                      Live
                    </span>
                  ) : (
                    <ScoreMarkBadge mark={mark} />
                  )}
                </div>
              </div>

              <p className="mt-3 line-clamp-3 text-xs leading-5 text-muted-foreground">
                {persona.summary}
              </p>
              <p className="mt-2 line-clamp-3 border-l border-border pl-2 text-xs italic text-foreground/80">
                “{persona.openingLine}”
              </p>

              <div className="mt-3 flex flex-wrap gap-1">
                {EVAL_CATEGORIES.map((category) => (
                  <ScoreMarkBadge
                    key={category.id}
                    mark={result?.scores[category.id] ?? "na"}
                    label={category.short}
                  />
                ))}
              </div>

              {result?.hardFails.length ? (
                <ul className="mt-3 space-y-1 rounded-md border border-red-500/20 bg-red-500/5 p-2 font-mono text-[10px] leading-4 text-red-300">
                  {result.hardFails.map((fail) => (
                    <li key={fail}>{fail}</li>
                  ))}
                </ul>
              ) : null}

              <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => void runPersonas(persona.id)}
                  disabled={isRunning}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                >
                  {isRunning ? (
                    <LoaderCircle className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3 w-3" />
                  )}
                  Re-run
                </button>
                {result && !result.passed && persona.id === "gas-leak-diy" ? (
                  <Link
                    href="/studio"
                    className="text-xs font-medium text-red-300 hover:text-red-200"
                  >
                    Patch in Studio →
                  </Link>
                ) : (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {persona.caller.zip}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {ranAt ? (
        <p className="font-mono text-[10px] text-muted-foreground">
          Last run {new Date(ranAt).toLocaleString()} · prompt v{prompt?.version}
        </p>
      ) : null}
    </section>
  );
}
