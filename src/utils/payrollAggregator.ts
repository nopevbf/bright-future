export type EntryStatus = 'approved' | 'pending' | 'rejected';

export interface HonorEntry {
  tutorId: string;
  /** Waktu check-out (UTC); menentukan periode menurut WIB. */
  checkoutAt: Date;
  /** null = tarif belum ditemukan (needs_rate). */
  amount: number | null;
  status: EntryStatus;
}

export interface PayrollSummary {
  tutorId: string;
  month: string;
  approved: number;
  pending: number;
  rejected: number;
  needsRate: number;
}

const WIB_OFFSET_MS = 7 * 3_600_000;

export function monthKeyWib(date: Date): string {
  const d = new Date(date.getTime() + WIB_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function aggregatePayroll(entries: HonorEntry[]): PayrollSummary[] {
  const map = new Map<string, PayrollSummary>();
  for (const entry of entries) {
    const month = monthKeyWib(entry.checkoutAt);
    const key = `${entry.tutorId}|${month}`;
    let s = map.get(key);
    if (!s) {
      s = { tutorId: entry.tutorId, month, approved: 0, pending: 0, rejected: 0, needsRate: 0 };
      map.set(key, s);
    }
    if (entry.amount === null) s.needsRate += 1;
    else s[entry.status] += entry.amount;
  }
  return [...map.values()];
}
