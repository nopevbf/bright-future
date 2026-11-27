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
  });

  it('TC-DYN-HONOR-001: calculates dynamic honor accumulation from real finished visits', async () => {
    render(
      <TutorDashboard
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
        tutorName="Kak Anindya, S.Pd."
      />
    );

    await waitFor(() => {
      const honorTitle = screen.getByText(/Honor Akumulasi/i);
      expect(honorTitle).toBeInTheDocument();
      expect(screen.getByTestId('dynamic-tutor-honor')).toHaveTextContent(/Rp\s*40\.000/);
      expect(screen.getByTestId('dynamic-tutor-session-count')).toHaveTextContent(/1 Sesi/);
    });
  });

  it('TC-ROUTE-START-001: clicking Mulai Sesi triggers upsertTutorVisit with status berlangsung', async () => {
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
      expect(supabaseModule.upsertTutorVisit).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'visit-test-1',
          status: 'berlangsung',
        })
      );
    });
  });
});
