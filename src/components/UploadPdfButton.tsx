import { Upload, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { uploadPdf, type SearchResult } from "@/lib/api";

type Props = {
  onUploaded: (doc: SearchResult) => void;
  iconOnly?: boolean;
};

export function UploadPdfButton({ onUploaded, iconOnly }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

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

    setBusy(true);
    const pending = toast.loading(`Uploading ${file.name}…`);
    try {
      const doc = await uploadPdf(file, { title: file.name });
      toast.success("PDF uploaded", { id: pending, description: file.name });
      onUploaded(doc);
    } catch (e) {
      toast.error("Upload failed", { id: pending, description: (e as Error).message });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };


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
      {iconOnly ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Upload PDF"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? (
            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
          ) : (
            <Upload className="w-4 h-4 mr-1.5" />
          )}
          Upload
        </Button>
      )}
    </>
  );
}
