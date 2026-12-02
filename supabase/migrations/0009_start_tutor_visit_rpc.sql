-- Bright Future Magelang - RPC Mulai Sesi Aman (Bypass RLS USING Conflict pada Upsert)
-- Migration: 0009_start_tutor_visit_rpc.sql
-- Sifat: ADDITIVE & IDEMPOTEN. Aman dijalankan setelah 0008_fix_tutor_assignment_linking.sql.

-- ---------------------------------------------------------------------------
-- 1. Backfill tutor_visits.tutor_id yang masih NULL agar baris lama tertaut
-- ---------------------------------------------------------------------------
UPDATE public.tutor_visits v
SET tutor_id = ta.tutor_id,
    updated_at = now()
FROM public.tutor_assignments ta
WHERE v.tutor_id IS NULL
  AND v.student_id IS NOT NULL
  AND ta.student_id = v.student_id
  AND ta.tutor_id IS NOT NULL;

UPDATE public.tutor_visits v
SET tutor_id = ms.tutor_id,
    updated_at = now()
FROM public.managed_students ms
WHERE v.tutor_id IS NULL
  AND v.student_id IS NOT NULL
  AND ms.id = v.student_id
  AND ms.tutor_id IS NOT NULL;

UPDATE public.tutor_visits v
SET tutor_id = t.id,
    updated_at = now()
FROM public.active_tutors t
WHERE v.tutor_id IS NULL
  AND NULLIF(btrim(COALESCE(v.tutor_name, '')), '') IS NOT NULL
  AND lower(btrim(t.name)) = lower(btrim(v.tutor_name));

