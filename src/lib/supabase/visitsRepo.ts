import type { SupabaseClient } from '@supabase/supabase-js';
import type { TutorVisitRecord } from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured, subscribeTableChanges } from './client';
import { mapTutorVisitFromDb, mapTutorVisitToDb } from './mappers';

export async function fetchTutorVisits(client?: SupabaseClient): Promise<TutorVisitRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('tutor_visits')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapTutorVisitFromDb);
}

/**
 * Selective Realtime for Tutor field visits (synced across Tutor, Parent, and Admin).
 */
export function subscribeTutorVisits(
  onUpdate: (visits: TutorVisitRecord[]) => void,
  onError?: (error: unknown) => void,
  client?: SupabaseClient
): () => void {
  return subscribeTableChanges('tutor_visits', fetchTutorVisits, onUpdate, onError, client);
}

export async function upsertTutorVisit(
  visit: Partial<TutorVisitRecord> & { id: string },
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const payload = mapTutorVisitToDb(visit);

  const { error } = await supabase
    .from('tutor_visits')
    .upsert(payload, { onConflict: 'id' });

  if (error) {
    throw new Error(error.message);
  }
}

export interface StartVisitResult {
  visitId: string;
  status: 'berlangsung';
  checkinAt: string;
  tutorId?: string | null;
}

/**
 * Memulai sesi kunjungan secara aman melalui RPC SECURITY DEFINER (server-side checkin_at & anti-RLS conflict).
 */
export async function startTutorVisit(
  visitId: string,
  payload: Partial<TutorVisitRecord>,
  client?: SupabaseClient
): Promise<StartVisitResult> {
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.rpc('start_tutor_visit', {
    p_visit_id: visitId,
    p_payload: payload,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Gagal memulai sesi kunjungan tutor.');
  }

  return data as StartVisitResult;
}

export interface AutoHonorOutcome {
  created: boolean;
  alreadyExists?: boolean;
  skipReason?: string;
  status?: 'approved' | 'pending';
  amount?: number | null;
  reason?: string;
  needsRate?: boolean;
  periodId?: string;
  periodMonth?: string;
}

export interface CompleteVisitResult {
  visitId: string;
  alreadyProcessed: boolean;
  sessionIncremented: boolean;
  honorEntry?: AutoHonorOutcome;
}

/**
 * Rule 3: Idempotent transactional completion of a tutor visit.
 * Guarantees completed_sessions is incremented at most once per visit.
 */
export async function completeTutorVisit(
  visitId: string,
  idempotencyKey: string,
  payload: Partial<TutorVisitRecord>,
  client?: SupabaseClient
): Promise<CompleteVisitResult> {
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.rpc('complete_tutor_visit', {
    p_visit_id: visitId,
    p_idempotency_key: idempotencyKey,
    p_payload: payload,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyelesaikan sesi kunjungan tutor.');
  }

  return data as CompleteVisitResult;
}

export interface CancelVisitResult {
  visitId: string;
  alreadyProcessed: boolean;
  status: string;
  honorPct?: number;
  sessionConsumed?: boolean;
  graceApplied: boolean;
  honorEntry?: AutoHonorOutcome;
}

/**
 * Pembatalan kunjungan secara idempoten di server, berikut evaluasi honor & kelonggaran.
 */
export async function cancelTutorVisit(
  params: {
    visitId: string;
    cancelKind: 'siswa' | 'tutor' | 'administratif' | 'no_show';
    idempotencyKey: string;
    note?: string;
    payload?: Partial<TutorVisitRecord>;
  },
  client?: SupabaseClient
): Promise<CancelVisitResult> {
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.rpc('cancel_tutor_visit', {
    p_visit_id: params.visitId,
    p_cancel_kind: params.cancelKind,
    p_idempotency_key: params.idempotencyKey,
    p_note: params.note ?? null,
    p_payload: params.payload ?? null,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Gagal membatalkan kunjungan.');
  }

  return data as CancelVisitResult;
}

export async function deleteTutorVisit(
  visitId: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.from('tutor_visits').delete().eq('id', visitId);

  if (error) {
    if (error.code === '23503' || /foreign key/i.test(error.message || '')) {
      throw new Error(
        'Kunjungan ini sudah memiliki catatan honor sehingga tidak dapat dihapus demi integritas laporan keuangan.'
      );
    }
    throw new Error(error.message);
  }
}
