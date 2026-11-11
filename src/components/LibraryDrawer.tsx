import {
  Check,
  Download,
  FileText,
  Library as LibraryIcon,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { LibraryPdfThumbnail } from "@/components/LibraryPdfThumbnail";
import {
  clearLibrary,
  deleteDocument,
  downloadLibraryPdf,
  libraryDocToResult,
  listDocuments,
  renameDocument,
  setDocumentPinned,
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

const displayName = (d: LibraryDocument) => d.title || d.filename;

export function LibraryDrawer({ open, onOpenChange, onSelect, refreshKey }: Props) {
  const [items, setItems] = useState<LibraryDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await listDocuments(100));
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

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const matched = q
      ? items.filter((d) => `${displayName(d)} ${d.filename}`.toLowerCase().includes(q))
      : items;
    return [...matched].sort(
      (a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt.localeCompare(a.createdAt),
    );
  }, [items, filter]);

  const generated = useMemo(
    () => visible.filter((d) => (d.source || "").toLowerCase() === "research"),
    [visible],
  );
  const uploaded = useMemo(
    () => visible.filter((d) => (d.source || "").toLowerCase() !== "research"),
    [visible],
  );

  const patch = (id: string, next: Partial<LibraryDocument>) =>
    setItems((prev) => prev.map((d) => (d.documentId === id ? { ...d, ...next } : d)));

  const removeOne = async (doc: LibraryDocument) => {
    try {
      await deleteDocument(doc.documentId);
      setItems((prev) => prev.filter((i) => i.documentId !== doc.documentId));
      toast.success("Removed from library");
    } catch (e) {
      toast.error("Couldn't remove document", { description: (e as Error).message });
    }
  };

  const togglePin = async (doc: LibraryDocument) => {
    const next = !doc.pinned;
    patch(doc.documentId, { pinned: next }); // optimistic
    try {
      await setDocumentPinned(doc.documentId, next);
    } catch (e) {
      patch(doc.documentId, { pinned: !next });
      toast.error("Couldn't update pin", { description: (e as Error).message });
    }
  };

  const commitRename = async (doc: LibraryDocument) => {
    const value = draftName.trim();
    setEditingId(null);
    if (!value || value === displayName(doc)) return;
    try {
      const saved = await renameDocument(doc.documentId, value);
      patch(doc.documentId, { title: saved });
    } catch (e) {
      toast.error("Couldn't rename document", { description: (e as Error).message });
    }
  };

  const downloadOne = async (doc: LibraryDocument) => {
    setDownloadingId(doc.documentId);
    try {
      await downloadLibraryPdf(doc);
    } catch (e) {
      toast.error("Download failed", { description: (e as Error).message });
    } finally {
      setDownloadingId(null);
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
        <p className="text-sm text-muted-foreground text-center py-12 px-6">
          {filter.trim() ? "No documents match your search." : emptyText}
        </p>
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
        <ul className="space-y-2">
          {list.map((d) => (
            <li
              key={d.documentId}
              className="rounded-lg border border-border bg-card/60 p-2.5 transition-colors hover:bg-muted/50"
            >
              {editingId === d.documentId ? (
                <div className="flex min-w-0 items-center gap-1.5 py-1">
                  <Input
                    autoFocus
                    value={draftName}
                    maxLength={120}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(d);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="h-8 text-sm"
                    aria-label="Document name"
                  />
                  <Button size="icon" variant="ghost" onClick={() => commitRename(d)} aria-label="Save name">
                    <Check className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setEditingId(null)} aria-label="Cancel">
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="min-w-0">
                  <button
                    onClick={() => {
                      onSelect(libraryDocToResult(d));
                      onOpenChange(false);
                    }}
                    className="flex w-full min-w-0 items-start gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <LibraryPdfThumbnail doc={d} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start gap-2">
                        {d.pinned ? (
                          <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        ) : (
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug">
                          {displayName(d)}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">
                        {d.createdAt ? new Date(d.createdAt).toLocaleString() : d.source}
                      </div>
                      <StatusBadge status={d.researchStatus} />
                    </div>
                  </button>
                  <div className="mt-2 grid grid-cols-4 gap-1 border-t border-border pt-2" role="group" aria-label={`Actions for ${displayName(d)}`}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 min-w-0 flex-col gap-0.5 px-1 text-[10px] font-normal"
                      onClick={() => togglePin(d)}
                      aria-label={d.pinned ? "Unpin" : "Pin"}
                      title={d.pinned ? "Unpin document" : "Pin document"}
                    >
                      {d.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                      <span>{d.pinned ? "Unpin" : "Pin"}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 min-w-0 flex-col gap-0.5 px-1 text-[10px] font-normal"
                      onClick={() => {
                        setDraftName(displayName(d));
                        setEditingId(d.documentId);
                      }}
                      aria-label="Rename"
                      title="Rename document"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Rename</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 min-w-0 flex-col gap-0.5 px-1 text-[10px] font-normal"
                      aria-label="Download"
                      title="Download PDF"
                      disabled={downloadingId === d.documentId}
                      onClick={() => void downloadOne(d)}
                    >
                      <Download className={`h-3.5 w-3.5 ${downloadingId === d.documentId ? "animate-pulse" : ""}`} />
                      <span>Download</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 min-w-0 flex-col gap-0.5 px-1 text-[10px] font-normal text-destructive hover:text-destructive"
                      onClick={() => removeOne(d)}
                      aria-label="Remove"
                      title="Remove document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[360px] sm:w-[440px] p-0 flex flex-col">
        <SheetHeader className="px-5 py-4 border-b border-border flex-row items-center justify-between">
          <SheetTitle className="flex items-center gap-2 text-base">
            <LibraryIcon className="w-4 h-4" /> Library
          </SheetTitle>
          <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </SheetHeader>

        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search documents…"
              className="pl-9 h-9"
              aria-label="Search documents"
            />
          </div>
        </div>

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

function StatusBadge({ status }: { status: LibraryDocument["researchStatus"] }) {
  const config = {
    researching: { label: "Researching", variant: "secondary" as const },
    completed: { label: "Ready", variant: "outline" as const },
    failed: { label: "Failed", variant: "destructive" as const },
  }[status];
  return (
    <Badge variant={config.variant} className="mt-1 px-1.5 py-0 text-[10px] font-medium">
      {config.label}
    </Badge>
  );
}
