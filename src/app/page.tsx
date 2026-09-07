import Link from "next/link";

import { formatApexStamp, LAB_NOW } from "@/lib/clock";

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center p-6 md:p-8">
      <div className="w-full max-w-3xl rounded-2xl border border-border bg-card p-8 shadow-sm md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            Internal agency lab
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {formatApexStamp(LAB_NOW)}
          </p>
        </div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight">
          Gauntlet Voice Lab
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
          Specimen: Apex Comfort inbound, prompt v11 live on purpose. Run the
          eight hostile personas, patch the gas/CO miss in Studio, then prove
          the dual-agent dispatch loop.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/gauntlet"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Run the Gauntlet
          </Link>
          <Link
            href="/studio"
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Open Prompt Studio
          </Link>
        </div>
      </div>
    </div>
  );
}
