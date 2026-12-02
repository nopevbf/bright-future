import type { SupabaseClient } from '@supabase/supabase-js';
import { buildCanonicalLoginEmail } from '../lib/supabase/authService.ts';
import { mapProfileFromDb, normalizeIndonesianPhone } from '../lib/supabase/mappers.ts';
import type { AuthRole } from '../types/database.ts';
import { getSupabaseAdminClient } from './supabaseAdmin.ts';

export async function handleAdminListUsers(adminClient?: SupabaseClient) {
  const supabase = adminClient || getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return { status: 500, body: { status: 'error', message: error.message } };
  }

  return {
    status: 200,
    body: {
      status: 'success',
      users: (data || []).map(mapProfileFromDb),
    },
  };
}

export async function handleAdminCreateUser(
  payload: {
    name?: string;
    role?: AuthRole;
    subRole?: string | null;
    identifier?: string;
    whatsapp?: string;
    password?: string;
    summary?: string;
    studentId?: string;
    tutorId?: string;
  },
  adminClient?: SupabaseClient
) {
  const role = payload.role;
  const identifier = (payload.identifier || '').trim();
  const password = (payload.password || '').trim();
  const name = (payload.name || '').trim() || 'Pengguna Portal';

  if (!role || !['admin', 'tutor', 'siswa', 'orang_tua'].includes(role)) {
    return { status: 400, body: { status: 'error', message: 'Peran pengguna tidak valid.' } };
  }
  if (!identifier) {
    return { status: 400, body: { status: 'error', message: 'Identifier akun wajib diisi.' } };
  }
  if (password.length < 6) {
    return {
      status: 400,
      body: { status: 'error', message: 'Kata sandi minimal 6 karakter sesuai standar keamanan.' },
    };
  }

  const supabase = adminClient || getSupabaseAdminClient();
  const loginEmail = buildCanonicalLoginEmail(role, identifier);
  const subRole = role === 'admin' ? payload.subRole || 'admin' : null;
  const waSource = payload.whatsapp || (!/[a-z]/i.test(identifier) ? identifier : '');
  const whatsappNorm = normalizeIndonesianPhone(waSource);

  const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
    email: loginEmail,
    password,
    email_confirm: true,
    app_metadata: {
      role,
      sub_role: subRole,
      identifier,
    },
    user_metadata: {
      name,
      identifier,
    },
  });

  if (authErr || !createdAuth?.user) {
    return {
      status: 400,
      body: { status: 'error', message: authErr?.message || 'Gagal membuat user Supabase Auth.' },
    };
  }

  const resolvedTutorId =
    role === 'tutor' ? payload.tutorId || `tutor-${createdAuth.user.id.slice(0, 12)}` : null;

  const profileRow = {
    id: createdAuth.user.id,
    role,
    sub_role: subRole,
    identifier,
    login_email: loginEmail,
    name,
    whatsapp: waSource || null,
    whatsapp_normalized: whatsappNorm || null,
    summary: payload.summary || `${role.toUpperCase()} Bright Future`,
    student_id: payload.studentId || (role === 'siswa' ? identifier : null),
    tutor_id: resolvedTutorId,
    is_verified: true,
    status: 'active',
    updated_at: new Date().toISOString(),
  };

  const { error: profErr } = await supabase.from('profiles').upsert(profileRow, { onConflict: 'id' });
  if (profErr) {
    return { status: 500, body: { status: 'error', message: profErr.message } };
  }

  if (role === 'tutor' && resolvedTutorId) {
    await supabase.from('active_tutors').upsert(
      {
        id: resolvedTutorId,
        profile_id: createdAuth.user.id,
        name,
        univ: 'Mitra Pengajar Bright Future',
        spec: payload.summary || 'Bimbingan Privat',
        load_label: '0 Siswa Aktif',
        status: 'Tersedia',
        rating: 5.0,
        district: 'Magelang',
        phone: waSource || null,
        email: loginEmail,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  }

  return {
    status: 201,
    body: {
      status: 'success',
      user: mapProfileFromDb(profileRow),
    },
  };
}

export async function handleAdminUpdateUser(
  userId: string,
  updates: {
    name?: string;
    role?: AuthRole;
    subRole?: string | null;
    identifier?: string;
    whatsapp?: string;
    password?: string;
    summary?: string;
    status?: 'active' | 'revoked' | 'inactive';
  },
  adminClient?: SupabaseClient
) {
  if (!userId) {
    return { status: 400, body: { status: 'error', message: 'User ID wajib diisi.' } };
  }

  if (updates.password && updates.password.trim().length < 6) {
    return {
      status: 400,
      body: { status: 'error', message: 'Kata sandi baru minimal 6 karakter.' },
    };
  }

  const supabase = adminClient || getSupabaseAdminClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { status: 404, body: { status: 'error', message: 'Profil akun tidak ditemukan.' } };
  }

  const nextRole = updates.role || existing.role;
  const nextSubRole =
    updates.subRole !== undefined
      ? updates.subRole
      : nextRole === 'admin'
      ? existing.sub_role || 'admin'
      : null;
  const nextIdentifier = updates.identifier ? updates.identifier.trim() : existing.identifier;
  const nextName = updates.name ? updates.name.trim() : existing.name;
  const nextStatus = updates.status || existing.status;

  const authPatch: Record<string, any> = {
    app_metadata: {
      role: nextRole,
      sub_role: nextSubRole,
      identifier: nextIdentifier,
    },
    user_metadata: {
      name: nextName,
      identifier: nextIdentifier,
    },
  };
  if (updates.password) {
    authPatch.password = updates.password.trim();
  }

  const { error: authUpdateErr } = await supabase.auth.admin.updateUserById(userId, authPatch);
  if (authUpdateErr) {
    return { status: 400, body: { status: 'error', message: authUpdateErr.message } };
  }

  const shouldRevokeSessions =
    updates.role !== undefined && updates.role !== existing.role ||
    updates.subRole !== undefined && updates.subRole !== existing.sub_role ||
    updates.status === 'revoked' ||
    updates.status === 'inactive';

  if (shouldRevokeSessions && typeof supabase.auth.admin.signOut === 'function') {
    await supabase.auth.admin.signOut(userId, 'global').catch(() => {});
  }

  const profilePatch: Record<string, any> = {
    role: nextRole,
    sub_role: nextSubRole,
    identifier: nextIdentifier,
    name: nextName,
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };
  if (updates.summary !== undefined) profilePatch.summary = updates.summary;
  if (updates.whatsapp !== undefined) {
    profilePatch.whatsapp = updates.whatsapp;
    profilePatch.whatsapp_normalized = normalizeIndonesianPhone(updates.whatsapp);
  }

  const { error: profErr } = await supabase.from('profiles').update(profilePatch).eq('id', userId);
  if (profErr) {
    return { status: 500, body: { status: 'error', message: profErr.message } };
  }

  return { status: 200, body: { status: 'success', message: 'Akun berhasil diperbarui.' } };
}

export async function handleAdminDeleteUser(
  targetUserId: string,
  actingUserId: string,
  adminClient?: SupabaseClient
) {
  if (!targetUserId) {
    return { status: 400, body: { status: 'error', message: 'User ID wajib diisi.' } };
  }
  if (targetUserId === actingUserId) {
    return {
      status: 400,
      body: { status: 'error', message: 'Tidak dapat menghapus akun yang sedang digunakan.' },
    };
  }

  const supabase = adminClient || getSupabaseAdminClient();
  if (typeof supabase.auth.admin.signOut === 'function') {
    await supabase.auth.admin.signOut(targetUserId, 'global').catch(() => {});
  }

  const { error } = await supabase.auth.admin.deleteUser(targetUserId);
  if (error) {
    return { status: 400, body: { status: 'error', message: error.message } };
  }

  return { status: 200, body: { status: 'success', message: 'Akun berhasil dihapus.' } };
}
