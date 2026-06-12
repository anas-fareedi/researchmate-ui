// Frontend API: search/Q&A hit your AWS backend when VITE_API_BASE_URL is set
// (mocked otherwise). History is always stored in Lovable Cloud (Postgres + RLS).

import { supabase } from "@/integrations/supabase/client";

export type SearchResult = {
  id: string;
  title: string;
  summary: string;
  confidence: number; // 0-100
  tags: string[];
  pdfUrl: string;
};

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
};

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = () => crypto.randomUUID();

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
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
export async function searchDocuments(query: string): Promise<SearchResult[]> {
  if (BASE_URL) return http(`/search?q=${encodeURIComponent(query)}`);
  await sleep(500);
  return mockSearch(query);
}

export async function getDocument(id: string): Promise<SearchResult> {
  if (BASE_URL) return http(`/documents/${id}`);
  await sleep(150);
  const doc = MOCK_DOCS.find((d) => d.id === id);
  if (!doc) throw new Error("Not found");
  return doc;
}

export async function askQuestion(
  docId: string,
  question: string,
  history: ChatMessage[],
): Promise<ChatMessage> {
  if (BASE_URL) {
    return http(`/qa`, {
      method: "POST",
      body: JSON.stringify({ docId, question, history }),
    });
  }
  await sleep(700);
  const doc = await getDocument(docId);
  return {
    id: uid(),
    role: "assistant",
    content: mockAnswer(question, doc),
    createdAt: new Date().toISOString(),
  };
}

// ---------- HISTORY (Lovable Cloud, RLS-protected) ----------
type HistoryRow = {
  id: string;
  query: string;
  result_count: number;
  threads: Record<string, ChatMessage[]>;
  created_at: string;
};

const rowToItem = (r: HistoryRow): HistoryItem => ({
  id: r.id,
  query: r.query,
  createdAt: r.created_at,
  resultCount: r.result_count,
  threads: r.threads ?? {},
});

export async function listHistory(): Promise<HistoryItem[]> {
  const { data, error } = await supabase
    .from("history")
    .select("id, query, result_count, threads, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data as HistoryRow[]).map(rowToItem);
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
  };
  const { data, error } = await supabase
    .from("history")
    .upsert(payload, { onConflict: "id" })
    .select("id, query, result_count, threads, created_at")
    .single();
  if (error) throw error;
  return rowToItem(data as HistoryRow);
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const { error } = await supabase.from("history").delete().eq("id", id);
  if (error) throw error;
}

export const newId = uid;
