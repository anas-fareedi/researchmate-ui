import { ArrowRight, Search } from "lucide-react";
import { useState, useEffect, useRef, FormEvent } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  initial?: string;
  onSubmit: (q: string) => void;
  size?: "hero" | "compact";
  placeholder?: string;
};

const ROTATING = [
  "Ask the agent anything…",
  "Summarise quantum computing in 2025…",
  "Compare vector databases for RAG…",
  "Explain machine learning ethics…",
];

/** Types out a rotating set of prompts so the input feels alive. */
function useRotatingPlaceholder(enabled: boolean) {
  const [text, setText] = useState(ROTATING[0]);
  const state = useRef({ phrase: 0, char: ROTATING[0].length, deleting: false });

  useEffect(() => {
    if (!enabled) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let timer: number;
    const tick = () => {
      const s = state.current;
      const full = ROTATING[s.phrase];
      s.char += s.deleting ? -1 : 1;
      setText(full.slice(0, s.char));

      let delay = s.deleting ? 28 : 55;
      if (!s.deleting && s.char === full.length) {
        delay = 2200;
        s.deleting = true;
      } else if (s.deleting && s.char === 0) {
        s.deleting = false;
        s.phrase = (s.phrase + 1) % ROTATING.length;
        delay = 350;
      }
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, 2200);
    return () => window.clearTimeout(timer);
  }, [enabled]);

  return text;
}

export function SearchBar({ initial = "", onSubmit, size = "hero", placeholder }: Props) {
  const [value, setValue] = useState(initial);
  const [focused, setFocused] = useState(false);
  const isHero = size === "hero";
  const rotating = useRotatingPlaceholder(isHero && !placeholder && value.length === 0);

  const handle = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (q) onSubmit(q);
  };

  return (
    <form
      onSubmit={handle}
      className={`group relative flex items-center gap-2 w-full rounded-2xl border border-border glass card-shadow smooth focus-within:glow-shadow focus-within:border-primary/50 ${
        focused ? "beam-border" : ""
      } ${isHero ? "p-2 pl-5" : "p-1.5 pl-4"}`}
    >
      <Search
        className={`shrink-0 smooth ${focused ? "text-primary" : "text-muted-foreground"} ${
          isHero ? "w-5 h-5" : "w-4 h-4"
        }`}
      />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder ?? (isHero ? rotating : "Ask anything…")}
        className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70 ${
          isHero ? "text-base sm:text-lg py-2" : "text-sm py-1.5"
        }`}
        aria-label="Search query"
      />
      <Button
        type="submit"
        size={isHero ? "lg" : "sm"}
        className={`rounded-xl ${isHero ? "px-5" : ""} bg-gradient-to-r from-primary to-primary-glow text-primary-foreground hover:opacity-90 hover:shadow-[0_0_24px_-4px_hsl(var(--primary)/0.7)] smooth`}
      >
        {isHero ? "Explore" : "Go"}
        <ArrowRight
          className={`ml-1.5 group-focus-within:translate-x-0.5 smooth ${isHero ? "w-4 h-4" : "w-3.5 h-3.5"}`}
        />
      </Button>
    </form>
  );
}
