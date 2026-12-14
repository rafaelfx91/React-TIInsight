import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("panel", className)}>
      {(title || actions) && (
        <header className="panel-header">
          <div className="min-w-0">
            {title && (
              <h3 className="text-sm font-semibold tracking-tight text-white sm:text-[15px]">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("px-4 py-4 sm:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  icon,
  accent = "violet",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  accent?: "violet" | "fuchsia" | "indigo" | "emerald" | "amber";
}) {
  const accents: Record<string, string> = {
    violet: "from-violet-500/25 to-transparent text-violet-300",
    fuchsia: "from-fuchsia-500/20 to-transparent text-fuchsia-300",
    indigo: "from-indigo-500/20 to-transparent text-indigo-300",
    emerald: "from-emerald-500/20 to-transparent text-emerald-300",
    amber: "from-amber-500/20 to-transparent text-amber-300",
  };

  return (
    <div className="panel relative overflow-hidden p-4 sm:p-5">
      <div
        className={cn(
          "pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-gradient-to-b blur-2xl",
          accents[accent]
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <div className="mono mt-2 text-2xl font-semibold leading-none text-white sm:text-[28px]">
            {value}
          </div>
          {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {icon && (
          <span className={cn("rounded-xl bg-white/5 p-2 ring-1 ring-white/10", accents[accent])}>
            {icon}
          </span>
        )}
      </div>
    </div>
  );
}
