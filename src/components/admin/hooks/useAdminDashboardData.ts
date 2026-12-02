import { useCallback, useEffect, useState } from 'react';
import type {
  ActiveTutorRecord,
  AdminCredentialDoc,
  AdminSubRole,
  ManagedStudent,
  PortalCredentialDoc,
  PortalProfile,
  RegistrationRecord,
  TutorAssignmentRecord,
  TutorRegistrationRecord,
  TutorVisitRecord,
} from '../../../types/database';
import {
  createPortalAccount,
  deleteActiveTutor,
  deleteInvoice,
  deleteManagedStudent,
  deletePortalAccount,
  deleteRegistration,
  deleteTutorAssignment,
  deleteTutorRegistrationsByIdOrName,
  deleteTutorVisit,
  fetchActiveTutors,
  fetchAllPortalProfiles,
  fetchInvoices,
  fetchManagedStudents,
  fetchRegistrations,
  fetchTutorAssignments,
  fetchTutorRegistrations,
  fetchTutorVisits,
  saveActiveTutors,
  saveInvoice,
  saveManagedStudent,
  saveTutorAssignmentAtomic,
  subscribeInvoices,
  subscribeRegistrations,
  subscribeTutorRegistrations,
  syncVerifiedAccountsToSupabase,
  updateInvoiceStatus,
  updateOwnPassword,
  updatePortalAccount,
  updateRegistrationStatus,
  updateTutorRegistrationStatus,
} from '../../../lib/supabase';
import { useVisibilityRevalidation } from '../../../hooks/useVisibilityRevalidation';
import { purgeExpiredRegistrationsAndInvoices } from '../../../utils/registrationExpiry';
import type { ActiveTutorItem } from '../TutorManagementSubTab';
import {
  AdminInvoiceItem,
  detectDistrictFromAddress,
  formatIndoDate,
} from '../invoiceHelpers';

export interface UseAdminDashboardDataParams {
  adminName?: string;
  adminEmail?: string;
  adminRole?: string;
}

function mapProfileToPortalCredential(profile: PortalProfile): PortalCredentialDoc {
  return {
    id: profile.id,
    role: profile.role === 'admin' ? 'admin' : profile.role,
    name: profile.name,
    identifier: profile.identifier,
    whatsapp: profile.whatsapp,
    summary: profile.summary,
    status: profile.status,
    subRole: profile.subRole,
    studentId: profile.studentId,
    tutorId: profile.tutorId,
    updatedAt: profile.updatedAt,
  };
}

