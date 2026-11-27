import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { ParentDashboard } from '../components/ParentDashboard';
import type { InvoiceRecord } from '../types/database';
import * as supabaseModule from '../lib/supabase';

const mockRayhanInvoice: InvoiceRecord = {
  inv: 'INV-2026-TEST-999',
  parent: 'Bunda Ratna Dewi',
  studentName: 'Rayhan Kusuma',
  packageType: 'paket',
  package: 'Paket 8 Sesi SD UMUM',
  channel: 'Midtrans QRIS / Virtual Account',
  amount: 280000,
  status: 'PENDING',
  date: '27 Oktober 2026',
  whatsapp: '081298765432',
  createdAt: new Date().toISOString(),
};

describe('ParentDashboard In-Situ Payment Modal (SQA-ISTQB / Supabase)', () => {
  const defaultProps = {
    onLogout: vi.fn(),
    onViewLanding: vi.fn(),
    parentName: 'Bunda Ratna Dewi',
    parentPhone: '0812-9876-5432',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue([mockRayhanInvoice]);
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeInvoices').mockImplementation((cb) => {
      cb([mockRayhanInvoice]);
      return vi.fn();
    });
    vi.spyOn(supabaseModule, 'subscribeRegistrations').mockReturnValue(() => {});
  });

  it('TC-PAY-001: Clicking "Bayar Sekarang via Midtrans Snap" opens Midtrans Snap modal inside Parent Dashboard', async () => {
    render(<ParentDashboard {...defaultProps} />);

    const tabBtn = await screen.findByRole('button', { name: /Tagihan & Midtrans/i });
    fireEvent.click(tabBtn);

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-TEST-999').length).toBeGreaterThan(0);
    });

    const payButton = screen.getByRole('button', { name: /Bayar Sekarang via Midtrans Snap/i });
    expect(payButton).toBeInTheDocument();
    fireEvent.click(payButton);

    await waitFor(() => {
      expect(screen.getByText(/Pembayaran Midtrans Real-time/i)).toBeInTheDocument();
    });

    const closeBtn = screen.getByLabelText(/Tutup/i);
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Pembayaran Midtrans Real-time/i)).toBeNull();
    });
  });
});
