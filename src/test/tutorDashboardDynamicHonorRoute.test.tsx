import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TutorDashboard } from '../components/TutorDashboard';
import * as supabaseModule from '../lib/supabase';

describe('TutorDashboard Dynamic Honor & Start Session Route (SQA-ISTQB & Supabase)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchLearningMaterials').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchHonorEntries').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchPayrollPeriods').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchHonorRates').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeTutorVisits').mockImplementation((callback) => {
      callback([
        {
          id: 'visit-test-1',
          studentName: 'Rayhan Kusuma',
          tutorName: 'Kak Anindya, S.Pd.',
          subject: 'IPAS Sains',
          level: 'SD Kelas 5',
          address: 'Jl. Pahlawan No. 42, Mertoyudan',
          time: '13:30 - 14:40 WIB',
          status: 'antre',
          score: 85,
        },
        {
          id: 'visit-test-2',
          studentName: 'Dimas Pratama',
          tutorName: 'Kak Anindya, S.Pd.',
          subject: 'Matematika SMP',
          level: 'SMP Kelas 7',
          address: 'Magelang Tengah',
          time: '15:30 - 16:40 WIB',
          status: 'selesai',
          score: 90,
        },
      ]);
      return () => {};
    });
    vi.spyOn(supabaseModule, 'upsertTutorVisit').mockResolvedValue(undefined);
    vi.spyOn(supabaseModule, 'startTutorVisit').mockResolvedValue({
      visitId: 'visit-test-1',
      status: 'berlangsung',
      checkinAt: '2026-12-02T15:00:00.000Z',
      tutorId: 't-1',
    });
  });

  it('TC-DYN-HONOR-001: honor berasal dari entri honor di database (bukan tarif hard-coded), tiga angka terpisah', async () => {
    vi.spyOn(supabaseModule, 'fetchHonorEntries').mockResolvedValue([
      { id: 'h1', visitId: 'visit-test-2', studentId: null, tutorId: 't1', periodId: null, rateId: 'r1',
        amount: 45000, reason: 'completed', status: 'approved', needsRate: false, note: null, createdAt: new Date().toISOString() },
      { id: 'h2', visitId: 'v3', studentId: null, tutorId: 't1', periodId: null, rateId: 'r1',
        amount: 30000, reason: 'manual', status: 'pending', needsRate: false, note: null, createdAt: new Date().toISOString() },
    ] as never);
    render(
      <TutorDashboard
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
        tutorName="Kak Anindya, S.Pd."
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('dynamic-tutor-honor')).toHaveTextContent(/Rp\s*45\.000/);
      expect(screen.getByTestId('honor-pending')).toHaveTextContent(/Rp\s*30\.000/);
      expect(screen.getByTestId('honor-rejected')).toHaveTextContent(/Rp\s*0/);
      expect(screen.getByTestId('dynamic-tutor-session-count')).toHaveTextContent(/1 Sesi/);
    });
  });

  it('TC-DYN-HONOR-002: tanpa entri honor, tidak ada angka perkiraan Rp40.000', async () => {
    vi.spyOn(supabaseModule, 'fetchHonorEntries').mockResolvedValue([]);
    render(<TutorDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} tutorName="Kak Anindya, S.Pd." />);
    await waitFor(() => {
      expect(screen.getByTestId('dynamic-tutor-honor')).toHaveTextContent(/Rp\s*0/);
    });
  });

  it('TC-ROUTE-START-001: clicking Mulai Sesi triggers startTutorVisit with visitId and studentName', async () => {
    render(
      <TutorDashboard
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
        tutorName="Kak Anindya, S.Pd."
      />
    );

    const startButtons = await screen.findAllByRole('button', { name: /Mulai Sesi/i });
    expect(startButtons.length).toBeGreaterThan(0);
    fireEvent.click(startButtons[0]);

    await waitFor(() => {
      expect(supabaseModule.startTutorVisit).toHaveBeenCalledWith(
        'visit-test-1',
        expect.objectContaining({
          studentName: 'Rayhan Kusuma',
        })
      );
    });
  });

  it('TC-ROUTE-START-002: saat belum ada siswa ditautkan, klik Mulai Sesi menampilkan pesan jelas dan tidak memanggil startTutorVisit', async () => {
    vi.spyOn(supabaseModule, 'subscribeTutorVisits').mockImplementation((callback) => {
      callback([]);
      return () => {};
    });

    render(
      <TutorDashboard
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
        tutorName="Kak Anindya, S.Pd."
      />
    );

    const startBtn = await screen.findByRole('button', { name: /Mulai Sesi/i });
    fireEvent.click(startBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Belum ada siswa yang ditautkan ke akun tutor Anda/i
    );
    expect(supabaseModule.startTutorVisit).not.toHaveBeenCalled();
  });
});
