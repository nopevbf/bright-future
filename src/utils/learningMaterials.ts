import type { LearningMaterial, MaterialType, CanonicalMaterialStatus } from '../types/database';
import {
  fetchLearningMaterials as fetchFromSupabase,
  createLearningMaterial,
  reviewLearningMaterial,
  uploadMaterialFile,
  getMaterialSignedUrl,
} from '../lib/supabase/materialsRepo';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase/client';
import { normalizeMaterialStatus } from '../lib/supabase/mappers';

export type { LearningMaterial, MaterialType };
export type MaterialStatus = CanonicalMaterialStatus | 'under_review' | 'published' | 'rejected';

export const GOOGLE_DRIVE_SHARED_FOLDER_URL =
  'https://drive.google.com/drive/folders/1_BrightFuture_Shared_Materials_Magelang?usp=sharing';

export { uploadMaterialFile, getMaterialSignedUrl };

export async function fetchLearningMaterials(): Promise<LearningMaterial[]> {
  return fetchFromSupabase();
}

export function subscribeToLearningMaterials(
  onUpdate: (materials: LearningMaterial[]) => void,
  onError?: (error: unknown) => void
): () => void {
  let active = true;
  void fetchFromSupabase()
    .then((items) => {
      if (active) onUpdate(items);
    })
    .catch((err) => {
      if (onError) onError(err);
    });
  return () => {
    active = false;
  };
}

export async function saveLearningMaterial(
  payload: Omit<LearningMaterial, 'id' | 'status' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    status?: MaterialStatus;
  }
): Promise<LearningMaterial> {
  return createLearningMaterial({
    type: payload.type,
    title: payload.title,
    level: payload.level,
    subject: payload.subject,
    category: payload.category,
    description: payload.description,
    curriculum: payload.curriculum,
    uploadedBy: payload.uploadedBy,
    uploaderUserId: payload.uploaderUserId,
    uploaderRole: payload.uploaderRole,
    storagePath: payload.storagePath,
    fileUrl: payload.fileUrl,
    driveUrl: payload.driveUrl,
    fileName: payload.fileName,
    fileSize: payload.fileSize,
  });
}

export async function approveLearningMaterial(
  id: string,
  reviewerName = 'Super Admin'
): Promise<void> {
  await reviewLearningMaterial(id, 'disetujui', reviewerName);
}

export async function rejectLearningMaterial(
  id: string,
  reason: string,
  reviewerName = 'Super Admin'
): Promise<void> {
  await reviewLearningMaterial(id, 'ditolak', reviewerName, reason);
}

export async function resubmitLearningMaterial(
  id: string,
  updates: Partial<LearningMaterial>
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = getSupabaseClient();
  const patch: Record<string, any> = {
    status: 'menunggu_review',
    rejection_reason: null,
    updated_at: new Date().toISOString(),
  };
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.fileName !== undefined) patch.file_name = updates.fileName;
  if (updates.driveUrl !== undefined) patch.drive_url = updates.driveUrl;
  if (updates.storagePath !== undefined) patch.storage_path = updates.storagePath;

  const { error } = await supabase
    .from('learning_materials')
    .update(patch)
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }
}

export function filterPublishedMaterials(materials: LearningMaterial[]): LearningMaterial[] {
  return materials.filter((m) => normalizeMaterialStatus(m.status) === 'disetujui');
}

export function filterTutorMaterials(
  materials: LearningMaterial[],
  tutorName: string
): LearningMaterial[] {
  const clean = (tutorName || '').toLowerCase();
  return materials.filter(
    (m) =>
      normalizeMaterialStatus(m.status) === 'disetujui' ||
      (m.uploadedBy && clean && m.uploadedBy.toLowerCase().includes(clean))
  );
}
