import { describe, it, expect, vi } from 'vitest';
import {
  signInWithIdentifier,
  signOutSession,
  getCurrentAuthSession,
  getActiveAuthSession,
  buildCanonicalLoginEmail,
} from '../authService';

function createMockAuthClient(overrides: Record<string, any> = {}) {
  return {
    rpc: vi.fn(async () => ({ data: 'orang_tua.081298765432@portal.brightfuture.local', error: null })),
    auth: {
      signInWithPassword: vi.fn(async () => ({
        data: {
          session: {
            access_token: 'jwt-access-token',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: {
              id: 'user-uuid-1',
              email: 'orang_tua.081298765432@portal.brightfuture.local',
              app_metadata: {
                role: 'orang_tua',
                identifier: '081298765432',
              },
              user_metadata: {
                name: 'Bunda Ratna Dewi',
              },
            },
          },
          user: {
            id: 'user-uuid-1',
            email: 'orang_tua.081298765432@portal.brightfuture.local',
            app_metadata: {
              role: 'orang_tua',
              identifier: '081298765432',
            },
            user_metadata: {
              name: 'Bunda Ratna Dewi',
            },
          },
        },
        error: null,
      })),
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      updateUser: vi.fn(async () => ({ data: { user: {} }, error: null })),
      ...overrides.auth,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({
            data: {
              id: 'user-uuid-1',
              role: 'orang_tua',
              sub_role: null,
              identifier: '081298765432',
              login_email: 'orang_tua.081298765432@portal.brightfuture.local',
              name: 'Bunda Ratna Dewi',
              summary: 'Wali Murid Terverifikasi',
              status: 'active',
            },
            error: null,
          })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(async () => ({ error: null })),
      })),
    })),
    ...overrides,
  } as any;
}

describe('Supabase authService (TDD + ISTQB EP & Security)', () => {
  it('rejects empty identifier or empty password without calling Supabase RPC', async () => {
    const client = createMockAuthClient();
    const res1 = await signInWithIdentifier('admin', '   ', 'secret123', client);
    expect(res1.success).toBe(false);
    expect(res1.error).toBeTruthy();
    expect(client.rpc).not.toHaveBeenCalled();

    const res2 = await signInWithIdentifier('siswa', 'BF-2026-09-8812', '', client);
    expect(res2.success).toBe(false);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('builds deterministic role-scoped canonical login emails so same WA can hold multiple roles', () => {
    const parentEmail = buildCanonicalLoginEmail('orang_tua', '+62851-7323-0198');
    const tutorEmail = buildCanonicalLoginEmail('tutor', '085173230198');
    const studentEmail = buildCanonicalLoginEmail('siswa', 'BF-2026-09-8812');

    expect(parentEmail).toBe('orang_tua.085173230198@portal.brightfuture.local');
    expect(tutorEmail).toBe('tutor.085173230198@portal.brightfuture.local');
    expect(studentEmail).toBe('siswa.bf-2026-09-8812@portal.brightfuture.local');
    expect(parentEmail).not.toBe(tutorEmail);
  });

  it('signs in orang_tua via resolve_login_email RPC and signInWithPassword', async () => {
    const client = createMockAuthClient();
    const result = await signInWithIdentifier('orang_tua', '+6281298765432', 'Wali@2026', client);

    expect(client.rpc).toHaveBeenCalledWith('resolve_login_email', {
      p_role: 'orang_tua',
      p_identifier: '+6281298765432',
    });
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'orang_tua.081298765432@portal.brightfuture.local',
      password: 'Wali@2026',
    });
    expect(result.success).toBe(true);
    expect(result.session?.role).toBe('orang_tua');
    expect(result.session?.name).toBe('Bunda Ratna Dewi');
    expect(result.session?.identifier).toBe('081298765432');
  });

  it('blocks login when profile status is revoked (Rule 2 instant revocation)', async () => {
    const client = createMockAuthClient({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: {
                id: 'user-uuid-1',
                role: 'orang_tua',
                identifier: '081298765432',
                login_email: 'orang_tua.081298765432@portal.brightfuture.local',
                name: 'Bunda Ratna Dewi',
                summary: '',
                status: 'revoked',
              },
              error: null,
            })),
          })),
        })),
      })),
    });

    const result = await signInWithIdentifier('orang_tua', '081298765432', 'Wali@2026', client);
    expect(result.success).toBe(false);
    expect(result.error).toContain('nonaktif');
    expect(client.auth.signOut).toHaveBeenCalled();
  });

  it('returns failure when identifier is not found in resolve_login_email', async () => {
    const client = createMockAuthClient({
      rpc: vi.fn(async () => ({ data: null, error: null })),
    });

    const result = await signInWithIdentifier('siswa', 'BF-UNKNOWN', 'Siswa@2026', client);
    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
    expect(client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('validates active session role matching & signOut', async () => {
    const client = createMockAuthClient({
      auth: {
        getSession: vi.fn(async () => ({
          data: {
            session: {
              access_token: 'tok',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
              user: {
                id: 'u1',
                email: 'admin@brightfuture.id',
                app_metadata: { role: 'admin', sub_role: 'super_admin', identifier: 'admin@brightfuture.id' },
                user_metadata: { name: 'Super Admin' },
              },
            },
          },
          error: null,
        })),
        signOut: vi.fn(async () => ({ error: null })),
      },
    });

    const current = await getCurrentAuthSession(client);
    expect(current?.role).toBe('admin');
    expect(current?.subRole).toBe('super_admin');

    const adminMatch = await getActiveAuthSession('admin', client);
    expect(adminMatch?.identifier).toBe('admin@brightfuture.id');

    const tutorMismatch = await getActiveAuthSession('tutor', client);
    expect(tutorMismatch).toBeNull();

    await signOutSession(client);
    expect(client.auth.signOut).toHaveBeenCalled();
  });

  it('recovers active admin session from profiles when app_metadata.role is missing in JWT, and denies revoked profiles', async () => {
    const activeClient = createMockAuthClient({
      auth: {
        getSession: vi.fn(async () => ({
          data: {
            session: {
              access_token: 'tok-no-app-meta',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
              user: {
                id: 'u-admin-migrated',
                email: 'admin@brightfuture.id',
                app_metadata: {},
                user_metadata: { name: 'Super Admin' },
              },
            },
          },
          error: null,
        })),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: {
                id: 'u-admin-migrated',
                role: 'admin',
                sub_role: 'super_admin',
                identifier: 'admin@brightfuture.id',
                login_email: 'admin@brightfuture.id',
                name: 'Super Admin',
                summary: 'Owner',
                status: 'active',
              },
              error: null,
            })),
          })),
        })),
      })),
    });

    const recovered = await getCurrentAuthSession(activeClient);
    expect(recovered?.role).toBe('admin');
    expect(recovered?.subRole).toBe('super_admin');
    expect(recovered?.identifier).toBe('admin@brightfuture.id');

    const revokedClient = createMockAuthClient({
      auth: {
        getSession: vi.fn(async () => ({
          data: {
            session: {
              access_token: 'tok-revoked',
              user: { id: 'u-revoked', email: 'admin2@brightfuture.id', app_metadata: {}, user_metadata: {} },
            },
          },
          error: null,
        })),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: { id: 'u-revoked', role: 'admin', identifier: 'admin2@brightfuture.id', login_email: 'admin2@brightfuture.id', name: 'Revoked', summary: '', status: 'revoked' },
              error: null,
            })),
          })),
        })),
      })),
    });

    const denied = await getCurrentAuthSession(revokedClient);
    expect(denied).toBeNull();
  });
});
