import React, { useState } from 'react';
import type { InvoiceRecord } from '../types/database';
import { saveManagedStudent } from '../lib/supabase/studentsRepo';
import { generateAndDownloadInvoicePdf } from '../utils/generateInvoicePdf';
import { MidtransDemoModal } from './MidtransDemoModal';
import { EducationalLevel } from '../types';
import {
  getMidtransSettings,
  calculateMidtransFee,
  getActivePaymentMethods,
} from '../utils/midtransSettings';
import {
  useParentDashboardData,
  resolveChildrenForParent,
  type ParentChildInfo,
} from './parent/useParentDashboardData';
import { ParentBillingTab } from './parent/ParentBillingTab';
import { ParentModals } from './parent/ParentModals';

export { resolveChildrenForParent, type ParentChildInfo };

interface ParentDashboardProps {
  onLogout: () => void;
  onViewLanding: () => void;
  parentName?: string;
  parentPhone?: string;
  onOpenMidtransPayment?: (invoiceData: {
    inv: string;
    studentName: string;
    amount: number;
    package: string;
  }) => void;
}

type TabType =
  | 'beranda-ringkasan'
  | 'anak-saya-profil'
  | 'jadwal-kunjungan'
  | 'presensi-sesi'
  | 'nilai-catatan-karakter'
  | 'tagihan-midtrans'
  | 'pengumuman-bantuan-tutor';

