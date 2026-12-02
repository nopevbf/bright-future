import { describe, it, expect } from 'vitest';
import { monthKeyWib, aggregatePayroll, type HonorEntry } from './payrollAggregator';

const e = (over: Partial<HonorEntry>): HonorEntry => ({
  tutorId: 't1', checkoutAt: new Date('2026-01-15T05:00:00Z'), amount: 40000, status: 'approved', ...over,
});

describe('monthKeyWib (G14)', () => {
  it('TC-25: 31 Jan 23:59 WIB -> Januari', () => {
    expect(monthKeyWib(new Date('2026-01-31T16:59:00Z'))).toBe('2026-01');
  });
  it('TC-25: 1 Feb 00:01 WIB -> Februari', () => {
    expect(monthKeyWib(new Date('2026-01-31T17:01:00Z'))).toBe('2026-02');
  });
});

describe('aggregatePayroll (G16)', () => {
  it('TC-12: pending tidak masuk total disetujui, dilaporkan terpisah', () => {
    const r = aggregatePayroll([e({}), e({ amount: 30000, status: 'pending' }), e({ amount: 20000, status: 'rejected' })]);
    expect(r).toEqual([{ tutorId: 't1', month: '2026-01', approved: 40000, pending: 30000, rejected: 20000, needsRate: 0 }]);
  });
  it('entri needs_rate (amount null) dihitung sebagai needsRate, bukan Rp0', () => {
    const r = aggregatePayroll([e({ amount: null, status: 'pending' })]);
    expect(r[0]).toMatchObject({ pending: 0, needsRate: 1 });
  });
  it('memisahkan per tutor dan per bulan', () => {
    const r = aggregatePayroll([
      e({}), e({ tutorId: 't2' }), e({ checkoutAt: new Date('2026-02-10T05:00:00Z') }),
    ]);
    expect(r).toHaveLength(3);
  });
});
