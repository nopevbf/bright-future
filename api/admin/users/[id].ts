import { parseJsonBody, requireAdminAuth } from '../../../src/server/httpUtils.ts';
import {
  handleAdminDeleteUser,
  handleAdminUpdateUser,
} from '../../../src/server/adminUsersHandlers.ts';

export default async function handler(req: any, res: any) {
  const targetUserId = (req.query?.id || '').toString().trim();

  if (req.method === 'PATCH') {
    const body = await parseJsonBody(req);
    const requiresSuper = body.role !== undefined || body.subRole !== undefined;
    const auth = await requireAdminAuth(req, { requireSuperAdmin: requiresSuper });
    if (!auth.ok) {
      return res.status(auth.status).json({ status: 'error', message: auth.message });
    }
    const result = await handleAdminUpdateUser(targetUserId, body);
    return res.status(result.status).json(result.body);
  }

  if (req.method === 'DELETE') {
    const auth = await requireAdminAuth(req, { requireSuperAdmin: true });
    if (!auth.ok) {
      return res.status(auth.status).json({ status: 'error', message: auth.message });
    }
    const result = await handleAdminDeleteUser(targetUserId, auth.userId || '');
    return res.status(result.status).json(result.body);
  }

  if (res.setHeader) res.setHeader('Allow', ['PATCH', 'DELETE']);
  return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
}
