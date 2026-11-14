// Frontend API: search/Q&A hit your AWS backend when VITE_API_BASE_URL is set
// (mocked otherwise). History + per-user document ownership are stored in
// Lovable Cloud (Postgres + RLS) so user A never sees user B's PDFs.

import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";

// ---------- Validation schemas ----------
export const searchQuerySchema = z
  .string()
  .trim()
  .min(1, "Query cannot be empty")
  .max(500, "Query must be 500 characters or fewer");

export const questionSchema = z
  .string()
  .trim()
  .min(1, "Question cannot be empty")
  .max(2000, "Question must be 2000 characters or fewer");

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
export const pdfFileSchema = z
  .instanceof(File)
  .refine((f) => f.size > 0, "File is empty")
  .refine((f) => f.size <= MAX_PDF_BYTES, "PDF must be 25 MB or smaller")
  .refine(
    (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
    "Only PDF files are supported",
  );

export type SearchResult = {
  id: string;
  title: string;
  summary: string;
  confidence: number; // 0-100
  tags: string[];
  pdfUrl: string;
  /** Server-side path returned by /research; required for /qa on research docs. */
  pdfPath?: string;
  /** Current backend ID, refreshed when a stored PDF is restored after a restart. */
  backendDocumentId?: string;
  filename?: string;
  storagePath?: string;
  researchStatus?: "researching" | "completed" | "failed";
  source?: "research" | "upload" | "library";
};

export type LibraryDocument = {
  documentId: string;
  filename: string;
  /** User-set display name; falls back to the filename. */
  title?: string;
  pinned?: boolean;
  supabaseUrl: string;
  storagePath?: string;
  researchStatus: "researching" | "completed" | "failed";
  runHash?: string;
  createdAt: string;
  source: string;
};

type ResearchStatus = NonNullable<LibraryDocument["researchStatus"]>;

const researchStatus = (value: string | null | undefined): ResearchStatus =>
  value === "researching" || value === "failed" ? value : "completed";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type HistoryItem = {
  id: string;
  query: string;
  createdAt: string;
  resultCount: number;
  threads: Record<string, ChatMessage[]>; // docId -> messages
  /** Documents produced by this search, so reopening it never re-runs research. */
  results?: SearchResult[];
};


const DIRECT_API_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "");
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const FUNCTION_API_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/researchmate-proxy` : "";
const USE_DIRECT_API = import.meta.env.VITE_USE_DIRECT_API === "true";
const BASE_URL = USE_DIRECT_API ? DIRECT_API_URL : FUNCTION_API_URL || DIRECT_API_URL;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = () => crypto.randomUUID();

async function backendHeaders(contentType: "json" | "none" = "json"): Promise<Headers> {
  const headers = new Headers();
  if (contentType === "json") headers.set("Content-Type", "application/json");
  if (!USE_DIRECT_API && FUNCTION_API_URL) {
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
    const { data } = await supabase.auth.getSession();
    if (publishableKey) headers.set("apikey", publishableKey);
    headers.set("Authorization", `Bearer ${data.session?.access_token ?? publishableKey ?? ""}`);
  }
  return headers;
}

/** Network defaults: fail fast, then retry transient failures with backoff. */
const REQUEST_TIMEOUT_MS = 120_000;
const MAX_RETRIES = 2;
const isRetryableStatus = (s: number) => s === 408 || s === 425 || s === 429 || s >= 500;

async function http<T>(path: string, init?: RequestInit, retries = MAX_RETRIES): Promise<T> {
  const headers = await backendHeaders("json");
  if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));

  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${BASE_URL}${path}`, { headers, signal: timeout, ...init });
      if (!res.ok) {
        const text = await res.text();
        if (attempt < retries && isRetryableStatus(res.status)) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        throw new Error(`API ${res.status}: ${text}`);
      }
      return (await res.json()) as T;
    } catch (e) {
      const err = e as Error;
      const aborted = err.name === "AbortError" || err.name === "TimeoutError";
      const networkish = err.name === "TypeError";
      if (attempt < retries && (aborted || networkish) && !init?.signal) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (aborted && !init?.signal) throw new Error("The request timed out. Please try again.");
      throw err;
    }
  }
}

// ---------- MOCK DATA ----------
const MOCK_PDF = "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";

const MOCK_DOCS: SearchResult[] = [
  {
    id: "doc-1",
    title: "Blockchain & Web3 Architectures",
    summary:
      "Web3 technologies fundamentally change application architecture by replacing centralized databases with decentralized ledgers. The integration of DIDs (Decentralized Identifiers) allows for trustless authentication, while smart contracts automate backend logic.",
    confidence: 95,
    tags: ["Blockchain", "Web3", "Architecture"],
    pdfUrl: MOCK_PDF,
  },
  {
    id: "doc-2",
    title: "Decentralized Identity Patterns",
    summary:
      "A survey of self-sovereign identity frameworks (SSI) and how DIDs interoperate with OAuth-style flows. Includes case studies on production rollouts at three Fortune 500 firms.",
    confidence: 88,
    tags: ["Identity", "Auth", "Standards"],
    pdfUrl: MOCK_PDF,
  },
  {
    id: "doc-3",
    title: "Smart Contract Security in 2025",
    summary:
      "Analysis of the most common vulnerability classes found in audited contracts this year, with mitigation patterns and tooling recommendations.",
    confidence: 79,
    tags: ["Security", "Solidity", "Audit"],
    pdfUrl: MOCK_PDF,
  },
];

