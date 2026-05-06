## NeuronAI Frontend

A responsive single-page React app inspired by your screenshots — same dark/violet vibe but cleaner spacing, typography, and component polish. Mock data now, easy swap to your AWS backend later via a single env var.

### Pages & layout

Single page (`/`) with three states managed in-place:

1. **Hero** — centered headline "Research anything, instantly.", search input, suggested-query chips, model selector + online indicator + theme toggle in header.
2. **Results** — search bar stays sticky at top; result cards on the left (title, confidence bar, summary, tags, Open/Preview PDF), Document Q&A panel on the right.
3. **PDF + Q&A view** — when a result's PDF is opened: inline PDF preview (left), chat-style Q&A panel (right) with markdown-rendered answers and a download button.

A collapsible **History** drawer (left edge button) lists past searches and Q&A threads, grouped by date, with click-to-restore.

### Core features

- Search submission → renders mocked result cards with confidence %, summary, tags.
- Click a result → opens inline PDF viewer + Q&A chat bound to that document.
- Q&A chat: user question → mocked AI answer with markdown, persists in thread.
- History: every search and every Q&A thread saved; restore restores full state.
- Responsive: mobile stacks panels (results → tap → PDF/Q&A full screen with back button); desktop uses 2-column split.
- Dark theme primary; light theme toggle (sun/moon) since the screenshot already shows it.

### Design

- Deep navy/near-black background with subtle grid pattern overlay.
- Violet (#7C5CFF-ish) primary accent, soft glow on focus, rounded-2xl cards, generous spacing.
- Inter font, clear hierarchy, animated transitions between hero ↔ results.
- All colors via CSS variables in `index.css` + `tailwind.config.ts` (HSL tokens), no hardcoded colors in components.

### Mock backend (swap-ready)

A single `src/lib/api.ts` module exposes:
- `searchDocuments(query)` → results[]
- `getDocument(id)` → metadata + pdfUrl
- `askQuestion(docId, question, history)` → answer
- `listHistory()`, `saveHistoryItem(...)`

Implementation reads `import.meta.env.VITE_API_BASE_URL`. If unset (current state), it returns mocked data with realistic latency. When you set the env var on Vercel, the same functions hit your AWS endpoints — no component changes needed. Sample PDFs hosted in `/public` for the mock viewer.

### Vercel deploy readiness

- Pure Vite SPA, no server required.
- `vercel.json` with SPA rewrite (`/* → /index.html`) so deep links work.
- `.env.example` documenting `VITE_API_BASE_URL`.
- README section: "Connecting your AWS backend" with the expected request/response shapes for each endpoint so wiring is one-shot.

### Technical notes

- `react-pdf` (with pdf.js worker via Vite) for inline PDF preview; download button uses the same blob URL.
- `react-markdown` + `remark-gfm` for rendering Q&A answers.
- State: lightweight React context for current query/result/thread; React Query already in project for the API calls (cache + loading states).
- History endpoints assumed: `GET /history`, `POST /history`, `GET /history/:id`. Documented in README; mock implementation mirrors them.
- Theme: class-based dark mode (already configured), persisted in localStorage.
- Accessibility: keyboard-navigable chips, focus rings, semantic landmarks.

### Out of scope (ask if you want them)

- Auth / per-user accounts (history is global to the backend user context you provide).
- Streaming Q&A responses (can add SSE later if your backend supports it).
- File upload of new PDFs (assumes backend produces them).
