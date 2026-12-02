import React, { useState } from 'react';
import type {
  RegistrationRecord,
  TutorRegistrationRecord,
} from '../types/database';
import { DispatchableStudent, DispatchableTutor } from '../utils/tutorDispatch';
import { generateAndDownloadInvoicePdf } from '../utils/generateInvoicePdf';
import { isMaintenanceActive } from '../utils/maintenanceManager';
import { isInvoiceExpired, isRegistrationExpired } from '../utils/registrationExpiry';
import { ManagedStudent } from './admin/studentData';
import { AccountManagementSubTab } from './admin/AccountManagementSubTab';
import { StudentVerificationSubTab } from './admin/StudentVerificationSubTab';
import { StudentManagementSubTab } from './admin/StudentManagementSubTab';
import { StudentDetailModal } from './admin/StudentDetailModal';
import { StudentFormModal } from './admin/StudentFormModal';
import { RegistrationSlipModal } from './admin/RegistrationSlipModal';
import { AddSessionsModal } from './admin/AddSessionsModal';
import { TutorVerificationSubTab } from './admin/TutorVerificationSubTab';
import { TutorManagementSubTab } from './admin/TutorManagementSubTab';
import { TutorApplicantDetailModal } from './admin/TutorApplicantDetailModal';
import { TutorDispatchModal } from './admin/TutorDispatchModal';
import { ModuleReviewSubTab } from './admin/ModuleReviewSubTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminBillingTab } from './admin/AdminBillingTab';
import { AdminPayrollTab } from './admin/AdminPayrollTab';
import { AdminMaintenanceTab } from './admin/AdminMaintenanceTab';
import {
  InvoiceSlipModal,
  QuickCreateInvoiceModal,
  QuickScheduleModal,
  RegistrationDetailModal,
} from './admin/AdminInvoiceModals';
import { useAdminDashboardData } from './admin/hooks/useAdminDashboardData';
import {
  AdminInvoiceItem,
  buildInvoiceWhatsappUrl,
  calculateInvoiceDynamicStatus,
  ComputedInvoiceStatus,
  detectDistrictFromAddress,
  formatIndoDate,
  getAdminMonogram,
  parseInvoiceIssueDate,
} from './admin/invoiceHelpers';

export {
  getAdminMonogram,
  parseInvoiceIssueDate,
  formatIndoDate,
  calculateInvoiceDynamicStatus,
};
export type { AdminInvoiceItem, ComputedInvoiceStatus };

export interface AdminDashboardProps {
  onLogout: () => void;
  onViewLanding: () => void;
  adminName?: string;
  adminEmail?: string;
  adminRole?: string;
}

