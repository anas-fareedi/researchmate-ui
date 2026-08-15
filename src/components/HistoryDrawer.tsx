import { Clock, Trash2, Search as SearchIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { clearHistory, deleteHistoryItem, listHistory, type HistoryItem } from "@/lib/api";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSelect: (item: HistoryItem) => void;
  refreshKey?: number;
};

function groupByDate(items: HistoryItem[]) {
  const groups: Record<string, HistoryItem[]> = {};
  const now = new Date();
  for (const it of items) {
    const d = new Date(it.createdAt);
    const sameDay = d.toDateString() === now.toDateString();
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    const isYest = d.toDateString() === yest.toDateString();
    const key = sameDay ? "Today" : isYest ? "Yesterday" : d.toLocaleDateString();
    (groups[key] ||= []).push(it);
  }
  return groups;
}

export function HistoryDrawer({ open, onOpenChange, onSelect, refreshKey }: Props) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (!open) return;
    listHistory()
      .then(setItems)
      .catch((e: Error) => toast.error("Couldn't load history", { description: e.message }));
  }, [open, refreshKey]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => it.query.toLowerCase().includes(q));
  }, [items, filter]);

  const grouped = groupByDate(filtered);

  const remove = async (id: string) => {
    await deleteHistoryItem(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const clearAll = async () => {
    if (!window.confirm("Delete all search history? This cannot be undone.")) return;
    try {
      await clearHistory();
      setItems([]);
      toast.success("History cleared");
    } catch (e) {
      toast.error("Couldn't clear history", { description: (e as Error).message });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[340px] sm:w-[400px] p-0 flex flex-col">
        <SheetHeader className="px-5 py-4 border-b border-border flex-row items-center justify-between">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4" /> History
          </SheetTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAll}
            disabled={items.length === 0}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="w-4 h-4 mr-1.5" /> Clear all
          </Button>
        </SheetHeader>
        <div className="px-3 pt-3">
          <div className="relative">
            <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search history…"
              className="pl-9 h-9"
              aria-label="Search history"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-12 px-6">
              {filter.trim()
                ? "No searches match your filter."
                : "Your past searches and Q\u0026A threads will appear here."}
            </p>
          )}


          {Object.entries(grouped).map(([label, list]) => (
            <div key={label} className="mb-4">
              <div className="px-2 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {label}
              </div>
              <ul className="space-y-1">
                {list.map((it) => {
                  const threadCount = Object.values(it.threads).filter((m) => m.length).length;
                  return (
                    <li key={it.id} className="group flex items-center gap-2 rounded-xl hover:bg-muted smooth">
                      <button
                        onClick={() => {
                          onSelect(it);
                          onOpenChange(false);
                        }}
                        className="flex-1 text-left px-3 py-2.5 min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <SearchIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium truncate">{it.query}</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 pl-[1.375rem]">
                          {it.resultCount} results
                          {threadCount > 0 && ` · ${threadCount} Q&A`}
                        </div>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="opacity-0 group-hover:opacity-100 mr-1"
                        onClick={() => remove(it.id)}
                        aria-label="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
