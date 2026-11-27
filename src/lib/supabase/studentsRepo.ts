import type { SupabaseClient } from '@supabase/supabase-js';
import type { ManagedStudent, StudentCustomProfile, StudentQuizPass } from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured } from './client';
import {
  mapManagedStudentFromDb,
  mapManagedStudentToDb,
  mapStudentQuizPassFromDb,
} from './mappers';

export async function fetchManagedStudents(client?: SupabaseClient): Promise<ManagedStudent[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('managed_students')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapManagedStudentFromDb);
}

export async function saveManagedStudent(
  student: ManagedStudent,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const payload = mapManagedStudentToDb(student);
  payload.updated_at = new Date().toISOString();

  const { error } = await supabase
    .from('managed_students')
    .upsert(payload, { onConflict: 'id' });

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteManagedStudent(
  studentId: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase.from('managed_students').delete().eq('id', studentId);
  if (error) {
    throw new Error(error.message);
  }
  await supabase.from('tutor_assignments').delete().eq('student_id', studentId);
}

export async function updateStudentCustomProfile(
  studentId: string,
  profile: StudentCustomProfile,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const { error } = await supabase
    .from('managed_students')
    .update({
      custom_profile: { ...profile, updatedAt: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    })
    .eq('id', studentId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchStudentQuizPasses(
  studentId: string,
  client?: SupabaseClient
): Promise<StudentQuizPass[]> {
  if (!studentId || (!client && !isSupabaseConfigured())) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('student_quiz_passes')
    .select('*')
    .eq('student_id', studentId)
    .order('passed_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapStudentQuizPassFromDb);
}

export async function recordStudentQuizPass(
  studentId: string,
  quizId: string,
  score: number,
  client?: SupabaseClient
): Promise<boolean> {
  if (!studentId || !quizId || score < 70) return false;
  const supabase = client || getSupabaseClient();

  const { error } = await supabase.from('student_quiz_passes').upsert(
    {
      student_id: studentId,
      quiz_id: quizId,
      score: Math.round(score),
      xp_awarded: 50,
      passed_at: new Date().toISOString(),
    },
    { onConflict: 'student_id,quiz_id', ignoreDuplicates: true }
  );

  if (error) {
    throw new Error(error.message);
  }
  return true;
}
