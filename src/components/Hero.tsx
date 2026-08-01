import { Sparkles } from "lucide-react";
import { SearchBar } from "./SearchBar";

const SUGGESTIONS = ["crypto based web app", "machine learning ethics", "quantum computing 2025"];

const CAPABILITIES = [
  { label: "Retrieval", detail: "Scans sources" },
  { label: "Synthesis", detail: "Builds the report" },
  { label: "Grounded Q&A", detail: "Answers from the PDF" },
];

type Props = { onSearch: (q: string) => void };

export function Hero({ onSearch }: Props) {
  return (
    <section className="relative overflow-hidden">
      {/* Ambient agent field */}
      <div className="absolute inset-0 hero-glow pointer-events-none" />
      <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="aurora animate-drift w-[38rem] h-[38rem] -top-40 -left-32"
          style={{ background: "hsl(var(--primary) / 0.35)" }}
        />
        <div
          className="aurora animate-drift w-[30rem] h-[30rem] -top-24 right-[-8rem]"
          style={{ background: "hsl(var(--primary-glow) / 0.28)", animationDelay: "-6s" }}
        />
        <div
          className="aurora animate-drift w-[26rem] h-[26rem] top-56 left-1/3"
          style={{ background: "hsl(190 90% 55% / 0.18)", animationDelay: "-12s" }}
        />
      </div>

      <div className="container relative py-16 sm:py-24 lg:py-32 max-w-3xl">
        <div className="flex justify-center animate-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 glass px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="status-dot w-1.5 h-1.5 rounded-full bg-[hsl(var(--success))] text-[hsl(var(--success))]" />
            Agent online
            <span className="w-px h-3 bg-border" />
            <Sparkles className="w-3 h-3 text-primary" />
            Retrieval · Synthesis · Q&amp;A
          </span>
        </div>

        <h1
          className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-center leading-[1.05] animate-fade-up"
          style={{ animationDelay: "60ms" }}
        >
          Research anything,{" "}
          <span className="text-gradient-anim">instantly.</span>
        </h1>
        <p
          className="mt-5 text-center text-base sm:text-lg text-muted-foreground animate-fade-up"
          style={{ animationDelay: "140ms" }}
        >
          Your AI research agent reads, reasons and reports — then answers follow-ups from the source.
        </p>

        <div className="mt-10 animate-fade-up" style={{ animationDelay: "220ms" }}>
          <SearchBar onSubmit={onSearch} />
        </div>

        <div
          className="mt-8 grid grid-cols-3 gap-2 sm:gap-3 animate-fade-up"
          style={{ animationDelay: "300ms" }}
        >
          {CAPABILITIES.map((c, i) => (
            <div
              key={c.label}
              className="rounded-xl border border-border/70 glass px-3 py-2.5 text-center"
            >
              <div className="flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce-dot"
                  style={{ animationDelay: `${i * 160}ms` }}
                />
                {c.label}
              </div>
              <div className="mt-0.5 text-[10px] sm:text-[11px] text-muted-foreground">{c.detail}</div>
            </div>
          ))}
        </div>

        <div
          className="mt-8 flex flex-wrap justify-center gap-2.5 animate-fade-up"
          style={{ animationDelay: "380ms" }}
        >
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSearch(s)}
              className="px-4 py-2 rounded-full text-sm glass border border-border hover:border-primary/50 hover:text-primary hover:-translate-y-0.5 smooth"
            >
              "{s}"
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
