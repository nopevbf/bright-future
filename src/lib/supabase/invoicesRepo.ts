import type { SupabaseClient } from '@supabase/supabase-js';
import type { InvoiceRecord, PublicCheckoutStatus } from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured, subscribeTableChanges } from './client';
import { mapInvoiceFromDb, mapInvoiceToDb } from './mappers';

export async function saveInvoice(
  invoice: InvoiceRecord,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const payload = mapInvoiceToDb(invoice);
  payload.updated_at = new Date().toISOString();

  const { error } = await supabase.from('invoices').upsert(payload, { onConflict: 'inv' });
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchInvoices(client?: SupabaseClient): Promise<InvoiceRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapInvoiceFromDb);
}

/**
 * Selective Realtime for authenticated dashboards (Admin & Parent).
 */
export function subscribeInvoices(
  onUpdate: (invoices: InvoiceRecord[]) => void,
  onError?: (error: unknown) => void,
  client?: SupabaseClient
): () => void {
  return subscribeTableChanges('invoices', fetchInvoices, onUpdate, onError, client);
}

/**
 * Authenticated single-invoice Realtime subscription (ONLY for authenticated Parent/Admin).
 * Anon checkouts MUST use getPublicCheckoutStatus instead (Rule 1).
 */
export function subscribeSingleInvoice(
  invId: string,
  onUpdate: (invoice: InvoiceRecord | null) => void,
  client?: SupabaseClient
): () => void {
  if (!invId || (!client && !isSupabaseConfigured())) return () => {};
  const supabase = client || getSupabaseClient();

  const refresh = async () => {
    const { data, error } = await supabase
      .from('invoices')
      .select('*')
      .eq('inv', invId)
      .maybeSingle();

    if (!error) {
      onUpdate(data ? mapInvoiceFromDb(data) : null);
    }
  };

  void refresh();

  const channel = supabase
    .channel(`invoice_${invId}_${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'invoices', filter: `inv=eq.${invId}` },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onUpdate(null);
        } else if (payload.new) {
          onUpdate(mapInvoiceFromDb(payload.new as Record<string, any>));
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * Rule 1: Scoped checkout status polling for anonymous registration checkout.
 */
export async function getPublicCheckoutStatus(
  invoiceNumber: string,
  checkoutToken: string,
  client?: SupabaseClient
): Promise<PublicCheckoutStatus> {
  if (!invoiceNumber || !checkoutToken) {
    return { authorized: false };
  }
  if (!client && !isSupabaseConfigured()) {
    return { authorized: false };
  }

  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.rpc('get_public_checkout_status', {
    p_invoice: invoiceNumber,
    p_token: checkoutToken,
  });

  if (error || !data) {
    return { authorized: false };
  }
  return data as PublicCheckoutStatus;
}

export async function updateInvoiceStatus(
  invId: string,
  newStatus: InvoiceRecord['status'],
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const patch: Record<string, any> = {
    status: newStatus,
    updated_at: new Date().toISOString(),
  };
  if (newStatus === 'LUNAS') {
    patch.paid_at = new Date().toISOString();
  }

  const { error } = await supabase.from('invoices').update(patch).eq('inv', invId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteInvoice(invId: string, client?: SupabaseClient): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.from('invoices').delete().eq('inv', invId);
  if (error) {
    throw new Error(error.message);
  }
}
