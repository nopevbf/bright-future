export interface RateCombo {
  level: string;
  zone: string;
  program: string;
}

export interface HonorRate extends RateCombo {
  id: string;
  amount: number;
}

export type HonorResult =
  | { status: 'ok'; amount: number; rateId: string }
  | { status: 'needs_rate'; amount: null; rateId: null };

/** Satu-satunya titik pembulatan uang (G6): ke Rp100 terdekat. */
export function roundRupiah(value: number): number {
  return Math.round(value / 100) * 100;
}

export function normalizeLevel(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  const match = cleaned.match(/\b(calistung|tk|sd|smp|sma)\b/i);
  return match ? match[1].toLowerCase() : cleaned;
}

const norm = (s: string) => s.trim().toLowerCase();

export function findRate(rates: HonorRate[], combo: RateCombo): HonorRate | undefined {
  const targetLevel = norm(combo.level);
  const targetZone = norm(combo.zone);
  const targetProgram = norm(combo.program);
  return rates.find(
    (r) => norm(r.level) === targetLevel && norm(r.zone) === targetZone && norm(r.program) === targetProgram
  );
}

export function calculateVisitHonor(params: {
  combo: RateCombo;
  rates: HonorRate[];
  honorPct: number;
}): HonorResult {
  const rate = findRate(params.rates, params.combo);
  if (!rate) return { status: 'needs_rate', amount: null, rateId: null };
  return { status: 'ok', amount: roundRupiah((rate.amount * params.honorPct) / 100), rateId: rate.id };
}