function mockSearch(query: string): SearchResult[] {
  const seed = query.toLowerCase();
  return MOCK_DOCS.map((r) => ({
    ...r,
    title:
      seed.includes("crypto") || seed.includes("web3") || seed.includes("block")
        ? r.title
        : `${r.title} — ${query}`,
  }));
}

function mockAnswer(question: string, doc: SearchResult): string {
  return [
    `**${doc.title}** — answer summary:`,
    "",
    `Regarding *"${question}"*, the document highlights the following:`,
    "",
    `- ${doc.summary.split(". ")[0]}.`,
    `- Confidence in this finding is **${doc.confidence}%**.`,
    `- Related concepts: ${doc.tags.map((t) => `\`${t}\``).join(", ")}.`,
    "",
    "> This is a mocked response. Connect your AWS endpoint via `VITE_API_BASE_URL` to use real model output.",
  ].join("\n");
}

// ---------- SEARCH / Q&A ----------
// Backend (/research) returns a single research object per query:
// { summary, pdf_path, json_path, local: { supabase_url, document_id, query, summary, ... } }
type ResearchResponse = {
  summary?: string;
  pdf_path?: string;
  json_path?: string;
  local?: {
    filename?: string;
    supabase_url?: string;
    document_id?: string;
    query?: string;
    summary?: string;
    created_at?: string;
  };
};

// In-memory cache so getDocument / askQuestion can find a previously fetched result.
const docCache = new Map<string, SearchResult>();

export function deriveTags(text: string): string[] {
  const stop = new Set([
    "the","and","for","with","that","this","from","into","their","there","which","about",
    "have","has","are","was","were","but","not","can","will","also","such","more","than",
    "these","those","they","them","its","it's","you","your","our","ours","using","used",
  ]);
  const counts = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []) {
    if (stop.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([w]) => w[0].toUpperCase() + w.slice(1));
}

function mapResearch(query: string, r: ResearchResponse): SearchResult {
  const summary = r.summary ?? r.local?.summary ?? "";
  const pdfUrl = r.local?.supabase_url ?? "";
  const id = r.local?.document_id ?? uid();
  const firstSentence = summary.split(/[.!?]\s/)[0] ?? query;
  const title = firstSentence.length > 90 ? `${firstSentence.slice(0, 87)}…` : firstSentence || query;
  const filename = r.local?.filename ?? (r.pdf_path ? r.pdf_path.split(/[\\/]/).pop() : undefined);
  return {
    id,
    title,
    summary,
    confidence: 92,
    tags: deriveTags(summary).length ? deriveTags(summary) : ["Research"],
    pdfUrl,
    pdfPath: r.pdf_path,
    backendDocumentId: id,
    filename,
    source: "research",
  };
}

/**
 * In-session cache of PDF bytes we already have locally (e.g. a file the user
 * just uploaded). The backend runs on ephemeral storage, so a freshly uploaded
 * file can disappear after a server restart — serving from here keeps the
 * preview working for the current session.
 */
const localPdfBlobs = new Map<string, Blob>();

export function cacheLocalPdf(documentId: string, blob: Blob) {
  localPdfBlobs.set(documentId, blob);
}

export class PdfUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfUnavailableError";
  }
}

const STORAGE_BUCKET = "research-pdfs";

const safeStorageName = (filename: string) =>
  filename.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "document.pdf";

async function persistPdfToStorage(userId: string, documentId: string, filename: string, file: Blob) {
  const storagePath = `${userId}/${documentId}/${safeStorageName(filename)}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, file, {
    contentType: "application/pdf",
    upsert: true,
  });
  if (error) throw error;
  return storagePath;
}

async function createPdfObjectUrl(storagePath: string) {
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);
  if (error || !data?.signedUrl) throw error ?? new Error("Could not create a PDF access link");
  const response = await fetch(data.signedUrl);
  if (!response.ok) throw new Error(`PDF storage returned HTTP ${response.status}`);
  return URL.createObjectURL(await response.blob());
}

async function downloadStoredPdfUrl(sourceUrl: string): Promise<Blob | undefined> {
  try {
    const response = await fetch(sourceUrl);
    if (response.ok) return await response.blob();
  } catch {
    // Private/expired Storage URLs need authenticated retrieval below.
  }
  try {
    if (!SUPABASE_URL) return undefined;
    const url = new URL(sourceUrl);
    if (url.origin !== new URL(SUPABASE_URL).origin) return undefined;
    const match = url.pathname.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);
    if (!match) return undefined;
    const bucket = decodeURIComponent(match[1]);
    const path = match[2].split("/").map(decodeURIComponent).join("/");
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error) return undefined;
    return data;
  } catch {
    return undefined;
  }
}

