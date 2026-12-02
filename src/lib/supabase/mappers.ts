import type {
  ActiveTutorRecord,
  CanonicalMaterialStatus,
  InvoiceRecord,
  LearningMaterial,
  ManagedStudent,
  PortalProfile,
  RegistrationRecord,
  StudentQuizPass,
  TutorAssignmentRecord,
  TutorRegistrationRecord,
  TutorVisitRecord,
} from '../../types/database';

export function normalizeIndonesianPhone(phone: string): string {
  if (!phone) return '';
  let digits = String(phone).replace(/[^0-9]/g, '');
  if (digits.startsWith('62')) {
    digits = '0' + digits.slice(2);
  } else if (digits.startsWith('8')) {
    digits = '0' + digits;
  }
  return digits;
}

export function normalizeMaterialStatus(status?: string | null): CanonicalMaterialStatus {
  const s = (status || '').toLowerCase().trim();
  if (s === 'published' || s === 'disetujui') return 'disetujui';
  if (s === 'rejected' || s === 'ditolak') return 'ditolak';
  return 'menunggu_review';
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

export function mapRegistrationFromDb(row: Record<string, any>): RegistrationRecord {
  return {
    studentId: String(row.student_id || ''),
    id: String(row.student_id || ''),
    studentName: String(row.student_name || ''),
    level: String(row.level || 'sd'),
    parentName: String(row.parent_name || ''),
    whatsapp: String(row.whatsapp || ''),
    homeAddress: String(row.home_address || ''),
    addressNotes: row.address_notes ?? undefined,
    selectedSchedule: toStringArray(row.selected_schedule),
    specialNotes: row.special_notes ?? undefined,
    hasSiblingDiscount: Boolean(row.has_sibling_discount),
    totalSessions: toNum(row.total_sessions, 8),
    totalAmount: toNum(row.total_amount, 0),
    appliedDiscount: toNum(row.applied_discount, 0),
    invoiceNumber: String(row.invoice_number || ''),
    paymentMethod: (row.payment_method as RegistrationRecord['paymentMethod']) || 'midtrans',
    paymentStatus: (row.payment_status as RegistrationRecord['paymentStatus']) || 'pending',
    assignedTutorId: row.assigned_tutor_id ?? undefined,
    assignedTutor: row.assigned_tutor ?? undefined,
    assignedAt: row.assigned_at ?? undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ?? undefined,
  };
}

export function mapRegistrationToDb(reg: Partial<RegistrationRecord>): Record<string, any> {
  const out: Record<string, any> = {};
  if (reg.studentId !== undefined) out.student_id = reg.studentId;
  if (reg.studentName !== undefined) out.student_name = reg.studentName;
  if (reg.level !== undefined) out.level = reg.level;
  if (reg.parentName !== undefined) out.parent_name = reg.parentName;
  if (reg.whatsapp !== undefined) {
    out.whatsapp = reg.whatsapp;
    out.whatsapp_normalized = normalizeIndonesianPhone(reg.whatsapp);
  }
  if (reg.homeAddress !== undefined) out.home_address = reg.homeAddress;
  if (reg.addressNotes !== undefined) out.address_notes = reg.addressNotes;
  if (reg.selectedSchedule !== undefined) out.selected_schedule = reg.selectedSchedule;
  if (reg.specialNotes !== undefined) out.special_notes = reg.specialNotes;
  if (reg.hasSiblingDiscount !== undefined) out.has_sibling_discount = reg.hasSiblingDiscount;
  if (reg.totalSessions !== undefined) out.total_sessions = reg.totalSessions;
  if (reg.totalAmount !== undefined) out.total_amount = reg.totalAmount;
  if (reg.appliedDiscount !== undefined) out.applied_discount = reg.appliedDiscount;
  if (reg.invoiceNumber !== undefined) out.invoice_number = reg.invoiceNumber;
  if (reg.paymentMethod !== undefined) out.payment_method = reg.paymentMethod;
  if (reg.paymentStatus !== undefined) out.payment_status = reg.paymentStatus;
  if (reg.assignedTutorId !== undefined) out.assigned_tutor_id = reg.assignedTutorId;
  if (reg.assignedTutor !== undefined) out.assigned_tutor = reg.assignedTutor;
  if (reg.assignedAt !== undefined) out.assigned_at = reg.assignedAt;
  return out;
}

export function mapInvoiceFromDb(row: Record<string, any>): InvoiceRecord {
  return {
    inv: String(row.inv || ''),
    studentId: row.student_id ?? undefined,
    parent: String(row.parent || ''),
    studentName: row.student_name ?? undefined,
    packageType: row.package_type === 'non_paket' ? 'non_paket' : 'paket',
    package: String(row.package_name || ''),
    channel: String(row.channel || ''),
    amount: toNum(row.amount, 0),
    status: (row.status as InvoiceRecord['status']) || 'PENDING',
    date: String(row.invoice_date || ''),
    periodMonth: row.period_month ?? undefined,
    meetingDates: Array.isArray(row.meeting_dates) ? row.meeting_dates.map(Number) : undefined,
    meetingDatesRaw: row.meeting_dates_raw ?? undefined,
    costPerMeeting: row.cost_per_meeting !== null && row.cost_per_meeting !== undefined ? toNum(row.cost_per_meeting) : undefined,
    totalMeetings: row.total_meetings !== null && row.total_meetings !== undefined ? toNum(row.total_meetings) : undefined,
    whatsapp: row.whatsapp ?? undefined,
    paidAt: row.paid_at ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

export function mapInvoiceToDb(inv: Partial<InvoiceRecord>): Record<string, any> {
  const out: Record<string, any> = {};
  if (inv.inv !== undefined) out.inv = inv.inv;
  if (inv.studentId !== undefined) out.student_id = inv.studentId;
  if (inv.parent !== undefined) out.parent = inv.parent;
  if (inv.studentName !== undefined) out.student_name = inv.studentName;
  if (inv.packageType !== undefined) out.package_type = inv.packageType;
  if (inv.package !== undefined) out.package_name = inv.package;
  if (inv.channel !== undefined) out.channel = inv.channel;
  if (inv.amount !== undefined) out.amount = inv.amount;
  if (inv.status !== undefined) out.status = inv.status;
  if (inv.date !== undefined) out.invoice_date = inv.date;
  if (inv.periodMonth !== undefined) out.period_month = inv.periodMonth;
  if (inv.meetingDates !== undefined) out.meeting_dates = inv.meetingDates;
  if (inv.meetingDatesRaw !== undefined) out.meeting_dates_raw = inv.meetingDatesRaw;
  if (inv.costPerMeeting !== undefined) out.cost_per_meeting = inv.costPerMeeting;
  if (inv.totalMeetings !== undefined) out.total_meetings = inv.totalMeetings;
  if (inv.whatsapp !== undefined) {
    out.whatsapp = inv.whatsapp;
    out.whatsapp_normalized = normalizeIndonesianPhone(inv.whatsapp);
  }
  if (inv.paidAt !== undefined) out.paid_at = inv.paidAt;
  return out;
}

export function mapManagedStudentFromDb(row: Record<string, any>): ManagedStudent {
  return {
    id: String(row.id || ''),
    studentName: String(row.student_name || ''),
    level: String(row.level || ''),
    grade: String(row.grade || ''),
    schoolOrigin: String(row.school_origin || ''),
    parentName: String(row.parent_name || ''),
    parentRelation: (row.parent_relation as ManagedStudent['parentRelation']) || 'Wali',
    whatsapp: String(row.whatsapp || ''),
    address: String(row.address || ''),
    district: String(row.district || ''),
    tutorId: row.tutor_id ?? undefined,
    tutorName: String(row.tutor_name || ''),
    subjects: toStringArray(row.subjects),
    packageSessions: toNum(row.package_sessions, 8),
    completedSessions: toNum(row.completed_sessions, 0),
    status: (row.status as ManagedStudent['status']) || 'aktif',
    joinDate: String(row.join_date || ''),
    lastEvaluationScore:
      row.last_evaluation_score !== null && row.last_evaluation_score !== undefined
        ? toNum(row.last_evaluation_score)
        : undefined,
    notes: row.notes ?? undefined,
    customProfile:
      row.custom_profile && typeof row.custom_profile === 'object' ? row.custom_profile : undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

export function mapManagedStudentToDb(student: Partial<ManagedStudent>): Record<string, any> {
  const out: Record<string, any> = {};
  if (student.id !== undefined) out.id = student.id;
  if (student.studentName !== undefined) out.student_name = student.studentName;
  if (student.level !== undefined) out.level = student.level;
  if (student.grade !== undefined) out.grade = student.grade;
  if (student.schoolOrigin !== undefined) out.school_origin = student.schoolOrigin;
  if (student.parentName !== undefined) out.parent_name = student.parentName;
  if (student.parentRelation !== undefined) out.parent_relation = student.parentRelation;
  if (student.whatsapp !== undefined) {
    out.whatsapp = student.whatsapp;
    out.whatsapp_normalized = normalizeIndonesianPhone(student.whatsapp);
  }
  if (student.address !== undefined) out.address = student.address;
  if (student.district !== undefined) out.district = student.district;
  if (student.tutorId !== undefined) out.tutor_id = student.tutorId;
  if (student.tutorName !== undefined) out.tutor_name = student.tutorName;
  if (student.subjects !== undefined) out.subjects = student.subjects;
  if (student.packageSessions !== undefined) out.package_sessions = student.packageSessions;
  if (student.completedSessions !== undefined) out.completed_sessions = student.completedSessions;
  if (student.status !== undefined) out.status = student.status;
  if (student.joinDate !== undefined) out.join_date = student.joinDate;
  if (student.lastEvaluationScore !== undefined) out.last_evaluation_score = student.lastEvaluationScore;
  if (student.notes !== undefined) out.notes = student.notes;
  if (student.customProfile !== undefined) out.custom_profile = student.customProfile;
  return out;
}

export function mapActiveTutorFromDb(row: Record<string, any>): ActiveTutorRecord {
  return {
    id: String(row.id || ''),
    profileId: row.profile_id ?? undefined,
    name: String(row.name || ''),
    univ: String(row.univ || ''),
    spec: String(row.spec || ''),
    load: row.load_label ?? undefined,
    status: row.status ?? undefined,
    rating: row.rating !== null && row.rating !== undefined ? toNum(row.rating, 4.8) : undefined,
    district: row.district ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    isNewAccepted: Boolean(row.is_new_accepted),
  };
}

export function mapActiveTutorToDb(tutor: ActiveTutorRecord): Record<string, any> {
  const id =
    tutor.id ||
    tutor.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  return {
    id,
    profile_id: tutor.profileId ?? null,
    name: tutor.name,
    univ: tutor.univ || '',
    spec: tutor.spec || '',
    load_label: tutor.load || '0 Siswa Aktif',
    status: tutor.status || 'Tersedia',
    rating: tutor.rating ?? 4.8,
    district: tutor.district || '',
    phone: tutor.phone ?? null,
    email: tutor.email ?? null,
    is_new_accepted: Boolean(tutor.isNewAccepted),
    updated_at: new Date().toISOString(),
  };
}

export function mapTutorRegistrationFromDb(row: Record<string, any>): TutorRegistrationRecord {
  return {
    id: String(row.id || ''),
    fullName: String(row.full_name || ''),
    whatsapp: String(row.whatsapp || ''),
    education: String(row.education || ''),
    subjects: String(row.subjects || ''),
    district: String(row.district || ''),
    experienceNotes: row.experience_notes ?? undefined,
    status: (row.status as TutorRegistrationRecord['status']) || 'pending_review',
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ?? undefined,
    adminNotes: row.admin_notes ?? undefined,
  };
}

export function mapTutorAssignmentFromDb(row: Record<string, any>): TutorAssignmentRecord {
  return {
    id: String(row.assignment_id || row.student_id || ''),
    studentId: String(row.student_id || ''),
    studentName: String(row.student_name || ''),
    tutorId: row.tutor_id ?? undefined,
    tutorName: String(row.tutor_name || ''),
    tutorPhone: row.tutor_phone ?? undefined,
    district: String(row.district || ''),
    level: String(row.level || ''),
    grade: row.grade ?? undefined,
    address: row.address ?? undefined,
    parentName: row.parent_name ?? undefined,
    whatsapp: row.whatsapp ?? undefined,
    subjects: Array.isArray(row.subjects) ? row.subjects.map(String) : undefined,
    schedule: Array.isArray(row.schedule) ? row.schedule.map(String) : undefined,
    matchScore: row.match_score !== null && row.match_score !== undefined ? toNum(row.match_score) : undefined,
    status: (row.status as TutorAssignmentRecord['status']) || 'aktif',
    assignedAt: String(row.assigned_at || new Date().toISOString()),
    notes: row.notes ?? undefined,
  };
}

export function mapTutorVisitFromDb(row: Record<string, any>): TutorVisitRecord {
  return {
    id: String(row.id || ''),
    studentId: row.student_id ?? undefined,
    studentName: String(row.student_name || ''),
    level: String(row.level || ''),
    time: String(row.visit_time || ''),
    status: (row.status as TutorVisitRecord['status']) || 'antre',
    address: String(row.address || ''),
    subject: String(row.subject || ''),
    score: row.score !== null && row.score !== undefined ? toNum(row.score) : undefined,
    focusRating: row.focus_rating !== null && row.focus_rating !== undefined ? toNum(row.focus_rating) : undefined,
    independenceRating:
      row.independence_rating !== null && row.independence_rating !== undefined
        ? toNum(row.independence_rating)
        : undefined,
    notes: row.notes ?? undefined,
    parentWa: row.parent_wa ?? undefined,
    parentName: row.parent_name ?? undefined,
    durationMinutes:
      row.duration_minutes !== null && row.duration_minutes !== undefined
        ? toNum(row.duration_minutes, 70)
        : 70,
    elapsedMinutes:
      row.elapsed_minutes !== null && row.elapsed_minutes !== undefined
        ? toNum(row.elapsed_minutes, 0)
        : 0,
    updatedAt: row.updated_at ?? undefined,
    isSentToParent: Boolean(row.is_sent_to_parent),
    tutorId: row.tutor_id ?? undefined,
    tutorName: row.tutor_name ?? undefined,
    hasPhoto: Boolean(row.has_photo),
    scheduledAt: row.scheduled_at ?? undefined,
    checkinAt: row.checkin_at ?? undefined,
    checkoutAt: row.checkout_at ?? undefined,
    gpsAccuracyM: row.gps_accuracy_m !== null && row.gps_accuracy_m !== undefined ? toNum(row.gps_accuracy_m) : undefined,
    geofencePassed: row.geofence_passed ?? undefined,
    zone: row.zone ?? undefined,
    program: row.program ?? undefined,
    substituteTutorId: row.substitute_tutor_id ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    cancelKind: (row.cancel_kind as TutorVisitRecord['cancelKind']) ?? undefined,
    graceApplied: Boolean(row.grace_applied),
    isLegacy: row.is_legacy ?? undefined,
  };
}

export function mapTutorVisitToDb(visit: Partial<TutorVisitRecord> & { id: string }): Record<string, any> {
  const out: Record<string, any> = { id: visit.id, updated_at: new Date().toISOString() };
  if (visit.studentId !== undefined) out.student_id = visit.studentId;
  if (visit.studentName !== undefined) out.student_name = visit.studentName;
  if (visit.level !== undefined) out.level = visit.level;
  if (visit.time !== undefined) out.visit_time = visit.time;
  if (visit.status !== undefined) out.status = visit.status;
  if (visit.address !== undefined) out.address = visit.address;
  if (visit.subject !== undefined) out.subject = visit.subject;
  if (visit.score !== undefined) out.score = visit.score;
  if (visit.focusRating !== undefined) out.focus_rating = visit.focusRating;
  if (visit.independenceRating !== undefined) out.independence_rating = visit.independenceRating;
  if (visit.notes !== undefined) out.notes = visit.notes;
  if (visit.parentWa !== undefined) {
    out.parent_wa = visit.parentWa;
    out.parent_wa_normalized = normalizeIndonesianPhone(visit.parentWa);
  }
  if (visit.parentName !== undefined) out.parent_name = visit.parentName;
  if (visit.durationMinutes !== undefined) out.duration_minutes = visit.durationMinutes;
  if (visit.elapsedMinutes !== undefined) out.elapsed_minutes = visit.elapsedMinutes;
  if (visit.isSentToParent !== undefined) out.is_sent_to_parent = visit.isSentToParent;
  if (visit.tutorId !== undefined) out.tutor_id = visit.tutorId;
  if (visit.tutorName !== undefined) out.tutor_name = visit.tutorName;
  if (visit.hasPhoto !== undefined) out.has_photo = visit.hasPhoto;
  if (visit.scheduledAt !== undefined) out.scheduled_at = visit.scheduledAt;
  if (visit.checkinAt !== undefined) out.checkin_at = visit.checkinAt;
  if (visit.checkoutAt !== undefined) out.checkout_at = visit.checkoutAt;
  if (visit.gpsAccuracyM !== undefined) out.gps_accuracy_m = visit.gpsAccuracyM;
  if (visit.geofencePassed !== undefined) out.geofence_passed = visit.geofencePassed;
  if (visit.zone !== undefined) out.zone = visit.zone;
  if (visit.program !== undefined) out.program = visit.program;
  if (visit.substituteTutorId !== undefined) out.substitute_tutor_id = visit.substituteTutorId;
  if (visit.cancelledAt !== undefined) out.cancelled_at = visit.cancelledAt;
  if (visit.cancelKind !== undefined) out.cancel_kind = visit.cancelKind;
  if (visit.isLegacy !== undefined) out.is_legacy = visit.isLegacy;
  return out;
}

export function mapLearningMaterialFromDb(row: Record<string, any>): LearningMaterial {
  return {
    id: String(row.id || ''),
    type: (row.type as LearningMaterial['type']) || 'modul',
    title: String(row.title || ''),
    level: String(row.level || ''),
    subject: String(row.subject || ''),
    category: row.category ?? undefined,
    description: String(row.description || ''),
    curriculum: row.curriculum ?? undefined,
    uploadedBy: String(row.uploaded_by || ''),
    uploaderUserId: row.uploader_user_id ?? undefined,
    uploaderRole: row.uploader_role === 'admin' ? 'admin' : 'tutor',
    status: normalizeMaterialStatus(row.status),
    rejectionReason: row.rejection_reason ?? undefined,
    storagePath: row.storage_path ?? undefined,
    fileUrl: row.file_url ?? undefined,
    driveUrl: row.drive_url ?? undefined,
    fileName: row.file_name ?? undefined,
    fileSize: row.file_size ?? undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
    reviewedBy: row.reviewed_by ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
  };
}

export function mapStudentQuizPassFromDb(row: Record<string, any>): StudentQuizPass {
  return {
    studentId: String(row.student_id || ''),
    quizId: String(row.quiz_id || ''),
    score: toNum(row.score, 0),
    xpAwarded: toNum(row.xp_awarded, 50),
    passedAt: String(row.passed_at || new Date().toISOString()),
  };
}

export function mapProfileFromDb(row: Record<string, any>): PortalProfile {
  return {
    id: String(row.id || ''),
    role: row.role as PortalProfile['role'],
    subRole: row.sub_role ?? null,
    identifier: String(row.identifier || ''),
    loginEmail: String(row.login_email || ''),
    name: String(row.name || ''),
    whatsapp: row.whatsapp ?? undefined,
    summary: String(row.summary || ''),
    studentId: row.student_id ?? undefined,
    tutorId: row.tutor_id ?? undefined,
    isVerified: row.is_verified !== false,
    status: (row.status as PortalProfile['status']) || 'active',
    lastLoginAt: row.last_login_at ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}
