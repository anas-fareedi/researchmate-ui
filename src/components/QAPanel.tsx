import { Brain, Loader2, Send, Square } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, SearchResult } from "@/lib/api";
import { AgentTimeline } from "@/components/AgentTimeline";
import type { AgentStep } from "@/hooks/use-agent-activity";
import { Button } from "@/components/ui/button";

type Props = {
  doc: SearchResult | null;
  messages: ChatMessage[];
  loading?: boolean;
  /** Document is still being prepared (downloaded/parsed) — Q&A not ready yet. */
  preparing?: boolean;
  /** Partial assistant text currently streaming in (null when idle). */
  streamingText?: string | null;
  /** Live agent activity steps for the timeline. */
  steps?: AgentStep[];
  runLabel?: string | null;
  onStop?: () => void;
  onAsk: (q: string) => void;
};

export function QAPanel({
  doc,
  messages,
  loading,
  preparing,
  streamingText,
  steps = [],
  runLabel,
  onStop,
  onAsk,
}: Props) {
  const [value, setValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, streamingText]);

  // Keep the composer ready for the next question.
  useEffect(() => {
    if (doc && !preparing && !loading) inputRef.current?.focus();
  }, [doc, preparing, loading]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    if (!q || !doc || loading || preparing) return;
    onAsk(q);
    setValue("");
  };

  const thinking = !!loading;
  const streaming = streamingText !== null && streamingText !== undefined;


  return (
    <div
      className={`relative rounded-2xl border border-border bg-card card-shadow flex flex-col h-full overflow-hidden ${
        thinking ? "beam-border" : ""
      }`}
    >
      <div className="px-4 py-3 border-b border-border flex items-center gap-2.5 shrink-0 bg-gradient-to-r from-primary/[0.06] to-transparent">
        <span className="relative grid place-items-center w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-primary-glow text-primary-foreground shrink-0">
          <Brain className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-sm leading-tight">Research Agent</h3>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 leading-tight">
            <span
              className={`status-dot w-1.5 h-1.5 rounded-full ${
                thinking
                  ? "bg-primary text-primary"
                  : preparing
                    ? "bg-amber-500 text-amber-500"
                    : "bg-[hsl(var(--success))] text-[hsl(var(--success))]"
              }`}
            />
            {thinking ? "Reasoning over the document" : preparing ? "Indexing document" : doc ? "Ready" : "Idle"}
          </p>
        </div>
        {doc && (
          <span className="ml-auto text-[11px] text-muted-foreground truncate max-w-[45%]">
            {doc.title}
          </span>
        )}
      </div>

      {doc && preparing && (
        <div className="px-5 py-2 border-b border-border bg-accent/40 flex items-center gap-2 text-xs text-muted-foreground shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
          Processing document… Q&amp;A will be ready in a moment.
        </div>
      )}

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
        {steps.length > 0 && <AgentTimeline steps={steps} runLabel={runLabel} />}

        {!doc && (
          <EmptyState text="Open a result on the left and the agent will answer questions straight from its contents." />
        )}
        {doc && messages.length === 0 && !loading && !streaming && (
          <EmptyState text="Ask a question about this document to get deeper insights." />
        )}

        {messages.map((m) => (
          <MessageBubble key={m.id} m={m} />
        ))}

        {streaming && (
          <MessageBubble
            m={{
              id: "streaming",
              role: "assistant",
              content: streamingText ?? "",
              createdAt: "",
            }}
            cursor
          />
        )}

        {loading && !streaming && (
          <div className="flex items-center gap-2.5 animate-fade-in">
            <span className="grid place-items-center w-6 h-6 rounded-lg bg-accent text-accent-foreground shrink-0">
              <Brain className="w-3.5 h-3.5" />
            </span>
            <span className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-muted px-3 py-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce-dot"
                  style={{ animationDelay: `${i * 160}ms` }}
                />
              ))}
              <span className="text-xs text-muted-foreground">Thinking</span>
            </span>
          </div>
        )}
      </div>

      <form onSubmit={submit} className="p-3 border-t border-border bg-background/40 shrink-0">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background pl-3 pr-1.5 py-1 focus-within:border-primary/60 focus-within:shadow-[0_0_0_3px_hsl(var(--primary)/0.12)] smooth">
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={
              !doc
                ? "Open a document first"
                : preparing
                  ? "Processing document…"
                  : "Ask the agent about this report…"
            }
            disabled={!doc || loading || preparing}
            className="flex-1 bg-transparent outline-none text-sm py-2 disabled:opacity-50"
          />
          {loading && onStop ? (
            <Button
              type="button"
              size="icon"
              variant="secondary"
              onClick={onStop}
              className="rounded-lg"
              aria-label="Stop generating"
            >
              <Square className="w-3.5 h-3.5" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!doc || loading || preparing || !value.trim()}
              className="rounded-lg bg-gradient-to-r from-primary to-primary-glow text-primary-foreground hover:shadow-[0_0_20px_-4px_hsl(var(--primary)/0.8)] smooth"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </Button>
          )}
        </div>
      </form>


    </div>
  );
}

function MessageBubble({
  m,
  animate,
  onDone,
  onTick,
}: {
  m: ChatMessage;
  animate: boolean;
  onDone: () => void;
  onTick: () => void;
}) {
  const isUser = m.role === "user";
  const displayed = useTypewriter(m.content, animate, { onDone, onTick });
  const showCursor = animate && displayed.length < m.content.length;

  return (
    <div className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"} animate-fade-up`}>
      {!isUser && (
        <span className="grid place-items-center w-6 h-6 mt-0.5 rounded-lg bg-accent text-accent-foreground shrink-0">
          <Brain className="w-3.5 h-3.5" />
        </span>
      )}
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm prose-chat ${
          isUser
            ? "bg-primary text-primary-foreground rounded-br-md shadow-[0_6px_20px_-8px_hsl(var(--primary)/0.7)]"
            : "bg-muted/70 text-foreground rounded-bl-md border border-border/60"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{m.content}</p>
        ) : (
          <>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayed || "\u200B"}</ReactMarkdown>
            {showCursor && (
              <span className="inline-block w-1.5 h-4 -mb-0.5 ml-0.5 bg-primary/70 animate-pulse rounded-sm align-middle" />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Word-by-word reveal for assistant messages. Skips animation when `enabled` is false. */
function useTypewriter(
  full: string,
  enabled: boolean,
  { onDone, onTick }: { onDone: () => void; onTick: () => void },
) {
  const [text, setText] = useState(enabled ? "" : full);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setText(full);
      return;
    }
    // Split into tokens keeping whitespace so markdown structure survives.
    const tokens = full.match(/\s+|\S+/g) ?? [];
    let i = 0;
    setText("");
    doneRef.current = false;

    // Aim for ~20-25 tokens/second — feels like ChatGPT streaming.
    const stepMs = Math.max(15, Math.min(45, 1200 / Math.max(20, tokens.length / 4)));

    const timer = window.setInterval(() => {
      i += 1;
      setText(tokens.slice(0, i).join(""));
      onTick();
      if (i >= tokens.length) {
        window.clearInterval(timer);
        if (!doneRef.current) {
          doneRef.current = true;
          onDone();
        }
      }
    }, stepMs);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, enabled]);

  return text;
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
