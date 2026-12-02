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

export async function fetchActiveTutors(
  client?: SupabaseClient,
  includeInactive = false
): Promise<ActiveTutorRecord[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('active_tutors')
    .select('*')
    .order('name', { ascending: true });

  if (error || !data) return [];
  const mapped = data.map(mapActiveTutorFromDb);
  return includeInactive
    ? mapped
    : mapped.filter((t) => (t.status || '').trim().toLowerCase() !== 'nonaktif');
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

function isForeignKeyConstraintError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '23503' || /foreign key/i.test(error.message || '');
}

async function archiveTutorByColumn(
  supabase: SupabaseClient,
  column: 'id' | 'name',
  value: string
): Promise<void> {
  const query = supabase.from('active_tutors').update({
    status: 'Nonaktif',
    load_label: '0 Siswa Aktif',
    updated_at: new Date().toISOString(),
  });
  const { error } =
    column === 'id' ? await query.eq('id', value) : await query.ilike('name', value);
  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteActiveTutor(
  tutor: string | { id?: string; name?: string },
  client?: SupabaseClient
): Promise<{ mode: 'deleted' | 'archived' }> {
  const supabase = client || getSupabaseClient();
  const cleanId = (typeof tutor === 'string' ? tutor : tutor.id || '').trim();
  const cleanName = (typeof tutor === 'string' ? tutor : tutor.name || '').trim();

  if (!cleanId && !cleanName) {
    return { mode: 'deleted' };
  }

  // Jangan gunakan .or() mentah karena nama tutor berkoma (mis. "Kak Anindya, S.Pd.") merusak parser PostgREST.
  if (typeof tutor === 'string') {
    const { data, error } = await supabase
      .from('active_tutors')
      .delete()
      .eq('id', cleanId)
      .select('id');

    if (error) {
      if (isForeignKeyConstraintError(error)) {
        await archiveTutorByColumn(supabase, 'id', cleanId);
        return { mode: 'archived' };
      }
      throw new Error(error.message);
    }

    if (!data || data.length === 0) {
      const { error: nameErr } = await supabase
        .from('active_tutors')
        .delete()
        .ilike('name', cleanName);

      if (nameErr) {
        if (isForeignKeyConstraintError(nameErr)) {
          await archiveTutorByColumn(supabase, 'name', cleanName);
          return { mode: 'archived' };
        }
        throw new Error(nameErr.message);
      }
    }

    return { mode: 'deleted' };
  }

  const targetCol: 'id' | 'name' = cleanId ? 'id' : 'name';
  const targetVal = cleanId || cleanName;
  const deleteQuery = supabase.from('active_tutors').delete();
  const { error } =
    targetCol === 'id'
      ? await deleteQuery.eq('id', targetVal)
      : await deleteQuery.ilike('name', targetVal);

  if (error) {
    if (isForeignKeyConstraintError(error)) {
      await archiveTutorByColumn(supabase, targetCol, targetVal);
      return { mode: 'archived' };
    }
    throw new Error(error.message);
  }

  return { mode: 'deleted' };
}

export async function deleteTutorRegistrationsByIdOrName(
  id?: string,
  fullName?: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const cleanId = (id || '').trim();
  const cleanName = (fullName || '').trim();

  if (cleanId) {
    const { error } = await supabase.from('tutor_registrations').delete().eq('id', cleanId);
    if (error) {
      throw new Error(error.message);
    }
  }

  if (cleanName) {
    const { error } = await supabase
      .from('tutor_registrations')
      .delete()
      .ilike('full_name', cleanName);
    if (error) {
      throw new Error(error.message);
    }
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
