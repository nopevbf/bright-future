-- Bright Future Magelang - Row Level Security (RLS) Policies
-- Migration: 0003_rls_policies.sql
-- Helper functions didefinisikan pada 0002_rpc_and_helpers.sql

-- Enable RLS on all 11 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_tutors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managed_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_quiz_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- 1. profiles
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_active_admin());

-- 2. active_tutors (public read for landing page & dispatch)
DROP POLICY IF EXISTS active_tutors_select_public ON public.active_tutors;
CREATE POLICY active_tutors_select_public ON public.active_tutors
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS active_tutors_admin_write ON public.active_tutors;
CREATE POLICY active_tutors_admin_write ON public.active_tutors
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 3. registrations (anon uses RPC create_public_registration; no anon SELECT!)
DROP POLICY IF EXISTS registrations_select_policy ON public.registrations;
CREATE POLICY registrations_select_policy ON public.registrations
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('orang_tua')
      AND whatsapp_normalized = public.current_profile_whatsapp_norm()
    )
    OR (
      public.is_active_role('siswa')
      AND lower(student_id) = lower(public.current_profile_identifier())
    )
  );

DROP POLICY IF EXISTS registrations_admin_write ON public.registrations;
CREATE POLICY registrations_admin_write ON public.registrations
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 4. invoices (anon uses scoped checkout RPC; no anon SELECT!)
DROP POLICY IF EXISTS invoices_select_policy ON public.invoices;
CREATE POLICY invoices_select_policy ON public.invoices
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('orang_tua')
      AND whatsapp_normalized = public.current_profile_whatsapp_norm()
    )
  );

DROP POLICY IF EXISTS invoices_admin_write ON public.invoices;
CREATE POLICY invoices_admin_write ON public.invoices
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 5. managed_students
DROP POLICY IF EXISTS managed_students_select_policy ON public.managed_students;
CREATE POLICY managed_students_select_policy ON public.managed_students
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('siswa')
      AND lower(id) = lower(public.current_profile_identifier())
    )
    OR (
      public.is_active_role('orang_tua')
      AND whatsapp_normalized = public.current_profile_whatsapp_norm()
    )
    OR (
      public.is_active_role('tutor')
      AND (
        tutor_id IN (SELECT public.current_tutor_ids())
        OR id IN (
          SELECT ta.student_id FROM public.tutor_assignments ta
          WHERE ta.tutor_id IN (SELECT public.current_tutor_ids())
        )
      )
    )
  );

DROP POLICY IF EXISTS managed_students_siswa_update_profile ON public.managed_students;
CREATE POLICY managed_students_siswa_update_profile ON public.managed_students
  FOR UPDATE TO authenticated
  USING (
    public.is_active_role('siswa')
    AND lower(id) = lower(public.current_profile_identifier())
  )
  WITH CHECK (
    public.is_active_role('siswa')
    AND lower(id) = lower(public.current_profile_identifier())
  );

DROP POLICY IF EXISTS managed_students_admin_write ON public.managed_students;
CREATE POLICY managed_students_admin_write ON public.managed_students
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 6. tutor_registrations
DROP POLICY IF EXISTS tutor_registrations_anon_insert ON public.tutor_registrations;
CREATE POLICY tutor_registrations_anon_insert ON public.tutor_registrations
  FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending_review' AND char_length(full_name) >= 2);

DROP POLICY IF EXISTS tutor_registrations_admin_all ON public.tutor_registrations;
CREATE POLICY tutor_registrations_admin_all ON public.tutor_registrations
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 7. tutor_assignments
DROP POLICY IF EXISTS tutor_assignments_select_policy ON public.tutor_assignments;
CREATE POLICY tutor_assignments_select_policy ON public.tutor_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND tutor_id IN (SELECT public.current_tutor_ids())
    )
    OR (
      public.is_active_role('siswa')
      AND lower(student_id) = lower(public.current_profile_identifier())
    )
    OR (
      public.is_active_role('orang_tua')
      AND whatsapp_normalized = public.current_profile_whatsapp_norm()
    )
  );

DROP POLICY IF EXISTS tutor_assignments_admin_write ON public.tutor_assignments;
CREATE POLICY tutor_assignments_admin_write ON public.tutor_assignments
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 8. tutor_visits
DROP POLICY IF EXISTS tutor_visits_select_policy ON public.tutor_visits;
CREATE POLICY tutor_visits_select_policy ON public.tutor_visits
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND tutor_id IN (SELECT public.current_tutor_ids())
    )
    OR (
      public.is_active_role('siswa')
      AND lower(COALESCE(student_id, '')) = lower(public.current_profile_identifier())
    )
    OR (
      public.is_active_role('orang_tua')
      AND parent_wa_normalized = public.current_profile_whatsapp_norm()
    )
  );

DROP POLICY IF EXISTS tutor_visits_tutor_write ON public.tutor_visits;
CREATE POLICY tutor_visits_tutor_write ON public.tutor_visits
  FOR ALL TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND tutor_id IN (SELECT public.current_tutor_ids())
    )
  )
  WITH CHECK (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND tutor_id IN (SELECT public.current_tutor_ids())
    )
  );

-- 9. learning_materials
DROP POLICY IF EXISTS learning_materials_select_policy ON public.learning_materials;
CREATE POLICY learning_materials_select_policy ON public.learning_materials
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR status = 'disetujui'
    OR (public.is_active_role('tutor') AND uploader_user_id = auth.uid())
  );

DROP POLICY IF EXISTS learning_materials_tutor_insert ON public.learning_materials;
CREATE POLICY learning_materials_tutor_insert ON public.learning_materials
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND uploader_user_id = auth.uid()
      AND status = 'menunggu_review'
    )
  );

DROP POLICY IF EXISTS learning_materials_admin_write ON public.learning_materials;
CREATE POLICY learning_materials_admin_write ON public.learning_materials
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 10. student_quiz_passes
DROP POLICY IF EXISTS student_quiz_passes_select_policy ON public.student_quiz_passes;
CREATE POLICY student_quiz_passes_select_policy ON public.student_quiz_passes
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('siswa')
      AND lower(student_id) = lower(public.current_profile_identifier())
    )
    OR (
      public.is_active_role('orang_tua')
      AND student_id IN (
        SELECT ms.id FROM public.managed_students ms
        WHERE ms.whatsapp_normalized = public.current_profile_whatsapp_norm()
      )
    )
  );

DROP POLICY IF EXISTS student_quiz_passes_siswa_insert ON public.student_quiz_passes;
CREATE POLICY student_quiz_passes_siswa_insert ON public.student_quiz_passes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_admin()
    OR (
      public.is_active_role('siswa')
      AND lower(student_id) = lower(public.current_profile_identifier())
    )
  );

-- 11. system_settings (public read only for safe config keys)
DROP POLICY IF EXISTS system_settings_select_public ON public.system_settings;
CREATE POLICY system_settings_select_public ON public.system_settings
  FOR SELECT TO anon, authenticated
  USING (key IN ('maintenance', 'midtrans'));

DROP POLICY IF EXISTS system_settings_admin_write ON public.system_settings;
CREATE POLICY system_settings_admin_write ON public.system_settings
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());
