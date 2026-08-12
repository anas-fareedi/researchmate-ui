import { FileText, Library as LibraryIcon, Download, RefreshCw, Sparkles, Upload, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  clearLibrary,
  deleteDocument,
  downloadPdfUrl,
  libraryDocToResult,
  listDocuments,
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

  const generated = useMemo(
    () => items.filter((d) => (d.source || "").toLowerCase() === "research"),
    [items],
  );
  const uploaded = useMemo(
    () => items.filter((d) => (d.source || "").toLowerCase() !== "research"),
    [items],
  );

  const removeOne = async (doc: LibraryDocument) => {
    try {
      await deleteDocument(doc.documentId);
      setItems((prev) => prev.filter((i) => i.documentId !== doc.documentId));
      toast.success("Removed from library");
    } catch (e) {
      toast.error("Couldn't remove document", { description: (e as Error).message });
    }
  };

  const clearTab = async (kind: "research" | "upload") => {
    const label = kind === "research" ? "generated" : "uploaded";
    if (!window.confirm(`Remove all ${label} PDFs from your library?`)) return;
    try {
      await clearLibrary(kind);
      setItems((prev) =>
        prev.filter((d) =>
          kind === "research"
            ? (d.source || "").toLowerCase() !== "research"
            : (d.source || "").toLowerCase() === "research",
        ),
      );
      toast.success(`Cleared ${label} PDFs`);
    } catch (e) {
      toast.error("Couldn't clear library", { description: (e as Error).message });
    }
  };

  const renderList = (list: LibraryDocument[], emptyText: string, kind: "research" | "upload") => {
    if (!loading && list.length === 0) {
      return (
        <p className="text-sm text-muted-foreground text-center py-12 px-6">{emptyText}</p>
      );
    }
    return (
      <>
        {list.length > 0 && (
          <div className="flex justify-end mb-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => clearTab(kind)}
            >
              <Trash2 className="w-4 h-4 mr-1.5" /> Clear all
            </Button>
          </div>
        )}
        <ul className="space-y-1">
          {list.map((d) => (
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
                className="opacity-0 group-hover:opacity-100 p-2 rounded-md hover:bg-accent smooth"
                aria-label="Download"
                onClick={(e) => e.stopPropagation()}
              >
                <Download className="w-4 h-4" />
              </a>
              <Button
                variant="ghost"
                size="icon"
                className="opacity-0 group-hover:opacity-100 mr-1 text-destructive hover:text-destructive"
                onClick={() => removeOne(d)}
                aria-label="Remove"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </li>
          ))}
        </ul>
      </>
    );
  };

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

        <Tabs defaultValue="generated" className="flex-1 flex flex-col min-h-0">
          <TabsList className="mx-3 mt-3 grid grid-cols-2">
            <TabsTrigger value="generated" className="gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Generated
              <span className="ml-1 text-[10px] text-muted-foreground">{generated.length}</span>
            </TabsTrigger>
            <TabsTrigger value="uploaded" className="gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Uploaded
              <span className="ml-1 text-[10px] text-muted-foreground">{uploaded.length}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="generated" className="flex-1 overflow-y-auto px-3 py-3 mt-0">
            {renderList(generated, "No generated PDFs yet. Run a research query to create one.", "research")}
          </TabsContent>
          <TabsContent value="uploaded" className="flex-1 overflow-y-auto px-3 py-3 mt-0">
            {renderList(uploaded, "No uploaded PDFs yet. Upload one to get started.", "upload")}
          </TabsContent>
        </Tabs>
      </SheetContent>

    </Sheet>
  );
}
