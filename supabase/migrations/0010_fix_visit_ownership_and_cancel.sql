-- Bright Future Magelang - Perbaikan Verifikasi Kepemilikan Tutor & Pembatalan Kunjungan Virtual
-- Migration: 0010_fix_visit_ownership_and_cancel.sql
-- Sifat: ADDITIVE & IDEMPOTEN. Aman dijalankan setelah 0009_start_tutor_visit_rpc.sql.

-- ---------------------------------------------------------------------------
-- 1. Perkuat current_tutor_ids(): cocokkan via profile_id, tutor_id, nama lengkap,
--    nama pokok tanpa gelar, WA ternormalisasi, atau email.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_tutor_ids()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id
  FROM public.active_tutors t
  JOIN public.profiles p ON (
    t.profile_id = p.id
    OR (p.tutor_id IS NOT NULL AND t.id = p.tutor_id)
    OR (NULLIF(btrim(p.name), '') IS NOT NULL AND lower(btrim(t.name)) = lower(btrim(p.name)))
    OR (
      char_length(btrim(split_part(COALESCE(p.name, ''), ',', 1))) >= 3
      AND lower(btrim(split_part(t.name, ',', 1))) = lower(btrim(split_part(p.name, ',', 1)))
    )
    OR (
      NULLIF(btrim(COALESCE(t.phone, '')), '') IS NOT NULL
      AND public.normalize_id_phone(t.phone) = COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
    )
    OR (
      NULLIF(btrim(COALESCE(t.email, '')), '') IS NOT NULL
      AND lower(btrim(t.email)) IN (lower(btrim(COALESCE(p.login_email, ''))), lower(btrim(COALESCE(p.identifier, ''))))
    )
  )
  WHERE p.id = auth.uid()
    AND p.status = 'active'
    AND p.role = 'tutor';
$$;

-- ---------------------------------------------------------------------------
-- 2. Helper tunggal pemeriksaan kepemilikan kunjungan tutor
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_tutor_access_visit(
  p_visit_tutor_id text,
  p_substitute_tutor_id text,
  p_student_id text,
  p_visit_tutor_name text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_name text;
  v_base_profile_name text;
  v_base_visit_name text;
BEGIN
  IF public.is_active_admin() THEN
    RETURN true;
  END IF;

  IF NOT public.is_active_role('tutor') THEN
    RETURN false;
  END IF;

  IF p_visit_tutor_id IS NOT NULL AND p_visit_tutor_id IN (SELECT public.current_tutor_ids()) THEN
    RETURN true;
  END IF;

  IF p_substitute_tutor_id IS NOT NULL AND p_substitute_tutor_id IN (SELECT public.current_tutor_ids()) THEN
    RETURN true;
  END IF;

  IF NULLIF(btrim(COALESCE(p_student_id, '')), '') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.tutor_assignments ta
      WHERE ta.student_id = p_student_id
        AND (
          ta.tutor_id IN (SELECT public.current_tutor_ids())
          OR (
            char_length(btrim(split_part(COALESCE(ta.tutor_name, ''), ',', 1))) >= 3
            AND EXISTS (
              SELECT 1 FROM public.profiles p
              WHERE p.id = auth.uid()
                AND lower(btrim(split_part(ta.tutor_name, ',', 1))) = lower(btrim(split_part(p.name, ',', 1)))
            )
          )
        )
    ) THEN
      RETURN true;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.managed_students ms
      WHERE ms.id = p_student_id
        AND (
          ms.tutor_id IN (SELECT public.current_tutor_ids())
          OR (
            char_length(btrim(split_part(COALESCE(ms.tutor_name, ''), ',', 1))) >= 3
            AND EXISTS (
              SELECT 1 FROM public.profiles p
              WHERE p.id = auth.uid()
                AND lower(btrim(split_part(ms.tutor_name, ',', 1))) = lower(btrim(split_part(p.name, ',', 1)))
            )
          )
        )
    ) THEN
      RETURN true;
    END IF;
  END IF;

  IF p_visit_tutor_id IS NULL AND NULLIF(btrim(COALESCE(p_visit_tutor_name, '')), '') IS NOT NULL THEN
    SELECT p.name INTO v_profile_name FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1;
    v_base_profile_name := lower(btrim(split_part(COALESCE(v_profile_name, ''), ',', 1)));
    v_base_visit_name := lower(btrim(split_part(COALESCE(p_visit_tutor_name, ''), ',', 1)));
    IF char_length(v_base_profile_name) >= 3 AND v_base_visit_name = v_base_profile_name THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Backfill idempoten tautan tutor dan tutor_visits.tutor_id yang NULL