/**
 * Fetch a PDF from the backend through the authed proxy and return a blob URL.
 * Uploaded PDFs are stored on the backend as `{document_id}_{filename}`, while
 * generated research PDFs use the bare filename — try both.
 */
export async function fetchPdfBlobUrl(
  filename: string,
  documentId?: string,
  storagePath?: string,
  directUrl?: string,
): Promise<string> {
  if (documentId && localPdfBlobs.has(documentId)) {
    const blob = localPdfBlobs.get(documentId);
    if (blob) return URL.createObjectURL(blob);
  }
  let resolvedStoragePath = storagePath;
  let resolvedDirectUrl = directUrl;
  if (documentId && !resolvedStoragePath) {
    // History entries may predate durable storage fields; recover them from the
    // signed-in user's document row before falling back to ephemeral server files.
    const { data } = await supabase
      .from("user_documents")
      .select("storage_path, supabase_url")
      .eq("document_id", documentId)
      .limit(1)
      .maybeSingle();
    resolvedStoragePath = data?.storage_path ?? undefined;
    resolvedDirectUrl = resolvedDirectUrl || data?.supabase_url || undefined;
  }
  if (resolvedStoragePath) {
    try {
      return await createPdfObjectUrl(resolvedStoragePath);
    } catch {
      // A missing storage object can happen after a failed migration or manual cleanup.
      // Continue to the temporary research-server fallback below.
    }
  }
  if (resolvedDirectUrl) {
    const blob = await downloadStoredPdfUrl(resolvedDirectUrl);
    if (blob) {
      if (documentId && filename && !resolvedStoragePath) {
        await persistLegacyPdfCopy(documentId, filename, blob).catch(() => undefined);
      }
      return URL.createObjectURL(blob);
    }
  }
  if (!BASE_URL) throw new Error("Backend not configured");
  const headers = await backendHeaders("none");
  const candidates = Array.from(
    new Set(
      [
        documentId && !filename.startsWith(`${documentId}_`) ? `${documentId}_${filename}` : null,
        filename,
      ].filter(Boolean) as string[],
    ),
  );
  let allMissing = true;
  const errors: string[] = [];
  for (const name of candidates) {
    const res = await fetch(`${BASE_URL}/download-pdf?filename=${encodeURIComponent(name)}`, {
      headers,
    });
    if (res.ok) {
      const blob = await res.blob();
      if (documentId && filename) {
        await persistLegacyPdfCopy(documentId, filename, blob).catch(() => undefined);
      }
      return URL.createObjectURL(blob);
    }
    if (res.status !== 404) allMissing = false;
    errors.push(`${res.status} for ${name}`);
  }
  if (allMissing) {
    throw new PdfUnavailableError(
      "We couldn't find a saved copy of this PDF. Upload it again to preview and ask questions.",
    );
  }
  throw new Error(`Download failed (${errors.join(", ")})`);
}

export function shouldRestoreDocument(
  status: number,
  responseText: string,
  hasSavedSource: boolean,
  recoveryAttempted: boolean,
): boolean {
  return !recoveryAttempted && hasSavedSource && (status === 404 || /document not found/i.test(responseText));
}


/**
 * Research runs are expensive and each one creates a new PDF on the backend.
 * De-duplicate by normalized query: concurrent or repeated submissions of the
 * same query reuse the first run instead of generating a second identical PDF.
 */
const researchRuns = new Map<string, Promise<SearchResult[]>>();
export const normalizeQuery = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim();

export type ResearchParameters = {
  model?: string;
};

export async function stableRunHash(query: string, parameters: ResearchParameters = {}) {
  const canonical = JSON.stringify({
    query: normalizeQuery(query),
    parameters: Object.fromEntries(
      Object.entries(parameters)
        .filter(([, value]) => value !== undefined && value !== "")
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
  });
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function searchDocuments(query: string, parameters: ResearchParameters = {}): Promise<SearchResult[]> {
  const parsed = searchQuerySchema.safeParse(query);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const q = parsed.data;
  const key = await stableRunHash(q, parameters);
  const existing = researchRuns.get(key);
  if (existing) return existing;

  const run = runSearch(q, parameters, key).catch((e) => {
    researchRuns.delete(key); // let the user retry after a failure
    throw e;
  });
  researchRuns.set(key, run);
  return run;
}

async function findStoredRun(runHash: string): Promise<SearchResult[] | null> {
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("user_documents")
    .select("document_id, filename, title, pinned, supabase_url, storage_path, source, research_status, run_hash, created_at")
    .eq("user_id", userId)
    .eq("run_hash", runHash)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.research_status !== "completed") return null;
  return [libraryDocToResult({
    documentId: data.document_id,
    filename: data.filename,
    title: data.title ?? undefined,
    pinned: !!data.pinned,
    supabaseUrl: data.supabase_url ?? "",
    storagePath: data.storage_path ?? undefined,
    researchStatus: researchStatus(data.research_status),
    runHash: data.run_hash ?? undefined,
    createdAt: data.created_at ?? "",
    source: data.source ?? "research",
  })];
}

async function waitForStoredRun(runHash: string, userId: string): Promise<SearchResult[] | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    await sleep(500 * Math.min(2, attempt + 1));
    const { data, error } = await supabase
      .from("user_documents")
      .select("document_id, filename, title, pinned, supabase_url, storage_path, source, research_status, run_hash, created_at")
      .eq("user_id", userId)
      .eq("run_hash", runHash)
      .maybeSingle();
    if (error) throw error;
    if (data?.research_status === "completed") {
      return [libraryDocToResult({
        documentId: data.document_id,
        filename: data.filename,
        title: data.title ?? undefined,
        pinned: !!data.pinned,
        supabaseUrl: data.supabase_url ?? "",
        storagePath: data.storage_path ?? undefined,
        researchStatus: researchStatus(data.research_status),
        runHash: data.run_hash ?? undefined,
        createdAt: data.created_at ?? "",
        source: data.source ?? "research",
      })];
    }
    if (data?.research_status === "failed") return null;
  }
  throw new Error("This research run is still in progress. Please refresh your library shortly.");
}

