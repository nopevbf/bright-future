import { evaluateCancellation, type CancellationResult, type HonorSettings } from './cancellationPolicy';
import { calculateVisitHonor, normalizeLevel, type HonorRate } from './honorCalculator';
import { monthKeyWib } from './payrollAggregator';
import { assertTransition, type VisitStatus } from './visitTransitions';

export type PeriodStatus = 'draft' | 'approved' | 'paid';

export interface PeriodSnapshot {
  month: string;
  status: PeriodStatus;
}

export type HonorReason =
  | 'completed'
  | 'substitute'
  | 'late_cancel_partial'
  | 'late_cancel_full'
  | 'no_show';

export interface AutoHonorDraft {
  create: true;
  visitId: string;
  studentId: string | null;
  tutorId: string;
  reason: HonorReason;
  status: 'approved' | 'pending';
  amount: number | null;
  rateId: string | null;
  needsRate: boolean;
  periodMonth: string;
  isRollover: boolean;
  note: string | null;
}

export interface AutoHonorSkipped {
  create: false;
  skipReason: 'legacy' | 'missing_tutor' | 'zero_honor';
}

export type AutoHonorPlan = AutoHonorDraft | AutoHonorSkipped;

export interface CompletionHonorInput {
  visitId: string;
  studentId?: string | null;
  tutorId?: string | null;
  substituteTutorId?: string | null;
  level: string;
  zone?: string | null;
  program?: string | null;
  checkoutAt: Date;
  elapsedMinutes: number;
  gpsAccuracyM?: number | null;
  geofencePassed?: boolean;
  isLegacy?: boolean;
  rates: HonorRate[];
  settings: HonorSettings;
  periods?: PeriodSnapshot[];
}

export type CancelKind = 'siswa' | 'tutor' | 'administratif' | 'no_show';

export interface CancellationHonorInput {
  visitId: string;
  studentId?: string | null;
  tutorId?: string | null;
  substituteTutorId?: string | null;
  currentStatus: VisitStatus;
  cancelKind: CancelKind;
  level: string;
  zone?: string | null;
  program?: string | null;
  scheduledAt: Date;
  cancelledAt: Date;
  tutorCheckedIn: boolean;
  graceUsed: number;
  isLegacy?: boolean;
  rates: HonorRate[];
  settings: HonorSettings;
  periods?: PeriodSnapshot[];
}

export interface CancellationHonorPlan {
  visitStatus: VisitStatus;
  evaluation: CancellationResult;
  graceApplied: boolean;
  entry: AutoHonorPlan;
}

function nextMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const m = Number(mStr);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * Menentukan bulan periode terbuka pertama untuk sebuah entri honor (G2, G14).
 * Jika periode target sudah approved/paid, geser ke bulan terbuka berikutnya.
 */
export function resolvePeriodMonth(
  targetMonth: string,
  periods: PeriodSnapshot[] = []
): { periodMonth: string; isRollover: boolean; originalMonth: string } {
  const statusByMonth = new Map(periods.map((p) => [p.month, p.status]));
  let current = targetMonth;
  for (let i = 0; i < 12; i++) {
    const status = statusByMonth.get(current);
    if (!status || status === 'draft') {
      return { periodMonth: current, isRollover: current !== targetMonth, originalMonth: targetMonth };
    }
    current = nextMonth(current);
  }
  return { periodMonth: current, isRollover: current !== targetMonth, originalMonth: targetMonth };
}

function buildEntryDraft(params: {
  visitId: string;
  studentId?: string | null;
  tutorId?: string | null;
  substituteTutorId?: string | null;
  level: string;
  zone?: string | null;
  program?: string | null;
  eventAt: Date;
  reason: HonorReason;
  honorPct: number;
  forcePending: boolean;
  notes: string[];
  isLegacy?: boolean;
  rates: HonorRate[];
  settings: HonorSettings;
  periods?: PeriodSnapshot[];
}): AutoHonorPlan {
  const { settings, eventAt, isLegacy } = params;
  if (isLegacy || (settings.cutoverAt && eventAt.getTime() < settings.cutoverAt.getTime())) {
    return { create: false, skipReason: 'legacy' };
  }

  const recipientTutorId = params.substituteTutorId || params.tutorId || null;
  if (!recipientTutorId) {
    return { create: false, skipReason: 'missing_tutor' };
  }

  if (params.honorPct <= 0) {
    return { create: false, skipReason: 'zero_honor' };
  }

  const rateResult = calculateVisitHonor({
    combo: {
      level: normalizeLevel(params.level),
      zone: params.zone ?? '',
      program: params.program || 'reguler',
    },
    rates: params.rates,
    honorPct: params.honorPct,
  });

  const period = resolvePeriodMonth(monthKeyWib(eventAt), params.periods);
  const allNotes = [...params.notes];
  if (period.isRollover) {
    allNotes.push(`Koreksi periode ${period.originalMonth}`);
  }

  const needsRate = rateResult.status === 'needs_rate';
  const status = needsRate || params.forcePending ? 'pending' : 'approved';

  return {
    create: true,
    visitId: params.visitId,
    studentId: params.studentId ?? null,
    tutorId: recipientTutorId,
    reason: params.reason,
    status,
    amount: rateResult.amount,
    rateId: rateResult.rateId,
    needsRate,
    periodMonth: period.periodMonth,
    isRollover: period.isRollover,
    note: allNotes.length > 0 ? allNotes.join('; ') : null,
  };
}

