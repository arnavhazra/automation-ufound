"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, RadioTower, Rows4, Settings2 } from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
  { href: "/gauntlet", label: "Gauntlet", icon: FlaskConical },
  { href: "/console", label: "Console", icon: RadioTower },
  { href: "/studio", label: "Studio", icon: Settings2 },
  { href: "/ops", label: "Ops", icon: Rows4 },
];

function NavLinks({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className={cn(compact ? "flex flex-wrap gap-1" : "space-y-2")}>
      {navItems.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
              compact && "px-2 py-1.5",
              active
                ? "bg-zinc-800 text-zinc-50"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function LabNav() {
  return <NavLinks />;
}

export function LabMobileNav() {
  return (
    <div className="border-b border-border bg-card/60 px-4 py-3 backdrop-blur md:hidden">
      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
        Gauntlet lab
      </p>
      <NavLinks compact />
    </div>
  );
}
