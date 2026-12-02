import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from './client';
import type { HonorRate } from '../../utils/honorCalculator';
import type { HonorSettings } from '../../utils/cancellationPolicy';
import { DEFAULT_HONOR_SETTINGS } from '../../utils/cancellationPolicy';

export interface HonorEntryRow {
  id: string;
  visitId: string;
  studentId: string | null;
  tutorId: string;
  periodId: string | null;
  rateId: string | null;
  amount: number | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  needsRate: boolean;
  note: string | null;
  createdAt: string;
}

export interface PayrollPeriodRow {
  id: string;
  tutorId: string;
  month: string;
  status: 'draft' | 'approved' | 'paid';
  total: number;
  paidAt: string | null;
}

const pick = (client?: SupabaseClient) => client || getSupabaseClient();

export async function fetchHonorRates(client?: SupabaseClient): Promise<HonorRate[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const { data, error } = await pick(client).from('honor_rates').select('*');
  if (error || !data) return [];
  return data.map((r) => ({ id: r.id, level: r.level, zone: r.zone, program: r.program, amount: r.amount }));
}

export async function upsertHonorRate(
  rate: Omit<HonorRate, 'id'> & { id?: string },
  client?: SupabaseClient
): Promise<void> {
  const level = (rate.level || '').trim().toLowerCase();
  const zone = (rate.zone || '').trim();
  const program = (rate.program || 'reguler').trim().toLowerCase();

  if (!level) throw new Error('Jenjang wajib diisi.');
  if (!zone) throw new Error('Zona / kecamatan wajib diisi.');
  if (!program) throw new Error('Program wajib diisi.');
  if (!Number.isInteger(rate.amount) || rate.amount < 0) {
    throw new Error('Nominal tarif harus bilangan bulat rupiah minimal 0.');
  }

  const payload: Record<string, unknown> = {
    level,
    zone,
    program,
    amount: rate.amount,
    updated_at: new Date().toISOString(),
  };
  if (rate.id) payload.id = rate.id;

  const { error } = await pick(client)
    .from('honor_rates')
    .upsert(payload, { onConflict: 'level,zone,program' });
  if (error) throw new Error(error.message);
}

export async function deleteHonorRate(id: string, client?: SupabaseClient): Promise<void> {
  const { error } = await pick(client).from('honor_rates').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'Tarif sudah dipakai pada riwayat honor sehingga tidak bisa dihapus. Ubah nominalnya saja agar berlaku untuk kunjungan berikutnya.'
      );
    }
    throw new Error(error.message);
  }
}

export async function fetchHonorSettings(client?: SupabaseClient): Promise<HonorSettings> {
  if (!client && !isSupabaseConfigured()) return DEFAULT_HONOR_SETTINGS;
  const { data } = await pick(client).from('honor_settings').select('*').eq('id', 1).maybeSingle();
  if (!data) return DEFAULT_HONOR_SETTINGS;
  return {
    cancelFullHours: data.cancel_full_hours,
    cancelPartialHours: data.cancel_partial_hours,
    cancelPartialPct: data.cancel_partial_pct,
    graceAllowancePerMonth: data.grace_allowance_per_month,
    minSessionMinutes: data.min_session_minutes ?? DEFAULT_HONOR_SETTINGS.minSessionMinutes,
    maxGpsAccuracyM: data.max_gps_accuracy_m ?? DEFAULT_HONOR_SETTINGS.maxGpsAccuracyM,
    cutoverAt: data.cutover_at ? new Date(data.cutover_at) : null,
  };
}

