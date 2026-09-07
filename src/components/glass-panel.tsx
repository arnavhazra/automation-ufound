import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type GlassPanelProps = {
  eyebrow?: string;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  live?: boolean;
};

export function GlassPanel({
  eyebrow,
  title,
  actions,
  children,
  className,
  bodyClassName,
  live,
}: GlassPanelProps) {
  return (
    <section
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-950/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-md",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              {eyebrow}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            {live ? (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
            ) : null}
            <h2 className="truncate text-sm font-medium text-zinc-100">{title}</h2>
          </div>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      <div className={cn("min-h-0 flex-1 overflow-auto p-4", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}
