import { describe, it, expect } from 'vitest';
import { DEFAULT_HONOR_SETTINGS } from './cancellationPolicy';
import { normalizeLevel, type HonorRate } from './honorCalculator';
import {
  resolvePeriodMonth,
  buildCompletionHonorEntry,
  buildCancellationHonorEntry,
  type PeriodSnapshot,
} from './honorEntryBuilder';

const rates: HonorRate[] = [
  { id: 'r1', level: 'sd', zone: 'Mertoyudan', program: 'reguler', amount: 40000 },
  { id: 'r2', level: 'smp', zone: 'Secang', program: 'intensif', amount: 55000 },
];

describe('normalizeLevel', () => {
  it('menormalisasi variasi teks jenjang siswa menjadi kunci tarif', () => {
    expect(normalizeLevel('SD Kelas 5')).toBe('sd');
    expect(normalizeLevel('SMP Kelas 7')).toBe('smp');
    expect(normalizeLevel('SMA')).toBe('sma');
    expect(normalizeLevel('TK A')).toBe('tk');
    expect(normalizeLevel('Calistung')).toBe('calistung');
    expect(normalizeLevel('  SD 4 ')).toBe('sd');
  });
});

describe('resolvePeriodMonth (G2, G14)', () => {
  it('tetap di bulan target bila periode belum ada atau masih draft', () => {
    expect(resolvePeriodMonth('2026-01', [])).toEqual({
      periodMonth: '2026-01',
      isRollover: false,
      originalMonth: '2026-01',
    });
    expect(resolvePeriodMonth('2026-01', [{ month: '2026-01', status: 'draft' }])).toEqual({
      periodMonth: '2026-01',
      isRollover: false,
      originalMonth: '2026-01',
    });
  });

  it('rollover ke bulan berikutnya bila periode target approved atau paid', () => {
    expect(resolvePeriodMonth('2026-01', [{ month: '2026-01', status: 'approved' }])).toEqual({
      periodMonth: '2026-02',
      isRollover: true,
      originalMonth: '2026-01',
    });
    expect(resolvePeriodMonth('2026-12', [{ month: '2026-12', status: 'paid' }])).toEqual({
      periodMonth: '2027-01',
      isRollover: true,
      originalMonth: '2026-12',
    });
  });

  it('melompati beberapa bulan berurutan yang terkunci sampai bulan terbuka pertama', () => {
    const periods: PeriodSnapshot[] = [
      { month: '2026-01', status: 'paid' },
      { month: '2026-02', status: 'approved' },
      { month: '2026-03', status: 'draft' },
    ];
    expect(resolvePeriodMonth('2026-01', periods)).toEqual({
      periodMonth: '2026-03',
      isRollover: true,
      originalMonth: '2026-01',
    });
  });
});

