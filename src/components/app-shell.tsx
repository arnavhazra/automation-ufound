import Link from "next/link";
import type { ReactNode } from "react";

import { formatApexStamp, isAfterHours, LAB_NOW } from "@/lib/clock";

import { LabMobileNav, LabNav } from "@/components/lab-nav";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const afterHours = isAfterHours(LAB_NOW);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card/60 p-6 backdrop-blur md:block">
        <Link href="/" className="mb-8 block">
          <p className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
            Internal lab
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Gauntlet</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Apex Comfort specimen. Prompt evals, then dual-agent dispatch.
          </p>
        </Link>
        <LabNav />
      </aside>
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <LabMobileNav />
        <header className="hidden items-center justify-between border-b border-border bg-card/40 px-6 py-3 md:flex">
          <div className="flex items-center gap-3 font-mono text-[11px] tracking-wide text-muted-foreground">
            <span>{formatApexStamp(LAB_NOW)}</span>
            <span className="text-border">/</span>
            <span>Apex Comfort</span>
            <span className="text-border">/</span>
            <span>{afterHours ? "After hours" : "Business hours"}</span>
          </div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            Agency lab · not a customer site
          </p>
        </header>
        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
