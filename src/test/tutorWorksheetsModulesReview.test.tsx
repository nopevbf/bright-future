import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TutorWorksheetsModules } from '../components/tutor/TutorWorksheetsModules';
import { ModuleReviewSubTab } from '../components/admin/ModuleReviewSubTab';
import * as materialsModule from '../utils/learningMaterials';
import type { LearningMaterial } from '../types/database';

describe('Tutor Worksheets & Modules Universal Review Flow (SQA-ISTQB & TDD)', () => {
  const store: LearningMaterial[] = [];

  beforeEach(() => {
    store.length = 0;
    vi.restoreAllMocks();
    vi.spyOn(materialsModule, 'fetchLearningMaterials').mockImplementation(async () => [...store]);
    vi.spyOn(materialsModule, 'subscribeToLearningMaterials').mockImplementation((onUpdate) => {
      onUpdate([...store]);
      return () => {};
    });
    vi.spyOn(materialsModule, 'saveLearningMaterial').mockImplementation(async (payload: any) => {
      const created: LearningMaterial = {
        id: `MAT-${store.length + 1}`,
        type: payload.type,
        title: payload.title,
        level: payload.level,
        subject: payload.subject,
        category: payload.category,
        description: payload.description,
        curriculum: payload.curriculum,
        uploadedBy: payload.uploadedBy,
        uploaderRole: payload.uploaderRole,
        status: 'menunggu_review',
        fileName: payload.fileName,
        driveUrl: payload.driveUrl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.push(created);
      return created;
    });
    vi.spyOn(materialsModule, 'rejectLearningMaterial').mockImplementation(
      async (id, reason, reviewerName) => {
        const target = store.find((m) => m.id === id);
        if (target) {
          target.status = 'ditolak';
          target.rejectionReason = reason;
          target.reviewedBy = reviewerName || 'Super Admin';
        }
      }
    );
  });

  it('TC-MAT-TUT-001: allows tutor to filter by type (Modul vs Lembar Kerja)', async () => {
    render(
      <TutorWorksheetsModules
        tutorName="Kak Anindya, S.Pd."
        assignedStudents={[]}
        visits={[]}
      />
    );

    expect(screen.getByRole('button', { name: /Modul Ajar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lembar Kerja/i })).toBeInTheDocument();
  });

  it('TC-MAT-TUT-002: uploading new material lets tutor choose type and saves with menunggu_review', async () => {
    render(
      <TutorWorksheetsModules
        tutorName="Kak Anindya, S.Pd."
        assignedStudents={[]}
        visits={[]}
      />
    );

    const uploadBtn = screen.getByRole('button', { name: /Upload Materi\/LKPD Baru/i });
    fireEvent.click(uploadBtn);

    const titleInput = screen.getByPlaceholderText(/Contoh: LKPD Matematika/i);
    fireEvent.change(titleInput, { target: { value: 'Modul Magnet & Listrik Tematik' } });

    const modulTypeBtns = screen.getAllByRole('button', { name: /Modul Ajar \(Universal\)/i });
    fireEvent.click(modulTypeBtns[modulTypeBtns.length - 1]);

    const submitBtn = screen.getByRole('button', { name: /Unggah Berkas/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(materialsModule.saveLearningMaterial).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'modul',
          title: 'Modul Magnet & Listrik Tematik',
          uploadedBy: 'Kak Anindya, S.Pd.',
        })
      );
    });
  });

  it('TC-MAT-REV-FULL: admin rejects with reason; tutor sees reason on card and can revise', async () => {
    const item = await materialsModule.saveLearningMaterial({
      type: 'lembar_kerja',
      title: 'LKPD Rotasi Bumi HOTS',
      level: 'SD Kelas 5',
      subject: 'IPAS',
      description: 'Latihan soal mandiri',
      uploadedBy: 'Kak Anindya, S.Pd.',
      uploaderRole: 'tutor',
    });

    const { unmount: unmountAdmin } = render(<ModuleReviewSubTab adminName="Super Admin" />);

    const rejectButtons = await screen.findAllByTestId('btn-reject-material');
    fireEvent.click(rejectButtons[0]);

    const reasonInput = screen.getByPlaceholderText(/Contoh: Kunci jawaban/i);
    fireEvent.change(reasonInput, {
      target: { value: 'Kunci jawaban soal nomor 3 belum dicantumkan.' },
    });

    const confirmRejectBtn = screen.getByRole('button', { name: /Kirim Penolakan/i });
    fireEvent.click(confirmRejectBtn);

    await waitFor(async () => {
      const list = await materialsModule.fetchLearningMaterials();
      const stored = list.find((m) => m.id === item.id);
      expect(stored?.status).toBe('ditolak');
      expect(stored?.rejectionReason).toBe('Kunci jawaban soal nomor 3 belum dicantumkan.');
    });

    unmountAdmin();

    render(
      <TutorWorksheetsModules
        tutorName="Kak Anindya, S.Pd."
        assignedStudents={[]}
        visits={[]}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Kunci jawaban soal nomor 3 belum dicantumkan/i)
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole('button', { name: /Revisi & Unggah Ulang/i }).length
      ).toBeGreaterThanOrEqual(1);
    });
  });
});
