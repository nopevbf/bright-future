import type { SupabaseClient } from '@supabase/supabase-js';
import type { TutorRegistrationData } from '../../types';
import type {
  ActiveTutorRecord,
  ManagedStudent,
  TutorAssignmentRecord,
  TutorRegistrationRecord,
} from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured, subscribeTableChanges } from './client';
import {
  mapActiveTutorFromDb,
  mapActiveTutorToDb,
  mapManagedStudentToDb,
  mapTutorAssignmentFromDb,
  mapTutorRegistrationFromDb,
  normalizeIndonesianPhone,
} from './mappers';

export async function fetchActiveTutors(client?: SupabaseClient): Promise<ActiveTutorRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('active_tutors')
    .select('*')
    .order('name', { ascending: true });

  if (error || !data) return [];
  return data.map(mapActiveTutorFromDb);
}

export async function saveActiveTutors(
  tutors: ActiveTutorRecord[],
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  if (!tutors.length) return;
  const rows = tutors.map(mapActiveTutorToDb);
  const { error } = await supabase.from('active_tutors').upsert(rows, { onConflict: 'id' });
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteActiveTutor(
  tutorNameOrId: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const clean = tutorNameOrId.trim();
  const { error } = await supabase
    .from('active_tutors')
    .delete()
    .or(`id.eq.${clean},name.ilike.${clean}`);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchTutorRegistrations(
  client?: SupabaseClient
): Promise<TutorRegistrationRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('tutor_registrations')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapTutorRegistrationFromDb);
}

export async function saveTutorRegistration(
  data: TutorRegistrationData,
  client?: SupabaseClient
): Promise<string> {
  const supabase = client || getSupabaseClient();
  const docId = `TUTOR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const { error } = await supabase.from('tutor_registrations').insert({
    id: docId,
    full_name: data.fullName,
    whatsapp: data.whatsapp,
    whatsapp_normalized: normalizeIndonesianPhone(data.whatsapp),
    education: data.education,
    subjects: data.subjects,
    district: data.district,
    experience_notes: data.experienceNotes || '',
    status: 'pending_review',
    created_at: data.submittedAt || new Date().toISOString(),
  });

  if (error) {
    throw new Error(error.message);
  }
  return docId;
}

/**
 * Selective Realtime for Admin Tutor Verification queue.
 */
export function subscribeTutorRegistrations(
  onUpdate: (items: TutorRegistrationRecord[]) => void,
  onError?: (err: unknown) => void,
  client?: SupabaseClient
): () => void {
  return subscribeTableChanges(
    'tutor_registrations',
    fetchTutorRegistrations,
    onUpdate,
    onError,
    client
  );
}

export async function updateTutorRegistrationStatus(
  id: string,
  status: TutorRegistrationRecord['status'],
  adminNotes?: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const patch: Record<string, any> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (adminNotes !== undefined) {
    patch.admin_notes = adminNotes;
  }

  const { error } = await supabase.from('tutor_registrations').update(patch).eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteTutorRegistration(id: string, client?: SupabaseClient): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.from('tutor_registrations').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchTutorAssignments(
  client?: SupabaseClient
): Promise<TutorAssignmentRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('tutor_assignments')
    .select('*')
    .order('assigned_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapTutorAssignmentFromDb);
}

export async function saveTutorAssignmentAtomic(
  assignment: TutorAssignmentRecord,
  managedStudentData?: ManagedStudent,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.rpc('assign_tutor_atomic', {
    assignment: {
      id: assignment.id || assignment.studentId,
      studentId: assignment.studentId,
      studentName: assignment.studentName,
      tutorId: assignment.tutorId,
      tutorName: assignment.tutorName,
      tutorPhone: assignment.tutorPhone,
      district: assignment.district,
      level: assignment.level,
      grade: assignment.grade,
      address: assignment.address,
      parentName: assignment.parentName,
      whatsapp: assignment.whatsapp,
      subjects: assignment.subjects || [],
      schedule: assignment.schedule || [],
      matchScore: assignment.matchScore,
      status: assignment.status,
      assignedAt: assignment.assignedAt,
      notes: assignment.notes,
    },
    managed_student: managedStudentData
      ? {
          ...managedStudentData,
          ...(mapManagedStudentToDb(managedStudentData) ? {} : {}),
        }
      : null,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteTutorAssignment(
  studentId: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase
    .from('tutor_assignments')
    .delete()
    .eq('student_id', studentId);

  if (error) {
    throw new Error(error.message);
  }
}
