import { describe, it, expect } from 'vitest';
import {
  mapRegistrationFromDb,
  mapRegistrationToDb,
  mapInvoiceFromDb,
  mapInvoiceToDb,
  mapManagedStudentFromDb,
  mapManagedStudentToDb,
  mapTutorVisitFromDb,
  mapTutorAssignmentFromDb,
  mapTutorRegistrationFromDb,
  mapActiveTutorFromDb,
  mapLearningMaterialFromDb,
  normalizeMaterialStatus,
  mapProfileFromDb,
} from '../mappers';

describe('Supabase Data Mappers (TDD)', () => {
  it('maps registration snake_case <-> camelCase accurately', () => {
    const row = {
      student_id: 'BF-2026-09-001',
      student_name: 'Rayhan Kusuma',
      level: 'sd',
      parent_name: 'Bunda Ratna',
      whatsapp: '081298765432',
      home_address: 'Jl. Mayor Unus No. 15, Mertoyudan',
      address_notes: 'Dekat masjid',
      selected_schedule: ['Senin 15:30', 'Rabu 15:30'],
      special_notes: 'Fokus matematika',
      has_sibling_discount: true,
      total_sessions: 8,
      total_amount: '440000',
      applied_discount: 40000,
      invoice_number: 'INV-2026-001',
      payment_method: 'midtrans',
      payment_status: 'pending',
      assigned_tutor_id: 'tutor-01',
      assigned_tutor: 'Kak Anindya, S.Pd.',
      assigned_at: '2026-10-01T10:00:00Z',
      created_at: '2026-10-01T08:00:00Z',
    };

    const mapped = mapRegistrationFromDb(row);
    expect(mapped.studentId).toBe('BF-2026-09-001');
    expect(mapped.totalAmount).toBe(440000);
    expect(mapped.appliedDiscount).toBe(40000);
    expect(mapped.assignedTutorId).toBe('tutor-01');
    expect(mapped.selectedSchedule).toEqual(['Senin 15:30', 'Rabu 15:30']);

    const dbPayload = mapRegistrationToDb(mapped);
    expect(dbPayload.student_id).toBe('BF-2026-09-001');
    expect(dbPayload.parent_name).toBe('Bunda Ratna');
    expect(dbPayload.whatsapp_normalized).toBe('081298765432');
  });

  it('maps invoice & handles null/empty optional fields safely', () => {
    const row = {
      inv: 'BF-INV-2026-001',
      student_id: null,
      parent: 'Ibu Deasy',
      student_name: 'Kevin Pratama',
      package_type: 'non_paket',
      package_name: 'Non-Paket Fleksibel',
      channel: 'QRIS',
      amount: '150000',
      status: 'PENDING',
      invoice_date: '2026-10-05',
      meeting_dates: [2, 9, 16],
      total_meetings: 3,
      cost_per_meeting: 50000,
      whatsapp: '+6285173230198',
      created_at: '2026-10-05T08:00:00Z',
    };

    const mapped = mapInvoiceFromDb(row);
    expect(mapped.inv).toBe('BF-INV-2026-001');
    expect(mapped.package).toBe('Non-Paket Fleksibel');
    expect(mapped.amount).toBe(150000);
    expect(mapped.meetingDates).toEqual([2, 9, 16]);

    const toDb = mapInvoiceToDb(mapped);
    expect(toDb.whatsapp_normalized).toBe('085173230198');
    expect(toDb.package_name).toBe('Non-Paket Fleksibel');
  });

  it('normalizes legacy and canonical learning material statuses consistently', () => {
    expect(normalizeMaterialStatus('published')).toBe('disetujui');
    expect(normalizeMaterialStatus('disetujui')).toBe('disetujui');
    expect(normalizeMaterialStatus('under_review')).toBe('menunggu_review');
    expect(normalizeMaterialStatus('menunggu_review')).toBe('menunggu_review');
    expect(normalizeMaterialStatus('rejected')).toBe('ditolak');
    expect(normalizeMaterialStatus('ditolak')).toBe('ditolak');
    expect(normalizeMaterialStatus(undefined)).toBe('menunggu_review');

    const mat = mapLearningMaterialFromDb({
      id: 'mat-1',
      type: 'modul',
      title: 'Modul Pecahan',
      level: 'SD 5',
      subject: 'Matematika',
      description: 'Ringkas',
      uploaded_by: 'Kak Anindya',
      uploader_role: 'tutor',
      status: 'published',
      storage_path: 'tutor/uid-1/pecahan.pdf',
      drive_url: 'https://drive.google.com/file/d/abc',
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    });
    expect(mat.status).toBe('disetujui');
    expect(mat.storagePath).toBe('tutor/uid-1/pecahan.pdf');
    expect(mat.driveUrl).toBe('https://drive.google.com/file/d/abc');
  });

  it('maps managed student, tutor visit, tutor assignment, tutor registration, active tutor, and profile', () => {
    const ms = mapManagedStudentFromDb({
      id: 'BF-01',
      student_name: 'Kevin',
      level: 'SD UMUM',
      grade: 'Kelas 4',
      school_origin: 'SD Tarakanita',
      parent_name: 'Ibu Deasy',
      parent_relation: 'Ibu',
      whatsapp: '085173230198',
      address: 'Secang',
      district: 'Secang',
      tutor_id: 'tutor-anindya',
      tutor_name: 'Kak Anindya',
      subjects: ['Matematika'],
      package_sessions: 8,
      completed_sessions: 3,
      status: 'aktif',
      join_date: '2026-08-10',
      custom_profile: { dream: 'Dokter' },
    });
    expect(ms.tutorId).toBe('tutor-anindya');
    expect(ms.customProfile?.dream).toBe('Dokter');
    expect(mapManagedStudentToDb(ms).whatsapp_normalized).toBe('085173230198');

    const visit = mapTutorVisitFromDb({
      id: 'v-1',
      student_id: 'BF-01',
      student_name: 'Kevin',
      level: 'SD 4',
      visit_time: '15:30',
      status: 'selesai',
      address: 'Secang',
      subject: 'Matematika',
      score: '92',
      focus_rating: '4.5',
      independence_rating: '5',
      parent_wa: '085173230198',
      tutor_id: 'tutor-anindya',
      tutor_name: 'Kak Anindya',
      is_sent_to_parent: true,
    });
    expect(visit.score).toBe(92);
    expect(visit.focusRating).toBe(4.5);
    expect(visit.tutorId).toBe('tutor-anindya');

    const assign = mapTutorAssignmentFromDb({
      student_id: 'BF-01',
      assignment_id: 'BF-01',
      student_name: 'Kevin',
      tutor_id: 'tutor-anindya',
      tutor_name: 'Kak Anindya',
      district: 'Secang',
      level: 'SD',
      status: 'aktif',
      assigned_at: '2026-10-01T00:00:00Z',
    });
    expect(assign.tutorId).toBe('tutor-anindya');

    const tutorReg = mapTutorRegistrationFromDb({
      id: 'TR-1',
      full_name: 'Nadia',
      whatsapp: '081234567890',
      education: 'S1',
      subjects: 'IPA',
      district: 'Secang',
      status: 'pending_review',
      created_at: '2026-10-01T00:00:00Z',
    });
    expect(tutorReg.fullName).toBe('Nadia');

    const activeTutor = mapActiveTutorFromDb({
      id: 'tutor-1',
      name: 'Kak Anindya',
      univ: 'UNY',
      spec: 'Matematika',
      rating: '4.9',
      load_label: '6 Siswa',
    });
    expect(activeTutor.rating).toBe(4.9);
    expect(activeTutor.load).toBe('6 Siswa');

    const profile = mapProfileFromDb({
      id: 'uuid-1',
      role: 'orang_tua',
      sub_role: null,
      identifier: '085173230198',
      login_email: 'orang_tua.085173230198@portal.brightfuture.local',
      name: 'Ibu Deasy',
      summary: 'Wali Murid',
      is_verified: true,
      status: 'active',
    });
    expect(profile.role).toBe('orang_tua');
    expect(profile.status).toBe('active');
  });
});
