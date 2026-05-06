import { ArrowRight, Search } from "lucide-react";
import { useState, FormEvent } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  initial?: string;
  onSubmit: (q: string) => void;
  size?: "hero" | "compact";
  placeholder?: string;
};

export function SearchBar({ initial = "", onSubmit, size = "hero", placeholder }: Props) {
  const [value, setValue] = useState(initial);

  const handle = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (q) onSubmit(q);
  };

  const isHero = size === "hero";

  return (
    <form
      onSubmit={handle}
      className={`group relative flex items-center gap-2 w-full rounded-2xl border border-border bg-card/80 backdrop-blur card-shadow smooth focus-within:glow-shadow ${
        isHero ? "p-2 pl-5" : "p-1.5 pl-4"
      }`}
    >
      <Search className={`text-muted-foreground shrink-0 ${isHero ? "w-5 h-5" : "w-4 h-4"}`} />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder ?? "Ask anything…"}
        className={`flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70 ${
          isHero ? "text-base sm:text-lg py-2" : "text-sm py-1.5"
        }`}
        aria-label="Search query"
      />
      <Button
        type="submit"
        size={isHero ? "lg" : "sm"}
        className={`rounded-xl ${isHero ? "px-5" : ""} bg-gradient-to-r from-primary to-primary-glow text-primary-foreground hover:opacity-90`}
      >
        {isHero ? "Explore" : "Go"}
        <ArrowRight className={`ml-1.5 ${isHero ? "w-4 h-4" : "w-3.5 h-3.5"}`} />
      </Button>
    </form>
  );
}
