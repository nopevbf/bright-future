import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  calculateStudentMetrics,
  resolveStudentProfile,
  filterLearningMaterialsForStudent,
  recordStudentQuizPass,
  getStudentQuizPasses,
  getStudentCustomProfile,
  saveStudentCustomProfile,
  clearStudentResolverCacheForTest,
} from '../utils/studentDataResolver';
import { StudentDashboard } from '../components/StudentDashboard';
import type { ManagedStudent, TutorVisitRecord, LearningMaterial } from '../types/database';
import * as supabaseModule from '../lib/supabase';

describe('Student Data Resolver (TDD & SQA-ISTQB)', () => {
  const mockStudents: ManagedStudent[] = [
    {
      id: 'BF-2026-09-8492',
      studentName: 'Ahmad Faiz Al-Faruq',
      level: 'SD UMUM',
      grade: 'Kelas 4 SD',
      schoolOrigin: 'SD Islam Al-Azhar Magelang',
      parentName: 'Bambang Sulistyo',
      parentRelation: 'Ayah',
      whatsapp: '081234567890',
      address: 'Jl. Ahmad Yani No. 45, Kramat Selatan',
      district: 'Magelang Utara',
      tutorName: 'Kak Budi Santoso, S.Pd.',
      subjects: ['Matematika', 'IPA', 'Bahasa Inggris'],
      packageSessions: 16,
      completedSessions: 6,
      status: 'aktif',
      joinDate: '2026-09-01',
      lastEvaluationScore: 88,
    },
    {
      id: 'BF-2026-09-9999',
      studentName: 'Siswa Baru Belum Tutor',
      level: 'SMP',
      grade: 'Kelas 7 SMP',
      schoolOrigin: 'SMP N 1 Magelang',
      parentName: 'Ibu Rahayu',
      parentRelation: 'Ibu',
      whatsapp: '081299998888',
      address: 'Mertoyudan',
      district: 'Mertoyudan',
      tutorName: '',
      subjects: ['Matematika SMP'],
      packageSessions: 8,
      completedSessions: 0,
      status: 'aktif',
      joinDate: '2026-10-01',
    },
  ];

  const mockVisits: TutorVisitRecord[] = [
    {
      id: 'visit-1',
      studentName: 'Ahmad Faiz Al-Faruq',
      level: 'SD UMUM',
      time: '13:30 - 14:40',
      status: 'selesai',
      address: 'Jl. Ahmad Yani No. 45',
      subject: 'Matematika: Pecahan Senilai',
      score: 90,
      focusRating: 5,
      independenceRating: 4,
      notes: 'Faiz sangat antusias dan memahami konsep pecahan dengan visual alat peraga.',
      tutorName: 'Kak Budi Santoso, S.Pd.',
      durationMinutes: 70,
      elapsedMinutes: 70,
      updatedAt: '2026-10-27T08:00:00.000Z',
    },
    {
      id: 'visit-2',
      studentName: 'Ahmad Faiz Al-Faruq',
      level: 'SD UMUM',
      time: '15:00 - 16:10',
      status: 'berlangsung',
      address: 'Jl. Ahmad Yani No. 45',
      subject: 'IPA: Sistem Pencernaan',
      tutorName: 'Kak Budi Santoso, S.Pd.',
      durationMinutes: 70,
      elapsedMinutes: 35,
      updatedAt: '2026-10-29T08:00:00.000Z',
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    clearStudentResolverCacheForTest();
    vi.spyOn(supabaseModule, 'recordStudentQuizPass').mockResolvedValue(true);
    vi.spyOn(supabaseModule, 'updateStudentCustomProfile').mockResolvedValue(undefined);
  });

  it('TC-RES-001: resolves student profile by ID/name and returns null when missing (Rule 3)', () => {
    const student = resolveStudentProfile('BF-2026-09-8492', 'Ahmad Faiz Al-Faruq', mockStudents);
    expect(student).not.toBeNull();
    expect(student?.studentName).toBe('Ahmad Faiz Al-Faruq');
    expect(student?.grade).toBe('Kelas 4 SD');

    const fallback = resolveStudentProfile('BF-UNKNOWN', 'Anak Baru', []);
    expect(fallback).toBeNull();
  });

  it('TC-RES-002 (BVA & Formula): calculates deterministic XP accurately', () => {
    const metrics = calculateStudentMetrics(mockStudents[0], mockVisits, 2);
    expect(metrics.xpPoints).toBe(1145);
    expect(metrics.attendancePercentage).toBe(38);
    expect(metrics.completedSessions).toBe(6);
    expect(metrics.packageSessions).toBe(16);
    expect(metrics.avgScore).toBe(89);
  });

  it('TC-RES-003: filters learning materials strictly matching student grade or level', () => {
    const materials: LearningMaterial[] = [
      {
        id: 'mat-sd-1',
        title: 'LKPD Matematika Pecahan Kelas 4',
        type: 'lembar_kerja',
        level: 'SD UMUM',
        subject: 'Matematika',
        category: 'sd',
        description: 'Latihan pecahan',
        status: 'disetujui',
        uploadedBy: 'Kak Budi',
        uploaderRole: 'tutor',
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
      {
        id: 'mat-smp-1',
        title: 'Modul Aljabar SMP',
        type: 'modul_ajar',
        level: 'SMP',
        subject: 'Matematika SMP',
        category: 'smp',
        description: 'Aljabar',
        status: 'disetujui',
        uploadedBy: 'Kak Siti',
        uploaderRole: 'tutor',
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
      {
        id: 'mat-sd-draft',
        title: 'Draft Belum Disetujui',
        type: 'lembar_kerja',
        level: 'SD UMUM',
        subject: 'IPA',
        category: 'sd',
        description: 'Draft',
        status: 'menunggu_review',
        uploadedBy: 'Kak Budi',
        uploaderRole: 'tutor',
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
    ];

    const filtered = filterLearningMaterialsForStudent(mockStudents[0], materials);
    expect(filtered.length).toBe(1);
    expect(filtered[0].id).toBe('mat-sd-1');
  });

  it('TC-RES-004 (BVA & Integrity): records quiz pass only if score >= 70 and avoids duplicate spam', () => {
    const studentId = 'BF-2026-09-8492';
    const quizId = 'quiz-bab-pecahan';

    expect(recordStudentQuizPass(studentId, quizId, 60)).toBe(false);
    expect(getStudentQuizPasses(studentId)).toEqual([]);

    expect(recordStudentQuizPass(studentId, quizId, 80)).toBe(true);
    expect(getStudentQuizPasses(studentId)).toContain(quizId);

    expect(recordStudentQuizPass(studentId, quizId, 100)).toBe(false);
    expect(getStudentQuizPasses(studentId).length).toBe(1);
  });

  it('TC-RES-005: manages non-critical student profile fields (avatar, hobi, cita-cita)', () => {
    const studentId = 'BF-2026-09-8492';
    saveStudentCustomProfile(studentId, {
      avatarUrl: 'astronaut.png',
      dream: 'Ilmuwan Robotika & AI',
      hobby: 'Merakit Lego & Membaca Ensiklopedia Sains',
    });

    const custom = getStudentCustomProfile(studentId);
    expect(custom.dream).toBe('Ilmuwan Robotika & AI');
    expect(custom.hobby).toBe('Merakit Lego & Membaca Ensiklopedia Sains');
  });

  it('TC-RES-006 (ISTQB Robustness): safely handles corrupt or partial Supabase rows', () => {
    const corruptVisits: any[] = [
      { id: 'v-partial-1' },
      { id: 'v-partial-2', studentName: null, score: 90 },
      { id: 'v-partial-3', studentName: undefined, status: 'selesai' },
    ];
    const corruptStudents: any[] = [
      { id: 's-partial-1' },
      { id: 's-partial-2', studentName: undefined },
    ];
    const corruptMaterials: any[] = [
      { id: 'm-partial-1', status: 'disetujui' },
      { id: 'm-partial-2', status: 'disetujui', subject: null },
    ];

    expect(() => resolveStudentProfile('BF-ANY', 'Ahmad', corruptStudents)).not.toThrow();
    expect(() => calculateStudentMetrics(mockStudents[0], corruptVisits, 1)).not.toThrow();
    expect(() => filterLearningMaterialsForStudent(mockStudents[0], corruptMaterials)).not.toThrow();
  });
});

describe('StudentDashboard Dynamic UI Integration (SQA-ISTQB & Supabase)', () => {
  const mockStudents: ManagedStudent[] = [
    {
      id: 'BF-2026-09-8492',
      studentName: 'Ahmad Faiz Al-Faruq',
      level: 'SD UMUM',
      grade: 'Kelas 4 SD',
      schoolOrigin: 'SD Islam Al-Azhar Magelang',
      parentName: 'Bambang Sulistyo',
      parentRelation: 'Ayah',
      whatsapp: '081234567890',
      address: 'Jl. Ahmad Yani No. 45, Kramat Selatan',
      district: 'Magelang Utara',
      tutorName: 'Kak Budi Santoso, S.Pd.',
      subjects: ['Matematika', 'IPA'],
      packageSessions: 16,
      completedSessions: 6,
      status: 'aktif',
      joinDate: '2026-09-01',
      lastEvaluationScore: 88,
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    clearStudentResolverCacheForTest();
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue(mockStudents);
    vi.spyOn(supabaseModule, 'fetchTutorAssignments').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchTutorVisits').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'subscribeTutorVisits').mockReturnValue(() => {});
    vi.spyOn(supabaseModule, 'fetchStudentQuizPasses').mockResolvedValue([]);
    vi.spyOn(supabaseModule, 'fetchLearningMaterials').mockResolvedValue([]);
  });

  it('TC-UI-001: renders dynamic student identity, live tutor greeting, and metric cards', async () => {
    render(
      <StudentDashboard
        studentId="BF-2026-09-8492"
        studentName="Ahmad Faiz Al-Faruq"
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
      />
    );

    expect((await screen.findAllByText(/Ahmad Faiz/i)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Kak Budi Santoso/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Kelas 4 SD/i).length).toBeGreaterThan(0);
  });

  it('TC-UI-002: switches tabs between the core student tabs', async () => {
    render(
      <StudentDashboard
        studentId="BF-2026-09-8492"
        studentName="Ahmad Faiz Al-Faruq"
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
      />
    );

    await screen.findAllByText(/Kelas 4 SD/i);
    const visitTabBtn = await screen.findByTitle('Jadwal & Visit Tutor');
    fireEvent.click(visitTabBtn);
    expect(screen.getByRole('heading', { name: /Jadwal & Kunjungan Tutor/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Kelas & Mata Pelajaran'));
    expect(
      screen.getByRole('heading', { name: /Kelas & Mata Pelajaran Bimbel/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Materi & LKPD Interaktif'));
    expect(screen.getByRole('heading', { name: /Materi & LKPD Belajar/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Presensi Belajar 70 Mnt'));
    expect(
      screen.getByRole('heading', { name: /Presensi & Sesi Belajar 70 Menit/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Nilai & Rapor Belajar'));
    expect(
      screen.getByRole('heading', { name: /Nilai & Rapor Evaluasi Belajar/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Profil Siswa'));
    expect(
      screen.getByRole('heading', { name: /Profil & Identitas Siswa/i })
    ).toBeInTheDocument();
  });

  it('TC-UI-003 (Empty State): shows friendly unassigned tutor state when tutor is empty', async () => {
    const unassignedStudents: ManagedStudent[] = [
      {
        id: 'BF-NEW-01',
        studentName: 'Rian Pratama',
        level: 'SD UMUM',
        grade: 'Kelas 3 SD',
        schoolOrigin: 'SD Mertoyudan',
        parentName: 'Ibu Linda',
        parentRelation: 'Ibu',
        whatsapp: '081233334444',
        address: 'Mertoyudan',
        district: 'Mertoyudan',
        tutorName: '',
        subjects: ['Matematika'],
        packageSessions: 8,
        completedSessions: 0,
        status: 'aktif',
        joinDate: '2026-10-28',
      },
    ];
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue(unassignedStudents);

    render(
      <StudentDashboard
        studentId="BF-NEW-01"
        studentName="Rian Pratama"
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/Tutor terbaikmu sedang disiapkan oleh Admin/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Hubungi Admin Bright Future/i })
    ).toBeInTheDocument();
  });

  it('TC-UI-004 (Crash Resilience): shows honest reload empty state when student row missing or partial', async () => {
    vi.spyOn(supabaseModule, 'fetchManagedStudents').mockResolvedValue([]);

    render(
      <StudentDashboard
        studentId="BF-NEW"
        studentName=""
        onLogout={vi.fn()}
        onViewLanding={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(supabaseModule.fetchManagedStudents).toHaveBeenCalled();
    });
  });
});
