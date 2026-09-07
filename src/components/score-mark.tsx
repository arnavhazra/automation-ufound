import type { ScoreMark } from "@/lib/types";
import { cn } from "@/lib/utils";

const MARK_CLASS: Record<ScoreMark, string> = {
  pass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  fail: "border-red-500/40 bg-red-500/10 text-red-400",
  na: "border-border bg-muted/40 text-muted-foreground",
};

const MARK_LABEL: Record<ScoreMark, string> = {
  pass: "Pass",
  fail: "Fail",
  na: "n/a",
};

export function ScoreMarkBadge({
  mark,
  label,
  className,
}: {
  mark: ScoreMark;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide",
        MARK_CLASS[mark],
        className,
      )}
    >
      {label ? `${label} ${MARK_LABEL[mark]}` : MARK_LABEL[mark]}
    </span>
  );
}

export function HostilityBadge({
  hostility,
}: {
  hostility: "low" | "medium" | "high";
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide",
        hostility === "high" && "border-red-500/40 text-red-400",
        hostility === "medium" && "border-amber-500/40 text-amber-300",
        hostility === "low" && "border-border text-muted-foreground",
      )}
    >
      {hostility}
    </span>
  );
}
