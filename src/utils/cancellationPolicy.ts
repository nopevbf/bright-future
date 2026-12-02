export interface HonorSettings {
  cancelFullHours: number;
  cancelPartialHours: number;
  cancelPartialPct: number;
  graceAllowancePerMonth: number;
  minSessionMinutes: number;
  maxGpsAccuracyM: number;
  cutoverAt: Date | null;
}

export const DEFAULT_HONOR_SETTINGS: HonorSettings = {
  cancelFullHours: 2,
  cancelPartialHours: 24,
  cancelPartialPct: 50,
  graceAllowancePerMonth: 1,
  minSessionMinutes: 30,
  maxGpsAccuracyM: 100,
  cutoverAt: null,
};

export interface CancellationInput {
  scheduledAt: Date;
  /** Harus waktu server, bukan jam perangkat (G3). */
  cancelledAt: Date;
  settings: HonorSettings;
  tutorCheckedIn: boolean;
  /** Kelonggaran yang sudah dipakai siswa pada bulan kalender WIB ini. */
  graceUsed: number;
  noShow?: boolean;
}

export interface CancellationResult {
  honorPct: number;
  sessionConsumed: boolean;
}

const HOUR_MS = 3_600_000;

export function evaluateCancellation(input: CancellationInput): CancellationResult {
  const { scheduledAt, cancelledAt, settings, tutorCheckedIn, graceUsed, noShow } = input;

  if (noShow) {
    return tutorCheckedIn ? { honorPct: 100, sessionConsumed: true } : { honorPct: 0, sessionConsumed: false };
  }

  const hoursBefore = (scheduledAt.getTime() - cancelledAt.getTime()) / HOUR_MS;

  if (hoursBefore > settings.cancelPartialHours) return { honorPct: 0, sessionConsumed: false };
  if (hoursBefore > settings.cancelFullHours) {
    return {
      honorPct: settings.cancelPartialPct,
      sessionConsumed: graceUsed >= settings.graceAllowancePerMonth,
    };
  }
  return { honorPct: 100, sessionConsumed: true };
}
