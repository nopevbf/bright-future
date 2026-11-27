-- Bright Future Magelang - Initial Supabase PostgreSQL Schema
-- Migration: 0001_initial_schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (linked 1:1 with auth.users, zero plaintext passwords)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'tutor', 'siswa', 'orang_tua')),
  sub_role text CHECK (sub_role IS NULL OR sub_role IN ('super_admin', 'admin', 'finance', 'academic')),
  identifier text NOT NULL,
  login_email text NOT NULL UNIQUE,
  name text NOT NULL,
  whatsapp text,
  whatsapp_normalized text,
  summary text NOT NULL DEFAULT '',
  student_id text,
  tutor_id text,
  is_verified boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'inactive')),
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_role_identifier_unique UNIQUE (role, identifier)
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_whatsapp_norm ON public.profiles(whatsapp_normalized);
CREATE INDEX IF NOT EXISTS idx_profiles_student_id ON public.profiles(student_id);
CREATE INDEX IF NOT EXISTS idx_profiles_tutor_id ON public.profiles(tutor_id);

-- 2. Active Tutors (normalized master table)
CREATE TABLE IF NOT EXISTS public.active_tutors (
  id text PRIMARY KEY,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL UNIQUE,
  univ text NOT NULL DEFAULT '',
  spec text NOT NULL DEFAULT '',
  load_label text NOT NULL DEFAULT '0 Siswa Aktif',
  status text NOT NULL DEFAULT 'Tersedia',
  rating numeric(3, 2) NOT NULL DEFAULT 4.80,
  district text NOT NULL DEFAULT '',
  phone text,
  email text,
  is_new_accepted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_active_tutors_profile_id ON public.active_tutors(profile_id);

-- 3. Registrations (pendaftaran siswa baru)
CREATE TABLE IF NOT EXISTS public.registrations (
  student_id text PRIMARY KEY,
  student_name text NOT NULL CHECK (char_length(student_name) BETWEEN 2 AND 128),
  level text NOT NULL CHECK (level IN ('calistung', 'tk', 'sd', 'smp', 'sma')),
  parent_name text NOT NULL CHECK (char_length(parent_name) BETWEEN 2 AND 128),
  whatsapp text NOT NULL CHECK (char_length(whatsapp) BETWEEN 7 AND 32),
  whatsapp_normalized text NOT NULL,
  home_address text NOT NULL CHECK (char_length(home_address) BETWEEN 5 AND 500),
  address_notes text,
  selected_schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  special_notes text,
  has_sibling_discount boolean NOT NULL DEFAULT false,
  total_sessions integer NOT NULL CHECK (total_sessions BETWEEN 1 AND 48),
  total_amount numeric(12, 2) NOT NULL CHECK (total_amount >= 0),
  applied_discount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (applied_discount >= 0),
  invoice_number text NOT NULL,
  payment_method text NOT NULL DEFAULT 'midtrans' CHECK (payment_method IN ('midtrans', 'manual_transfer')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'verified', 'expired', 'failed')),
  assigned_tutor_id text REFERENCES public.active_tutors(id) ON DELETE SET NULL,
  assigned_tutor text,
  assigned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reg_invoice_number ON public.registrations(invoice_number);
CREATE INDEX IF NOT EXISTS idx_reg_whatsapp_norm ON public.registrations(whatsapp_normalized);
CREATE INDEX IF NOT EXISTS idx_reg_payment_status ON public.registrations(payment_status);

-- 4. Invoices (tagihan paket & non-paket + scoped checkout token hash)
CREATE TABLE IF NOT EXISTS public.invoices (
  inv text PRIMARY KEY,
  student_id text REFERENCES public.registrations(student_id) ON DELETE SET NULL,
  parent text NOT NULL,
  student_name text,
  package_type text NOT NULL CHECK (package_type IN ('paket', 'non_paket')),
  package_name text NOT NULL,
  channel text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('LUNAS', 'PENDING', 'TERLAMBAT (H+2)', 'TERLAMBAT', 'EXPIRED', 'FAILED')),
  invoice_date text NOT NULL,
  period_month text,
  meeting_dates jsonb,
  meeting_dates_raw text,
  cost_per_meeting numeric(12, 2),
  total_meetings integer,
  whatsapp text,
  whatsapp_normalized text,
  checkout_token_hash text,
  checkout_token_expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inv_whatsapp_norm ON public.invoices(whatsapp_normalized);
CREATE INDEX IF NOT EXISTS idx_inv_status ON public.invoices(status);
CREATE INDEX IF NOT EXISTS idx_inv_created_at ON public.invoices(created_at DESC);

-- 5. Managed Students (data induk murid aktif)
CREATE TABLE IF NOT EXISTS public.managed_students (
  id text PRIMARY KEY,
  student_name text NOT NULL,
  level text NOT NULL,
  grade text NOT NULL DEFAULT '',
  school_origin text NOT NULL DEFAULT '',
  parent_name text NOT NULL,
  parent_relation text NOT NULL DEFAULT 'Wali' CHECK (parent_relation IN ('Ibu', 'Ayah', 'Wali')),
  whatsapp text NOT NULL,
  whatsapp_normalized text NOT NULL,
  address text NOT NULL,
  district text NOT NULL,
  tutor_id text REFERENCES public.active_tutors(id) ON DELETE SET NULL,
  tutor_name text NOT NULL DEFAULT '',
  subjects jsonb NOT NULL DEFAULT '[]'::jsonb,
  package_sessions integer NOT NULL DEFAULT 8,
  completed_sessions integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'perlu_perpanjang', 'cuti')),
  join_date text NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD'),
  last_evaluation_score numeric(5, 2),
  notes text,
  custom_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ms_whatsapp_norm ON public.managed_students(whatsapp_normalized);
