import { Download, X, Loader2, AlertCircle, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import type { SearchResult } from "@/lib/api";

// Configure pdf.js worker from CDN (matches installed pdfjs-dist version)
// Load worker from unpkg, which mirrors all pdfjs-dist versions (cdnjs lags behind).
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = {
  doc: SearchResult;
  onClose: () => void;
};

export function PdfViewer({ doc, onClose }: Props) {
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setNumPages(0);
  }, [doc.pdfUrl]);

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
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            try {
              const res = await fetch(doc.pdfUrl, { mode: "cors" });
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${doc.title || "document"}.pdf`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch {
              /* ignore */
            }
          }}
        >
          <Download className="w-4 h-4 mr-1.5" /> Download
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div
        className="flex-1 bg-muted relative overflow-auto"
        ref={(el) => {
          if (el && el.clientWidth && el.clientWidth !== containerWidth) {
            setContainerWidth(el.clientWidth);
          }
        }}
      >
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
            file={doc.pdfUrl}
            onLoadSuccess={({ numPages }) => {
              setNumPages(numPages);
              setLoading(false);
            }}
            onLoadError={(err) => {
              setError(err?.message || "Failed to load PDF");
              setLoading(false);
            }}
            loading=""
            error=""
          >
            {Array.from({ length: numPages }, (_, i) => (
              <div key={`page_${i + 1}`} className="shadow-md bg-white">
                <Page
                  pageNumber={i + 1}
                  scale={scale}
                  width={containerWidth ? Math.min(containerWidth - 32, 900) * (scale / 1.1) : undefined}
                  renderAnnotationLayer
                  renderTextLayer
                />
                <div className="text-center text-xs text-muted-foreground py-1 bg-card">
                  Page {i + 1} of {numPages}
                </div>
              </div>
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
}
