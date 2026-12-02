-- Bright Future Magelang - Pembuat Entri Honor Otomatis (Completion & Cancellation)
-- Migration: 0007_auto_honor_entries.sql
-- Sifat: ADDITIVE. Aman dijalankan setelah 0006_tutor_payroll.sql tanpa mengubah data lama.
-- Guardrail: G1, G2, G3, G4, G6, G7, G8, G9, G12, G13, G14, G17

-- ---------------------------------------------------------------------------
-- 1. Kolom tambahan pada tutor_visits untuk idempotensi batal & kelonggaran
-- ---------------------------------------------------------------------------
ALTER TABLE public.tutor_visits
  ADD COLUMN IF NOT EXISTS cancel_idempotency_key text UNIQUE,
  ADD COLUMN IF NOT EXISTS grace_applied boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS geofence_passed boolean;

-- ---------------------------------------------------------------------------
-- 2. Normalisasi jenjang konsisten dengan normalizeLevel() di TypeScript
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_honor_level(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    (regexp_match(lower(btrim(COALESCE(raw, ''))), '\y(calistung|tk|sd|smp|sma)\y'))[1],
    lower(btrim(COALESCE(raw, '')))
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Helper internal: periode terbuka pertama (G2 rollover + G14 bulan WIB)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_or_create_open_payroll_period(
  p_tutor_id text,
  p_target_month text
)
RETURNS TABLE(period_id text, resolved_month text, is_rollover boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_month text := p_target_month;
  v_period record;
  v_step integer := 0;
BEGIN
  LOOP
    v_step := v_step + 1;
    IF v_step > 12 THEN
      RAISE EXCEPTION 'Semua periode honor 12 bulan ke depan sudah terkunci.' USING ERRCODE = 'check_violation';
    END IF;

    SELECT id, status INTO v_period
    FROM public.payroll_periods
    WHERE tutor_id = p_tutor_id AND month = v_month
    FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.payroll_periods (tutor_id, month, status)
      VALUES (p_tutor_id, v_month, 'draft')
      ON CONFLICT (tutor_id, month) DO NOTHING;

      SELECT id, status INTO v_period
      FROM public.payroll_periods
      WHERE tutor_id = p_tutor_id AND month = v_month
      FOR UPDATE;
    END IF;

    IF v_period.status = 'draft' THEN
      period_id := v_period.id;
      resolved_month := v_month;
      is_rollover := (v_month <> p_target_month);
      RETURN NEXT;
      RETURN;
    END IF;

    v_month := to_char((to_date(v_month || '-01', 'YYYY-MM-DD') + interval '1 month')::date, 'YYYY-MM');
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Helper internal: pembentuk entri honor otomatis (G1, G2, G4, G6, G9, G14)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_auto_honor_entry(
  p_visit_id text,
  p_student_id text,
  p_tutor_id text,
  p_level text,
  p_zone text,
  p_program text,
  p_event_at timestamptz,
  p_reason text,
  p_honor_pct integer,
  p_force_pending boolean,
  p_note text,
  p_is_legacy boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
  v_rate record;
  v_amount integer := NULL;
  v_rate_id text := NULL;
  v_status text;
  v_target_month text;
  v_period_res record;
  v_final_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_norm_level text;
  v_norm_zone text;
  v_norm_program text;
BEGIN
  SELECT * INTO v_settings FROM public.honor_settings WHERE id = 1;

  IF COALESCE(p_is_legacy, false)
     OR (v_settings.cutover_at IS NOT NULL AND p_event_at < v_settings.cutover_at) THEN
    RETURN jsonb_build_object('created', false, 'skipReason', 'legacy');
  END IF;

  IF NULLIF(btrim(COALESCE(p_tutor_id, '')), '') IS NULL THEN
    RETURN jsonb_build_object('created', false, 'skipReason', 'missing_tutor');
  END IF;

  IF COALESCE(p_honor_pct, 0) <= 0 THEN
    RETURN jsonb_build_object('created', false, 'skipReason', 'zero_honor');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.visit_honor_entries
    WHERE visit_id = p_visit_id
      AND COALESCE(student_id, '') = COALESCE(p_student_id, '')
      AND status <> 'rejected'
  ) THEN
    RETURN jsonb_build_object('created', false, 'alreadyExists', true, 'skipReason', 'already_exists');
  END IF;

  v_norm_level := public.normalize_honor_level(p_level);
  v_norm_zone := lower(btrim(COALESCE(p_zone, '')));
  v_norm_program := lower(btrim(COALESCE(NULLIF(p_program, ''), 'reguler')));

  SELECT id, amount INTO v_rate
  FROM public.honor_rates
  WHERE lower(btrim(level)) = v_norm_level
    AND lower(btrim(zone)) = v_norm_zone
    AND lower(btrim(program)) = v_norm_program
  LIMIT 1;

  IF FOUND THEN
    v_amount := (round((v_rate.amount * p_honor_pct)::numeric / 10000.0)::integer) * 100;
    v_rate_id := v_rate.id;
  END IF;

  v_status := CASE WHEN v_amount IS NULL OR p_force_pending THEN 'pending' ELSE 'approved' END;
  v_target_month := to_char(p_event_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM');

  SELECT * INTO v_period_res
  FROM public.get_or_create_open_payroll_period(p_tutor_id, v_target_month);

  IF v_period_res.is_rollover THEN
    v_final_note := CASE
      WHEN v_final_note IS NULL THEN 'Koreksi periode ' || v_target_month
      ELSE v_final_note || '; Koreksi periode ' || v_target_month
    END;
  END IF;

  INSERT INTO public.visit_honor_entries (
    visit_id, student_id, tutor_id, period_id, rate_id, amount, reason, status, note
  ) VALUES (
    p_visit_id, p_student_id, p_tutor_id, v_period_res.period_id, v_rate_id,
    v_amount, p_reason, v_status, v_final_note
  )
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'created', true,
    'status', v_status,
    'amount', v_amount,
    'reason', p_reason,
    'needsRate', v_amount IS NULL,
    'periodId', v_period_res.period_id,
    'periodMonth', v_period_res.resolved_month
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Perbarui complete_tutor_visit agar membuat entri honor otomatis (atomik)
-- ---------------------------------------------------------------------------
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

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;

  IF FOUND AND NOT public.is_active_admin() THEN
    IF v_visit.tutor_id IS NOT NULL
       AND NOT (v_visit.tutor_id IN (SELECT public.current_tutor_ids()))
       AND NOT (v_visit.substitute_tutor_id IS NOT NULL AND v_visit.substitute_tutor_id IN (SELECT public.current_tutor_ids())) THEN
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
    CASE WHEN FOUND THEN v_visit.tutor_id ELSE NULL END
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
-- 6. Pembatalan kunjungan + pembuatan entri honor otomatis (G1, G3, G7, G8, G10)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_tutor_visit(
  p_visit_id text,
  p_cancel_kind text,
  p_idempotency_key text,
  p_note text DEFAULT NULL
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
  v_recipient_tutor_id text;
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

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kunjungan % tidak ditemukan.', p_visit_id USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT public.is_active_admin() THEN
    IF NOT (
      (v_visit.tutor_id IS NOT NULL AND v_visit.tutor_id IN (SELECT public.current_tutor_ids()))
      OR (v_visit.substitute_tutor_id IS NOT NULL AND v_visit.substitute_tutor_id IN (SELECT public.current_tutor_ids()))
    ) THEN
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

  UPDATE public.tutor_visits
  SET status = v_target_status,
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
    v_recipient_tutor_id := COALESCE(v_visit.substitute_tutor_id, v_visit.tutor_id);
    IF v_recipient_tutor_id IS NULL AND v_visit.tutor_name IS NOT NULL THEN
      SELECT id INTO v_recipient_tutor_id FROM public.active_tutors WHERE lower(name) = lower(v_visit.tutor_name) LIMIT 1;
    END IF;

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
-- 7. Grants & Revokes (helper internal tidak boleh dipanggil langsung oleh klien)
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.get_or_create_open_payroll_period(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_auto_honor_entry(text, text, text, text, text, text, timestamptz, text, integer, boolean, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tutor_visit(text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_tutor_visit(text, text, text, text) TO authenticated;
