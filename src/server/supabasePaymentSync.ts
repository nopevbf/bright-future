import type { SupabaseClient } from '@supabase/supabase-js';
import type { MappedPaymentStatus } from '../utils/midtransService.ts';
import { getSupabaseAdminClient } from './supabaseAdmin.ts';

export async function syncMidtransPaymentToSupabase(
  orderId: string,
  mappedStatus: MappedPaymentStatus,
  adminClient?: SupabaseClient
): Promise<void> {
  if (!orderId || orderId.startsWith('payment_notif_test_')) {
    return;
  }

  const baseOrderId = orderId.includes('_') ? orderId.split('_')[0] : orderId;
  const supabase = adminClient || getSupabaseAdminClient();
  const now = new Date().toISOString();

  const invoicePatch: Record<string, any> = {
    status: mappedStatus.invoiceStatus,
    updated_at: now,
  };
  if (mappedStatus.isPaid) {
    invoicePatch.paid_at = now;
  }

  // Update invoice by baseOrderId or exact orderId
  await supabase.from('invoices').update(invoicePatch).eq('inv', baseOrderId);
  if (baseOrderId !== orderId) {
    await supabase.from('invoices').update(invoicePatch).eq('inv', orderId);
  }

  // Update matching registration
  await supabase
    .from('registrations')
    .update({
      payment_status: mappedStatus.paymentStatus,
      updated_at: now,
    })
    .in('invoice_number', [baseOrderId, orderId]);
}
