import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AdminSubRole, AuthRole, AuthSession, PortalProfile } from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured } from './client';
import { mapProfileFromDb, normalizeIndonesianPhone } from './mappers';

export interface LoginResult {
  success: boolean;
  session?: AuthSession;
  profile?: PortalProfile;
  error?: string;
}

/**
 * Builds deterministic role-scoped canonical auth email so the same phone number
 * can safely hold multiple distinct roles (e.g. tutor and orang_tua) without collision.
 */
export function buildCanonicalLoginEmail(role: AuthRole, rawIdentifier: string): string {
  const clean = (rawIdentifier || '').trim().toLowerCase();
  if (role === 'admin' && clean.includes('@')) {
    return clean;
  }

  const hasLetters = /[a-z]/i.test(clean);
  const digits = !hasLetters ? normalizeIndonesianPhone(clean) : '';
  const slug =
    digits.length >= 9
      ? digits
      : clean.replace(/[^a-z0-9._-]+/g, '-').replace(/^-|-$/g, '');

  return `${role}.${slug}@portal.brightfuture.local`;
}

function sessionFromSupabase(session: Session | null): AuthSession | null {
  if (!session?.user) return null;
  const appMeta = (session.user.app_metadata || {}) as Record<string, any>;
  const userMeta = (session.user.user_metadata || {}) as Record<string, any>;
  const role = appMeta.role as AuthRole | undefined;
  if (!role) return null;

  return {
    userId: session.user.id,
    role,
    subRole: appMeta.sub_role as AdminSubRole | undefined,
    identifier: String(appMeta.identifier || userMeta.identifier || session.user.email || ''),
    name: String(userMeta.name || appMeta.name || 'Pengguna Portal'),
    loginEmail: String(session.user.email || ''),
    accessToken: session.access_token,
    expiresAt: session.expires_at ? session.expires_at * 1000 : undefined,
  };
}

export async function signInWithIdentifier(
  role: AuthRole,
  identifier: string,
  password: string,
  client?: SupabaseClient
): Promise<LoginResult> {
  const cleanIdentifier = (identifier || '').trim();
  const cleanPassword = (password || '').trim();

  if (!cleanIdentifier || !cleanPassword) {
    return {
      success: false,
      error: 'Identitas akun dan kata sandi wajib diisi.',
    };
  }

  const supabase = client || getSupabaseClient();

  const { data: resolvedEmail, error: rpcError } = await supabase.rpc('resolve_login_email', {
    p_role: role,
    p_identifier: cleanIdentifier,
  });

  if (rpcError) {
    return {
      success: false,
      error: 'Gagal memeriksa kredensial ke server autentikasi.',
    };
  }

  if (!resolvedEmail || typeof resolvedEmail !== 'string') {
    return {
      success: false,
      error: 'Akun tidak ditemukan untuk peran yang dipilih.',
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password: cleanPassword,
  });

  if (error || !data.session || !data.user) {
    return {
      success: false,
      error: 'Kata sandi tidak cocok atau sesi gagal dibuat.',
    };
  }

  const { data: profileRow, error: profileErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileErr || !profileRow) {
    await supabase.auth.signOut().catch(() => {});
    return {
      success: false,
      error: 'Profil pengguna tidak ditemukan di database.',
    };
  }

  const profile = mapProfileFromDb(profileRow);
  if (profile.status !== 'active') {
    await supabase.auth.signOut().catch(() => {});
    return {
      success: false,
      error: 'Akun ini telah dinonaktifkan (nonaktif). Silakan hubungi Admin.',
    };
  }

  await supabase
    .from('profiles')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', profile.id);

  const authSession: AuthSession = {
    userId: data.user.id,
    role: profile.role,
    subRole: profile.subRole || undefined,
    identifier: profile.identifier,
    name: profile.name,
    loginEmail: profile.loginEmail,
    accessToken: data.session.access_token,
    expiresAt: data.session.expires_at ? data.session.expires_at * 1000 : undefined,
  };

  return {
    success: true,
    session: authSession,
    profile,
  };
}

export async function signOutSession(client?: SupabaseClient): Promise<void> {
  if (!client && !isSupabaseConfigured()) return;
  const supabase = client || getSupabaseClient();
  await supabase.auth.signOut();
}

export async function resolveSessionWithProfileFallback(
  session: Session | null,
  supabase: SupabaseClient
): Promise<AuthSession | null> {
  if (!session?.user) return null;
  const direct = sessionFromSupabase(session);
  if (direct) return direct;

  try {
    const { data: profileRow, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error || !profileRow) return null;
    const profile = mapProfileFromDb(profileRow);
    if (profile.status !== 'active') return null;

    return {
      userId: session.user.id,
      role: profile.role,
      subRole: profile.subRole || undefined,
      identifier: profile.identifier,
      name: profile.name,
      loginEmail: profile.loginEmail,
      accessToken: session.access_token,
      expiresAt: session.expires_at ? session.expires_at * 1000 : undefined,
    };
  } catch {
    return null;
  }
}

export async function getCurrentAuthSession(client?: SupabaseClient): Promise<AuthSession | null> {
  if (!client && !isSupabaseConfigured()) return null;
  const supabase = client || getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  return resolveSessionWithProfileFallback(data.session, supabase);
}

export async function getActiveAuthSession(
  expectedRole: AuthRole,
  client?: SupabaseClient
): Promise<AuthSession | null> {
  const session = await getCurrentAuthSession(client);
  if (!session) return null;
  return session.role === expectedRole ? session : null;
}

export function onAuthSessionChange(
  callback: (session: AuthSession | null) => void,
  client?: SupabaseClient
): () => void {
  if (!client && !isSupabaseConfigured()) return () => {};
  const supabase = client || getSupabaseClient();
  const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
    void resolveSessionWithProfileFallback(nextSession, supabase).then(callback);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export async function updateOwnPassword(
  newPassword: string,
  client?: SupabaseClient
): Promise<{ success: boolean; error?: string }> {
  if (!newPassword || newPassword.trim().length < 6) {
    return { success: false, error: 'Kata sandi minimal 6 karakter.' };
  }
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}
