import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isMaintenanceActive,
  enableMaintenanceMode,
  disableMaintenanceMode,
  calculateTimeRemaining,
  getMaintenanceTargetTimestamp,
  syncMaintenanceMemoryState,
} from '../utils/maintenanceManager';
import * as settingsRepo from '../lib/supabase/settingsRepo';
import * as supabaseModule from '../lib/supabase';
import * as authService from '../lib/supabase/authService';
import { MaintenanceModal } from '../components/MaintenanceModal';
import { AdminDashboard } from '../components/AdminDashboard';
import App from '../App';

describe('Maintenance Mode & Easter Egg Test Suite (Supabase)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    disableMaintenanceMode();
    vi.spyOn(settingsRepo, 'fetchMaintenanceStatus').mockResolvedValue(null);
    vi.spyOn(settingsRepo, 'saveMaintenanceStatus').mockImplementation(
      async (isActive, days = 7, reason = 'Pemeliharaan') => ({
        isActive,
        targetTimestamp: isActive ? Date.now() + days * 24 * 60 * 60 * 1000 : 0,
        days,
        reason,
      })
    );
    vi.spyOn(settingsRepo, 'subscribeMaintenanceStatus').mockReturnValue(() => {});
    vi.spyOn(settingsRepo, 'fetchMidtransSettingsFromDb').mockResolvedValue(null);
    vi.spyOn(authService, 'getCurrentAuthSession').mockResolvedValue(null);
    vi.spyOn(authService, 'onAuthSessionChange').mockReturnValue(() => {});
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
    disableMaintenanceMode();
    vi.restoreAllMocks();
  });

  describe('1. Maintenance In-Memory Manager (Unit Tests)', () => {
    it('TC-MNT-001: Should report maintenance as inactive by default', () => {
      expect(isMaintenanceActive()).toBe(false);
    });

    it('TC-MNT-002: Should enable maintenance mode for 7 days in memory without localStorage', () => {
      const now = 1775640000000;
      vi.spyOn(Date, 'now').mockReturnValue(now);

      enableMaintenanceMode(7);

      expect(isMaintenanceActive()).toBe(true);
      const expectedTarget = now + 7 * 24 * 60 * 60 * 1000;
      expect(getMaintenanceTargetTimestamp()).toBe(expectedTarget);
    });

    it('TC-MNT-003: Should disable maintenance mode and reset target timestamp', () => {
      enableMaintenanceMode(7);
      expect(isMaintenanceActive()).toBe(true);

      disableMaintenanceMode();
      expect(isMaintenanceActive()).toBe(false);
      expect(getMaintenanceTargetTimestamp()).toBe(0);
    });

    it('TC-MNT-004: Should calculate 7 days countdown remaining time accurately', () => {
      const now = 1775640000000;
      const target = now + 7 * 24 * 60 * 60 * 1000;

      const remaining = calculateTimeRemaining(target, now);
      expect(remaining.days).toBe(7);
      expect(remaining.hours).toBe(0);
      expect(remaining.minutes).toBe(0);
      expect(remaining.seconds).toBe(0);
      expect(remaining.isExpired).toBe(false);

      const halfMinuteLater = now + 30 * 1000;
      const remainingAfterHalfMin = calculateTimeRemaining(target, halfMinuteLater);
      expect(remainingAfterHalfMin.days).toBe(6);
      expect(remainingAfterHalfMin.hours).toBe(23);
      expect(remainingAfterHalfMin.minutes).toBe(59);
      expect(remainingAfterHalfMin.seconds).toBe(30);
    });
  });

  describe('2. MaintenanceModal UI & Behavior', () => {
    it('TC-MNT-005: Should render modal with maintenance notification and 7-day countdown', () => {
      const now = 1775640000000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      const target = now + 7 * 24 * 60 * 60 * 1000;

      render(
        <MaintenanceModal
          isOpen={true}
          targetTimestamp={target}
          onDeactivate={vi.fn()}
        />
      );

      expect(screen.getByText(/Sedang Dalam Pemeliharaan/i)).toBeInTheDocument();
      expect(screen.getByText(/Sistem Sedang Diperbarui/i)).toBeInTheDocument();
      expect(screen.getByTestId('countdown-days')).toHaveTextContent('07');
    });

    it('TC-MNT-006: Should NOT have standard close button and cannot be closed by Escape', () => {
      const onDeactivateMock = vi.fn();
      render(
        <MaintenanceModal
          isOpen={true}
          targetTimestamp={Date.now() + 7 * 24 * 60 * 60 * 1000}
          onDeactivate={onDeactivateMock}
        />
      );

      expect(screen.queryByRole('button', { name: /tutup/i })).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/close/i)).not.toBeInTheDocument();

      fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
      expect(onDeactivateMock).not.toHaveBeenCalled();
    });

    it('TC-MNT-007 (BVA): Should NOT show secret override toggle before 7 space key presses', () => {
      render(
        <MaintenanceModal
          isOpen={true}
          targetTimestamp={Date.now() + 7 * 24 * 60 * 60 * 1000}
          onDeactivate={vi.fn()}
        />
      );

      for (let i = 0; i < 6; i++) {
        fireEvent.keyDown(window, { key: ' ', code: 'Space' });
      }

      expect(screen.queryByTestId('secret-maintenance-toggle')).not.toBeInTheDocument();
    });

    it('TC-MNT-008 & 009: Pressing Space 7 times reveals toggle and invokes onDeactivate', () => {
      const onDeactivateMock = vi.fn();
      render(
        <MaintenanceModal
          isOpen={true}
          targetTimestamp={Date.now() + 7 * 24 * 60 * 60 * 1000}
          onDeactivate={onDeactivateMock}
        />
      );

      act(() => {
        for (let i = 0; i < 7; i++) {
          fireEvent.keyDown(window, { key: ' ', code: 'Space' });
        }
      });

      const toggle = screen.getByTestId('secret-maintenance-toggle');
      expect(toggle).toBeInTheDocument();
      fireEvent.click(toggle);
      expect(onDeactivateMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. Admin Dashboard Maintenance Trigger Integration', () => {
    it('TC-MNT-010: Should render Maintenance menu in Admin sidebar and trigger Supabase save + logout', () => {
      const onLogoutMock = vi.fn();
      render(<AdminDashboard onLogout={onLogoutMock} onViewLanding={vi.fn()} />);

      const maintenanceNavButton = screen.getByTestId('nav-maintenance');
      fireEvent.click(maintenanceNavButton);

      expect(screen.getByText(/Manajemen Mode Pemeliharaan/i)).toBeInTheDocument();

      const activateButton = screen.getByTestId('btn-activate-maintenance');
      fireEvent.click(activateButton);

      expect(isMaintenanceActive()).toBe(true);
      expect(settingsRepo.saveMaintenanceStatus).toHaveBeenCalledWith(true, 7);
      expect(onLogoutMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('4. Full App & Supabase Settings Sync Integration', () => {
    it('TC-MNT-011 & 012: Renders MaintenanceModal on Landing and allows 7-space bypass', () => {
      enableMaintenanceMode(7);
      render(<App />);

      expect(screen.getByText(/Sedang Dalam Pemeliharaan/i)).toBeInTheDocument();

      act(() => {
        for (let i = 0; i < 7; i++) {
          fireEvent.keyDown(window, { key: ' ', code: 'Space' });
        }
      });

      const toggle = screen.getByTestId('secret-maintenance-toggle');
      act(() => {
        fireEvent.click(toggle);
      });

      expect(isMaintenanceActive()).toBe(false);
      expect(screen.queryByText(/Sedang Dalam Pemeliharaan/i)).not.toBeInTheDocument();
    });

    it('TC-MNT-SB-001: Syncs in-memory maintenance state cleanly from Supabase config', async () => {
      const target = Date.now() + 7 * 24 * 60 * 60 * 1000;
      syncMaintenanceMemoryState(true, target);
      expect(isMaintenanceActive()).toBe(true);
      expect(getMaintenanceTargetTimestamp()).toBe(target);

      const unsub = settingsRepo.subscribeMaintenanceStatus(vi.fn());
      expect(typeof unsub).toBe('function');
      unsub();
    });
  });
});
