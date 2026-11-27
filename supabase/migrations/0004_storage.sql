-- Bright Future Magelang - Supabase Storage Bucket & Policies
-- Migration: 0004_storage.sql

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-materials',
  'learning-materials',
  false,
  10485760, -- 10 MB
  ARRAY['application/pdf', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS lm_storage_insert_tutor_admin ON storage.objects;
CREATE POLICY lm_storage_insert_tutor_admin ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'learning-materials'
    AND (
      public.is_active_admin()
      OR (
        public.is_active_role('tutor')
        AND (storage.foldername(name))[1] = 'tutor'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS lm_storage_select_authenticated ON storage.objects;
CREATE POLICY lm_storage_select_authenticated ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND (
      public.is_active_admin()
      OR EXISTS (
        SELECT 1 FROM public.learning_materials lm
        WHERE lm.storage_path = name
          AND (
            lm.status = 'disetujui'
            OR lm.uploader_user_id = auth.uid()
          )
      )
    )
  );

DROP POLICY IF EXISTS lm_storage_delete_admin ON storage.objects;
CREATE POLICY lm_storage_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND public.is_active_admin()
  );
