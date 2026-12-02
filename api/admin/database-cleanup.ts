import { requireAdminAuth } from '../../src/server/httpUtils.ts';
import { getSupabaseAdminClient } from '../../src/server/supabaseAdmin.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    if (res.setHeader) res.setHeader('Allow', ['POST']);
    return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
  }

  const auth = await requireAdminAuth(req, { requireSuperAdmin: true });
  if (!auth.ok) {
    return res.status(auth.status).json({ status: 'error', message: auth.message });
  }

  const supabase = getSupabaseAdminClient();
  // Urutkan tabel anak ber-FK ON DELETE RESTRICT lebih dulu sebelum induknya
  const operationalTables = [
    'student_quiz_passes',
    'visit_honor_entries',
    'payroll_periods',
    'tutor_bank_accounts',
    'tutor_visits',
    'tutor_assignments',
    'managed_students',
    'tutor_registrations',
    'invoices',
    'registrations',
    'active_tutors',
  ];

  let deletedCount = 0;
  const errors: string[] = [];

  for (const table of operationalTables) {
    const pk =
      table === 'registrations' || table === 'tutor_assignments'
        ? 'student_id'
        : table === 'invoices'
        ? 'inv'
        : table === 'student_quiz_passes'
        ? 'quiz_id'
        : table === 'tutor_bank_accounts'
        ? 'tutor_id'
        : 'id';

    const { data: rows, error: selectErr } = await supabase.from(table).select(pk);
    if (selectErr) {
      errors.push(`${table}: ${selectErr.message}`);
      continue;
    }

    const count = rows?.length || 0;
    if (count > 0) {
      const { error: deleteErr } = await supabase.from(table).delete().neq(pk, '__never_match__');
      if (deleteErr) {
        errors.push(`${table}: ${deleteErr.message}`);
      } else {
        deletedCount += count;
      }
    }
  }

  // Delete non-admin portal profiles & auth users
  const { data: profiles } = await supabase.from('profiles').select('id, role');
  let retainedCount = 0;

  for (const prof of profiles || []) {
    if (prof.role === 'admin') {
      retainedCount++;
      continue;
    }
    await supabase.auth.admin.deleteUser(prof.id).catch(() => {});
    deletedCount++;
  }

  if (errors.length > 0) {
    return res.status(500).json({
      status: 'error',
      message: `Sebagian tabel gagal dibersihkan: ${errors.join('; ')}`,
      deletedCount,
      retainedCount,
      errors,
    });
  }

  return res.status(200).json({
    status: 'success',
    deletedCount,
    retainedCount,
  });
}
