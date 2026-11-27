import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MidtransDemoModal } from '../components/MidtransDemoModal';
import * as invoicesRepo from '../lib/supabase/invoicesRepo';
import type { SubmittedRegistration } from '../types';

vi.mock('../utils/generateInvoicePdf', () => ({
  generateAndDownloadInvoicePdf: vi.fn(),
}));

describe('Rule 1: Anonymous Checkout Scoped Token Isolation (SQA-ISTQB Security)', () => {
  const anonSubmission: SubmittedRegistration = {
    studentId: 'BF-2026-ANON-1',
    studentName: 'Rafi Pratama',
    level: 'sd',
    parentName: 'Ibu Sari',
    whatsapp: '081234567890',
    homeAddress: 'Secang, Kab. Magelang',
    selectedSchedule: ['Senin 15:30'],
    totalAmount: 280000,
    invoiceNumber: 'INV-ANON-CHECKOUT-001',
    submittedAt: '2026-11-27T08:00:00.000Z',
    checkoutToken: 'tok-secret-123',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-R1-001: anon checkout with checkoutToken polls getPublicCheckoutStatus and NEVER calls subscribeSingleInvoice', async () => {
    const pollSpy = vi
      .spyOn(invoicesRepo, 'getPublicCheckoutStatus')
      .mockResolvedValue({ authorized: true, isPaid: false, invoiceStatus: 'PENDING' });
    const subSpy = vi.spyOn(invoicesRepo, 'subscribeSingleInvoice');

    render(<MidtransDemoModal submission={anonSubmission} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(pollSpy).toHaveBeenCalledWith('INV-ANON-CHECKOUT-001', 'tok-secret-123');
    });
    expect(subSpy).not.toHaveBeenCalled();
  });

  it('TC-R1-002: transitions to paid state and fires onPaymentSuccess only when token polling confirms isPaid', async () => {
    const onSuccessMock = vi.fn();
    vi.spyOn(invoicesRepo, 'getPublicCheckoutStatus').mockResolvedValue({
      authorized: true,
      isPaid: true,
      invoiceStatus: 'LUNAS',
    });

    render(
      <MidtransDemoModal
        submission={anonSubmission}
        onClose={vi.fn()}
        onPaymentSuccess={onSuccessMock}
      />
    );

    await waitFor(() => {
      expect(onSuccessMock).toHaveBeenCalledWith('INV-ANON-CHECKOUT-001');
      expect(screen.getByText(/Pembayaran Berhasil/i)).toBeInTheDocument();
    });
  });

  it('TC-R1-003: authenticated parent modal without checkoutToken uses subscribeSingleInvoice instead', async () => {
    const subSpy = vi
      .spyOn(invoicesRepo, 'subscribeSingleInvoice')
      .mockImplementation((_inv, cb) => {
        cb({
          inv: 'INV-PARENT-001',
          parent: 'Ibu Sari',
          packageType: 'paket',
          package: 'Paket 8 Sesi',
          channel: 'Midtrans',
          amount: 280000,
          status: 'PENDING',
          date: '27 Nov 2026',
        });
        return () => {};
      });
    const pollSpy = vi.spyOn(invoicesRepo, 'getPublicCheckoutStatus');

    const { checkoutToken: _removed, ...authSubmission } = anonSubmission;
    render(
      <MidtransDemoModal
        submission={{ ...authSubmission, invoiceNumber: 'INV-PARENT-001' }}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(subSpy).toHaveBeenCalledWith('INV-PARENT-001', expect.any(Function));
    });
    expect(pollSpy).not.toHaveBeenCalled();
  });
});
