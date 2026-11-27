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

describe('Admin Student Management & Pairing Persistence (SQA-ISTQB & TDD)', () => {
  const sampleStudent: ManagedStudent = {
    id: 'BF-2026-TEST-99',
    studentName: 'Alya Putri',
    level: 'SD UMUM',
    grade: 'Kelas 3 SD',
    schoolOrigin: 'SD Mertoyudan 2',
    parentName: 'Ibu Ratna',
    parentRelation: 'Ibu',
    whatsapp: '081234567890',
    address: 'Mertoyudan, Magelang',
    district: 'Mertoyudan',
    tutorName: 'Kak Anindya, S.Pd.',
    subjects: ['Matematika'],
    packageSessions: 8,
    completedSessions: 7,
    status: 'perlu_perpanjang',
    joinDate: '2026-09-01',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([sampleStudent]);
    vi.spyOn(supabaseModule, 'fetchActiveTutors').mockResolvedValue([
      {
        id: 'TUTOR-1',
        name: 'Kak Anindya, S.Pd.',
        univ: 'UNY',
        spec: 'SD UMUM & Matematika',
        district: 'Mertoyudan',
        status: 'Tersedia',
        rating: 4.9,
      },
    ]);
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

  it('TC-STU-SESS-001: Adding sessions in AddSessionsModal invokes saveManagedStudent', async () => {
    const saveSpy = vi.spyOn(supabaseModule, 'saveManagedStudent').mockResolvedValue(undefined);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Data Siswa & Wali/i }));
    const subTabBtns = screen.getAllByText(/2\. Manajemen Siswa & Wali/i);
    fireEvent.click(subTabBtns[0]);

    const addSessionBtns = await screen.findAllByTitle(/Tambah Sesi \/ Perpanjang SPP/i);
    expect(addSessionBtns.length).toBeGreaterThan(0);
    fireEvent.click(addSessionBtns[0]);

    expect(screen.getByText(/Perpanjang Paket Belajar/i)).toBeInTheDocument();

    const confirmAddBtn = screen.getByRole('button', { name: /Konfirmasi Tambah Sesi/i });
    fireEvent.click(confirmAddBtn);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'BF-2026-TEST-99',
          packageSessions: 16,
        })
      );
    });
  });

  it('TC-STU-DEL-001: Deleting a student calls deleteManagedStudent', async () => {
    const deleteSpy = vi.spyOn(supabaseModule, 'deleteManagedStudent').mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Data Siswa & Wali/i }));
    const subTabBtns = screen.getAllByText(/2\. Manajemen Siswa & Wali/i);
    fireEvent.click(subTabBtns[0]);

    const deleteBtns = await screen.findAllByTitle(/Hapus Data Siswa/i);
    expect(deleteBtns.length).toBeGreaterThan(0);
    fireEvent.click(deleteBtns[0]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('BF-2026-TEST-99');
    });
  });

  it('TC-PAIR-PERSIST-001: Smart dispatching a tutor persists atomically via saveTutorAssignmentAtomic', async () => {
    const saveAssignmentSpy = vi
      .spyOn(supabaseModule, 'saveTutorAssignmentAtomic')
      .mockResolvedValue(undefined);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Data Siswa & Wali/i }));
    const subTabBtns = screen.getAllByText(/2\. Manajemen Siswa & Wali/i);
    fireEvent.click(subTabBtns[0]);

    const dispatchBtns = await screen.findAllByTitle(/Smart Dispatch: Pasangkan Tutor Terdekat/i);
    expect(dispatchBtns.length).toBeGreaterThan(0);
    fireEvent.click(dispatchBtns[0]);

    expect(screen.getByText(/Pasangkan Tutor Terdekat & Terkompeten/i)).toBeInTheDocument();

    const assignBtns = screen.getAllByRole('button', { name: /Pasangkan Tutor Ini/i });
    expect(assignBtns.length).toBeGreaterThan(0);
    fireEvent.click(assignBtns[0]);

    await waitFor(() => {
      expect(saveAssignmentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          studentId: 'BF-2026-TEST-99',
          tutorName: 'Kak Anindya, S.Pd.',
        }),
        expect.anything()
      );
    });
  });
});
