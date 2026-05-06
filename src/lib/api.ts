// Single API module. If VITE_API_BASE_URL is set, hits your AWS backend.
// Otherwise returns mocked data so the UI works out-of-the-box.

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
const uid = () => Math.random().toString(36).slice(2, 10);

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

const MOCK_DB: Record<string, SearchResult[]> = {
  default: [
    {
      id: "doc-1",
      title: "Blockchain & Web3 Architectures",
      summary:
        "Web3 technologies fundamentally change application architecture by replacing centralized databases with decentralized ledgers. The integration of DIDs (Decentralized Identifiers) allows for trustless authentication, while smart contracts automate backend logic. Recent research indicates a 40% increase in adoption of Layer 2 scaling solutions.",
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
  ],
};

function mockSearch(query: string): SearchResult[] {
  const seed = query.toLowerCase();
  const base = MOCK_DB.default;
  return base.map((r) => ({
    ...r,
    title: seed.includes("crypto") || seed.includes("web3") || seed.includes("block") ? r.title : `${r.title} — ${query}`,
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

// ---------- API ----------
export async function searchDocuments(query: string): Promise<SearchResult[]> {
  if (BASE_URL) return http(`/search?q=${encodeURIComponent(query)}`);
  await sleep(600);
  return mockSearch(query);
}

export async function getDocument(id: string): Promise<SearchResult> {
  if (BASE_URL) return http(`/documents/${id}`);
  await sleep(200);
  const doc = MOCK_DB.default.find((d) => d.id === id);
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
  await sleep(800);
  const doc = await getDocument(docId);
  return {
    id: uid(),
    role: "assistant",
    content: mockAnswer(question, doc),
    createdAt: new Date().toISOString(),
  };
}

// History
const LS_KEY = "neuronai_history_mock";
function readMockHistory(): HistoryItem[] {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeMockHistory(items: HistoryItem[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(items));
}

export async function listHistory(): Promise<HistoryItem[]> {
  if (BASE_URL) return http(`/history`);
  await sleep(150);
  return readMockHistory().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveHistoryItem(item: HistoryItem): Promise<HistoryItem> {
  if (BASE_URL) {
    return http(`/history`, { method: "POST", body: JSON.stringify(item) });
  }
  const all = readMockHistory();
  const idx = all.findIndex((i) => i.id === item.id);
  if (idx >= 0) all[idx] = item;
  else all.push(item);
  writeMockHistory(all);
  return item;
}

export async function deleteHistoryItem(id: string): Promise<void> {
  if (BASE_URL) {
    await http(`/history/${id}`, { method: "DELETE" });
    return;
  }
  writeMockHistory(readMockHistory().filter((i) => i.id !== id));
}

export const newId = uid;
