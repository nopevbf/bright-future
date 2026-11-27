import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminClient } from './supabaseAdmin.ts';

export async function parseJsonBody(req: any): Promise<any> {
  if (req?.body !== undefined && req?.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return req.body;
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        return JSON.parse(req.body.toString('utf-8'));
      } catch {
        return {};
      }
    }
    return req.body;
  }

  if (typeof req?.on !== 'function') return {};

  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk: any) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export function extractBearerToken(req: any): string {
  const header = req?.headers?.authorization || req?.headers?.Authorization || '';
  if (typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export interface AdminAuthResult {
  ok: boolean;
  status: number;
  message?: string;
  userId?: string;
  subRole?: string | null;
}

export async function requireAdminAuth(
  req: any,
  options: { requireSuperAdmin?: boolean } = {},
  adminClient?: SupabaseClient
): Promise<AdminAuthResult> {
  const token = extractBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, message: 'Token autentikasi Bearer tidak ditemukan.' };
  }

  const supabase = adminClient || getSupabaseAdminClient();
  const { data: userRes, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userRes?.user) {
    return { ok: false, status: 401, message: 'Sesi token tidak valid atau kedaluwarsa.' };
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, role, sub_role, status')
    .eq('id', userRes.user.id)
    .maybeSingle();

  if (profErr || !profile || profile.status !== 'active' || profile.role !== 'admin') {
    return { ok: false, status: 403, message: 'Akses ditolak: hanya akun Admin aktif yang diizinkan.' };
  }

  if (options.requireSuperAdmin && profile.sub_role !== 'super_admin') {
    return { ok: false, status: 403, message: 'Akses ditolak: membutuhkan hak Super Admin.' };
  }

  return {
    ok: true,
    status: 200,
    userId: profile.id,
    subRole: profile.sub_role,
  };
}
