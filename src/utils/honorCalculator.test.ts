import { describe, it, expect } from 'vitest';
import { calculateVisitHonor, roundRupiah, findRate, type HonorRate } from './honorCalculator';

const rates: HonorRate[] = [
  { id: 'r1', level: 'sd', zone: 'A', program: 'reguler', amount: 40000 },
  { id: 'r2', level: 'smp', zone: 'B', program: 'reguler', amount: 35000 },
];

describe('roundRupiah (G6)', () => {
  it('membulatkan ke Rp100 terdekat', () => {
    expect(roundRupiah(24500)).toBe(24500);
    expect(roundRupiah(24449)).toBe(24400);
    expect(roundRupiah(24450)).toBe(24500);
  });
});

describe('findRate', () => {
  it('menemukan tarif sesuai kombinasi', () => {
    expect(findRate(rates, { level: 'sd', zone: 'A', program: 'reguler' })?.id).toBe('r1');
  });
  it('mengembalikan undefined bila tidak ada', () => {
    expect(findRate(rates, { level: 'sma', zone: 'A', program: 'reguler' })).toBeUndefined();
  });
});

describe('calculateVisitHonor', () => {
  it('TC-11: tarif tak ditemukan -> needs_rate, bukan Rp0', () => {
    const r = calculateVisitHonor({ combo: { level: 'sma', zone: 'A', program: 'reguler' }, rates, honorPct: 100 });
    expect(r).toEqual({ status: 'needs_rate', amount: null, rateId: null });
  });
  it('kunjungan normal -> tarif penuh + snapshot rateId', () => {
    const r = calculateVisitHonor({ combo: { level: 'sd', zone: 'A', program: 'reguler' }, rates, honorPct: 100 });
    expect(r).toEqual({ status: 'ok', amount: 40000, rateId: 'r1' });
  });
  it('pembatalan 50% dihitung dari tarif', () => {
    const r = calculateVisitHonor({ combo: { level: 'smp', zone: 'B', program: 'reguler' }, rates, honorPct: 50 });
    expect(r.amount).toBe(17500);
  });
  it('TC-20: persentase menghasilkan pecahan dibulatkan sekali', () => {
    const r = calculateVisitHonor({ combo: { level: 'smp', zone: 'B', program: 'reguler' }, rates, honorPct: 70 });
    expect(r.amount).toBe(24500);
  });
  it('0% -> amount 0 status ok', () => {
    const r = calculateVisitHonor({ combo: { level: 'sd', zone: 'A', program: 'reguler' }, rates, honorPct: 0 });
    expect(r).toEqual({ status: 'ok', amount: 0, rateId: 'r1' });
  });
});
