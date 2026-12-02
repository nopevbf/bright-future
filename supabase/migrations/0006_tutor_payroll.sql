-- Bright Future Magelang - Honor Tutor & Aturan Pembatalan (Fase 1)
-- Migration: 0006_tutor_payroll.sql
-- Sifat: ADDITIVE. Tidak mengubah/menghapus data lama.
-- Guardrail: G1 (entri unik), G2 (periode terkunci), G3 (timestamptz), G4 (snapshot tarif),
--            G7 (sesi >= 0), G8 (transisi valid), G9 (legacy), G13 (akurasi GPS), G17 (audit tanpa nilai sensitif)

-- ---------------------------------------------------------------------------
-- 1. Kolom waktu terstruktur pada tutor_visits (G3, G9, G12, G13)
--    visit_time lama bertipe text dan tetap dipertahankan untuk kompatibilitas.
-- ---------------------------------------------------------------------------
ALTER TABLE public.tutor_visits
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS checkin_at timestamptz,
  ADD COLUMN IF NOT EXISTS checkout_at timestamptz,
  ADD COLUMN IF NOT EXISTS gps_accuracy_m numeric(8, 2),
  ADD COLUMN IF NOT EXISTS zone text,
  ADD COLUMN IF NOT EXISTS program text,
  ADD COLUMN IF NOT EXISTS substitute_tutor_id text REFERENCES public.active_tutors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_kind text
    CHECK (cancel_kind IN ('siswa', 'tutor', 'administratif', 'no_show')),
  ADD COLUMN IF NOT EXISTS is_legacy boolean NOT NULL DEFAULT false;

-- G8/G10: perluas status kunjungan (nama constraint bawaan PostgreSQL: tutor_visits_status_check).
ALTER TABLE public.tutor_visits DROP CONSTRAINT IF EXISTS tutor_visits_status_check;
ALTER TABLE public.tutor_visits ADD CONSTRAINT tutor_visits_status_check CHECK (status IN (
  'selesai', 'berlangsung', 'berikutnya', 'antre',
  'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif', 'tidak_terkonfirmasi'));

-- G8: transisi valid di level database.
CREATE OR REPLACE FUNCTION public.guard_visit_transition()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('selesai', 'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif')
       OR (OLD.status = 'antre' AND NEW.status = 'selesai')
       OR (OLD.status = 'berikutnya' AND NEW.status = 'selesai')
       OR (OLD.status = 'tidak_terkonfirmasi' AND NEW.status NOT IN ('selesai', 'dibatalkan_administratif'))
       OR (OLD.status = 'berlangsung' AND NEW.status IN ('antre', 'berikutnya', 'dibatalkan', 'tidak_terkonfirmasi')) THEN
      RAISE EXCEPTION 'Transisi status kunjungan % -> % tidak diizinkan.', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_visit_transition ON public.tutor_visits;
CREATE TRIGGER trg_guard_visit_transition
  BEFORE UPDATE ON public.tutor_visits
  FOR EACH ROW EXECUTE FUNCTION public.guard_visit_transition();

-- Semua kunjungan yang sudah ada sebelum migrasi ini dianggap legacy (G9).
UPDATE public.tutor_visits SET is_legacy = true WHERE scheduled_at IS NULL AND is_legacy = false;

-- ---------------------------------------------------------------------------
-- 2. Sisa sesi tidak boleh negatif (G7). NOT VALID agar data lama tidak menggagalkan migrasi.
-- ---------------------------------------------------------------------------
ALTER TABLE public.managed_students
  DROP CONSTRAINT IF EXISTS managed_students_completed_le_package,
  ADD CONSTRAINT managed_students_completed_le_package
    CHECK (completed_sessions <= package_sessions) NOT VALID;

