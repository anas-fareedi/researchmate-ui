import { Download, ExternalLink, X, Loader2, AlertCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { SearchResult } from "@/lib/api";

type Props = {
  doc: SearchResult;
  onClose: () => void;
};

export function PdfViewer({ doc, onClose }: Props) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    (async () => {
      try {
        const res = await fetch(doc.pdfUrl, { mode: "cors" });
        if (!res.ok) throw new Error(`Failed to fetch PDF (${res.status})`);
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        revoked = url;
        setBlobUrl(url);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load PDF");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [doc.pdfUrl]);

  return (
    <div className="rounded-2xl border border-border bg-card card-shadow flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <h3 className="font-semibold text-sm truncate flex-1">{doc.title}</h3>
        <Button variant="ghost" size="sm" asChild>
          <a href={doc.pdfUrl} target="_blank" rel="noreferrer">
            <ExternalLink className="w-4 h-4 mr-1.5" /> Open
          </a>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <a href={blobUrl ?? doc.pdfUrl} download={`${doc.title || "document"}.pdf`}>
            <Download className="w-4 h-4 mr-1.5" /> Download
          </a>
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div className="flex-1 bg-muted relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading PDF…
          </div>
        )}
        {error && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="w-6 h-6 text-destructive" />
            <p className="text-sm text-muted-foreground max-w-md">
              The PDF couldn't be embedded here ({error}). Your browser may be blocking
              cross-origin PDFs.
            </p>
            <Button variant="default" size="sm" asChild>
              <a href={doc.pdfUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="w-4 h-4 mr-1.5" /> Open in new tab
              </a>
            </Button>
          </div>
        )}
        {blobUrl && !error && (
          <object
            data={blobUrl}
            type="application/pdf"
            className="w-full h-full min-h-[480px]"
            aria-label={doc.title}
          >
            <iframe
              title={doc.title}
              src={blobUrl}
              className="w-full h-full min-h-[480px]"
            />
          </object>
        )}
      </div>
    </div>
  );
}
