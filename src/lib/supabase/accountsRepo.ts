import type { AuthRole, PortalProfile } from '../../types/database';
import { getCurrentAuthSession } from './authService';

async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const session = await getCurrentAuthSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }
  return fetch(url, { ...init, headers });
}

export async function fetchAllPortalProfiles(): Promise<PortalProfile[]> {
  const res = await authFetch('/api/admin/users');
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.users) ? data.users : [];
}

export async function createPortalAccount(payload: {
  name: string;
  role: AuthRole;
  subRole?: string;
  identifier: string;
  whatsapp?: string;
  password: string;
  summary?: string;
  studentId?: string;
  tutorId?: string;
}): Promise<{ success: boolean; user?: PortalProfile; error?: string }> {
  const res = await authFetch('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.message || 'Gagal membuat akun.' };
  }
  return { success: true, user: data.user };
}

export async function updatePortalAccount(
  userId: string,
  updates: {
    name?: string;
    role?: AuthRole;
    subRole?: string;
    identifier?: string;
    whatsapp?: string;
    password?: string;
    summary?: string;
    status?: 'active' | 'revoked' | 'inactive';
  }
): Promise<{ success: boolean; error?: string }> {
  const res = await authFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.message || 'Gagal memperbarui akun.' };
  }
  return { success: true };
}

export async function deletePortalAccount(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await authFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.message || 'Gagal menghapus akun.' };
  }
  return { success: true };
}

export async function syncVerifiedAccountsToSupabase(payload?: {
  limit?: number;
  offset?: number;
}): Promise<{ success: boolean; createdCount: number; skippedCount: number; error?: string }> {
  const res = await authFetch('/api/admin/users/sync', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      createdCount: 0,
      skippedCount: 0,
      error: data.message || 'Gagal sinkronisasi akun.',
    };
  }
  return {
    success: true,
    createdCount: Number(data.createdCount || 0),
    skippedCount: Number(data.skippedCount || 0),
  };
}

export async function executeServerDatabaseCleanup(): Promise<{
  success: boolean;
  deletedCount?: number;
  retainedCount?: number;
  error?: string;
}> {
  const res = await authFetch('/api/admin/database-cleanup', {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.message || 'Gagal membersihkan database.' };
  }
  return {
    success: true,
    deletedCount: data.deletedCount,
    retainedCount: data.retainedCount,
  };
}
