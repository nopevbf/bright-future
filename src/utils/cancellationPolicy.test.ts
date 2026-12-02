import { describe, it, expect } from 'vitest';
import { evaluateCancellation, DEFAULT_HONOR_SETTINGS } from './cancellationPolicy';

const H = 3600_000;
const scheduled = new Date('2026-10-10T08:00:00Z');
const at = (hoursBefore: number) => new Date(scheduled.getTime() - hoursBefore * H);
const base = { scheduledAt: scheduled, settings: DEFAULT_HONOR_SETTINGS, tutorCheckedIn: false, graceUsed: 0 };

describe('evaluateCancellation', () => {
  it('TC-02: >24 jam -> 0%, sesi aman', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(24.01) })).toEqual({ honorPct: 0, sessionConsumed: false });
  });
  it('TC-01: tepat 24 jam -> 50% (inklusif)', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(24) }).honorPct).toBe(50);
  });
  it('TC-03: tepat 2 jam -> 100% (inklusif)', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(2) }).honorPct).toBe(100);
  });
  it('TC-04: 1:59 jam -> 100% dan sesi hangus', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(1.99) })).toEqual({ honorPct: 100, sessionConsumed: true });
  });
  it('2-24 jam dengan kelonggaran tersisa -> 50%, sesi aman', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(10) })).toEqual({ honorPct: 50, sessionConsumed: false });
  });
  it('TC-07: kelonggaran sudah terpakai -> sesi hangus', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: at(10), graceUsed: 1 })).toEqual({ honorPct: 50, sessionConsumed: true });
  });
  it('TC-05: no-show dengan check-in -> 100%, hangus', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: scheduled, tutorCheckedIn: true, noShow: true }))
      .toEqual({ honorPct: 100, sessionConsumed: true });
  });
  it('TC-06: no-show tanpa check-in -> 0% honor', () => {
    expect(evaluateCancellation({ ...base, cancelledAt: scheduled, noShow: true }).honorPct).toBe(0);
  });
  it('TC-14: ambang dari settings dipakai', () => {
    const settings = { ...DEFAULT_HONOR_SETTINGS, cancelFullHours: 4 };
    expect(evaluateCancellation({ ...base, settings, cancelledAt: at(3) }).honorPct).toBe(100);
  });
});
