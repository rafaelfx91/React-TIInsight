import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 via-violet-600 to-purple-800 shadow-[0_10px_30px_-12px_rgba(139,92,246,0.9)]",
        className
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-[62%] w-[62%]" aria-hidden="true">
        <rect x="3" y="12" width="3.4" height="8" rx="1.2" fill="#f5f3ff" opacity="0.75" />
        <rect x="8.3" y="7" width="3.4" height="13" rx="1.2" fill="#ffffff" />
        <rect x="13.6" y="14" width="3.4" height="6" rx="1.2" fill="#f5f3ff" opacity="0.75" />
        <circle cx="18.6" cy="6" r="2.1" fill="#e9d5ff" />
      </svg>
    </span>
  );
}

export function BrandWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark className="h-10 w-10" />
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-tight text-white">
          TI <span className="text-violet-400">Insight</span>
        </div>
        {!compact && (
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            Análise de atendimento
          </div>
        )}
      </div>
    </div>
  );
}
