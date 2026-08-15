ALTER TABLE public.user_documents
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS user_documents_user_pinned_idx ON public.user_documents (user_id, pinned DESC, created_at DESC);