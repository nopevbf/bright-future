import { describe, it, expect, vi } from 'vitest';
import {
  requireAdminAuth,
  parseJsonBody,
} from '../httpUtils';
import {
  handleAdminCreateUser,
  handleAdminUpdateUser,
  handleAdminDeleteUser,
} from '../adminUsersHandlers';

describe('Vercel Admin Users & Auth Guard (TDD + Security)', () => {
  it('parseJsonBody parses string, Buffer, and object bodies safely', async () => {
    expect(await parseJsonBody({ body: '{"ok":true}' })).toEqual({ ok: true });
    expect(await parseJsonBody({ body: Buffer.from('{"n":42}') })).toEqual({ n: 42 });
    expect(await parseJsonBody({ body: { a: 1 } })).toEqual({ a: 1 });
  });

  it('requireAdminAuth rejects missing token and non-admin/revoked profiles', async () => {
    const noAuth = await requireAdminAuth({ headers: {} }, {}, {} as any);
    expect(noAuth.ok).toBe(false);
    expect(noAuth.status).toBe(401);

    const revokedClient = {
      auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'u1' } }, error: null })) },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: { id: 'u1', role: 'admin', sub_role: 'admin', status: 'revoked' },
              error: null,
            })),
          })),
        })),
      })),
    } as any;

    const revokedRes = await requireAdminAuth(
      { headers: { authorization: 'Bearer valid-tok' } },
      {},
      revokedClient
    );
    expect(revokedRes.ok).toBe(false);
    expect(revokedRes.status).toBe(403);
  });

  it('handleAdminCreateUser rejects weak passwords (< 6 chars) and creates auth.users + profiles', async () => {
    const mockAdmin = {
      auth: {
        admin: {
          createUser: vi.fn(async () => ({
            data: { user: { id: 'new-uuid-1' } },
            error: null,
          })),
        },
      },
      from: vi.fn(() => ({
        upsert: vi.fn(async () => ({ error: null })),
      })),
    } as any;

    const weak = await handleAdminCreateUser(
      { name: 'Budi', role: 'siswa', identifier: 'BF-01', password: '123' },
      mockAdmin
    );
    expect(weak.status).toBe(400);

    const ok = await handleAdminCreateUser(
      { name: 'Budi', role: 'siswa', identifier: 'BF-01', password: 'Password123' },
      mockAdmin
    );
    expect(ok.status).toBe(201);
    expect(mockAdmin.auth.admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'siswa.bf-01@portal.brightfuture.local',
        email_confirm: true,
      })
    );
  });

  it('Rule 2: handleAdminUpdateUser revokes sessions via global signOut when role or status changes', async () => {
    const signOutMock = vi.fn(async () => ({ error: null }));
    const updateUserMock = vi.fn(async () => ({ data: { user: {} }, error: null }));
    const updateProfileEqMock = vi.fn(async () => ({ error: null }));

    const mockAdmin = {
      auth: {
        admin: {
          updateUserById: updateUserMock,
          signOut: signOutMock,
        },
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: { id: 'u-target', role: 'tutor', sub_role: null, identifier: '0812', name: 'Kak Budi', status: 'active' },
              error: null,
            })),
          })),
        })),
        update: vi.fn(() => ({ eq: updateProfileEqMock })),
      })),
    } as any;

    const res = await handleAdminUpdateUser(
      'u-target',
      { status: 'revoked' },
      mockAdmin
    );
    expect(res.status).toBe(200);
    expect(signOutMock).toHaveBeenCalledWith('u-target', 'global');
  });

  it('handleAdminDeleteUser prevents deleting own active super_admin account', async () => {
    const mockAdmin = {
      auth: { admin: { deleteUser: vi.fn() } },
    } as any;

    const selfDel = await handleAdminDeleteUser('same-id', 'same-id', mockAdmin);
    expect(selfDel.status).toBe(400);
    expect(mockAdmin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
});
