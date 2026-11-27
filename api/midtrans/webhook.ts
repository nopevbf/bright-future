import { handleWebhookRequest } from '../../src/server/midtransApiHandlers.ts';
import { parseJsonBody } from '../../src/server/httpUtils.ts';
import { syncMidtransPaymentToSupabase } from '../../src/server/supabasePaymentSync.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    if (res.setHeader) res.setHeader('Allow', ['POST']);
    return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
  }

  const rawKeys = [
    process.env.MIDTRANS_SERVER_KEY,
    process.env.MIDTRANS_SANDBOX_SERVER_KEY,
  ].filter(Boolean);

  const serverKey = rawKeys
    .map((k) => (k || '').replace(/['"]/g, '').trim())
    .filter(Boolean)
    .join(',');

  const body = await parseJsonBody(req);

  const result = await handleWebhookRequest(
    body,
    serverKey,
    async (orderId, mappedStatus) => {
      try {
        await syncMidtransPaymentToSupabase(orderId, mappedStatus);
      } catch (err) {
        console.error('[Midtrans Webhook] Supabase synchronization error (safe):', err);
      }
    }
  );

  return res.status(result.status).json(result.body);
}