describe('buildCompletionHonorEntry', () => {
  const baseInput = {
    visitId: 'v-1',
    studentId: 's-1',
    tutorId: 't-1',
    level: 'SD Kelas 5',
    zone: 'Mertoyudan',
    program: 'reguler',
    checkoutAt: new Date('2026-01-15T08:00:00Z'),
    elapsedMinutes: 70,
    gpsAccuracyM: 12,
    geofencePassed: true,
    isLegacy: false,
    rates,
    settings: DEFAULT_HONOR_SETTINGS,
    periods: [] as PeriodSnapshot[],
  };

  it('kunjungan selesai normal menghasilkan entri approved dengan snapshot tarif', () => {
    const res = buildCompletionHonorEntry(baseInput);
    expect(res).toEqual({
      create: true,
      visitId: 'v-1',
      studentId: 's-1',
      tutorId: 't-1',
      reason: 'completed',
      status: 'approved',
      amount: 40000,
      rateId: 'r1',
      needsRate: false,
      periodMonth: '2026-01',
      isRollover: false,
      note: null,
    });
  });

  it('TC-25: memetakan periode menurut tanggal check-out WIB di batas tengah malam', () => {
    const jan31 = buildCompletionHonorEntry({
      ...baseInput,
      checkoutAt: new Date('2026-01-31T16:59:00Z'), // 23:59 WIB
    });
    const feb1 = buildCompletionHonorEntry({
      ...baseInput,
      checkoutAt: new Date('2026-01-31T17:01:00Z'), // 00:01 WIB
    });
    expect(jan31.create && jan31.periodMonth).toBe('2026-01');
    expect(feb1.create && feb1.periodMonth).toBe('2026-02');
  });

  it('G12: tutor pengganti menerima honor dengan reason substitute', () => {
    const res = buildCompletionHonorEntry({
      ...baseInput,
      substituteTutorId: 't-sub',
    });
    expect(res).toMatchObject({
      create: true,
      tutorId: 't-sub',
      reason: 'substitute',
      status: 'approved',
      amount: 40000,
    });
  });

  it('TC-24 (G9): kunjungan legacy atau sebelum cutoverAt dilewati', () => {
    expect(buildCompletionHonorEntry({ ...baseInput, isLegacy: true })).toEqual({
      create: false,
      skipReason: 'legacy',
    });
    expect(
      buildCompletionHonorEntry({
        ...baseInput,
        settings: { ...DEFAULT_HONOR_SETTINGS, cutoverAt: new Date('2026-02-01T00:00:00Z') },
      })
    ).toEqual({
      create: false,
      skipReason: 'legacy',
    });
  });

  it('tanpa tutorId maupun substituteTutorId dilewati dengan missing_tutor', () => {
    expect(buildCompletionHonorEntry({ ...baseInput, tutorId: null, substituteTutorId: null })).toEqual({
      create: false,
      skipReason: 'missing_tutor',
    });
  });

  it('TC-11 (G4): kombinasi tarif tidak ditemukan -> pending dengan needsRate true dan amount null', () => {
    const res = buildCompletionHonorEntry({ ...baseInput, level: 'SMA' });
    expect(res).toMatchObject({
      create: true,
      status: 'pending',
      amount: null,
      rateId: null,
      needsRate: true,
    });
  });

  it('TC-26 (G13): akurasi GPS buruk (> maxGpsAccuracyM) -> pending dengan catatan perlu_verifikasi dan snapshot nominal', () => {
    const res = buildCompletionHonorEntry({ ...baseInput, gpsAccuracyM: 120 });
    expect(res).toMatchObject({
      create: true,
      status: 'pending',
      amount: 40000,
      rateId: 'r1',
    });
    if (res.create) expect(res.note).toContain('perlu_verifikasi');
  });

  it('TC-09 (G13): geofence gagal -> pending dengan catatan geofence', () => {
    const res = buildCompletionHonorEntry({ ...baseInput, geofencePassed: false });
    expect(res).toMatchObject({ create: true, status: 'pending', amount: 40000 });
    if (res.create) expect(res.note?.toLowerCase()).toContain('geofence');
  });

  it('TC-27 (G13): durasi di bawah minimum -> pending dengan catatan durasi minimum', () => {
    const res = buildCompletionHonorEntry({ ...baseInput, elapsedMinutes: 20 });
    expect(res).toMatchObject({ create: true, status: 'pending', amount: 40000 });
    if (res.create) expect(res.note?.toLowerCase()).toContain('durasi minimum');
  });

  it('TC-19 (G2): periode target sudah paid -> rollover ke bulan berikutnya dengan catatan koreksi', () => {
    const res = buildCompletionHonorEntry({
      ...baseInput,
      periods: [{ month: '2026-01', status: 'paid' }],
    });
    expect(res).toMatchObject({
      create: true,
      periodMonth: '2026-02',
      isRollover: true,
    });
    if (res.create) expect(res.note).toContain('Koreksi periode 2026-01');
  });
});

