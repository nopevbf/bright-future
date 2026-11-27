import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Navbar } from '../components/Navbar';
import type { AuthSession } from '../types/database';
import * as authService from '../lib/supabase/authService';
import * as settingsRepo from '../lib/supabase/settingsRepo';
import App from '../App';

describe('Landing Page Active Session Navbar Integration (Supabase Auth)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.location.hash = '';
    vi.spyOn(authService, 'getCurrentAuthSession').mockResolvedValue(null);
    vi.spyOn(authService, 'onAuthSessionChange').mockReturnValue(() => {});
    vi.spyOn(settingsRepo, 'fetchMaintenanceStatus').mockResolvedValue(null);
    vi.spyOn(settingsRepo, 'subscribeMaintenanceStatus').mockReturnValue(() => {});
    vi.spyOn(settingsRepo, 'fetchMidtransSettingsFromDb').mockResolvedValue(null);
  });

  afterEach(() => {
    window.location.hash = '';
    vi.restoreAllMocks();
  });

  it('TC-NAV-001: When unauthenticated, Navbar displays default "Login Portal" button', () => {
    render(
      <Navbar
        onOpenLogin={vi.fn()}
        onOpenCalculator={vi.fn()}
        onSelectRegister={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Login Portal/i).length).toBeGreaterThan(0);
  });

  it('TC-NAV-002: When user has active session, Navbar displays user name and role badge instead of generic Login Portal', () => {
    const onOpenDashboardMock = vi.fn();

    render(
      <Navbar
        onOpenLogin={vi.fn()}
        onOpenCalculator={vi.fn()}
        onSelectRegister={vi.fn()}
        currentUser={{
          name: 'Kak Anindya, S.Pd.',
          role: 'tutor',
          identifier: 'anindya.tutor@brightfuture.id',
        }}
        onOpenDashboard={onOpenDashboardMock}
      />
    );

    expect(screen.queryByText(/^Login Portal$/i)).toBeNull();
    expect(screen.getAllByText(/Kak Anindya, S.Pd./i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Tutor/i).length).toBeGreaterThan(0);

    const userBtn = screen.getByTitle(/Akun aktif: Kak Anindya, S.Pd./i);
    fireEvent.click(userBtn);
    expect(onOpenDashboardMock).toHaveBeenCalledTimes(1);
  });

  it('TC-NAV-003: Full App Integration: User viewing landing while Supabase session is active sees account badge', async () => {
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

    window.location.hash = '';
    render(<App />);

    const badges = await screen.findAllByText(/Super Admin/i);
    expect(badges.length).toBeGreaterThan(0);
  });
});
