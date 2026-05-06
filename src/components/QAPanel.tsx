import { Brain, Loader2, Send } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, SearchResult } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Props = {
  doc: SearchResult | null;
  messages: ChatMessage[];
  loading?: boolean;
  onAsk: (q: string) => void;
};

export function QAPanel({ doc, messages, loading, onAsk }: Props) {
  const [value, setValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (!q || !doc) return;
    onAsk(q);
    setValue("");
  };

  return (
    <div className="rounded-2xl border border-border bg-card card-shadow flex flex-col h-full overflow-hidden">
      <div className="px-5 py-4 border-b border-border flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-primary" />
        <h3 className="font-semibold">Document Q&amp;A</h3>
        {doc && (
          <span className="ml-auto text-xs text-muted-foreground truncate max-w-[60%]">
            {doc.title}
          </span>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-[280px]">
        {!doc && (
          <EmptyState text="Open a result on the left to start asking questions about it." />
        )}
        {doc && messages.length === 0 && !loading && (
          <EmptyState text="Ask a question about this document to get deeper insights." />
        )}

        {messages.map((m) => (
          <MessageBubble key={m.id} m={m} />
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            Thinking…
          </div>
        )}
      </div>

      <form onSubmit={submit} className="p-3 border-t border-border bg-background/40">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background pl-3 pr-1.5 py-1 focus-within:border-primary/60 smooth">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={doc ? "Ask a question about this report…" : "Open a document first"}
            disabled={!doc || loading}
            className="flex-1 bg-transparent outline-none text-sm py-2 disabled:opacity-50"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!doc || loading || !value.trim()}
            className="rounded-lg bg-gradient-to-r from-primary to-primary-glow text-primary-foreground"
            aria-label="Send"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}

function MessageBubble({ m }: { m: ChatMessage }) {
  const isUser = m.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm prose-chat ${
          isUser
            ? "bg-primary text-primary-foreground rounded-br-md"
            : "bg-muted text-foreground rounded-bl-md"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{m.content}</p>
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
        )}
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="h-full grid place-items-center text-center py-10">
      <div className="max-w-xs">
        <div className="mx-auto w-12 h-12 grid place-items-center rounded-2xl bg-accent text-accent-foreground mb-3">
          <Brain className="w-6 h-6" />
        </div>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