export function useAdminDashboardData({
  adminName,
  adminEmail,
  adminRole,
}: UseAdminDashboardDataParams) {
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [invoices, setInvoices] = useState<AdminInvoiceItem[]>([]);
  const [managedStudents, setManagedStudents] = useState<ManagedStudent[]>([]);
  const [activeTutors, setActiveTutors] = useState<ActiveTutorRecord[]>([]);
  const [tutorRegistrations, setTutorRegistrations] = useState<TutorRegistrationRecord[]>([]);
  const [tutorAssignments, setTutorAssignments] = useState<TutorAssignmentRecord[]>([]);
  const [tutorVisits, setTutorVisits] = useState<TutorVisitRecord[]>([]);
  const [portalAccounts, setPortalAccounts] = useState<PortalCredentialDoc[]>([]);

  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [isLoadingTutorRegistrations, setIsLoadingTutorRegistrations] = useState<boolean>(true);
  const [isSyncingDb, setIsSyncingDb] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const resolvedSubRole: AdminSubRole =
    adminRole === 'super_admin' ||
    adminRole === 'finance' ||
    adminRole === 'academic'
      ? adminRole
      : 'admin';

  const adminCredential: AdminCredentialDoc = {
    email: adminEmail || 'admin@brightfuture.id',
    name: adminName || 'Admin Operasional',
    role: resolvedSubRole,
  };

  const notifyFeedback = useCallback((msg: string, duration = 4000) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), duration);
  }, []);

  const loadSupabaseData = useCallback(async () => {
    setIsLoadingData(true);
    setIsLoadingTutorRegistrations(true);
    try {
      const [regs, invs, students, tutors, tutorRegs, assignments, visits, profiles] =
        await Promise.all([
          fetchRegistrations(),
          fetchInvoices(),
          fetchManagedStudents(),
          fetchActiveTutors(),
          fetchTutorRegistrations(),
          fetchTutorAssignments(),
          fetchTutorVisits(),
          fetchAllPortalProfiles().catch(() => [] as PortalProfile[]),
        ]);

      setRegistrations(regs || []);
      setInvoices(invs || []);
      setManagedStudents(students || []);
      setActiveTutors(tutors || []);
      setTutorRegistrations(tutorRegs || []);
      setTutorAssignments(assignments || []);
      setTutorVisits(visits || []);
      setPortalAccounts((profiles || []).map(mapProfileToPortalCredential));
    } catch (error) {
      console.error('Gagal memuat data Admin dari Supabase:', error);
    } finally {
      setIsLoadingData(false);
      setIsLoadingTutorRegistrations(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    void loadSupabaseData();

    const unsubRegs = subscribeRegistrations(
      (data) => {
        if (!isMounted) return;
        setRegistrations(data || []);
        setIsLoadingData(false);
      },
      (err) => console.warn('Realtime registrations warning:', err)
    );

    const unsubInvoices = subscribeInvoices(
      (data) => {
        if (!isMounted) return;
        setInvoices(data || []);
      },
      (err) => console.warn('Realtime invoices warning:', err)
    );

    const unsubTutorRegs = subscribeTutorRegistrations(
      (data) => {
        if (!isMounted) return;
        setTutorRegistrations(data || []);
        setIsLoadingTutorRegistrations(false);
      },
      (err) => {
        if (!isMounted) return;
        console.warn('Realtime tutor registrations warning:', err);
        setIsLoadingTutorRegistrations(false);
      }
    );

    return () => {
      isMounted = false;
      unsubRegs();
      unsubInvoices();
      unsubTutorRegs();
    };
  }, [loadSupabaseData]);

  useVisibilityRevalidation(loadSupabaseData, true, 15000);

  // Auto-purge pendaftaran & invoice kadaluarsa (>24 jam)
  useEffect(() => {
    if (registrations.length === 0 && invoices.length === 0) return;
    const timer = setTimeout(() => {
      purgeExpiredRegistrationsAndInvoices({
        registrations,
        invoices,
        deleteRegistration,
        deleteInvoice,
      }).catch((err) => console.warn('[Auto-Purge 24h] Kendala pembersihan:', err));
    }, 1000);
    return () => clearTimeout(timer);
  }, [registrations, invoices]);

  useEffect(() => {
    const interval = setInterval(() => {
      purgeExpiredRegistrationsAndInvoices({
        registrations,
        invoices,
        deleteRegistration,
        deleteInvoice,
      }).catch((err) => console.warn('[Auto-Purge 24h Interval] Kendala pembersihan:', err));
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [registrations, invoices]);

  const handleSyncDatabase = async () => {
    setIsSyncingDb(true);
    try {
      const syncResult = await syncVerifiedAccountsToSupabase();
      await loadSupabaseData();
      if (syncResult.success) {
        notifyFeedback(
          `Sinkronisasi Supabase berhasil! (${syncResult.createdCount} akun baru disinkronkan)`
        );
      } else {
        notifyFeedback(syncResult.error || 'Sinkronisasi akun Supabase selesai.');
      }
    } catch (error) {
      console.error('Sync database error:', error);
      notifyFeedback('Gagal melakukan sinkronisasi dengan Supabase.');
    } finally {
      setIsSyncingDb(false);
    }
  };

  const handleUpdateAdminPassword = async (
    _oldPwd: string,
    newPwd: string
  ): Promise<{ success: boolean; error?: string }> => {
    return updateOwnPassword(newPwd);
  };

  const handleVerifyStudent = async (studentId: string) => {
    try {
      await updateRegistrationStatus(studentId, { paymentStatus: 'verified' });
      setRegistrations((prev) =>
        prev.map((item) =>
          item.studentId === studentId ? { ...item, paymentStatus: 'verified' } : item
        )
      );

      const reg = registrations.find((r) => r.studentId === studentId);
      if (reg) {
        const defaultTutorName = activeTutors[0]?.name || 'Belum Ditugaskan';
        const district = detectDistrictFromAddress(reg.homeAddress);
        const newManaged: ManagedStudent = {
          id: reg.studentId,
          studentName: reg.studentName,
          level: (reg.level || 'sd').toUpperCase(),
          grade:
            reg.level === 'sd'
              ? 'Kelas 4 SD'
              : reg.level === 'calistung'
              ? 'Transisi SD'
              : reg.level === 'smp'
              ? 'Kelas 8 SMP'
              : 'Kelas 12 SMA',
          schoolOrigin: 'Siswa Baru (Pendaftaran Online)',
          parentName: reg.parentName || 'Wali Murid',
          parentRelation: 'Wali',
          whatsapp: reg.whatsapp || '',
          address: reg.homeAddress || 'Kabupaten Magelang',
          district: district === 'Magelang' ? 'Secang' : district,
          tutorName: reg.assignedTutor || defaultTutorName,
          subjects: ['Tematik', 'Matematika'],
          packageSessions: reg.totalSessions || 8,
          completedSessions: 0,
          status: 'aktif',
          joinDate: new Date().toISOString().split('T')[0],
          lastEvaluationScore: 90,
          notes: `Terverifikasi dari pendaftaran online #${reg.invoiceNumber || ''}. Hari: ${
            Array.isArray(reg.selectedSchedule) ? reg.selectedSchedule.join(', ') : ''
          }`,
        };

        await saveManagedStudent(newManaged).catch((err) =>
          console.warn('Could not persist managed_student on verify:', err)
        );

        setManagedStudents((prev) => {
          if (prev.some((s) => s.id === reg.studentId)) return prev;
          return [newManaged, ...prev];
        });

        await syncVerifiedAccountsToSupabase().catch((err) =>
          console.warn('Could not auto-sync portal accounts:', err)
        );
      }

      notifyFeedback(`Siswa ${studentId} diverifikasi & akun login disinkronkan ke Supabase!`);
    } catch (err) {
      console.error(err);
      notifyFeedback('Gagal memperbarui status verifikasi ke Supabase.');
    }
  };

  const handleUpdateTutorRegistrationStatus = async (
    id: string,
    status: 'pending_review' | 'interview' | 'accepted' | 'rejected',
    notes?: string
  ) => {
    try {
      await updateTutorRegistrationStatus(id, status, notes);

      if (status === 'accepted') {
        const tutor = tutorRegistrations.find((item) => item.id === id);
        if (tutor) {
          const newActiveTutor: ActiveTutorRecord = {
            id: tutor.id,
            name: tutor.fullName,
            univ: tutor.education,
            spec: tutor.subjects,
            load: '0 Siswa Aktif',
            status: 'Tersedia',
            rating: 5.0,
            district: tutor.district,
            phone: tutor.whatsapp,
          };
          await saveActiveTutors([newActiveTutor]).catch((e) =>
            console.warn('Could not save active tutor:', e)
          );
          await syncVerifiedAccountsToSupabase().catch((e) =>
            console.warn('Could not auto-create tutor account:', e)
          );
        }
      }

      const statusLabels: Record<string, string> = {
        pending_review: 'Menunggu Review',
        interview: 'Tahap Wawancara',
        accepted: 'Diterima & Terakreditasi',
        rejected: 'Ditolak',
      };
      notifyFeedback(
        status === 'accepted'
          ? `Tutor #${id} resmi diterima & akun login aktif di Supabase!`
          : `Status pelamar #${id} berhasil diperbarui: ${statusLabels[status] || status}!`
      );
      setTutorRegistrations((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status, adminNotes: notes || item.adminNotes } : item
        )
      );
    } catch (err) {
      console.error(err);
      notifyFeedback('Gagal memperbarui status pelamar tutor ke Supabase.');
    }
  };

  const ensureActiveTutor = async (
    tutorName: string,
    tutorId?: string,
    tutorPhone?: string
  ): Promise<{ id: string; name: string; phone?: string }> => {
    const cleanName = tutorName.trim();
    const normName = cleanName.toLowerCase();
    const existingActive = activeTutors.find(
      (t) => (tutorId && t.id === tutorId) || t.name.trim().toLowerCase() === normName
    );
    if (existingActive) {
      return {
        id: existingActive.id,
        name: existingActive.name,
        phone: existingActive.phone || tutorPhone,
      };
    }

    const regMatch = tutorRegistrations.find((r) => r.fullName.trim().toLowerCase() === normName);
    const accMatch = portalAccounts.find(
      (a) => a.role === 'tutor' && a.name.trim().toLowerCase() === normName
    );
    const slug = normName.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const newId = tutorId || accMatch?.tutorId || regMatch?.id || slug || `tutor-${Date.now()}`;

    const newActive: ActiveTutorRecord = {
      id: newId,
      profileId: accMatch?.id,
      name: cleanName,
      univ: regMatch?.education || 'Mitra Pengajar Bright Future',
      spec: regMatch?.subjects || accMatch?.summary || 'Bimbingan Privat',
      load: '1 Siswa Aktif',
      status: 'Tersedia',
      rating: 5.0,
      district: regMatch?.district || 'Magelang',
      phone: tutorPhone || regMatch?.whatsapp || accMatch?.whatsapp,
      isNewAccepted: Boolean(regMatch),
    };

    await saveActiveTutors([newActive]);
    setActiveTutors((prev) => (prev.some((t) => t.id === newId) ? prev : [...prev, newActive]));
    return { id: newId, name: cleanName, phone: newActive.phone };
  };

  const handleSaveStudent = async (savedStudent: ManagedStudent) => {
    try {
      const hasTutor = Boolean(savedStudent.tutorName && savedStudent.tutorName !== 'Belum Ditugaskan');
      const existingActiveMatch = hasTutor
        ? activeTutors.find(
            (t) =>
              (savedStudent.tutorId && t.id === savedStudent.tutorId) ||
              t.name.trim().toLowerCase() === savedStudent.tutorName.trim().toLowerCase()
          )
        : undefined;

      let studentToSave: ManagedStudent = {
        ...savedStudent,
        tutorId: hasTutor ? existingActiveMatch?.id || savedStudent.tutorId : undefined,
      };

      await saveManagedStudent(studentToSave);

      if (hasTutor) {
        try {
          const resolved = await ensureActiveTutor(savedStudent.tutorName, studentToSave.tutorId);
          studentToSave = { ...studentToSave, tutorId: resolved.id, tutorName: resolved.name };

          const assignmentDoc: TutorAssignmentRecord = {
            id: studentToSave.id,
            studentId: studentToSave.id,
            studentName: studentToSave.studentName,
            tutorId: resolved.id,
            tutorName: resolved.name,
            tutorPhone: resolved.phone || '',
            district: studentToSave.district || 'Magelang',
            level: studentToSave.level || 'SD',
            grade: studentToSave.grade || 'Reguler',
            address: studentToSave.address || '',
            parentName: studentToSave.parentName || '',
            whatsapp: studentToSave.whatsapp || '',
            subjects: studentToSave.subjects || ['Bimbingan Privat Terpadu'],
            schedule: [],
            status: 'aktif',
            assignedAt: new Date().toISOString(),
            notes: studentToSave.notes || 'Diperbarui dari Manajemen Siswa.',
          };

          await saveTutorAssignmentAtomic(assignmentDoc, studentToSave);
          setTutorAssignments((prev) => {
            const rest = prev.filter((a) => a.studentId !== assignmentDoc.studentId);
            return [assignmentDoc, ...rest];
          });
        } catch (syncErr) {
          console.warn('Sinkronisasi penugasan tutor saat simpan siswa:', syncErr);
        }
      }

      setManagedStudents((prev) => {
        const idx = prev.findIndex((s) => s.id === studentToSave.id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = studentToSave;
          return updated;
        }
        return [studentToSave, ...prev];
      });

      notifyFeedback(`Data siswa ${studentToSave.studentName} berhasil disimpan ke Supabase!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'kesalahan tidak diketahui';
      console.warn('Gagal menyimpan perubahan siswa ke Supabase:', err);
      notifyFeedback(`Gagal menyimpan perubahan siswa ke Supabase: ${msg}`);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    setManagedStudents((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteManagedStudent(id);
      notifyFeedback('Data siswa & wali berhasil dihapus dari Supabase.');
    } catch (err) {
      console.warn('Gagal menghapus siswa dari Supabase:', err);
      notifyFeedback('Gagal menghapus siswa dari Supabase.');
    }
  };

  const handleAddSessionsConfirm = async (
    studentId: string,
    additionalSessions: number,
    updatedStatus: 'aktif' | 'perlu_perpanjang' | 'cuti'
  ) => {
    const currentStudent = managedStudents.find((s) => s.id === studentId);
    const updatedStudentToPersist = currentStudent
      ? {
          ...currentStudent,
          packageSessions: currentStudent.packageSessions + additionalSessions,
          status: updatedStatus,
        }
      : undefined;

    setManagedStudents((prev) =>
      prev.map((s) =>
        s.id === studentId
          ? {
              ...s,
              packageSessions: s.packageSessions + additionalSessions,
              status: updatedStatus,
            }
          : s
      )
    );

    if (updatedStudentToPersist) {
      try {
        await saveManagedStudent(updatedStudentToPersist);
        notifyFeedback(
          `Paket belajar siswa #${studentId} ditambah +${additionalSessions} sesi di Supabase!`
        );
      } catch (err) {
        console.warn('Gagal menyimpan penambahan sesi ke Supabase:', err);
        notifyFeedback('Gagal menyimpan penambahan sesi ke Supabase.');
      }
    }
  };

  const handleDeleteTutor = async (tutor: ActiveTutorItem, unassignStudents?: boolean) => {
    let deleteResult: { mode: 'deleted' | 'archived' };
    try {
      deleteResult = await deleteActiveTutor({ id: tutor.id, name: tutor.name });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'kesalahan tidak diketahui';
      console.warn('Gagal menghapus active tutor dari Supabase:', e);
      notifyFeedback(`Gagal menghapus tutor ${tutor.name}: ${msg}`);
      return;
    }

    try {
      await deleteTutorRegistrationsByIdOrName(tutor.id, tutor.name);
    } catch (e) {
      console.warn('Gagal membersihkan pendaftaran tutor dari Supabase:', e);
    }

    const normTutorName = tutor.name.trim().toLowerCase();
    setActiveTutors((prev) =>
      prev.filter(
        (t) =>
          t.name.trim().toLowerCase() !== normTutorName && (tutor.id ? t.id !== tutor.id : true)
      )
    );
    setTutorRegistrations((prev) =>
      prev.filter(
        (r) =>
          (tutor.id ? r.id !== tutor.id : true) && r.fullName.trim().toLowerCase() !== normTutorName
      )
    );

    let unassignedCount = 0;
    if (unassignStudents) {
      const affectedStudents = managedStudents.filter(
        (s) => (s.tutorName || '').trim().toLowerCase() === normTutorName
      );
      unassignedCount = affectedStudents.length;

      for (const student of affectedStudents) {
        const updatedStudent: ManagedStudent = {
          ...student,
          tutorName: 'Belum Ditugaskan',
        };
        try {
          await saveManagedStudent(updatedStudent);
          await deleteTutorAssignment(student.id);
        } catch (e) {
          console.warn('Gagal melepaskan penugasan siswa:', e);
        }
      }

      setManagedStudents((prev) =>
        prev.map((s) =>
          (s.tutorName || '').trim().toLowerCase() === normTutorName
            ? { ...s, tutorName: 'Belum Ditugaskan' }
            : s
        )
      );

      setTutorAssignments((prev) =>
        prev.filter((a) => (a.tutorName || '').trim().toLowerCase() !== normTutorName)
      );
    }

    if (deleteResult.mode === 'archived') {
      notifyFeedback(
        `Tutor ${tutor.name} dinonaktifkan (diarsipkan) agar riwayat honor tetap aman${
          unassignedCount > 0 ? ` & ${unassignedCount} siswa dialihkan ke Belum Ditugaskan` : ''
        }.`
      );
      return;
    }

    notifyFeedback(
      unassignedCount > 0
        ? `Tutor ${tutor.name} dihapus & ${unassignedCount} siswa dialihkan ke Belum Ditugaskan.`
        : `Tutor ${tutor.name} berhasil dihapus dari sistem!`
    );
  };

  const handleDeleteTutorVisit = async (visitId: string) => {
    try {
      await deleteTutorVisit(visitId);
      setTutorVisits((prev) => prev.filter((v) => v.id !== visitId));
      notifyFeedback(`Jadwal kunjungan #${visitId} berhasil dihapus dari Supabase.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus jadwal kunjungan dari Supabase.';
      console.warn('Gagal menghapus jadwal kunjungan dari Supabase:', err);
      notifyFeedback(msg);
    }
  };

  const handlePublishInvoice = async (newInv: AdminInvoiceItem) => {
    setInvoices((prev) => [newInv, ...prev]);
    try {
      await saveInvoice(newInv);
      notifyFeedback(`Invoice ${newInv.inv} untuk ${newInv.studentName} tersimpan ke Supabase!`);
    } catch (err) {
      console.error('Save invoice error:', err);
      notifyFeedback('Gagal menyimpan invoice ke Supabase.');
    }
  };

  const handleToggleInvoiceStatus = async (invNum: string) => {
    const target = invoices.find((i) => i.inv === invNum);
    const nextStatus = target?.status === 'LUNAS' ? 'PENDING' : 'LUNAS';

    setInvoices((prev) =>
      prev.map((item) => (item.inv === invNum ? { ...item, status: nextStatus } : item))
    );

    try {
      await updateInvoiceStatus(invNum, nextStatus);
      notifyFeedback(`Status invoice ${invNum} diperbarui di Supabase (${nextStatus})!`);
    } catch (err) {
      console.error('Update invoice status error:', err);
      notifyFeedback('Gagal memperbarui status invoice ke Supabase.');
    }
  };

  const handleDeleteInvoice = async (invNum: string) => {
    if (!window.confirm(`Hapus invoice ${invNum} dari database Supabase?`)) return;
    setInvoices((prev) => prev.filter((item) => item.inv !== invNum));
    try {
      await deleteInvoice(invNum);
      notifyFeedback(`Invoice ${invNum} telah dihapus dari Supabase.`);
    } catch (err) {
      console.error('Delete invoice error:', err);
      notifyFeedback('Gagal menghapus invoice dari Supabase.');
    }
  };

  const handleAssignTutorToStudent = async (
    studentId: string,
    tutorName: string,
    tutorId?: string,
    tutorPhone?: string
  ) => {
    try {
      const resolvedTutor = await ensureActiveTutor(tutorName, tutorId, tutorPhone);
      const effectiveTutorId = resolvedTutor.id;
      const effectiveTutorName = resolvedTutor.name;
      const effectiveTutorPhone = tutorPhone || resolvedTutor.phone || '';

      const existingStudent = managedStudents.find((s) => s.id === studentId);
      const reg = registrations.find((r) => r.studentId === studentId);

      let studentForAssignment: ManagedStudent | undefined = existingStudent
        ? { ...existingStudent, tutorName: effectiveTutorName, tutorId: effectiveTutorId }
        : undefined;

      if (!studentForAssignment && reg) {
        const detectedDistrict = detectDistrictFromAddress(reg.homeAddress);
        const safeLevel = (reg.level || 'SD').toUpperCase();
        studentForAssignment = {
          id: reg.studentId,
          studentName: reg.studentName || 'Calon Siswa',
          level: safeLevel,
          grade: safeLevel.toLowerCase() === 'sd' ? 'Kelas 4 SD' : 'Reguler',
          schoolOrigin: 'Siswa Terdaftar Web',
          parentName: reg.parentName || 'Wali Murid',
          parentRelation: 'Ibu',
          whatsapp: reg.whatsapp || '',
          address: reg.homeAddress || 'Kabupaten Magelang',
          district: detectedDistrict,
          tutorId: effectiveTutorId,
          tutorName: effectiveTutorName,
          subjects: ['Bimbingan Privat Terpadu'],
          packageSessions: reg.totalSessions || 8,
          completedSessions: 0,
          status: 'aktif',
          joinDate: new Date().toISOString().split('T')[0],
          notes: 'Dipasangkan via Smart Dispatch Magelang & tersimpan di Supabase.',
        };
      }

      const assignmentDoc: TutorAssignmentRecord = {
        id: studentId,
        studentId,
        studentName: studentForAssignment?.studentName || reg?.studentName || 'Siswa',
        tutorId: effectiveTutorId,
        tutorName: effectiveTutorName,
        tutorPhone: effectiveTutorPhone,
        district: studentForAssignment?.district || 'Magelang',
        level: studentForAssignment?.level || reg?.level || 'SD',
        grade: studentForAssignment?.grade || 'Reguler',
        address: studentForAssignment?.address || reg?.homeAddress || '',
        parentName: studentForAssignment?.parentName || reg?.parentName || '',
        whatsapp: studentForAssignment?.whatsapp || reg?.whatsapp || '',
        subjects: studentForAssignment?.subjects || ['Bimbingan Privat Terpadu'],
        schedule: reg?.selectedSchedule || [],
        status: 'aktif',
        assignedAt: new Date().toISOString(),
        notes: 'Dipasangkan via Smart Dispatch Magelang.',
      };

      await saveTutorAssignmentAtomic(assignmentDoc, studentForAssignment);

      if (studentForAssignment) {
        setManagedStudents((prev) => {
          const exists = prev.some((s) => s.id === studentForAssignment!.id);
          if (!exists) return [studentForAssignment!, ...prev];
          return prev.map((s) =>
            s.id === studentId ? { ...s, tutorName: effectiveTutorName, tutorId: effectiveTutorId } : s
          );
        });
      }

      if (reg) {
        setRegistrations((prev) =>
          prev.map((r) =>
            r.studentId === studentId
              ? {
                  ...r,
                  assignedTutorId: effectiveTutorId,
                  assignedTutor: effectiveTutorName,
                  assignedAt: assignmentDoc.assignedAt,
                }
              : r
          )
        );
      }

      setTutorAssignments((prev) => {
        const rest = prev.filter((a) => a.studentId !== studentId);
        return [assignmentDoc, ...rest];
      });

      notifyFeedback(
        `Tutor ${effectiveTutorName} berhasil dipasangkan secara atomik (siswa #${studentId})!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'kesalahan tidak diketahui';
      console.error('Gagal menyimpan penugasan tutor atomik:', err);
      notifyFeedback(`Gagal menyimpan penugasan tutor ke Supabase: ${msg}`);
      throw err;
    }
  };

  // Account management handlers for AccountManagementSubTab
  const handleUpdatePortalPassword = async (
    docId: string,
    newPwd: string
  ): Promise<{ success: boolean; error?: string }> => {
    return updatePortalAccount(docId, { password: newPwd });
  };

  const handleCreateAccount = async (
    accountData: Omit<PortalCredentialDoc, 'id'> & { id?: string }
  ): Promise<{ success: boolean; id?: string; error?: string }> => {
    const res = await createPortalAccount({
      name: accountData.name,
      role: accountData.role === 'admin' ? 'admin' : accountData.role,
      subRole: accountData.subRole ?? undefined,
      identifier: accountData.identifier,
      whatsapp: accountData.whatsapp,
      password: accountData.password || '123456789',
      summary: accountData.summary,
      studentId: accountData.studentId,
      tutorId: accountData.tutorId,
    });
    if (res.success && res.user) {
      setPortalAccounts((prev) => [mapProfileToPortalCredential(res.user!), ...prev]);
      return { success: true, id: res.user.id };
    }
    return { success: false, error: res.error };
  };

  const handleEditAccount = async (
    docId: string,
    updates: Partial<PortalCredentialDoc>
  ): Promise<{ success: boolean; error?: string }> => {
    const res = await updatePortalAccount(docId, {
      name: updates.name,
      role: updates.role === 'admin' ? 'admin' : updates.role,
      subRole: updates.subRole ?? undefined,
      identifier: updates.identifier,
      whatsapp: updates.whatsapp,
      password: updates.password,
      summary: updates.summary,
      status: updates.status as any,
    });
    if (res.success) {
      setPortalAccounts((prev) =>
        prev.map((acc) => (acc.id === docId ? { ...acc, ...updates } : acc))
      );
    }
    return res;
  };

  const handleDeleteAccount = async (
    docId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const res = await deletePortalAccount(docId);
    if (res.success) {
      setPortalAccounts((prev) => prev.filter((acc) => acc.id !== docId));
    }
    return res;
  };

  const handleUpdateRole = async (
    docId: string,
    newRole: string
  ): Promise<{ success: boolean; error?: string }> => {
    const validRole =
      newRole === 'tutor' || newRole === 'siswa' || newRole === 'orang_tua'
        ? newRole
        : 'admin';
    const subRole: AdminSubRole | undefined =
      newRole === 'super_admin' ||
      newRole === 'admin' ||
      newRole === 'finance' ||
      newRole === 'academic'
        ? newRole
        : undefined;

    const res = await updatePortalAccount(docId, { role: validRole, subRole });
    if (res.success) {
      setPortalAccounts((prev) =>
        prev.map((acc) => (acc.id === docId ? { ...acc, role: validRole, subRole } : acc))
      );
    }
    return res;
  };

  return {
    registrations,
    setRegistrations,
    invoices,
    managedStudents,
    activeTutors,
    tutorRegistrations,
    setTutorRegistrations,
    tutorAssignments,
    tutorVisits,
    portalAccounts,
    adminCredential,
    isLoadingData,
    isLoadingTutorRegistrations,
    isSyncingDb,
    actionFeedback,
    notifyFeedback,
    loadSupabaseData,
    handleSyncDatabase,
    handleUpdateAdminPassword,
    handleVerifyStudent,
    handleUpdateTutorRegistrationStatus,
    handleSaveStudent,
    handleDeleteStudent,
    handleAddSessionsConfirm,
    handleDeleteTutor,
    handleDeleteTutorVisit,
    handlePublishInvoice,
    handleToggleInvoiceStatus,
    handleDeleteInvoice,
    handleAssignTutorToStudent,
    handleUpdatePortalPassword,
    handleCreateAccount,
    handleEditAccount,
    handleDeleteAccount,
    handleUpdateRole,
    formatIndoDate,
  };
}