async function runSearch(q: string, parameters: ResearchParameters, runHash: string): Promise<SearchResult[]> {
  const stored = await findStoredRun(runHash);
  if (stored) return stored;

  if (BASE_URL) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    const reservationId = `research-${runHash.slice(0, 32)}`;
    let reserved = false;
    if (userId) {
      const { data: existing, error: existingError } = await supabase
        .from("user_documents")
        .select("document_id, filename, title, pinned, supabase_url, storage_path, source, research_status, run_hash, created_at")
        .eq("user_id", userId)
        .eq("run_hash", runHash)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing?.research_status === "completed") {
        return [libraryDocToResult({
          documentId: existing.document_id,
          filename: existing.filename,
          title: existing.title ?? undefined,
          pinned: !!existing.pinned,
          supabaseUrl: existing.supabase_url ?? "",
          storagePath: existing.storage_path ?? undefined,
          researchStatus: researchStatus(existing.research_status),
          runHash: existing.run_hash ?? undefined,
          createdAt: existing.created_at ?? "",
          source: existing.source ?? "research",
        })];
      }
      if (existing?.research_status === "researching") {
        const completed = await waitForStoredRun(runHash, userId);
        if (completed) return completed;
        throw new Error("This research run failed before it could be saved. Please try again.");
      }
      if (!existing) {
        const { error: reservationError } = await supabase.from("user_documents").insert({
          user_id: userId,
          document_id: reservationId,
          filename: `${reservationId}.pdf`,
          title: q,
          source: "research",
          run_hash: runHash,
          research_status: "researching",
        });
        // A second tab/device may have reserved this exact run between the
        // lookup and insert. The unique run index makes that safe; wait for
        // the owner to finish instead of starting a duplicate backend job.
        if (!reservationError) reserved = true;
        if (reservationError && reservationError.code !== "23505") throw reservationError;
        if (reservationError?.code === "23505") {
          const completed = await waitForStoredRun(runHash, userId);
          if (completed) return completed;
          throw new Error("This research run failed before it could be saved. Please try again.");
        }
      }
    }
    try {
      const raw = await http<ResearchResponse>(`/research`, {
        method: "POST",
        body: JSON.stringify({ query: q, ...parameters, run_hash: runHash }),
      });
      const mapped = mapResearch(q, raw);
      let storagePath: string | undefined;
      if (userId) {
        if (!mapped.filename) throw new Error("Research completed without a PDF filename.");
          const temporaryUrl = await fetchPdfBlobUrl(mapped.filename, mapped.id, undefined, mapped.pdfUrl);
        try {
          const pdfResponse = await fetch(temporaryUrl);
          if (!pdfResponse.ok) throw new Error(`PDF download returned HTTP ${pdfResponse.status}`);
          storagePath = await persistPdfToStorage(userId, mapped.id, mapped.filename, await pdfResponse.blob());
        } finally {
          URL.revokeObjectURL(temporaryUrl);
        }
      }
      mapped.storagePath = storagePath;
      mapped.researchStatus = userId && !storagePath ? "failed" : "completed";
      docCache.set(mapped.id, mapped);

      if (userId && mapped.filename) {
        const payload = {
          document_id: mapped.id,
          filename: mapped.filename,
          title: mapped.title,
          supabase_url: mapped.pdfUrl || null,
          storage_path: storagePath ?? null,
          source: "research",
          run_hash: runHash,
          research_status: mapped.researchStatus,
        };
        const result = reserved
          ? await supabase
              .from("user_documents")
              .update(payload)
              .eq("user_id", userId)
              .eq("run_hash", runHash)
          : await supabase.from("user_documents").upsert(
              { user_id: userId, ...payload },
              { onConflict: "user_id,document_id" },
            );
        if (result.error) throw result.error;
      }
      if (userId && !storagePath) {
        throw new Error("Research completed, but the PDF could not be saved permanently.");
      }
      return [mapped];
    } catch (error) {
      if (userId && reserved) {
        await supabase
          .from("user_documents")
          .update({ research_status: "failed" })
          .eq("user_id", userId)
          .eq("run_hash", runHash);
      }
      throw error;
    }
  }
  await sleep(500);
  const r = mockSearch(q);
  r.forEach((d) => docCache.set(d.id, d));
  return r;
}

