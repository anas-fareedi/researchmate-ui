ALTER TABLE public.user_documents
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS run_hash text,
  ADD COLUMN IF NOT EXISTS research_status text NOT NULL DEFAULT 'completed';

ALTER TABLE public.user_documents
  DROP CONSTRAINT IF EXISTS user_documents_research_status_check;

ALTER TABLE public.user_documents
  ADD CONSTRAINT user_documents_research_status_check
  CHECK (research_status IN ('researching', 'completed', 'failed'));

CREATE UNIQUE INDEX IF NOT EXISTS user_documents_user_run_hash_idx
  ON public.user_documents (user_id, run_hash)
  WHERE run_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_documents_user_status_idx
  ON public.user_documents (user_id, research_status, created_at DESC);

CREATE POLICY "Users can upload research PDFs to their own folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'research-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can view their own research PDFs"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'research-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can update their own research PDFs"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'research-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'research-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete their own research PDFs"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'research-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );