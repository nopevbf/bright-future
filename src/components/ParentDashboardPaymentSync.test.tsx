import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { ParentDashboard } from './ParentDashboard';
import type { InvoiceRecord } from '../types/database';
import * as supabaseModule from '../lib/supabase';

vi.mock('../utils/generateInvoicePdf', () => ({
  generateAndDownloadInvoicePdf: vi.fn().mockResolvedValue(undefined),
}));

describe('ParentDashboard Realtime Payment Sync (SQA-ISTQB & Supabase)', () => {
  let invoiceListenerCallback: ((invoices: InvoiceRecord[]) => void) | null = null;

  const dummyRayhanPendingInvoice: InvoiceRecord = {
    inv: 'INV-2026-RAYHAN-001',
    parent: 'Bunda Ratna Dewi',
    studentName: 'Rayhan Kusuma',
    packageType: 'paket',
    package: 'Paket 8 Sesi SD UMUM (Rayhan)',
    channel: 'Midtrans QRIS / Virtual Account',
    amount: 280000,
    status: 'PENDING',
    date: '27 Oktober 2026',
    whatsapp: '081298765432',
    createdAt: new Date().toISOString(),
  };

  const dummyRayhanPaidInvoice: InvoiceRecord = {
    ...dummyRayhanPendingInvoice,
    status: 'LUNAS',
  };

  const dummyKaylaInvoice: InvoiceRecord = {
    inv: 'INV-2026-KAYLA-002',
    parent: 'Bunda Ratna Dewi',
    studentName: 'Kayla Kusuma',
    packageType: 'paket',
    package: 'Paket Calistung Kayla (8 Sesi)',
    channel: 'Midtrans QRIS / Virtual Account',
    amount: 238000,
    status: 'PENDING',
    date: '27 Oktober 2026',
    whatsapp: '081298765432',
    createdAt: new Date().toISOString(),
  };

  const defaultProps = {
    onLogout: vi.fn(),
    onViewLanding: vi.fn(),
    parentName: 'Bunda Ratna Dewi',
    parentPhone: '0812-9876-5432',
    onOpenMidtransPayment: vi.fn(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    invoiceListenerCallback = null;
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeRegistrations').mockReturnValue(() => {});
    vi.spyOn(supabaseModule, 'subscribeInvoices').mockImplementation((onUpdate) => {
      invoiceListenerCallback = onUpdate;
      return () => {};
    });
  });

  it('TC-PPS-001: ParentDashboard subscribes to Supabase invoices on mount and renders matching invoice', async () => {
    render(<ParentDashboard {...defaultProps} />);

    expect(invoiceListenerCallback).not.toBeNull();
    act(() => {
      invoiceListenerCallback?.([dummyRayhanPendingInvoice, dummyKaylaInvoice]);
    });

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-RAYHAN-001').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Rp 280.000').length).toBeGreaterThan(0);
    });
  });

  it('TC-PPS-002: when invoice is updated to LUNAS, dashboard reflects LUNAS and disables pay button', async () => {
    render(<ParentDashboard {...defaultProps} />);

    expect(invoiceListenerCallback).not.toBeNull();
    act(() => {
      invoiceListenerCallback?.([dummyRayhanPaidInvoice]);
    });

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-RAYHAN-001').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Lunas/i).length).toBeGreaterThan(0);

      const payButtons = screen.getAllByRole('button', { name: /Tagihan Sudah Dibayar|Lunas/i });
      expect(payButtons.length).toBeGreaterThan(0);
      expect(payButtons[0].hasAttribute('disabled')).toBe(true);
    });
  });

  it('TC-PPS-003: when invoice is PENDING, provides active Midtrans Snap pay button and manual Bank Jateng info', async () => {
    render(<ParentDashboard {...defaultProps} />);

    expect(invoiceListenerCallback).not.toBeNull();
    act(() => {
      invoiceListenerCallback?.([dummyRayhanPendingInvoice]);
    });

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-RAYHAN-001').length).toBeGreaterThan(0);
      const payButton = screen.getByRole('button', { name: /Bayar Sekarang via Midtrans Snap/i });
      expect(payButton).toBeDefined();
      expect(payButton.hasAttribute('disabled')).toBe(false);
      expect(screen.getAllByText('3014266266').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Monica Yuliana/i).length).toBeGreaterThan(0);
    });

    const payBtn = screen.getByRole('button', { name: /Bayar Sekarang via Midtrans Snap/i });
    fireEvent.click(payBtn);
    expect(defaultProps.onOpenMidtransPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        inv: 'INV-2026-RAYHAN-001',
        amount: 280000,
      })
    );
  });

  it('TC-PPS-004: clicking tagihan-midtrans tab renders dedicated invoice management view', async () => {
    render(<ParentDashboard {...defaultProps} />);

    expect(invoiceListenerCallback).not.toBeNull();
    act(() => {
      invoiceListenerCallback?.([dummyRayhanPendingInvoice, dummyKaylaInvoice]);
    });

    const tagihanTabBtn = screen.getByRole('button', { name: /Tagihan & Midtrans/i });
    fireEvent.click(tagihanTabBtn);

    await waitFor(() => {
      expect(screen.getByText(/Modul Tagihan & Pembayaran/i)).toBeDefined();
      expect(screen.getAllByText('INV-2026-RAYHAN-001').length).toBeGreaterThan(0);
    });
  });

  it('TC-PPS-005: switching child dynamically selects the corresponding child invoice', async () => {
    render(<ParentDashboard {...defaultProps} />);

    expect(invoiceListenerCallback).not.toBeNull();
    act(() => {
      invoiceListenerCallback?.([dummyRayhanPendingInvoice, dummyKaylaInvoice]);
    });

    const kaylaTab = await screen.findByRole('button', { name: /Kayla/i });
    fireEvent.click(kaylaTab);

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-KAYLA-002').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Rp 238.000').length).toBeGreaterThan(0);
    });
  });
});
