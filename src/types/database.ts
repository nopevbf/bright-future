/**
 * Domain & Database Contracts for Bright Future (Supabase PostgreSQL)
 */

export type AuthRole = 'admin' | 'tutor' | 'siswa' | 'orang_tua';
export type AdminSubRole = 'super_admin' | 'admin' | 'finance' | 'academic';
export type ProfileStatus = 'active' | 'revoked' | 'inactive';

export interface PortalProfile {
  id: string;
  role: AuthRole;
  subRole?: AdminSubRole | null;
  identifier: string;
  loginEmail: string;
  name: string;
  whatsapp?: string;
  summary: string;
  studentId?: string;
  tutorId?: string;
  isVerified: boolean;
  status: ProfileStatus;
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthSession {
  userId: string;
  role: AuthRole;
  subRole?: AdminSubRole;
  identifier: string;
  name: string;
  loginEmail: string;
  accessToken: string;
  expiresAt?: number;
}

export type PaymentStatus = 'pending' | 'paid' | 'verified' | 'expired' | 'failed';
export type PaymentMethod = 'midtrans' | 'manual_transfer';

export interface RegistrationRecord {
  studentId: string;
  studentName: string;
  level: string;
  parentName: string;
  whatsapp: string;
  homeAddress: string;
  addressNotes?: string;
  selectedSchedule: string[];
  specialNotes?: string;
  hasSiblingDiscount?: boolean;
  totalSessions: number;
  totalAmount: number;
  appliedDiscount: number;
  invoiceNumber: string;
  paymentMethod?: PaymentMethod;
  paymentStatus: PaymentStatus;
  assignedTutorId?: string;
  assignedTutor?: string;
  assignedAt?: string;
  createdAt: string;
  updatedAt?: string;
  // Backward-compatible optional aliases
  id?: string;
  status?: string;
  submittedAt?: string;
}

export type InvoiceStatus =
  | 'LUNAS'
  | 'PENDING'
  | 'TERLAMBAT (H+2)'
  | 'TERLAMBAT'
  | 'EXPIRED'
  | 'FAILED';

export interface InvoiceRecord {
  inv: string;
  studentId?: string;
  parent: string;
  studentName?: string;
  packageType: 'paket' | 'non_paket';
  package: string;
  channel: string;
  amount: number;
  status: InvoiceStatus;
  date: string;
  periodMonth?: string;
  meetingDates?: number[];
  meetingDatesRaw?: string;
  costPerMeeting?: number;
  totalMeetings?: number;
  whatsapp?: string;
  paidAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentCustomProfile {
  avatarUrl?: string;
  dream?: string;
  hobby?: string;
  updatedAt?: string;
}

export interface ManagedStudent {
  id: string;
  studentName: string;
  level: string;
  grade: string;
  schoolOrigin: string;
  parentName: string;
  parentRelation: 'Ibu' | 'Ayah' | 'Wali';
  whatsapp: string;
  address: string;
  district: string;
  tutorId?: string;
  tutorName: string;
  subjects: string[];
  packageSessions: number;
  completedSessions: number;
  status: 'aktif' | 'perlu_perpanjang' | 'cuti';
  joinDate: string;
  lastEvaluationScore?: number;
  notes?: string;
  customProfile?: StudentCustomProfile;
  updatedAt?: string;
}

export interface ActiveTutorRecord {
  id: string;
  profileId?: string;
  name: string;
  univ: string;
  spec: string;
  load?: string;
  status?: string;
  rating?: number;
  district?: string;
  phone?: string;
  email?: string;
  isNewAccepted?: boolean;
}

export interface TutorRegistrationRecord {
  id: string;
  fullName: string;
  whatsapp: string;
  education: string;
  subjects: string;
  district: string;
  experienceNotes?: string;
  status: 'pending_review' | 'interview' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt?: string;
  adminNotes?: string;
}

export interface TutorAssignmentRecord {
  id: string;
  studentId: string;
  studentName: string;
  tutorId?: string;
  tutorName: string;
  tutorPhone?: string;
  district: string;
  level: string;
  grade?: string;
  address?: string;
  parentName?: string;
  whatsapp?: string;
  subjects?: string[];
  schedule?: string[];
  matchScore?: number;
  status: 'aktif' | 'selesai' | 'dibatalkan';
  assignedAt: string;
  notes?: string;
}

export interface TutorVisitRecord {
  id: string;
  studentId?: string;
  studentName: string;
  level: string;
  time: string;
  status:
    | 'selesai'
    | 'berlangsung'
    | 'berikutnya'
    | 'antre'
    | 'dibatalkan'
    | 'dibatalkan_tutor'
    | 'dibatalkan_administratif'
    | 'tidak_terkonfirmasi';
  address: string;
  subject: string;
  score?: number;
  focusRating?: number;
  independenceRating?: number;
  notes?: string;
  parentWa?: string;
  parentName?: string;
  durationMinutes?: number;
  elapsedMinutes?: number;
  updatedAt?: string;
  isSentToParent?: boolean;
  tutorId?: string;
  tutorName?: string;
  hasPhoto?: boolean;
  scheduledAt?: string;
  checkinAt?: string;
  checkoutAt?: string;
  gpsAccuracyM?: number;
  geofencePassed?: boolean;
  zone?: string;
  program?: string;
  substituteTutorId?: string;
  cancelledAt?: string;
  cancelKind?: 'siswa' | 'tutor' | 'administratif' | 'no_show';
  graceApplied?: boolean;
  isLegacy?: boolean;
}

export type MaterialType = 'modul' | 'lembar_kerja' | 'modul_ajar';
export type CanonicalMaterialStatus = 'menunggu_review' | 'disetujui' | 'ditolak';
export type LegacyMaterialStatus = CanonicalMaterialStatus | 'under_review' | 'published' | 'rejected';

export interface LearningMaterial {
  id: string;
  type: MaterialType;
  title: string;
  level: string;
  subject: string;
  category?: 'sd' | 'smp' | 'eksperimen' | 'flashcard';
  description: string;
  curriculum?: string;
  uploadedBy: string;
  uploaderUserId?: string;
  uploaderRole: 'tutor' | 'admin';
  status: CanonicalMaterialStatus;
  rejectionReason?: string;
  storagePath?: string;
  fileUrl?: string;
  driveUrl?: string;
  fileName?: string;
  fileSize?: string;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface StudentQuizPass {
  studentId: string;
  quizId: string;
  score: number;
  xpAwarded: number;
  passedAt: string;
}

export interface AdminCredentialDoc {
  email: string;
  password?: string;
  name: string;
  role: AdminSubRole;
  lastLogin?: string;
  updatedAt?: string;
  databaseStatus?: string;
}

export interface PortalCredentialDoc {
  id?: string;
  identifier: string;
  password?: string;
  role: AuthRole;
  subRole?: AdminSubRole | null;
  name: string;
  summary: string;
  updatedAt?: string;
  createdAt?: string;
  whatsapp?: string;
  studentId?: string;
  tutorId?: string;
  status?: string;
  isVerified?: boolean;
}

export interface MaintenanceConfig {
  isActive: boolean;
  targetTimestamp: number;
  days?: number;
  reason?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PublicCheckoutResult {
  studentId: string;
  invoiceNumber: string;
  checkoutToken: string;
  expiresAt: string;
}

export interface PublicCheckoutStatus {
  authorized: boolean;
  invoiceStatus?: InvoiceStatus;
  paymentStatus?: PaymentStatus;
  isPaid?: boolean;
  paidAt?: string | null;
}
