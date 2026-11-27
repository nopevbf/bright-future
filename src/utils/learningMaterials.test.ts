import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { LearningMaterial } from './learningMaterials';

const memoryStore: LearningMaterial[] = [];

vi.mock('../lib/supabase/materialsRepo', () => ({
  fetchLearningMaterials: vi.fn(async () => [...memoryStore]),
  createLearningMaterial: vi.fn(async (payload: any) => {
    const created: LearningMaterial = {
      id: `MAT-${memoryStore.length + 1}`,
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
      status: 'menunggu_review',
      storagePath: payload.storagePath,
      fileUrl: payload.fileUrl,
      driveUrl: payload.driveUrl,
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memoryStore.push(created);
    return created;
  }),
  reviewLearningMaterial: vi.fn(
    async (id: string, status: 'disetujui' | 'ditolak', reviewedBy: string, reason?: string) => {
      const target = memoryStore.find((m) => m.id === id);
      if (target) {
        target.status = status;
        target.reviewedBy = reviewedBy;
        target.rejectionReason = status === 'ditolak' ? reason : undefined;
      }
    }
  ),
  uploadMaterialFile: vi.fn(async () => ({ storagePath: 'modul/test.pdf' })),
  getMaterialSignedUrl: vi.fn(async () => 'https://example.supabase.co/signed'),
}));

import {
  saveLearningMaterial,
  fetchLearningMaterials,
  approveLearningMaterial,
  rejectLearningMaterial,
  filterPublishedMaterials,
  filterTutorMaterials,
} from './learningMaterials';

describe('Learning Materials & Review Lifecycle (SQA-ISTQB & TDD)', () => {
  beforeEach(() => {
    memoryStore.length = 0;
    vi.clearAllMocks();
  });

  it('TC-MAT-REV-001: newly created material starts with canonical status menunggu_review', async () => {
    const newMaterial = await saveLearningMaterial({
      type: 'modul',
      title: 'Modul Ekosistem Alami & Buatan',
      level: 'SD Kelas 5',
      subject: 'IPAS',
      description: 'Panduan belajar rantai makanan',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });

    expect(newMaterial.id).toBeDefined();
    expect(newMaterial.status).toBe('menunggu_review');
    expect(newMaterial.type).toBe('modul');
    expect(newMaterial.rejectionReason).toBeUndefined();

    const stored = await fetchLearningMaterials();
    expect(stored.some((m) => m.id === newMaterial.id)).toBe(true);
  });

  it('TC-MAT-SPLIT-001: supports lembar_kerja type with menunggu_review status', async () => {
    const lkpd = await saveLearningMaterial({
      type: 'lembar_kerja',
      title: 'LKPD Rumus Pythagoras Kontekstual',
      level: 'SMP Kelas 8',
      subject: 'Matematika',
      description: 'Latihan mandiri 10 soal HOTS',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });

    expect(lkpd.type).toBe('lembar_kerja');
    expect(lkpd.status).toBe('menunggu_review');
  });

  it('TC-MAT-APPROVE-001: approving material sets status to disetujui and makes it universal', async () => {
    const item = await saveLearningMaterial({
      type: 'modul',
      title: 'Modul Fotosintesis Universal',
      level: 'SD Kelas 4',
      subject: 'IPAS',
      description: 'Eksperimen Ingenhousz',
      uploadedBy: 'Kak Budi, S.Pd.',
      uploaderRole: 'tutor',
    });

    await approveLearningMaterial(item.id, 'Super Admin');
    const stored = await fetchLearningMaterials();
    const updated = stored.find((m) => m.id === item.id);
    expect(updated?.status).toBe('disetujui');
    expect(updated?.reviewedBy).toBe('Super Admin');
    expect(updated?.rejectionReason).toBeUndefined();

    const universalList = filterPublishedMaterials(stored);
    expect(universalList.some((m) => m.id === item.id)).toBe(true);
  });

  it('TC-MAT-REJECT-001: rejecting material sets status to ditolak and stores rejection reason', async () => {
    const item = await saveLearningMaterial({
      type: 'lembar_kerja',
      title: 'LKPD Bilangan Bulat',
      level: 'SMP Kelas 7',
      subject: 'Matematika',
      description: 'Latihan soal garis bilangan',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });

    await rejectLearningMaterial(
      item.id,
      'Kunci jawaban soal no 4 belum disertakan pada lampiran.',
      'Super Admin'
    );

    const stored = await fetchLearningMaterials();
    const rejected = stored.find((m) => m.id === item.id);
    expect(rejected?.status).toBe('ditolak');
    expect(rejected?.rejectionReason).toBe(
      'Kunci jawaban soal no 4 belum disertakan pada lampiran.'
    );
    expect(rejected?.reviewedBy).toBe('Super Admin');
  });

  it('TC-MAT-FILTER-001: partitions materials correctly between universal disetujui and tutor uploads', async () => {
    const m1 = await saveLearningMaterial({
      type: 'modul',
      title: 'Modul Disetujui',
      level: 'SD',
      subject: 'Matematika',
      description: 'Desc',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });
    await approveLearningMaterial(m1.id, 'Super Admin');

    await saveLearningMaterial({
      type: 'lembar_kerja',
      title: 'LKPD Draft Tutor',
      level: 'SD',
      subject: 'IPA',
      description: 'Desc 2',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });

    const all = await fetchLearningMaterials();
    const published = filterPublishedMaterials(all);
    const tutorMaterials = filterTutorMaterials(all, 'Kak Anindya, S.Pd.');

    expect(published).toHaveLength(1);
    expect(published[0].status).toBe('disetujui');
    expect(tutorMaterials).toHaveLength(2);
  });
});
