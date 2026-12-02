import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TutorDispatchModal } from './TutorDispatchModal';
import { DispatchableStudent, DispatchableTutor } from '../../utils/tutorDispatch';

describe('TutorDispatchModal Component (Crash Prevention & SQA-ISTQB)', () => {
  const dummyTutors: DispatchableTutor[] = [
    {
      name: 'Kak Anindya, S.Pd.',
      district: 'Secang',
      spec: 'SD UMUM & Matematika',
      univ: 'Pendidikan Matematika UNY',
      status: 'Tersedia',
      rating: 4.9,
    },
    {
      name: 'Kak Dimas Arya, S.Si.',
      district: 'Mertoyudan',
      spec: 'IPA & Fisika SMP',
      univ: 'Fisika MIPA UGM',
      status: 'On-Duty',
      rating: 4.8,
    },
  ];

  const sampleStudent: DispatchableStudent = {
    id: 'BF-2026-09-8492',
    studentName: 'Kevin Pratama',
    level: 'SD UMUM',
    grade: 'Kelas 4 SD',
    district: 'Secang',
    address: 'Jl. Raya Secang No. 42, Kab. Magelang',
    whatsapp: '085173230198',
    parentName: 'Ibu Deasy Kurnia',
    subjects: ['Tematik', 'Matematika'],
  };

  it('renders without crashing with complete student and tutors data', () => {
    const handleAssign = vi.fn();
    const handleClose = vi.fn();

    render(
      <TutorDispatchModal
        isOpen={true}
        onClose={handleClose}
        student={sampleStudent}
        tutors={dummyTutors}
        onAssignTutor={handleAssign}
      />
    );

    expect(screen.getByText('Pasangkan Tutor Terdekat & Terkompeten')).toBeInTheDocument();
    expect(screen.getByText(sampleStudent.studentName)).toBeInTheDocument();
  });

  it('renders gracefully without crashing when tutors list is empty', () => {
    const handleAssign = vi.fn();
    const handleClose = vi.fn();

    render(
      <TutorDispatchModal
        isOpen={true}
        onClose={handleClose}
        student={sampleStudent}
        tutors={[]}
        onAssignTutor={handleAssign}
      />
    );

    expect(screen.getByText('Pasangkan Tutor Terdekat & Terkompeten')).toBeInTheDocument();
  });

  it('renders gracefully without crashing when student has missing or undefined fields', () => {
    const handleAssign = vi.fn();
    const handleClose = vi.fn();

    const partialStudent: any = {
      id: 'TEST-PARTIAL',
      studentName: 'Siswa Uji Coba',
      level: undefined,
      grade: null,
      district: '',
      address: '',
      whatsapp: '08123456789',
      parentName: 'Wali Uji',
      subjects: undefined,
    };

    render(
      <TutorDispatchModal
        isOpen={true}
        onClose={handleClose}
        student={partialStudent}
        tutors={dummyTutors}
        onAssignTutor={handleAssign}
      />
    );

    expect(screen.getByText('Pasangkan Tutor Terdekat & Terkompeten')).toBeInTheDocument();
    expect(screen.getByText('Siswa Uji Coba')).toBeInTheDocument();
  });

  it('menampilkan banner Berhasil hanya setelah onAssignTutor resolve sukses', async () => {
    const handleAssign = vi.fn().mockResolvedValue(undefined);
    render(
      <TutorDispatchModal
        isOpen={true}
        onClose={vi.fn()}
        student={sampleStudent}
        tutors={dummyTutors}
        onAssignTutor={handleAssign}
      />
    );

    const assignButtons = screen.getAllByRole('button', { name: /Pasangkan Tutor Ini/i });
    fireEvent.click(assignButtons[0]);

    await waitFor(() => expect(handleAssign).toHaveBeenCalledWith('BF-2026-09-8492', expect.any(String)));
    expect(await screen.findByText(/Berhasil Memasangkan Kevin Pratama/i)).toBeInTheDocument();
  });

  it('menampilkan pesan error asli dan menyembunyikan banner Berhasil saat onAssignTutor gagal', async () => {
    const handleAssign = vi
      .fn()
      .mockRejectedValue(new Error('violates foreign key constraint "tutor_assignments_tutor_id_fkey"'));
    render(
      <TutorDispatchModal
        isOpen={true}
        onClose={vi.fn()}
        student={sampleStudent}
        tutors={dummyTutors}
        onAssignTutor={handleAssign}
      />
    );

    const assignButtons = screen.getAllByRole('button', { name: /Pasangkan Tutor Ini/i });
    fireEvent.click(assignButtons[0]);

    const alertBox = await screen.findByRole('alert');
    expect(alertBox).toHaveTextContent(/tutor_assignments_tutor_id_fkey/i);
    expect(screen.queryByText(/Berhasil Memasangkan/i)).toBeNull();
  });
});
