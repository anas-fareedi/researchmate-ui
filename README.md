# ResearchMate Frontend

AI-powered research UI: sign in → search → results with confidence → inline PDF preview + Q&A chat → per-user history.

Built with Vite + React + TypeScript + Tailwind. Auth + per-user history powered by Lovable Cloud (Supabase Postgres + RLS). Deploy-ready for Vercel.

## Run locally

```bash
bun install
bun run dev
```

## Connect your AWS backend

Set one env var — locally in `.env` or in Vercel project settings:

```
VITE_API_BASE_URL=https://your-aws-backend.example.com
```

When unset, the app uses built-in mock data so the UI works out of the box.

### Expected endpoints

The frontend calls these (see `src/lib/api.ts`):

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/search?q=<query>` | — | `SearchResult[]` |
| GET | `/documents/:id` | — | `SearchResult` |
| POST | `/qa` | `{ docId, question, history: ChatMessage[] }` | `ChatMessage` (assistant) |
| GET | `/history` | — | `HistoryItem[]` |
| POST | `/history` | `HistoryItem` | `HistoryItem` |
| DELETE | `/history/:id` | — | `204` |

### Types

```ts
type SearchResult = {
  id: string; title: string; summary: string;
  confidence: number; tags: string[]; pdfUrl: string;
};
type ChatMessage = {
  id: string; role: "user" | "assistant";
  content: string; createdAt: string;
};
type HistoryItem = {
  id: string; query: string; createdAt: string;
  resultCount: number;
  threads: Record<string /* docId */, ChatMessage[]>;
};
```

CORS: allow your Vercel domain on the AWS API.

## Deploy on Vercel

1. Import the repo in Vercel.
2. Framework preset: **Vite**. Build: `bun run build` (or `npm run build`). Output: `dist`.
3. Add env var `VITE_API_BASE_URL` and redeploy.

`vercel.json` already includes the SPA rewrite for client-side routing.
