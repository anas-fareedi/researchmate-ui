import { SearchBar } from "./SearchBar";

const SUGGESTIONS = ["crypto based web app", "machine learning ethics", "quantum computing 2025"];

type Props = { onSearch: (q: string) => void };

export function Hero({ onSearch }: Props) {
  return (
    <section className="relative">
      <div className="absolute inset-0 hero-glow pointer-events-none" />
      <div className="container relative py-20 sm:py-28 lg:py-36 max-w-3xl">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-center leading-[1.05]">
          Research anything,{" "}
          <span className="text-gradient">instantly.</span>
        </h1>
        <p className="mt-5 text-center text-base sm:text-lg text-muted-foreground">
          Your AI-powered knowledge engine. Deep insights, verified sources.
        </p>

        <div className="mt-10">
          <SearchBar onSubmit={onSearch} />
        </div>

        <p className="mt-3 text-center text-xs text-muted-foreground">
          Press Enter to search · Powered by AI
        </p>

        <div className="mt-10 flex flex-wrap justify-center gap-2.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSearch(s)}
              className="px-4 py-2 rounded-full text-sm bg-card/70 border border-border hover:border-primary/50 hover:text-primary smooth"
            >
              "{s}"
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