/** Re-populate the in-memory doc cache from a restored history entry. */
export function primeDocCache(docs: SearchResult[]) {
  docs.forEach((d) => d?.id && docCache.set(d.id, d));
}



async function getDocument(id: string): Promise<SearchResult> {
  const cached = docCache.get(id);
  if (cached) {
    if (!cached.storagePath) {
      const { data, error } = await supabase
        .from("user_documents")
        .select("storage_path, supabase_url")
        .eq("document_id", id)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        cached.storagePath = data.storage_path ?? undefined;
        cached.pdfUrl = cached.pdfUrl || data.supabase_url || "";
        docCache.set(id, cached);
      }
    }
    return cached;
  }
  const doc = MOCK_DOCS.find((d) => d.id === id);
  if (!doc) throw new Error("Not found");
  return doc;
}

/** Repair older library rows the first time their temporary backend PDF is available. */
async function persistLegacyPdfCopy(documentId: string, filename: string, pdf: Blob): Promise<void> {
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) return;
  const { data: ownedDocument, error: lookupError } = await supabase
    .from("user_documents")
    .select("document_id")
    .eq("document_id", documentId)
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!ownedDocument) return;
  const storagePath = await persistPdfToStorage(userId, documentId, filename, pdf);
  const { error } = await supabase
    .from("user_documents")
    .update({ storage_path: storagePath })
    .eq("document_id", documentId);
  if (error) throw error;
  const cached = docCache.get(documentId);
  if (cached) {
    cached.storagePath = storagePath;
    docCache.set(documentId, cached);
  }
}


// ---------- LIBRARY / UPLOAD / HEALTH ----------


export async function getHealth(): Promise<{ status: string }> {
  if (!BASE_URL) return { status: "mock" };
  return http(`/health`);
}

export async function listDocuments(limit = 50): Promise<LibraryDocument[]> {
  // Always source the library from the per-user ownership table in Lovable Cloud.
  // We never call the backend's global /documents endpoint from the client because
  // it is not user-scoped and would leak other users' PDFs.
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return [];
  const { data, error } = await supabase
    .from("user_documents")
    .select("document_id, filename, title, pinned, supabase_url, storage_path, source, research_status, run_hash, created_at")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((d) => ({
    documentId: d.document_id,
    filename: d.filename,
    title: d.title ?? undefined,
    pinned: !!d.pinned,
    supabaseUrl: d.supabase_url ?? "",
    storagePath: d.storage_path ?? undefined,
    researchStatus: researchStatus(d.research_status),
    runHash: d.run_hash ?? undefined,
    createdAt: d.created_at ?? "",
    source: d.source ?? "upload",
  }));
}

export const documentTitleSchema = z
  .string()
  .trim()
  .min(1, "Name cannot be empty")
  .max(120, "Name must be 120 characters or fewer");

/** Give a library document a custom display name. */
export async function renameDocument(documentId: string, title: string): Promise<string> {
  const parsed = documentTitleSchema.safeParse(title);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const { error } = await supabase
    .from("user_documents")
    .update({ title: parsed.data })
    .eq("document_id", documentId);
  if (error) throw error;
  return parsed.data;
}

/** Pin or unpin a library document so it sorts to the top. */
export async function setDocumentPinned(documentId: string, pinned: boolean): Promise<void> {
  const { error } = await supabase
    .from("user_documents")
    .update({ pinned })
    .eq("document_id", documentId);
  if (error) throw error;
}


/** Download a private library PDF through Storage first, then the backend fallback. */
export async function downloadLibraryPdf(document: LibraryDocument): Promise<void> {
  const objectUrl = await fetchPdfBlobUrl(
    document.filename,
    document.documentId,
    document.storagePath,
    document.supabaseUrl,
  );
  try {
    const response = await fetch(objectUrl);
    if (!response.ok) throw new Error(`PDF download returned HTTP ${response.status}`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `${document.title || document.filename || "document"}.pdf`;
    window.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type UploadResponse = {
  document_id: string;
  filename: string;
  local_path?: string | null;
  supabase_url?: string | null;
  source?: string | null;
  created_at?: string | null;
};

/** Re-upload a user's durable Storage copy when the research server has restarted. */
async function restoreDocumentOnResearchServer(docId: string, doc: SearchResult): Promise<void> {
  let pdf = localPdfBlobs.get(docId);
  if (!pdf && doc.storagePath) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(doc.storagePath);
    if (error) throw new Error(`Couldn't read the saved PDF: ${error.message}`);
    pdf = data;
  }
  if (!pdf && doc.pdfUrl) {
    pdf = await downloadStoredPdfUrl(doc.pdfUrl);
  }
  if (!pdf) throw new PdfUnavailableError("No saved copy of this PDF is available. Upload it again to continue.");

  const filename = doc.filename || `${docId}.pdf`;
  if (!doc.storagePath) {
    await persistLegacyPdfCopy(docId, filename, pdf).catch(() => undefined);
  }
  const form = new FormData();
  form.append("file", new File([pdf], filename, { type: "application/pdf" }));
  const uploaded = await xhrUpload(`${BASE_URL}/upload-pdf`, form, await backendHeaders("none"));
  const restored = {
    ...doc,
    pdfPath: uploaded.local_path ?? undefined,
    backendDocumentId: uploaded.document_id,
  };
  docCache.set(docId, restored);
}

export class UploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "UploadCancelledError";
  }
}

