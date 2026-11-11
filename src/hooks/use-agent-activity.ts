import { useCallback, useMemo, useRef, useState } from "react";

export type StepStatus = "pending" | "active" | "done" | "error";

export type AgentStep = {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
  /** ms spent in the active state, filled once the step settles. */
  durationMs?: number;
};

type StepSeed = { id: string; label: string; detail?: string };

/**
 * Tiny state machine driving the agent activity timeline.
 * A "run" is a sequence of named steps; steps advance, complete, or fail.
 */
export function useAgentActivity() {
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [runLabel, setRunLabel] = useState<string | null>(null);
  const startedAt = useRef<Record<string, number>>({});

  const reset = useCallback(() => {
    startedAt.current = {};
    setSteps([]);
    setRunLabel(null);
  }, []);

  /** Begin a new run with a known list of steps (all pending). */
  const startRun = useCallback((label: string, seeds: StepSeed[]) => {
    startedAt.current = {};
    setRunLabel(label);
    setSteps(seeds.map((s) => ({ ...s, status: "pending" as const })));
  }, []);

  const patch = useCallback((id: string, next: Partial<AgentStep>) => {
    setSteps((prev) => {
      const exists = prev.some((s) => s.id === id);
      const base = exists
        ? prev
        : [...prev, { id, label: id, status: "pending" as const }];
      return base.map((s) => (s.id === id ? { ...s, ...next } : s));
    });
  }, []);

  /** Mark a step active; any earlier active step is completed. */
  const begin = useCallback((id: string, detail?: string) => {
    startedAt.current[id] = performance.now();
    setSteps((prev) => {
      const exists = prev.some((s) => s.id === id);
      const list = exists ? prev : [...prev, { id, label: id, status: "pending" as const }];
      return list.map((s) => {
        if (s.id === id) return { ...s, status: "active" as const, detail: detail ?? s.detail };
        if (s.status === "active") return { ...s, status: "done" as const };
        return s;
      });
    });
  }, []);

  const complete = useCallback(
    (id: string, detail?: string) => {
      const t0 = startedAt.current[id];
      patch(id, {
        status: "done",
        detail,
        durationMs: t0 ? Math.round(performance.now() - t0) : undefined,
      });
    },
    [patch],
  );

  const fail = useCallback(
    (id: string, detail?: string) => {
      const t0 = startedAt.current[id];
      patch(id, {
        status: "error",
        detail,
        durationMs: t0 ? Math.round(performance.now() - t0) : undefined,
      });
    },
    [patch],
  );

  /** Settle the run: any active step becomes done (or error when the run failed). */
  const finishRun = useCallback((failed = false, detail?: string) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.status === "active"
          ? { ...s, status: failed ? ("error" as const) : ("done" as const), detail: detail ?? s.detail }
          : s.status === "pending" && failed
            ? { ...s, status: "pending" as const }
            : s,
      ),
    );
  }, []);

  return useMemo(
    () => ({ steps, runLabel, startRun, begin, complete, fail, finishRun, reset }),
    [steps, runLabel, startRun, begin, complete, fail, finishRun, reset],
  );
}
