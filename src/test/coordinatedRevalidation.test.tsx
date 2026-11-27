import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveStudentProfile } from '../utils/studentDataResolver';
import { useVisibilityRevalidation } from '../hooks/useVisibilityRevalidation';
import { TutorDashboard } from '../components/TutorDashboard';
import * as supabaseModule from '../lib/supabase';

const RevalidationHarness: React.FC<{ onRevalidate: () => void; throttleMs?: number }> = ({
  onRevalidate,
  throttleMs = 15000,
}) => {
  useVisibilityRevalidation(onRevalidate, true, throttleMs);
  return <div>harness</div>;
};

describe('Rule 3: No Silent Dummy Fallback, Coordinated Revalidation & Idempotent Checkout (SQA-ISTQB)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TC-R3-001: resolveStudentProfile returns null (never fake fallback) when student is absent', () => {
    expect(resolveStudentProfile('BF-NON-EXISTENT', 'Ghost Child', [])).toBeNull();
  });

  it('TC-R3-002: useVisibilityRevalidation triggers on focus and throttles within 15 seconds', () => {
    let fakeNow = 100_000;
    vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
    const spy = vi.fn();

    render(<RevalidationHarness onRevalidate={spy} throttleMs={15_000} />);

    fireEvent(window, new Event('focus'));
    expect(spy).toHaveBeenCalledTimes(1);

    // Within 15s -> throttled
    fakeNow += 5_000;
    fireEvent(window, new Event('focus'));
    expect(spy).toHaveBeenCalledTimes(1);

    // After 15s -> executes again
    fakeNow += 11_000;
    fireEvent(window, new Event('focus'));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('TC-R3-003: TutorDashboard uses idempotency key on checkout and preserves form inputs on network failure', async () => {
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchLearningMaterials').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeTutorVisits').mockImplementation((cb) => {
      cb([
        {
          id: 'visit-idemp-1',
          studentId: 'BF-2026-01',
          studentName: 'Kevin Pratama',
          tutorName: 'Kak Anindya, S.Pd.',
          subject: 'Matematika',
          level: 'SD 4',
          address: 'Secang',
          time: '15:00 WIB',
          status: 'berlangsung',
          score: 88,
          notes: 'Catatan awal sebelum submit',
        },
      ]);
      return () => {};
    });

    const completeSpy = vi
      .spyOn(supabaseModule, 'completeTutorVisit')
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce({
        visitId: 'visit-idemp-1',
        alreadyProcessed: false,
        sessionIncremented: true,
      });

    render(
      <TutorDashboard
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
        tutorName="Kak Anindya, S.Pd."
      />
    );

    const checkoutButtons = await screen.findAllByRole('button', { name: /Check-out Sesi/i });
    expect(checkoutButtons.length).toBeGreaterThan(0);

    // Attempt 1 -> fails
    fireEvent.click(checkoutButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Gagal menyelesaikan checkout sesi/i)).toBeInTheDocument();
    });

    // Notes input must still be preserved for retry
    const notesTextarea = screen.getByDisplayValue(/Catatan awal sebelum submit/i);
    expect(notesTextarea).toBeInTheDocument();

    // Attempt 2 -> succeeds with deterministic idempotencyKey
    fireEvent.click(checkoutButtons[0]);

    await waitFor(() => {
      expect(completeSpy).toHaveBeenCalledTimes(2);
      expect(completeSpy).toHaveBeenLastCalledWith(
        'visit-idemp-1',
        'visit_complete_visit-idemp-1_BF-2026-01',
        expect.objectContaining({
          studentId: 'BF-2026-01',
          notes: 'Catatan awal sebelum submit',
        })
      );
    });
  });
});
