import { ArrowRight, FileText } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { SearchResult } from "@/lib/api";

type Props = {
  result: SearchResult;
  onOpen: (result: SearchResult) => void;
  active?: boolean;
  index?: number;
};

export const ResultCard = memo(function ResultCard({ result, onOpen, active, index = 0 }: Props) {
  // Animate the confidence meter filling in — reads as the agent scoring the result.
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setFill(result.confidence), 80 + index * 60);
    return () => window.clearTimeout(t);
  }, [result.confidence, index]);

  return (
    <article
      className={`group relative rounded-2xl border bg-card card-shadow p-5 sm:p-6 hover-lift cursor-pointer animate-fade-up overflow-hidden ${
        active
          ? "border-primary/60 glow-shadow"
          : "border-border hover:border-primary/40 hover:shadow-[0_10px_40px_-16px_hsl(var(--primary)/0.45)]"
      }`}
      style={{ animationDelay: `${Math.min(index, 6) * 70}ms` }}
      onClick={() => onOpen(result)}
    >
      {/* Cursor-agnostic sheen on hover */}
      <div
        aria-hidden
        className="absolute inset-0 opacity-0 group-hover:opacity-100 smooth pointer-events-none"
        style={{
          background:
            "radial-gradient(600px circle at 20% 0%, hsl(var(--primary) / 0.07), transparent 45%)",
        }}
      />

      <div className="relative flex items-start gap-4">
        <div className="grid place-items-center w-10 h-10 rounded-xl bg-accent text-accent-foreground shrink-0 group-hover:scale-105 smooth">
          <FileText className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg sm:text-xl font-semibold leading-tight group-hover:text-primary smooth">
            {result.title}
          </h3>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-gradient leading-none">{result.confidence}%</div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mt-1">Confidence</div>
        </div>
      </div>

      <div className="relative mt-4 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-primary-glow transition-[width] duration-700 ease-out"
          style={{ width: `${fill}%` }}
        />
      </div>

      <p className="relative mt-4 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
        {result.summary}
      </p>

      <div className="relative mt-5 flex items-center justify-between flex-wrap gap-3">
        <div className="flex flex-wrap gap-2">
          {result.tags.map((t) => (
            <Badge key={t} variant="secondary" className="rounded-full font-normal">
              {t}
            </Badge>
          ))}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpen(result);
          }}
          className="text-sm font-medium text-primary inline-flex items-center gap-1 hover:gap-1.5 smooth"
        >
          Open PDF <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
});
