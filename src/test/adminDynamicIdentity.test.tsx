import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminDashboard, getAdminMonogram } from '../components/AdminDashboard';
import * as supabaseModule from '../lib/supabase';

vi.mock('../components/admin/AccountManagementSubTab', () => ({
  AccountManagementSubTab: ({ currentUserRole }: { currentUserRole?: string }) => (
    <div data-testid="mock-account-subtab">
      <span>Role: {currentUserRole}</span>
    </div>
  ),
}));

describe('Admin Dynamic Identity Test Suite (ISTQB Grounded & Supabase)', () => {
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

  describe('getAdminMonogram Helper', () => {
    it('TC-ADI-001: Should compute correct initials for various name formats', () => {
      expect(getAdminMonogram('Super Admin')).toBe('SA');
      expect(getAdminMonogram('Siti Rahayu')).toBe('SR');
      expect(getAdminMonogram('Siti Rahayu, S.Kom.')).toBe('SR');
      expect(getAdminMonogram('Budi Santoso, M.Pd.')).toBe('BS');
      expect(getAdminMonogram('Budi')).toBe('BU');
      expect(getAdminMonogram('Ibu Fatimah')).toBe('FA');
      expect(getAdminMonogram('')).toBe('SA');
    });
  });

  describe('Master Super Admin Identity Rendering', () => {
    it('TC-ADI-002: Should display "SA", "Super Admin", and "Super Admin Operasional" for master admin', () => {
      render(
        <AdminDashboard
          onLogout={vi.fn()}
          onViewLanding={vi.fn()}
          adminName="Super Admin"
          adminEmail="admin@brightfuture.id"
          adminRole="super_admin"
        />
      );

      const monograms = screen.getAllByText('SA');
      expect(monograms.length).toBeGreaterThanOrEqual(2);

      const nameElements = screen.getAllByText('Super Admin');
      expect(nameElements.length).toBeGreaterThanOrEqual(2);

      expect(screen.getByText('Super Admin Operasional')).toBeDefined();
      expect(screen.getByText(/Super Admin \(admin@brightfuture\.id\)/i)).toBeDefined();
      expect(screen.getByText(/Selamat Datang, Super Admin/i)).toBeDefined();
      expect(
        screen.getByText(/Sistem Multi-Role Operasional \(Super Admin: Super Admin\)/i)
      ).toBeDefined();
    });
  });

  describe('Non-Master Admin Identity Rendering', () => {
    it('TC-ADI-003: Should display dynamic monogram, user name, and "Admin" role labels for non-master admin', () => {
      render(
        <AdminDashboard
          onLogout={vi.fn()}
          onViewLanding={vi.fn()}
          adminName="Siti Rahayu, S.Kom."
          adminEmail="admin.siti@brightfuture.id"
          adminRole="admin"
        />
      );

      const monograms = screen.getAllByText('SR');
      expect(monograms.length).toBeGreaterThanOrEqual(2);

      const nameElements = screen.getAllByText('Siti Rahayu, S.Kom.');
      expect(nameElements.length).toBeGreaterThanOrEqual(2);

      expect(screen.getByText('Admin Operasional')).toBeDefined();
      expect(screen.getByText(/Admin \(admin\.siti@brightfuture\.id\)/i)).toBeDefined();
      expect(screen.getByText(/Selamat Datang, Siti Rahayu, S\.Kom\./i)).toBeDefined();
      expect(
        screen.getByText(/Sistem Multi-Role Operasional \(Admin: Siti Rahayu, S\.Kom\.\)/i)
      ).toBeDefined();
    });
  });

  describe('Graceful Fallback When Props are Omitted', () => {
    it('TC-ADI-004: Should safely fall back to default "Super Admin" without crashing', () => {
      render(<AdminDashboard onLogout={vi.fn()} onViewLanding={vi.fn()} />);

      expect(screen.getByText(/Selamat Datang, Super Admin/i)).toBeDefined();
    });
  });
});
