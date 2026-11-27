import { parseJsonBody, requireAdminAuth } from '../../../src/server/httpUtils.ts';
import { getSupabaseAdminClient } from '../../../src/server/supabaseAdmin.ts';
import { handleAdminCreateUser } from '../../../src/server/adminUsersHandlers.ts';
import { normalizeIndonesianPhone } from '../../../src/lib/supabase/mappers.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    if (res.setHeader) res.setHeader('Allow', ['POST']);
    return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
  }

  const auth = await requireAdminAuth(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ status: 'error', message: auth.message });
  }

  const body = await parseJsonBody(req);
  const limit = Math.min(100, Math.max(1, Number(body?.limit || 50)));
  const offset = Math.max(0, Number(body?.offset || 0));

  const supabase = getSupabaseAdminClient();
  const { data: existingProfiles } = await supabase
    .from('profiles')
    .select('role, identifier, whatsapp_normalized');

  const existingKeys = new Set<string>(
    (existingProfiles || []).map((p: any) => `${p.role}:${String(p.identifier).toLowerCase()}`)
  );

  let createdCount = 0;
  let skippedCount = 0;

  // 1. Sync verified/paid registrations -> siswa & orang_tua
  const { data: regs } = await supabase
    .from('registrations')
    .select('student_id, student_name, parent_name, whatsapp, level, payment_status')
    .in('payment_status', ['paid', 'verified'])
    .range(offset, offset + limit - 1);

  for (const reg of regs || []) {
    const waNorm = normalizeIndonesianPhone(reg.whatsapp);
    const siswaKey = `siswa:${String(reg.student_id).toLowerCase()}`;
    if (!existingKeys.has(siswaKey)) {
      const result = await handleAdminCreateUser(
        {
          name: reg.student_name,
          role: 'siswa',
          identifier: reg.student_id,
          whatsapp: reg.whatsapp,
          password: `${reg.student_id}`,
          summary: `Siswa ${String(reg.level || '').toUpperCase()} • Terhubung Supabase`,
          studentId: reg.student_id,
        },
        supabase
      );
      if (result.status === 201) {
        createdCount++;
        existingKeys.add(siswaKey);
      }
    } else {
      skippedCount++;
    }

    if (waNorm) {
      const parentKey = `orang_tua:${waNorm.toLowerCase()}`;
      if (!existingKeys.has(parentKey)) {
        const result = await handleAdminCreateUser(
          {
            name: reg.parent_name,
            role: 'orang_tua',
            identifier: waNorm,
            whatsapp: waNorm,
            password: `Wali@${waNorm.slice(-4)}`,
            summary: `Wali dari ${reg.student_name} • Terhubung Supabase`,
          },
          supabase
        );
        if (result.status === 201) {
          createdCount++;
          existingKeys.add(parentKey);
        }
      } else {
        skippedCount++;
      }
    }
  }

  // 2. Sync accepted tutor registrations -> tutor
  const { data: tutors } = await supabase
    .from('tutor_registrations')
    .select('id, full_name, whatsapp, subjects, district')
    .eq('status', 'accepted')
    .range(offset, offset + limit - 1);

  for (const tutor of tutors || []) {
    const waNorm = normalizeIndonesianPhone(tutor.whatsapp);
    if (!waNorm) continue;
    const tutorKey = `tutor:${waNorm.toLowerCase()}`;
    if (!existingKeys.has(tutorKey)) {
      const result = await handleAdminCreateUser(
        {
          name: tutor.full_name,
          role: 'tutor',
          identifier: waNorm,
          whatsapp: waNorm,
          password: `Tutor@${waNorm.slice(-4)}`,
          summary: `Tutor ${tutor.subjects} (${tutor.district}) • Terhubung Supabase`,
        },
        supabase
      );
      if (result.status === 201) {
        createdCount++;
        existingKeys.add(tutorKey);
      }
    } else {
      skippedCount++;
    }
  }

  return res.status(200).json({
    status: 'success',
    createdCount,
    skippedCount,
  });
}
