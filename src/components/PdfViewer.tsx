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
  /** Reports readiness so callers can show a "Processing…" state elsewhere. */
  onStatusChange?: (status: "loading" | "ready" | "error") => void;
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

export function PdfViewer({ doc, onClose, onStatusChange }: Props) {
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
      // 1) Direct storage URL (uploaded PDFs) — fetch as blob to dodge iframe/CORS quirks.
      // 2) Fall back to the authed backend proxy by filename (generated PDFs).
      const errors: string[] = [];
      if (doc.pdfUrl) {
        try {
          const res = await fetch(doc.pdfUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) {
            setFetchProgress(1);
            setResolvedUrl(objectUrl);
          }
          return;
        } catch (err) {
          errors.push((err as Error).message);
          // Last resort: let pdf.js try the URL directly if there's no filename fallback.
          if (!doc.filename) {
            if (!cancelled) setResolvedUrl(doc.pdfUrl);
            return;
          }
        }
      }
      if (doc.filename) {
        try {
          objectUrl = await fetchPdfBlobUrl(doc.filename, doc.id);
          if (!cancelled) {
            setFetchProgress(1);
            setResolvedUrl(objectUrl);
          }
          return;
        } catch (err) {
          errors.push((err as Error).message);
        }
      }
      if (!cancelled) {
        setError(errors.join(" · ") || "No PDF file available for this document.");
        setLoading(false);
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

  useEffect(() => {
    onStatusChange?.(error ? "error" : loading ? "loading" : "ready");
  }, [error, loading, onStatusChange]);


  const download = useCallback(async () => {
    try {
      const src = resolvedUrl || (doc.filename ? await fetchPdfBlobUrl(doc.filename, doc.id) : "");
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
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground text-sm px-6">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <div className="w-56 max-w-full">
              <div className="h-1.5 rounded-full bg-border overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-primary-glow transition-all duration-300"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs">
                <span>{renderProgress > 0 ? "Rendering pages…" : fetchProgress > 0 ? "Downloading…" : "Preparing PDF…"}</span>
                <span className="tabular-nums">{progressPct}%</span>
              </div>
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertCircle className="w-7 h-7 text-destructive" />
            <p className="text-sm font-medium">Couldn't load the PDF</p>
            <p className="text-xs text-muted-foreground max-w-md break-words">{error}</p>
            <div className="flex gap-2 mt-1">
              <Button size="sm" variant="secondary" onClick={retry}>
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry
              </Button>
              <Button size="sm" variant="outline" onClick={download}>
                <Download className="w-3.5 h-3.5 mr-1.5" /> Download instead
              </Button>
            </div>
          </div>
        )}
        <div className="flex flex-col items-center gap-4 py-4">
          <Document
            file={resolvedUrl || undefined}
            options={PDF_OPTIONS}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            onLoadProgress={onLoadProgress}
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