export type UploadOptions = {
  /** 0..1 while bytes are being sent; called with 1 once the body is fully uploaded. */
  onProgress?: (progress: number) => void;
  /** Fires when the server has received the file and is processing it. */
  onProcessing?: () => void;
  signal?: AbortSignal;
};

/** XHR-based POST so we get real upload progress + cancellation. */
function xhrUpload(
  url: string,
  body: FormData,
  headers: Headers,
  opts?: UploadOptions,
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    headers.forEach((value, key) => xhr.setRequestHeader(key, value));

    const abort = () => xhr.abort();
    if (opts?.signal) {
      if (opts.signal.aborted) return reject(new UploadCancelledError());
      opts.signal.addEventListener("abort", abort, { once: true });
    }
    const cleanup = () => opts?.signal?.removeEventListener("abort", abort);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts?.onProgress?.(Math.min(1, e.loaded / e.total));
    };
    xhr.upload.onload = () => {
      opts?.onProgress?.(1);
      opts?.onProcessing?.();
    };
    xhr.onabort = () => {
      cleanup();
      reject(new UploadCancelledError());
    };
    xhr.onerror = () => {
      cleanup();
      reject(new Error("Network error during upload"));
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`Upload ${xhr.status}: ${xhr.responseText}`));
        return;
      }
      try {
        resolve(JSON.parse(xhr.responseText) as UploadResponse);
      } catch {
        reject(new Error("Upload succeeded but the response was not valid JSON"));
      }
    };
    xhr.send(body);
  });
}

export async function uploadPdf(
  file: File,
  meta?: { title?: string; description?: string },
  opts?: UploadOptions,
): Promise<SearchResult> {
  if (!BASE_URL) throw new Error("Backend not configured");
  const fileParsed = pdfFileSchema.safeParse(file);
  if (!fileParsed.success) throw new Error(fileParsed.error.issues[0].message);

  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) throw new Error("You must be signed in to upload PDFs");

  const fd = new FormData();
  fd.append("file", file);
  const qs = new URLSearchParams();
  if (meta?.title) qs.set("title", meta.title);
  if (meta?.description) qs.set("description", meta.description);
  const data = await xhrUpload(
    `${BASE_URL}/upload-pdf${qs.toString() ? `?${qs}` : ""}`,
    fd,
    await backendHeaders("none"),
    opts,
  );

  // Record ownership in Lovable Cloud so only this user sees the doc in their library.
  const storagePath = await persistPdfToStorage(userId, data.document_id, data.filename, file);
  const { error: ownErr } = await supabase.from("user_documents").upsert(
    {
      user_id: userId,
      document_id: data.document_id,
      filename: data.filename,
      supabase_url: data.supabase_url ?? null,
      storage_path: storagePath,
      source: data.source ?? "upload",
      research_status: "completed",
    },
    { onConflict: "user_id,document_id" },
  );
  if (ownErr) {
    console.error("Failed to record document ownership:", ownErr);
    throw new Error(`Uploaded, but couldn't save to your library: ${ownErr.message}`);
  }


  const mapped: SearchResult = {
    id: data.document_id,
    title: meta?.title || data.filename,
    summary: meta?.description || "Uploaded PDF. Ask questions about its contents below.",
    confidence: 100,
    tags: ["Uploaded"],
    pdfUrl: data.supabase_url ?? "",
    storagePath,
    pdfPath: data.local_path ?? undefined,
    backendDocumentId: data.document_id,
    filename: data.filename,
    source: "upload",
  };
  docCache.set(mapped.id, mapped);
  // Keep the bytes we already have so the preview never depends on the
  // backend's ephemeral disk during this session.
  cacheLocalPdf(mapped.id, file);
  return mapped;

}

export function libraryDocToResult(d: LibraryDocument): SearchResult {
  const result: SearchResult = {
    id: d.documentId,
    title: d.title || d.filename,
    summary: "Document from your library. Ask any question below.",
    confidence: 100,
    tags: ["Library"],
    pdfUrl: d.supabaseUrl,
    filename: d.filename,
    storagePath: d.storagePath,
    backendDocumentId: d.documentId,
    researchStatus: d.researchStatus,
    source: "library",
  };
  docCache.set(result.id, result);
  return result;
}


