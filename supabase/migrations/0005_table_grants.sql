-- Bright Future Magelang - Explicit Table & Schema Privileges
-- Migration: 0005_table_grants.sql
-- Memastikan service_role, authenticated, dan anon memiliki SQL privilege tepat sesuai batas RLS

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Service Role (Serverless API & Script Migrasi)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Authenticated Users (akses baris tetap dibatasi ketat oleh RLS policies pada 0003_rls_policies.sql)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.active_tutors,
  public.registrations,
  public.invoices,
  public.managed_students,
  public.tutor_registrations,
  public.tutor_assignments,
  public.tutor_visits,
  public.learning_materials,
  public.student_quiz_passes,
  public.system_settings
TO authenticated;

-- Anon Role (Hanya akses publik non-PII; tabel PII tetap 0 akses langsung)
GRANT SELECT ON TABLE
  public.active_tutors,
  public.learning_materials,
  public.system_settings
TO anon;

GRANT INSERT ON TABLE
  public.tutor_registrations
TO anon;
