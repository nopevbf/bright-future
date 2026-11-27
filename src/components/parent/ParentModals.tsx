import React from 'react';

interface ParentModalsProps {
  isParafModalOpen: boolean;
  onCloseParaf: () => void;
  parafNote: string;
  onChangeParafNote: (val: string) => void;
  onConfirmParaf: () => void;
  currentChildName: string;
  displayTutorName: string;
  isSessionDetailsOpen: boolean;
  onCloseSessionDetails: () => void;
  isPaymentSuccessModalOpen: boolean;
  onClosePaymentSuccess: () => void;
}

export const ParentModals: React.FC<ParentModalsProps> = ({
  isParafModalOpen,
  onCloseParaf,
  parafNote,
  onChangeParafNote,
  onConfirmParaf,
  currentChildName,
  displayTutorName,
  isSessionDetailsOpen,
  onCloseSessionDetails,
  isPaymentSuccessModalOpen,
  onClosePaymentSuccess,
}) => {
  return (
    <>
      {isParafModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-3xl bg-white p-6 shadow-2xl border border-[rgba(42,40,35,0.1)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(42,40,35,0.08)]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#3F5A46] text-2xl">draw</span>
                <h3 className="text-base font-bold text-[#2A2823]">Paraf Digital Orang Tua</h3>
              </div>
              <button onClick={onCloseParaf} className="text-[#6B675F] hover:text-[#2A2823]">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#2A2823]">
              <div className="p-3 bg-[#FAF7F1] rounded-2xl border border-[rgba(42,40,35,0.08)] space-y-1">
                <p className="font-bold text-[#3F5A46]">Konfirmasi Kehadiran Sesi 70 Menit:</p>
                <p>• Siswa: <strong>{currentChildName}</strong></p>
                <p>• Tutor: <strong>{displayTutorName}</strong></p>
                <p>• Materi: Sesi Bimbingan Terjadwal</p>
                <p>• Lokasi: Kabupaten Magelang</p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B675F] mb-1">
                  Catatan untuk Tutor (Opsional):
                </label>
                <textarea
                  rows={2}
                  value={parafNote}
                  onChange={(e) => onChangeParafNote(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF7F1] rounded-xl border border-[rgba(42,40,35,0.12)] text-xs focus:ring-2 focus:ring-[#6F8F76] outline-none resize-none"
                  placeholder="Beri apresiasi atau pesan untuk tutor..."
                />
              </div>

              <div className="p-4 border-2 border-dashed border-[#6F8F76]/40 rounded-2xl bg-[#c8ebce]/20 text-center">
                <span className="material-symbols-outlined text-3xl text-[#284230] mb-0.5">fingerprint</span>
                <p className="text-[11px] font-bold text-[#284230]">Tanda Tangan Elektronik Sah</p>
                <p className="text-[10px] text-[#6B675F]">Tersinkronisasi otomatis dengan GPS &amp; database tutor</p>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseParaf}
                className="w-1/2 py-2.5 rounded-xl border border-[rgba(42,40,35,0.12)] text-xs font-semibold text-[#6B675F] hover:bg-[#FAF7F1]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onConfirmParaf}
                className="w-1/2 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">check</span>
                <span>Kirim Paraf Sah</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isSessionDetailsOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="max-w-lg w-full rounded-3xl bg-white p-6 shadow-2xl border border-[rgba(42,40,35,0.1)] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(42,40,35,0.08)]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#3F5A46] text-2xl">description</span>
                <div>
                  <h3 className="text-base font-bold text-[#2A2823]">Catatan Rinci Sesi Belajar</h3>
                  <p className="text-xs text-[#6B675F]">70 Menit Tatap Muka • {currentChildName}</p>
                </div>
              </div>
              <button onClick={onCloseSessionDetails} className="text-[#6B675F] hover:text-[#2A2823]">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="space-y-3 text-xs text-[#2A2823] leading-relaxed">
              <div className="p-3.5 bg-[#FAF7F1] rounded-2xl border border-[rgba(42,40,35,0.08)] space-y-2">
                <h4 className="font-bold text-sm text-[#3F5A46]">Evaluasi Akademik &amp; Kuis:</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>• Durasi Fokus: <strong>70 Menit (Penuh)</strong></div>
                  <div>• Kemandirian Gawai: <strong>Terjaga (Pouch)</strong></div>
                </div>
              </div>
            </div>
            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={onCloseSessionDetails}
                className="px-6 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] shadow-xs cursor-pointer"
              >
                Tutup Catatan
              </button>
            </div>
          </div>
        </div>
      )}

      {isPaymentSuccessModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-3xl bg-white p-6 shadow-2xl border border-[rgba(42,40,35,0.1)] text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#c8ebce] text-[#284230] flex items-center justify-center mx-auto text-3xl font-bold shadow-md">
              ✓
            </div>
            <h3 className="text-lg font-bold text-[#284230]">Pembayaran SPP Berhasil!</h3>
            <button
              type="button"
              onClick={onClosePaymentSuccess}
              className="w-full py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] shadow-xs cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </>
  );
};
