import React, { useState } from 'react';
import type { RegistrationRecord } from '../../types/database';
import type { ManagedStudent } from './studentData';
import {
  AdminInvoiceItem,
  formatIndoDate,
  parseMeetingDates,
} from './invoiceHelpers';

export interface RegistrationDetailModalProps {
  registration: RegistrationRecord | null;
  isVerified: boolean;
  onClose: () => void;
  onVerify: (studentId: string) => void;
}

export const RegistrationDetailModal: React.FC<RegistrationDetailModalProps> = ({
  registration,
  isVerified,
  onClose,
  onVerify,
}) => {
  if (!registration) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-3xl max-w-md w-full border border-[#2A2823]/10 shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#2A2823]/10">
          <h3 className="font-bold text-base text-[#2A2823]">Rincian Pendaftaran Siswa</h3>
          <button onClick={onClose} className="text-[#6B675F] hover:text-[#2A2823] cursor-pointer">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">ID Siswa:</span>
            <span className="font-bold font-mono text-[#284230]">{registration.studentId}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Nama Siswa:</span>
            <span className="font-bold text-[#2A2823]">{registration.studentName}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Jenjang Belajar:</span>
            <span className="font-bold uppercase text-[#3F5A46]">{registration.level}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Nama Orang Tua / Wali:</span>
            <span className="font-bold text-[#2A2823]">{registration.parentName}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Nomor WhatsApp:</span>
            <span className="font-bold text-[#2A2823]">{registration.whatsapp}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Alamat Rumah:</span>
            <span className="font-bold text-[#2A2823] text-right max-w-[200px]">
              {registration.homeAddress}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Jadwal Pilihan:</span>
            <span className="font-bold text-[#2A2823] text-right">
              {registration.selectedSchedule.join(', ')}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#2A2823]/5">
            <span className="text-[#6B675F]">Nomor Invoice:</span>
            <span className="font-mono font-bold text-[#2A2823]">{registration.invoiceNumber}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-[#6B675F]">Total SPP (8 Sesi):</span>
            <span className="font-bold text-sm text-[#3F5A46]">
              Rp {registration.totalAmount.toLocaleString('id-ID')}
            </span>
          </div>
        </div>

        <div className="pt-2 flex items-center gap-2">
          {!isVerified && (
            <button
              onClick={() => {
                onVerify(registration.studentId);
                onClose();
              }}
              className="flex-1 py-2.5 rounded-xl bg-[#284230] text-white font-bold text-xs hover:bg-[#3F5A46] cursor-pointer"
            >
              Verifikasi Pendaftaran
            </button>
          )}
          <a
            href={`https://wa.me/${registration.whatsapp.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-2.5 rounded-xl bg-[#25D366] text-white font-bold text-xs text-center hover:bg-emerald-600 cursor-pointer"
          >
            Chat WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
};

export interface QuickScheduleModalProps {
  isOpen: boolean;
  tutorNames: string[];
  onClose: () => void;
  onConfirm: (studentName: string, tutorName: string, time: string, address: string) => void;
}

export const QuickScheduleModal: React.FC<QuickScheduleModalProps> = ({
  isOpen,
  tutorNames,
  onClose,
  onConfirm,
}) => {
  const [studentName, setStudentName] = useState('');
  const [tutorName, setTutorName] = useState(tutorNames[0] || '');
  const [timeSlot, setTimeSlot] = useState('16:00 - 17:10 WIB');
  const [address, setAddress] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-3xl max-w-md w-full border border-[#2A2823]/10 shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#2A2823]/10">
          <h3 className="font-bold text-base text-[#2A2823]">Jadwalkan Kunjungan Tutor Baru</h3>
          <button onClick={onClose} className="text-[#6B675F] cursor-pointer">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-[#2A2823] mb-1">Nama Siswa</label>
            <input
              type="text"
              placeholder="Contoh: Naufal Al-Ghifari"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-[#2A2823] mb-1">Pilih Tutor Penugasan</label>
            <select
              value={tutorName}
              onChange={(e) => setTutorName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none cursor-pointer"
            >
              {tutorNames.length === 0 ? (
                <option value="">Belum ada tutor aktif terdaftar</option>
              ) : (
                tutorNames.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#2A2823] mb-1">Waktu Sesi (70 Menit)</label>
            <input
              type="text"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-[#2A2823] mb-1">
              Alamat Kunjungan di Kab. Magelang
            </label>
            <input
              type="text"
              placeholder="Contoh: Secang, Kab. Magelang"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#2A2823]/15 text-xs font-semibold text-[#6B675F] cursor-pointer"
          >
            Batal
          </button>
          <button
            onClick={() => {
              onConfirm(studentName, tutorName, timeSlot, address);
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer"
          >
            Simpan &amp; Notifikasi Tutor
          </button>
        </div>
      </div>
    </div>
  );
};

export interface QuickCreateInvoiceModalProps {
  isOpen: boolean;
  managedStudents: ManagedStudent[];
  existingInvoicesCount: number;
  onClose: () => void;
  onPublish: (invoice: AdminInvoiceItem) => Promise<void> | void;
}

export const QuickCreateInvoiceModal: React.FC<QuickCreateInvoiceModalProps> = ({
  isOpen,
  managedStudents,
  existingInvoicesCount,
  onClose,
  onPublish,
}) => {
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pkg, setPkg] = useState('Paket 8 Sesi SD UMUM (Rp 280.000)');
  const [amount, setAmount] = useState(280000);
  const [periodMonth, setPeriodMonth] = useState('September 2026');
  const [meetingDatesRaw, setMeetingDatesRaw] = useState('2, 5, 9, 12, 16, 19, 23, 26');
  const [costPerMeeting, setCostPerMeeting] = useState(35000);
  const [channel, setChannel] = useState('Midtrans QRIS / Virtual Account');

  if (!isOpen) return null;

  const handlePackageChange = (nextPkg: string) => {
    setPkg(nextPkg);
    if (nextPkg === 'Non Paket') {
      const dates = parseMeetingDates(meetingDatesRaw);
      setAmount(dates.length * (costPerMeeting || 0));
    } else if (nextPkg.includes('280.000')) {
      setAmount(280000);
    } else if (nextPkg.includes('360.000')) {
      setAmount(360000);
    } else if (nextPkg.includes('400.000')) {
      setAmount(400000);
    }
  };

  const handleSubmit = async () => {
    if (!studentName.trim()) {
      alert('Silakan masukkan nama siswa atau pilih siswa.');
      return;
    }

    const isNonPaket = pkg === 'Non Paket';
    const dates = isNonPaket ? parseMeetingDates(meetingDatesRaw) : [];
    const finalAmount = isNonPaket ? dates.length * (costPerMeeting || 0) : amount;

    if (isNonPaket && dates.length === 0) {
      alert('Silakan masukkan minimal satu tanggal pertemuan yang valid (contoh: 2, 5, 9, 12).');
      return;
    }

    const nextId = String(existingInvoicesCount + 95).padStart(3, '0');
    const now = new Date();
    const invoiceNumber = `BF-INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${nextId}`;

    const newInv: AdminInvoiceItem = {
      inv: invoiceNumber,
      parent: parentName.trim()
        ? `${parentName.trim()} (${studentName.trim()})`
        : studentName.trim(),
      studentName: studentName.trim(),
      packageType: isNonPaket ? 'non_paket' : 'paket',
      package: isNonPaket ? 'Non Paket' : pkg,
      channel,
      amount: finalAmount,
      status: 'PENDING',
      date: formatIndoDate(now),
      periodMonth: isNonPaket ? periodMonth : undefined,
      meetingDates: isNonPaket ? dates : undefined,
      meetingDatesRaw: isNonPaket ? meetingDatesRaw : undefined,
      costPerMeeting: isNonPaket ? costPerMeeting : undefined,
      totalMeetings: isNonPaket ? dates.length : undefined,
      whatsapp: whatsapp || '085173230198',
      createdAt: now.toISOString(),
    };

    onClose();
    await onPublish(newInv);
    setStudentName('');
    setParentName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-[#2A2823]/10 shadow-2xl p-6 space-y-4 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-[#2A2823]/10">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#c8ebce] flex items-center justify-center text-[#284230]">
              <span className="material-symbols-outlined text-[22px]">receipt_long</span>
            </div>
            <div>
              <h3 className="font-bold text-base text-[#2A2823]">Buat Tagihan SPP &amp; Invoice</h3>
              <p className="text-[11px] text-[#6B675F]">Dukungan Paket Bulanan &amp; Non Paket Fleksibel</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#6B675F] hover:text-[#2A2823] cursor-pointer">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-[#2A2823] mb-1">
              Nama Siswa / Pilih dari Database <span className="text-red-500">*</span>
            </label>
            <div className="space-y-1.5">
              <select
                onChange={(e) => {
                  const found = managedStudents.find((s) => s.studentName === e.target.value);
                  if (found) {
                    setStudentName(found.studentName);
                    setParentName(found.parentName);
                    setWhatsapp(found.whatsapp);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs bg-[#FAF7F1] cursor-pointer outline-none focus:ring-2 focus:ring-[#3F5A46]"
              >
                <option value="">-- Pilih Cepat dari Siswa Aktif (Opsional) --</option>
                {managedStudents.map((s) => (
                  <option key={s.id} value={s.studentName}>
                    {s.studentName} ({s.level} - {s.grade})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Atau ketik nama siswa manual (contoh: Michelle Gunawan)"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none font-semibold text-[#2A2823]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#2A2823] mb-1">Nama Orang Tua / Wali</label>
              <input
                type="text"
                placeholder="Contoh: Ibu Deasy / Bpk. Hendra"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-[#2A2823] mb-1">No. WhatsApp Wali</label>
              <input
                type="text"
                placeholder="Contoh: 085173230198"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#2A2823] mb-1">
              Paket Belajar <span className="text-red-500">*</span>
            </label>
            <select
              value={pkg}
              onChange={(e) => handlePackageChange(e.target.value)}
              className={`w-full px-3 py-2.5 rounded-xl border text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none cursor-pointer font-bold ${
                pkg === 'Non Paket'
                  ? 'border-amber-400 bg-amber-50/50 text-amber-950'
                  : 'border-[#2A2823]/15 bg-white text-[#2A2823]'
              }`}
            >
              <option value="Paket 8 Sesi SD UMUM (Rp 280.000)">
                Paket 8 Sesi SD UMUM (Rp 280.000)
              </option>
              <option value="Paket 8 Sesi Calistung (Rp 280.000)">
                Paket 8 Sesi Calistung (Rp 280.000)
              </option>
              <option value="Paket 8 Sesi SMP (Rp 360.000)">Paket 8 Sesi SMP (Rp 360.000)</option>
              <option value="Paket 8 Sesi SMA UTBK (Rp 400.000)">
                Paket 8 Sesi SMA UTBK (Rp 400.000)
              </option>
              <option value="Non Paket">Non Paket</option>
            </select>
          </div>

          {pkg === 'Non Paket' ? (
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3.5">
              <div className="flex items-center gap-2 pb-2 border-b border-amber-200/70 text-amber-900 font-bold text-xs">
                <span className="material-symbols-outlined text-[17px] text-[#C1683F]">
                  edit_calendar
                </span>
                <span>Rincian Sesi &amp; Biaya Non Paket</span>
              </div>

              <div>
                <label className="block font-bold text-[#2A2823] mb-1">Periode Bulan *</label>
                <input
                  type="text"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none font-semibold text-[#2A2823]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A2823] mb-1">
                  Tanggal Pertemuan (pisahkan koma) *
                </label>
                <input
                  type="text"
                  value={meetingDatesRaw}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setMeetingDatesRaw(raw);
                    setAmount(parseMeetingDates(raw).length * (costPerMeeting || 0));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none font-mono font-bold text-[#2A2823]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A2823] mb-1">
                  Biaya per Pertemuan (Rp) *
                </label>
                <input
                  type="number"
                  value={costPerMeeting}
                  onChange={(e) => {
                    const nextCost = Number(e.target.value);
                    setCostPerMeeting(nextCost);
                    setAmount(parseMeetingDates(meetingDatesRaw).length * (nextCost || 0));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none font-bold text-[#2A2823]"
                />
              </div>

              <div className="p-3 rounded-xl bg-white border-2 border-emerald-400 flex items-center justify-between text-xs">
                <span className="font-bold text-[#2A2823]">Nominal Tagihan (Otomatis):</span>
                <span className="text-base font-extrabold text-[#284230]">
                  Rp {amount.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-[#2A2823] mb-1">Nominal Tagihan (Rp)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs font-bold text-[#284230] focus:ring-2 focus:ring-[#3F5A46] outline-none"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-[#2A2823] mb-1">Kanal Pembayaran</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#2A2823]/15 text-xs focus:ring-2 focus:ring-[#3F5A46] outline-none cursor-pointer"
            >
              <option value="Midtrans QRIS / Virtual Account">Midtrans QRIS / Virtual Account</option>
              <option value="BCA Virtual Account (Midtrans)">BCA Virtual Account (Midtrans)</option>
              <option value="Mandiri Virtual Account (Midtrans)">
                Mandiri Virtual Account (Midtrans)
              </option>
              <option value="QRIS Gopay / ShopeePay (Midtrans)">
                QRIS Gopay / ShopeePay (Midtrans)
              </option>
              <option value="Transfer Manual Bank Jateng (3014266266 a.n Monica Yuliana)">
                Transfer Manual Bank Jateng (3014266266 a.n Monica Yuliana)
              </option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-[#2A2823]/10 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#2A2823]/15 text-xs font-semibold text-[#6B675F] hover:bg-[#FAF7F1] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
          >
            <span className="material-symbols-outlined text-[17px]">send</span>
            <span>Terbitkan Invoice Midtrans</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface InvoiceSlipModalProps {
  invoice: AdminInvoiceItem | null;
  onClose: () => void;
  onSendWA: (inv: AdminInvoiceItem) => void;
  onDownloadPdf: (inv: AdminInvoiceItem) => void;
}

export const InvoiceSlipModal: React.FC<InvoiceSlipModalProps> = ({
  invoice,
  onClose,
  onSendWA,
  onDownloadPdf,
}) => {
  if (!invoice) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-[#2A2823]/15 shadow-2xl p-6 sm:p-8 space-y-5 my-8">
        <div className="flex items-start justify-between pb-4 border-b border-[#2A2823]/10">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="Logo" className="w-11 h-11 object-contain rounded-xl shadow-xs" />
            <div>
              <h3 className="font-extrabold text-base text-[#284230]">
                Bright Future Learning Center
              </h3>
              <p className="text-[11px] text-[#6B675F]">Lembaga Bimbingan Belajar Privat House-to-House</p>
              <p className="text-[10px] text-[#6B675F]">
                Kabupaten Magelang, Jawa Tengah • WA: 0851-7323-0198
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#6B675F] hover:text-[#2A2823] cursor-pointer">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-[#2A2823]/8 flex flex-col sm:flex-row justify-between gap-3 text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#6B675F] block">Nomor Invoice</span>
            <span className="font-mono font-bold text-[#284230] text-sm">{invoice.inv}</span>
            <span className="text-[10px] text-[#6B675F] block mt-0.5">Tanggal: {invoice.date}</span>
          </div>
          <div className="sm:text-right">
            <span className="text-[10px] uppercase font-bold text-[#6B675F] block">
              Status Pembayaran
            </span>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold mt-0.5 ${
                invoice.status === 'LUNAS'
                  ? 'bg-[#c8ebce] text-[#284230]'
                  : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              {invoice.status}
            </span>
            <span className="text-[10px] text-[#6B675F] block mt-0.5">{invoice.channel}</span>
          </div>
        </div>

        <div className="text-xs space-y-1">
          <span className="text-[10px] uppercase font-bold text-[#6B675F] block">Ditagihkan Kepada:</span>
          <div className="font-bold text-sm text-[#2A2823]">{invoice.parent}</div>
          {invoice.studentName && <div className="text-[#6B675F]">Nama Siswa: {invoice.studentName}</div>}
          {invoice.whatsapp && <div className="font-mono text-[#6B675F]">WhatsApp: {invoice.whatsapp}</div>}
        </div>

        <div className="rounded-2xl border border-[#2A2823]/10 overflow-hidden text-xs">
          <table className="w-full text-left">
            <thead className="bg-[#FAF7F1] text-[#6B675F] font-bold text-[10px] uppercase border-b border-[#2A2823]/10">
              <tr>
                <th className="py-2.5 px-3">Deskripsi Tagihan</th>
                <th className="py-2.5 px-3 text-center">Sesi / Tanggal</th>
                <th className="py-2.5 px-3 text-right">Tarif</th>
                <th className="py-2.5 px-3 text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A2823]/8">
              {invoice.packageType === 'non_paket' ? (
                <tr>
                  <td className="py-3 px-3">
                    <span className="font-bold text-[#2A2823] block">
                      Bimbel Non Paket (Sesi Fleksibel)
                    </span>
                    <span className="text-[10px] text-[#6B675F]">
                      Periode: {invoice.periodMonth || 'September 2026'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center font-bold text-[#3F5A46]">
                    {invoice.totalMeetings || invoice.meetingDates?.length || 0} Pertemuan
                  </td>
                  <td className="py-3 px-3 text-right text-[#6B675F]">
                    Rp {(invoice.costPerMeeting || 35000).toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3 text-right font-extrabold text-[#284230]">
                    Rp {invoice.amount.toLocaleString('id-ID')}
                  </td>
                </tr>
              ) : (
                <tr>
                  <td className="py-3 px-3">
                    <span className="font-bold text-[#2A2823] block">{invoice.package}</span>
                    <span className="text-[10px] text-[#6B675F]">Paket Belajar Reguler Bulanan</span>
                  </td>
                  <td className="py-3 px-3 text-center font-bold text-[#3F5A46]">8 Sesi</td>
                  <td className="py-3 px-3 text-right text-[#6B675F]">-</td>
                  <td className="py-3 px-3 text-right font-extrabold text-[#284230]">
                    Rp {invoice.amount.toLocaleString('id-ID')}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="bg-[#FAF7F1] border-t border-[#2A2823]/10 font-bold">
              <tr>
                <td colSpan={3} className="py-3 px-3 text-right text-xs">
                  Total Pembayaran:
                </td>
                <td className="py-3 px-3 text-right text-sm text-[#284230]">
                  Rp {invoice.amount.toLocaleString('id-ID')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 rounded-xl border border-[#2A2823]/15 text-xs font-semibold text-[#6B675F] hover:bg-[#FAF7F1] cursor-pointer"
          >
            Tutup
          </button>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onSendWA(invoice)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] text-white font-bold text-xs hover:bg-emerald-600 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
              <span>Kirim WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => onDownloadPdf(invoice)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white font-bold text-xs hover:bg-red-700 transition-all cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
              <span>Unduh PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#284230] text-white font-bold text-xs hover:bg-[#3F5A46] transition-all cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Cetak Slip</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
