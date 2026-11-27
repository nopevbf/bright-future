import { handleTransactionStatusRequest } from '../../src/server/midtransApiHandlers.ts';
import { syncMidtransPaymentToSupabase } from '../../src/server/supabasePaymentSync.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    if (res.setHeader) res.setHeader('Allow', ['GET']);
    return res.status(405).json({ status: 'error', message: 'Method Not Allowed' });
  }

  const orderId = (req.query?.order_id || req.query?.orderId || '').toString().trim();
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').replace(/['"]/g, '').trim();
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';

  const result = await handleTransactionStatusRequest(
    orderId,
    serverKey,
    isProduction,
    async (completedOrderId, mappedStatus) => {
      try {
        await syncMidtransPaymentToSupabase(completedOrderId, mappedStatus);
      } catch (err) {
        console.error('[Midtrans Status API] Supabase sync error:', err);
      }
    }
  );

  return res.status(result.status).json(result.body);
}
