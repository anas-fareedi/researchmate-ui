import { FileText, Library as LibraryIcon, Download, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { downloadPdfUrl, libraryDocToResult, listDocuments, type LibraryDocument, type SearchResult } from "@/lib/api";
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

  useEffect(() => {
    if (!open) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, refreshKey]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[360px] sm:w-[420px] p-0 flex flex-col">
        <SheetHeader className="px-5 py-4 border-b border-border flex-row items-center justify-between">
          <SheetTitle className="flex items-center gap-2 text-base">
            <LibraryIcon className="w-4 h-4" /> Library
          </SheetTitle>
          <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-3 py-3">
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