describe('buildCancellationHonorEntry', () => {
  const scheduled = new Date('2026-03-10T08:00:00Z');
  const at = (hoursBefore: number) => new Date(scheduled.getTime() - hoursBefore * 3_600_000);
  const baseCancel = {
    visitId: 'v-c1',
    studentId: 's-1',
    tutorId: 't-1',
    currentStatus: 'antre' as const,
    cancelKind: 'siswa' as const,
    level: 'SD Kelas 5',
    zone: 'Mertoyudan',
    program: 'reguler',
    scheduledAt: scheduled,
    cancelledAt: at(10),
    tutorCheckedIn: false,
    graceUsed: 0,
    isLegacy: false,
    rates,
    settings: DEFAULT_HONOR_SETTINGS,
    periods: [] as PeriodSnapshot[],
  };

  it('TC-22 (G8): melempar error bila status asal tidak boleh dibatalkan (selesai)', () => {
    expect(() =>
      buildCancellationHonorEntry({ ...baseCancel, currentStatus: 'selesai' })
    ).toThrow(/tidak dapat|status sudah berubah/i);
  });

  it('TC-30 (G10): cancelKind tutor -> dibatalkan_tutor, honor 0%, sesi aman, tanpa entri', () => {
    const res = buildCancellationHonorEntry({ ...baseCancel, cancelKind: 'tutor' });
    expect(res).toEqual({
      visitStatus: 'dibatalkan_tutor',
      evaluation: { honorPct: 0, sessionConsumed: false },
      graceApplied: false,
      entry: { create: false, skipReason: 'zero_honor' },
    });
  });

  it('TC-30 (G10): cancelKind administratif -> dibatalkan_administratif, honor 0%, sesi aman, tanpa entri', () => {
    const res = buildCancellationHonorEntry({ ...baseCancel, cancelKind: 'administratif' });
    expect(res).toEqual({
      visitStatus: 'dibatalkan_administratif',
      evaluation: { honorPct: 0, sessionConsumed: false },
      graceApplied: false,
      entry: { create: false, skipReason: 'zero_honor' },
    });
  });

  it('TC-02: siswa batal > 24 jam -> 0% honor, sesi aman, tanpa entri', () => {
    const res = buildCancellationHonorEntry({ ...baseCancel, cancelledAt: at(25) });
    expect(res).toEqual({
      visitStatus: 'dibatalkan',
      evaluation: { honorPct: 0, sessionConsumed: false },
      graceApplied: false,
      entry: { create: false, skipReason: 'zero_honor' },
    });
  });

  it('TC-01: siswa batal 2-24 jam dengan graceUsed 0 -> 50% honor, sesi aman, graceApplied true', () => {
    const res = buildCancellationHonorEntry({ ...baseCancel, cancelledAt: at(24), graceUsed: 0 });
    expect(res.visitStatus).toBe('dibatalkan');
    expect(res.evaluation).toEqual({ honorPct: 50, sessionConsumed: false });
    expect(res.graceApplied).toBe(true);
    expect(res.entry).toMatchObject({
      create: true,
      reason: 'late_cancel_partial',
      amount: 20000,
      status: 'approved',
      periodMonth: '2026-03',
    });
  });

  it('TC-07: siswa batal 2-24 jam dengan graceUsed 1 -> sesi hangus, graceApplied false', () => {
    const res = buildCancellationHonorEntry({ ...baseCancel, cancelledAt: at(10), graceUsed: 1 });
    expect(res.evaluation).toEqual({ honorPct: 50, sessionConsumed: true });
    expect(res.graceApplied).toBe(false);
    expect(res.entry).toMatchObject({
      create: true,
      reason: 'late_cancel_partial',
      amount: 20000,
    });
  });

  it('TC-03/04: siswa batal <= 2 jam -> 100% honor, sesi hangus, late_cancel_full', () => {
    const resExact = buildCancellationHonorEntry({ ...baseCancel, cancelledAt: at(2) });
    const resUnder = buildCancellationHonorEntry({ ...baseCancel, cancelledAt: at(1.5) });
    for (const res of [resExact, resUnder]) {
      expect(res.evaluation).toEqual({ honorPct: 100, sessionConsumed: true });
      expect(res.graceApplied).toBe(false);
      expect(res.entry).toMatchObject({
        create: true,
        reason: 'late_cancel_full',
        amount: 40000,
        status: 'approved',
      });
    }
  });

  it('TC-05: no_show dengan tutorCheckedIn true -> 100%, sesi hangus, reason no_show', () => {
    const res = buildCancellationHonorEntry({
      ...baseCancel,
      cancelKind: 'no_show',
      cancelledAt: scheduled,
      tutorCheckedIn: true,
    });
    expect(res.evaluation).toEqual({ honorPct: 100, sessionConsumed: true });
    expect(res.entry).toMatchObject({
      create: true,
      reason: 'no_show',
      amount: 40000,
      status: 'approved',
    });
  });

  it('TC-06: no_show tanpa check-in -> 0%, sesi aman, tanpa entri', () => {
    const res = buildCancellationHonorEntry({
      ...baseCancel,
      cancelKind: 'no_show',
      cancelledAt: scheduled,
      tutorCheckedIn: false,
    });
    expect(res.evaluation).toEqual({ honorPct: 0, sessionConsumed: false });
    expect(res.entry).toEqual({ create: false, skipReason: 'zero_honor' });
  });

  it('pembatalan terlambat saat tarif tidak ditemukan -> status pending dan needsRate true', () => {
    const res = buildCancellationHonorEntry({
      ...baseCancel,
      level: 'SMA',
      cancelledAt: at(1),
    });
    expect(res.entry).toMatchObject({
      create: true,
      status: 'pending',
      amount: null,
      needsRate: true,
    });
  });

  it('kunjungan legacy yang dibatalkan tidak membuat entri honor', () => {
    const res = buildCancellationHonorEntry({
      ...baseCancel,
      isLegacy: true,
      cancelledAt: at(1),
    });
    expect(res.entry).toEqual({ create: false, skipReason: 'legacy' });
  });
});
