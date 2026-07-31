import { ArrowRight, FileText } from "lucide-react";
import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import type { SearchResult } from "@/lib/api";

type Props = {
  result: SearchResult;
  onOpen: () => void;
  active?: boolean;
};

export const ResultCard = memo(function ResultCard({ result, onOpen, active }: Props) {
  return (
    <article
      className={`group rounded-2xl border bg-card card-shadow p-5 sm:p-6 smooth cursor-pointer ${
        active ? "border-primary/60 glow-shadow" : "border-border hover:border-primary/40"
      }`}
      onClick={onOpen}
    >
      <div className="flex items-start gap-4">
        <div className="grid place-items-center w-10 h-10 rounded-xl bg-accent text-accent-foreground shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg sm:text-xl font-semibold leading-tight">{result.title}</h3>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-gradient leading-none">{result.confidence}%</div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mt-1">Confidence</div>
        </div>
      </div>

      <div className="mt-4 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-primary-glow"
          style={{ width: `${result.confidence}%` }}
        />
      </div>

      <p className="mt-4 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
        {result.summary}
      </p>

      <div className="mt-5 flex items-center justify-between flex-wrap gap-3">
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
            onOpen();
          }}
          className="text-sm font-medium text-primary inline-flex items-center gap-1 hover:gap-1.5 smooth"
        >
          Open PDF <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
});