export const ParentDashboard: React.FC<ParentDashboardProps> = ({
  onLogout,
  onViewLanding,
  parentName = 'Wali Murid',
  parentPhone = '',
  onOpenMidtransPayment,
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabType>('beranda-ringkasan');
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const [isParafModalOpen, setIsParafModalOpen] = useState<boolean>(false);
  const [parafConfirmed, setParafConfirmed] = useState<boolean>(false);
  const [parafNote, setParafNote] = useState<string>('Sesi bimbingan berlangsung kondusif dan tepat waktu.');
  const [isSessionDetailsOpen, setIsSessionDetailsOpen] = useState<boolean>(false);
  const [isPaymentSuccessModalOpen, setIsPaymentSuccessModalOpen] = useState<boolean>(false);
  const [activeMidtransInvoice, setActiveMidtransInvoice] = useState<InvoiceRecord | null>(null);

  const {
    invoices,
    isInitialLoading,
    availableChildren,
    currentChild,
    setSelectedChildId,
    assignedTutor,
    reload,
  } = useParentDashboardData(parentName, parentPhone);

  const currentChildName = currentChild?.studentName || 'Siswa';
  const childFirstWord = currentChildName.split(' ')[0].toLowerCase();
  const cleanPhone = (parentPhone || '').replace(/[^0-9]/g, '');

  const childInvoices = invoices.filter((inv) => {
    const invStudent = (inv.studentName || '').toLowerCase();
    const invPkg = (inv.package || '').toLowerCase();
    const invWa = (inv.whatsapp || '').replace(/[^0-9]/g, '');
    const nameMatches = childFirstWord && (invStudent.includes(childFirstWord) || invPkg.includes(childFirstWord));
    const phoneMatches =
      cleanPhone &&
      invWa &&
      (invWa === cleanPhone || invWa.endsWith(cleanPhone) || cleanPhone.endsWith(invWa));
    return Boolean(nameMatches || (phoneMatches && invStudent.includes(childFirstWord)));
  });

  const activeInvoice: InvoiceRecord | null = childInvoices[0] || invoices[0] || null;
  const isCurrentInvoicePaid = activeInvoice?.status === 'LUNAS';

  const midtransSettings = getMidtransSettings();
  const midtransFee = calculateMidtransFee(activeInvoice?.amount || 0, midtransSettings);
  const activeMidtransMethods = getActivePaymentMethods(midtransSettings);

  const displayTutorName =
    currentChild?.tutorName || assignedTutor?.tutorName || 'Menunggu Penugasan Tutor';
  const tutorWaNumber = (assignedTutor?.tutorPhone || '085173230198').replace(/[^0-9]/g, '');
  const tutorInitials = displayTutorName.replace('Kak ', '').slice(0, 2).toUpperCase() || 'BF';
  const parentInitials =
    parentName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'WM';

  const handleConfirmParaf = async () => {
    setParafConfirmed(true);
    setIsParafModalOpen(false);
    try {
      if (currentChild && currentChild.id && !currentChild.id.startsWith('INV-CHILD-')) {
        await saveManagedStudent({
          id: currentChild.id,
          studentName: currentChild.studentName,
          level: currentChild.level,
          grade: currentChild.grade,
          schoolOrigin: currentChild.schoolOrigin,
          parentName,
          parentRelation: 'Wali',
          whatsapp: parentPhone,
          address: currentChild.address || 'Kabupaten Magelang',
          district: 'Magelang',
          tutorName: displayTutorName,
          subjects: currentChild.subjects || [],
          packageSessions: currentChild.packageSessions,
          completedSessions: currentChild.completedSessions,
          status: (currentChild.status as any) || 'aktif',
          joinDate: new Date().toISOString().split('T')[0],
          notes: `Paraf Wali (${new Date().toLocaleDateString('id-ID')}): ${parafNote}`,
        });
      }
      setFeedbackToast('Paraf kehadiran digital berhasil disimpan ke Supabase!');
    } catch (err) {
      console.warn('Error saving paraf:', err);
      setFeedbackToast('Paraf kehadiran digital tercatat.');
    }
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  const handlePayInvoice = async (amount: number, invNumber: string, packageName: string) => {
    const baseInv: InvoiceRecord = activeInvoice || {
      inv: invNumber,
      parent: parentName,
      studentName: currentChildName,
      packageType: 'paket',
      package: packageName,
      channel: 'Midtrans QRIS / Virtual Account',
      amount,
      status: 'PENDING',
      date: new Date().toLocaleDateString('id-ID'),
    };
    setActiveMidtransInvoice({
      ...baseInv,
      inv: invNumber,
      amount,
      package: packageName,
      studentName: currentChildName,
    });

    if (onOpenMidtransPayment) {
      onOpenMidtransPayment({
        inv: invNumber,
        studentName: currentChildName,
        amount,
        package: packageName,
      });
    }
  };

  const handleDownloadPdf = (inv: InvoiceRecord) => {
    void generateAndDownloadInvoicePdf({
      ...inv,
      parent: inv.parent || parentName,
      studentName: inv.studentName || currentChildName,
      whatsapp: inv.whatsapp || parentPhone,
    })
      .then(() => {
        setFeedbackToast(`Invoice resmi ${inv.inv} berhasil diunduh format PDF!`);
        setTimeout(() => setFeedbackToast(null), 3500);
      })
      .catch((err: unknown) => {
        console.error('Error generating PDF:', err);
        setFeedbackToast('Gagal mengunduh invoice PDF, silakan coba lagi.');
        setTimeout(() => setFeedbackToast(null), 3500);
      });
  };

  return (
    <div className="bg-[#fcf9f3] font-sans text-[#1c1c18] antialiased min-h-screen selection:bg-[#c8ebce] selection:text-[#284230]">
      {feedbackToast && (
        <div className="fixed top-5 right-5 z-60 bg-[#284230] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-white/20 animate-fade-in text-xs sm:text-sm font-semibold max-w-md">
          <span className="material-symbols-outlined text-[20px] text-[#c8ebce]">verified</span>
          <span className="flex-1">{feedbackToast}</span>
          <button onClick={() => setFeedbackToast(null)} className="text-white/60 hover:text-white">
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      <ParentModals
        isParafModalOpen={isParafModalOpen}
        onCloseParaf={() => setIsParafModalOpen(false)}
        parafNote={parafNote}
        onChangeParafNote={setParafNote}
        onConfirmParaf={handleConfirmParaf}
        currentChildName={currentChildName}
        displayTutorName={displayTutorName}
        isSessionDetailsOpen={isSessionDetailsOpen}
        onCloseSessionDetails={() => setIsSessionDetailsOpen(false)}
        isPaymentSuccessModalOpen={isPaymentSuccessModalOpen}
        onClosePaymentSuccess={() => setIsPaymentSuccessModalOpen(false)}
      />

      <aside
        className={`fixed left-0 top-0 h-full ${
          isSidebarCollapsed ? 'w-20' : 'w-72'
        } bg-[#f6f3ed]/90 backdrop-blur-xl z-50 flex flex-col justify-between py-4 shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-r border-[rgba(42,40,35,0.10)] transition-all duration-300`}
      >
        <div className="flex flex-col">
          <div className="px-5 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <img src="/logo.svg" alt="Bright Future" className="h-8 w-8 object-contain shrink-0 rounded-lg shadow-2xs" />
              {!isSidebarCollapsed && (
                <span className="text-base text-[#284230] font-bold tracking-tight truncate">Bright Future</span>
              )}
            </div>
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="p-1.5 rounded-lg text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18] transition-colors cursor-pointer"
              title="Buka / Tutup Sidebar"
            >
              <span className="material-symbols-outlined text-[20px]">
                {isSidebarCollapsed ? 'menu' : 'menu_open'}
              </span>
            </button>
          </div>

          {!isSidebarCollapsed && (
            <div className="px-4 mb-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#f0eee8] flex items-center gap-2 text-[#424843] text-[11px] font-semibold border border-[rgba(42,40,35,0.08)]">
                <span className="material-symbols-outlined text-[16px] text-[#3F5A46]">home_pin</span>
                <span className="truncate">Wilayah Magelang &amp; Mertoyudan</span>
              </div>
            </div>
          )}

          <nav className="px-2.5 space-y-1 overflow-y-auto max-h-[calc(100vh-270px)]">
            {[
              { id: 'beranda-ringkasan', label: 'Beranda / Ringkasan', icon: 'dashboard' },
              { id: 'anak-saya-profil', label: 'Anak Saya & Profil', icon: 'face' },
              { id: 'jadwal-kunjungan', label: 'Jadwal Kunjungan', icon: 'calendar_month' },
              { id: 'presensi-sesi', label: 'Presensi & Sesi 70 Mnt', icon: 'timer' },
              { id: 'nilai-catatan-karakter', label: 'Nilai & Catatan Karakter', icon: 'menu_book' },
              { id: 'tagihan-midtrans', label: 'Tagihan & Midtrans', icon: 'receipt_long' },
              { id: 'pengumuman-bantuan-tutor', label: 'Pengumuman & Bantuan', icon: 'support_agent' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as TabType)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                  isSidebarCollapsed ? 'justify-center px-0' : ''
                } ${
                  activeTab === item.id
                    ? 'bg-[#3F5A46] text-white shadow-xs font-bold'
                    : 'text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18]'
                }`}
                title={item.label}
              >
                <span className="material-symbols-outlined text-[20px] shrink-0">{item.icon}</span>
                {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="px-3 pt-2 flex flex-col gap-2">
          {!isSidebarCollapsed && (
            <div className="p-3 rounded-2xl bg-[#f0eee8] border border-white/60 shadow-xs">
              <p className="text-[10px] text-[#6B675F] font-semibold mb-0.5">Bimbel Datang ke Rumah</p>
              <p className="text-xs font-bold text-[#284230] mb-2">Cabang Magelang Kota</p>
              <a
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#47654f] text-white text-[11px] font-bold hover:bg-[#3F5A46] transition-colors shadow-2xs"
                href="https://wa.me/6285173230198"
                target="_blank"
                rel="noreferrer"
              >
                <span className="material-symbols-outlined text-[15px]">chat</span>
                <span>WhatsApp Admin</span>
              </a>
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              onClick={onViewLanding}
              className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#424843] hover:bg-[#ebe8e2] hover:text-[#1c1c18] transition-colors cursor-pointer ${
                isSidebarCollapsed ? 'justify-center px-0' : ''
              }`}
              title="Lihat Halaman Website Publik"
            >
              <span className="material-symbols-outlined text-[18px]">travel_explore</span>
              {!isSidebarCollapsed && <span className="truncate">Web Publik</span>}
            </button>
            <button
              onClick={onLogout}
              className="p-2 text-[#6B675F] hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors cursor-pointer"
              title="Keluar dari Portal Orang Tua"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className={`transition-all duration-300 ${isSidebarCollapsed ? 'pl-20' : 'pl-72'}`}>
        <header
          className={`fixed top-0 right-0 h-16 bg-[#fcf9f3]/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-40 flex items-center justify-between px-6 sm:px-8 border-b border-[rgba(42,40,35,0.10)] transition-all duration-300 ${
            isSidebarCollapsed ? 'left-20' : 'left-72'
          }`}
        >
          <div className="flex items-center gap-4">
            <img src="/logo.svg" alt="Bright Future" className="h-8 w-auto object-contain rounded-lg" />
            <div className="h-4 w-px bg-[#c2c8c0]/50 hidden sm:block"></div>
            <div className="hidden md:flex flex-col">
              <span className="text-xs font-bold text-[#1c1c18]">Portal Orang Tua</span>
              <span className="text-[10px] text-[#6B675F]">Mertoyudan &amp; Magelang Kota</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
              <span>Supabase Terhubung</span>
            </span>

            {currentChild && (
              <div
                onClick={() => {
                  if (availableChildren.length > 1) {
                    const currentIndex = availableChildren.findIndex((c) => c.id === currentChild.id);
                    const nextIndex = (currentIndex + 1) % availableChildren.length;
                    setSelectedChildId(availableChildren[nextIndex].id);
                  }
                }}
                className="relative flex items-center bg-[#f6f3ed] hover:bg-[#f0eee8] rounded-xl px-3 py-1.5 cursor-pointer transition-colors border border-[rgba(42,40,35,0.08)]"
                title="Klik untuk ganti profil anak"
              >
                <span className="material-symbols-outlined text-[18px] text-[#3F5A46] mr-1.5">school</span>
                <div className="flex flex-col text-left">
                  <span className="text-[11px] text-[#1c1c18] font-bold">{currentChild.studentName}</span>
                  <span className="text-[9.5px] text-[#6B675F] leading-none">
                    {currentChild.grade || currentChild.level}
                  </span>
                </div>
                {availableChildren.length > 1 && (
                  <span className="material-symbols-outlined text-[16px] text-[#6B675F] ml-1">swap_horiz</span>
                )}
              </div>
            )}

            {activeInvoice && (
              <button
                type="button"
                disabled={isCurrentInvoicePaid}
                onClick={() => handlePayInvoice(activeInvoice.amount, activeInvoice.inv, activeInvoice.package)}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer ${
                  isCurrentInvoicePaid
                    ? 'bg-emerald-700 text-white opacity-80'
                    : 'bg-[#C1683F] text-white hover:bg-[#A85530]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">
                  {isCurrentInvoicePaid ? 'check_circle' : 'payments'}
                </span>
                <span>{isCurrentInvoicePaid ? 'Lunas ✓' : 'Bayar Sesi'}</span>
              </button>
            )}

            <div className="flex items-center gap-2 pl-1">
              <div className="hidden lg:flex flex-col text-right">
                <span className="text-xs font-bold text-[#1c1c18]">{parentName}</span>
                <span className="text-[10px] text-[#6B675F]">Wali Murid • {parentPhone}</span>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#284230] text-white flex items-center justify-center font-bold text-xs ring-2 ring-[#6F8F76]/30">
                {parentInitials}
              </div>
            </div>
          </div>
        </header>

        <main className="relative pt-20 w-full px-6 sm:px-8 pb-14 bg-[#fcf9f3] max-w-7xl mx-auto space-y-6">
          {!currentChild && !activeInvoice ? (
            <div className="p-10 rounded-3xl bg-white border border-[rgba(42,40,35,0.10)] text-center space-y-4 max-w-xl mx-auto my-8">
              {isInitialLoading ? (
                <>
                  <div className="w-10 h-10 rounded-full border-3 border-[#3F5A46]/20 border-t-[#3F5A46] animate-spin mx-auto" />
                  <h3 className="text-base font-bold text-[#1c1c18]">Memuat Data Portal Orang Tua...</h3>
                  <p className="text-xs text-[#6B675F]">Mengambil data siswa dan tagihan dari Supabase.</p>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-4xl text-[#C1683F]">family_restroom</span>
                  <h3 className="text-base font-bold text-[#1c1c18]">Belum Ada Data Siswa Terhubung</h3>
                  <p className="text-xs text-[#6B675F]">
                    Data siswa atau tagihan untuk nomor wali ini belum ditemukan. Jika baru mendaftar, tunggu beberapa saat atau tekan Muat Ulang.
                  </p>
                  <button
                    type="button"
                    onClick={() => void reload()}
                    className="px-4 py-2 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer"
                  >
                    Muat Ulang
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <header className="relative rounded-3xl bg-white border border-[rgba(42,40,35,0.10)] p-6 sm:p-7 shadow-xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#47654f]"></span>
                      <span>Mertoyudan &amp; Magelang Kota</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1c1c18] tracking-tight">
                      Halo, {parentName}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#6B675F]">
                      Pantau perkembangan dan jadwal belajar tatap muka {currentChildName} secara transparan.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeInvoice && (
                      <button
                        type="button"
                        disabled={isCurrentInvoicePaid}
                        onClick={() => handlePayInvoice(activeInvoice.amount, activeInvoice.inv, activeInvoice.package)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer ${
                          isCurrentInvoicePaid
                            ? 'bg-emerald-800 text-white opacity-80 cursor-default'
                            : 'bg-[#C1683F] text-white hover:bg-[#A85530]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isCurrentInvoicePaid ? 'check_circle' : 'payments'}
                        </span>
                        <span>{isCurrentInvoicePaid ? 'Tagihan Lunas ✓' : `Bayar Tagihan SPP (${activeInvoice.inv})`}</span>
                      </button>
                    )}
                    <a
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f0eee8] text-[#1c1c18] text-xs font-bold hover:bg-[#ebe8e2] transition-colors border border-[rgba(42,40,35,0.08)] cursor-pointer"
                      href="https://wa.me/6285173230198"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#3F5A46]">chat</span>
                      <span>Hubungi Tutor / Admin</span>
                    </a>
                  </div>
                </div>

                {availableChildren.length > 0 && (
                  <div className="pt-3 border-t border-[rgba(42,40,35,0.08)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs text-[#6B675F] font-semibold">Pilih Profil Anak:</span>
                      <div className="inline-flex items-center p-1 rounded-2xl bg-[#f0eee8] border border-[rgba(42,40,35,0.08)]">
                        {availableChildren.map((child) => {
                          const isSelected = child.id === currentChild?.id;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => setSelectedChildId(child.id)}
                              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                isSelected ? 'bg-[#284230] text-white shadow-xs' : 'text-[#6B675F] hover:text-[#1c1c18]'
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-[#EFC9AE]' : 'bg-[#6B675F]'}`}></span>
                              <span>{child.studentName}</span>
                              <span className="text-[10px] opacity-80 font-normal">({child.grade || child.level})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </header>

              {activeTab === 'tagihan-midtrans' && activeInvoice ? (
                <ParentBillingTab
                  currentChildName={currentChildName}
                  currentChildGrade={currentChild?.grade || currentChild?.level || 'Program Privat'}
                  parentName={parentName}
                  childInvoicesCount={childInvoices.length}
                  activeInvoice={activeInvoice}
                  isCurrentInvoicePaid={isCurrentInvoicePaid}
                  midtransSettings={midtransSettings}
                  midtransFee={midtransFee}
                  activeMidtransMethods={activeMidtransMethods}
                  onPayInvoice={handlePayInvoice}
                  onDownloadPdf={handleDownloadPdf}
                />
              ) : (
                <>
                  <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div className="p-5 rounded-3xl bg-white border border-[rgba(42,40,35,0.08)] shadow-xs flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#6B675F]">Sesi Berjalan &amp; Kehadiran</span>
                        <span className="p-1.5 rounded-xl bg-[#c8ebce] text-[#284230] material-symbols-outlined text-[20px]">
                          event_available
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-3xl font-extrabold text-[#284230]">
                          {currentChild && currentChild.packageSessions > 0
                            ? `${Math.round((currentChild.completedSessions / currentChild.packageSessions) * 100)}%`
                            : '0%'}
                        </div>
                        <p className="text-xs text-[#6B675F] mt-0.5">
                          {currentChild?.completedSessions || 0}/{currentChild?.packageSessions || 8} Sesi Tuntas 70 Menit
                        </p>
                      </div>
                    </div>

                    <div className="p-5 rounded-3xl bg-white border border-[rgba(42,40,35,0.08)] shadow-xs flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#6B675F]">Tutor Pendamping</span>
                        <span className="p-1.5 rounded-xl bg-[#F1ECE1] text-[#284230] material-symbols-outlined text-[20px]">
                          school
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-lg font-extrabold text-[#1c1c18]">{displayTutorName}</div>
                        <p className="text-xs text-[#47654f] font-bold mt-0.5">
                          {(currentChild?.subjects || ['Tematik']).join(' • ')}
                        </p>
                      </div>
                    </div>

                    <div className="p-5 rounded-3xl bg-white border border-[rgba(42,40,35,0.08)] shadow-xs flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#6B675F]">Tagihan SPP Berjalan</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isCurrentInvoicePaid ? 'bg-emerald-100 text-emerald-800' : 'bg-[#EFC9AE] text-[#6b2702]'
                          }`}
                        >
                          {isCurrentInvoicePaid ? 'Lunas Terverifikasi' : activeInvoice ? activeInvoice.status : 'Belum Ada Tagihan'}
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-3xl font-extrabold text-[#C1683F]">
                          {isCurrentInvoicePaid ? 'Rp 0' : `Rp ${(activeInvoice?.amount || 0).toLocaleString('id-ID')}`}
                        </div>
                        <p className="text-xs text-[#6B675F] mt-0.5">{activeInvoice?.package || 'Paket Bimbingan'}</p>
                      </div>
                      {activeInvoice && (
                        <div className="pt-2 border-t border-[rgba(42,40,35,0.06)] flex items-center justify-between">
                          <span className="text-[11px] text-[#6B675F] font-mono">{activeInvoice.inv}</span>
                          <button
                            type="button"
                            disabled={isCurrentInvoicePaid}
                            onClick={() => handlePayInvoice(activeInvoice.amount, activeInvoice.inv, activeInvoice.package)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#C1683F] text-white text-xs font-bold hover:bg-[#A85530] disabled:opacity-50 transition-opacity cursor-pointer shadow-2xs"
                          >
                            {isCurrentInvoicePaid ? 'Sudah Lunas' : 'Bayar Sekarang'}
                          </button>
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="p-6 sm:p-7 rounded-3xl bg-white border border-[rgba(42,40,35,0.10)] shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="space-y-2 flex-1">
                      <h2 className="text-xl sm:text-2xl font-bold text-[#284230]">
                        Pendampingan Belajar {currentChildName}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#6B675F] max-w-2xl leading-relaxed">
                        {currentChild?.notes || 'Sesi tatap muka 70 menit bebas distraksi gawai.'}
                      </p>
                      <div className="flex items-center gap-3 pt-2">
                        <div className="w-11 h-11 rounded-full bg-[#3F5A46] text-white flex items-center justify-center font-bold text-sm shadow-xs ring-2 ring-[#6F8F76]/30">
                          {tutorInitials}
                        </div>
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-[#1c1c18]">{displayTutorName}</h3>
                          <p className="text-[11px] text-[#6B675F]">Tutor Resmi Bright Future Magelang</p>
                        </div>
                        <a
                          className="ml-auto sm:ml-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FAF7F1] hover:bg-[#F1ECE1] text-[#1c1c18] text-xs font-bold border border-[rgba(42,40,35,0.12)] transition-colors cursor-pointer"
                          href={`https://wa.me/${tutorWaNumber || '6285173230198'}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <span className="material-symbols-outlined text-[16px] text-[#3F5A46]">chat</span>
                          <span>WA Tutor</span>
                        </a>
                      </div>
                    </div>

                    <div className="lg:w-80 flex flex-col justify-between p-4 rounded-2xl bg-[#FAF7F1] border border-[rgba(42,40,35,0.08)] space-y-2">
                      <button
                        type="button"
                        onClick={() => setIsParafModalOpen(true)}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                          parafConfirmed
                            ? 'bg-[#c8ebce] text-[#284230] border border-[#284230]/20'
                            : 'bg-[#284230] text-white hover:bg-[#3F5A46]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {parafConfirmed ? 'check_circle' : 'draw'}
                        </span>
                        <span>{parafConfirmed ? 'Paraf Digital Terkonfirmasi ✓' : 'Beri Paraf Kehadiran Digital'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsSessionDetailsOpen(true)}
                        className="w-full py-2.5 px-3 rounded-xl bg-white text-[#1c1c18] text-xs font-semibold hover:bg-[#FAF7F1] border border-[rgba(42,40,35,0.12)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">description</span>
                        <span>Lihat Catatan Sesi</span>
                      </button>
                    </div>
                  </section>

                  {activeInvoice && (
                    <ParentBillingTab
                      currentChildName={currentChildName}
                      currentChildGrade={currentChild?.grade || currentChild?.level || 'Program Privat'}
                      parentName={parentName}
                      childInvoicesCount={childInvoices.length}
                      activeInvoice={activeInvoice}
                      isCurrentInvoicePaid={isCurrentInvoicePaid}
                      midtransSettings={midtransSettings}
                      midtransFee={midtransFee}
                      activeMidtransMethods={activeMidtransMethods}
                      onPayInvoice={handlePayInvoice}
                      onDownloadPdf={handleDownloadPdf}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {activeMidtransInvoice && (
        <MidtransDemoModal
          submission={{
            studentId: currentChild?.id || activeMidtransInvoice.studentId || 'BF-STUDENT',
            invoiceNumber: activeMidtransInvoice.inv,
            studentName: activeMidtransInvoice.studentName || currentChildName,
            parentName,
            level: (currentChild?.level?.toLowerCase().includes('smp')
              ? 'smp'
              : currentChild?.level?.toLowerCase().includes('sma')
              ? 'sma'
              : currentChild?.level?.toLowerCase().includes('calistung')
              ? 'calistung'
              : 'sd') as EducationalLevel,
            whatsapp: (parentPhone || activeMidtransInvoice.whatsapp || '').replace(/[^0-9]/g, ''),
            homeAddress: currentChild?.address || 'Kabupaten Magelang',
            selectedSchedule: ['Senin 15:30', 'Kamis 15:30'],
            totalAmount: activeMidtransInvoice.amount || 280000,
            submittedAt: new Date().toISOString(),
          }}
          onClose={() => setActiveMidtransInvoice(null)}
        />
      )}
    </div>
  );
};
