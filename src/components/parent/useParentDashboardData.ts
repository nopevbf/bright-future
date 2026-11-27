import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  fetchManagedStudents,
  fetchTutorAssignments,
  subscribeInvoices,
  subscribeRegistrations,
} from '../../lib/supabase';
import type {
  InvoiceRecord,
  ManagedStudent,
  RegistrationRecord,
  TutorAssignmentRecord,
} from '../../types/database';
import { resolveTutorForStudent, AssignedTutorSummary } from '../../utils/tutorPairingResolver';
import { useVisibilityRevalidation } from '../../hooks/useVisibilityRevalidation';

export interface ParentChildInfo {
  id: string;
  studentName: string;
  level: string;
  grade: string;
  schoolOrigin: string;
  packageSessions: number;
  completedSessions: number;
  status: string;
  notes?: string;
  tutorName?: string;
  subjects?: string[];
  address?: string;
}

export function resolveChildrenForParent(
  parentName: string,
  parentPhone: string,
  managedStudents: ManagedStudent[],
  registrations: RegistrationRecord[] = [],
  invoices: InvoiceRecord[] = []
): ParentChildInfo[] {
  const cleanPhone = (parentPhone || '').replace(/[^0-9]/g, '');
  const cleanParentName = (parentName || '').trim().toLowerCase();

  const isMatch = (wa: string = '', pName: string = '') => {
    const waDigits = (wa || '').replace(/[^0-9]/g, '');
    const phoneMatches =
      cleanPhone.length >= 6 &&
      waDigits.length >= 6 &&
      (waDigits === cleanPhone || waDigits.endsWith(cleanPhone) || cleanPhone.endsWith(waDigits));

    const nameMatches =
      cleanParentName.length >= 3 &&
      pName &&
      (pName.toLowerCase().includes(cleanParentName) || cleanParentName.includes(pName.toLowerCase()));

    return phoneMatches || nameMatches;
  };

  const matched: ParentChildInfo[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const s of managedStudents) {
    if (isMatch(s.whatsapp, s.parentName)) {
      if (!seenIds.has(s.id)) {
        seenIds.add(s.id);
        seenNames.add(s.studentName.toLowerCase());
        matched.push({
          id: s.id,
          studentName: s.studentName,
          level: s.level || 'SD UMUM',
          grade: s.grade || 'SD',
          schoolOrigin: s.schoolOrigin || 'Sekolah di Kab. Magelang',
          packageSessions: s.packageSessions || 8,
          completedSessions: s.completedSessions || 0,
          status: s.status || 'aktif',
          notes: s.notes,
          tutorName: s.tutorName,
          subjects: s.subjects,
          address: s.address,
        });
      }
    }
  }

  for (const r of registrations) {
    if (isMatch(r.whatsapp, r.parentName)) {
      const regId = r.studentId || r.id || '';
      if (regId && !seenIds.has(regId)) {
        seenIds.add(regId);
        seenNames.add(r.studentName.toLowerCase());
        matched.push({
          id: regId,
          studentName: r.studentName,
          level: (r.level || 'sd').toUpperCase(),
          grade: `Kelas ${(r.level || 'SD').toUpperCase()}`,
          schoolOrigin: 'Siswa Baru Terdaftar',
          packageSessions: r.totalSessions || 8,
          completedSessions: 0,
          status: r.paymentStatus === 'paid' || r.paymentStatus === 'verified' ? 'aktif' : 'perlu_perpanjang',
          notes: `Pendaftaran • Status Bayar: ${r.paymentStatus}`,
          tutorName: r.assignedTutor,
          address: r.homeAddress,
        });
      }
    }
  }

  // Fallback derived strictly from real database invoices (without synthesizing hardcoded dummy children)
  for (const inv of invoices) {
    if (inv.studentName && isMatch(inv.whatsapp, inv.parent)) {
      const lowerName = inv.studentName.toLowerCase();
      if (!seenNames.has(lowerName)) {
        seenNames.add(lowerName);
        const derivedId = inv.studentId || `INV-CHILD-${inv.inv}`;
        seenIds.add(derivedId);
        matched.push({
          id: derivedId,
          studentName: inv.studentName,
          level: inv.package?.toLowerCase().includes('calistung') ? 'Calistung' : 'SD UMUM',
          grade: inv.package || 'Program Privat',
          schoolOrigin: 'Terdaftar di Tagihan Aktif',
          packageSessions: inv.totalMeetings || 8,
          completedSessions: 0,
          status: inv.status === 'LUNAS' ? 'aktif' : 'perlu_perpanjang',
          address: 'Kabupaten Magelang',
        });
      }
    }
  }

  return matched;
}

export function useParentDashboardData(parentName: string, parentPhone: string) {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState<boolean>(true);
  const [managedStudents, setManagedStudents] = useState<ManagedStudent[]>([]);
  const [tutorAssignments, setTutorAssignments] = useState<TutorAssignmentRecord[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);

  const loadRelational = useCallback(async () => {
    try {
      const [students, assignments] = await Promise.all([
        fetchManagedStudents(),
        fetchTutorAssignments(),
      ]);
      setManagedStudents(students);
      setTutorAssignments(assignments);
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadRelational();

    const unsubRegs = subscribeRegistrations((data) => {
      if (!mounted) return;
      setRegistrations(data || []);
      const hasUnknown = (data || []).some(
        (r) => r.assignedTutor && !managedStudents.some((ms) => ms.id === r.studentId)
      );
      if (hasUnknown) {
        void loadRelational();
      }
    });

    const unsubInvoices = subscribeInvoices(
      (data) => {
        if (!mounted) return;
        setInvoices(data || []);
        setIsLoadingInvoices(false);
      },
      () => {
        if (mounted) setIsLoadingInvoices(false);
      }
    );

    return () => {
      mounted = false;
      unsubRegs();
      unsubInvoices();
    };
  }, [loadRelational]);

  useVisibilityRevalidation(loadRelational, true);

  const availableChildren = useMemo(() => {
    return resolveChildrenForParent(
      parentName,
      parentPhone,
      managedStudents,
      registrations,
      invoices
    );
  }, [parentName, parentPhone, managedStudents, registrations, invoices]);

  const [selectedChildId, setSelectedChildId] = useState<string>('');

  useEffect(() => {
    if (availableChildren.length > 0 && !availableChildren.some((c) => c.id === selectedChildId)) {
      setSelectedChildId(availableChildren[0].id);
    }
  }, [availableChildren, selectedChildId]);

  const currentChild: ParentChildInfo | null =
    availableChildren.find((c) => c.id === selectedChildId) || availableChildren[0] || null;

  const assignedTutor: AssignedTutorSummary | null = useMemo(() => {
    if (!currentChild) return null;
    return resolveTutorForStudent(currentChild.studentName, managedStudents, tutorAssignments);
  }, [currentChild, managedStudents, tutorAssignments]);

  return {
    invoices,
    isLoadingInvoices,
    isInitialLoading,
    availableChildren,
    currentChild,
    selectedChildId,
    setSelectedChildId,
    assignedTutor,
    reload: loadRelational,
  };
}
