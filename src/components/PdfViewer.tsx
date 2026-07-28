import { Download, X, Loader2, AlertCircle, ZoomIn, ZoomOut, RefreshCw } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fetchPdfBlobUrl, type SearchResult } from "@/lib/api";

// Load worker from unpkg — mirrors all pdfjs-dist versions (cdnjs lags behind).
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = {
  doc: SearchResult;
  onClose: () => void;
};

// Stable Document options prevent react-pdf from reloading the file on every render.
const PDF_OPTIONS = {
  cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjs.version}/cmaps/`,
  cMapPacked: true,
} as const;

// Windowed page — only mount the canvas when scrolled into view.
const LazyPage = memo(function LazyPage({
  pageNumber,
  width,
  numPages,
}: {
  pageNumber: number;
  width: number | undefined;
  numPages: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(pageNumber <= 2);

  useEffect(() => {
    if (visible || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  // Placeholder height keeps scroll stable before the page renders.
  const placeholderH = width ? width * 1.294 : 800;

  return (
    <div ref={ref} className="shadow-md bg-white" style={{ minHeight: visible ? undefined : placeholderH }}>
      {visible ? (
        <Page
          pageNumber={pageNumber}
          width={width}
          renderAnnotationLayer={false}
          renderTextLayer
        />
      ) : (
        <div style={{ height: placeholderH }} />
      )}
      <div className="text-center text-xs text-muted-foreground py-1 bg-card">
        Page {pageNumber} of {numPages}
      </div>
    </div>
  );
});

export function PdfViewer({ doc, onClose }: Props) {
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchProgress, setFetchProgress] = useState<number>(0); // 0..1 while downloading blob
  const [renderProgress, setRenderProgress] = useState<number>(0); // 0..1 during pdf parse
  const [reloadKey, setReloadKey] = useState(0);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [resolvedUrl, setResolvedUrl] = useState<string>("");
  const containerRef = useRef<HTMLDivElement>(null);

  // Resolve the file source: prefer a direct URL (Supabase-hosted PDFs), otherwise
  // fetch the backend /download-pdf endpoint through the authed proxy as a blob.
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    setLoading(true);
    setError(null);
    setNumPages(0);
    setResolvedUrl("");
    setFetchProgress(0);
    setRenderProgress(0);

    (async () => {
      try {
        if (doc.pdfUrl) {
          if (!cancelled) setResolvedUrl(doc.pdfUrl);
          return;
        }
        if (doc.filename) {
          objectUrl = await fetchPdfBlobUrl(doc.filename);
          if (!cancelled) {
            setFetchProgress(1);
            setResolvedUrl(objectUrl);
          }
          return;
        }
        if (!cancelled) {
          setError("No PDF file available for this document.");
          setLoading(false);
        }
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message || "Failed to load PDF");
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.pdfUrl, doc.filename, reloadKey]);

  // Track container width via ResizeObserver instead of a ref callback (avoids re-render loops).
  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pageWidth = useMemo(() => {
    if (!containerWidth) return undefined;
    return Math.min(containerWidth - 32, 900) * scale;
  }, [containerWidth, scale]);

  const onLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoading(false);
    setRenderProgress(1);
  }, []);
  const onLoadError = useCallback((err: Error) => {
    setError(err?.message || "Failed to load PDF");
    setLoading(false);
  }, []);
  const onLoadProgress = useCallback(({ loaded, total }: { loaded: number; total: number }) => {
    if (total > 0) setRenderProgress(Math.min(1, loaded / total));
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  const download = useCallback(async () => {
    try {
      const src = resolvedUrl || (doc.filename ? await fetchPdfBlobUrl(doc.filename) : "");
      if (!src) {
        toast.error("Download unavailable", { description: "No PDF source could be resolved." });
        return;
      }
      const res = await fetch(src);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${doc.title || "document"}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast.error("Download failed", { description: (e as Error).message || "Please try again." });
    }
  }, [resolvedUrl, doc.filename, doc.title]);

  const progressPct = Math.round(
    ((fetchProgress > 0 ? fetchProgress : 0) * 40 + renderProgress * 60),
  );


  return (
    <div className="rounded-2xl border border-border bg-card card-shadow flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <h3 className="font-semibold text-sm truncate flex-1">{doc.title}</h3>
        <div className="hidden sm:flex items-center gap-1 mr-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setScale((s) => Math.max(0.5, +(s - 0.1).toFixed(2)))}
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          <span className="text-xs text-muted-foreground w-10 text-center tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setScale((s) => Math.min(3, +(s + 0.1).toFixed(2)))}
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={download}>
          <Download className="w-4 h-4 mr-1.5" /> Download
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div ref={containerRef} className="flex-1 bg-muted relative overflow-auto">
        {loading && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground gap-2 text-sm pointer-events-none">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading PDF…
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="w-6 h-6 text-destructive" />
            <p className="text-sm text-muted-foreground max-w-md">
              The PDF couldn't be rendered ({error}).
            </p>
          </div>
        )}
        <div className="flex flex-col items-center gap-4 py-4">
          <Document
            file={resolvedUrl || undefined}
            options={PDF_OPTIONS}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            loading=""
            error=""
          >
            {Array.from({ length: numPages }, (_, i) => (
              <LazyPage
                key={`page_${i + 1}`}
                pageNumber={i + 1}
                width={pageWidth}
                numPages={numPages}
              />
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
}

export default PdfViewer;
