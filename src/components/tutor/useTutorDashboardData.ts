import { useState, useEffect, useCallback } from 'react';
import {
  fetchManagedStudents,
  fetchTutorAssignments,
  subscribeTutorVisits,
  upsertTutorVisit,
  startTutorVisit,
  completeTutorVisit,
  cancelTutorVisit,
  type CancelVisitResult,
} from '../../lib/supabase';
import type { CancelKind } from '../../utils/honorEntryBuilder';
import type {
  ManagedStudent,
  TutorAssignmentRecord,
  TutorVisitRecord,
} from '../../types/database';
import {
  resolveStudentsForTutor,
  buildTutorVisitsFromAssignedStudents,
  AssignedStudentSummary,
} from '../../utils/tutorPairingResolver';
import { useVisibilityRevalidation } from '../../hooks/useVisibilityRevalidation';

export function useTutorDashboardData(tutorName: string) {
  const [managedStudents, setManagedStudents] = useState<ManagedStudent[]>([]);
  const [assignments, setAssignments] = useState<TutorAssignmentRecord[]>([]);
  const [dbVisits, setDbVisits] = useState<TutorVisitRecord[]>([]);
  const [assignedStudents, setAssignedStudents] = useState<AssignedStudentSummary[]>([]);
  const [visits, setVisits] = useState<TutorVisitRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isSubmittingVisit, setIsSubmittingVisit] = useState<boolean>(false);

  const rebuildView = useCallback(
    (
      nextManaged: ManagedStudent[],
      nextAssignments: TutorAssignmentRecord[],
      nextDbVisits: TutorVisitRecord[]
    ) => {
      const resolved = resolveStudentsForTutor(tutorName, nextManaged, nextAssignments);
      setAssignedStudents(resolved);

      const built = buildTutorVisitsFromAssignedStudents(resolved, nextDbVisits);
      const cleanTutorName = (tutorName || '').toLowerCase().trim();
      const combined = [...built];

      for (const dv of nextDbVisits) {
        const dvTutor = (dv.tutorName || '').toLowerCase().trim();
        const matchesTutor =
          !dvTutor ||
          (cleanTutorName &&
            (dvTutor.includes(cleanTutorName) || cleanTutorName.includes(dvTutor)));
        const alreadyIn = combined.some(
          (c) =>
            c.id === dv.id ||
            (c.studentName &&
              dv.studentName &&
              c.studentName.toLowerCase() === dv.studentName.toLowerCase())
        );
        if (matchesTutor && !alreadyIn) {
          combined.push(dv);
        }
      }

      setVisits(combined);
      setActiveSessionId((prev) =>
        combined.some((v) => v.id === prev) ? prev : combined[0]?.id || ''
      );
    },
    [tutorName]
  );

  const loadRelational = useCallback(async () => {
    try {
      const [students, assigns] = await Promise.all([
        fetchManagedStudents(),
        fetchTutorAssignments(),
      ]);
      setManagedStudents(students);
      setAssignments(assigns);
      rebuildView(students, assigns, dbVisits);
    } finally {
      setIsInitialLoading(false);
    }
  }, [rebuildView, dbVisits]);

  useEffect(() => {
    let mounted = true;
    let latestManaged: ManagedStudent[] = [];
    let latestAssignments: TutorAssignmentRecord[] = [];
    let latestVisits: TutorVisitRecord[] = [];

    const initialLoad = async () => {
      try {
        const [students, assigns] = await Promise.all([
          fetchManagedStudents(),
          fetchTutorAssignments(),
        ]);
        if (!mounted) return;
        latestManaged = students;
        latestAssignments = assigns;
        setManagedStudents(students);
        setAssignments(assigns);
        rebuildView(students, assigns, latestVisits);
      } finally {
        if (mounted) setIsInitialLoading(false);
      }
    };

    void initialLoad();

    const unsubVisits = subscribeTutorVisits(
      (data) => {
        if (!mounted || !data) return;
        latestVisits = data;
        setDbVisits(data);
        rebuildView(latestManaged, latestAssignments, data);

        // Coordinated revalidation when a visit references an unseen student
        const hasUnseen = data.some(
          (v) => v.studentId && !latestManaged.some((m) => m.id === v.studentId)
        );
        if (hasUnseen) {
          void initialLoad();
        }
      },
      (err) => console.warn('Supabase tutor visit subscription note:', err)
    );

    return () => {
      mounted = false;
      unsubVisits();
    };
  }, [tutorName, rebuildView]);

  useVisibilityRevalidation(loadRelational, true);

  const resolvedTutorId =
    assignments.find((a) => a.tutorId)?.tutorId ||
    managedStudents.find((s) => s.tutorId)?.tutorId ||
    visits.find((v) => v.tutorId)?.tutorId ||
    '';

  const startSession = useCallback(
    async (visitToStart: TutorVisitRecord) => {
      const effectiveTutorId = visitToStart.tutorId || resolvedTutorId || undefined;
      const effectiveTutorName = visitToStart.tutorName || tutorName;

      const res = await startTutorVisit(visitToStart.id, {
        studentId: visitToStart.studentId,
        studentName: visitToStart.studentName,
        level: visitToStart.level || 'SD',
        time: visitToStart.time || '',
        address: visitToStart.address || '',
        subject: visitToStart.subject || '',
        parentName: visitToStart.parentName,
        parentWa: visitToStart.parentWa,
        tutorId: effectiveTutorId,
        tutorName: effectiveTutorName,
        zone: visitToStart.zone,
        program: visitToStart.program || 'reguler',
        scheduledAt: visitToStart.scheduledAt,
      });

      setVisits((prev) =>
        prev.map((v) =>
          v.id === visitToStart.id
            ? {
                ...v,
                status: 'berlangsung',
                elapsedMinutes: v.elapsedMinutes ?? 0,
                checkinAt: res.checkinAt,
                tutorId: res.tutorId || effectiveTutorId,
                tutorName: effectiveTutorName,
              }
            : v
        )
      );
      setActiveSessionId(visitToStart.id);
    },
    [resolvedTutorId, tutorName]
  );

  const saveEvaluation = useCallback(
    async (payload: {
      id: string;
      score: number;
      focusRating: number;
      independenceRating: number;
      notes: string;
      elapsedMinutes?: number;
      isSentToParent?: boolean;
    }) => {
      const existing = visits.find((v) => v.id === payload.id);
      await upsertTutorVisit({
        ...payload,
        studentId: existing?.studentId,
        studentName: existing?.studentName || 'Siswa',
        level: existing?.level || 'SD',
        time: existing?.time || '',
        address: existing?.address || '',
        subject: existing?.subject || '',
        tutorId: existing?.tutorId || resolvedTutorId || undefined,
        tutorName: existing?.tutorName || tutorName,
      });
      setVisits((prev) =>
        prev.map((v) => (v.id === payload.id ? { ...v, ...payload } : v))
      );
    },
    [visits, resolvedTutorId, tutorName]
  );

  const checkoutSession = useCallback(
    async (
      activeVisit: TutorVisitRecord,
      evaluation: {
        score: number;
        focusRating: number;
        independenceRating: number;
        notes: string;
        elapsedMinutes: number;
      }
    ) => {
      if (isSubmittingVisit) return null;
      setIsSubmittingVisit(true);
      try {
        const idempotencyKey = `visit_complete_${activeVisit.id}_${activeVisit.studentId || 'direct'}`;
        const studentMatch =
          assignedStudents.find(
            (s) =>
              (activeVisit.studentId && (s.studentId === activeVisit.studentId || s.id === activeVisit.studentId)) ||
              s.studentName.toLowerCase() === activeVisit.studentName.toLowerCase()
          ) ||
          managedStudents.find(
            (m) =>
              (activeVisit.studentId && m.id === activeVisit.studentId) ||
              m.studentName.toLowerCase() === activeVisit.studentName.toLowerCase()
          );
        const resolvedZone = activeVisit.zone || studentMatch?.district;

        const result = await completeTutorVisit(activeVisit.id, idempotencyKey, {
          studentId: activeVisit.studentId,
          studentName: activeVisit.studentName,
          level: activeVisit.level,
          address: activeVisit.address,
          subject: activeVisit.subject,
          tutorId: activeVisit.tutorId,
          tutorName: activeVisit.tutorName || tutorName,
          parentWa: activeVisit.parentWa,
          parentName: activeVisit.parentName,
          zone: resolvedZone,
          program: activeVisit.program || 'reguler',
          scheduledAt: activeVisit.scheduledAt,
          geofencePassed: activeVisit.geofencePassed ?? true,
          score: evaluation.score,
          focusRating: evaluation.focusRating,
          independenceRating: evaluation.independenceRating,
          notes: evaluation.notes,
          elapsedMinutes: evaluation.elapsedMinutes || 70,
          time: `${(activeVisit.time || '13:30').split(' ')[0]} - Selesai`,
        });

        setVisits((prev) =>
          prev.map((v) =>
            v.id === activeVisit.id
              ? {
                  ...v,
                  status: 'selesai',
                  score: evaluation.score,
                  focusRating: evaluation.focusRating,
                  independenceRating: evaluation.independenceRating,
                  notes: evaluation.notes,
                }
              : v
          )
        );
        return result;
      } finally {
        setIsSubmittingVisit(false);
      }
    },
    [isSubmittingVisit, tutorName, assignedStudents, managedStudents]
  );

  const cancelSession = useCallback(
    async (
      visit: TutorVisitRecord,
      cancelKind: CancelKind,
      note?: string
    ): Promise<CancelVisitResult> => {
      const idempotencyKey = `visit_cancel_${visit.id}_${cancelKind}`;
      const result = await cancelTutorVisit({
        visitId: visit.id,
        cancelKind,
        idempotencyKey,
        note,
        payload: {
          studentId: visit.studentId,
          studentName: visit.studentName,
          level: visit.level,
          time: visit.time,
          address: visit.address,
          subject: visit.subject,
          parentName: visit.parentName,
          parentWa: visit.parentWa,
          tutorId: visit.tutorId || resolvedTutorId || undefined,
          tutorName: visit.tutorName || tutorName,
          zone: visit.zone,
          program: visit.program || 'reguler',
          scheduledAt: visit.scheduledAt,
        },
      });
      const cancelledAt = new Date().toISOString();
      setVisits((prev) =>
        prev.map((v) =>
          v.id === visit.id
            ? {
                ...v,
                status: result.status as TutorVisitRecord['status'],
                cancelledAt,
                cancelKind,
                graceApplied: result.graceApplied,
              }
            : v
        )
      );
      return result;
    },
    [resolvedTutorId, tutorName]
  );

  return {
    assignedStudents,
    visits,
    setVisits,
    activeSessionId,
    setActiveSessionId,
    isInitialLoading,
    isSubmittingVisit,
    resolvedTutorId,
    startSession,
    saveEvaluation,
    checkoutSession,
    cancelSession,
    reload: loadRelational,
  };
}
