/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AdminDashboard } from '../components/AdminDashboard';
import * as supabaseModule from '../lib/supabase';
import type { ManagedStudent } from '../components/admin/studentData';

describe('Admin Data Siswa & Smart Dispatch Lifecycle (ISTQB & TDD)', () => {
  const mockStudent: ManagedStudent = {
    id: 'BF-2026-TEST-01',
    studentName: 'Kevin Pratama',
    level: 'SD',
    grade: 'Kelas 4 SD',
    schoolOrigin: 'SD Mertoyudan 1',
    parentName: 'Bapak Gunawan',
    parentRelation: 'Ayah',
    whatsapp: '081234567890',
    address: 'Mertoyudan, Kab. Magelang',
    district: 'Mertoyudan',
    tutorName: 'Kak Anindya, S.Pd.',
    subjects: ['Matematika', 'IPA'],
    packageSessions: 8,
    completedSessions: 2,
    status: 'aktif',
    joinDate: '2026-09-01',
    notes: 'Dipasangkan via Smart Dispatch.',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([mockStudent]);
    vi.spyOn(supabaseModule, 'fetchActiveTutors').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorVisits').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchAllPortalProfiles').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeRegistrations').mockReturnValue(() => {});
    vi.spyOn(supabaseModule, 'subscribeInvoices').mockReturnValue(() => {});
    vi.spyOn(supabaseModule, 'subscribeTutorRegistrations').mockReturnValue(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-CLN-001: Should NOT render Portal Siswa, Portal Orang Tua buttons or Sinkronisasi label on Admin Data Siswa page', async () => {
    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    const dataSiswaTab = screen.getByRole('button', { name: /Data Siswa & Wali/i });
    fireEvent.click(dataSiswaTab);

    expect(screen.getByText(/1\. Verifikasi Pendaftaran/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Manajemen Siswa & Wali/i)).toBeInTheDocument();

    expect(screen.queryByTitle(/Buka Portal Siswa Magelang/i)).toBeNull();
    expect(screen.queryByTitle(/Buka Portal Orang Tua \/ Wali/i)).toBeNull();
    expect(screen.queryByText(/Sinkronisasi Firestore/i)).toBeNull();
  });

  it('TC-DSP-002: Editing a student in Manajemen Siswa & Wali invokes saveManagedStudent', async () => {
    const saveSpy = vi.spyOn(supabaseModule, 'saveManagedStudent').mockResolvedValue(undefined);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Data Siswa & Wali/i }));
    const subTabBtns = screen.getAllByText(/2\. Manajemen Siswa & Wali/i);
    fireEvent.click(subTabBtns[0]);

    const editButtons = await screen.findAllByTitle(/Edit Data Siswa & Wali/i);
    expect(editButtons.length).toBeGreaterThan(0);
    fireEvent.click(editButtons[0]);

    expect(screen.getByText(/Edit Data Siswa & Wali/i)).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Simpan Perubahan/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'BF-2026-TEST-01',
          studentName: 'Kevin Pratama',
        })
      );
    });
  });
});
