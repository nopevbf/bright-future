/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AdminDashboard } from '../components/AdminDashboard';
import * as supabaseModule from '../lib/supabase';
import { deleteActiveTutor, fetchActiveTutors } from '../lib/supabase/tutorsRepo';
import { deleteTutorVisit } from '../lib/supabase/visitsRepo';
import type { TutorVisitRecord } from '../types/database';

describe('Tutor Deletion, Archive Fallback & Visit Schedule Filtering (SQA-ISTQB)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchRegistrations').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchInvoices').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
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

  it('TC-DEL-001: deleteActiveTutor handles comma-containing tutor name without .or()', async () => {
    const orSpy = vi.fn();
    const eqSelectSpy = vi.fn().mockResolvedValue({ data: [], error: null });
    const ilikeSpy = vi.fn().mockResolvedValue({ error: null });
    const deleteSpy = vi.fn().mockImplementation(() => ({
      eq: vi.fn().mockReturnValue({ select: eqSelectSpy }),
      ilike: ilikeSpy,
      or: orSpy,
    }));

    const mockClient = {
      from: vi.fn().mockReturnValue({ delete: deleteSpy }),
    } as unknown as SupabaseClient;

    const result = await deleteActiveTutor('Kak Anindya, S.Pd.', mockClient);

    expect(result).toEqual({ mode: 'deleted' });
    expect(orSpy).not.toHaveBeenCalled();
    expect(ilikeSpy).toHaveBeenCalledWith('name', 'Kak Anindya, S.Pd.');
  });

  it('TC-DEL-002: deleteActiveTutor archives tutor (status=Nonaktif) on FK 23503 error', async () => {
    const eqDeleteSpy = vi.fn().mockResolvedValue({
      error: { code: '23503', message: 'violates foreign key constraint' },
    });
    const eqUpdateSpy = vi.fn().mockResolvedValue({ error: null });
    const updateSpy = vi.fn().mockReturnValue({ eq: eqUpdateSpy });

    const mockClient = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({ eq: eqDeleteSpy }),
        update: updateSpy,
      }),
    } as unknown as SupabaseClient;

    const result = await deleteActiveTutor(
      { id: 'tutor-anindya', name: 'Kak Anindya, S.Pd.' },
      mockClient
    );

    expect(result).toEqual({ mode: 'archived' });
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'Nonaktif',
        load_label: '0 Siswa Aktif',
      })
    );
    expect(eqUpdateSpy).toHaveBeenCalledWith('id', 'tutor-anindya');
  });

  it('TC-DEL-003: deleteActiveTutor throws non-FK errors instead of swallowing them', async () => {
    const eqDeleteSpy = vi.fn().mockResolvedValue({
      error: { code: '42501', message: 'new row violates row-level security policy' },
    });

    const mockClient = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({ eq: eqDeleteSpy }),
      }),
    } as unknown as SupabaseClient;

    await expect(
      deleteActiveTutor({ id: 'tutor-1', name: 'Kak Dimas' }, mockClient)
    ).rejects.toThrow(/row-level security/i);
  });

  it('TC-DEL-004: fetchActiveTutors hides Nonaktif rows by default and shows them when includeInactive=true', async () => {
    const orderSpy = vi.fn().mockResolvedValue({
      data: [
        { id: 't1', name: 'Kak Aktif', univ: 'UNY', spec: 'SD', status: 'Tersedia', district: 'Secang' },
        { id: 't2', name: 'Kak Arsip', univ: 'UGM', spec: 'SMP', status: 'Nonaktif', district: 'Mungkid' },
      ],
      error: null,
    });
    const mockClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ order: orderSpy }),
      }),
    } as unknown as SupabaseClient;

    const activeOnly = await fetchActiveTutors(mockClient);
    expect(activeOnly.map((t) => t.name)).toEqual(['Kak Aktif']);

    const allTutors = await fetchActiveTutors(mockClient, true);
    expect(allTutors.map((t) => t.name)).toEqual(['Kak Aktif', 'Kak Arsip']);
  });

  it('TC-DEL-005: deleteTutorVisit deletes unbound visit and gives clear error when FK 23503 blocks', async () => {
    const eqSuccess = vi.fn().mockResolvedValue({ error: null });
    const okClient = {
      from: vi.fn().mockReturnValue({ delete: vi.fn().mockReturnValue({ eq: eqSuccess }) }),
    } as unknown as SupabaseClient;

    await expect(deleteTutorVisit('VIS-OK-1', okClient)).resolves.toBeUndefined();
    expect(eqSuccess).toHaveBeenCalledWith('id', 'VIS-OK-1');

    const eqFk = vi.fn().mockResolvedValue({
      error: { code: '23503', message: 'update or delete on table "tutor_visits" violates foreign key' },
    });
    const fkClient = {
      from: vi.fn().mockReturnValue({ delete: vi.fn().mockReturnValue({ eq: eqFk }) }),
    } as unknown as SupabaseClient;

    await expect(deleteTutorVisit('VIS-HONOR-1', fkClient)).rejects.toThrow(
      /sudah memiliki catatan honor/i
    );
  });

  it('TC-UI-DEL-001: Deleting tutor with non-TUTOR slug still cleans tutor_registrations by name and keeps UI consistent on error', async () => {
    vi.spyOn(supabaseModule, 'fetchActiveTutors').mockResolvedValue([
      {
        id: 'kak-anindya-s-pd',
        name: 'Kak Anindya, S.Pd.',
        univ: 'UNY',
        spec: 'Matematika SD',
        status: 'Tersedia',
        district: 'Mertoyudan',
      },
    ]);
    vi.spyOn(supabaseModule, 'fetchTutorRegistrations').mockResolvedValue([
      {
        id: 'TUTOR-REG-999',
        fullName: 'Kak Anindya, S.Pd.',
        whatsapp: '081234567890',
        education: 'UNY',
        subjects: 'Matematika SD',
        district: 'Mertoyudan',
        status: 'accepted',
        createdAt: '2026-10-01T00:00:00Z',
      },
    ]);

    const delActiveSpy = vi
      .spyOn(supabaseModule, 'deleteActiveTutor')
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValueOnce({ mode: 'deleted' });
    const delRegByNameSpy = vi
      .spyOn(supabaseModule, 'deleteTutorRegistrationsByIdOrName')
      .mockResolvedValue(undefined);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Data Tutor/i }));
    await screen.findByText('Kak Anindya, S.Pd.');

    // Attempt 1: server error -> tutor stays in UI and error toast is displayed
    fireEvent.click(screen.getByTitle(/Hapus Tutor dari Sistem/i));
    fireEvent.click(screen.getByRole('button', { name: /Ya, Hapus Tutor/i }));

    await waitFor(() => {
      expect(delActiveSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Gagal menghapus tutor Kak Anindya, S\.Pd\.: Permission denied/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Kak Anindya, S.Pd.')).toBeInTheDocument();

    // Attempt 2: succeeds -> cleans up tutor_registrations and removes card cleanly
    fireEvent.click(screen.getByTitle(/Hapus Tutor dari Sistem/i));
    fireEvent.click(screen.getByRole('button', { name: /Ya, Hapus Tutor/i }));

    await waitFor(() => {
      expect(delActiveSpy).toHaveBeenCalledTimes(2);
      expect(delRegByNameSpy).toHaveBeenCalledWith('kak-anindya-s-pd', 'Kak Anindya, S.Pd.');
      expect(screen.queryByText('Kak Anindya, S.Pd.')).toBeNull();
    });
  });

  it('TC-UI-VISITS-001: Jadwal Kunjungan defaults to active visits only, switches to Riwayat/Semua, and deletes visit', async () => {
    const visits: TutorVisitRecord[] = [
      {
        id: 'VIS-AKTIF-1',
        studentName: 'Budi Santoso',
        level: 'SD',
        time: '16:00 WIB',
        status: 'berikutnya',
        address: 'Mertoyudan',
        subject: 'Matematika',
        tutorName: 'Kak Dimas',
      },
      {
        id: 'VIS-LAMA-1',
        studentName: 'Siti Aminah',
        level: 'SMP',
        time: '14:00 WIB',
        status: 'selesai',
        address: 'Secang',
        subject: 'IPA',
        tutorName: 'Kak Anindya',
      },
    ];

    vi.spyOn(supabaseModule, 'fetchTutorVisits').mockResolvedValue(visits);
    const deleteVisitSpy = vi.spyOn(supabaseModule, 'deleteTutorVisit').mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

    const jadwalNavBtn = screen.getByRole('button', { name: /Jadwal & Penugasan/i });
    await waitFor(() => {
      expect(jadwalNavBtn).toHaveTextContent('1');
    });
    fireEvent.click(jadwalNavBtn);

    // Default filter "Aktif" shows active visit only, hiding completed history
    await screen.findByText('Budi Santoso');
    expect(screen.queryByText('Siti Aminah')).toBeNull();

    // Switch to "Semua" shows both
    fireEvent.click(screen.getByRole('button', { name: /Semua \(2\)/i }));
    expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    expect(screen.getByText('Siti Aminah')).toBeInTheDocument();

    // Switch to "Riwayat" shows completed visit only
    fireEvent.click(screen.getByRole('button', { name: /Riwayat \(1\)/i }));
    expect(screen.queryByText('Budi Santoso')).toBeNull();
    expect(screen.getByText('Siti Aminah')).toBeInTheDocument();

    // Delete completed visit from Riwayat
    fireEvent.click(screen.getByTitle('Hapus Jadwal Kunjungan'));
    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalled();
      expect(deleteVisitSpy).toHaveBeenCalledWith('VIS-LAMA-1');
      expect(screen.queryByText('Siti Aminah')).toBeNull();
    });
  });
});
