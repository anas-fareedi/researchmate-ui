import { ArrowLeft, FileText, Loader2, MessagesSquare } from "lucide-react";
import { lazy, Suspense, useCallback, useState } from "react";
import { Header, MODELS } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { SearchBar } from "@/components/SearchBar";
import { ResultCard } from "@/components/ResultCard";
import { QAPanel } from "@/components/QAPanel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";

import {
  askQuestion,
  newId,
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


  const openDoc = useCallback((doc: SearchResult) => {
    setQuery(doc.title);
    setResults([doc]);
    setActiveDoc(doc);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(true);
    setRightTab("preview");
    setDocStatus("loading");
    setLibraryRefresh((n) => n + 1);
  }, []);



  const persist = useCallback(
    async (next: { results?: SearchResult[]; threads?: Record<string, ChatMessage[]>; q?: string }) => {
      const id = historyId ?? newId();
      const item: HistoryItem = {
        id,
        query: next.q ?? query,
        createdAt: new Date().toISOString(),
        resultCount: (next.results ?? results).length,
        threads: next.threads ?? threads,
      };
      await saveHistoryItem(item);
      if (!historyId) setHistoryId(id);
      setHistoryRefresh((n) => n + 1);
    },
    [historyId, query, results, threads],
  );

  const runSearch = useCallback(async (q: string) => {
    setQuery(q);
    setLoading(true);
    setActiveDoc(null);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(false);
    try {
      const r = await searchDocuments(q);
      setResults(r);
      const id = newId();
      setHistoryId(id);
      await saveHistoryItem({
        id,
        query: q,
        createdAt: new Date().toISOString(),
        resultCount: r.length,
        threads: {},
      });
      setHistoryRefresh((n) => n + 1);
      setLibraryRefresh((n) => n + 1);

    } catch (e) {
      toast.error("Search failed", { description: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAsk = useCallback(
    async (question: string) => {
      if (!activeDoc) return;
      setRightTab("qa");
      const userMsg: ChatMessage = {
        id: newId(),
        role: "user",
        content: question,
        createdAt: new Date().toISOString(),
      };
      const prev = threads[activeDoc.id] ?? [];
      const nextThread = [...prev, userMsg];
      const nextThreads = { ...threads, [activeDoc.id]: nextThread };
      setThreads(nextThreads);
      setAskingDocId(activeDoc.id);
      try {

        const answer = await askQuestion(activeDoc.id, question, nextThread);
        const finalThread = [...nextThread, answer];
        const finalThreads = { ...threads, [activeDoc.id]: finalThread };
        setThreads(finalThreads);
        await persist({ threads: finalThreads });
      } catch (e) {
        toast.error("Couldn't get answer", { description: (e as Error).message });
      } finally {
        setAskingDocId(null);
      }
    },
    [activeDoc, threads, persist],
  );

  const restoreHistory = useCallback(async (item: HistoryItem) => {
    setLoading(true);
    setHistoryId(item.id);
    setQuery(item.query);
    setActiveDoc(null);
    setThreads(item.threads ?? {});
    setPdfOpen(false);
    try {
      const r = await searchDocuments(item.query);
      setResults(r);
    } finally {
      setLoading(false);
    }
  }, []);

  const goHome = () => {
    setQuery("");
    setResults([]);
    setActiveDoc(null);
    setThreads({});
    setHistoryId(null);
    setPdfOpen(false);
  };

  const showResults = query.length > 0 || loading;
  const activeMessages = activeDoc ? threads[activeDoc.id] ?? [] : [];

  return (
    <div className="min-h-screen grid-bg">
      <Header
        model={model}
        onModelChange={setModel}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenLibrary={() => setLibraryOpen(true)}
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
        <main className="container py-4 lg:py-6 lg:h-[calc(100dvh-4rem)] lg:flex lg:flex-col lg:overflow-hidden">
          <div className="mb-4 shrink-0">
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 lg:flex-1 lg:min-h-0">
            {/* LEFT */}
            <section className={`${pdfOpen ? "hidden lg:block" : ""} lg:col-span-7 space-y-4 lg:overflow-y-auto lg:min-h-0 lg:pr-1 lg:pb-2`}>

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
                <div className="rounded-2xl border border-border bg-card p-10 grid place-items-center text-muted-foreground">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              )}

              {!loading &&
                results.map((r) => (
                  <ResultCard
                    key={r.id}
                    result={r}
                    active={activeDoc?.id === r.id}
                    onOpen={() => {
                      setActiveDoc(r);
                      setPdfOpen(true);
                      setDocStatus("loading");
                      setRightTab("preview");
                    }}
                  />
                ))}

              {!loading && results.length === 0 && (
                <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
                  No results.
                </div>
              )}
            </section>

            {/* RIGHT — tabbed so Q&A is always one click away, no scrolling */}
            <aside className={`${!pdfOpen && activeDoc ? "hidden lg:flex" : "flex"} lg:col-span-5 flex-col lg:sticky lg:top-24 lg:self-start h-[75dvh] min-h-[380px] max-h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-7.5rem)] lg:min-h-[420px]`}>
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
                        onClose={() => { setActiveDoc(null); setPdfOpen(false); }}
                        onStatusChange={setDocStatus}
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
                    onAsk={handleAsk}
                  />
                </TabsContent>
              </Tabs>
            </aside>

          </div>
        </main>
      )}

      <footer className="container py-8 text-center text-xs text-muted-foreground">
        ResearchMate · {new Date().getFullYear()}
      </footer>
    </div>
  );
};

export default Index;