/**
 * Menyusun rancangan entri honor otomatis saat sesi kunjungan selesai.
 */
export function buildCompletionHonorEntry(input: CompletionHonorInput): AutoHonorPlan {
  const notes: string[] = [];
  let forcePending = false;

  if (input.geofencePassed === false) {
    forcePending = true;
    notes.push('Geofence gagal, perlu peninjauan admin');
  }
  if (input.gpsAccuracyM !== null && input.gpsAccuracyM !== undefined && input.gpsAccuracyM > input.settings.maxGpsAccuracyM) {
    forcePending = true;
    notes.push(`perlu_verifikasi: akurasi GPS ${input.gpsAccuracyM}m melebihi batas ${input.settings.maxGpsAccuracyM}m`);
  }
  if (input.elapsedMinutes < input.settings.minSessionMinutes) {
    forcePending = true;
    notes.push(`Durasi minimum ${input.settings.minSessionMinutes} menit belum terpenuhi (${input.elapsedMinutes} menit)`);
  }

  const reason: HonorReason = input.substituteTutorId ? 'substitute' : 'completed';

  return buildEntryDraft({
    visitId: input.visitId,
    studentId: input.studentId,
    tutorId: input.tutorId,
    substituteTutorId: input.substituteTutorId,
    level: input.level,
    zone: input.zone,
    program: input.program,
    eventAt: input.checkoutAt,
    reason,
    honorPct: 100,
    forcePending,
    notes,
    isLegacy: input.isLegacy,
    rates: input.rates,
    settings: input.settings,
    periods: input.periods,
  });
}

const CANCEL_TARGET_STATUS: Record<CancelKind, VisitStatus> = {
  tutor: 'dibatalkan_tutor',
  administratif: 'dibatalkan_administratif',
  siswa: 'dibatalkan',
  no_show: 'dibatalkan',
};

/**
 * Memvalidasi transisi pembatalan dan menyusun entri honor otomatis jika layak bayar.
 */
export function buildCancellationHonorEntry(input: CancellationHonorInput): CancellationHonorPlan {
  const visitStatus = CANCEL_TARGET_STATUS[input.cancelKind];
  assertTransition(input.currentStatus, visitStatus);

  if (input.cancelKind === 'tutor' || input.cancelKind === 'administratif') {
    return {
      visitStatus,
      evaluation: { honorPct: 0, sessionConsumed: false },
      graceApplied: false,
      entry: input.isLegacy ? { create: false, skipReason: 'legacy' } : { create: false, skipReason: 'zero_honor' },
    };
  }

  const evaluation = evaluateCancellation({
    scheduledAt: input.scheduledAt,
    cancelledAt: input.cancelledAt,
    settings: input.settings,
    tutorCheckedIn: input.tutorCheckedIn,
    graceUsed: input.graceUsed,
    noShow: input.cancelKind === 'no_show',
  });

  const hoursBefore = (input.scheduledAt.getTime() - input.cancelledAt.getTime()) / 3_600_000;
  const isPartialWindow =
    input.cancelKind === 'siswa' &&
    hoursBefore <= input.settings.cancelPartialHours &&
    hoursBefore > input.settings.cancelFullHours;
  const graceApplied = isPartialWindow && !evaluation.sessionConsumed;

  const reason: HonorReason =
    input.cancelKind === 'no_show'
      ? 'no_show'
      : evaluation.honorPct === 100
        ? 'late_cancel_full'
        : 'late_cancel_partial';

  const entry = buildEntryDraft({
    visitId: input.visitId,
    studentId: input.studentId,
    tutorId: input.tutorId,
    substituteTutorId: input.substituteTutorId,
    level: input.level,
    zone: input.zone,
    program: input.program,
    eventAt: input.cancelledAt,
    reason,
    honorPct: evaluation.honorPct,
    forcePending: false,
    notes: [],
    isLegacy: input.isLegacy,
    rates: input.rates,
    settings: input.settings,
    periods: input.periods,
  });

  return { visitStatus, evaluation, graceApplied, entry };
}
