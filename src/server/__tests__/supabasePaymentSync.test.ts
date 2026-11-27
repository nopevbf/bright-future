import { describe, it, expect, vi } from 'vitest';
import { syncMidtransPaymentToSupabase } from '../supabasePaymentSync';

describe('supabasePaymentSync (TDD)', () => {
  it('updates both invoice and matching registration using baseOrderId', async () => {
    const invUpdateEq = vi.fn(async () => ({ error: null }));
    const regUpdateIn = vi.fn(async () => ({ error: null }));

    const mockAdmin = {
      from: vi.fn((table: string) => {
        if (table === 'invoices') {
          return {
            update: vi.fn(() => ({ eq: invUpdateEq })),
          };
        }
        return {
          update: vi.fn(() => ({ in: regUpdateIn })),
        };
      }),
    } as any;

    await syncMidtransPaymentToSupabase(
      'INV-2026-001_qris_1729760000',
      { isPaid: true, invoiceStatus: 'LUNAS', paymentStatus: 'paid', message: 'Lunas' },
      mockAdmin
    );

    expect(invUpdateEq).toHaveBeenCalledWith('inv', 'INV-2026-001');
    expect(regUpdateIn).toHaveBeenCalledWith('invoice_number', [
      'INV-2026-001',
      'INV-2026-001_qris_1729760000',
    ]);
  });

  it('skips Midtrans dashboard test pings safely', async () => {
    const mockAdmin = { from: vi.fn() } as any;
    await syncMidtransPaymentToSupabase(
      'payment_notif_test_12345',
      { isPaid: false, invoiceStatus: 'PENDING', paymentStatus: 'pending', message: 'Pending' },
      mockAdmin
    );
    expect(mockAdmin.from).not.toHaveBeenCalled();
  });
});
