import React, { useState, useEffect } from 'react';
import type { TutorVisitRecord } from '../types/database';
import { TutorVisitSchedule } from './tutor/TutorVisitSchedule';
import { TutorGpsAttendance } from './tutor/TutorGpsAttendance';
import { TutorStudentClasses } from './tutor/TutorStudentClasses';
import { TutorWorksheetsModules } from './tutor/TutorWorksheetsModules';
import { TutorEvaluationWhatsApp } from './tutor/TutorEvaluationWhatsApp';
import { useTutorDashboardData } from './tutor/useTutorDashboardData';
import { TutorHonorSummary } from './tutor/TutorHonorSummary';
import { TutorHonorPanel } from './tutor/TutorHonorPanel';
import { CancelVisitModal } from './common/CancelVisitModal';
import { fetchHonorRates, fetchHonorSettings } from '../lib/supabase';
import { DEFAULT_HONOR_SETTINGS, type HonorSettings } from '../utils/cancellationPolicy';
import type { HonorRate } from '../utils/honorCalculator';
import type { CancelKind } from '../utils/honorEntryBuilder';
import { monthKeyWib } from '../utils/payrollAggregator';
import { STATUS_LABELS } from '../utils/statusLabels';

interface TutorDashboardProps {
  onLogout: () => void;
  onViewLanding: () => void;
  tutorName?: string;
  tutorEmail?: string;
}

type TabType =
  | 'dashboard-tutor'
  | 'jadwal-visit-rumah'
  | 'presensi-kunjungan'
  | 'kelas-siswa-binaan'
  | 'modul-dan-materi'
  | 'evaluasi-dan-draf-wa'
  | 'evaluasi-dan-nilai'
  | 'catatan-perkembangan'
  | 'pengumuman-draf-wa'
  | 'profil-tutor';

