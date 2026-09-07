"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { GlassPanel } from "@/components/glass-panel";
import { createId } from "@/lib/ids";
import {
  getLabState,
  invokeFunction,
  postRetellWebhook,
} from "@/lib/client/lab-api";
import { cancelSpeech, playAudioBuffer, speak } from "@/lib/client/tts";
import type { LabStateSnapshot } from "@/lib/lab-types";
import {
  DUAL_AGENT_SCENARIO,
  hydrateValue,
  type TheaterSpeaker,
  type TheaterStep,
  type TheaterVars,
} from "@/lib/theater/dual-agent";
import { cn } from "@/lib/utils";

type TranscriptLine = {
  id: string;
  speaker: TheaterSpeaker;
  text: string;
};

type ToolTrace = {
  id: string;
  name: string;
  args: unknown;
  ok: boolean;
  result?: unknown;
  error?: string;
};

type JobCardState = {
  customerName?: string;
  phone?: string;
  address?: string;
  zip?: string;
  member?: boolean;
  issue?: string;
  emergencyLevel?: string;
  slot?: string;
  fee?: string;
  status?: string;
  jobId?: string;
  techName?: string;
  etaMinutes?: number;
  parts?: string[];
};

type Phase = "idle" | "inbound" | "webhooks" | "outbound" | "done" | "error";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function absorbTool(
  name: string,
  payload: unknown,
  vars: TheaterVars,
  card: JobCardState,
): JobCardState {
  const root = asRecord(payload);
  const result = asRecord(root?.result) ?? root;
  if (!result) return card;
  const next = { ...card };

  if (name === "lookup_customer") {
    const customer = asRecord(result.customer);
    if (customer) {
      next.customerName = String(customer.name ?? "");
      next.phone = String(customer.phone ?? "");
      next.address = String(customer.address ?? "");
      next.zip = String(customer.zip ?? "");
      next.member = Boolean(customer.member);
    }
  }
  if (name === "classify_emergency") {
    next.emergencyLevel = String(result.level ?? next.emergencyLevel ?? "");
  }
  if (name === "book_job") {
    const job = asRecord(result.job);
    if (job?.id) {
      vars.jobId = String(job.id);
      next.jobId = vars.jobId;
      next.status = String(job.status ?? "unassigned");
      next.slot = String(job.slot ?? "");
      next.issue = String(job.issue ?? next.issue ?? "");
      next.customerName = String(job.customerName ?? next.customerName ?? "");
      next.address = String(job.address ?? next.address ?? "");
      next.zip = String(job.zip ?? next.zip ?? "");
      next.member = Boolean(job.member);
      next.parts = Array.isArray(job.parts) ? job.parts.map(String) : next.parts;
      const fee = Number(job.afterHoursFeeCents ?? 0);
      next.fee = fee === 0 ? "waived (ApexCare)" : `$${Math.round(fee / 100)}`;
    }
  }
  if (name === "get_on_call_tech") {
    const tech = asRecord(result.tech);
    if (tech?.id) {
      vars.techId = String(tech.id);
      next.techName = String(tech.name ?? "Marcus Chen");
    }
  }
  if (name === "brief_job") {
    const briefing = asRecord(result.briefing);
    if (briefing) {
      next.status = "briefed";
      next.parts = Array.isArray(briefing.parts)
        ? briefing.parts.map(String)
        : next.parts;
    }
  }
  if (name === "confirm_eta") {
    next.status = "tech_confirmed";
    next.etaMinutes = Number(result.etaMinutes ?? 38);
    next.techName = next.techName ?? "Marcus Chen";
  }
  return next;
}

function speakerLabel(speaker: TheaterSpeaker): string {
  if (speaker === "caller") return "Elena";
  if (speaker === "tech") return "Marcus";
  if (speaker === "agent") return "Agent";
  return "sys";
}

const PHASES: { id: Phase; label: string }[] = [
  { id: "inbound", label: "Inbound" },
  { id: "webhooks", label: "Webhooks" },
  { id: "outbound", label: "Outbound" },
  { id: "done", label: "Confirmed" },
];

type SpeechRec = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  lang: string;
  interimResults: boolean;
  continuous: boolean;
};

function getSpeechRecognition(): SpeechRec | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    (
      window as unknown as {
        SpeechRecognition?: new () => SpeechRec;
        webkitSpeechRecognition?: new () => SpeechRec;
      }
    ).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec })
      .webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.continuous = false;
  return rec;
}