-- ---------------------------------------------------------------------------
-- 2. Perluas policy tutor_visits agar tutor pengganti juga bisa membaca & menulis
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS tutor_visits_select_policy ON public.tutor_visits;
CREATE POLICY tutor_visits_select_policy ON public.tutor_visits
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND (
        tutor_id IN (SELECT public.current_tutor_ids())
        OR substitute_tutor_id IN (SELECT public.current_tutor_ids())
      )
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
      AND (
        tutor_id IN (SELECT public.current_tutor_ids())
        OR substitute_tutor_id IN (SELECT public.current_tutor_ids())
      )
    )
  )
  WITH CHECK (
    public.is_active_admin()
    OR (
      public.is_active_role('tutor')
      AND (
        tutor_id IN (SELECT public.current_tutor_ids())
        OR substitute_tutor_id IN (SELECT public.current_tutor_ids())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. RPC SECURITY DEFINER untuk memulai sesi kunjungan (G3: checkin_at dari server)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_tutor_visit(
  p_visit_id text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit record;
  v_is_admin boolean := public.is_active_admin();
  v_caller_tutor_id text;
  v_profile record;
  v_effective_tutor_id text;
  v_student_id text;
  v_checkin_at timestamptz;
  v_tutor_name text;
  v_zone text;
  v_program text;
  v_allowed boolean := false;
BEGIN
  IF NOT (v_is_admin OR public.is_active_role('tutor')) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Tutor atau Admin aktif yang dapat memulai sesi.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF btrim(COALESCE(p_visit_id, '')) = '' THEN
    RAISE EXCEPTION 'visit_id wajib diisi.';
  END IF;

  IF NOT v_is_admin THEN
    SELECT id INTO v_caller_tutor_id FROM public.current_tutor_ids() LIMIT 1;

    -- Auto-ensure active_tutors dari profil tutor login bila belum terhubung
    IF v_caller_tutor_id IS NULL THEN
      SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid() AND status = 'active' LIMIT 1;
      IF FOUND THEN
        v_caller_tutor_id := COALESCE(NULLIF(btrim(v_profile.tutor_id), ''), 'tutor-' || left(auth.uid()::text, 12));
        INSERT INTO public.active_tutors (
          id, profile_id, name, univ, spec, load_label, status, rating, district, phone, email, updated_at
        ) VALUES (
          v_caller_tutor_id,
          auth.uid(),
          COALESCE(NULLIF(btrim(v_profile.name), ''), 'Tutor Bright Future'),
          'Mitra Pengajar Bright Future',
          COALESCE(NULLIF(btrim(v_profile.summary), ''), 'Bimbingan Privat'),
          '0 Siswa Aktif',
          'Tersedia',
          5.0,
          'Magelang',
          v_profile.whatsapp,
          v_profile.login_email,
          now()
        )
        ON CONFLICT (id) DO UPDATE SET
          profile_id = COALESCE(public.active_tutors.profile_id, EXCLUDED.profile_id),
          updated_at = now();

        UPDATE public.profiles
        SET tutor_id = v_caller_tutor_id,
            updated_at = now()
        WHERE id = auth.uid() AND (tutor_id IS NULL OR tutor_id = '');
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;

  IF FOUND THEN
    IF v_visit.status IN ('selesai', 'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif') THEN
      RAISE EXCEPTION 'Sesi kunjungan ini sudah selesai atau dibatalkan.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NOT v_is_admin THEN
      IF (v_visit.tutor_id IS NOT NULL AND v_visit.tutor_id IN (SELECT public.current_tutor_ids()))
         OR (v_visit.substitute_tutor_id IS NOT NULL AND v_visit.substitute_tutor_id IN (SELECT public.current_tutor_ids())) THEN
        v_allowed := true;
      ELSIF v_visit.tutor_id IS NULL THEN
        -- Baris legacy tanpa tutor_id: izinkan claim hanya bila siswa binaan tutor ini atau tutor_name cocok profil
        IF v_visit.student_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.tutor_assignments ta
          WHERE ta.student_id = v_visit.student_id AND ta.tutor_id IN (SELECT public.current_tutor_ids())
        ) THEN
          v_allowed := true;
        ELSIF v_visit.student_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.managed_students ms
          WHERE ms.id = v_visit.student_id AND ms.tutor_id IN (SELECT public.current_tutor_ids())
        ) THEN
          v_allowed := true;
        ELSIF EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid() AND lower(btrim(COALESCE(v_visit.tutor_name, ''))) = lower(btrim(p.name))
        ) THEN
          v_allowed := true;
        END IF;
      END IF;

      IF NOT v_allowed THEN
        RAISE EXCEPTION 'Akses ditolak: sesi kunjungan ini bukan milik tutor yang login.'
          USING ERRCODE = 'insufficient_privilege';
      END IF;
    END IF;
  END IF;

  v_checkin_at := COALESCE(CASE WHEN FOUND THEN v_visit.checkin_at ELSE NULL END, now());
  v_student_id := COALESCE(NULLIF(p_payload->>'studentId', ''), CASE WHEN FOUND THEN v_visit.student_id ELSE NULL END);
  v_tutor_name := COALESCE(NULLIF(p_payload->>'tutorName', ''), CASE WHEN FOUND THEN v_visit.tutor_name ELSE NULL END);
  v_zone := NULLIF(btrim(COALESCE(p_payload->>'zone', CASE WHEN FOUND THEN v_visit.zone ELSE NULL END, '')), '');
  IF v_zone IS NULL AND v_student_id IS NOT NULL THEN
    SELECT NULLIF(btrim(district), '') INTO v_zone FROM public.managed_students WHERE id = v_student_id;
  END IF;
  v_program := COALESCE(NULLIF(btrim(COALESCE(p_payload->>'program', CASE WHEN FOUND THEN v_visit.program ELSE NULL END, '')), ''), 'reguler');

  v_effective_tutor_id := COALESCE(
    CASE WHEN FOUND THEN v_visit.tutor_id ELSE NULL END,
    v_caller_tutor_id,
    NULLIF(btrim(COALESCE(p_payload->>'tutorId', '')), '')
  );

  -- Pastikan v_effective_tutor_id valid di active_tutors (cegah FK error bila berasal dari payload)
  IF v_effective_tutor_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.active_tutors WHERE id = v_effective_tutor_id
  ) THEN
    v_effective_tutor_id := COALESCE(
      v_caller_tutor_id,
      (SELECT id FROM public.active_tutors WHERE lower(btrim(name)) = lower(btrim(COALESCE(v_tutor_name, ''))) LIMIT 1)
    );
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.tutor_visits (
      id, student_id, student_name, level, visit_time, status, address, subject,
      parent_name, parent_wa, parent_wa_normalized, duration_minutes, elapsed_minutes,
      tutor_id, tutor_name, checkin_at, zone, program, updated_at
    ) VALUES (
      p_visit_id,
      v_student_id,
      COALESCE(NULLIF(btrim(COALESCE(p_payload->>'studentName', '')), ''), 'Siswa'),
      COALESCE(p_payload->>'level', ''),
      COALESCE(p_payload->>'time', ''),
      'berlangsung',
      COALESCE(p_payload->>'address', ''),
      COALESCE(p_payload->>'subject', ''),
      p_payload->>'parentName',
      p_payload->>'parentWa',
      public.normalize_id_phone(COALESCE(p_payload->>'parentWa', '')),
      COALESCE((p_payload->>'durationMinutes')::integer, 70),
      0,
      v_effective_tutor_id,
      v_tutor_name,
      v_checkin_at,
      v_zone,
      v_program,
      now()
    );
  ELSE
    UPDATE public.tutor_visits
    SET status = 'berlangsung',
        tutor_id = COALESCE(tutor_id, v_effective_tutor_id),
        tutor_name = COALESCE(NULLIF(tutor_name, ''), v_tutor_name),
        checkin_at = v_checkin_at,
        elapsed_minutes = COALESCE(elapsed_minutes, 0),
        zone = COALESCE(NULLIF(zone, ''), v_zone),
        program = COALESCE(NULLIF(program, ''), v_program, 'reguler'),
        updated_at = now()
    WHERE id = p_visit_id;
  END IF;

  RETURN jsonb_build_object(
    'visitId', p_visit_id,
    'status', 'berlangsung',
    'checkinAt', v_checkin_at,
    'tutorId', v_effective_tutor_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_tutor_visit(text, jsonb) TO authenticated;
