import { Download, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SearchResult } from "@/lib/api";

type Props = {
  doc: SearchResult;
  onClose: () => void;
};

export function PdfViewer({ doc, onClose }: Props) {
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
          <a href={doc.pdfUrl} download>
            <Download className="w-4 h-4 mr-1.5" /> Download
          </a>
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close preview">
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div className="flex-1 bg-muted">
        <iframe
          title={doc.title}
          src={doc.pdfUrl}
          className="w-full h-full min-h-[480px]"
        />
      </div>
    </div>
  );
}