CREATE INDEX IF NOT EXISTS idx_ms_tutor_id ON public.managed_students(tutor_id);

-- 6. Tutor Registrations (calon mitra tutor)
CREATE TABLE IF NOT EXISTS public.tutor_registrations (
  id text PRIMARY KEY,
  full_name text NOT NULL,
  whatsapp text NOT NULL,
  whatsapp_normalized text NOT NULL,
  education text NOT NULL,
  subjects text NOT NULL,
  district text NOT NULL,
  experience_notes text,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'interview', 'accepted', 'rejected')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tutor_reg_status ON public.tutor_registrations(status);

-- 7. Tutor Assignments (penugasan tutor ke siswa)
CREATE TABLE IF NOT EXISTS public.tutor_assignments (
  student_id text PRIMARY KEY,
  assignment_id text NOT NULL,
  student_name text NOT NULL,
  tutor_id text REFERENCES public.active_tutors(id) ON DELETE SET NULL,
  tutor_name text NOT NULL,
  tutor_phone text,
  district text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT '',
  grade text,
  address text,
  parent_name text,
  whatsapp text,
  whatsapp_normalized text,
  subjects jsonb NOT NULL DEFAULT '[]'::jsonb,
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  match_score numeric(5, 2),
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'selesai', 'dibatalkan')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ta_tutor_id ON public.tutor_assignments(tutor_id);
CREATE INDEX IF NOT EXISTS idx_ta_whatsapp_norm ON public.tutor_assignments(whatsapp_normalized);

-- 8. Tutor Visits (rute kunjungan, presensi GPS, evaluasi 70 menit)
CREATE TABLE IF NOT EXISTS public.tutor_visits (
  id text PRIMARY KEY,
  student_id text REFERENCES public.managed_students(id) ON DELETE SET NULL,
  student_name text NOT NULL,
  level text NOT NULL DEFAULT '',
  visit_time text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'antre' CHECK (status IN ('selesai', 'berlangsung', 'berikutnya', 'antre')),
  address text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  score numeric(5, 2),
  focus_rating numeric(3, 2),
  independence_rating numeric(3, 2),
  notes text,
  parent_wa text,
  parent_wa_normalized text,
  parent_name text,
  duration_minutes integer DEFAULT 70,
  elapsed_minutes integer DEFAULT 0,
  is_sent_to_parent boolean NOT NULL DEFAULT false,
  tutor_id text REFERENCES public.active_tutors(id) ON DELETE SET NULL,
  tutor_name text,
  has_photo boolean NOT NULL DEFAULT false,
  completion_idempotency_key text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tv_tutor_id ON public.tutor_visits(tutor_id);
CREATE INDEX IF NOT EXISTS idx_tv_student_id ON public.tutor_visits(student_id);
CREATE INDEX IF NOT EXISTS idx_tv_parent_wa_norm ON public.tutor_visits(parent_wa_normalized);

-- 9. Learning Materials (modul belajar & LKPD, dukung Google Drive + Supabase Storage opsional)
CREATE TABLE IF NOT EXISTS public.learning_materials (
  id text PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('modul', 'lembar_kerja', 'modul_ajar')),
  title text NOT NULL,
  level text NOT NULL,
  subject text NOT NULL,
  category text CHECK (category IS NULL OR category IN ('sd', 'smp', 'eksperimen', 'flashcard')),
  description text NOT NULL DEFAULT '',
  curriculum text,
  uploaded_by text NOT NULL,
  uploader_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  uploader_role text NOT NULL CHECK (uploader_role IN ('tutor', 'admin')),
  status text NOT NULL DEFAULT 'menunggu_review' CHECK (status IN ('menunggu_review', 'disetujui', 'ditolak')),
  rejection_reason text,
  storage_path text,
  file_url text,
  drive_url text,
  file_name text,
  file_size text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lm_status ON public.learning_materials(status);
CREATE INDEX IF NOT EXISTS idx_lm_uploader ON public.learning_materials(uploader_user_id);

-- 10. Student Quiz Passes (menggantikan localStorage bf_student_quizzes_*)
CREATE TABLE IF NOT EXISTS public.student_quiz_passes (
  student_id text NOT NULL,
  quiz_id text NOT NULL,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  xp_awarded integer NOT NULL DEFAULT 50,
  passed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, quiz_id)
);

-- 11. System Settings (maintenance & midtrans config)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

-- Selective Realtime Publication (ONLY critical tables)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.registrations; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tutor_registrations; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tutor_visits; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;