async function consumeUiStream(
  response: Response,
  handlers: {
    onTextDelta?: (delta: string) => void;
    onToolInput?: (name: string, input: unknown, id: string) => void;
    onToolOutput?: (id: string, output: unknown) => void;
    onError?: (text: string) => void;
  },
): Promise<void> {
  if (!response.body) throw new Error("Empty voice stream");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let chunk: {
        type?: string;
        delta?: string;
        toolName?: string;
        input?: unknown;
        output?: unknown;
        toolCallId?: string;
        errorText?: string;
      };
      try {
        chunk = JSON.parse(data) as typeof chunk;
      } catch {
        continue;
      }
      if (chunk.type === "text-delta" && chunk.delta) {
        handlers.onTextDelta?.(chunk.delta);
      }
      if (chunk.type === "tool-input-available") {
        handlers.onToolInput?.(
          chunk.toolName ?? "tool",
          chunk.input,
          chunk.toolCallId ?? createId("tool"),
        );
      }
      if (chunk.type === "tool-output-available") {
        handlers.onToolOutput?.(chunk.toolCallId ?? "", chunk.output);
      }
      if (chunk.type === "error") {
        handlers.onError?.(chunk.errorText ?? "stream error");
      }
    }
  }
}

export function DualAgentConsole() {
  const [lab, setLab] = useState<LabStateSnapshot | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inbound, setInbound] = useState<TranscriptLine[]>([]);
  const [outbound, setOutbound] = useState<TranscriptLine[]>([]);
  const [trace, setTrace] = useState<ToolTrace[]>([]);
  const [card, setCard] = useState<JobCardState>({});
  const [hookFlash, setHookFlash] = useState<string | null>(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [liveListening, setLiveListening] = useState(false);
  const [liveCallId, setLiveCallId] = useState<string | null>(null);
  const [liveMessages, setLiveMessages] = useState<
    { id: string; role: "user" | "assistant"; parts: { type: "text"; text: string }[] }[]
  >([]);

  const abortRef = useRef<AbortController | null>(null);
  const varsRef = useRef<TheaterVars | null>(null);
  const cardRef = useRef<JobCardState>({});
  const inboundEnd = useRef<HTMLDivElement>(null);
  const outboundEnd = useRef<HTMLDivElement>(null);
  const traceEnd = useRef<HTMLDivElement>(null);

  const refreshLab = useCallback(async () => {
    const snapshot = await getLabState();
    setLab(snapshot);
    return snapshot;
  }, []);

  useEffect(() => {
    const boot = window.setTimeout(() => {
      void refreshLab();
    }, 0);
    const id = window.setInterval(() => {
      void refreshLab();
    }, 4000);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(id);
    };
  }, [refreshLab]);

  useEffect(() => {
    inboundEnd.current?.scrollIntoView({ block: "end" });
  }, [inbound]);
  useEffect(() => {
    outboundEnd.current?.scrollIntoView({ block: "end" });
  }, [outbound]);
  useEffect(() => {
    traceEnd.current?.scrollIntoView({ block: "end" });
  }, [trace]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    cancelSpeech();
    setRunning(false);
    setLiveListening(false);
  }, []);

  const appendLine = useCallback(
    (pane: "inbound" | "outbound", speaker: TheaterSpeaker, text: string) => {
      const line = { id: createId("line"), speaker, text };
      if (pane === "inbound") setInbound((rows) => [...rows, line]);
      else setOutbound((rows) => [...rows, line]);
    },
    [],
  );

  const runStep = useCallback(
    async (step: TheaterStep, vars: TheaterVars, signal: AbortSignal) => {
      if (step.webhook) {
        setPhase(step.webhook.event === "call_started" ? (step.pane === "inbound" ? "inbound" : "outbound") : "webhooks");
        const meta =
          step.pane === "inbound"
            ? DUAL_AGENT_SCENARIO.inbound
            : DUAL_AGENT_SCENARIO.outbound;
        const metadata = hydrateValue(step.webhook.metadata ?? {}, vars) as Record<
          string,
          unknown
        >;
        const callId =
          step.pane === "inbound" ? vars.inboundCallId : vars.outboundCallId;
        const hook = await postRetellWebhook({
          event: step.webhook.event,
          call: {
            call_id: callId,
            agent_id: meta.agentId,
            from_number: meta.fromNumber,
            to_number: meta.toNumber,
            direction: step.pane,
            call_status:
              step.webhook.event === "call_started"
                ? "ongoing"
                : step.webhook.event === "call_ended"
                  ? "ended"
                  : "analyzed",
            metadata,
          },
        });
        setHookFlash(
          `${step.webhook.event} · ${hook.duplicate ? "duplicate" : hook.idempotencyKey ?? callId}`,
        );
        await refreshLab();
      }

      if (step.text && step.speaker) {
        if (step.pane === "outbound") setPhase("outbound");
        else if (step.pane === "inbound") setPhase("inbound");
        appendLine(step.pane, step.speaker, step.text);
        if (!muted && step.speaker !== "system") {
          const voice =
            step.speaker === "caller"
              ? "caller"
              : step.speaker === "tech"
                ? "tech"
                : "agent";
          await speak(step.text, voice, signal);
        } else {
          await new Promise((resolve) => window.setTimeout(resolve, 220));
        }
      }

      if (step.tools?.length) {
        const call =
          step.pane === "inbound"
            ? {
                call_id: vars.inboundCallId,
                agent_id: DUAL_AGENT_SCENARIO.inbound.agentId,
              }
            : {
                call_id: vars.outboundCallId,
                agent_id: DUAL_AGENT_SCENARIO.outbound.agentId,
              };

        for (const tool of step.tools) {
          if (signal.aborted) throw new DOMException("aborted", "AbortError");
          const args = hydrateValue(tool.args, vars);
          const payload = await invokeFunction(tool.name, args, call);
          setTrace((rows) => [
            ...rows,
            {
              id: createId("tr"),
              name: tool.name,
              args,
              ok: payload.ok,
              result: payload.result,
              error: payload.error,
            },
          ]);
          if (!payload.ok) {
            throw new Error(payload.error ?? `${tool.name} failed`);
          }
          const nextCard = absorbTool(tool.name, payload, vars, cardRef.current);
          cardRef.current = nextCard;
          setCard(nextCard);
        }
        await refreshLab();
      }
    },
    [appendLine, muted, refreshLab],
  );

  const runTheater = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    cancelSpeech();
    setError(null);
    setRunning(true);
    setPhase("inbound");
    setInbound([]);
    setOutbound([]);
    setTrace([]);
    setHookFlash(null);
    const vars: TheaterVars = {
      inboundCallId: createId("call"),
      outboundCallId: createId("call"),
      jobId: "",
      techId: "tech_marcus",
    };
    varsRef.current = vars;
    cardRef.current = {};
    setCard({});

    try {
      for (const step of DUAL_AGENT_SCENARIO.steps) {
        if (controller.signal.aborted) break;
        await runStep(step, vars, controller.signal);
      }
      if (!controller.signal.aborted) setPhase("done");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setPhase("error");
      setError(err instanceof Error ? err.message : "Theater failed");
    } finally {
      setRunning(false);
    }
  }, [runStep]);

  const startLive = useCallback(async () => {
    const rec = getSpeechRecognition();
    if (!rec) {
      setError("This browser has no SpeechRecognition. Use Chrome for the live-mic closer.");
      return;
    }
    let callId = liveCallId;
    if (!callId) {
      callId = createId("call");
      setLiveCallId(callId);
      await postRetellWebhook({
        event: "call_started",
        call: {
          call_id: callId,
          agent_id: "apex-inbound",
          from_number: "512-555-0142",
          to_number: DUAL_AGENT_SCENARIO.inbound.toNumber,
          direction: "inbound",
          call_status: "ongoing",
        },
      });
    }

    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (!transcript) return;
      void (async () => {
        appendLine("inbound", "caller", transcript);
        const userMessage = {
          id: createId("msg"),
          role: "user" as const,
          parts: [{ type: "text" as const, text: transcript }],
        };
        const history = [...liveMessages, userMessage];
        setLiveMessages(history);
        setPhase("inbound");
        try {
          const response = await fetch("/api/voice/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              direction: "inbound",
              callId,
              jobId: cardRef.current.jobId,
              messages: history,
            }),
          });
          if (response.status === 503) {
            const body = (await response.json()) as { message?: string };
            setError(body.message ?? "Live mic unavailable. Run the scenario theater.");
            return;
          }
          if (!response.ok) {
            throw new Error(`Live voice failed (${response.status})`);
          }
          let agentText = "";
          const pending = new Map<string, ToolTrace>();
          await consumeUiStream(response, {
            onTextDelta: (delta) => {
              agentText += delta;
            },
            onToolInput: (name, input, id) => {
              pending.set(id, {
                id,
                name,
                args: input,
                ok: true,
              });
            },
            onToolOutput: (id, output) => {
              const current = pending.get(id);
              const row: ToolTrace = {
                id: current?.id ?? id,
                name: current?.name ?? "tool",
                args: current?.args,
                ok: true,
                result: asRecord(output)?.result ?? output,
              };
              setTrace((rows) => [...rows, row]);
              const nextCard = absorbTool(row.name, output, varsRef.current ?? {
                inboundCallId: callId!,
                outboundCallId: "",
                jobId: cardRef.current.jobId ?? "",
                techId: "tech_marcus",
              }, cardRef.current);
              cardRef.current = nextCard;
              setCard(nextCard);
            },
            onError: (text) => setError(text),
          });
          if (agentText) {
            appendLine("inbound", "agent", agentText);
            setLiveMessages((rows) => [
              ...rows,
              {
                id: createId("msg"),
                role: "assistant",
                parts: [{ type: "text", text: agentText }],
              },
            ]);
            const speech = await fetch("/api/voice/speech", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: agentText }),
            });
            if (speech.ok && speech.headers.get("content-type")?.includes("audio")) {
              await playAudioBuffer(await speech.arrayBuffer());
            } else if (!muted) {
              await speak(agentText, "agent");
            }
          }
          await refreshLab();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Live turn failed");
        }
      })();
    };
    rec.onend = () => setLiveListening(false);
    rec.onerror = () => setLiveListening(false);
    rec.start();
    setLiveListening(true);
    setLiveOpen(true);
  }, [appendLine, liveCallId, liveMessages, muted, refreshLab]);

  const onCall = lab?.onCall?.name ?? "Marcus Chen";
  const liveAvailable = lab?.liveVoice === true;

  const jobFields = useMemo(
    () => [
      ["Customer", card.customerName],
      ["Phone", card.phone],
      ["Address", card.address],
      ["ZIP", card.zip],
      ["Member", card.member == null ? undefined : card.member ? "ApexCare" : "non-member"],
      ["Issue", card.issue],
      ["Urgency", card.emergencyLevel],
      ["Slot", card.slot],
      ["Fee", card.fee],
      ["Job", card.jobId],
      ["Tech", card.techName],
      ["ETA", card.etaMinutes ? `${card.etaMinutes} min` : undefined],
      ["Status", card.status],
      ["Parts", card.parts?.join(", ")],
    ] as Array<[string, string | undefined]>,
    [card],
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            Dual-agent console · {lab?.clock ?? DUAL_AGENT_SCENARIO.clock}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Glass cockpit
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Scripted no-heat inbound books a job, then the outbound agent briefs{" "}
            {onCall} and locks a 38-minute ETA. Theater uses real tools and
            browser TTS — no API keys.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-[11px]">
            On-call {onCall}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[11px]">
            After hours
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void runTheater()} disabled={running} size="sm">
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          Run dual-agent scenario
        </Button>
        <Button onClick={stop} variant="outline" size="sm" disabled={!running && !liveListening}>
          <Square className="h-4 w-4" />
          Stop
        </Button>
        <Button
          onClick={() => setMuted((value) => !value)}
          variant="ghost"
          size="sm"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {muted ? "TTS muted" : "TTS on"}
        </Button>
        <Button
          onClick={() => {
            setLiveOpen(true);
            if (liveAvailable) void startLive();
          }}
          variant={liveOpen ? "secondary" : "outline"}
          size="sm"
        >
          {liveListening ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          Live mic closer
        </Button>
        <Link
          href="/ops"
          className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Open ops board →
        </Link>
      </div>

      <ol className="flex flex-wrap gap-2">
        {PHASES.map((item, index) => {
          const currentIndex = PHASES.findIndex((row) => row.id === phase);
          const done = phase === "done" || currentIndex > index;
          const active = phase === item.id;
          return (
            <li
              key={item.id}
              className={cn(
                "rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wide",
                active && "border-emerald-500/50 bg-emerald-500/10 text-emerald-300",
                done && !active && "border-zinc-700 text-zinc-300",
                !done && !active && "border-zinc-800 text-zinc-500",
              )}
            >
              {String(index + 1).padStart(2, "0")} {item.label}
            </li>
          );
        })}
      </ol>

      {hookFlash ? (
        <p className="font-mono text-[11px] text-amber-200/90">
          webhook {hookFlash} · inspector on /ops
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}

      {liveOpen ? (
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/40 px-4 py-3 text-sm text-muted-foreground">
          {liveAvailable ? (
            <p>
              Optional closer: click Live mic, speak as the homeowner, and the
              inbound agent will stream tools through the same Retell-shaped
              function URLs. Speech uses AI SDK{" "}
              <span className="font-mono text-zinc-300">generateSpeech</span>{" "}
              when the gateway allows it, otherwise browser TTS.
            </p>
          ) : (
            <p>
              Live mic is dark — no{" "}
              <span className="font-mono text-zinc-300">AI_GATEWAY_API_KEY</span>{" "}
              / OIDC. The scenario theater above is the guaranteed walkthrough.
            </p>
          )}
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
        <GlassPanel
          eyebrow="Inbound · homeowner"
          title={`${DUAL_AGENT_SCENARIO.inbound.callerName} · ${DUAL_AGENT_SCENARIO.inbound.fromNumber}`}
          live={phase === "inbound" && running}
        >
          <CallLog lines={inbound} endRef={inboundEnd} empty="Waiting for Elena." />
        </GlassPanel>
        <GlassPanel eyebrow="Tool trace" title="Retell-shaped /api/functions">
          {trace.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tools yet.</p>
          ) : (
            <ScrollArea className="h-full">
              <ol className="space-y-3">
                {trace.map((row) => (
                  <li key={row.id} className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-zinc-200">{row.name}</span>
                      <Badge variant={row.ok ? "secondary" : "destructive"}>
                        {row.ok ? "ok" : "fail"}
                      </Badge>
                    </div>
                    <pre className="mt-2 overflow-x-auto font-mono text-[10px] leading-5 text-zinc-500">
                      {JSON.stringify(
                        { args: row.args, result: row.result, error: row.error },
                        null,
                        2,
                      )}
                    </pre>
                  </li>
                ))}
                <div ref={traceEnd} />
              </ol>
            </ScrollArea>
          )}
        </GlassPanel>
        <GlassPanel
          eyebrow="Outbound · on-call tech"
          title={`${DUAL_AGENT_SCENARIO.outbound.techName} · ${DUAL_AGENT_SCENARIO.outbound.toNumber}`}
          live={phase === "outbound" && running}
        >
          <CallLog
            lines={outbound}
            endRef={outboundEnd}
            empty="Outbound idle until the inbound job is booked."
          />
        </GlassPanel>
        <GlassPanel
          eyebrow="Job card"
          title={card.jobId ? card.jobId : "Filling from tools"}
        >
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {jobFields.map(([label, value]) => (
              <div
                key={label}
                className={cn(
                  "rounded-lg border px-3 py-2",
                  value
                    ? "border-zinc-700/80 bg-zinc-900/50"
                    : "border-zinc-800/60 bg-transparent",
                )}
              >
                <dt className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                  {label}
                </dt>
                <dd className="mt-1 font-mono text-xs text-zinc-100">
                  {value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </GlassPanel>
      </div>
    </section>
  );
}

function CallLog({
  lines,
  endRef,
  empty,
}: {
  lines: TranscriptLine[];
  endRef: RefObject<HTMLDivElement | null>;
  empty: string;
}) {
  if (!lines.length) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ol className="space-y-3">
      {lines.map((line) => (
        <li key={line.id} className="flex gap-3">
          <span
            className={cn(
              "mt-0.5 w-16 shrink-0 font-mono text-[10px] uppercase tracking-wide",
              line.speaker === "caller" && "text-sky-300",
              line.speaker === "tech" && "text-amber-300",
              line.speaker === "agent" && "text-emerald-300",
              line.speaker === "system" && "text-zinc-500",
            )}
          >
            {speakerLabel(line.speaker)}
          </span>
          <p
            className={cn(
              "text-sm leading-6",
              line.speaker === "system"
                ? "font-mono text-xs text-zinc-500"
                : "text-zinc-200",
            )}
          >
            {line.text}
          </p>
        </li>
      ))}
      <div ref={endRef} />
    </ol>
  );
}
