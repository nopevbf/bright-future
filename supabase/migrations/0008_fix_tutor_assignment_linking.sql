-- Bright Future Magelang - Perbaikan Penugasan Siswa ke Tutor & Tautan Profil Tutor
-- Migration: 0008_fix_tutor_assignment_linking.sql
-- Sifat: ADDITIVE & IDEMPOTEN. Aman dijalankan setelah 0007_auto_honor_entries.sql.

-- ---------------------------------------------------------------------------
-- 1. Perluas current_tutor_ids() agar akun login tutor tetap terhubung ke active_tutors
--    meski profiles.tutor_id belum terisi (cocok via profile_id, tutor_id, nama, atau WA).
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
      NULLIF(btrim(COALESCE(t.phone, '')), '') IS NOT NULL
      AND public.normalize_id_phone(t.phone) = COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
    )
  )
  WHERE p.id = auth.uid()
    AND p.status = 'active'
    AND p.role = 'tutor';
$$;

-- ---------------------------------------------------------------------------
-- 2. Perkuat assign_tutor_atomic() agar:
--    a) Otomatis memastikan baris tutor ada di public.active_tutors sebelum FK disisipkan
--    b) Menyinkronkan profiles.tutor_id jika akun tutor sudah dibuat
--    c) Menjaga CHECK constraint parent_relation, status, dan completed_sessions <= package_sessions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_tutor_atomic(assignment jsonb, managed_student jsonb DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id text := btrim(COALESCE(assignment->>'studentId', ''));
  v_tutor_name text := btrim(COALESCE(assignment->>'tutorName', ''));
  v_requested_tutor_id text := NULLIF(btrim(COALESCE(assignment->>'tutorId', '')), '');
  v_tutor_id text;
  v_tutor_phone text := NULLIF(btrim(COALESCE(assignment->>'tutorPhone', '')), '');
  v_assigned_at timestamptz := COALESCE(NULLIF(assignment->>'assignedAt', '')::timestamptz, now());
  v_wa text := COALESCE(assignment->>'whatsapp', '');
  v_profile_id uuid;
  v_slug text;
  v_parent_relation text;
  v_student_status text;
  v_pkg_sessions integer;
  v_done_sessions integer;
BEGIN
  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin aktif yang dapat menugaskan tutor';
  END IF;

  IF v_student_id = '' OR v_tutor_name = '' THEN
    RAISE EXCEPTION 'studentId dan tutorName wajib diisi';
  END IF;

  -- Cek apakah v_requested_tutor_id benar-benar ada di active_tutors
  IF v_requested_tutor_id IS NOT NULL THEN
    SELECT id INTO v_tutor_id
    FROM public.active_tutors
    WHERE id = v_requested_tutor_id
    LIMIT 1;
  END IF;

  -- Fallback cocokkan nama di active_tutors
  IF v_tutor_id IS NULL THEN
    SELECT id INTO v_tutor_id
    FROM public.active_tutors
    WHERE lower(btrim(name)) = lower(btrim(v_tutor_name))
    LIMIT 1;
  END IF;

  -- Cari akun profil tutor aktif yang cocok nama / nomor WA
  SELECT p.id INTO v_profile_id
  FROM public.profiles p
  WHERE p.role = 'tutor'
    AND p.status = 'active'
    AND (
      lower(btrim(p.name)) = lower(btrim(v_tutor_name))
      OR (
        v_tutor_phone IS NOT NULL
        AND COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier)) = public.normalize_id_phone(v_tutor_phone)
      )
    )
  LIMIT 1;

  -- Auto-ensure baris di active_tutors jika belum ada (mencegah FK violation)
  IF v_tutor_id IS NULL THEN
    v_slug := regexp_replace(lower(v_tutor_name), '[^a-z0-9]+', '-', 'g');
    v_slug := regexp_replace(v_slug, '^-|-$', '', 'g');
    v_tutor_id := COALESCE(v_requested_tutor_id, NULLIF(v_slug, ''), gen_random_uuid()::text);

    INSERT INTO public.active_tutors (
      id, profile_id, name, univ, spec, load_label, status, rating, district, phone, updated_at
    ) VALUES (
      v_tutor_id,
      v_profile_id,
      v_tutor_name,
      'Mitra Pengajar Bright Future',
      'Bimbingan Privat',
      '1 Siswa Aktif',
      'Tersedia',
      5.0,
      COALESCE(NULLIF(btrim(assignment->>'district'), ''), 'Magelang'),
      v_tutor_phone,
      now()
    )
    ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.active_tutors WHERE id = v_tutor_id) THEN
      SELECT id INTO v_tutor_id FROM public.active_tutors WHERE lower(btrim(name)) = lower(btrim(v_tutor_name)) LIMIT 1;
    END IF;
  ELSIF v_profile_id IS NOT NULL THEN
    UPDATE public.active_tutors
    SET profile_id = COALESCE(profile_id, v_profile_id),
        updated_at = now()
    WHERE id = v_tutor_id AND profile_id IS NULL;
  END IF;

  -- Sinkronkan profiles.tutor_id agar sesi & RLS konsisten
  IF v_profile_id IS NOT NULL AND v_tutor_id IS NOT NULL THEN
    UPDATE public.profiles
    SET tutor_id = v_tutor_id,
        updated_at = now()
    WHERE id = v_profile_id AND (tutor_id IS NULL OR tutor_id = '');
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
    v_tutor_phone,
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
    CASE WHEN assignment->>'status' IN ('aktif', 'selesai', 'dibatalkan') THEN assignment->>'status' ELSE 'aktif' END,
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
    v_parent_relation := CASE
      WHEN managed_student->>'parentRelation' IN ('Ibu', 'Ayah', 'Wali') THEN managed_student->>'parentRelation'
      ELSE 'Wali'
    END;
    v_student_status := CASE
      WHEN managed_student->>'status' IN ('aktif', 'perlu_perpanjang', 'cuti') THEN managed_student->>'status'
      ELSE 'aktif'
    END;
    v_pkg_sessions := GREATEST(1, COALESCE((managed_student->>'packageSessions')::integer, 8));
    v_done_sessions := LEAST(v_pkg_sessions, GREATEST(0, COALESCE((managed_student->>'completedSessions')::integer, 0)));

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
      v_parent_relation,
      COALESCE(managed_student->>'whatsapp', ''),
      public.normalize_id_phone(COALESCE(managed_student->>'whatsapp', '')),
      COALESCE(managed_student->>'address', ''),
      COALESCE(managed_student->>'district', ''),
      v_tutor_id,
      COALESCE(NULLIF(managed_student->>'tutorName', ''), v_tutor_name),
      COALESCE(managed_student->'subjects', '[]'::jsonb),
      v_pkg_sessions,
      v_done_sessions,
      v_student_status,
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

-- ---------------------------------------------------------------------------
-- 3. Backfill idempoten tautan antara profiles (role='tutor') dan active_tutors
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
      NULLIF(btrim(COALESCE(t.phone, '')), '') IS NOT NULL
      AND public.normalize_id_phone(t.phone) = COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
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
      NULLIF(btrim(COALESCE(t.phone, '')), '') IS NOT NULL
      AND public.normalize_id_phone(t.phone) = COALESCE(p.whatsapp_normalized, public.normalize_id_phone(p.identifier))
    )
  );

GRANT EXECUTE ON FUNCTION public.assign_tutor_atomic(jsonb, jsonb) TO authenticated;
