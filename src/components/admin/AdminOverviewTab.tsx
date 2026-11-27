import React from 'react';
import type {
  RegistrationRecord,
  TutorVisitRecord,
} from '../../types/database';
import type { ManagedStudent } from './studentData';
import { AdminInvoiceItem, calculateInvoiceDynamicStatus } from './invoiceHelpers';

export interface AdminOverviewTabProps {
  activeAdminName: string;
  selectedFilterRegion: string;
  onChangeFilterRegion: (region: string) => void;
  isLoadingData: boolean;
  onSyncData: () => void;
  managedStudents: ManagedStudent[];
  registrations: RegistrationRecord[];
  pendingCount: number;
  invoices: AdminInvoiceItem[];
  tutorVisits: TutorVisitRecord[];
  activeTutorsCount: number;
  isRegVerified: (reg: RegistrationRecord) => boolean;
  onVerifyStudent: (studentId: string) => void;
  onSelectRegistration: (reg: RegistrationRecord) => void;
  onNavigateTab: (tab: 'jadwal' | 'midtrans' | 'siswa' | 'nilai' | 'lkpd') => void;
  onShowFeedback: (msg: string) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  activeAdminName,
  selectedFilterRegion,
  onChangeFilterRegion,
  isLoadingData,
  onSyncData,
  managedStudents,
  registrations,
  pendingCount,
  invoices,
  tutorVisits,
  activeTutorsCount,
  isRegVerified,
  onVerifyStudent,
  onSelectRegistration,
  onNavigateTab,
  onShowFeedback,
}) => {
  const totalPaid = invoices
    .filter((i) => calculateInvoiceDynamicStatus(i).isPaid)
    .reduce((sum, curr) => sum + (Number(curr.amount) || 0), 0);
  const targetRevenue = 35000000;
  const pct = Math.min(100, Math.round((totalPaid / targetRevenue) * 100));

  const overdueCount = invoices.filter((i) => calculateInvoiceDynamicStatus(i).isOverdue).length;
  const unpaidInvoices = invoices.filter((i) => !calculateInvoiceDynamicStatus(i).isPaid);
  const unpaidTotal = unpaidInvoices.reduce((sum, curr) => sum + (Number(curr.amount) || 0), 0);

  const completedVisits = tutorVisits.filter((v) => v.status === 'selesai');
  const activeVisits = tutorVisits.filter(
    (v) => v.status === 'berlangsung' || v.status === 'berikutnya'
  );
  const plannedVisits = tutorVisits.filter((v) => v.status === 'antre');

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Top Banner & Control Filters */}
      <section className="pb-3 border-b border-[#2A2823]/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ebe8e2] text-[#6B675F] text-xs font-semibold mb-2">
              <span className="w-2 h-2 rounded-full bg-[#6F8F76] animate-pulse"></span>
              <span className="uppercase tracking-wider text-[#284230]">
                Live Operational Hub • Kab. Magelang
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2A2823] tracking-tight">
              Selamat Datang, {activeAdminName}
            </h1>
            <p className="text-sm text-[#6B675F] mt-1">
              Overview operasional bimbel house-to-house, rute GPS tutor, dan rekonsiliasi pembayaran.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedFilterRegion}
              onChange={(e) => onChangeFilterRegion(e.target.value)}
              className="bg-white text-xs font-bold text-[#2A2823] py-2 px-3.5 rounded-xl border border-[#2A2823]/10 shadow-xs focus:ring-2 focus:ring-[#3F5A46] cursor-pointer"
            >
              <option value="Semua Wilayah Magelang">Semua Wilayah Kab. Magelang</option>
              <option value="Secang">Secang &amp; Sekitarnya</option>
              <option value="Mungkid">Mungkid &amp; Mertoyudan</option>
              <option value="Muntilan">Muntilan &amp; Salam</option>
              <option value="Krincing">Krincing</option>
            </select>

            <button
              onClick={onSyncData}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#3F5A46] border border-[#3F5A46]/30 text-xs font-bold shadow-xs hover:bg-[#c8ebce]/30 cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  isLoadingData ? 'animate-spin' : ''
                }`}
              >
                sync
              </span>
              <span>Sync Supabase</span>
            </button>
          </div>
        </div>
      </section>

      {/* Bento Metric Cards (4 Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Metric 1: Basis Siswa Terdaftar */}
        <div className="p-5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#2A2823]/10 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#c8ebce] flex items-center justify-center text-[#284230]">
              <span className="material-symbols-outlined text-[22px]">face</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
              +{registrations.length} dari Web
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[11px] text-[#6B675F] uppercase tracking-wider font-bold">
              Basis Siswa Terdaftar
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-[#2A2823]">
                {managedStudents.length + registrations.length}
              </span>
              <span className="text-xs text-[#6B675F]">Siswa Aktif</span>
            </div>
            <div className="mt-3 flex items-center gap-2 pt-2 border-t border-[#2A2823]/10 text-xs text-[#6B675F]">
              <span className="w-2 h-2 rounded-full bg-[#C1683F] animate-ping"></span>
              <span>{pendingCount} Pendaftaran Supabase</span>
            </div>
          </div>
        </div>

        {/* Metric 2: Omset Terverifikasi */}
        <div className="p-5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#2A2823]/10 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#ebe8e2] flex items-center justify-center text-[#3F5A46]">
              <span className="material-symbols-outlined text-[22px]">account_balance</span>
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#284230] animate-pulse"></span>
              <span>Midtrans Live</span>
            </div>
          </div>
          <div className="mt-3">
            <p className="text-[11px] text-[#6B675F] uppercase tracking-wider font-bold">
              Omset Terverifikasi Midtrans
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-[#3F5A46]">
                Rp {totalPaid.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B675F]">
              <span>Target Rp {targetRevenue.toLocaleString('id-ID')}</span>
              <span className="font-bold text-[#3F5A46]">{pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#ebe8e2] mt-1 overflow-hidden">
              <div className="h-full bg-[#6F8F76] rounded-full" style={{ width: `${pct}%` }}></div>
            </div>
          </div>
        </div>

        {/* Metric 3: Piutang SPP */}
        <div className="p-5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#2A2823]/10 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#EFC9AE]/70 flex items-center justify-center text-[#6b2702]">
              <span className="material-symbols-outlined text-[22px]">receipt_long</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#EFC9AE] text-[#6b2702] text-[10px] font-bold">
              {overdueCount} Terlambat
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[11px] text-[#6B675F] uppercase tracking-wider font-bold">
              Piutang Belum Terbayar
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-[#6b2702]">
                Rp {unpaidTotal.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between pt-2 border-t border-[#2A2823]/10 text-xs">
              <span className="text-[#6B675F]">{unpaidInvoices.length} Invoice Menunggu</span>
              <button
                onClick={() =>
                  window.open(
                    'https://wa.me/?text=Halo%20Bapak%2FIbu%20Wali%20Murid%20Bright%20Future%2C%20ini%20pengingat%20tagihan%20SPP%20bimbel%20privat%20bulan%20ini.%20Terima%20kasih.',
                    '_blank'
                  )
                }
                className="text-[#C1683F] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px]">send</span>
                <span>Broadcast WA</span>
              </button>
            </div>
          </div>
        </div>

        {/* Metric 4: Kunjungan Hari Ini */}
        <div className="p-5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#2A2823]/10 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#c8ebce] flex items-center justify-center text-[#284230]">
              <span className="material-symbols-outlined text-[22px]">pin_drop</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#ebe8e2] text-[#2A2823] text-[10px] font-bold">
              Radius GPS 50m
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[11px] text-[#6B675F] uppercase tracking-wider font-bold">
              Kunjungan Rumah Hari Ini
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-[#2A2823]">{tutorVisits.length}</span>
              <span className="text-xs text-[#6B675F]">Sesi 70 Menit</span>
            </div>
            <div className="mt-3 flex items-center justify-between pt-2 border-t border-[#2A2823]/10 text-[11px] font-semibold">
              <span className="text-[#284230]">{completedVisits.length} Selesai</span>
              <span className="text-[#C1683F]">{activeVisits.length} On-Duty</span>
              <span className="text-[#6B675F]">{plannedVisits.length} Terjadwal</span>
            </div>
          </div>
        </div>
      </section>

      {/* 12-Column Grid: Left Radar Kunjungan (7 col) & Right Midtrans Feed (5 col) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Radar Penugasan & Rute Tutor */}
        <div className="lg:col-span-7 p-6 rounded-3xl bg-white/80 backdrop-blur-xl border border-[#2A2823]/10 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#2A2823]/10">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#284230] animate-pulse"></span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#284230]">
                  Geofence GPS Radar • Live 70-Mnt
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#2A2823] mt-0.5">
                Penugasan &amp; Rute Tutor Hari Ini
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#F1ECE1] text-[#6B675F] text-xs font-semibold self-start sm:self-auto">
              {activeTutorsCount} Tutor Aktif Magelang
            </span>
          </div>

          <div className="space-y-3">
            {tutorVisits.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#FAF7F1] border border-dashed border-[#2A2823]/15 text-center text-xs text-[#6B675F]">
                Belum ada kunjungan tutor terjadwal di Supabase.
              </div>
            ) : (
              tutorVisits.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-white border border-[#2A2823]/8 shadow-xs hover:shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#c8ebce] flex items-center justify-center text-[#284230] font-bold text-sm shrink-0">
                      {item.studentName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#2A2823]">{item.studentName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#f0eee8] text-[#6B675F] text-[10px] font-semibold">
                          {item.level}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
                          {item.subject}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B675F] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-[#3F5A46]">
                          person_pin
                        </span>
                        <span>
                          Tutor: <strong className="text-[#2A2823]">{item.tutorName || 'Tutor'}</strong> ({item.time})
                        </span>
                      </p>
                      <p className="text-[11px] text-[#6B675F] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">home_pin</span>
                        <span>{item.address}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-end justify-between sm:justify-center shrink-0 pt-2 sm:pt-0">
                    {item.status === 'selesai' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
                        <span className="material-symbols-outlined text-[13px]">check_circle</span>
                        <span>Selesai (Presensi Valid)</span>
                      </span>
                    )}
                    {item.status === 'berlangsung' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFC9AE] text-[#6b2702] text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#C1683F] animate-ping"></span>
                        <span>Berlangsung</span>
                      </span>
                    )}
                    {item.status === 'berikutnya' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0eee8] text-[#2A2823] text-[10px] font-bold">
                        <span className="material-symbols-outlined text-[13px] text-[#C1683F]">
                          motorcycle
                        </span>
                        <span>Berikutnya</span>
                      </span>
                    )}
                    {item.status === 'antre' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#c8ebce]/80 text-[#284230] text-[10px] font-bold">
                        <span className="material-symbols-outlined text-[13px]">
                          event_available
                        </span>
                        <span>Terjadwal</span>
                      </span>
                    )}
                    <span className="text-[10px] text-[#6B675F] mt-1">Geofence GPS 50m</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-[#6B675F]">
              Pembaruan presensi GPS tutor tercatat langsung di PostgreSQL Supabase.
            </span>
            <button
              onClick={() => onNavigateTab('jadwal')}
              className="text-[#284230] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Lihat Seluruh Jadwal &amp; Rute Maps</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Keuangan & Midtrans Snap Feed */}
        <div className="lg:col-span-5 p-6 rounded-3xl bg-white/80 backdrop-blur-xl border border-[#2A2823]/10 shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#2A2823]/10">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#6F8F76]"></span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#6B675F]">
                  Midtrans Snap API &amp; Webhook
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#2A2823] mt-0.5">Arus Pembayaran &amp; Tagihan</h2>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
              99.98% Uptime
            </span>
          </div>

          <div className="space-y-3">
            {invoices.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white border border-[#2A2823]/8 text-center text-xs text-[#6B675F]">
                Belum ada riwayat tagihan &amp; transaksi.
              </div>
            ) : (
              invoices.slice(0, 4).map((inv) => {
                const statusInfo = calculateInvoiceDynamicStatus(inv);
                const cleanWa = (inv.whatsapp || '').replace(/[^0-9]/g, '');
                return (
                  <div
                    key={inv.inv}
                    className="p-3.5 rounded-2xl bg-white border border-[#2A2823]/8 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#2A2823]">{inv.inv}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            statusInfo.isPaid
                              ? 'bg-[#c8ebce] text-[#284230]'
                              : statusInfo.isOverdue
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : 'bg-[#f0eee8] text-[#2A2823]'
                          }`}
                        >
                          {inv.channel || 'Midtrans Snap'}
                        </span>
                      </div>
                      <p className="text-xs text-[#2A2823] font-semibold truncate">
                        {inv.parent ? `${inv.parent} (Wali ${inv.studentName})` : inv.studentName}
                      </p>
                      <p className="text-[11px] text-[#6B675F]">
                        {inv.package} • Rp {(inv.amount || 0).toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-1">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          statusInfo.isPaid
                            ? 'bg-[#c8ebce] text-[#284230]'
                            : statusInfo.isOverdue
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {statusInfo.displayStatus}
                      </span>
                      {!statusInfo.isPaid && (
                        <button
                          type="button"
                          onClick={() =>
                            window.open(
                              `https://wa.me/${cleanWa || '6285173230198'}?text=${encodeURIComponent(
                                `Halo Bapak/Ibu ${inv.parent || 'Wali Murid'}, ini pengingat tagihan SPP bimbel Bright Future dengan nomor invoice ${inv.inv} sebesar Rp ${(inv.amount || 0).toLocaleString('id-ID')}. Terima kasih.`
                              )}`,
                              '_blank'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#C1683F] text-white text-[10px] font-bold shadow-xs hover:opacity-90 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[12px]">chat</span>
                          <span>Ingatkan WA</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-[#2A2823]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#6B675F] font-bold">Ekspor Data:</span>
              <button
                onClick={() => onShowFeedback('Laporan format PDF disiapkan')}
                className="px-2 py-1 rounded-lg bg-white hover:bg-[#ebe8e2] text-[11px] font-bold text-[#2A2823] border border-[#2A2823]/10 shadow-xs cursor-pointer"
              >
                PDF
              </button>
              <button
                onClick={() => onShowFeedback('Laporan format Excel disiapkan')}
                className="px-2 py-1 rounded-lg bg-white hover:bg-[#ebe8e2] text-[11px] font-bold text-[#2A2823] border border-[#2A2823]/10 shadow-xs cursor-pointer"
              >
                Excel
              </button>
              <button
                onClick={() => onShowFeedback('Laporan format CSV disiapkan')}
                className="px-2 py-1 rounded-lg bg-white hover:bg-[#ebe8e2] text-[11px] font-bold text-[#2A2823] border border-[#2A2823]/10 shadow-xs cursor-pointer"
              >
                CSV
              </button>
            </div>
            <button
              onClick={() => onNavigateTab('midtrans')}
              className="text-xs text-[#284230] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Kelola Semua Transaksi</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Bento Row: Calon Siswa Baru Supabase Live, Progres Afektif & Bank Promo */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {/* Card 1: Verifikasi Calon Siswa (Supabase Live) */}
        <div className="p-5 rounded-3xl bg-white/80 backdrop-blur-xl border border-[#2A2823]/10 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#C1683F]"></span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#6B675F]">
                  Supabase Database Live
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#EFC9AE] text-[#6b2702] text-[10px] font-bold">
                {registrations.length} Pendaftaran Baru
              </span>
            </div>

            <h3 className="text-base font-bold text-[#2A2823] mt-2">
              Verifikasi Calon Siswa Baru
            </h3>
            <p className="text-xs text-[#6B675F]">
              Permintaan bimbel privat masuk dari website landing page ke database Supabase.
            </p>

            <div className="mt-4 space-y-3">
              {registrations.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-dashed border-[#2A2823]/15 text-center text-xs text-[#6B675F]">
                  {isLoadingData
                    ? 'Memuat data dari Supabase...'
                    : 'Belum ada pendaftaran baru di Supabase.'}
                </div>
              ) : (
                registrations.slice(0, 3).map((reg) => (
                  <div
                    key={reg.studentId}
                    className="p-3.5 rounded-xl bg-white border border-[#2A2823]/8 shadow-xs flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-xs font-bold text-[#2A2823] block leading-tight">
                          {reg.studentName}
                        </span>
                        <span className="text-[11px] text-[#6B675F]">
                          {reg.level.toUpperCase()} • Wali: {reg.parentName}
                        </span>
                        <span className="text-[10px] text-[#6B675F] block truncate max-w-[200px]">
                          {reg.homeAddress}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isRegVerified(reg)
                            ? 'bg-[#c8ebce] text-[#284230]'
                            : 'bg-[#EFC9AE] text-[#6b2702]'
                        }`}
                      >
                        {isRegVerified(reg) ? 'TERVERIFIKASI' : 'PENDING'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-[#2A2823]/5">
                      {!isRegVerified(reg) ? (
                        <button
                          onClick={() => onVerifyStudent(reg.studentId)}
                          className="flex-1 py-1.5 rounded-lg bg-[#284230] text-white text-[11px] font-bold hover:bg-[#3F5A46] transition-colors cursor-pointer"
                        >
                          Verifikasi &amp; Buat Akun
                        </button>
                      ) : (
                        <span className="flex-1 py-1 text-center text-[#284230] text-[11px] font-bold">
                          ✓ Akun Aktif
                        </span>
                      )}
                      <button
                        onClick={() => onSelectRegistration(reg)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#f0eee8] text-[#6B675F] text-[11px] font-bold hover:text-[#2A2823] cursor-pointer"
                      >
                        Detail
                      </button>
                      <a
                        href={`https://wa.me/${reg.whatsapp.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-[#25D366] text-white hover:bg-emerald-600 cursor-pointer"
                        title="Chat WhatsApp Wali"
                      >
                        <span className="material-symbols-outlined text-[15px]">chat</span>
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('siswa')}
            className="pt-2 text-xs text-[#284230] font-bold hover:underline inline-flex items-center justify-between cursor-pointer"
          >
            <span>Buka Roster Lengkap Data Siswa</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>

        {/* Card 2: Catatan Perkembangan & Afektif */}
        <div className="p-5 rounded-3xl bg-white/80 backdrop-blur-xl border border-[#2A2823]/10 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#6F8F76]"></span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#6B675F]">
                  Catatan Harian Tutor
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold">
                Sinkron WhatsApp
              </span>
            </div>

            <h3 className="text-base font-bold text-[#2A2823] mt-2">
              Perkembangan &amp; Afektif Siswa
            </h3>
            <p className="text-xs text-[#6B675F]">
              Laporan belajar diisi langsung oleh tutor segera setelah sesi 70 menit selesai.
            </p>

            <div className="mt-4 space-y-3">
              {completedVisits.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-dashed border-[#2A2823]/15 text-center text-xs text-[#6B675F]">
                  Belum ada laporan perkembangan tutor terbaru.
                </div>
              ) : (
                completedVisits.slice(0, 2).map((visit) => (
                  <div
                    key={visit.id}
                    className="p-3 rounded-xl bg-white border border-[#2A2823]/8 shadow-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#2A2823]">
                        {visit.studentName} ({visit.level})
                      </span>
                      <span className="text-[10px] text-[#6B675F]">{visit.time}</span>
                    </div>
                    <p className="text-xs text-[#6B675F] leading-relaxed">
                      Catatan Tutor: <em>"{visit.notes || 'Sesi selesai dengan baik.'}"</em>
                    </p>
                    <div className="flex items-center gap-1 text-[#3F5A46] text-[10px] font-semibold pt-1">
                      <span className="material-symbols-outlined text-[14px]">done_all</span>
                      <span>
                        Skor Evaluasi: {visit.score ?? '-'} • {visit.tutorName || 'Tutor'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('nilai')}
            className="pt-2 text-xs text-[#284230] font-bold hover:underline inline-flex items-center justify-between cursor-pointer"
          >
            <span>Buka Buku Nilai &amp; Rapor Afektif</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>

        {/* Card 3: Bank Materi, LKPD & Promo */}
        <div className="p-5 rounded-3xl bg-white/80 backdrop-blur-xl border border-[#2A2823]/10 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#47654f]"></span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#6B675F]">
                  Resource &amp; Promosi
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#f0eee8] text-[#2A2823] text-[10px] font-bold">
                LMS Cloud
              </span>
            </div>

            <h3 className="text-base font-bold text-[#2A2823] mt-2">Bank Materi &amp; Promo Aktif</h3>
            <p className="text-xs text-[#6B675F]">
              Distribusi LKPD cetak/digital dan voucher promosi bimbel di Magelang.
            </p>

            <div className="mt-4 space-y-2.5">
              <div className="p-3 rounded-xl bg-white border border-[#2A2823]/8 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#f0eee8] flex items-center justify-center text-[#3F5A46]">
                    <span className="material-symbols-outlined text-[20px]">menu_book</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#2A2823] block leading-tight">
                      Modul &amp; LKPD Fisik
                    </span>
                    <span className="text-[10px] text-[#6B675F]">Kurikulum Merdeka 2026</span>
                  </div>
                </div>
                <span className="text-base font-bold text-[#2A2823]">Review Queue</span>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#2A2823]/8 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#c8ebce] flex items-center justify-center text-[#284230]">
                    <span className="material-symbols-outlined text-[20px]">quiz</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#2A2823] block leading-tight">
                      Bank Soal &amp; Try Out
                    </span>
                    <span className="text-[10px] text-[#6B675F]">SD UMUM, SMP &amp; UTBK</span>
                  </div>
                </div>
                <span className="text-base font-bold text-[#2A2823]">Terintegrasi</span>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#2A2823]/8 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EFC9AE]/70 flex items-center justify-center text-[#6b2702]">
                    <span className="material-symbols-outlined text-[20px]">loyalty</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#2A2823] block leading-tight">
                      Diskon Saudara Kandung 10%
                    </span>
                    <span className="text-[10px] text-[#6B675F]">Otomatis di Form Daftar</span>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#C1683F]">Aktif</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('lkpd')}
            className="pt-2 text-xs text-[#284230] font-bold hover:underline inline-flex items-center justify-between cursor-pointer"
          >
            <span>Kelola Modul &amp; LKPD Belajar</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      </section>
    </div>
  );
};
