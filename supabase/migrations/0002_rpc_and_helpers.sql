-- Bright Future Magelang - Helper Functions & Transactional RPCs
-- Migration: 0002_rpc_and_helpers.sql

-- 1. Normalisasi nomor telepon Indonesia -> 08...
CREATE OR REPLACE FUNCTION public.normalize_id_phone(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits text;
BEGIN
  IF raw IS NULL OR btrim(raw) = '' THEN
    RETURN '';
  END IF;
  digits := regexp_replace(raw, '[^0-9]', '', 'g');
  IF digits LIKE '62%' THEN
    digits := '0' || substr(digits, 3);
  ELSIF digits LIKE '8%' THEN
    digits := '0' || digits;
  END IF;
  RETURN digits;
END;
$$;

-- 1b. Helper RLS & Otorisasi (memverifikasi status='active' langsung via PK auth.uid())
CREATE OR REPLACE FUNCTION public.is_active_role(required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role = required_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_role('admin');
$$;

CREATE OR REPLACE FUNCTION public.is_active_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role = 'admin'
      AND p.sub_role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_profile_identifier()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.identifier FROM public.profiles p
  WHERE p.id = auth.uid() AND p.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_profile_whatsapp_norm()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_tutor_ids()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id FROM public.active_tutors t
  JOIN public.profiles p ON (t.profile_id = p.id OR (p.tutor_id IS NOT NULL AND t.id = p.tutor_id))
  WHERE p.id = auth.uid() AND p.status = 'active' AND p.role = 'tutor';
$$;

-- 2. Resolusi email Auth internal berdasarkan role + identifier (ID Siswa / WA / Email)
-- SECURITY DEFINER agar tabel profiles tetap tertutup dari anon.
CREATE OR REPLACE FUNCTION public.resolve_login_email(p_role text, p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text;
  clean_id text;
  norm_phone text;
  matched_email text;
BEGIN
  clean_role := lower(btrim(COALESCE(p_role, '')));
  clean_id := lower(btrim(COALESCE(p_identifier, '')));
  IF clean_role = '' OR clean_id = '' THEN
    RETURN NULL;
  END IF;

  norm_phone := public.normalize_id_phone(clean_id);

  SELECT p.login_email INTO matched_email
  FROM public.profiles p
  WHERE p.role = clean_role
    AND p.status = 'active'
    AND (
      lower(p.identifier) = clean_id
      OR lower(p.login_email) = clean_id
      OR (norm_phone <> '' AND p.whatsapp_normalized = norm_phone)
      OR (p.student_id IS NOT NULL AND lower(p.student_id) = clean_id)
      OR (p.tutor_id IS NOT NULL AND lower(p.tutor_id) = clean_id)
    )
  LIMIT 1;

  RETURN matched_email;
END;
$$;

-- 3. Cek duplikasi nomor WA tanpa membocorkan PII ke browser publik
CREATE OR REPLACE FUNCTION public.check_whatsapp_registered(p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  norm_phone text;
  exists_flag boolean := false;
BEGIN
  norm_phone := public.normalize_id_phone(p_phone);
  IF char_length(norm_phone) < 9 THEN
    RETURN jsonb_build_object('isDuplicate', false);
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.registrations r
    WHERE r.whatsapp_normalized = norm_phone
      AND r.payment_status <> 'expired'
    UNION ALL
    SELECT 1 FROM public.managed_students ms
    WHERE ms.whatsapp_normalized = norm_phone
  ) INTO exists_flag;

  RETURN jsonb_build_object('isDuplicate', exists_flag);
END;
$$;

-- 4. Pendaftaran siswa baru atomik (registrations + invoices + scoped checkout token)
CREATE OR REPLACE FUNCTION public.create_public_registration(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id text;
  v_student_name text;
  v_level text;
  v_parent_name text;
  v_whatsapp text;
  v_whatsapp_norm text;
  v_home_address text;
  v_address_notes text;
  v_schedule jsonb;
  v_special_notes text;
  v_has_sibling boolean;
  v_total_sessions integer;
  v_total_amount numeric;
  v_applied_discount numeric;
  v_invoice_number text;
  v_payment_method text;
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz;
BEGIN
  v_student_id := btrim(COALESCE(payload->>'studentId', ''));
  v_student_name := btrim(COALESCE(payload->>'studentName', ''));
  v_level := lower(btrim(COALESCE(payload->>'level', '')));
  v_parent_name := btrim(COALESCE(payload->>'parentName', ''));
  v_whatsapp := btrim(COALESCE(payload->>'whatsapp', ''));
  v_whatsapp_norm := public.normalize_id_phone(v_whatsapp);
  v_home_address := btrim(COALESCE(payload->>'homeAddress', ''));
  v_address_notes := NULLIF(btrim(COALESCE(payload->>'addressNotes', '')), '');
  v_schedule := COALESCE(payload->'selectedSchedule', '[]'::jsonb);
  v_special_notes := NULLIF(btrim(COALESCE(payload->>'specialNotes', '')), '');
  v_has_sibling := COALESCE((payload->>'hasSiblingDiscount')::boolean, false);
  v_total_sessions := COALESCE((payload->>'totalSessions')::integer, 8);
  v_total_amount := COALESCE((payload->>'totalAmount')::numeric, 0);
  v_applied_discount := COALESCE((payload->>'appliedDiscount')::numeric, 0);
  v_invoice_number := btrim(COALESCE(payload->>'invoiceNumber', ''));
  v_payment_method := COALESCE(NULLIF(btrim(payload->>'paymentMethod'), ''), 'midtrans');

  IF v_student_id = '' OR v_invoice_number = '' THEN
    RAISE EXCEPTION 'studentId dan invoiceNumber wajib diisi';
  END IF;
  IF char_length(v_student_name) < 2 OR char_length(v_parent_name) < 2 THEN
    RAISE EXCEPTION 'Nama siswa dan orang tua minimal 2 karakter';
  END IF;
  IF v_level NOT IN ('calistung', 'tk', 'sd', 'smp', 'sma') THEN
    RAISE EXCEPTION 'Jenjang belajar tidak valid';
  END IF;
  IF char_length(v_whatsapp_norm) < 10 OR char_length(v_whatsapp_norm) > 15 THEN
    RAISE EXCEPTION 'Format nomor WhatsApp tidak valid';
  END IF;
  IF char_length(v_home_address) < 5 THEN
    RAISE EXCEPTION 'Alamat rumah terlalu pendek';
  END IF;
  IF v_total_sessions < 1 OR v_total_sessions > 48 THEN
    RAISE EXCEPTION 'Total sesi harus antara 1 sampai 48';
  END IF;
  IF v_total_amount < 0 OR v_applied_discount < 0 THEN
    RAISE EXCEPTION 'Nominal tidak valid';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.registrations r
    WHERE r.whatsapp_normalized = v_whatsapp_norm
      AND r.payment_status <> 'expired'
  ) THEN
    RAISE EXCEPTION 'Nomor WhatsApp sudah terdaftar dalam sistem';
  END IF;

  v_raw_token := encode(gen_random_bytes(24), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  v_expires_at := now() + interval '24 hours';

  INSERT INTO public.registrations (
    student_id, student_name, level, parent_name, whatsapp, whatsapp_normalized,
    home_address, address_notes, selected_schedule, special_notes, has_sibling_discount,
    total_sessions, total_amount, applied_discount, invoice_number, payment_method, payment_status
  ) VALUES (
    v_student_id, v_student_name, v_level, v_parent_name, v_whatsapp, v_whatsapp_norm,
    v_home_address, v_address_notes, v_schedule, v_special_notes, v_has_sibling,
    v_total_sessions, v_total_amount, v_applied_discount, v_invoice_number, v_payment_method, 'pending'
  );

  INSERT INTO public.invoices (
    inv, student_id, parent, student_name, package_type, package_name, channel,
    amount, status, invoice_date, total_meetings, whatsapp, whatsapp_normalized,
    checkout_token_hash, checkout_token_expires_at
  ) VALUES (
    v_invoice_number,
    v_student_id,
    v_parent_name,
    v_student_name,
    'paket',
    'Paket Privat ' || upper(v_level) || ' (' || v_total_sessions || ' Sesi)',
    CASE WHEN v_payment_method = 'manual_transfer' THEN 'Transfer Manual Bank Jateng' ELSE 'Midtrans Snap / Core API' END,
    v_total_amount,
    'PENDING',
    to_char(now(), 'YYYY-MM-DD'),
    v_total_sessions,
    v_whatsapp,
    v_whatsapp_norm,
    v_token_hash,
    v_expires_at
  )
  ON CONFLICT (inv) DO NOTHING;

  RETURN jsonb_build_object(
    'studentId', v_student_id,
    'invoiceNumber', v_invoice_number,
    'checkoutToken', v_raw_token,
    'expiresAt', v_expires_at
  );
END;
$$;

-- 5. Status pembayaran publik aman via Scoped Checkout Token (0 PII)
CREATE OR REPLACE FUNCTION public.get_public_checkout_status(p_invoice text, p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token_hash text;
  v_inv record;
  v_reg_status text;
BEGIN
  IF btrim(COALESCE(p_invoice, '')) = '' OR btrim(COALESCE(p_token, '')) = '' THEN
    RETURN jsonb_build_object('authorized', false);
  END IF;

  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

  SELECT i.inv, i.status, i.paid_at, i.checkout_token_hash, i.checkout_token_expires_at, i.student_id
  INTO v_inv
  FROM public.invoices i
  WHERE i.inv = p_invoice
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('authorized', false);
  END IF;

  IF v_inv.checkout_token_hash IS DISTINCT FROM v_token_hash
     OR (v_inv.checkout_token_expires_at IS NOT NULL AND v_inv.checkout_token_expires_at < now()) THEN
    RETURN jsonb_build_object('authorized', false);
  END IF;

  IF v_inv.student_id IS NOT NULL THEN
    SELECT r.payment_status INTO v_reg_status FROM public.registrations r WHERE r.student_id = v_inv.student_id;
  END IF;

  RETURN jsonb_build_object(
    'authorized', true,
    'invoiceStatus', v_inv.status,
    'paymentStatus', COALESCE(v_reg_status, CASE WHEN v_inv.status = 'LUNAS' THEN 'paid' ELSE 'pending' END),
    'isPaid', v_inv.status = 'LUNAS',
    'paidAt', v_inv.paid_at
  );
END;
$$;

-- 6. Penugasan tutor atomik (tutor_assignments + registrations + managed_students)
CREATE OR REPLACE FUNCTION public.assign_tutor_atomic(assignment jsonb, managed_student jsonb DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id text := btrim(COALESCE(assignment->>'studentId', ''));
  v_tutor_name text := btrim(COALESCE(assignment->>'tutorName', ''));
  v_tutor_id text := NULLIF(btrim(COALESCE(assignment->>'tutorId', '')), '');
  v_assigned_at timestamptz := COALESCE(NULLIF(assignment->>'assignedAt', '')::timestamptz, now());
  v_wa text := COALESCE(assignment->>'whatsapp', '');
BEGIN
  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin aktif yang dapat menugaskan tutor';
  END IF;

  IF v_student_id = '' OR v_tutor_name = '' THEN
    RAISE EXCEPTION 'studentId dan tutorName wajib diisi';
  END IF;

  IF v_tutor_id IS NULL THEN
    SELECT id INTO v_tutor_id FROM public.active_tutors WHERE lower(name) = lower(v_tutor_name) LIMIT 1;
  END IF;

  INSERT INTO public.tutor_assignments (
    student_id, assignment_id, student_name, tutor_id, tutor_name, tutor_phone,
    district, level, grade, address, parent_name, whatsapp, whatsapp_normalized,
    subjects, schedule, match_score, status, assigned_at, notes, updated_at
  ) VALUES (
    v_student_id,
    COALESCE(NULLIF(assignment->>'id', ''), v_student_id),
    COALESCE(assignment->>'studentName', ''),
    v_tutor_id,
    v_tutor_name,
    assignment->>'tutorPhone',
    COALESCE(assignment->>'district', ''),
    COALESCE(assignment->>'level', ''),
    assignment->>'grade',
    assignment->>'address',
    assignment->>'parentName',
    v_wa,
    public.normalize_id_phone(v_wa),
    COALESCE(assignment->'subjects', '[]'::jsonb),
    COALESCE(assignment->'schedule', '[]'::jsonb),
    NULLIF(assignment->>'matchScore', '')::numeric,
    COALESCE(NULLIF(assignment->>'status', ''), 'aktif'),
    v_assigned_at,
    assignment->>'notes',
    now()
  )
  ON CONFLICT (student_id) DO UPDATE SET
    assignment_id = EXCLUDED.assignment_id,
    student_name = EXCLUDED.student_name,
    tutor_id = EXCLUDED.tutor_id,
    tutor_name = EXCLUDED.tutor_name,
    tutor_phone = EXCLUDED.tutor_phone,
    district = EXCLUDED.district,
    level = EXCLUDED.level,
    grade = EXCLUDED.grade,
    address = EXCLUDED.address,
    parent_name = EXCLUDED.parent_name,
    whatsapp = EXCLUDED.whatsapp,
    whatsapp_normalized = EXCLUDED.whatsapp_normalized,
    subjects = EXCLUDED.subjects,
    schedule = EXCLUDED.schedule,
    match_score = EXCLUDED.match_score,
    status = EXCLUDED.status,
    assigned_at = EXCLUDED.assigned_at,
    notes = EXCLUDED.notes,
    updated_at = now();

  UPDATE public.registrations
  SET assigned_tutor_id = v_tutor_id,
      assigned_tutor = v_tutor_name,
      assigned_at = v_assigned_at,
      updated_at = now()
  WHERE student_id = v_student_id;

  IF managed_student IS NOT NULL AND jsonb_typeof(managed_student) = 'object' THEN
    INSERT INTO public.managed_students (
      id, student_name, level, grade, school_origin, parent_name, parent_relation,
      whatsapp, whatsapp_normalized, address, district, tutor_id, tutor_name,
      subjects, package_sessions, completed_sessions, status, join_date,
      last_evaluation_score, notes, updated_at
    ) VALUES (
      COALESCE(NULLIF(managed_student->>'id', ''), v_student_id),
      COALESCE(managed_student->>'studentName', ''),
      COALESCE(managed_student->>'level', ''),
      COALESCE(managed_student->>'grade', ''),
      COALESCE(managed_student->>'schoolOrigin', ''),
      COALESCE(managed_student->>'parentName', ''),
      COALESCE(NULLIF(managed_student->>'parentRelation', ''), 'Wali'),
      COALESCE(managed_student->>'whatsapp', ''),
      public.normalize_id_phone(COALESCE(managed_student->>'whatsapp', '')),
      COALESCE(managed_student->>'address', ''),
      COALESCE(managed_student->>'district', ''),
      v_tutor_id,
      COALESCE(NULLIF(managed_student->>'tutorName', ''), v_tutor_name),
      COALESCE(managed_student->'subjects', '[]'::jsonb),
      COALESCE((managed_student->>'packageSessions')::integer, 8),
      COALESCE((managed_student->>'completedSessions')::integer, 0),
      COALESCE(NULLIF(managed_student->>'status', ''), 'aktif'),
      COALESCE(NULLIF(managed_student->>'joinDate', ''), to_char(now(), 'YYYY-MM-DD')),
      NULLIF(managed_student->>'lastEvaluationScore', '')::numeric,
      managed_student->>'notes',
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      student_name = EXCLUDED.student_name,
      level = EXCLUDED.level,
      grade = EXCLUDED.grade,
      school_origin = EXCLUDED.school_origin,
      parent_name = EXCLUDED.parent_name,
      parent_relation = EXCLUDED.parent_relation,
      whatsapp = EXCLUDED.whatsapp,
      whatsapp_normalized = EXCLUDED.whatsapp_normalized,
      address = EXCLUDED.address,
      district = EXCLUDED.district,
      tutor_id = EXCLUDED.tutor_id,
      tutor_name = EXCLUDED.tutor_name,
      subjects = EXCLUDED.subjects,
      package_sessions = EXCLUDED.package_sessions,
      status = EXCLUDED.status,
      notes = EXCLUDED.notes,
      updated_at = now();
  END IF;
END;
$$;

-- 7. Penyelesaian sesi kunjungan tutor idempotent (mencegah double-deduction)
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
BEGIN
  IF NOT (public.is_active_admin() OR public.is_active_role('tutor')) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Tutor atau Admin aktif yang dapat menyelesaikan sesi';
  END IF;

  IF btrim(COALESCE(p_visit_id, '')) = '' OR btrim(COALESCE(p_idempotency_key, '')) = '' THEN
    RAISE EXCEPTION 'visit_id dan idempotency_key wajib diisi';
  END IF;

  -- Cek apakah idempotency key sudah pernah diproses
  IF EXISTS (SELECT 1 FROM public.tutor_visits WHERE completion_idempotency_key = p_idempotency_key) THEN
    SELECT * INTO v_visit FROM public.tutor_visits WHERE completion_idempotency_key = p_idempotency_key LIMIT 1;
    RETURN jsonb_build_object('visitId', v_visit.id, 'alreadyProcessed', true, 'sessionIncremented', false);
  END IF;

  SELECT * INTO v_visit FROM public.tutor_visits WHERE id = p_visit_id FOR UPDATE;

  IF FOUND AND NOT public.is_active_admin() AND v_visit.tutor_id IS NOT NULL THEN
    IF NOT (v_visit.tutor_id IN (SELECT public.current_tutor_ids())) THEN
      RAISE EXCEPTION 'Akses ditolak: sesi kunjungan ini bukan milik tutor yang login';
    END IF;
  END IF;

  v_score := NULLIF(p_payload->>'score', '')::numeric;

  IF NOT FOUND THEN
    INSERT INTO public.tutor_visits (
      id, student_id, student_name, level, visit_time, status, address, subject,
      score, focus_rating, independence_rating, notes, parent_wa, parent_wa_normalized,
      parent_name, duration_minutes, elapsed_minutes, is_sent_to_parent,
      tutor_id, tutor_name, has_photo, completion_idempotency_key, updated_at
    ) VALUES (
      p_visit_id,
      NULLIF(p_payload->>'studentId', ''),
      COALESCE(p_payload->>'studentName', ''),
      COALESCE(p_payload->>'level', ''),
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
      COALESCE((p_payload->>'elapsedMinutes')::integer, 70),
      COALESCE((p_payload->>'isSentToParent')::boolean, false),
      NULLIF(p_payload->>'tutorId', ''),
      p_payload->>'tutorName',
      COALESCE((p_payload->>'hasPhoto')::boolean, false),
      p_idempotency_key,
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
        elapsed_minutes = COALESCE(NULLIF(p_payload->>'elapsedMinutes', '')::integer, elapsed_minutes),
        is_sent_to_parent = COALESCE((p_payload->>'isSentToParent')::boolean, is_sent_to_parent),
        has_photo = COALESCE((p_payload->>'hasPhoto')::boolean, has_photo),
        completion_idempotency_key = p_idempotency_key,
        updated_at = now()
    WHERE id = p_visit_id;
  END IF;

  IF NOT v_already_completed AND COALESCE(NULLIF(p_payload->>'studentId', ''), v_visit.student_id) IS NOT NULL THEN
    UPDATE public.managed_students
    SET completed_sessions = completed_sessions + 1,
        last_evaluation_score = COALESCE(v_score, last_evaluation_score),
        status = CASE WHEN completed_sessions + 1 >= package_sessions THEN 'perlu_perpanjang' ELSE status END,
        updated_at = now()
    WHERE id = COALESCE(NULLIF(p_payload->>'studentId', ''), v_visit.student_id);
    v_incremented := true;
  END IF;

  RETURN jsonb_build_object(
    'visitId', p_visit_id,
    'alreadyProcessed', false,
    'sessionIncremented', v_incremented
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.normalize_id_phone(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_whatsapp_registered(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_registration(jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_checkout_status(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_tutor_atomic(jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tutor_visit(text, text, jsonb) TO authenticated;
