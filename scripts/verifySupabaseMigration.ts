import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

async function verifyMigration() {
  dotenv.config({ path: '.env.local' });
  dotenv.config();
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) {
    throw new Error('VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi.');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const tableNames = [
    'profiles',
    'registrations',
    'invoices',
    'managed_students',
    'active_tutors',
    'tutor_registrations',
    'tutor_assignments',
    'tutor_visits',
    'learning_materials',
    'student_quiz_passes',
    'system_settings',
  ];

  console.log('=== Verifikasi Migrasi Supabase Bright Future ===');
  for (const table of tableNames) {
    const { count, error } = await supabase
      .from(table)
      .select('*', { count: 'exact', head: true });
    if (error) {
      console.error(`❌ ${table}: ${error.message}`);
    } else {
      console.log(`✅ ${table}: ${count ?? 0} rows`);
    }
  }
}

verifyMigration().catch((err) => {
  console.error('[Verify] Fatal:', err);
  process.exit(1);
});
