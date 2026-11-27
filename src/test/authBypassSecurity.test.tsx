import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AuthSession } from '../types/database';
import * as authService from '../lib/supabase/authService';
import * as settingsRepo from '../lib/supabase/settingsRepo';
import * as supabaseModule from '../lib/supabase';
import App from '../App';

describe('URL Hash Bypass Security Guard Test Suite (Supabase Auth Guard)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.location.hash = '';
    vi.spyOn(authService, 'getCurrentAuthSession').mockResolvedValue(null);
    vi.spyOn(authService, 'onAuthSessionChange').mockReturnValue(() => {});
    vi.spyOn(authService, 'signOutSession').mockResolvedValue(undefined);
    vi.spyOn(settingsRepo, 'fetchMaintenanceStatus').mockResolvedValue(null);
    vi.spyOn(settingsRepo, 'subscribeMaintenanceStatus').mockReturnValue(() => {});
    vi.spyOn(settingsRepo, 'fetchMidtransSettingsFromDb').mockResolvedValue(null);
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
    window.location.hash = '';
    vi.restoreAllMocks();
  });

  it('TC-SEC-001: Should DENY access to Admin Dashboard when entering #admin without Supabase session', async () => {
    window.location.hash = '#admin';
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/Digital Learning Center/i).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Super Admin Operasional/i)).toBeNull();
    expect(window.location.hash).not.toBe('#admin');
  });

  it('TC-SEC-002: Should DENY access to Tutor Portal when entering #tutor without session', async () => {
    window.location.hash = '#tutor';
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/Digital Learning Center/i).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Rute Kunjungan Rumah/i)).toBeNull();
    expect(window.location.hash).not.toBe('#tutor');
  });

  it('TC-SEC-003: Should DENY access to Siswa Portal when entering #siswa without session', async () => {
    window.location.hash = '#siswa';
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/Digital Learning Center/i).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Ruang Belajar Siswa/i)).toBeNull();
    expect(window.location.hash).not.toBe('#siswa');
  });

  it('TC-SEC-004: Should DENY access to Orang Tua Portal when entering #orangtua without session', async () => {
    window.location.hash = '#orangtua';
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/Digital Learning Center/i).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Portal Orang Tua & Wali Murid/i)).toBeNull();
    expect(window.location.hash).not.toBe('#orangtua');
  });

  it('TC-SEC-005: Should ALLOW access to Admin Dashboard when a VALID Supabase admin session exists', async () => {
    const adminSession: AuthSession = {
      userId: 'uid-admin-1',
      role: 'admin',
      subRole: 'super_admin',
      identifier: 'admin@brightfuture.id',
      name: 'Super Admin',
      loginEmail: 'admin@brightfuture.id',
      accessToken: 'jwt-valid-admin',
    };
    vi.spyOn(authService, 'getCurrentAuthSession').mockResolvedValue(adminSession);
    window.location.hash = '#admin';

    render(<App />);

    expect(
      await screen.findByText(/Super Admin Operasional/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it('TC-SEC-006: Should PREVENT role escalation (student session attempting #admin)', async () => {
    const studentSession: AuthSession = {
      userId: 'uid-siswa-1',
      role: 'siswa',
      identifier: 'BF-2026-09-8812',
      name: 'Rayhan Kusuma',
      loginEmail: 'siswa.bf-2026-09-8812@portal.brightfuture.local',
      accessToken: 'jwt-valid-siswa',
    };
    vi.spyOn(authService, 'getCurrentAuthSession').mockResolvedValue(studentSession);
    window.location.hash = '#admin';

    render(<App />);

    await waitFor(() => {
      expect(authService.getCurrentAuthSession).toHaveBeenCalled();
    });
    expect(screen.queryByText(/Super Admin Operasional/i)).toBeNull();
  });
});
