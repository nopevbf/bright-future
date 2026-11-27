import { parseJsonBody, requireAdminAuth } from '../../../src/server/httpUtils.ts';
import {
  handleAdminCreateUser,
  handleAdminListUsers,
} from '../../../src/server/adminUsersHandlers.ts';

export default async function handler(req: any, res: any) {
  const auth = await requireAdminAuth(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ status: 'error', message: auth.message });
  }

  if (req.method === 'GET') {
    const result = await handleAdminListUsers();
    return res.status(result.status).json(result.body);
  }

  if (req.method === 'POST') {
    const body = await parseJsonBody(req);
    const result = await handleAdminCreateUser(body);
    return res.status(result.status).json(result.body);
  }

  if (res.setHeader) res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
}
