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
  const operationalTables = [
    'student_quiz_passes',
    'tutor_visits',
    'tutor_assignments',
    'managed_students',
    'tutor_registrations',
    'invoices',
    'registrations',
  ];

  let deletedCount = 0;

  for (const table of operationalTables) {
    const pk = table === 'registrations' || table === 'tutor_assignments'
      ? 'student_id'
      : table === 'invoices'
      ? 'inv'
      : table === 'student_quiz_passes'
      ? 'quiz_id'
      : 'id';

    const { data: rows } = await supabase.from(table).select(pk);
    const count = rows?.length || 0;
    if (count > 0) {
      await supabase.from(table).delete().neq(pk, '__never_match__');
      deletedCount += count;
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

  return res.status(200).json({
    status: 'success',
    deletedCount,
    retainedCount,
  });
}
