import type { SupabaseClient } from '@supabase/supabase-js';
import type { SubmittedRegistration } from '../../types';
import type {
  PaymentStatus,
  PublicCheckoutResult,
  RegistrationRecord,
} from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured, subscribeTableChanges } from './client';
import { mapRegistrationFromDb, mapRegistrationToDb } from './mappers';

export async function checkWhatsappRegistered(
  phone: string,
  client?: SupabaseClient
): Promise<{ isDuplicate: boolean }> {
  if (!client && !isSupabaseConfigured()) {
    return { isDuplicate: false };
  }
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.rpc('check_whatsapp_registered', {
    p_phone: phone,
  });
  if (error || !data) {
    return { isDuplicate: false };
  }
  return { isDuplicate: Boolean((data as any).isDuplicate) };
}

export async function createPublicRegistration(
  registration: SubmittedRegistration & {
    appliedDiscount?: number;
    totalSessions?: number;
    paymentMethod?: 'midtrans' | 'manual_transfer';
  },
  client?: SupabaseClient
): Promise<PublicCheckoutResult> {
  const supabase = client || getSupabaseClient();
  const totalSessions =
    registration.totalSessions ||
    Math.max(1, (registration.selectedSchedule?.length || 1) * 4);

  const payload = {
    studentId: registration.studentId,
    studentName: registration.studentName,
    level: registration.level || 'sd',
    parentName: registration.parentName,
    whatsapp: registration.whatsapp,
    homeAddress: registration.homeAddress,
    addressNotes: registration.addressNotes,
    selectedSchedule: registration.selectedSchedule || [],
    specialNotes: registration.specialNotes,
    hasSiblingDiscount: Boolean(registration.hasSiblingDiscount),
    totalSessions,
    totalAmount: registration.totalAmount,
    appliedDiscount: registration.appliedDiscount || 0,
    invoiceNumber: registration.invoiceNumber,
    paymentMethod: registration.paymentMethod || 'midtrans',
  };

  const { data, error } = await supabase.rpc('create_public_registration', { payload });
  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan pendaftaran ke database.');
  }
  return data as PublicCheckoutResult;
}

export async function fetchRegistrations(
  client?: SupabaseClient
): Promise<RegistrationRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('registrations')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapRegistrationFromDb);
}

/**
 * Selective Realtime subscription for authenticated dashboards (Admin & Parent).
 */
export function subscribeRegistrations(
  onUpdate: (items: RegistrationRecord[]) => void,
  onError?: (error: unknown) => void,
  client?: SupabaseClient
): () => void {
  return subscribeTableChanges('registrations', fetchRegistrations, onUpdate, onError, client);
}

export async function updateRegistrationStatus(
  studentId: string,
  updates: Partial<{
    paymentStatus: PaymentStatus;
    assignedTutorId: string;
    assignedTutor: string;
    assignedAt: string;
  }>,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const dbPatch = mapRegistrationToDb({
    paymentStatus: updates.paymentStatus,
    assignedTutorId: updates.assignedTutorId,
    assignedTutor: updates.assignedTutor,
    assignedAt: updates.assignedAt,
  });
  dbPatch.updated_at = new Date().toISOString();

  const { error } = await supabase
    .from('registrations')
    .update(dbPatch)
    .eq('student_id', studentId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteRegistration(
  studentId: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase
    .from('registrations')
    .delete()
    .eq('student_id', studentId);

  if (error) {
    throw new Error(error.message);
  }
}
