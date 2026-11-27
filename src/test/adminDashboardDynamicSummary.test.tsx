import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { AdminDashboard } from '../components/AdminDashboard';
import type { RegistrationRecord, InvoiceRecord } from '../types/database';
import * as supabaseModule from '../lib/supabase';

const testRegistrations: RegistrationRecord[] = [
  {
    studentId: 'BF-2026-09-9001',
    studentName: 'Siswa Baru 1',
    parentName: 'Wali 1',
    level: 'sd',
    whatsapp: '081234567890',
    homeAddress: 'Secang',
    selectedSchedule: ['Senin 15:30'],
    totalSessions: 8,
    totalAmount: 280000,
    appliedDiscount: 0,
    invoiceNumber: 'INV-TEST-REG-1',
    paymentStatus: 'paid',
    createdAt: '2026-10-27T08:00:00Z',
    status: 'verified',
  },
  {
    studentId: 'BF-2026-09-9002',
    studentName: 'Siswa Baru 2',
    parentName: 'Wali 2',
    level: 'smp',
    whatsapp: '081234567891',
    homeAddress: 'Mungkid',
    selectedSchedule: ['Selasa 15:30'],
    totalSessions: 8,
    totalAmount: 360000,
    appliedDiscount: 0,
    invoiceNumber: 'INV-TEST-REG-2',
    paymentStatus: 'pending',
    createdAt: '2026-10-27T09:00:00Z',
    status: 'submitted',
  },
];

const testInvoices: InvoiceRecord[] = [
  {
    inv: 'INV-TEST-LUNAS-1',
    parent: 'Wali 1',
    studentName: 'Siswa Lunas 1',
    packageType: 'paket',
    package: 'Paket 8 Sesi SD',
    channel: 'Midtrans QRIS',
    amount: 500000,
    status: 'LUNAS',
    date: '27 Oktober 2026',
    whatsapp: '081234567890',
    createdAt: '2026-10-27T10:00:00Z',
  },
  {
    inv: 'INV-TEST-PENDING-1',
    parent: 'Wali 2',
    studentName: 'Siswa Pending 1',
    packageType: 'paket',
    package: 'Paket 8 Sesi SMP',
    channel: 'Midtrans VA',
    amount: 350000,
    status: 'PENDING',
    date: '27 Oktober 2026',
    whatsapp: '081234567891',
    createdAt: '2026-10-27T11:00:00Z',
  },
];

describe('AdminDashboard Dynamic Summary Tab (SQA-ISTQB / Supabase)', () => {
  const defaultProps = {
    onLogout: vi.fn(),
    onViewLanding: vi.fn(),
    adminName: 'Super Admin',
    adminEmail: 'admin@brightfuture.id',
    adminRole: 'super_admin' as const,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue(testRegistrations);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue(testInvoices);
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchActiveTutors').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorVisits').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchAllPortalProfiles').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeRegistrations').mockImplementation((cb) => {
      cb(testRegistrations);
      return vi.fn();
    });
    vi.spyOn(supabaseModule, 'subscribeInvoices').mockImplementation((cb) => {
      cb(testInvoices);
      return vi.fn();
    });
    vi.spyOn(supabaseModule, 'subscribeTutorRegistrations').mockReturnValue(vi.fn());
    vi.spyOn(supabaseModule, 'deleteRegistration').mockResolvedValue(undefined);
    vi.spyOn(supabaseModule, 'deleteInvoice').mockResolvedValue(undefined);
  });

  it('TC-ADM-001: Calculates dynamic omset and piutang from live Supabase invoices', async () => {
    render(<AdminDashboard {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Rp 500.000')).toBeInTheDocument();
      expect(screen.getByText('Rp 350.000')).toBeInTheDocument();
    });
  });

  it('TC-ADM-002: Renders dynamic live invoices feed in Summary tab instead of hardcoded items', async () => {
    render(<AdminDashboard {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('INV-TEST-LUNAS-1')).toBeInTheDocument();
      expect(screen.getByText('INV-TEST-PENDING-1')).toBeInTheDocument();
    });

    expect(screen.queryByText('INV-2026-09-092')).toBeNull();
  });
});
