import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { fetchPdfBlobUrl, type LibraryDocument } from "@/lib/api";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = {
  doc: LibraryDocument;
};

export function LibraryPdfThumbnail({ doc }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let objectUrl = "";
    setFailed(false);
    fetchPdfBlobUrl(doc.filename, doc.documentId, doc.storagePath, doc.supabaseUrl)
      .then((next) => {
        objectUrl = next;
        if (!cancelled) setUrl(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.documentId, doc.filename, doc.storagePath, visible]);

  return (
    <div ref={hostRef} className="w-12 h-[68px] shrink-0 rounded-md border border-border bg-muted overflow-hidden grid place-items-center">
      {url && !failed ? (
        <Document file={url} loading="" error="">
          <Page pageNumber={1} width={48} renderAnnotationLayer={false} renderTextLayer={false} />
        </Document>
      ) : (
        <span className="text-[9px] text-muted-foreground">{failed ? "—" : "PDF"}</span>
      )}
    </div>
  );
}