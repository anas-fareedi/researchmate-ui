import { FileText, Library as LibraryIcon, Download, RefreshCw, HandHeart, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  claimDocument,
  downloadPdfUrl,
  libraryDocToResult,
  listDocuments,
  listUnclaimedDocuments,
  type LibraryDocument,
  type SearchResult,
} from "@/lib/api";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSelect: (doc: SearchResult) => void;
  refreshKey?: number;
};

export function LibraryDrawer({ open, onOpenChange, onSelect, refreshKey }: Props) {
  const [items, setItems] = useState<LibraryDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [showClaim, setShowClaim] = useState(false);
  const [unclaimed, setUnclaimed] = useState<LibraryDocument[]>([]);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const docs = await listDocuments(100);
      setItems(docs);
    } catch (e) {
      toast.error("Couldn't load library", { description: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const loadUnclaimed = async () => {
    setClaimLoading(true);
    try {
      const docs = await listUnclaimedDocuments(200);
      setUnclaimed(docs);
      if (docs.length === 0) toast.info("No unclaimed documents found");
    } catch (e) {
      toast.error("Couldn't load unclaimed docs", { description: (e as Error).message });
    } finally {
      setClaimLoading(false);
    }
  };

  const claim = async (doc: LibraryDocument) => {
    setClaimingId(doc.documentId);
    try {
      await claimDocument(doc);
      toast.success("Claimed", { description: doc.filename });
      setUnclaimed((prev) => prev.filter((d) => d.documentId !== doc.documentId));
      load();
    } catch (e) {
      toast.error("Claim failed", { description: (e as Error).message });
    } finally {
      setClaimingId(null);
    }
  };

  useEffect(() => {
    if (!open) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, refreshKey]);

  useEffect(() => {
    if (showClaim) loadUnclaimed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showClaim]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[360px] sm:w-[420px] p-0 flex flex-col">
        <SheetHeader className="px-5 py-4 border-b border-border flex-row items-center justify-between">
          <SheetTitle className="flex items-center gap-2 text-base">
            <LibraryIcon className="w-4 h-4" /> Library
          </SheetTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowClaim((s) => !s)}
              aria-label="Claim previous uploads"
              title="Claim previous uploads"
            >
              <HandHeart className={`w-4 h-4 ${showClaim ? "text-primary" : ""}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {showClaim && (
            <div className="mb-3 rounded-xl border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-medium">Claim previous uploads</div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={loadUnclaimed}
                  disabled={claimLoading}
                  className="h-7 px-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${claimLoading ? "animate-spin" : ""}`} />
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground mb-2 leading-snug">
                These are PDFs on the backend with no recorded owner. Claim only the ones you uploaded —
                anything you claim will appear in your library.
              </p>
              {claimLoading && unclaimed.length === 0 && (
                <div className="text-xs text-muted-foreground py-2 text-center">Loading…</div>
              )}
              {!claimLoading && unclaimed.length === 0 && (
                <div className="text-xs text-muted-foreground py-2 text-center">Nothing to claim.</div>
              )}
              <ul className="space-y-1">
                {unclaimed.map((d) => (
                  <li
                    key={d.documentId}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-background border border-border"
                  >
                    <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium truncate">{d.filename}</div>
                      {d.createdAt && (
                        <div className="text-[10px] text-muted-foreground">
                          {new Date(d.createdAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-xs"
                      disabled={claimingId === d.documentId}
                      onClick={() => claim(d)}
                    >
                      {claimingId === d.documentId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        "Claim"
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && items.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-12 px-6">
              No documents yet. Run a research query or upload a PDF.
            </p>
          )}

          <ul className="space-y-1">
            {items.map((d) => (
              <li
                key={d.documentId}
                className="group flex items-center gap-2 rounded-xl hover:bg-muted smooth"
              >
                <button
                  onClick={() => {
                    onSelect(libraryDocToResult(d));
                    onOpenChange(false);
                  }}
                  className="flex-1 text-left px-3 py-2.5 min-w-0"
                >
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="text-sm font-medium truncate">{d.filename}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 pl-[1.375rem]">
                    {d.createdAt ? new Date(d.createdAt).toLocaleString() : d.source}
                  </div>
                </button>
                <a
                  href={d.supabaseUrl || downloadPdfUrl(d.filename)}
                  target="_blank"
                  rel="noreferrer"
                  className="opacity-0 group-hover:opacity-100 mr-1 p-2 rounded-md hover:bg-accent smooth"
                  aria-label="Download"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Download className="w-4 h-4" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
