import { describe, it, expect, vi } from 'vitest';
import { signInWithIdentifier } from '../lib/supabase/authService';

function createMockSupabaseAuthClient(options: {
  resolvedEmail?: string | null;
  profile?: any;
  signInError?: { message: string } | null;
}) {
  return {
    rpc: vi.fn(async () => ({
      data: options.resolvedEmail ?? null,
      error: null,
    })),
    auth: {
      signInWithPassword: vi.fn(async () => ({
        data: options.signInError
          ? { user: null, session: null }
          : {
              user: { id: options.profile?.id || 'uid-1', email: options.resolvedEmail },
              session: { access_token: 'tok-123', expires_at: 9999999999 },
            },
        error: options.signInError ?? null,
      })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({
            data: options.profile ?? null,
            error: null,
          })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(async () => ({ error: null })),
      })),
    })),
  } as any;
}

describe('Supabase Portal Authentication by Role (ISTQB Equivalence Partitioning)', () => {
  it('TC-ACC-001: authenticates siswa credentials via student ID', async () => {
    const client = createMockSupabaseAuthClient({
      resolvedEmail: 'siswa.bf-2026-09-8492@portal.brightfuture.local',
      profile: {
        id: 'uid-siswa-1',
        role: 'siswa',
        identifier: 'BF-2026-09-8492',
        login_email: 'siswa.bf-2026-09-8492@portal.brightfuture.local',
        name: 'Kevin Pratama',
        summary: 'Kelas 4 SD',
        is_verified: true,
        status: 'active',
      },
    });

    const result = await signInWithIdentifier('siswa', 'BF-2026-09-8492', '123456789', client);
    expect(result.success).toBe(true);
    expect(result.session?.role).toBe('siswa');
    expect(result.session?.identifier).toBe('BF-2026-09-8492');
  });

  it('TC-ACC-002: authenticates tutor credentials via email', async () => {
    const client = createMockSupabaseAuthClient({
      resolvedEmail: 'anindya.tutor@brightfuture.id',
      profile: {
        id: 'uid-tutor-1',
        role: 'tutor',
        identifier: 'anindya.tutor@brightfuture.id',
        login_email: 'anindya.tutor@brightfuture.id',
        name: 'Kak Anindya, S.Pd.',
        summary: 'Tutor SD UMUM',
        is_verified: true,
        status: 'active',
      },
    });

    const result = await signInWithIdentifier('tutor', 'anindya.tutor@brightfuture.id', 'secret123', client);
    expect(result.success).toBe(true);
    expect(result.session?.role).toBe('tutor');
  });

  it('TC-ACC-003: authenticates orang_tua credentials via normalized Indonesian WhatsApp', async () => {
    const client = createMockSupabaseAuthClient({
      resolvedEmail: 'orang_tua.6281298765432@portal.brightfuture.local',
      profile: {
        id: 'uid-parent-1',
        role: 'orang_tua',
        identifier: '081298765432',
        login_email: 'orang_tua.6281298765432@portal.brightfuture.local',
        name: 'Bunda Ratna Dewi',
        summary: 'Wali Murid',
        is_verified: true,
        status: 'active',
      },
    });

    const result = await signInWithIdentifier('orang_tua', '081298765432', 'secret123', client);
    expect(result.success).toBe(true);
    expect(result.session?.role).toBe('orang_tua');
  });

  it('TC-ACC-004: rejects invalid password from Supabase Auth', async () => {
    const client = createMockSupabaseAuthClient({
      resolvedEmail: 'anindya.tutor@brightfuture.id',
      signInError: { message: 'Invalid login credentials' },
    });

    const result = await signInWithIdentifier('tutor', 'anindya.tutor@brightfuture.id', 'wrong-password-999', client);
    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