type TabType =
  | 'ringkasan'
  | 'jadwal'
  | 'siswa'
  | 'tutor'
  | 'mapel'
  | 'presensi'
  | 'nilai'
  | 'lkpd'
  | 'bank_soal'
  | 'video'
  | 'tagihan'
  | 'midtrans'
  | 'terlambat'
  | 'laporan'
  | 'promo'
  | 'sertifikat'
  | 'akun'
  | 'honor'
  | 'maintenance';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onLogout,
  onViewLanding,
  adminName,
  adminEmail,
  adminRole,
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabType>('ringkasan');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedFilterRegion, setSelectedFilterRegion] = useState<string>(
    'Semua Wilayah Magelang'
  );

  // Sub-menus & modals
  const [isStudentMenuExpanded, setIsStudentMenuExpanded] = useState<boolean>(true);
  const [studentSubTab, setStudentSubTab] = useState<'verifikasi' | 'manajemen'>('verifikasi');
  const [tutorSubTab, setTutorSubTab] = useState<'aktif' | 'verifikasi'>('aktif');
  const [visitFilter, setVisitFilter] = useState<'aktif' | 'riwayat' | 'semua'>('aktif');
  const [midtransSubTab, setMidtransSubTab] = useState<'transaksi' | 'pengaturan'>('transaksi');

  const [selectedRegistration, setSelectedRegistration] =
    useState<RegistrationRecord | null>(null);
  const [selectedSlipRegistration, setSelectedSlipRegistration] =
    useState<RegistrationRecord | null>(null);
  const [selectedTutorApplicant, setSelectedTutorApplicant] =
    useState<TutorRegistrationRecord | null>(null);

  const [selectedStudentForProfile, setSelectedStudentForProfile] =
    useState<ManagedStudent | null>(null);
  const [selectedStudentForEdit, setSelectedStudentForEdit] =
    useState<ManagedStudent | null>(null);
  const [isStudentFormOpen, setIsStudentFormOpen] = useState<boolean>(false);
  const [selectedStudentForSessions, setSelectedStudentForSessions] =
    useState<ManagedStudent | null>(null);
  const [isAddSessionsOpen, setIsAddSessionsOpen] = useState<boolean>(false);

  const [selectedStudentForDispatch, setSelectedStudentForDispatch] =
    useState<DispatchableStudent | null>(null);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState<boolean>(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState<boolean>(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState<boolean>(false);
  const [selectedInvoiceForDetail, setSelectedInvoiceForDetail] =
    useState<AdminInvoiceItem | null>(null);

  const {
    registrations,
    invoices,
    managedStudents,
    activeTutors,
    tutorRegistrations,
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
  } = useAdminDashboardData({ adminName, adminEmail, adminRole });

  const activeAdminName = adminName || 'Super Admin';
  const activeAdminEmail = adminEmail || adminCredential.email || 'admin@brightfuture.id';
  const activeAdminRole = adminRole || adminCredential.role || 'admin';
  const activeMonogram = getAdminMonogram(activeAdminName);
  const roleLabel =
    activeAdminRole === 'super_admin'
      ? 'Super Admin'
      : activeAdminRole === 'finance'
      ? 'Admin Keuangan'
      : activeAdminRole === 'academic'
      ? 'Admin Akademik'
      : 'Admin';
  const roleSubtitle =
    activeAdminRole === 'super_admin' ? 'Super Admin Operasional' : 'Admin Operasional';

  const isRegVerified = (r: RegistrationRecord) =>
    r.paymentStatus === 'verified' || r.paymentStatus === 'paid';
  const pendingCount = registrations.filter(
    (r) => !isRegistrationExpired(r) && !isRegVerified(r)
  ).length;
  const HISTORY_VISIT_STATUSES = new Set([
    'selesai',
    'dibatalkan',
    'dibatalkan_tutor',
    'dibatalkan_administratif',
  ]);
  const activeTutorVisits = tutorVisits.filter((v) => !HISTORY_VISIT_STATUSES.has(v.status));
  const historyTutorVisits = tutorVisits.filter((v) => HISTORY_VISIT_STATUSES.has(v.status));
  const filteredTutorVisits =
    visitFilter === 'aktif'
      ? activeTutorVisits
      : visitFilter === 'riwayat'
      ? historyTutorVisits
      : tutorVisits;
  const pendingTutorCount = tutorRegistrations.filter(
    (r) => r.status === 'pending_review'
  ).length;
  const acceptedTutorApplicants = tutorRegistrations.filter((r) => r.status === 'accepted');
  const uniqueAcceptedApplicants = acceptedTutorApplicants.filter(
    (app) => !activeTutors.some((t) => t.name.toLowerCase() === app.fullName.toLowerCase())
  );
  const totalActiveTutorsCount = activeTutors.length + uniqueAcceptedApplicants.length;

  const accountTutors = portalAccounts.filter(
    (p) =>
      p.role === 'tutor' &&
      p.status === 'active' &&
      !activeTutors.some((t) => t.name.toLowerCase() === p.name.toLowerCase()) &&
      !uniqueAcceptedApplicants.some((app) => app.fullName.toLowerCase() === p.name.toLowerCase())
  );

  const candidateDispatchTutors: DispatchableTutor[] = [
    ...activeTutors.map((t) => ({
      id: t.id,
      name: t.name,
      district: t.district?.split('&')[0]?.trim() || 'Magelang',
      spec: t.spec,
      univ: t.univ,
      status: t.status,
      rating: t.rating,
      phone: t.phone,
    })),
    ...uniqueAcceptedApplicants.map((app) => ({
      id: app.id,
      name: app.fullName,
      district: app.district,
      spec: app.subjects,
      univ: app.education,
      status: 'Tersedia',
      rating: 5.0,
      phone: app.whatsapp,
    })),
    ...accountTutors.map((p) => ({
      id: p.tutorId || (p.id ? `tutor-${p.id.slice(0, 12)}` : `tutor-${p.identifier}`),
      name: p.name,
      district: 'Magelang',
      spec: p.summary || 'Bimbingan Privat',
      univ: 'Mitra Pengajar Bright Future',
      status: 'Tersedia',
      rating: 5.0,
      phone: p.whatsapp,
    })),
  ];

  const handleExportStudents = (format: 'excel' | 'csv' | 'pdf') => {
    if (format === 'csv' || format === 'excel') {
      const headers = [
        'ID Siswa',
        'Nama Siswa',
        'Jenjang',
        'Kelas',
        'Wali Murid',
        'WhatsApp',
        'Kecamatan',
        'Alamat',
        'Tutor',
        'Paket Sesi',
        'Sesi Selesai',
        'Status',
      ];
      const rows = managedStudents.map((s) => [
        s.id,
        `"${s.studentName}"`,
        s.level,
        `"${s.grade}"`,
        `"${s.parentName}"`,
        s.whatsapp,
        s.district,
        `"${s.address}"`,
        `"${s.tutorName}"`,
        s.packageSessions,
        s.completedSessions,
        s.status,
      ]);
      const csvContent =
        'data:text/csv;charset=utf-8,' +
        [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute(
        'download',
        `Data_Siswa_BrightFuture_Magelang_${new Date().toISOString().split('T')[0]}.${
          format === 'csv' ? 'csv' : 'xls'
        }`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      notifyFeedback(`Data ${managedStudents.length} siswa diekspor ke ${format.toUpperCase()}!`);
    } else {
      window.print();
      notifyFeedback('Menyiapkan tampilan cetak / PDF Data Siswa...');
    }
  };

  const handleSendInvoiceWA = (inv: AdminInvoiceItem) => {
    window.open(buildInvoiceWhatsappUrl(inv), '_blank');
  };

  const handleDownloadInvoicePdf = async (inv: AdminInvoiceItem) => {
    try {
      await generateAndDownloadInvoicePdf(inv);
      notifyFeedback(`Invoice ${inv.inv} berhasil diunduh dalam format PDF!`);
    } catch (err) {
      console.error('Error generating PDF:', err);
      notifyFeedback('Gagal mengunduh PDF, silakan coba lagi.');
    }
  };

  const handleOpenDispatchForManagedStudent = (student: ManagedStudent) => {
    setSelectedStudentForDispatch({
      id: student.id,
      studentName: student.studentName,
      level: student.level,
      grade: student.grade,
      district: student.district,
      address: student.address,
      whatsapp: student.whatsapp,
      parentName: student.parentName,
      subjects: student.subjects,
    });
    setIsDispatchModalOpen(true);
  };

  const handleOpenDispatchForRegistration = (reg: RegistrationRecord) => {
    const safeLevel = (reg.level || 'SD').toUpperCase();
    setSelectedStudentForDispatch({
      id: reg.studentId,
      studentName: reg.studentName || 'Calon Siswa',
      level: safeLevel,
      grade:
        safeLevel.toLowerCase() === 'sd'
          ? 'Kelas 4 SD'
          : safeLevel.toLowerCase() === 'calistung'
          ? 'Transisi SD'
          : 'Reguler',
      district: detectDistrictFromAddress(reg.homeAddress),
      address: reg.homeAddress || 'Kabupaten Magelang',
      whatsapp: reg.whatsapp || '',
      parentName: reg.parentName || 'Wali Murid',
      selectedSchedule: Array.isArray(reg.selectedSchedule) ? reg.selectedSchedule : [],
    });
    setIsDispatchModalOpen(true);
  };

  const validInvoices = invoices.filter((i) => !isInvoiceExpired(i));
  const overdueInvoicesCount = invoices.filter(
    (i) => calculateInvoiceDynamicStatus(i).isOverdue
  ).length;

  return (
    <div className="bg-[#FAF7F1] font-sans text-[#2A2823] min-h-screen selection:bg-[#EFC9AE] selection:text-[#6b2702] relative">
      {actionFeedback && (
        <div className="fixed top-5 right-5 z-60 bg-[#284230] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 text-sm animate-bounce">
          <span className="material-symbols-outlined text-green-400">check_circle</span>
          <span className="font-semibold">{actionFeedback}</span>
        </div>
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed left-0 top-0 h-screen bg-[#f6f3ed]/95 backdrop-blur-2xl z-50 flex flex-col shadow-[0_1px_12px_rgba(42,40,35,0.06)] transition-all duration-300 ease-in-out border-r border-[#2A2823]/10 ${
          isSidebarCollapsed ? 'w-20' : 'w-72'
        }`}
      >
        <div className="h-20 px-4 flex items-center justify-between shrink-0 bg-[#f0eee8]/70 border-b border-[#2A2823]/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.svg"
              alt="Bright Future Logo"
              className="h-9 w-9 shrink-0 object-contain rounded-xl shadow-xs"
            />
            {!isSidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-base text-[#284230] font-bold leading-none truncate">
                  Bright Future
                </span>
                <span className="text-[10px] text-[#6B675F] uppercase tracking-widest mt-1 font-semibold truncate">
                  Operational Hub
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="w-8 h-8 rounded-xl bg-white/90 text-[#6B675F] hover:text-[#284230] hover:bg-[#ebe8e2] transition-all flex items-center justify-center shadow-xs shrink-0 cursor-pointer"
            title={isSidebarCollapsed ? 'Perluas Sidebar' : 'Lipat Sidebar'}
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isSidebarCollapsed ? 'menu' : 'menu_open'}
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Category 1 */}
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <div className="px-2 py-1 text-[11px] uppercase tracking-wider text-[#6B675F] font-bold">
                Utama &amp; Operasional
              </div>
            )}
            <button
              onClick={() => setActiveTab('ringkasan')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'ringkasan'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">dashboard</span>
                {!isSidebarCollapsed && <span>Ringkasan Dashboard</span>}
              </div>
            </button>

            <button
              onClick={() => setActiveTab('jadwal')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'jadwal'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">calendar_month</span>
                {!isSidebarCollapsed && <span>Jadwal &amp; Penugasan</span>}
              </div>
              {!isSidebarCollapsed && (
                <span className="px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[11px] font-bold">
                  {activeTutorVisits.length}
                </span>
              )}
            </button>

            <div>
              <button
                onClick={() => {
                  setActiveTab('siswa');
                  if (!isSidebarCollapsed) setIsStudentMenuExpanded(!isStudentMenuExpanded);
                }}
                className={`w-full flex items-center ${
                  isSidebarCollapsed ? 'justify-center' : 'justify-between'
                } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                  activeTab === 'siswa'
                    ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                    : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
                }`}
                title="Data Siswa & Wali"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="material-symbols-outlined text-[20px] shrink-0">groups</span>
                  {!isSidebarCollapsed && <span className="truncate">Data Siswa &amp; Wali</span>}
                </div>
                {!isSidebarCollapsed && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {pendingCount > 0 ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        {pendingCount}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[#f0eee8] text-[#284230]">
                        {managedStudents.length}
                      </span>
                    )}
                    <span className="material-symbols-outlined text-[16px]">
                      {isStudentMenuExpanded ? 'expand_less' : 'expand_more'}
                    </span>
                  </div>
                )}
              </button>

              {!isSidebarCollapsed && isStudentMenuExpanded && (
                <div className="ml-4 pl-2.5 border-l-2 border-[#2A2823]/15 mt-1 space-y-1">
                  <button
                    onClick={() => {
                      setActiveTab('siswa');
                      setStudentSubTab('verifikasi');
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      activeTab === 'siswa' && studentSubTab === 'verifikasi'
                        ? 'bg-[#284230] text-white font-bold shadow-xs'
                        : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="material-symbols-outlined text-[16px] shrink-0">
                        how_to_reg
                      </span>
                      <span className="truncate">Verifikasi Pendaftaran</span>
                    </div>
                    {pendingCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-bold shrink-0">
                        {pendingCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('siswa');
                      setStudentSubTab('manajemen');
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                      activeTab === 'siswa' && studentSubTab === 'manajemen'
                        ? 'bg-[#284230] text-white font-bold shadow-xs'
                        : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="material-symbols-outlined text-[16px] shrink-0">
                        manage_accounts
                      </span>
                      <span className="truncate">Manajemen Siswa &amp; Wali</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded-full bg-[#f0eee8] text-[#284230] text-[9px] font-bold shrink-0">
                      {managedStudents.length}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setActiveTab('tutor')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'tutor'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">school</span>
                {!isSidebarCollapsed && <span>Data Tutor</span>}
              </div>
              {!isSidebarCollapsed &&
                (pendingTutorCount > 0 ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                    {pendingTutorCount} Baru
                  </span>
                ) : (
                  <span className="text-[11px] text-[#6B675F] font-semibold">
                    {totalActiveTutorsCount}
                  </span>
                ))}
            </button>

            <button
              onClick={() => setActiveTab('mapel')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'mapel'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">auto_stories</span>
                {!isSidebarCollapsed && <span>Kelas &amp; Mapel SD UMUM</span>}
              </div>
            </button>
          </div>

          {/* Category 2 */}
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <div className="px-2 py-1 text-[11px] uppercase tracking-wider text-[#6B675F] font-bold">
                Akademik &amp; LMS
              </div>
            )}
            <button
              onClick={() => setActiveTab('honor')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'} px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${activeTab === 'honor' ? 'bg-[#3F5A46] text-white shadow-sm font-bold' : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'}`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">payments</span>
                {!isSidebarCollapsed && <span>Honor Tutor</span>}
              </div>
            </button>

            <button
              onClick={() => setActiveTab('presensi')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'presensi'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">fact_check</span>
                {!isSidebarCollapsed && <span>Presensi Kunjungan (GPS)</span>}
              </div>
            </button>

            <button
              onClick={() => setActiveTab('nilai')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'nilai'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">monitoring</span>
                {!isSidebarCollapsed && <span>Nilai &amp; Perkembangan</span>}
              </div>
            </button>

            <button
              onClick={() => setActiveTab('lkpd')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'lkpd'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">menu_book</span>
                {!isSidebarCollapsed && <span>Materi &amp; LKPD Fisik</span>}
              </div>
            </button>
          </div>

          {/* Category 3 */}
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <div className="px-2 py-1 text-[11px] uppercase tracking-wider text-[#6B675F] font-bold">
                Keuangan &amp; Midtrans
              </div>
            )}
            <button
              onClick={() => setActiveTab('tagihan')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'tagihan'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">receipt_long</span>
                {!isSidebarCollapsed && <span>Tagihan &amp; Invoice</span>}
              </div>
            </button>

            <button
              onClick={() => setActiveTab('midtrans')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'midtrans'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">
                  account_balance_wallet
                </span>
                {!isSidebarCollapsed && <span>Transaksi Midtrans</span>}
              </div>
              {!isSidebarCollapsed && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('terlambat')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'terlambat'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-[#C1683F] shrink-0">
                  warning
                </span>
                {!isSidebarCollapsed && <span>Tagihan Terlambat</span>}
              </div>
              {!isSidebarCollapsed && overdueInvoicesCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#EFC9AE] text-[#6b2702] text-[11px] font-bold animate-pulse">
                  {overdueInvoicesCount}
                </span>
              )}
            </button>
          </div>

          {/* Category 4 */}
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <div className="px-2 py-1 text-[11px] uppercase tracking-wider text-[#6B675F] font-bold">
                Pengaturan &amp; Info
              </div>
            )}
            <button
              onClick={() => setActiveTab('akun')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'akun'
                  ? 'bg-[#3F5A46] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">
                  admin_panel_settings
                </span>
                {!isSidebarCollapsed && <span>Akun &amp; Hak Akses</span>}
              </div>
            </button>

            <button
              data-testid="nav-maintenance"
              onClick={() => setActiveTab('maintenance')}
              className={`w-full flex items-center ${
                isSidebarCollapsed ? 'justify-center' : 'justify-between'
              } px-3 py-2.5 rounded-xl transition-all font-semibold text-xs sm:text-sm cursor-pointer ${
                activeTab === 'maintenance'
                  ? 'bg-[#C1683F] text-white shadow-sm font-bold'
                  : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">construction</span>
                {!isSidebarCollapsed && <span>Status &amp; Maintenance</span>}
              </div>
              {!isSidebarCollapsed && isMaintenanceActive() && (
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
              )}
            </button>
          </div>
        </div>

        {/* User Profile */}
        <div className="p-3 shrink-0 bg-[#f0eee8]/60 border-t border-[#2A2823]/10">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-white/80 shadow-xs">
            <div className="w-9 h-9 shrink-0 rounded-full bg-[#c8ebce] flex items-center justify-center text-[#284230] font-bold text-sm">
              {activeMonogram}
            </div>
            {!isSidebarCollapsed && (
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs text-[#2A2823] font-bold truncate">{activeAdminName}</span>
                <span className="text-[10px] text-[#6B675F] truncate">{roleSubtitle}</span>
              </div>
            )}
            <button
              onClick={onLogout}
              className="p-1 text-[#6B675F] hover:text-red-600 transition-colors cursor-pointer"
              title="Keluar dari Dashboard"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div
        className={`transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'pl-20' : 'pl-72'
        }`}
      >
        <header
          className={`fixed top-0 right-0 h-20 bg-[#FAF7F1]/85 backdrop-blur-xl shadow-xs z-40 flex items-center justify-between px-6 transition-all duration-300 border-b border-[#2A2823]/10 ${
            isSidebarCollapsed ? 'left-20' : 'left-72'
          }`}
        >
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <div className="relative w-full flex items-center">
              <span className="material-symbols-outlined absolute left-3 text-[#6B675F] text-[20px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari data siswa, tutor, nomor invoice (BF-INV-...)..."
                className="w-full pl-10 pr-4 py-2.5 bg-white text-[#2A2823] text-xs sm:text-sm rounded-xl shadow-xs placeholder:text-[#6B675F]/70 focus:outline-none focus:ring-2 focus:ring-[#6F8F76] transition-all border border-[#2A2823]/10"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsScheduleModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C1683F] text-white hover:bg-[#a8552f] text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">add_circle</span>
              <span>+ Jadwal Kunjungan</span>
            </button>

            <button
              onClick={() => setIsInvoiceModalOpen(true)}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-[#3F5A46] border border-[#2A2823]/10 hover:bg-[#ebe8e2] text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">receipt</span>
              <span>+ Buat Tagihan</span>
            </button>

            <div className="h-6 w-px bg-[#2A2823]/10 mx-1"></div>

            <button
              onClick={onViewLanding}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-[#284230] border border-[#284230]/20 hover:bg-[#c8ebce]/30 text-xs font-bold transition-all cursor-pointer"
              title="Lihat Tampilan Website Publik"
            >
              <span className="material-symbols-outlined text-[17px]">travel_explore</span>
              <span className="hidden lg:inline">Web Publik</span>
            </button>

            <div className="relative">
              <button
                onClick={() => {
                  void loadSupabaseData();
                  notifyFeedback('Data Supabase berhasil dimuat ulang!');
                }}
                className="relative p-2 rounded-xl bg-white text-[#2A2823] hover:bg-[#ebe8e2] transition-colors shadow-xs border border-[#2A2823]/10 cursor-pointer"
                title="Sinkronisasi Ulang Data Supabase"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {pendingCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-[#C1683F] rounded-full ring-2 ring-white"></span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2.5 pl-1">
              <div className="w-9 h-9 rounded-full bg-[#3F5A46] text-white flex items-center justify-center font-bold text-xs shadow-xs ring-2 ring-[#6F8F76]/30">
                {activeMonogram}
              </div>
              <div className="hidden xl:flex flex-col text-left">
                <span className="text-xs text-[#2A2823] font-bold leading-tight">
                  {activeAdminName}
                </span>
                <span className="text-[10px] text-[#6B675F]">
                  {roleLabel} ({activeAdminEmail})
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="pt-24 px-6 pb-12 w-full min-h-screen">
          {activeTab === 'ringkasan' && (
            <AdminOverviewTab
              activeAdminName={activeAdminName}
              selectedFilterRegion={selectedFilterRegion}
              onChangeFilterRegion={setSelectedFilterRegion}
              isLoadingData={isLoadingData}
              onSyncData={() => void loadSupabaseData()}
              managedStudents={managedStudents}
              registrations={registrations}
              pendingCount={pendingCount}
              invoices={invoices}
              tutorVisits={tutorVisits}
              activeTutorsCount={totalActiveTutorsCount}
              isRegVerified={isRegVerified}
              onVerifyStudent={(id) => void handleVerifyStudent(id)}
              onSelectRegistration={setSelectedRegistration}
              onNavigateTab={(t) => setActiveTab(t)}
              onShowFeedback={notifyFeedback}
            />
          )}

          {activeTab === 'siswa' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="p-1.5 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 bg-[#FAF7F1] rounded-xl border border-[#2A2823]/8">
                  <button
                    onClick={() => setStudentSubTab('verifikasi')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm cursor-pointer transition-all ${
                      studentSubTab === 'verifikasi'
                        ? 'bg-[#284230] text-white shadow-xs'
                        : 'text-[#6B675F] hover:text-[#2A2823] hover:bg-white/60'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
                    <span>1. Verifikasi Pendaftaran</span>
                    {pendingCount > 0 ? (
                      <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold text-[10px] animate-pulse">
                        {pendingCount} Menunggu
                      </span>
                    ) : (
                      <span className="ml-1 px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] font-bold text-[10px]">
                        {registrations.length}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setStudentSubTab('manajemen')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm cursor-pointer transition-all ${
                      studentSubTab === 'manajemen'
                        ? 'bg-[#284230] text-white shadow-xs'
                        : 'text-[#6B675F] hover:text-[#2A2823] hover:bg-white/60'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">manage_accounts</span>
                    <span>2. Manajemen Siswa &amp; Wali</span>
                    <span className="ml-1 px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] font-bold text-[10px]">
                      {managedStudents.length} Siswa
                    </span>
                  </button>
                </div>
              </div>

              {studentSubTab === 'verifikasi' && (
                <StudentVerificationSubTab
                  registrations={registrations}
                  isLoading={isLoadingData}
                  onRefresh={loadSupabaseData}
                  onVerify={handleVerifyStudent}
                  onViewDetail={(item) => setSelectedRegistration(item)}
                  onPrintSlip={(item) => setSelectedSlipRegistration(item)}
                  onOpenDispatch={handleOpenDispatchForRegistration}
                />
              )}

              {studentSubTab === 'manajemen' && (
                <StudentManagementSubTab
                  students={managedStudents}
                  onAddStudent={() => {
                    setSelectedStudentForEdit(null);
                    setIsStudentFormOpen(true);
                  }}
                  onEditStudent={(s) => {
                    setSelectedStudentForEdit(s);
                    setIsStudentFormOpen(true);
                  }}
                  onViewProfile={(s) => setSelectedStudentForProfile(s)}
                  onAddSessions={(s) => {
                    setSelectedStudentForSessions(s);
                    setIsAddSessionsOpen(true);
                  }}
                  onDeleteStudent={(id) => void handleDeleteStudent(id)}
                  onExportData={handleExportStudents}
                  onOpenDispatch={handleOpenDispatchForManagedStudent}
                />
              )}
            </div>
          )}

          {activeTab === 'jadwal' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2A2823]/10">
                <div>
                  <h1 className="text-2xl font-bold text-[#2A2823]">
                    Jadwal Kunjungan &amp; Rute Tutor
                  </h1>
                  <p className="text-xs sm:text-sm text-[#6B675F]">
                    Pemantauan geofence GPS 50m dan penugasan pengajar bimbel house-to-house.
                  </p>
                </div>
                <button
                  onClick={() => setIsScheduleModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#284230] text-white text-xs font-bold shadow-xs hover:bg-[#3F5A46] cursor-pointer inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <span className="material-symbols-outlined text-[17px]">add_circle</span>
                  <span>+ Tambah Jadwal Kunjungan</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 p-1.5 bg-[#f0eee8] rounded-2xl w-fit">
                <button
                  type="button"
                  onClick={() => setVisitFilter('aktif')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    visitFilter === 'aktif'
                      ? 'bg-[#284230] text-white shadow-xs'
                      : 'text-[#424843] hover:text-[#1c1c18] hover:bg-white/60'
                  }`}
                >
                  Aktif ({activeTutorVisits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVisitFilter('riwayat')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    visitFilter === 'riwayat'
                      ? 'bg-[#284230] text-white shadow-xs'
                      : 'text-[#424843] hover:text-[#1c1c18] hover:bg-white/60'
                  }`}
                >
                  Riwayat ({historyTutorVisits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVisitFilter('semua')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    visitFilter === 'semua'
                      ? 'bg-[#284230] text-white shadow-xs'
                      : 'text-[#424843] hover:text-[#1c1c18] hover:bg-white/60'
                  }`}
                >
                  Semua ({tutorVisits.length})
                </button>
              </div>

              {filteredTutorVisits.length === 0 ? (
                <div className="p-8 rounded-3xl bg-white border border-dashed border-[#2A2823]/15 text-center space-y-3 text-sm text-[#6B675F]">
                  <p>
                    {visitFilter === 'aktif'
                      ? 'Tidak ada jadwal kunjungan aktif saat ini.'
                      : visitFilter === 'riwayat'
                      ? 'Belum ada riwayat kunjungan selesai atau dibatalkan.'
                      : 'Belum ada jadwal kunjungan tutor tercatat di Supabase.'}
                  </p>
                  {visitFilter === 'aktif' && historyTutorVisits.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setVisitFilter('riwayat')}
                      className="px-4 py-2 rounded-xl bg-[#FAF7F1] border border-[#2A2823]/15 text-xs font-bold text-[#284230] hover:bg-[#ebe8e2] cursor-pointer"
                    >
                      Lihat {historyTutorVisits.length} Riwayat Sesi Lama
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredTutorVisits.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#284230] bg-[#c8ebce] px-2.5 py-0.5 rounded-full">
                          {item.id} • {item.status.toUpperCase()}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#6B675F]">{item.time}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Hapus jadwal kunjungan ${item.id} (${item.studentName}) dari Supabase?`
                                )
                              ) {
                                void handleDeleteTutorVisit(item.id);
                              }
                            }}
                            title="Hapus Jadwal Kunjungan"
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span className="material-symbols-outlined text-[14px]">delete</span>
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#2A2823]">{item.studentName}</h3>
                        <p className="text-xs text-[#6B675F]">
                          {item.level} — {item.subject}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#FAF7F1] border border-[#2A2823]/8 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 text-[#2A2823] font-semibold">
                          <span className="material-symbols-outlined text-[16px] text-[#3F5A46]">
                            person
                          </span>
                          <span>Tutor: {item.tutorName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[#6B675F]">
                          <span className="material-symbols-outlined text-[16px]">location_on</span>
                          <span>{item.address}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'tutor' && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2A2823]/10">
                <div>
                  <h1 className="text-2xl font-bold text-[#2A2823]">Data Tutor &amp; Guru Privat</h1>
                  <p className="text-xs sm:text-sm text-[#6B675F]">
                    Kelola pengajar aktif terakreditasi dan verifikasi pendaftaran calon tutor baru di Magelang.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    notifyFeedback(
                      'Untuk masuk ke Portal Tutor, silakan gunakan akun Tutor resmi pada form Login.'
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-[#284230] text-white text-xs font-bold shadow-xs hover:bg-[#3F5A46] cursor-pointer inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <span className="material-symbols-outlined text-[17px]">badge</span>
                  <span>Portal Tutor Lapangan</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-1.5 bg-[#f0eee8] rounded-2xl w-full">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setTutorSubTab('aktif')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      tutorSubTab === 'aktif'
                        ? 'bg-[#284230] text-white shadow-xs'
                        : 'text-[#424843] hover:text-[#1c1c18] hover:bg-white/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">school</span>
                    <span>Tutor Aktif &amp; Terakreditasi</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        tutorSubTab === 'aktif'
                          ? 'bg-white/20 text-white'
                          : 'bg-[#ebe8e2] text-[#284230]'
                      }`}
                    >
                      {totalActiveTutorsCount}
                    </span>
                  </button>

                  <button
                    onClick={() => setTutorSubTab('verifikasi')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      tutorSubTab === 'verifikasi'
                        ? 'bg-[#284230] text-white shadow-xs'
                        : 'text-[#424843] hover:text-[#1c1c18] hover:bg-white/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
                    <span>Verifikasi Pendaftar Tutor Baru</span>
                    {pendingTutorCount > 0 ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-bold animate-pulse">
                        {pendingTutorCount} Menunggu
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          tutorSubTab === 'verifikasi'
                            ? 'bg-white/20 text-white'
                            : 'bg-[#ebe8e2] text-[#284230]'
                        }`}
                      >
                        {tutorRegistrations.length}
                      </span>
                    )}
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#6B675F] px-3">
                  <span className="material-symbols-outlined text-[16px] text-[#3F5A46]">
                    cloud_sync
                  </span>
                  <span className="font-semibold">
                    {tutorSubTab === 'verifikasi' ? 'Tabel tutor_registrations' : 'Pengajar Terdaftar'}
                  </span>
                </div>
              </div>

              {tutorSubTab === 'aktif' && (
                <TutorManagementSubTab
                  acceptedApplicants={acceptedTutorApplicants}
                  activeTutors={activeTutors}
                  managedStudents={managedStudents}
                  assignments={tutorAssignments}
                  onDeleteTutor={(tutor, unassign) => void handleDeleteTutor(tutor, unassign)}
                  onSwitchToVerificationTab={() => setTutorSubTab('verifikasi')}
                />
              )}

              {tutorSubTab === 'verifikasi' && (
                <TutorVerificationSubTab
                  applications={tutorRegistrations}
                  isLoading={isLoadingTutorRegistrations}
                  onRefresh={async () => {
                    await loadSupabaseData();
                    notifyFeedback('Data pendaftar tutor berhasil disinkronkan!');
                  }}
                  onViewDetail={(app) => setSelectedTutorApplicant(app)}
                  onUpdateStatus={(id, status, notes) => {
                    void handleUpdateTutorRegistrationStatus(id, status, notes);
                    if (selectedTutorApplicant?.id === id) {
                      setSelectedTutorApplicant((prev) =>
                        prev ? { ...prev, status, adminNotes: notes || prev.adminNotes } : null
                      );
                    }
                  }}
                />
              )}

              {selectedTutorApplicant && (
                <TutorApplicantDetailModal
                  applicant={selectedTutorApplicant}
                  onClose={() => setSelectedTutorApplicant(null)}
                  onUpdateStatus={(id, status, notes) => {
                    void handleUpdateTutorRegistrationStatus(id, status, notes);
                    setSelectedTutorApplicant((prev) =>
                      prev ? { ...prev, status, adminNotes: notes || prev.adminNotes } : null
                    );
                  }}
                />
              )}
            </div>
          )}

          {activeTab === 'honor' && <AdminPayrollTab />}

          {(activeTab === 'tagihan' || activeTab === 'midtrans' || activeTab === 'terlambat') && (
            <AdminBillingTab
              activeTab={activeTab}
              midtransSubTab={midtransSubTab}
              onChangeMidtransSubTab={setMidtransSubTab}
              validInvoices={validInvoices}
              onOpenNewInvoiceModal={() => setIsInvoiceModalOpen(true)}
              onToggleInvoiceStatus={(invNum) => void handleToggleInvoiceStatus(invNum)}
              onSendInvoiceWA={handleSendInvoiceWA}
              onDownloadInvoicePdf={(inv) => void handleDownloadInvoicePdf(inv)}
              onSelectInvoiceForDetail={setSelectedInvoiceForDetail}
              onDeleteInvoice={(invNum) => void handleDeleteInvoice(invNum)}
            />
          )}

          {activeTab === 'akun' && (
            <AccountManagementSubTab
              adminCredential={adminCredential}
              portalAccounts={portalAccounts}
              verifiedRegistrations={registrations.filter(isRegVerified)}
              acceptedTutors={acceptedTutorApplicants}
              isSyncingDb={isSyncingDb}
              currentUserRole={activeAdminRole}
              onSyncDatabase={handleSyncDatabase}
              onUpdateAdminPassword={handleUpdateAdminPassword}
              onUpdatePortalPassword={handleUpdatePortalPassword}
              onCreateAccount={handleCreateAccount}
              onEditAccount={handleEditAccount}
              onDeleteAccount={handleDeleteAccount}
              onUpdateRole={handleUpdateRole}
              onLogout={onLogout}
            />
          )}

          {activeTab === 'maintenance' && <AdminMaintenanceTab onLogout={onLogout} />}

          {activeTab === 'lkpd' && <ModuleReviewSubTab adminName={adminName} />}

          {[
            'mapel',
            'presensi',
            'nilai',
            'bank_soal',
            'video',
            'laporan',
            'promo',
            'sertifikat',
          ].includes(activeTab) && (
            <div className="max-w-4xl mx-auto p-8 rounded-3xl bg-white border border-[#2A2823]/10 shadow-sm text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#c8ebce] text-[#284230] flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-[28px]">tune</span>
              </div>
              <h2 className="text-xl font-bold text-[#2A2823] capitalize">
                Modul {activeTab} Operasional
              </h2>
              <p className="text-sm text-[#6B675F] max-w-md mx-auto">
                Fitur {activeTab} aktif beroperasi dan terintegrasi dengan basis data Supabase &amp; presensi GPS.
              </p>
              <button
                onClick={() => setActiveTab('ringkasan')}
                className="px-4 py-2 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Kembali ke Ringkasan Dashboard</span>
              </button>
            </div>
          )}

          <section className="mt-10 p-4 rounded-2xl bg-[#f0eee8]/70 border border-[#2A2823]/10 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-[#6B675F] max-w-7xl mx-auto">
            <div className="flex items-center gap-2 text-[#2A2823]">
              <span className="material-symbols-outlined text-[#3F5A46] text-[18px]">security</span>
              <span>
                Bright Future Learning Center • Sistem Multi-Role Operasional ({roleLabel}:{' '}
                {activeAdminName})
              </span>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold">
              <span className="flex items-center gap-1 text-[#284230]">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Supabase Active</span>
              </span>
              <span className="flex items-center gap-1 text-[#284230]">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Midtrans Ready</span>
              </span>
            </div>
          </section>
        </main>
      </div>

      {/* Modals */}
      <RegistrationDetailModal
        registration={selectedRegistration}
        isVerified={selectedRegistration ? isRegVerified(selectedRegistration) : false}
        onClose={() => setSelectedRegistration(null)}
        onVerify={(id) => void handleVerifyStudent(id)}
      />

      <QuickScheduleModal
        isOpen={isScheduleModalOpen}
        tutorNames={candidateDispatchTutors.map((t) => t.name)}
        onClose={() => setIsScheduleModalOpen(false)}
        onConfirm={(studentName) =>
          notifyFeedback(`Kunjungan untuk ${studentName || 'Siswa'} berhasil dijadwalkan!`)
        }
      />

      <QuickCreateInvoiceModal
        isOpen={isInvoiceModalOpen}
        managedStudents={managedStudents}
        existingInvoicesCount={invoices.length}
        onClose={() => setIsInvoiceModalOpen(false)}
        onPublish={handlePublishInvoice}
      />

      <InvoiceSlipModal
        invoice={selectedInvoiceForDetail}
        onClose={() => setSelectedInvoiceForDetail(null)}
        onSendWA={handleSendInvoiceWA}
        onDownloadPdf={(inv) => void handleDownloadInvoicePdf(inv)}
      />

      {selectedStudentForProfile && (
        <StudentDetailModal
          student={selectedStudentForProfile}
          onClose={() => setSelectedStudentForProfile(null)}
          onEdit={(s) => {
            setSelectedStudentForProfile(null);
            setSelectedStudentForEdit(s);
            setIsStudentFormOpen(true);
          }}
          onAddSessions={(s) => {
            setSelectedStudentForProfile(null);
            setSelectedStudentForSessions(s);
            setIsAddSessionsOpen(true);
          }}
        />
      )}

      <StudentFormModal
        isOpen={isStudentFormOpen}
        initialData={selectedStudentForEdit}
        availableTutors={candidateDispatchTutors.map((t) => `${t.name} (${t.spec})`)}
        onClose={() => {
          setIsStudentFormOpen(false);
          setSelectedStudentForEdit(null);
        }}
        onSave={(s) => void handleSaveStudent(s)}
      />

      {selectedStudentForSessions && (
        <AddSessionsModal
          student={selectedStudentForSessions}
          isOpen={isAddSessionsOpen}
          onClose={() => {
            setIsAddSessionsOpen(false);
            setSelectedStudentForSessions(null);
          }}
          onConfirm={(id, addCount, nextStatus) =>
            void handleAddSessionsConfirm(id, addCount, nextStatus)
          }
        />
      )}

      {selectedSlipRegistration && (
        <RegistrationSlipModal
          registration={selectedSlipRegistration}
          onClose={() => setSelectedSlipRegistration(null)}
          onVerify={(id) => void handleVerifyStudent(id)}
        />
      )}

      <TutorDispatchModal
        isOpen={isDispatchModalOpen}
        onClose={() => {
          setIsDispatchModalOpen(false);
          setSelectedStudentForDispatch(null);
        }}
        student={selectedStudentForDispatch}
        tutors={candidateDispatchTutors}
        onAssignTutor={(studentId, tutorName) => {
          const matched = candidateDispatchTutors.find((t) => t.name === tutorName);
          return handleAssignTutorToStudent(studentId, tutorName, matched?.id, matched?.phone);
        }}
      />
    </div>
  );
};
