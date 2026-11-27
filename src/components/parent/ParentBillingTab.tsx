import React from 'react';
import type { InvoiceRecord } from '../../types/database';
import type { CalculatedMidtransFee, MidtransPaymentMethodConfig, MidtransSettingsConfig } from '../../utils/midtransSettings';

interface ParentBillingTabProps {
  currentChildName: string;
  currentChildGrade: string;
  parentName: string;
  childInvoicesCount: number;
  activeInvoice: InvoiceRecord;
  isCurrentInvoicePaid: boolean;
  midtransSettings: MidtransSettingsConfig;
  midtransFee: CalculatedMidtransFee;
  activeMidtransMethods: MidtransPaymentMethodConfig[];
  onPayInvoice: (amount: number, invNumber: string, packageName: string) => void;
  onDownloadPdf: (inv: InvoiceRecord) => void;
}

export const ParentBillingTab: React.FC<ParentBillingTabProps> = ({
  currentChildName,
  currentChildGrade,
  parentName,
  childInvoicesCount,
  activeInvoice,
  isCurrentInvoicePaid,
  midtransSettings,
  midtransFee,
  activeMidtransMethods,
  onPayInvoice,
  onDownloadPdf,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[rgba(42,40,35,0.10)]">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[#c8ebce] text-[#284230] text-[10px] font-bold uppercase tracking-wider">
              Modul Keuangan &amp; Midtrans
            </span>
            <span className="text-xs text-[#284230] font-semibold flex items-center gap-1.5 bg-[#FAF7F1] px-2.5 py-0.5 rounded-full border border-[rgba(42,40,35,0.10)]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Supabase Live Database</span>
            </span>
          </div>
          <h2 className="text-2xl font-bold text-[#1c1c18]">
            Modul Tagihan &amp; Pembayaran SPP
          </h2>
          <p className="text-xs sm:text-sm text-[#6B675F]">
            Sinkronisasi tagihan real-time dengan Admin Dashboard, Midtrans Snap QRIS/VA, dan Transfer Bank Jateng.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-[rgba(42,40,35,0.10)] shadow-xs">
          <span className="text-[11px] text-[#6B675F] font-semibold block">Total Tagihan Anak</span>
          <span className="text-2xl font-extrabold text-[#1c1c18] mt-1 block">
            {childInvoicesCount > 0 ? childInvoicesCount : 1} Tagihan
          </span>
          <span className="text-[10px] text-[#3F5A46] font-bold mt-1 block">
            {currentChildName} ({currentChildGrade})
          </span>
        </div>
        <div className="p-5 rounded-2xl bg-white border border-[rgba(42,40,35,0.10)] shadow-xs">
          <span className="text-[11px] text-[#6B675F] font-semibold block">Tagihan Lunas</span>
          <span className="text-2xl font-extrabold text-emerald-700 mt-1 block">
            {isCurrentInvoicePaid ? 'Lunas ✓' : '0 Lunas'}
          </span>
          <span className="text-[10px] text-[#6B675F] mt-1 block">Terverifikasi di Supabase</span>
        </div>
        <div className="p-5 rounded-2xl bg-white border border-[rgba(42,40,35,0.10)] shadow-xs">
          <span className="text-[11px] text-[#6B675F] font-semibold block">Menunggu Bayar</span>
          <span className={`text-2xl font-extrabold mt-1 block ${isCurrentInvoicePaid ? 'text-gray-400' : 'text-amber-700'}`}>
            {isCurrentInvoicePaid ? '0 Pending' : `Rp ${(activeInvoice.amount || 280000).toLocaleString('id-ID')}`}
          </span>
          <span className="text-[10px] text-amber-700 font-bold mt-1 block">
            {isCurrentInvoicePaid ? 'Semua tagihan telah lunas' : 'Tersedia Midtrans & Transfer Manual'}
          </span>
        </div>
      </div>

      <div className="p-6 rounded-3xl bg-white border border-[rgba(42,40,35,0.10)] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[rgba(42,40,35,0.08)]">
          <div>
            <span className="text-xs font-mono font-bold text-[#284230]">{activeInvoice.inv}</span>
            <h3 className="text-lg font-bold text-[#1c1c18] mt-0.5">{activeInvoice.package}</h3>
            <p className="text-xs text-[#6B675F]">
              Siswa: <strong>{activeInvoice.studentName || currentChildName}</strong> • Wali: {parentName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                isCurrentInvoicePaid
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isCurrentInvoicePaid ? 'check_circle' : 'pending'}
              </span>
              <span>{isCurrentInvoicePaid ? 'LUNAS' : 'MENUNGGU PEMBAYARAN'}</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3 bg-[#FAF7F1] p-4 rounded-2xl border border-[rgba(42,40,35,0.08)]">
            <h4 className="font-bold text-xs uppercase tracking-wider text-[#3F5A46]">Rincian Pembiayaan</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B675F]">Program Bimbel:</span>
                <span className="font-semibold text-[#1c1c18]">{activeInvoice.package}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B675F]">Jumlah Sesi:</span>
                <span className="font-semibold text-[#1c1c18]">8 Sesi Terjadwal (70 Mnt/Sesi)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B675F]">Kanal Pembayaran:</span>
                <span className="font-semibold text-[#1c1c18]">{activeInvoice.channel}</span>
              </div>
              {midtransSettings.isCustomerFee && midtransFee.feeAmount > 0 && (
                <div className="flex justify-between text-[#C1683F] font-semibold">
                  <span>Biaya Layanan Midtrans:</span>
                  <span>+ {midtransFee.formattedFee}</span>
                </div>
              )}
              <div className="flex justify-between text-[11px] text-[#6B675F]">
                <span>Metode Aktif:</span>
                <span
                  className="font-medium text-[#3F5A46] text-right truncate max-w-[200px]"
                  title={activeMidtransMethods.map((m) => m.name).join(', ')}
                >
                  {activeMidtransMethods.map((m) => m.name).slice(0, 3).join(', ')}
                  {activeMidtransMethods.length > 3 ? ` +${activeMidtransMethods.length - 3}` : ''}
                </span>
              </div>
              <div className="pt-2 border-t border-[rgba(42,40,35,0.08)] flex justify-between items-center text-sm font-extrabold">
                <span className="text-[#1c1c18]">Total Tagihan:</span>
                <span className="text-xl text-[#284230]">
                  Rp {(midtransSettings.isCustomerFee ? midtransFee.grandTotal : activeInvoice.amount || 280000).toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={isCurrentInvoicePaid}
                onClick={() => onPayInvoice(activeInvoice.amount, activeInvoice.inv, activeInvoice.package)}
                className="flex-1 py-3 px-4 rounded-xl bg-[#0091FF] text-white text-xs font-bold hover:bg-[#007AE6] disabled:opacity-50 transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isCurrentInvoicePaid ? 'check_circle' : 'lock'}
                </span>
                <span>{isCurrentInvoicePaid ? 'Tagihan Sudah Dibayar' : 'Bayar Sekarang via Midtrans Snap'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadPdf(activeInvoice)}
                className="py-3 px-4 rounded-xl bg-white text-[#284230] border border-[#284230]/20 text-xs font-bold hover:bg-[#FAF7F1] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                title="Unduh Invoice Resmi format PDF"
              >
                <span className="material-symbols-outlined text-[18px] text-red-600">picture_as_pdf</span>
                <span>Unduh PDF</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 bg-[#FAF4ED] p-4 rounded-2xl border border-amber-200">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
              <span>Alternatif Transfer Bank Jateng</span>
            </div>
            <div className="space-y-2 text-xs text-[#2A2823]">
              <div className="flex justify-between items-center">
                <span className="text-[#6B675F]">Bank Tujuan:</span>
                <span className="font-bold">Bank Jateng (BPD Jateng)</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#6B675F]">Nomor Rekening:</span>
                <span className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded border border-amber-300 select-all">
                  3014266266
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#6B675F]">Atas Nama:</span>
                <span className="font-bold">Monica Yuliana</span>
              </div>
              <p className="text-[11px] text-[#6B675F] pt-2 border-t border-amber-200/60 leading-relaxed">
                Jika menggunakan Transfer Manual, mohon cantumkan berita transfer: <strong className="font-mono text-[#284230]">{activeInvoice.inv}</strong> dan kirimkan bukti struk ke WhatsApp Hotline agar diverifikasi oleh Admin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
