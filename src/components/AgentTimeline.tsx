import { AlertCircle, Check, ChevronDown, Loader2, Circle } from "lucide-react";
import { memo, useEffect, useState } from "react";
import type { AgentStep } from "@/hooks/use-agent-activity";

type Props = {
  steps: AgentStep[];
  runLabel?: string | null;
  className?: string;
};

const fmt = (ms?: number) =>
  ms === undefined ? "" : ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;

/** Collapsible timeline of what the agent is doing right now. */
export const AgentTimeline = memo(function AgentTimeline({ steps, runLabel, className = "" }: Props) {
  const [open, setOpen] = useState(true);

  const { active, failed, doneCount } = steps.reduce(
    (summary, step) => {
      if (step.status === "active") summary.active = step;
      if (step.status === "error") summary.failed = true;
      if (step.status === "done") summary.doneCount += 1;
      return summary;
    },
    { active: undefined as AgentStep | undefined, failed: false, doneCount: 0 },
  );
  const running = !!active;

  // Auto-collapse shortly after a successful run settles; reopen on new activity.
  useEffect(() => {
    if (running || failed) {
      setOpen(true);
      return;
    }
    if (steps.length === 0) return;
    const t = window.setTimeout(() => setOpen(false), 2500);
    return () => window.clearTimeout(t);
  }, [running, failed, steps.length]);

  if (steps.length === 0) return null;

  const headline = active?.label ?? (failed ? "Run failed" : runLabel ?? "Agent run complete");

  return (
    <div
      className={`rounded-xl border border-border bg-card/70 overflow-hidden ${
        running ? "beam-border" : ""
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <span
          className={`status-dot w-1.5 h-1.5 rounded-full shrink-0 ${
            failed
              ? "bg-destructive text-destructive"
              : running
                ? "bg-primary text-primary"
                : "bg-[hsl(var(--success))] text-[hsl(var(--success))]"
          }`}
        />
        <span className="text-xs font-medium truncate">{headline}</span>
        <span className="ml-auto text-[10px] text-muted-foreground tabular-nums shrink-0">
          {doneCount}/{steps.length}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ol className="px-3 pb-2.5 space-y-1.5">
          {steps.map((s, i) => (
            <li key={s.id} className="flex items-start gap-2 animate-fade-in">
              <span className="relative flex flex-col items-center shrink-0 pt-0.5">
                <StepIcon status={s.status} />
                {i < steps.length - 1 && (
                  <span
                    className={`w-px flex-1 min-h-3 mt-1 ${
                      s.status === "done" ? "bg-primary/40" : "bg-border"
                    }`}
                  />
                )}
              </span>
              <span className="min-w-0 flex-1 pb-0.5">
                <span
                  className={`block text-[11px] leading-tight ${
                    s.status === "pending"
                      ? "text-muted-foreground/60"
                      : s.status === "error"
                        ? "text-destructive"
                        : s.status === "active"
                          ? "text-foreground font-medium"
                          : "text-muted-foreground"
                  }`}
                >
                  {s.label}
                  {s.durationMs !== undefined && s.status !== "active" && (
                    <span className="ml-1.5 text-[10px] text-muted-foreground/70 tabular-nums">
                      {fmt(s.durationMs)}
                    </span>
                  )}
                </span>
                {s.detail && (
                  <span className="block text-[10px] text-muted-foreground/80 truncate">{s.detail}</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
});

function StepIcon({ status }: { status: AgentStep["status"] }) {
  if (status === "active")
    return <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" aria-label="in progress" />;
  if (status === "done")
    return (
      <span className="grid place-items-center w-3.5 h-3.5 rounded-full bg-primary/15 text-primary">
        <Check className="w-2.5 h-2.5" aria-label="done" />
      </span>
    );
  if (status === "error")
    return <AlertCircle className="w-3.5 h-3.5 text-destructive" aria-label="failed" />;
  return <Circle className="w-3.5 h-3.5 text-muted-foreground/40" aria-label="pending" />;
}