export async function updateHonorSettings(
  settings: HonorSettings,
  client?: SupabaseClient
): Promise<void> {
  if (settings.cancelFullHours < 0 || settings.cancelPartialHours < 0) {
    throw new Error('Batas jam pembatalan tidak boleh negatif.');
  }
  if (settings.cancelFullHours > settings.cancelPartialHours) {
    throw new Error('Batas batal penuh tidak boleh lebih besar dari batas batal sebagian.');
  }
  if (settings.cancelPartialPct < 0 || settings.cancelPartialPct > 100) {
    throw new Error('Persentase honor batal sebagian harus antara 0 dan 100.');
  }
  if (settings.graceAllowancePerMonth < 0) {
    throw new Error('Kelonggaran batal per bulan tidak boleh negatif.');
  }
  if (settings.minSessionMinutes < 0) {
    throw new Error('Durasi minimum sesi tidak boleh negatif.');
  }
  if (settings.maxGpsAccuracyM <= 0) {
    throw new Error('Batas akurasi GPS harus lebih dari 0 meter.');
  }

  const { error } = await pick(client).from('honor_settings').upsert(
    {
      id: 1,
      cancel_full_hours: settings.cancelFullHours,
      cancel_partial_hours: settings.cancelPartialHours,
      cancel_partial_pct: settings.cancelPartialPct,
      grace_allowance_per_month: settings.graceAllowancePerMonth,
      min_session_minutes: settings.minSessionMinutes,
      max_gps_accuracy_m: settings.maxGpsAccuracyM,
      cutover_at: settings.cutoverAt ? settings.cutoverAt.toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(error.message);
}

export async function fetchHonorEntries(
  filter: { tutorId?: string } = {},
  client?: SupabaseClient
): Promise<HonorEntryRow[]> {
  if (!client && !isSupabaseConfigured()) return [];
  let q = pick(client).from('visit_honor_entries').select('*').order('created_at', { ascending: false });
  if (filter.tutorId) q = q.eq('tutor_id', filter.tutorId);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id, visitId: r.visit_id, studentId: r.student_id, tutorId: r.tutor_id, periodId: r.period_id,
    rateId: r.rate_id, amount: r.amount, reason: r.reason, status: r.status,
    needsRate: r.amount === null, note: r.note, createdAt: r.created_at,
  }));
}

/** Pengajuan manual tutor: selalu pending (dipaksa juga oleh RLS). */
export async function submitManualVisitClaim(
  params: { visitId: string; studentId?: string; tutorId: string; note: string },
  client?: SupabaseClient
): Promise<void> {
  const { error } = await pick(client).from('visit_honor_entries').insert({
    visit_id: params.visitId,
    student_id: params.studentId ?? null,
    tutor_id: params.tutorId,
    amount: null,
    reason: 'manual',
    status: 'pending',
    note: params.note,
  });
  if (error) {
    if (error.code === '23505') throw new Error('Kunjungan ini sudah memiliki entri honor aktif.');
    throw new Error(error.message);
  }
}

export async function decideHonorEntry(
  params: { id: string; status: 'approved' | 'rejected'; amount?: number | null; note?: string },
  client?: SupabaseClient
): Promise<void> {
  const patch: Record<string, unknown> = { status: params.status, decided_at: new Date().toISOString() };
  if (params.amount !== undefined) patch.amount = params.amount;
  if (params.note) patch.note = params.note;
  const { error } = await pick(client).from('visit_honor_entries').update(patch).eq('id', params.id);
  if (error) throw new Error(error.message);
}

export async function fetchPayrollPeriods(
  filter: { tutorId?: string } = {},
  client?: SupabaseClient
): Promise<PayrollPeriodRow[]> {
  if (!client && !isSupabaseConfigured()) return [];
  let q = pick(client).from('payroll_periods').select('*').order('month', { ascending: false });
  if (filter.tutorId) q = q.eq('tutor_id', filter.tutorId);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((r) => ({ id: r.id, tutorId: r.tutor_id, month: r.month, status: r.status, total: r.total, paidAt: r.paid_at }));
}

export async function approvePayrollPeriod(periodId: string, client?: SupabaseClient): Promise<void> {
  const { error } = await pick(client).rpc('approve_payroll_period', { p_period_id: periodId });
  if (error) throw new Error(error.message);
}

export async function markPayrollPaid(periodId: string, client?: SupabaseClient): Promise<void> {
  const { error } = await pick(client).rpc('mark_payroll_paid', { p_period_id: periodId });
  if (error) throw new Error(error.message);
}