// ---------- HISTORY (Lovable Cloud, RLS-protected) ----------
type HistoryRow = {
  id: string;
  query: string;
  result_count: number;
  threads: Record<string, ChatMessage[]>;
  results?: SearchResult[] | null;
  created_at: string;
};

const HISTORY_COLS = "id, query, result_count, threads, results, created_at";

const rowToItem = (r: HistoryRow): HistoryItem => ({
  id: r.id,
  query: r.query,
  createdAt: r.created_at,
  resultCount: r.result_count,
  threads: r.threads ?? {},
  results: Array.isArray(r.results) ? r.results : [],
});

export async function listHistory(): Promise<HistoryItem[]> {
  const { data, error } = await supabase
    .from("history")
    .select(HISTORY_COLS)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data as unknown as HistoryRow[]).map(rowToItem);
}

export async function saveHistoryItem(item: HistoryItem): Promise<HistoryItem> {
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) throw new Error("Not signed in");

  const payload = {
    id: item.id,
    user_id: userId,
    query: item.query,
    result_count: item.resultCount,
    threads: item.threads,
    results: item.results ?? [],
  };
  const { data, error } = await supabase
    .from("history")
    .upsert(payload, { onConflict: "id" })
    .select(HISTORY_COLS)
    .single();
  if (error) throw error;
  return rowToItem(data as unknown as HistoryRow);
}


export async function deleteHistoryItem(id: string): Promise<void> {
  const { error } = await supabase.from("history").delete().eq("id", id);
  if (error) throw error;
}

/** Deletes every history entry for the signed-in user (RLS scopes the delete). */
export async function clearHistory(): Promise<void> {
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) throw new Error("Not signed in");
  const { error } = await supabase.from("history").delete().eq("user_id", userId);
  if (error) throw error;
}

/** Removes a single document from the user's library (metadata only). */
export async function deleteDocument(documentId: string): Promise<void> {
  const { error } = await supabase
    .from("user_documents")
    .delete()
    .eq("document_id", documentId);
  if (error) throw error;
}

/** Clears the user's library. Pass "research" or "upload" to clear one tab only. */
export async function clearLibrary(kind?: "research" | "upload"): Promise<void> {
  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id;
  if (!userId) throw new Error("Not signed in");
  let q = supabase.from("user_documents").delete().eq("user_id", userId);
  if (kind === "research") q = q.eq("source", "research");
  else if (kind === "upload") q = q.neq("source", "research");
  const { error } = await q;
  if (error) throw error;
}


export const newId = uid;

// ---------- STREAMING Q&A ----------

export type StreamOptions = {
  /** Called with each new chunk plus the full text so far. */
  onToken?: (chunk: string, full: string) => void;
  /** Called when the backend acknowledges and the first byte arrives. */
  onFirstToken?: () => void;
  signal?: AbortSignal;
  /** Called before a transient retry starts, allowing the UI to clear stale partial text. */
  onRetry?: (attempt: number) => void;
};

export class StreamAbortedError extends Error {
  constructor() {
    super("Answer cancelled");
    this.name = "StreamAbortedError";
  }
}

class ApiResponseError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ApiResponseError";
  }
}

const sleepWithSignal = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new StreamAbortedError());
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new StreamAbortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

function createRequestSignal(signal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
  didTimeout: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("Q&A request timed out"));
  }, REQUEST_TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    },
    didTimeout: () => timedOut,
  };
}

function timeoutError() {
  const error = new Error("The Q&A request timed out. Please try again.");
  error.name = "TimeoutError";
  return error;
}

/** Extract answer text out of one streamed JSON payload, whatever the shape. */
function pickDelta(payload: unknown): string {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return "";
  const o = payload as {
    delta?: { content?: string };
    choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
    token?: string;
    text?: string;
    chunk?: string;
    content?: string;
    answer?: string;
  };
  return (
    o.delta?.content ??
    o.choices?.[0]?.delta?.content ??
    o.choices?.[0]?.message?.content ??
    o.token ??
    o.text ??
    o.chunk ??
    o.content ??
    o.answer ??
    ""
  );
}

/** Reveal already-complete text progressively so non-streaming backends still feel live. */
async function simulateStream(text: string, opts?: StreamOptions): Promise<string> {
  const tokens = text.match(/\s+|\S+/g) ?? [];
  let full = "";
  for (let i = 0; i < tokens.length; i++) {
    if (opts?.signal?.aborted) throw new StreamAbortedError();
    full += tokens[i];
    if (i === 0) opts?.onFirstToken?.();
    opts?.onToken?.(tokens[i], full);
    // Batch tiny waits: ~40 tokens/sec, capped so long answers don't crawl.
    await sleep(tokens.length > 400 ? 4 : 18);
  }
  if (!tokens.length) opts?.onToken?.("", "");
  return full;
}

