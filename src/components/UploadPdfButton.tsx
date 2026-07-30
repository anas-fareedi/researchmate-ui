import { Upload, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { uploadPdf, UploadCancelledError, type SearchResult } from "@/lib/api";

type Props = {
  onUploaded: (doc: SearchResult) => void;
  iconOnly?: boolean;
};

export function UploadPdfButton({ onUploaded, iconOnly }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [processing, setProcessing] = useState(false);
  const [fileName, setFileName] = useState("");

  const MAX_BYTES = 25 * 1024 * 1024; // keep in sync with pdfFileSchema

  const handle = async (file: File) => {
    const isPdfType = file.type === "application/pdf";
    const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfType && !isPdfExt) {
      toast.error("Unsupported file type", {
        description: `"${file.name}" isn't a PDF. Please choose a .pdf file.`,
      });
      return;
    }
    if (file.size === 0) {
      toast.error("Empty file", { description: `"${file.name}" is 0 bytes.` });
      return;
    }
    if (file.size > MAX_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      toast.error("PDF too large", {
        description: `"${file.name}" is ${mb} MB. Maximum allowed is 25 MB.`,
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setProgress(0);
    setProcessing(false);
    setFileName(file.name);

    try {
      const doc = await uploadPdf(
        file,
        { title: file.name },
        {
          onProgress: setProgress,
          onProcessing: () => setProcessing(true),
          signal: controller.signal,
        },
      );
      toast.success("PDF uploaded", { description: file.name });
      onUploaded(doc);
    } catch (e) {
      if (e instanceof UploadCancelledError) {
        toast("Upload cancelled", { description: file.name });
      } else {
        toast.error("Upload failed", { description: (e as Error).message });
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setProcessing(false);
      setProgress(0);
      setFileName("");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const pct = Math.round(progress * 100);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handle(f);
        }}
      />

      {busy ? (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 max-w-[240px]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate">
                {processing ? "Processing…" : fileName || "Uploading…"}
              </span>
              {!processing && <span className="tabular-nums">{pct}%</span>}
            </div>
            <div className="mt-1 h-1 rounded-full bg-border overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r from-primary to-primary-glow transition-all duration-200 ${
                  processing ? "animate-pulse" : ""
                }`}
                style={{ width: `${processing ? 100 : Math.max(4, pct)}%` }}
              />
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 shrink-0"
            aria-label="Cancel upload"
            onClick={() => abortRef.current?.abort()}
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      ) : iconOnly ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Upload PDF"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="w-4 h-4" />
        </Button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()}>
          <Upload className="w-4 h-4 mr-1.5" />
          Upload
        </Button>
      )}
    </>
  );
}
