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

export interface CompleteVisitResult {
  visitId: string;
  alreadyProcessed: boolean;
  sessionIncremented: boolean;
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
