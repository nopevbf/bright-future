import type { ManagedStudent, StudentCustomProfile, TutorVisitRecord } from '../types/database';
import type { LearningMaterial } from './learningMaterials';
import { normalizeMaterialStatus } from '../lib/supabase/mappers';
import {
  fetchStudentQuizPasses,
  recordStudentQuizPass as recordQuizPassDb,
  updateStudentCustomProfile as updateCustomProfileDb,
} from '../lib/supabase/studentsRepo';

export type { StudentCustomProfile };

export interface StudentMetrics {
  xpPoints: number;
  streakDays: number;
  completedSessions: number;
  packageSessions: number;
  attendancePercentage: number;
  avgScore: number;
}

const quizPassMemoryCache = new Map<string, string[]>();
const customProfileMemoryCache = new Map<string, StudentCustomProfile>();

function safeLower(str?: string | null): string {
  return (str || '').trim().toLowerCase();
}

/**
 * Rule 3: Resolves a student's profile strictly from Supabase managed_students.
 * Returns null when not found instead of synthesizing fake dummy profile data.
 */
export function resolveStudentProfile(
  studentId: string,
  studentName?: string,
  managedStudents: ManagedStudent[] = []
): ManagedStudent | null {
  const normalizedId = safeLower(studentId);
  const normalizedName = safeLower(studentName);

  if (!Array.isArray(managedStudents) || managedStudents.length === 0) {
    return null;
  }

  const found = managedStudents.find((s) => {
    if (!s) return false;
    const idMatch = normalizedId && s.id && safeLower(s.id) === normalizedId;
    const nameMatch = normalizedName && s.studentName && safeLower(s.studentName) === normalizedName;
    return Boolean(idMatch || nameMatch);
  });

  return found || null;
}

/**
 * Calculates deterministic XP and learning metrics:
 * XP = (completedSessions * 100) + (avgScore * 5) + (passedQuizzesCount * 50)
 */
export function calculateStudentMetrics(
  student?: ManagedStudent | null,
  visits: TutorVisitRecord[] = [],
  passedQuizzesCount = 0
): StudentMetrics {
  const packageSessions = Math.max(1, student?.packageSessions || 8);
  const completedSessions = student?.completedSessions ?? 0;
  const targetName = safeLower(student?.studentName);

  const studentVisits = Array.isArray(visits)
    ? visits.filter(
        (v) =>
          Boolean(v) &&
          targetName &&
          safeLower(v.studentName) === targetName &&
          v.status === 'selesai' &&
          typeof v.score === 'number' &&
          v.score > 0
      )
    : [];

  let totalScoreSum = 0;
  let totalScoreCount = 0;

  studentVisits.forEach((v) => {
    totalScoreSum += v.score!;
    totalScoreCount++;
  });

  if (student?.lastEvaluationScore && student.lastEvaluationScore > 0) {
    totalScoreSum += student.lastEvaluationScore;
    totalScoreCount++;
  }

  const avgScore = totalScoreCount > 0 ? Math.round(totalScoreSum / totalScoreCount) : 85;
  const xpPoints = completedSessions * 100 + avgScore * 5 + passedQuizzesCount * 50;
  const attendancePercentage = Math.min(
    100,
    Math.round((completedSessions / packageSessions) * 100)
  );
  const streakDays = Math.max(1, Math.min(30, completedSessions + passedQuizzesCount + 2));

  return {
    xpPoints,
    streakDays,
    completedSessions,
    packageSessions,
    attendancePercentage,
    avgScore,
  };
}

/**
 * Filters learning materials strictly matching student level and grade.
 */
export function filterLearningMaterialsForStudent(
  student?: ManagedStudent | null,
  materials: LearningMaterial[] = []
): LearningMaterial[] {
  const studentLevelNorm = safeLower(student?.level);
  const studentGradeNorm = safeLower(student?.grade);

  if (!Array.isArray(materials)) return [];

  return materials.filter((m) => {
    if (!m || normalizeMaterialStatus(m.status) !== 'disetujui') return false;

    const matLevelNorm = safeLower(m.level);
    const matCatNorm = safeLower(m.category);

    const levelMatch =
      (matLevelNorm &&
        studentLevelNorm &&
        (matLevelNorm.includes(studentLevelNorm) || studentLevelNorm.includes(matLevelNorm))) ||
      (studentLevelNorm.includes('sd') && (matCatNorm === 'sd' || matLevelNorm.includes('sd'))) ||
      (studentLevelNorm.includes('smp') && (matCatNorm === 'smp' || matLevelNorm.includes('smp'))) ||
      (studentLevelNorm.includes('sma') && (matCatNorm === 'sma' || matLevelNorm.includes('sma')));

    const gradeMatch = studentGradeNorm && matLevelNorm ? matLevelNorm.includes(studentGradeNorm) : true;

    return Boolean(levelMatch || gradeMatch);
  });
}

export async function loadStudentQuizPasses(studentId: string): Promise<string[]> {
  if (!studentId) return [];
  const rows = await fetchStudentQuizPasses(studentId);
  const ids = rows.map((r) => r.quizId);
  quizPassMemoryCache.set(studentId, ids);
  return ids;
}

export function getStudentQuizPasses(studentId: string): string[] {
  return quizPassMemoryCache.get(studentId) || [];
}

export function recordStudentQuizPass(studentId: string, quizId: string, score: number): boolean {
  if (!studentId || !quizId || score < 70) {
    return false;
  }

  const existing = quizPassMemoryCache.get(studentId) || [];
  if (existing.includes(quizId)) {
    return false;
  }

  quizPassMemoryCache.set(studentId, [...existing, quizId]);
  void recordQuizPassDb(studentId, quizId, score).catch((err) => {
    console.warn('[StudentQuiz] Sync to Supabase note:', err);
  });
  return true;
}

export function getStudentCustomProfile(
  studentId: string,
  student?: ManagedStudent | null
): StudentCustomProfile {
  return student?.customProfile || customProfileMemoryCache.get(studentId) || {};
}

export function saveStudentCustomProfile(
  studentId: string,
  profile: Partial<StudentCustomProfile>
): void {
  if (!studentId) return;
  const current = customProfileMemoryCache.get(studentId) || {};
  const updated: StudentCustomProfile = {
    ...current,
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  customProfileMemoryCache.set(studentId, updated);
  void updateCustomProfileDb(studentId, updated).catch((err) => {
    console.warn('[StudentProfile] Sync to Supabase note:', err);
  });
}

export function clearStudentResolverCacheForTest(): void {
  quizPassMemoryCache.clear();
  customProfileMemoryCache.clear();
}