export const TutorDashboard: React.FC<TutorDashboardProps> = ({
  onLogout,
  onViewLanding,
  tutorName = 'Tutor Bright Future',
  tutorEmail = '',
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabType>('dashboard-tutor');
  const [, setSubModuleFilter] = useState<string>('rute');

  const {
    assignedStudents,
    visits,
    activeSessionId,
    setActiveSessionId,
    isSubmittingVisit,
    resolvedTutorId,
    startSession,
    saveEvaluation,
    checkoutSession,
    cancelSession,
  } = useTutorDashboardData(tutorName);

  const [honorRefreshKey, setHonorRefreshKey] = useState<number>(0);
  const [visitToCancel, setVisitToCancel] = useState<TutorVisitRecord | null>(null);
  const [honorRates, setHonorRates] = useState<HonorRate[]>([]);
  const [honorSettings, setHonorSettings] = useState<HonorSettings>(DEFAULT_HONOR_SETTINGS);

  useEffect(() => {
    let alive = true;
    fetchHonorRates().then((r) => alive && setHonorRates(r)).catch(() => {});
    fetchHonorSettings().then((s) => alive && setHonorSettings(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const [quizScore, setQuizScore] = useState<number>(88);
  const [focusRating, setFocusRating] = useState<number>(4.0);
  const [independenceRating, setIndependenceRating] = useState<number>(5.0);
  const [qualitativeNotes, setQualitativeNotes] = useState<string>(
    'Siswa sangat antusias dan mandiri selama sesi bimbingan.'
  );
  const [elapsedMinutes, setElapsedMinutes] = useState<number>(45);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(true);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState<boolean>(false);

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setElapsedMinutes((prev) => (prev < 70 ? prev + 1 : prev));
    }, 60000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const activeVisit = visits.find((v) => v.id === activeSessionId) || visits[0] || null;

  useEffect(() => {
    if (activeVisit) {
      if (activeVisit.score !== undefined) setQuizScore(activeVisit.score);
      if (activeVisit.focusRating !== undefined) setFocusRating(activeVisit.focusRating);
      if (activeVisit.independenceRating !== undefined) setIndependenceRating(activeVisit.independenceRating);
      if (activeVisit.notes) setQualitativeNotes(activeVisit.notes);
      if (activeVisit.elapsedMinutes !== undefined) setElapsedMinutes(activeVisit.elapsedMinutes);
    }
  }, [activeVisit?.id]);

  const handleSelectActiveSession = (visit: TutorVisitRecord) => {
    setActiveSessionId(visit.id);
    setQuizScore(visit.score || 85);
    setFocusRating(visit.focusRating || 4.5);
    setIndependenceRating(visit.independenceRating || 5);
    setQualitativeNotes(visit.notes || 'Catatan perkembangan sesi bimbingan...');
    setElapsedMinutes(visit.elapsedMinutes || (visit.status === 'selesai' ? 70 : 0));
    setSubmissionError(null);
    setFeedbackMessage(`Sesi aktif dialihkan ke ${visit.studentName}`);
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  const handleSaveEvaluation = async () => {
    if (!activeVisit) return;
    setSubmissionError(null);
    try {
      await saveEvaluation({
        id: activeVisit.id,
        score: quizScore,
        focusRating,
        independenceRating,
        notes: qualitativeNotes,
        elapsedMinutes,
      });
      setFeedbackMessage(
        `Nilai & catatan refleksi untuk ${activeVisit.studentName} tersimpan di Supabase!`
      );
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err) {
      console.error('Error saving evaluation to Supabase:', err);
      setSubmissionError(
        'Gagal menyimpan evaluasi karena kendala koneksi. Input Anda tetap aman—silakan klik Coba Kirim Ulang.'
      );
    }
  };

  const handleCheckoutSession = async (target?: TutorVisitRecord) => {
    const visit = target || activeVisit;
    if (!visit || isSubmittingVisit) return;
    setSubmissionError(null);
    try {
      await checkoutSession(visit, {
        score: quizScore,
        focusRating,
        independenceRating,
        notes: qualitativeNotes,
        elapsedMinutes: elapsedMinutes || 70,
      });
      setIsTimerRunning(false);
      setHonorRefreshKey((k) => k + 1);
      setFeedbackMessage(
        `Presensi GPS untuk ${visit.studentName} berhasil di-checkout secara idempoten dan dicatat di Supabase!`
      );
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err) {
      console.error('Check-out error:', err);
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setSubmissionError(
        `Gagal menyelesaikan checkout sesi${detail}. Silakan tekan Check-out Sesi lagi.`
      );
    }
  };

  const handleConfirmCancel = async (cancelKind: CancelKind, note: string) => {
    if (!visitToCancel) return;
    const res = await cancelSession(visitToCancel, cancelKind, note);
    setHonorRefreshKey((k) => k + 1);
    const label = STATUS_LABELS[res.status as keyof typeof STATUS_LABELS]?.text || res.status;
    setFeedbackMessage(`Kunjungan ${visitToCancel.studentName} diperbarui: ${label}.`);
    setVisitToCancel(null);
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleStartSession = async (targetVisit?: TutorVisitRecord) => {
    const visitToStart =
      targetVisit ||
      visits.find(
        (v) =>
          !['selesai', 'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif'].includes(
            v.status
          )
      );
    if (!visitToStart) {
      setSubmissionError(
        visits.length === 0
          ? 'Belum ada siswa yang ditautkan ke akun tutor Anda. Minta Admin menugaskan siswa terlebih dahulu agar jadwal kunjungan muncul.'
          : 'Semua jadwal kunjungan hari ini sudah selesai atau dibatalkan.'
      );
      return;
    }
    setSubmissionError(null);
    try {
      await startSession(visitToStart);
      setIsTimerRunning(true);
      setElapsedMinutes(0);
      setFeedbackMessage(
        `Sesi tatap muka bersama ${visitToStart.studentName} resmi dimulai! Pemantauan GPS aktif.`
      );
      setTimeout(() => setFeedbackMessage(null), 3500);
    } catch (err) {
      console.error('Error starting session:', err);
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setSubmissionError(`Gagal memulai sesi di server${detail}. Silakan coba lagi.`);
    }
  };

  const parentTargetName = activeVisit?.parentName || 'Bunda/Bapak';
  const parentWaNumber = (activeVisit?.parentWa || '085173230198').replace(/[^0-9]/g, '');
  const cleanPhoneTarget = parentWaNumber.startsWith('0')
    ? '62' + parentWaNumber.slice(1)
    : parentWaNumber;

  const waDraftText = activeVisit
    ? `Selamat sore ${parentTargetName}, salam dari ${tutorName} (Bright Future Magelang) 🌿\n\n` +
      `Sesi bimbingan ${activeVisit.studentName} hari ini telah selesai dengan baik:\n` +
      `• Materi: ${activeVisit.subject}\n` +
      `• Skor Kuis Mandiri: ${quizScore}/100\n` +
      `• Fokus 70 Menit: ${focusRating.toFixed(1)}/5.0 ★\n` +
      `• Kemandirian Gawai: ${independenceRating.toFixed(1)}/5.0 ★\n` +
      `• Catatan Tutor: "${qualitativeNotes}"\n\n` +
      `Next visit terjadwal sesuai kalender bimbingan. Terima kasih atas dukungannya! ✨`
    : '';

  const handleCopyDraft = () => {
    navigator.clipboard.writeText(waDraftText);
    setCopiedDraft(true);
    setFeedbackMessage('Draf laporan WhatsApp berhasil disalin ke clipboard!');
    setTimeout(() => {
      setCopiedDraft(false);
      setFeedbackMessage(null);
    }, 3000);
  };

  const currentMonthName = new Date().toLocaleDateString('id-ID', { month: 'short' });
  const completedVisitsCount = visits.filter((v) => v.status === 'selesai').length;
  const tutorInitials =
    tutorName
      .replace('Kak ', '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'TR';

  return (
    <div className="bg-[#fcf9f3] text-[#1c1c18] font-sans min-h-screen selection:bg-[#c8ebce] selection:text-[#284230]">
      {feedbackMessage && (
        <div className="fixed top-5 right-5 z-60 bg-[#284230] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-white/20 animate-fade-in text-xs sm:text-sm font-semibold max-w-md">
          <span className="material-symbols-outlined text-[20px] text-[#c8ebce]">check_circle</span>
          <span className="flex-1">{feedbackMessage}</span>
          <button onClick={() => setFeedbackMessage(null)} className="text-white/60 hover:text-white">
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {submissionError && (
        <div
          role="alert"
          className="fixed top-20 right-5 z-60 bg-rose-700 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-white/20 text-xs font-semibold max-w-md"
        >
          <span className="material-symbols-outlined text-[20px]">error</span>
          <span className="flex-1">{submissionError}</span>
          {activeVisit && (
            <button
              type="button"
              onClick={() => void handleSaveEvaluation()}
              className="px-2.5 py-1 rounded-lg bg-white text-rose-800 font-bold text-[11px] cursor-pointer"
            >
              Coba Kirim Ulang
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubmissionError(null)}
            aria-label="Tutup pesan error"
            className="text-white/70 hover:text-white cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      <aside
        id="sidebar"
        className={`fixed left-0 top-0 h-full ${
          isSidebarCollapsed ? 'w-[72px]' : 'w-64'
        } bg-[#f6f3ed]/95 backdrop-blur-xl z-50 flex flex-col justify-between pt-4 pb-5 shadow-[0_1px_12px_rgba(42,40,35,0.06)] transition-all duration-300 ease-in-out border-r border-[rgba(42,40,35,0.10)]`}
      >
        <div className="flex flex-col">
          <div className="px-4 pb-4 flex items-center justify-between gap-2 border-b border-[rgba(42,40,35,0.10)]/50">
            <div className="flex items-center gap-3 overflow-hidden">
              <img src="/logo.svg" alt="Bright Future Logo" className="h-8 w-8 object-contain shrink-0 rounded-lg shadow-xs" />
              {!isSidebarCollapsed && (
                <div className="flex flex-col whitespace-nowrap min-w-0">
                  <span className="font-bold text-[15px] text-[#284230] leading-tight">Bright Future</span>
                  <span className="text-[9.5px] text-[#C1683F] uppercase tracking-wider font-semibold">
                    PORTAL TUTOR LAPANGAN
                  </span>
                </div>
              )}
            </div>
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              aria-label="Toggle Sidebar"
              className="p-1.5 rounded-lg text-[#6B675F] hover:text-[#284230] hover:bg-[#f0eee8] transition-colors shrink-0 flex items-center justify-center focus:outline-none cursor-pointer"
              title="Buka / Tutup Sidebar"
            >
              <span className="material-symbols-outlined text-[20px]">
                {isSidebarCollapsed ? 'menu' : 'menu_open'}
              </span>
            </button>
          </div>

          {!isSidebarCollapsed && (
            <div className="px-3 py-2 my-1">
              <div className="bg-[#ebe8e2]/70 rounded-xl p-2.5 flex items-center gap-2.5 border border-[rgba(42,40,35,0.08)]">
                <span className="material-symbols-outlined text-[#6F8F76] text-[20px] shrink-0">verified</span>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs text-[#1c1c18] font-bold truncate">{tutorName}</span>
                  <span className="text-[10px] text-[#6B675F] truncate">Tutor Tematik • Magelang</span>
                </div>
              </div>
            </div>
          )}

          <nav className="px-2.5 flex flex-col gap-1 overflow-y-auto max-h-[calc(100vh-270px)] mt-2">
            {[
              { id: 'dashboard-tutor', label: 'Beranda & Ringkasan', icon: 'grid_view' },
              { id: 'jadwal-visit-rumah', label: 'Jadwal Visit Rumah', icon: 'directions_car' },
              { id: 'presensi-kunjungan', label: 'Presensi Kunjungan GPS', icon: 'fmd_good' },
              { id: 'kelas-siswa-binaan', label: 'Data & Portofolio Siswa', icon: 'family_restroom' },
              { id: 'modul-dan-materi', label: 'Modul & Lembar Kerja', icon: 'menu_book' },
              { id: 'evaluasi-dan-draf-wa', label: 'Evaluasi & Draf WhatsApp', icon: 'fact_check' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as TabType)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all font-semibold text-xs cursor-pointer ${
                  isSidebarCollapsed ? 'justify-center px-0' : ''
                } ${
                  activeTab === item.id
                    ? 'bg-[#3F5A46] text-white shadow-[0_4px_16px_rgba(63,90,70,0.15)] font-bold'
                    : 'text-[#424843] hover:bg-[#f0eee8] hover:text-[#1c1c18]'
                }`}
                title={item.label}
              >
                <span className="material-symbols-outlined text-[20px] shrink-0">{item.icon}</span>
                {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="px-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab('profil-tutor')}
              className={`flex-1 flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[#424843] hover:bg-[#f0eee8] hover:text-[#1c1c18] transition-colors cursor-pointer ${
                isSidebarCollapsed ? 'justify-center px-0' : ''
              }`}
              title="Pengaturan Akun"
            >
              <span className="material-symbols-outlined text-[20px] shrink-0">manage_accounts</span>
              {!isSidebarCollapsed && <span className="truncate">Pengaturan Akun</span>}
            </button>
            <button
              onClick={onLogout}
              className="p-2 text-[#6B675F] hover:text-red-600 transition-colors rounded-xl hover:bg-red-50 cursor-pointer"
              title="Keluar dari Portal Tutor"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className={`transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'pl-[72px]' : 'pl-64'}`}>
        <header
          className={`fixed top-0 right-0 h-16 bg-[#fcf9f3]/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(42,40,35,0.04)] z-40 flex items-center justify-between px-6 sm:px-8 transition-all duration-300 ease-in-out border-b border-[rgba(42,40,35,0.10)] ${
            isSidebarCollapsed ? 'left-[72px]' : 'left-64'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 bg-[#c8ebce]/60 px-3 py-1 rounded-full border border-[rgba(42,40,35,0.10)] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#3F5A46] animate-pulse"></span>
              <span className="text-[11px] text-[#284230] font-bold">Zonasi: Magelang &amp; Mertoyudan</span>
            </div>
            <span className="text-xs text-[#6B675F] hidden md:inline truncate">
              • {visits.length} Sesi Terjadwal (GPS Aktif)
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
              <span>Supabase Aktif</span>
            </span>

            <button
              onClick={onViewLanding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F1ECE1] text-[#284230] hover:bg-[#e5e2dc] transition-all text-xs font-bold border border-[rgba(42,40,35,0.10)] cursor-pointer"
              title="Lihat Tampilan Website Publik"
            >
              <span className="material-symbols-outlined text-[17px] text-[#C1683F]">travel_explore</span>
              <span className="hidden sm:inline">Web Publik</span>
            </button>

            <div className="h-6 w-px bg-[rgba(42,40,35,0.10)] mx-1"></div>

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-bold text-[#1c1c18] leading-tight">{tutorName}</span>
                <span className="text-[10px] text-[#6F8F76] font-semibold">{tutorEmail}</span>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#3F5A46] text-white flex items-center justify-center font-bold text-xs shadow-xs ring-2 ring-[#6F8F76]/30">
                {tutorInitials}
              </div>
            </div>
          </div>
        </header>

        <main className="relative w-full pt-20 px-6 sm:px-8 pb-14 min-h-screen">
          <div className="flex flex-col w-full gap-8 max-w-7xl mx-auto">
            {activeTab === 'jadwal-visit-rumah' ? (
              <TutorVisitSchedule
                tutorName={tutorName}
                assignedStudents={assignedStudents}
                visits={visits}
                onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                onCheckoutSession={(id) => {
                  const target = visits.find((v) => v.id === id);
                  if (target) void handleCheckoutSession(target);
                }}
              />
            ) : activeTab === 'presensi-kunjungan' ? (
              <TutorGpsAttendance
                tutorName={tutorName}
                assignedStudents={assignedStudents}
                visits={visits}
                onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                onStartSession={(id) => {
                  const target = visits.find((v) => v.id === id);
                  if (target) void handleStartSession(target);
                }}
                onCheckoutSession={(id) => {
                  const target = visits.find((v) => v.id === id);
                  if (target) void handleCheckoutSession(target);
                }}
              />
            ) : activeTab === 'kelas-siswa-binaan' ? (
              <TutorStudentClasses
                tutorName={tutorName}
                assignedStudents={assignedStudents}
                visits={visits}
                onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                onSelectStudent={(sId) => {
                  const targetVisit = visits.find(
                    (v) => v.id === sId || v.studentName?.toLowerCase().includes(sId.toLowerCase())
                  );
                  if (targetVisit) handleSelectActiveSession(targetVisit);
                }}
              />
            ) : activeTab === 'modul-dan-materi' ? (
              <TutorWorksheetsModules
                tutorName={tutorName}
                assignedStudents={assignedStudents}
                visits={visits}
                onNavigateTab={(tab) => setActiveTab(tab as TabType)}
              />
            ) : activeTab === 'evaluasi-dan-draf-wa' ||
              activeTab === 'evaluasi-dan-nilai' ||
              activeTab === 'catatan-perkembangan' ||
              activeTab === 'pengumuman-draf-wa' ? (
              <TutorEvaluationWhatsApp
                tutorName={tutorName}
                assignedStudents={assignedStudents}
                visits={visits}
                onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                onUpdateVisitEvaluation={async (vId, evalData) => {
                  await saveEvaluation({
                    id: vId,
                    score: evalData.score,
                    focusRating: evalData.focusRating,
                    independenceRating: evalData.independenceRating,
                    notes: evalData.notes,
                    isSentToParent: evalData.isSentToParent,
                  });
                }}
              />
            ) : (
              <>
                <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-6 pb-2 border-b border-[rgba(42,40,35,0.08)]">
                  <div className="flex flex-col gap-1.5 max-w-3xl">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#c8ebce]/70 text-[#284230] text-[11px] font-bold">
                        <span className="w-2 h-2 rounded-full bg-[#3F5A46] animate-pulse"></span>
                        Operasional Lapangan
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ebe8e2]/60 text-[#6B675F] text-[11px] font-semibold">
                        <span className="material-symbols-outlined text-[14px] text-[#C1683F]">location_on</span>
                        Magelang &amp; Mertoyudan
                      </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#284230] tracking-tight">
                      Selamat Bertugas, {tutorName.split(',')[0]}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#6B675F] leading-relaxed">
                      Monitoring rute visit rumah GPS, input asesmen perkembangan harian, dan draf evaluasi WhatsApp wali murid tersinkronisasi database.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleStartSession()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold shadow-xs hover:bg-[#3F5A46] cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[18px]">play_arrow</span>
                      <span>Mulai Sesi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('evaluasi-dan-draf-wa')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white text-[#1c1c18] hover:bg-[#FAF7F1] text-xs font-semibold shadow-xs border border-[rgba(42,40,35,0.12)] cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#C1683F]">assignment_add</span>
                      <span>Catat Nilai</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('evaluasi-dan-draf-wa')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white text-[#1c1c18] hover:bg-[#FAF7F1] text-xs font-semibold shadow-xs border border-[rgba(42,40,35,0.12)] cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#3F5A46]">chat</span>
                      <span>Draf WA</span>
                    </button>
                  </div>
                </section>

                <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col justify-between gap-4 border border-[rgba(42,40,35,0.08)]">
                    <div className="flex items-start justify-between">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-[#6B675F] uppercase tracking-wider font-semibold">
                          Kunjungan Hari Ini
                        </span>
                        <span className="text-2xl font-extrabold text-[#284230]">{visits.length} Sesi</span>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-[#f6f3ed] flex items-center justify-center text-[#3F5A46]">
                        <span className="material-symbols-outlined text-[22px]">home_pin</span>
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-[#3F5A46]">
                      {completedVisitsCount} Selesai •{' '}
                      {visits.filter((v) => v.status === 'berikutnya' || v.status === 'antre').length} Antre
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col justify-between gap-4 border border-[rgba(42,40,35,0.08)]">
                    <div className="flex items-start justify-between">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-[#6B675F] uppercase tracking-wider font-semibold">
                          Siswa Binaan Aktif
                        </span>
                        <span className="text-2xl font-extrabold text-[#284230]">{assignedStudents.length} Siswa</span>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-[#f6f3ed] flex items-center justify-center text-[#C1683F]">
                        <span className="material-symbols-outlined text-[22px]">diversity_3</span>
                      </div>
                    </div>
                    <span className="text-xs text-[#6B675F]">
                      {assignedStudents.length > 0 ? `${assignedStudents.length} siswa bimbingan terdaftar` : 'Belum ada siswa binaan'}
                    </span>
                  </div>

                  <TutorHonorSummary
                    monthLabel={currentMonthName}
                    completedCount={completedVisitsCount}
                    refreshKey={honorRefreshKey}
                  />

                  <div className="rounded-2xl bg-white p-5 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col justify-between gap-4 border border-[rgba(42,40,35,0.08)]">
                    <div className="flex items-start justify-between">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-[#6B675F] uppercase tracking-wider font-semibold">
                          Draf Laporan Evaluasi
                        </span>
                        <span className="text-2xl font-extrabold text-[#C1683F]">
                          {completedVisitsCount} / {visits.length}
                        </span>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-[#EFC9AE]/40 flex items-center justify-center text-[#C1683F]">
                        <span className="material-symbols-outlined text-[22px]">mark_chat_unread</span>
                      </div>
                    </div>
                    <span className="text-xs text-[#6B675F]">
                      {visits.filter((v) => v.status !== 'selesai').length} Menanti selesai
                    </span>
                  </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-7 bg-white rounded-3xl p-6 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col gap-5 border border-[rgba(42,40,35,0.08)]">
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-1 border-b border-[rgba(42,40,35,0.06)]">
                      <h2 className="text-base font-bold text-[#284230]">Rute Bimbingan Hari Ini</h2>
                      <span className="text-xs text-[#6B675F]">{visits.length} Sesi Terjadwal</span>
                    </div>

                    <div className="flex flex-col gap-3">
                      {visits.length === 0 ? (
                        <div className="rounded-2xl p-8 bg-[#FAF7F1] border border-dashed border-[rgba(42,40,35,0.15)] text-center">
                          <span className="text-sm font-bold text-[#1c1c18] block">Belum Ada Rute Bimbingan Hari Ini</span>
                          <span className="text-xs text-[#6B675F] mt-1 block">
                            Saat admin memasangkan siswa dengan tutor ({tutorName}), agenda visit akan tampil otomatis.
                          </span>
                        </div>
                      ) : (
                        visits.map((item) => {
                          const isActive = activeVisit && item.id === activeVisit.id;
                          const isSelesai = item.status === 'selesai';
                          const isLive = item.status === 'berlangsung';
                          const isCancelled =
                            item.status === 'dibatalkan' ||
                            item.status === 'dibatalkan_tutor' ||
                            item.status === 'dibatalkan_administratif';
                          const isTerminal = isSelesai || isCancelled;
                          const badgeLabel =
                            item.status in STATUS_LABELS
                              ? STATUS_LABELS[item.status as keyof typeof STATUS_LABELS].text
                              : item.status;
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleSelectActiveSession(item)}
                              className={`rounded-2xl p-4 flex flex-col gap-2.5 cursor-pointer border ${
                                isActive
                                  ? 'bg-[#FAF7F1] border-[#C1683F]/50 ring-1 ring-[#C1683F]/30'
                                  : 'bg-white border-[rgba(42,40,35,0.08)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center flex-wrap gap-1.5">
                                  <span className="text-sm font-bold text-[#1c1c18]">{item.studentName}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-[#f0eee8] text-[#6B675F] text-[10px] font-bold">
                                    {item.level}
                                  </span>
                                  {(isSelesai || isCancelled) && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#eef6ef] text-[#284230] text-[10px] font-bold">
                                      {badgeLabel}
                                    </span>
                                  )}
                                </div>
                                <span className="text-xs text-[#6B675F] font-semibold">{item.time}</span>
                              </div>
                              <p className="text-xs text-[#6B675F]">{item.address} • {item.subject}</p>
                              <div className="flex items-center justify-end gap-2">
                                {!isTerminal && !isLive && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleStartSession(item);
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#284230] text-white hover:bg-[#3F5A46] text-xs font-bold cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">play_arrow</span>
                                    <span>Mulai Sesi</span>
                                  </button>
                                )}
                                {isLive && (
                                  <button
                                    type="button"
                                    disabled={isSubmittingVisit}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleCheckoutSession(item);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#284230] text-white text-[11px] font-bold hover:bg-[#3F5A46] disabled:opacity-50 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                                    <span>{isSubmittingVisit ? 'Menyimpan...' : 'Check-out Sesi'}</span>
                                  </button>
                                )}
                                {!isTerminal && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setVisitToCancel(item);
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[rgba(42,40,35,0.15)] bg-white text-[#C1683F] hover:bg-[#FAF7F1] text-xs font-bold cursor-pointer"
                                  >
                                    <span>Batalkan</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-5 flex flex-col gap-6">
                    <div id="card-input-nilai" className="bg-white rounded-3xl p-6 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col gap-4 border border-[rgba(42,40,35,0.08)]">
                      <h3 className="text-base font-bold text-[#284230]">Input Nilai &amp; Refleksi Sesi</h3>
                      {!activeVisit ? (
                        <p className="text-xs text-[#6B675F]">Pilih siswa di rute bimbingan untuk memasukkan nilai.</p>
                      ) : (
                        <>
                          <div className="flex items-center justify-between bg-[#f6f3ed]/60 p-3 rounded-2xl">
                            <span className="text-xs font-bold text-[#1c1c18]">Skor Kuis ({activeVisit.studentName})</span>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={quizScore}
                              onChange={(e) => setQuizScore(Math.min(100, Math.max(0, Number(e.target.value))))}
                              className="w-16 px-2 py-1 bg-white border border-[rgba(42,40,35,0.15)] rounded-xl text-sm font-extrabold text-[#284230] text-center"
                            />
                          </div>
                          <textarea
                            rows={3}
                            value={qualitativeNotes}
                            onChange={(e) => setQualitativeNotes(e.target.value)}
                            className="w-full p-3 bg-[#FAF7F1] rounded-2xl text-xs text-[#1c1c18] border border-[rgba(42,40,35,0.12)]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEvaluation()}
                            className="w-full py-2.5 rounded-xl bg-[#3F5A46] text-white text-xs font-bold hover:bg-[#284230] cursor-pointer"
                          >
                            Simpan ke Database &amp; Sinkronkan WA
                          </button>
                        </>
                      )}
                    </div>

                    <TutorHonorPanel
                      tutorName={tutorName}
                      tutorId={resolvedTutorId}
                      visits={visits}
                      refreshKey={honorRefreshKey}
                      onHonorChanged={() => setHonorRefreshKey((k) => k + 1)}
                    />

                    <div id="card-draf-wa" className="bg-white rounded-3xl p-6 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col gap-3 border border-[rgba(42,40,35,0.08)]">
                      <h3 className="text-base font-bold text-[#284230]">Draf WhatsApp Wali Murid</h3>
                      {activeVisit ? (
                        <>
                          <div className="bg-[#FAF7F1] p-3.5 rounded-2xl text-xs text-[#1c1c18] whitespace-pre-line">
                            {waDraftText}
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleCopyDraft}
                              className="flex-1 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold cursor-pointer"
                            >
                              {copiedDraft ? 'Tersalin!' : 'Salin Draf'}
                            </button>
                            <a
                              href={`https://wa.me/${cleanPhoneTarget}?text=${encodeURIComponent(waDraftText)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold"
                            >
                              Kirim WA
                            </a>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#6B675F]">Draf WA tersedia setelah ada sesi aktif.</p>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
      {visitToCancel && (
        <CancelVisitModal
          visit={visitToCancel}
          role="tutor"
          rates={honorRates}
          settings={honorSettings}
          graceUsed={
            visitToCancel.studentId
              ? visits.filter(
                  (v) =>
                    v.studentId === visitToCancel.studentId &&
                    v.graceApplied &&
                    v.cancelledAt &&
                    monthKeyWib(new Date(v.cancelledAt)) === monthKeyWib(new Date())
                ).length
              : 0
          }
          onConfirm={handleConfirmCancel}
          onClose={() => setVisitToCancel(null)}
        />
      )}
    </div>
  );
};
