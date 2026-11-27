import React from 'react';
import { MidtransSettingsSubTab } from './MidtransSettingsSubTab';
import {
  AdminInvoiceItem,
  calculateInvoiceDynamicStatus,
  formatIndoDate,
} from './invoiceHelpers';

export interface AdminBillingTabProps {
  activeTab: 'tagihan' | 'midtrans' | 'terlambat';
  midtransSubTab: 'transaksi' | 'pengaturan';
  onChangeMidtransSubTab: (tab: 'transaksi' | 'pengaturan') => void;
  validInvoices: AdminInvoiceItem[];
  onOpenNewInvoiceModal: () => void;
  onToggleInvoiceStatus: (invNum: string) => void;
  onSendInvoiceWA: (inv: AdminInvoiceItem) => void;
  onDownloadInvoicePdf: (inv: AdminInvoiceItem) => void;
  onSelectInvoiceForDetail: (inv: AdminInvoiceItem) => void;
  onDeleteInvoice: (invNum: string) => void;
}

export const AdminBillingTab: React.FC<AdminBillingTabProps> = ({
  activeTab,
  midtransSubTab,
  onChangeMidtransSubTab,
  validInvoices,
  onOpenNewInvoiceModal,
  onToggleInvoiceStatus,
  onSendInvoiceWA,
  onDownloadInvoicePdf,
  onSelectInvoiceForDetail,
  onDeleteInvoice,
}) => {
  const filteredInvoices = validInvoices.filter((row) =>
    activeTab === 'terlambat' ? calculateInvoiceDynamicStatus(row).isOverdue : true
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2A2823]/10">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold uppercase tracking-wider">
              Modul Keuangan &amp; Midtrans
            </span>
            <span className="text-xs text-[#284230] font-semibold flex items-center gap-1.5 bg-[#FAF7F1] px-2.5 py-0.5 rounded-full border border-[#2A2823]/10">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Supabase Live Database</span>
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#2A2823]">
            {activeTab === 'terlambat' ? 'Daftar Tagihan Terlambat' : 'Tagihan & Transaksi Midtrans'}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B675F]">
            Rekonsiliasi otomatis Midtrans Snap, Virtual Account BCA/Mandiri, QRIS, dan tagihan les Non-Paket per pertemuan.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={onOpenNewInvoiceModal}
            className="px-4 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold shadow-xs hover:bg-[#3F5A46] cursor-pointer inline-flex items-center gap-1.5 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">receipt</span>
            <span>+ Buat Invoice Baru</span>
          </button>
        </div>
      </div>

      {activeTab === 'midtrans' && (
        <div className="flex items-center gap-1.5 p-1 bg-[#FAF7F1] rounded-2xl border border-[#2A2823]/8 w-fit">
          <button
            type="button"
            onClick={() => onChangeMidtransSubTab('transaksi')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer transition-all ${
              midtransSubTab === 'transaksi'
                ? 'bg-[#284230] text-white shadow-xs'
                : 'text-[#6B675F] hover:text-[#2A2823] hover:bg-white/60'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            <span>Monitoring Transaksi</span>
          </button>

          <button
            type="button"
            data-testid="tab-midtrans-settings"
            onClick={() => onChangeMidtransSubTab('pengaturan')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer transition-all ${
              midtransSubTab === 'pengaturan'
                ? 'bg-[#284230] text-white shadow-xs'
                : 'text-[#6B675F] hover:text-[#2A2823] hover:bg-white/60'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">tune</span>
            <span>Pengaturan Gateway &amp; Fee</span>
          </button>
        </div>
      )}

      {activeTab === 'midtrans' && midtransSubTab === 'pengaturan' ? (
        <MidtransSettingsSubTab />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs">
              <span className="text-[11px] text-[#6B675F] font-semibold block">Total Invoice</span>
              <span className="text-xl font-extrabold text-[#2A2823] mt-1 block">
                {validInvoices.length} Tagihan
              </span>
              <span className="text-[10px] text-[#3F5A46] font-bold mt-1 block">
                {validInvoices.filter((i) => i.packageType === 'non_paket').length} Non-Paket Terdaftar
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs">
              <span className="text-[11px] text-[#6B675F] font-semibold block">Invoice Lunas</span>
              <span className="text-xl font-extrabold text-emerald-700 mt-1 block">
                {validInvoices.filter((i) => calculateInvoiceDynamicStatus(i).isPaid).length} Lunas
              </span>
              <span className="text-[10px] text-[#6B675F] mt-1 block">Midtrans Terverifikasi</span>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs">
              <span className="text-[11px] text-[#6B675F] font-semibold block">Menunggu Bayar</span>
              <span className="text-xl font-extrabold text-amber-700 mt-1 block">
                {
                  validInvoices.filter((i) => {
                    const st = calculateInvoiceDynamicStatus(i);
                    return !st.isPaid && !st.isOverdue;
                  }).length
                }{' '}
                Pending
              </span>
              <span className="text-[10px] text-amber-700 font-bold mt-1 block">
                Masa Toleransi 3 Hari
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#2A2823]/10 shadow-xs">
              <span className="text-[11px] text-[#6B675F] font-semibold block">Tagihan Terlambat</span>
              <span className="text-xl font-extrabold text-rose-600 mt-1 block">
                {validInvoices.filter((i) => calculateInvoiceDynamicStatus(i).isOverdue).length}{' '}
                Terlambat
              </span>
              <span className="text-[10px] text-rose-600 font-bold mt-1 block">Lewat Batas 3 Hari</span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#2A2823]/10 shadow-sm overflow-hidden">
            <div className="p-4 bg-[#FAF7F1] border-b border-[#2A2823]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#3F5A46]">receipt_long</span>
                <span className="font-bold text-sm text-[#2A2823]">
                  {activeTab === 'terlambat'
                    ? 'Daftar Tagihan Terlambat (Lewat Batas 3 Hari)'
                    : 'Data Rekapitulasi Tagihan & Invoice'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#284230] text-white text-[10px] font-bold">
                  {filteredInvoices.length} Item
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F1] text-[#6B675F] uppercase font-bold text-[10px] border-b border-[#2A2823]/10">
                  <tr>
                    <th className="py-3.5 px-4">No. Invoice &amp; Tanggal</th>
                    <th className="py-3.5 px-4">Wali &amp; Siswa</th>
                    <th className="py-3.5 px-4">Paket / Rincian Sesi</th>
                    <th className="py-3.5 px-4">Kanal Bayar</th>
                    <th className="py-3.5 px-4">Nominal</th>
                    <th className="py-3.5 px-4">Status Midtrans</th>
                    <th className="py-3.5 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2823]/8">
                  {filteredInvoices.map((inv, idx) => {
                    const statusInfo = calculateInvoiceDynamicStatus(inv);
                    return (
                      <tr key={inv.inv || idx} className="hover:bg-[#FAF7F1]/70 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <span className="font-mono font-bold text-[#284230] block text-xs">
                            {inv.inv}
                          </span>
                          <span className="text-[10px] text-[#6B675F] flex items-center gap-1 mt-0.5">
                            <span className="material-symbols-outlined text-[12px]">schedule</span>
                            <span>Terbit: {inv.date}</span>
                          </span>
                          <span
                            className={`text-[10px] flex items-center gap-1 font-semibold mt-1 px-1.5 py-0.5 rounded-md inline-flex ${
                              statusInfo.isPaid
                                ? 'bg-emerald-50 text-emerald-800'
                                : statusInfo.isOverdue
                                ? 'bg-rose-50 text-rose-800 font-bold border border-rose-200'
                                : statusInfo.isDueToday
                                ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[12px]">
                              {statusInfo.isPaid
                                ? 'check_circle'
                                : statusInfo.isOverdue
                                ? 'warning'
                                : 'event'}
                            </span>
                            <span>
                              {statusInfo.isPaid
                                ? 'Lunas'
                                : `Tempo: ${formatIndoDate(statusInfo.dueDate)}`}
                            </span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-bold text-[#2A2823]">{inv.parent}</div>
                          {inv.studentName && (
                            <div className="text-[11px] text-[#6B675F] flex items-center gap-1 mt-0.5">
                              <span className="material-symbols-outlined text-[12px] text-[#3F5A46]">
                                face
                              </span>
                              <span>{inv.studentName}</span>
                            </div>
                          )}
                          {inv.whatsapp && (
                            <div className="text-[10px] font-mono text-[#6B675F] mt-0.5">
                              WA: {inv.whatsapp}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-[280px]">
                          {inv.packageType === 'non_paket' ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-[10px]">
                                  NON PAKET
                                </span>
                                <span className="text-[11px] font-bold text-[#284230]">
                                  Periode: {inv.periodMonth || 'September 2026'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#2A2823] font-medium bg-[#fcfaf6] p-1.5 rounded-lg border border-[#2A2823]/8">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-bold text-[#3F5A46]">
                                    {inv.totalMeetings || inv.meetingDates?.length || 0} Pertemuan
                                  </span>
                                  <span className="text-[#6B675F]">
                                    @ Rp {(inv.costPerMeeting || 35000).toLocaleString('id-ID')}
                                  </span>
                                </div>
                                {inv.meetingDates && inv.meetingDates.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1 pt-1 border-t border-[#2A2823]/6">
                                    <span className="text-[10px] text-[#6B675F] font-semibold mr-0.5">
                                      Tgl:
                                    </span>
                                    {inv.meetingDates.map((d, i) => (
                                      <span
                                        key={i}
                                        className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-mono font-bold shadow-xs"
                                      >
                                        {d}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-md bg-[#c8ebce] text-[#284230] font-bold text-[10px]">
                                  PAKET REGULER
                                </span>
                              </div>
                              <div className="font-semibold text-xs text-[#2A2823]">
                                {inv.package}
                              </div>
                              <div className="text-[10px] text-[#6B675F]">
                                8 Sesi Terjadwal • House-to-House
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <span className="font-medium text-[#2A2823] block text-xs">
                            {inv.channel}
                          </span>
                          <span className="text-[10px] text-[#6B675F]">Midtrans Gateway</span>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-extrabold text-sm text-[#284230]">
                            Rp {inv.amount.toLocaleString('id-ID')}
                          </div>
                          {inv.packageType === 'non_paket' && (
                            <span className="text-[10px] text-[#6B675F] block mt-0.5">
                              ({inv.totalMeetings || inv.meetingDates?.length || 0} × Rp{' '}
                              {(inv.costPerMeeting || 35000).toLocaleString('id-ID')})
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="space-y-1.5">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                statusInfo.isPaid
                                  ? 'bg-[#c8ebce] text-[#284230] border border-[#284230]/20'
                                  : statusInfo.isOverdue
                                  ? 'bg-[#EFC9AE] text-[#6b2702] border border-[#C1683F]/30'
                                  : statusInfo.isDueToday
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-yellow-50 text-yellow-900 border border-yellow-200'
                              }`}
                            >
                              {statusInfo.displayStatus}
                            </span>
                            <div>
                              <button
                                onClick={() => onToggleInvoiceStatus(inv.inv)}
                                className="text-[10px] text-[#3F5A46] font-bold hover:underline cursor-pointer flex items-center gap-0.5"
                                title="Ubah status Lunas / Pending"
                              >
                                <span className="material-symbols-outlined text-[12px]">
                                  swap_horiz
                                </span>
                                <span>{statusInfo.isPaid ? 'Tandai Pending' : 'Tandai Lunas'}</span>
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => onSendInvoiceWA(inv)}
                              className="w-8 h-8 rounded-xl bg-[#25D366] text-white hover:bg-emerald-600 transition-all shadow-xs cursor-pointer flex items-center justify-center"
                              title="Kirim rincian invoice ke WhatsApp wali murid"
                              aria-label="Kirim WhatsApp"
                            >
                              <span className="material-symbols-outlined text-[16px]">send</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadInvoicePdf(inv)}
                              className="w-8 h-8 rounded-xl bg-red-600 text-white hover:bg-red-700 transition-all shadow-xs cursor-pointer flex items-center justify-center"
                              title="Unduh Invoice Resmi format PDF"
                              aria-label="Unduh PDF"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                picture_as_pdf
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectInvoiceForDetail(inv)}
                              className="w-8 h-8 rounded-xl bg-[#f0eee8] text-[#2A2823] hover:bg-[#ebe8e2] transition-colors cursor-pointer flex items-center justify-center"
                              title="Lihat Rincian & Cetak Slip"
                              aria-label="Lihat Rincian & Cetak Slip"
                            >
                              <span className="material-symbols-outlined text-[16px]">print</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteInvoice(inv.inv)}
                              className="w-8 h-8 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors cursor-pointer flex items-center justify-center"
                              title="Hapus Invoice"
                              aria-label="Hapus Invoice"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