/**
 * Ask a question and stream the answer.
 * Handles SSE (`data:` frames), NDJSON, raw chunked text, and plain JSON
 * responses — falling back to a simulated reveal when the backend answers in
 * one shot, so the UI always shows partial tokens in real time.
 */
async function askQuestionStreamAttempt(
  docId: string,
  question: string,
  _history: ChatMessage[],
  opts?: StreamOptions,
  recoveryAttempted = false,
): Promise<ChatMessage> {
  const parsed = questionSchema.safeParse(question);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const q = parsed.data;

  const finish = (content: string): ChatMessage => ({
    id: uid(),
    role: "assistant",
    content: content.trim() || "(empty response)",
    createdAt: new Date().toISOString(),
  });

  if (!BASE_URL) {
    const doc = await getDocument(docId);
    await sleep(400);
    return finish(await simulateStream(mockAnswer(q, doc), opts));
  }

  const doc = await getDocument(docId).catch(() => null);
  const body: Record<string, unknown> = { question: q, stream: true };
  if (doc?.pdfPath) body.pdf_path = doc.pdfPath;
  if (docId) body.document_id = doc?.backendDocumentId ?? docId;

  const headers = await backendHeaders("json");
  headers.set("accept", "text/event-stream, application/json");

  const request = createRequestSignal(opts?.signal);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/qa`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: request.signal,
    });
  } catch (error) {
    request.cleanup();
    if (request.didTimeout()) throw timeoutError();
    throw error;
  }
  if (!res.ok) {
    request.cleanup();
    const text = (await res.text()).slice(0, 300);
    if (shouldRestoreDocument(
      res.status,
      text,
      !!doc && !!(doc.storagePath || localPdfBlobs.has(docId) || doc.pdfUrl),
      recoveryAttempted,
    )) {
      if (doc) {
        await restoreDocumentOnResearchServer(docId, doc);
        return askQuestionStreamAttempt(docId, question, _history, opts, true);
      }
    }
    if (res.status === 404 || /document not found/i.test(text)) {
      throw new PdfUnavailableError(
        "The research server no longer has this PDF, and no saved copy could be restored. Upload it again to continue asking questions.",
      );
    }
    throw new ApiResponseError(res.status, `API ${res.status}: ${text}`);
  }


  const contentType = res.headers.get("content-type") ?? "";
  const streamable = !!res.body && !contentType.includes("application/json");

  if (!streamable) {
    try {
      const data = (await res.json()) as { answer?: string; content?: string; text?: string };
      const text = data.answer ?? data.content ?? data.text ?? "";
      return finish(await simulateStream(text, opts));
    } finally {
      request.cleanup();
    }
  }

  if (!res.body) {
    request.cleanup();
    throw new Error("The answer stream was empty");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  let sawToken = false;

  const emit = (chunk: string) => {
    if (!chunk) return;
    if (!sawToken) {
      sawToken = true;
      opts?.onFirstToken?.();
    }
    full += chunk;
    opts?.onToken?.(chunk, full);
  };

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("event:") || trimmed.startsWith(":")) return;
    const payload = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
    if (!payload || payload === "[DONE]") return;
    if (payload.startsWith("{") || payload.startsWith("[")) {
      try {
        emit(String(pickDelta(JSON.parse(payload)) ?? ""));
        return;
      } catch {
        /* not JSON after all — fall through to raw text */
      }
    }
    emit(payload);
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // SSE/NDJSON are line-delimited; keep the trailing partial line buffered.
      if (buffer.includes("\n")) {
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        lines.forEach(handleLine);
      } else if (!contentType.includes("event-stream") && buffer.length > 0) {
        // Raw chunked text/plain: emit as it arrives.
        emit(buffer);
        buffer = "";
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleLine(buffer);
  } catch (e) {
    if (request.didTimeout()) throw timeoutError();
    if ((e as Error).name === "AbortError") throw new StreamAbortedError();
    if (!full) throw e;
  } finally {
    request.cleanup();
    try {
      reader.releaseLock();
    } catch {
      /* already released */
    }
  }

  // Backend streamed a single JSON blob without SSE framing.
  if (!full && buffer) full = buffer;
  if (!sawToken && full) await simulateStream(full, opts);
  return finish(full);
}

/** Retry transient Q&A failures without retrying a user cancellation. */
export async function askQuestionStream(
  docId: string,
  question: string,
  history: ChatMessage[],
  opts?: StreamOptions,
): Promise<ChatMessage> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await askQuestionStreamAttempt(docId, question, history, opts);
    } catch (error) {
      if (error instanceof StreamAbortedError || opts?.signal?.aborted) {
        throw new StreamAbortedError();
      }
      const retryable =
        (error instanceof ApiResponseError && isRetryableStatus(error.status)) ||
        error instanceof TypeError ||
        (error as Error).name === "TimeoutError";
      if (!retryable || attempt >= 2) throw error;
      opts?.onRetry?.(attempt + 1);
      await sleepWithSignal(600 * 2 ** attempt, opts?.signal);
    }
  }
}
