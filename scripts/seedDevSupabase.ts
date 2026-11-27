import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { AuthRole } from '../src/types/database';
import { buildDeterministicLoginEmail, normalizeWhatsapp } from './migrateFirestoreToSupabase';

if (process.env.NODE_ENV === 'production') {
  console.error('[SeedDev] Refusing to seed development fixtures when NODE_ENV=production.');
  process.exit(1);
}

async function seedDev() {
  dotenv.config({ path: '.env.local' });
  dotenv.config();
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) {
    throw new Error('VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di environment.');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const devAccounts: Array<{
    role: AuthRole;
    subRole?: string;
    identifier: string;
    name: string;
    whatsapp?: string;
    password: string;
    summary: string;
    studentId?: string;
  }> = [
    {
      role: 'admin',
      subRole: 'super_admin',
      identifier: 'admin@brightfuture.id',
      name: 'Super Admin Dev',
      password: process.env.DEV_ADMIN_PASSWORD || 'DevAdmin#2026',
      summary: 'Super Admin Development',
    },
    {
      role: 'tutor',
      identifier: 'anindya.tutor@brightfuture.id',
      name: 'Kak Anindya, S.Pd.',
      whatsapp: '081234567890',
      password: process.env.DEV_PORTAL_PASSWORD || 'DevPortal#123',
      summary: 'Tutor SD UMUM & Matematika',
    },
    {
      role: 'siswa',
      identifier: 'BF-2026-09-8492',
      studentId: 'BF-2026-09-8492',
      name: 'Kevin Pratama',
      whatsapp: '085173230198',
      password: process.env.DEV_PORTAL_PASSWORD || 'DevPortal#123',
      summary: 'Siswa Kelas 4 SD',
    },
    {
      role: 'orang_tua',
      identifier: '085173230198',
      name: 'Ibu Deasy Kurnia',
      whatsapp: '085173230198',
      password: process.env.DEV_PORTAL_PASSWORD || 'DevPortal#123',
      summary: 'Wali Kevin Pratama',
    },
  ];

  for (const acc of devAccounts) {
    const loginEmail = buildDeterministicLoginEmail(acc.role, acc.identifier);
    const { data, error } = await supabase.auth.admin.createUser({
      email: loginEmail,
      password: acc.password,
      email_confirm: true,
      app_metadata: {
        role: acc.role,
        sub_role: acc.subRole || null,
        identifier: acc.identifier,
      },
      user_metadata: {
        role: acc.role,
        sub_role: acc.subRole || null,
        identifier: acc.identifier,
        name: acc.name,
      },
    });
    if (data?.user?.id) {
      await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          role: acc.role,
          sub_role: acc.subRole || null,
          identifier: acc.identifier,
          login_email: loginEmail,
          name: acc.name,
          whatsapp: acc.whatsapp || null,
          whatsapp_normalized: normalizeWhatsapp(acc.whatsapp || acc.identifier),
          summary: acc.summary,
          student_id: acc.studentId || null,
          is_verified: true,
          status: 'active',
        },
        { onConflict: 'role,identifier' }
      );
    } else if (error) {
      console.warn(`[SeedDev] Skip ${loginEmail}: ${error.message}`);
    }
  }

  await supabase.from('active_tutors').upsert(
    [
      {
        id: 'TUTOR-DEV-1',
        name: 'Kak Anindya, S.Pd.',
        univ: 'Pendidikan Matematika UNY',
        spec: 'SD UMUM & Matematika',
        status: 'Tersedia',
        rating: 4.9,
        district: 'Secang',
      },
    ],
    { onConflict: 'id' }
  );

  await supabase.from('managed_students').upsert(
    [
      {
        id: 'BF-2026-09-8492',
        student_name: 'Kevin Pratama',
        level: 'SD UMUM',
        grade: 'Kelas 4 SD',
        school_origin: 'SD Tarakanita Magelang',
        parent_name: 'Ibu Deasy Kurnia',
        parent_relation: 'Ibu',
        whatsapp: '085173230198',
        whatsapp_normalized: '6285173230198',
        address: 'Jl. Raya Secang No. 42, Kab. Magelang',
        district: 'Secang',
        tutor_id: 'TUTOR-DEV-1',
        tutor_name: 'Kak Anindya, S.Pd.',
        subjects: ['Tematik', 'Matematika'],
        package_sessions: 8,
        completed_sessions: 3,
        status: 'aktif',
        join_date: '2026-09-01',
      },
    ],
    { onConflict: 'id' }
  );

  console.log('[SeedDev] Development fixtures seeded successfully.');
}

seedDev().catch((err) => {
  console.error('[SeedDev] Fatal:', err);
  process.exit(1);
});
