import type { SupabaseClient } from '@supabase/supabase-js';
import type { CanonicalMaterialStatus, LearningMaterial } from '../../types/database';
import { getSupabaseClient, isSupabaseConfigured } from './client';
import { mapLearningMaterialFromDb, normalizeMaterialStatus } from './mappers';

export const LEARNING_MATERIALS_BUCKET = 'learning-materials';
export const MAX_MATERIAL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function fetchLearningMaterials(
  client?: SupabaseClient
): Promise<LearningMaterial[]> {
  if (!client && !isSupabaseConfigured()) return [];
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('learning_materials')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map(mapLearningMaterialFromDb);
}

export async function uploadMaterialFile(
  file: File,
  uploaderUserId: string,
  client?: SupabaseClient
): Promise<{ storagePath: string; fileName: string; fileSize: string }> {
  if (file.size > MAX_MATERIAL_FILE_BYTES) {
    throw new Error('Ukuran file maksimal 10 MB.');
  }

  const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg'];
  if (file.type && !allowedTypes.includes(file.type)) {
    throw new Error('Format file harus PDF, PNG, atau JPG.');
  }

  const supabase = client || getSupabaseClient();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const storagePath = `tutor/${uploaderUserId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .upload(storagePath, file, { upsert: false });

  if (error) {
    throw new Error(error.message);
  }

  const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
  return {
    storagePath,
    fileName: file.name,
    fileSize: `${sizeMb} MB`,
  };
}

export async function getMaterialSignedUrl(
  storagePath: string,
  expiresInSeconds = 3600,
  client?: SupabaseClient
): Promise<string | null> {
  if (!storagePath) return null;
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function createLearningMaterial(
  input: {
    type: LearningMaterial['type'];
    title: string;
    level: string;
    subject: string;
    category?: LearningMaterial['category'];
    description: string;
    curriculum?: string;
    uploadedBy: string;
    uploaderUserId?: string;
    uploaderRole: 'tutor' | 'admin';
    storagePath?: string;
    fileUrl?: string;
    driveUrl?: string;
    fileName?: string;
    fileSize?: string;
  },
  client?: SupabaseClient
): Promise<LearningMaterial> {
  const supabase = client || getSupabaseClient();
  const now = new Date().toISOString();
  const id = `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const status: CanonicalMaterialStatus =
    input.uploaderRole === 'admin' ? 'disetujui' : 'menunggu_review';

  const dbRow = {
    id,
    type: input.type,
    title: input.title,
    level: input.level,
    subject: input.subject,
    category: input.category ?? null,
    description: input.description,
    curriculum: input.curriculum ?? null,
    uploaded_by: input.uploadedBy,
    uploader_user_id: input.uploaderUserId ?? null,
    uploader_role: input.uploaderRole,
    status,
    storage_path: input.storagePath ?? null,
    file_url: input.fileUrl ?? null,
    drive_url: input.driveUrl ?? null,
    file_name: input.fileName ?? null,
    file_size: input.fileSize ?? null,
    reviewed_by: input.uploaderRole === 'admin' ? input.uploadedBy : null,
    reviewed_at: input.uploaderRole === 'admin' ? now : null,
    created_at: now,
    updated_at: now,
  };

  const { error } = await supabase.from('learning_materials').insert(dbRow);
  if (error) {
    throw new Error(error.message);
  }

  return mapLearningMaterialFromDb(dbRow);
}

export async function reviewLearningMaterial(
  id: string,
  decision: 'disetujui' | 'ditolak' | 'published' | 'rejected',
  reviewerName: string,
  rejectionReason?: string,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const status = normalizeMaterialStatus(decision);
  const now = new Date().toISOString();

  const { error } = await supabase
    .from('learning_materials')
    .update({
      status,
      rejection_reason: status === 'ditolak' ? rejectionReason || 'Perlu revisi konten' : null,
      reviewed_by: reviewerName,
      reviewed_at: now,
      updated_at: now,
    })
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }
}
