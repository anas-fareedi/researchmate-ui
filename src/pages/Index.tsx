import { ArrowLeft, FileText, Loader2, MessagesSquare } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AgentTimeline } from "@/components/AgentTimeline";
import { useAgentActivity } from "@/hooks/use-agent-activity";
import { Header, MODELS } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { SearchBar } from "@/components/SearchBar";
import { ResultCard } from "@/components/ResultCard";
import { QAPanel } from "@/components/QAPanel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";

import {
  askQuestionStream,
  StreamAbortedError,
  newId,
  primeDocCache,
  saveHistoryItem,
  searchDocuments,
  type ChatMessage,
  type HistoryItem,
  type SearchResult,
} from "@/lib/api";

// Heavy / rarely-needed panels are code-split so first paint stays lean.
const PdfViewer = lazy(() => import("@/components/PdfViewer").then((m) => ({ default: m.PdfViewer })));
const HistoryDrawer = lazy(() =>
  import("@/components/HistoryDrawer").then((m) => ({ default: m.HistoryDrawer })),
);
const LibraryDrawer = lazy(() =>
  import("@/components/LibraryDrawer").then((m) => ({ default: m.LibraryDrawer })),
);


const Index = () => {
  const [model, setModel] = useState(MODELS[0]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeDoc, setActiveDoc] = useState<SearchResult | null>(null);
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({});
  const [askingDocId, setAskingDocId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryRefresh, setLibraryRefresh] = useState(0);
  const [pdfOpen, setPdfOpen] = useState(false); // for mobile
  const [rightTab, setRightTab] = useState<"preview" | "qa">("preview");
  const [docStatus, setDocStatus] = useState<"loading" | "ready" | "error">("loading");
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const { steps: activitySteps, runLabel, startRun, begin, complete, fail, finishRun, reset } =
    useAgentActivity();
  const abortRef = useRef<AbortController | null>(null);
  const streamingFrameRef = useRef<number | null>(null);
  const streamingTimerRef = useRef<number | null>(null);
  const lastStreamingRenderRef = useRef(0);
  const latestStreamingTextRef = useRef("");

  const cancelStreamingFrame = useCallback(() => {
    if (streamingFrameRef.current !== null) {
      window.cancelAnimationFrame(streamingFrameRef.current);
      streamingFrameRef.current = null;
    }
    if (streamingTimerRef.current !== null) {
      window.clearTimeout(streamingTimerRef.current);
      streamingTimerRef.current = null;
    }
    latestStreamingTextRef.current = "";
    lastStreamingRenderRef.current = 0;
  }, []);

  // Abort any in-flight answer when the page unmounts.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      cancelStreamingFrame();
    },
    [cancelStreamingFrame],
  );


  const openDoc = useCallback((doc: SearchResult) => {
    setQuery(doc.title);
    setResults([doc]);
    setActiveDoc(doc);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(true);
    setRightTab("preview");
    setDocStatus("loading");
    setStreamingText(null);
    startRun("Preparing document", [
      { id: "fetch", label: "Fetching PDF" },
      { id: "extract", label: "Extracting PDF text" },
      { id: "index", label: "Indexing for Q&A" },
    ]);
    begin("fetch", doc.filename ?? doc.title);
    setLibraryRefresh((n) => n + 1);
  }, [startRun, begin]);

  const handleOpenResult = useCallback((doc: SearchResult) => {
    setActiveDoc(doc);
    setPdfOpen(true);
    setDocStatus("loading");
    setStreamingText(null);
    setRightTab("preview");
    startRun("Preparing document", [
      { id: "fetch", label: "Fetching PDF" },
      { id: "extract", label: "Extracting PDF text" },
      { id: "index", label: "Indexing for Q&A" },
    ]);
    begin("fetch", doc.filename ?? doc.title);
  }, [startRun, begin]);

  // Mirror PDF viewer readiness into the timeline.
  const handleDocStatus = useCallback(
    (status: "loading" | "ready" | "error") => {
      setDocStatus(status);
      if (status === "loading") {
        begin("fetch");
      } else if (status === "ready") {
        complete("fetch");
        complete("extract");
        complete("index");
      } else {
        fail("fetch", "Could not load the PDF");
      }
    },
    [begin, complete, fail],
  );



  const persist = useCallback(
    async (next: { results?: SearchResult[]; threads?: Record<string, ChatMessage[]>; q?: string }) => {
      const id = historyId ?? newId();
      const item: HistoryItem = {
        id,
        query: next.q ?? query,
        createdAt: new Date().toISOString(),
        resultCount: (next.results ?? results).length,
        threads: next.threads ?? threads,
        results: next.results ?? results,
      };
      await saveHistoryItem(item);
      if (!historyId) setHistoryId(id);
      setHistoryRefresh((n) => n + 1);
    },
    [historyId, query, results, threads],
  );

  const searchingRef = useRef(false);
  const runSearch = useCallback(async (q: string) => {
    if (searchingRef.current) return; // ignore double submits — each run makes a new PDF
    searchingRef.current = true;
    abortRef.current?.abort();
    setQuery(q);
    setLoading(true);

    setActiveDoc(null);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(false);
    setStreamingText(null);
    startRun("Researching", [
      { id: "plan", label: "Understanding the query" },
      { id: "research", label: "Researching sources" },
      { id: "report", label: "Generating report PDF" },
      { id: "save", label: "Saving to your library" },
    ]);
    begin("plan", q);
    try {
      complete("plan");
      begin("research");
      const r = await searchDocuments(q, { model });
      complete("research", `${r.length} finding${r.length === 1 ? "" : "s"}`);
      begin("report");
      complete("report");
      begin("save");
      setResults(r);
      const id = newId();
      setHistoryId(id);
      await saveHistoryItem({
        id,
        query: q,
        createdAt: new Date().toISOString(),
        resultCount: r.length,
        threads: {},
        results: r,
      });
      setHistoryRefresh((n) => n + 1);
      setLibraryRefresh((n) => n + 1);
      complete("save");
    } catch (e) {
      finishRun(true, (e as Error).message);
      setLibraryRefresh((n) => n + 1);
      toast.error("Search failed", { description: (e as Error).message });
    } finally {
      searchingRef.current = false;
      setLoading(false);
    }

  }, [model, startRun, begin, complete, finishRun]);

  const stopAnswer = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const closePdf = useCallback(() => {
    setActiveDoc(null);
    setPdfOpen(false);
  }, []);

  const openHistory = useCallback(() => setHistoryOpen(true), []);
  const openLibrary = useCallback(() => setLibraryOpen(true), []);

  const handleAsk = useCallback(
    async (question: string) => {
      if (!activeDoc || askingDocId) return;
      setRightTab("qa");
      const userMsg: ChatMessage = {
        id: newId(),
        role: "user",
        content: question,
        createdAt: new Date().toISOString(),
      };
      const prev = threads[activeDoc.id] ?? [];
      const nextThread = [...prev, userMsg];
      setThreads({ ...threads, [activeDoc.id]: nextThread });
      setAskingDocId(activeDoc.id);
      setStreamingText(null);

      startRun("Answering", [
        { id: "retrieve", label: "Retrieving document context" },
        { id: "reason", label: "Reasoning over the PDF" },
        { id: "answer", label: "Answering" },
      ]);
      begin("retrieve", activeDoc.title);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let partial = "";
      try {
        complete("retrieve");
        begin("reason");
        const answer = await askQuestionStream(activeDoc.id, question, nextThread, {
          signal: controller.signal,
          onFirstToken: () => {
            complete("reason");
            begin("answer");
          },
          onToken: (_chunk, full) => {
            partial = full;
            latestStreamingTextRef.current = full;
            if (streamingFrameRef.current === null && streamingTimerRef.current === null) {
              const queueFrame = () => {
                streamingFrameRef.current = window.requestAnimationFrame((time) => {
                  lastStreamingRenderRef.current = time;
                  streamingFrameRef.current = null;
                  setStreamingText(latestStreamingTextRef.current);
                });
              };
              const remaining = Math.max(0, 50 - (performance.now() - lastStreamingRenderRef.current));
              if (remaining === 0) {
                queueFrame();
              } else {
                streamingTimerRef.current = window.setTimeout(() => {
                  streamingTimerRef.current = null;
                  queueFrame();
                }, remaining);
              }
            }
          },
          onRetry: (attempt) => {
            partial = "";
            cancelStreamingFrame();
            setStreamingText(null);
            begin("reason", `Retrying answer (attempt ${attempt + 1})`);
          },
        });
        complete("answer");
        const finalThread = [...nextThread, answer];
        const finalThreads = { ...threads, [activeDoc.id]: finalThread };
        setThreads(finalThreads);
        cancelStreamingFrame();
        setStreamingText(null);
        await persist({ threads: finalThreads });
      } catch (e) {
        cancelStreamingFrame();
        setStreamingText(null);
        const aborted = e instanceof StreamAbortedError || (e as Error).name === "AbortError";
        finishRun(true, aborted ? "Stopped by you" : (e as Error).message);
        if (aborted) {
          // Keep whatever was streamed so the user doesn't lose the partial answer.
          if (partial.trim()) {
            const stopped: ChatMessage = {
              id: newId(),
              role: "assistant",
              content: `${partial.trim()}\n\n_(stopped)_`,
              createdAt: new Date().toISOString(),
            };
            const finalThreads = { ...threads, [activeDoc.id]: [...nextThread, stopped] };
            setThreads(finalThreads);
            await persist({ threads: finalThreads });
          }
        } else {
          toast.error("Couldn't get answer", { description: (e as Error).message });
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setAskingDocId(null);
      }
    },
    [activeDoc, askingDocId, threads, persist, startRun, begin, complete, finishRun, cancelStreamingFrame],
  );


  const restoreHistory = useCallback(async (item: HistoryItem) => {
    setLoading(true);
    setHistoryId(item.id);
    setQuery(item.query);
    setActiveDoc(null);
    setThreads(item.threads ?? {});
    setPdfOpen(false);
    try {
      // Reuse the documents saved with this entry — re-running the search would
      // generate a brand new (duplicate) PDF on the backend.
      const saved = item.results ?? [];
      if (saved.length) {
        primeDocCache(saved);
        setResults(saved);
        return;
      }
      const r = await searchDocuments(item.query);
      setResults(r);
      await saveHistoryItem({ ...item, resultCount: r.length, results: r });
    } finally {
      setLoading(false);
    }
  }, []);

  const goHome = useCallback(() => {
    abortRef.current?.abort();
    setStreamingText(null);
    reset();
    setQuery("");
    setResults([]);
    setActiveDoc(null);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(false);
  }, [reset]);

  const showResults = query.length > 0 || loading;
  const activeMessages = activeDoc ? threads[activeDoc.id] ?? [] : [];

  return (
    <div className="min-h-screen grid-bg">
      <Header
        model={model}
        onModelChange={setModel}
        onOpenHistory={openHistory}
        onOpenLibrary={openLibrary}
        onUploaded={openDoc}
        onHome={goHome}
      />

      {historyOpen && (
        <Suspense fallback={null}>
          <HistoryDrawer
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            onSelect={restoreHistory}
            refreshKey={historyRefresh}
          />
        </Suspense>
      )}

      {libraryOpen && (
        <Suspense fallback={null}>
          <LibraryDrawer
            open={libraryOpen}
            onOpenChange={setLibraryOpen}
            onSelect={openDoc}
            refreshKey={libraryRefresh}
          />
        </Suspense>
      )}


      {!showResults && <Hero onSearch={runSearch} />}

      {showResults && (
        <main className="container py-3 lg:py-6 h-[calc(100dvh-4rem)] flex flex-col overflow-hidden">
          <div className="mb-3 lg:mb-4 shrink-0">
            <SearchBar initial={query} onSubmit={runSearch} size="compact" />
          </div>


          {/* Mobile back button when PDF is open */}
          {pdfOpen && activeDoc && (
            <div className="lg:hidden mb-3">
              <Button variant="ghost" size="sm" onClick={() => setPdfOpen(false)}>
                <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to results
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 flex-1 min-h-0">
            {/* LEFT */}
            <section className={`${pdfOpen ? "hidden lg:block" : "block"} lg:col-span-7 space-y-4 overflow-y-auto min-h-0 pr-0.5 pb-2`}>

              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
                  Results for "{query}"
                </h2>
                {!loading && (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-accent text-accent-foreground font-medium">
                    {results.length} finding{results.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              {loading && (
                <div className="rounded-2xl border border-primary/30 bg-card p-8 beam-border">
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    <div className="text-sm font-medium">Agent is researching…</div>
                  </div>
                  <div className="mt-4">
                    <AgentTimeline steps={activitySteps} runLabel={runLabel} />
                  </div>
                  <div className="mt-5 space-y-2.5">
                    {[100, 88, 72].map((w, i) => (
                      <div
                        key={w}
                        className="h-3 rounded-full bg-muted animate-pulse"
                        style={{ width: `${w}%`, animationDelay: `${i * 180}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {!loading &&
                results.map((r, i) => (
                  <ResultCard
                    key={r.id}
                    result={r}
                    index={i}
                    active={activeDoc?.id === r.id}
                    onOpen={handleOpenResult}
                  />
                ))}

              {!loading && results.length === 0 && (
                <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
                  No results.
                </div>
              )}
            </section>

            {/* RIGHT — tabbed so Q&A is always one click away, no scrolling */}
            <aside className={`${pdfOpen ? "flex" : "hidden lg:flex"} lg:col-span-5 flex-col h-full min-h-0`}>
              <Tabs
                value={rightTab}
                onValueChange={(v) => setRightTab(v as "preview" | "qa")}
                className="flex-1 flex flex-col min-h-0"
              >
                <TabsList className="grid grid-cols-2 mb-3 shrink-0">
                  <TabsTrigger value="preview" disabled={!activeDoc} className="gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Preview
                  </TabsTrigger>
                  <TabsTrigger value="qa" className="gap-1.5">
                    <MessagesSquare className="w-3.5 h-3.5" /> Q&amp;A
                    {activeDoc && activeMessages.length > 0 && (
                      <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-primary/15 text-primary">
                        {activeMessages.filter((m) => m.role === "user").length}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="preview" className="flex-1 min-h-0 mt-0 data-[state=inactive]:hidden">
                  {activeDoc ? (
                    <Suspense fallback={<div className="h-full rounded-2xl border border-border bg-card grid place-items-center text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /></div>}>
                      <PdfViewer
                        doc={activeDoc}
                        onClose={closePdf}
                        onStatusChange={handleDocStatus}
                      />
                    </Suspense>
                  ) : (
                    <div className="h-full rounded-2xl border border-border bg-card grid place-items-center text-sm text-muted-foreground p-6 text-center">
                      Open a result to preview its PDF here.
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="qa" className="flex-1 min-h-0 mt-0 data-[state=inactive]:hidden">
                  <QAPanel
                    doc={activeDoc}
                    messages={activeMessages}
                    loading={activeDoc ? askingDocId === activeDoc.id : false}
                    preparing={!!activeDoc && docStatus === "loading"}
                    streamingText={streamingText}
                    steps={activitySteps}
                    runLabel={runLabel}
                    onStop={stopAnswer}
                    onAsk={handleAsk}
                  />
                </TabsContent>
              </Tabs>
            </aside>

          </div>
        </main>
      )}

      {!showResults && (
        <footer className="container py-8 text-center text-xs text-muted-foreground">
          ResearchMate · {new Date().getFullYear()}
        </footer>
      )}

    </div>
  );
};

export default Index;