-- ---------------------------------------------------------------------------
UPDATE public.active_tutors t
SET profile_id = p.id,
    updated_at = now()
FROM public.profiles p
WHERE p.role = 'tutor'
  AND p.status = 'active'
  AND t.profile_id IS NULL
  AND (
    (p.tutor_id IS NOT NULL AND t.id = p.tutor_id)
    OR lower(btrim(t.name)) = lower(btrim(p.name))
    OR (
      char_length(btrim(split_part(COALESCE(p.name, ''), ',', 1))) >= 3
      AND lower(btrim(split_part(t.name, ',', 1))) = lower(btrim(split_part(p.name, ',', 1)))
    )
    OR (
      NULLIF(btrim(COALESCE(t.phone, '')), '') IS NOT NULL
      AND public.normalize_id_phone(t.phone) = COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
    )
    OR (
      NULLIF(btrim(COALESCE(t.email, '')), '') IS NOT NULL
      AND lower(btrim(t.email)) IN (lower(btrim(COALESCE(p.login_email, ''))), lower(btrim(COALESCE(p.identifier, ''))))
    )
  );

UPDATE public.profiles p
SET tutor_id = t.id,
    updated_at = now()
FROM public.active_tutors t
WHERE p.role = 'tutor'
  AND p.status = 'active'
  AND (p.tutor_id IS NULL OR p.tutor_id = '')
  AND (
    t.profile_id = p.id
    OR lower(btrim(t.name)) = lower(btrim(p.name))
    OR (
      char_length(btrim(split_part(COALESCE(p.name, ''), ',', 1))) >= 3
      AND lower(btrim(split_part(t.name, ',', 1))) = lower(btrim(split_part(p.name, ',', 1)))
    )
  );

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
  AND (
    lower(btrim(t.name)) = lower(btrim(v.tutor_name))
    OR (
      char_length(btrim(split_part(v.tutor_name, ',', 1))) >= 3
      AND lower(btrim(split_part(t.name, ',', 1))) = lower(btrim(split_part(v.tutor_name, ',', 1)))
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Perbarui cancel_tutor_visit (DROP overload 4 argumen lama sebelum buat 5 argumen)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.cancel_tutor_visit(text, text, text, text);

CREATE OR REPLACE FUNCTION public.cancel_tutor_visit(
  p_visit_id text,
  p_cancel_kind text,
  p_idempotency_key text,
  p_note text DEFAULT NULL,
  p_payload jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit record;
  v_settings record;
  v_now timestamptz := now();
  v_target_status text;
  v_honor_pct integer := 0;
  v_session_consumed boolean := false;
  v_grace_applied boolean := false;
  v_hours_before numeric;
  v_grace_used integer := 0;
  v_reason text;
  v_zone text;
  v_program text;
  v_caller_tutor_id text;
  v_recipient_tutor_id text;
  v_payload_student_id text;
  v_payload_tutor_id text;
  v_payload_tutor_name text;
  v_honor_entry jsonb := jsonb_build_object('created', false, 'skipReason', 'zero_honor');
BEGIN
  IF p_cancel_kind NOT IN ('siswa', 'tutor', 'administratif', 'no_show') THEN
    RAISE EXCEPTION 'Jenis pembatalan tidak valid: %', p_cancel_kind USING ERRCODE = 'check_violation';
  END IF;

  IF p_cancel_kind = 'administratif' THEN
    IF NOT public.is_active_admin() THEN
      RAISE EXCEPTION 'Hanya admin aktif yang dapat melakukan pembatalan administratif.' USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSIF NOT (public.is_active_admin() OR public.is_active_role('tutor')) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Tutor atau Admin aktif yang diizinkan.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF btrim(COALESCE(p_visit_id, '')) = '' OR btrim(COALESCE(p_idempotency_key, '')) = '' THEN
    RAISE EXCEPTION 'visit_id dan idempotency_key wajib diisi';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tutor_visits WHERE cancel_idempotency_key = p_idempotency_key) THEN
    SELECT * INTO v_visit FROM public.tutor_visits WHERE cancel_idempotency_key = p_idempotency_key LIMIT 1;
    RETURN jsonb_build_object(
      'visitId', v_visit.id,
      'alreadyProcessed', true,
      'status', v_visit.status,
      'graceApplied', v_visit.grace_applied,
      'honorEntry', jsonb_build_object('created', false, 'alreadyExists', true, 'skipReason', 'already_exists')
    );
  END IF;

  IF NOT public.is_active_admin() THEN
    SELECT id INTO v_caller_tutor_id FROM public.current_tutor_ids() LIMIT 1;
  END IF;

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;

  IF NOT FOUND THEN
    IF p_payload IS NULL THEN
      RAISE EXCEPTION 'Kunjungan % tidak ditemukan.', p_visit_id USING ERRCODE = 'no_data_found';
    END IF;

    v_payload_student_id := NULLIF(btrim(COALESCE(p_payload->>'studentId', '')), '');
    v_payload_tutor_id := NULLIF(btrim(COALESCE(p_payload->>'tutorId', '')), '');
    v_payload_tutor_name := NULLIF(btrim(COALESCE(p_payload->>'tutorName', '')), '');

    IF NOT public.can_tutor_access_visit(v_payload_tutor_id, NULL, v_payload_student_id, v_payload_tutor_name) THEN
      RAISE EXCEPTION 'Akses ditolak: kunjungan bukan milik tutor yang login.' USING ERRCODE = 'insufficient_privilege';
    END IF;

    v_recipient_tutor_id := COALESCE(v_payload_tutor_id, v_caller_tutor_id);
    IF v_recipient_tutor_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.active_tutors WHERE id = v_recipient_tutor_id
    ) THEN
      v_recipient_tutor_id := v_caller_tutor_id;
    END IF;

    INSERT INTO public.tutor_visits (
      id, student_id, student_name, level, visit_time, status, address, subject,
      parent_name, parent_wa, parent_wa_normalized, tutor_id, tutor_name,
      zone, program, scheduled_at, updated_at
    ) VALUES (
      p_visit_id,
      v_payload_student_id,
      COALESCE(NULLIF(btrim(COALESCE(p_payload->>'studentName', '')), ''), 'Siswa'),
      COALESCE(p_payload->>'level', ''),
      COALESCE(p_payload->>'time', ''),
      'antre',
      COALESCE(p_payload->>'address', ''),
      COALESCE(p_payload->>'subject', ''),
      p_payload->>'parentName',
      p_payload->>'parentWa',
      public.normalize_id_phone(COALESCE(p_payload->>'parentWa', '')),
      v_recipient_tutor_id,
      v_payload_tutor_name,
      NULLIF(btrim(COALESCE(p_payload->>'zone', '')), ''),
      COALESCE(NULLIF(btrim(COALESCE(p_payload->>'program', '')), ''), 'reguler'),
      NULLIF(p_payload->>'scheduledAt', '')::timestamptz,
      now()
    );

    SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;
  ELSE
    IF NOT public.can_tutor_access_visit(v_visit.tutor_id, v_visit.substitute_tutor_id, v_visit.student_id, v_visit.tutor_name) THEN
      RAISE EXCEPTION 'Akses ditolak: kunjungan bukan milik tutor yang login.' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.honor_settings WHERE id = 1;

  v_target_status := CASE p_cancel_kind
    WHEN 'tutor' THEN 'dibatalkan_tutor'
    WHEN 'administratif' THEN 'dibatalkan_administratif'
    ELSE 'dibatalkan'
  END;

  IF p_cancel_kind IN ('tutor', 'administratif') THEN
    v_honor_pct := 0;
    v_session_consumed := false;
    v_grace_applied := false;
  ELSIF p_cancel_kind = 'no_show' THEN
    IF v_visit.checkin_at IS NOT NULL THEN
      v_honor_pct := 100;
      v_session_consumed := true;
    END IF;
  ELSE
    IF v_visit.scheduled_at IS NULL THEN
      RAISE EXCEPTION 'Jadwal kunjungan (scheduled_at) belum terisi.' USING ERRCODE = 'check_violation';
    END IF;
    v_hours_before := EXTRACT(EPOCH FROM (v_visit.scheduled_at - v_now)) / 3600.0;
    IF v_hours_before > v_settings.cancel_partial_hours THEN
      v_honor_pct := 0;
      v_session_consumed := false;
    ELSIF v_hours_before > v_settings.cancel_full_hours THEN
      v_honor_pct := v_settings.cancel_partial_pct;
      IF v_visit.student_id IS NOT NULL THEN
        SELECT count(*) INTO v_grace_used
        FROM public.tutor_visits
        WHERE student_id = v_visit.student_id
          AND grace_applied = true
          AND to_char(cancelled_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') = to_char(v_now AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM');
      END IF;
      IF v_grace_used < v_settings.grace_allowance_per_month THEN
        v_session_consumed := false;
        v_grace_applied := true;
      ELSE
        v_session_consumed := true;
        v_grace_applied := false;
      END IF;
    ELSE
      v_honor_pct := 100;
      v_session_consumed := true;
    END IF;
  END IF;

  v_recipient_tutor_id := COALESCE(v_visit.substitute_tutor_id, v_visit.tutor_id, v_caller_tutor_id);
  IF v_recipient_tutor_id IS NULL AND v_visit.tutor_name IS NOT NULL THEN
    SELECT id INTO v_recipient_tutor_id FROM public.active_tutors WHERE lower(name) = lower(v_visit.tutor_name) LIMIT 1;
  END IF;

  UPDATE public.tutor_visits
  SET status = v_target_status,
      tutor_id = COALESCE(tutor_id, v_caller_tutor_id, v_recipient_tutor_id),
      cancelled_at = v_now,
      cancel_kind = p_cancel_kind,
      grace_applied = v_grace_applied,
      cancel_idempotency_key = p_idempotency_key,
      notes = COALESCE(NULLIF(btrim(COALESCE(p_note, '')), ''), notes),
      updated_at = v_now
  WHERE id = p_visit_id;

  IF v_session_consumed AND v_visit.student_id IS NOT NULL THEN
    UPDATE public.managed_students
    SET completed_sessions = completed_sessions + 1,
        status = CASE WHEN completed_sessions + 1 >= package_sessions THEN 'perlu_perpanjang' ELSE status END,
        updated_at = now()
    WHERE id = v_visit.student_id;
  END IF;

  IF v_honor_pct > 0 THEN
    v_reason := CASE
      WHEN p_cancel_kind = 'no_show' THEN 'no_show'
      WHEN v_honor_pct = 100 THEN 'late_cancel_full'
      ELSE 'late_cancel_partial'
    END;

    v_zone := NULLIF(btrim(COALESCE(v_visit.zone, '')), '');
    IF v_zone IS NULL AND v_visit.student_id IS NOT NULL THEN
      SELECT NULLIF(btrim(district), '') INTO v_zone FROM public.managed_students WHERE id = v_visit.student_id;
    END IF;
    v_program := COALESCE(NULLIF(btrim(COALESCE(v_visit.program, '')), ''), 'reguler');

    v_honor_entry := public.create_auto_honor_entry(
      p_visit_id,
      v_visit.student_id,
      v_recipient_tutor_id,
      v_visit.level,
      v_zone,
      v_program,
      v_now,
      v_reason,
      v_honor_pct,
      false,
      NULLIF(btrim(COALESCE(p_note, '')), ''),
      v_visit.is_legacy
    );
  END IF;

  INSERT INTO public.audit_log (actor, action, entity, entity_id, detail)
  VALUES (auth.uid(), 'cancel_visit', 'tutor_visits', p_visit_id, format('kind=%s, honor_pct=%s, consumed=%s', p_cancel_kind, v_honor_pct, v_session_consumed));

  RETURN jsonb_build_object(
    'visitId', p_visit_id,
    'alreadyProcessed', false,
    'status', v_target_status,
    'honorPct', v_honor_pct,
    'sessionConsumed', v_session_consumed,
    'graceApplied', v_grace_applied,
    'honorEntry', v_honor_entry
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Sinkronkan start_tutor_visit & complete_tutor_visit agar memakai can_tutor_access_visit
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

    IF NOT public.can_tutor_access_visit(v_visit.tutor_id, v_visit.substitute_tutor_id, v_visit.student_id, v_visit.tutor_name) THEN
      RAISE EXCEPTION 'Akses ditolak: sesi kunjungan ini bukan milik tutor yang login.'
        USING ERRCODE = 'insufficient_privilege';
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

CREATE OR REPLACE FUNCTION public.complete_tutor_visit(
  p_visit_id text,
  p_idempotency_key text,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit record;
  v_already_completed boolean := false;
  v_incremented boolean := false;
  v_score numeric;
  v_student_id text;
  v_checkout_at timestamptz;
  v_gps_acc numeric;
  v_geofence_passed boolean;
  v_zone text;
  v_program text;
  v_elapsed integer;
  v_level text;
  v_tutor_name text;
  v_caller_tutor_id text;
  v_recipient_tutor_id text;
  v_substitute_tutor_id text;
  v_is_legacy boolean := false;
  v_settings record;
  v_force_pending boolean := false;
  v_notes text[] := ARRAY[]::text[];
  v_reason text;
  v_honor_entry jsonb := jsonb_build_object('created', false, 'skipReason', 'not_applicable');
BEGIN
  IF NOT (public.is_active_admin() OR public.is_active_role('tutor')) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Tutor atau Admin aktif yang dapat menyelesaikan sesi';
  END IF;

  IF btrim(COALESCE(p_visit_id, '')) = '' OR btrim(COALESCE(p_idempotency_key, '')) = '' THEN
    RAISE EXCEPTION 'visit_id dan idempotency_key wajib diisi';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tutor_visits WHERE completion_idempotency_key = p_idempotency_key) THEN
    SELECT * INTO v_visit FROM public.tutor_visits WHERE completion_idempotency_key = p_idempotency_key LIMIT 1;
    RETURN jsonb_build_object(
      'visitId', v_visit.id,
      'alreadyProcessed', true,
      'sessionIncremented', false,
      'honorEntry', jsonb_build_object('created', false, 'alreadyExists', true, 'skipReason', 'already_exists')
    );
  END IF;

  IF NOT public.is_active_admin() THEN
    SELECT id INTO v_caller_tutor_id FROM public.current_tutor_ids() LIMIT 1;
  END IF;

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;

  IF FOUND THEN
    IF NOT public.can_tutor_access_visit(v_visit.tutor_id, v_visit.substitute_tutor_id, v_visit.student_id, v_visit.tutor_name) THEN
      RAISE EXCEPTION 'Akses ditolak: sesi kunjungan ini bukan milik tutor yang login';
    END IF;
  END IF;

  v_score := NULLIF(p_payload->>'score', '')::numeric;
  v_student_id := COALESCE(NULLIF(p_payload->>'studentId', ''), CASE WHEN FOUND THEN v_visit.student_id ELSE NULL END);
  v_checkout_at := COALESCE(CASE WHEN FOUND THEN v_visit.checkout_at ELSE NULL END, now());
  v_gps_acc := COALESCE(NULLIF(p_payload->>'gpsAccuracyM', '')::numeric, CASE WHEN FOUND THEN v_visit.gps_accuracy_m ELSE NULL END);
  v_geofence_passed := COALESCE((p_payload->>'geofencePassed')::boolean, CASE WHEN FOUND THEN v_visit.geofence_passed ELSE NULL END);
  v_zone := NULLIF(btrim(COALESCE(p_payload->>'zone', CASE WHEN FOUND THEN v_visit.zone ELSE NULL END, '')), '');
  IF v_zone IS NULL AND v_student_id IS NOT NULL THEN
    SELECT NULLIF(btrim(district), '') INTO v_zone FROM public.managed_students WHERE id = v_student_id;
  END IF;
  v_program := COALESCE(NULLIF(btrim(COALESCE(p_payload->>'program', CASE WHEN FOUND THEN v_visit.program ELSE NULL END, '')), ''), 'reguler');
  v_elapsed := COALESCE(NULLIF(p_payload->>'elapsedMinutes', '')::integer, CASE WHEN FOUND THEN v_visit.elapsed_minutes ELSE NULL END, 70);
  v_level := COALESCE(NULLIF(p_payload->>'level', ''), CASE WHEN FOUND THEN v_visit.level ELSE '' END, '');
  v_tutor_name := COALESCE(NULLIF(p_payload->>'tutorName', ''), CASE WHEN FOUND THEN v_visit.tutor_name ELSE NULL END);
  v_substitute_tutor_id := CASE WHEN FOUND THEN v_visit.substitute_tutor_id ELSE NULL END;
  v_is_legacy := CASE WHEN FOUND THEN v_visit.is_legacy ELSE false END;

  v_recipient_tutor_id := COALESCE(
    v_substitute_tutor_id,
    NULLIF(p_payload->>'tutorId', ''),
    CASE WHEN FOUND THEN v_visit.tutor_id ELSE NULL END,
    v_caller_tutor_id
  );
  IF v_recipient_tutor_id IS NULL AND v_tutor_name IS NOT NULL THEN
    SELECT id INTO v_recipient_tutor_id FROM public.active_tutors WHERE lower(name) = lower(v_tutor_name) LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.tutor_visits (
      id, student_id, student_name, level, visit_time, status, address, subject,
      score, focus_rating, independence_rating, notes, parent_wa, parent_wa_normalized,
      parent_name, duration_minutes, elapsed_minutes, is_sent_to_parent,
      tutor_id, tutor_name, has_photo, completion_idempotency_key,
      checkout_at, gps_accuracy_m, geofence_passed, zone, program, updated_at
    ) VALUES (
      p_visit_id,
      v_student_id,
      COALESCE(p_payload->>'studentName', ''),
      v_level,
      COALESCE(p_payload->>'time', ''),
      'selesai',
      COALESCE(p_payload->>'address', ''),
      COALESCE(p_payload->>'subject', ''),
      v_score,
      NULLIF(p_payload->>'focusRating', '')::numeric,
      NULLIF(p_payload->>'independenceRating', '')::numeric,
      p_payload->>'notes',
      p_payload->>'parentWa',
      public.normalize_id_phone(COALESCE(p_payload->>'parentWa', '')),
      p_payload->>'parentName',
      COALESCE((p_payload->>'durationMinutes')::integer, 70),
      v_elapsed,
      COALESCE((p_payload->>'isSentToParent')::boolean, false),
      v_recipient_tutor_id,
      v_tutor_name,
      COALESCE((p_payload->>'hasPhoto')::boolean, false),
      p_idempotency_key,
      v_checkout_at,
      v_gps_acc,
      v_geofence_passed,
      v_zone,
      v_program,
      now()
    );
    v_already_completed := false;
  ELSE
    v_already_completed := (v_visit.status = 'selesai');
    UPDATE public.tutor_visits
    SET status = 'selesai',
        tutor_id = COALESCE(tutor_id, v_recipient_tutor_id),
        score = COALESCE(v_score, score),
        focus_rating = COALESCE(NULLIF(p_payload->>'focusRating', '')::numeric, focus_rating),
        independence_rating = COALESCE(NULLIF(p_payload->>'independenceRating', '')::numeric, independence_rating),
        notes = COALESCE(p_payload->>'notes', notes),
        elapsed_minutes = v_elapsed,
        is_sent_to_parent = COALESCE((p_payload->>'isSentToParent')::boolean, is_sent_to_parent),
        has_photo = COALESCE((p_payload->>'hasPhoto')::boolean, has_photo),
        completion_idempotency_key = p_idempotency_key,
        checkout_at = v_checkout_at,
        gps_accuracy_m = v_gps_acc,
        geofence_passed = v_geofence_passed,
        zone = COALESCE(v_zone, zone),
        program = COALESCE(v_program, program),
        updated_at = now()
    WHERE id = p_visit_id;
  END IF;

  IF NOT v_already_completed AND v_student_id IS NOT NULL THEN
    UPDATE public.managed_students
    SET completed_sessions = completed_sessions + 1,
        last_evaluation_score = COALESCE(v_score, last_evaluation_score),
        status = CASE WHEN completed_sessions + 1 >= package_sessions THEN 'perlu_perpanjang' ELSE status END,
        updated_at = now()
    WHERE id = v_student_id;
    v_incremented := true;
  END IF;

  SELECT * INTO v_settings FROM public.honor_settings WHERE id = 1;
  IF v_geofence_passed IS FALSE THEN
    v_force_pending := true;
    v_notes := array_append(v_notes, 'Geofence gagal, perlu peninjauan admin');
  END IF;
  IF v_gps_acc IS NOT NULL AND v_gps_acc > v_settings.max_gps_accuracy_m THEN
    v_force_pending := true;
    v_notes := array_append(v_notes, format('perlu_verifikasi: akurasi GPS %sm melebihi batas %sm', v_gps_acc, v_settings.max_gps_accuracy_m));
  END IF;
  IF v_elapsed < v_settings.min_session_minutes THEN
    v_force_pending := true;
    v_notes := array_append(v_notes, format('Durasi minimum %s menit belum terpenuhi (%s menit)', v_settings.min_session_minutes, v_elapsed));
  END IF;

  v_reason := CASE WHEN v_substitute_tutor_id IS NOT NULL THEN 'substitute' ELSE 'completed' END;
  v_honor_entry := public.create_auto_honor_entry(
    p_visit_id,
    v_student_id,
    v_recipient_tutor_id,
    v_level,
    v_zone,
    v_program,
    v_checkout_at,
    v_reason,
    100,
    v_force_pending,
    array_to_string(v_notes, '; '),
    v_is_legacy
  );

  RETURN jsonb_build_object(
    'visitId', p_visit_id,
    'alreadyProcessed', false,
    'sessionIncremented', v_incremented,
    'honorEntry', v_honor_entry
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.can_tutor_access_visit(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_tutor_access_visit(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_tutor_visit(text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tutor_visit(text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_tutor_visit(text, jsonb) TO authenticated;