-- ---------------------------------------------------------------------------
-- 3. Tarif & pengaturan
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.honor_rates (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  level text NOT NULL,
  zone text NOT NULL,
  program text NOT NULL,
  amount integer NOT NULL CHECK (amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (level, zone, program)
);

CREATE TABLE IF NOT EXISTS public.honor_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cancel_full_hours integer NOT NULL DEFAULT 2 CHECK (cancel_full_hours >= 0),
  cancel_partial_hours integer NOT NULL DEFAULT 24 CHECK (cancel_partial_hours >= 0),
  cancel_partial_pct integer NOT NULL DEFAULT 50 CHECK (cancel_partial_pct BETWEEN 0 AND 100),
  grace_allowance_per_month integer NOT NULL DEFAULT 1 CHECK (grace_allowance_per_month >= 0),
  min_session_minutes integer NOT NULL DEFAULT 30 CHECK (min_session_minutes >= 0),
  max_gps_accuracy_m integer NOT NULL DEFAULT 100 CHECK (max_gps_accuracy_m > 0),
  cutover_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cancel_full_hours <= cancel_partial_hours)
);
INSERT INTO public.honor_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Periode & entri honor
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payroll_periods (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tutor_id text NOT NULL REFERENCES public.active_tutors(id) ON DELETE RESTRICT,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid')),
  total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
  approved_by uuid,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tutor_id, month)
);

