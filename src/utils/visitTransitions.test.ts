import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition, VISIT_STATUSES } from './visitTransitions';

describe('visitTransitions (G8, TC-22)', () => {
  it('alur normal diizinkan', () => {
    expect(canTransition('antre', 'berikutnya')).toBe(true);
    expect(canTransition('berikutnya', 'berlangsung')).toBe(true);
    expect(canTransition('berlangsung', 'selesai')).toBe(true);
  });
  it('TC-22: selesai tidak bisa dibatalkan', () => {
    for (const to of ['dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif'] as const) {
      expect(canTransition('selesai', to)).toBe(false);
    }
  });
  it('status batal bersifat final', () => {
    expect(canTransition('dibatalkan', 'selesai')).toBe(false);
    expect(canTransition('dibatalkan', 'berlangsung')).toBe(false);
  });
  it('tidak boleh lompat dari antre langsung selesai', () => {
    expect(canTransition('antre', 'selesai')).toBe(false);
  });
  it('tidak_terkonfirmasi bisa diselesaikan lewat pengajuan manual', () => {
    expect(canTransition('tidak_terkonfirmasi', 'selesai')).toBe(true);
  });
  it('status sama ke status sama ditolak (idempoten ditangani pemanggil)', () => {
    expect(canTransition('selesai', 'selesai')).toBe(false);
  });
  it('assertTransition melempar pesan Indonesia', () => {
    expect(() => assertTransition('selesai', 'dibatalkan')).toThrow(/status sudah berubah|tidak dapat/i);
  });
  it('semua status dikenal', () => {
    expect(VISIT_STATUSES).toContain('tidak_terkonfirmasi');
  });
});