CREATE TABLE IF NOT EXISTS public.visit_honor_entries (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  visit_id text NOT NULL REFERENCES public.tutor_visits(id) ON DELETE RESTRICT,
  student_id text,
  tutor_id text NOT NULL REFERENCES public.active_tutors(id) ON DELETE RESTRICT,
  period_id text REFERENCES public.payroll_periods(id) ON DELETE RESTRICT,
  rate_id text REFERENCES public.honor_rates(id) ON DELETE RESTRICT,
  amount integer CHECK (amount IS NULL OR amount >= 0),         -- snapshot nominal (G4); NULL = needs_rate
  reason text NOT NULL CHECK (reason IN
    ('completed', 'manual', 'late_cancel_full', 'late_cancel_partial', 'no_show', 'makeup', 'substitute')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  needs_rate boolean GENERATED ALWAYS AS (amount IS NULL) STORED,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);

-- G1: satu entri aktif per kunjungan per siswa.
CREATE UNIQUE INDEX IF NOT EXISTS uq_honor_entry_active
  ON public.visit_honor_entries (visit_id, COALESCE(student_id, ''))
  WHERE status <> 'rejected';

CREATE INDEX IF NOT EXISTS idx_honor_entries_tutor ON public.visit_honor_entries (tutor_id, status);

-- G2: entri pada periode approved/paid tidak boleh diubah atau dipindahkan.
CREATE OR REPLACE FUNCTION public.guard_locked_period()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE locked text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.period_id IS NOT NULL THEN
    SELECT status INTO locked FROM public.payroll_periods WHERE id = OLD.period_id;
    IF locked IN ('approved', 'paid') THEN
      RAISE EXCEPTION 'Periode honor sudah % dan terkunci. Buat koreksi di periode terbuka berikutnya.', locked
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

DROP TRIGGER IF EXISTS trg_guard_locked_period ON public.visit_honor_entries;
CREATE TRIGGER trg_guard_locked_period
  BEFORE UPDATE OR DELETE ON public.visit_honor_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_period();

-- G5 + G8: persetujuan periode lewat RPC, menolak bila masih ada pending/needs_rate; transisi hanya draft -> approved -> paid.
CREATE OR REPLACE FUNCTION public.approve_payroll_period(p_period_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE blocking integer; computed integer;
BEGIN
  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Hanya admin aktif yang boleh menyetujui periode.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT count(*) INTO blocking FROM public.visit_honor_entries
    WHERE period_id = p_period_id AND (status = 'pending' OR needs_rate);
  IF blocking > 0 THEN
    RAISE EXCEPTION 'Masih ada % entri pending atau tanpa tarif.', blocking USING ERRCODE = 'check_violation';
  END IF;
  SELECT COALESCE(sum(amount), 0) INTO computed FROM public.visit_honor_entries
    WHERE period_id = p_period_id AND status = 'approved';
  UPDATE public.payroll_periods
     SET status = 'approved', total = computed, approved_by = auth.uid(), approved_at = now()
   WHERE id = p_period_id AND status = 'draft';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Status periode sudah berubah, muat ulang.' USING ERRCODE = 'serialization_failure';
  END IF;
  INSERT INTO public.audit_log (actor, action, entity, entity_id, detail)
    VALUES (auth.uid(), 'approve_period', 'payroll_periods', p_period_id, 'status draft -> approved');
END $$;

CREATE OR REPLACE FUNCTION public.mark_payroll_paid(p_period_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Hanya admin aktif yang boleh menandai dibayar.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.payroll_periods SET status = 'paid', paid_at = now()
   WHERE id = p_period_id AND status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Periode belum disetujui atau sudah dibayar.' USING ERRCODE = 'serialization_failure';
  END IF;
  INSERT INTO public.audit_log (actor, action, entity, entity_id, detail)
    VALUES (auth.uid(), 'mark_paid', 'payroll_periods', p_period_id, 'status approved -> paid');
END $$;

-- ---------------------------------------------------------------------------
-- 5. Rekening tutor (data sensitif) & audit log (G17: tanpa nilai sensitif lengkap)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tutor_bank_accounts (
  tutor_id text PRIMARY KEY REFERENCES public.active_tutors(id) ON DELETE CASCADE,
  bank text NOT NULL,
  account_number text NOT NULL,
  holder text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigserial PRIMARY KEY,
  actor uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  detail text,                    -- ringkasan perubahan; JANGAN simpan nomor rekening/alamat lengkap
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.honor_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.honor_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visit_honor_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Admin: akses penuh pada tabel konfigurasi & honor.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['honor_rates','honor_settings','payroll_periods','visit_honor_entries','tutor_bank_accounts']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_admin_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_active_admin()) WITH CHECK (public.is_active_admin())', t || '_admin_all', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS audit_log_admin_read ON public.audit_log;
CREATE POLICY audit_log_admin_read ON public.audit_log FOR SELECT TO authenticated USING (public.is_active_admin());

-- Tutor: hanya membaca miliknya (TC-13).
DROP POLICY IF EXISTS honor_entries_tutor_read ON public.visit_honor_entries;
CREATE POLICY honor_entries_tutor_read ON public.visit_honor_entries FOR SELECT TO authenticated
  USING (tutor_id IN (SELECT public.current_tutor_ids()));

DROP POLICY IF EXISTS payroll_periods_tutor_read ON public.payroll_periods;
CREATE POLICY payroll_periods_tutor_read ON public.payroll_periods FOR SELECT TO authenticated
  USING (tutor_id IN (SELECT public.current_tutor_ids()));

DROP POLICY IF EXISTS bank_tutor_read ON public.tutor_bank_accounts;
CREATE POLICY bank_tutor_read ON public.tutor_bank_accounts FOR SELECT TO authenticated
  USING (tutor_id IN (SELECT public.current_tutor_ids()));

-- Tutor boleh mengajukan entri manual untuk dirinya sendiri, selalu berstatus pending.
DROP POLICY IF EXISTS honor_entries_tutor_manual ON public.visit_honor_entries;
CREATE POLICY honor_entries_tutor_manual ON public.visit_honor_entries FOR INSERT TO authenticated
  WITH CHECK (tutor_id IN (SELECT public.current_tutor_ids()) AND reason = 'manual' AND status = 'pending');

-- Tarif & pengaturan dibaca tutor (untuk transparansi), hanya admin yang menulis.
DROP POLICY IF EXISTS honor_rates_read ON public.honor_rates;
CREATE POLICY honor_rates_read ON public.honor_rates FOR SELECT TO authenticated USING (true);

-- ---------------------------------------------------------------------------
-- 7. Grants
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.honor_rates, public.honor_settings, public.payroll_periods,
  public.visit_honor_entries, public.tutor_bank_accounts
TO authenticated;
GRANT SELECT ON TABLE public.audit_log TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_payroll_period(text), public.mark_payroll_paid(text) TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
