import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  fetchHonorEntries,
  fetchPayrollPeriods,
  submitManualVisitClaim,
  type HonorEntryRow,
  type PayrollPeriodRow,
} from '../../lib/supabase/payrollRepo';
import type { TutorVisitRecord } from '../../types/database';
import { generateAndDownloadHonorSlipPdf } from '../../utils/generateHonorSlipPdf';
import { STATUS_LABELS } from '../../utils/statusLabels';

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;

export interface TutorHonorPanelProps {
  tutorName: string;
  tutorId: string;
  visits: TutorVisitRecord[];
  refreshKey?: number;
  onHonorChanged?: () => void;
}

export function TutorHonorPanel({
  tutorName,
  tutorId,
  visits,
  refreshKey = 0,
  onHonorChanged,
}: TutorHonorPanelProps) {
  const [periods, setPeriods] = useState<PayrollPeriodRow[]>([]);
  const [entries, setEntries] = useState<HonorEntryRow[]>([]);
  const [visitId, setVisitId] = useState('');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const candidateVisits = useMemo(
    () => visits.filter((v) => !v.status.startsWith('dibatalkan')),
    [visits]
  );

  useEffect(() => {
    if (candidateVisits.length > 0 && !candidateVisits.some((v) => v.id === visitId)) {
      setVisitId(candidateVisits[0].id);
    }
  }, [candidateVisits, visitId]);

  const load = useCallback(async () => {
    const [p, e] = await Promise.all([fetchPayrollPeriods(), fetchHonorEntries()]);
    setPeriods(p);
    setEntries(e);
  }, []);

  useEffect(() => {
    void load().catch(() => {});
  }, [load, refreshKey]);

  const handleSubmitClaim = async (ev: FormEvent) => {
    ev.preventDefault();
    setError('');
    setSuccess('');

    const trimmedVisitId = visitId.trim();
    const trimmedNote = note.trim();
    if (!trimmedVisitId) {
      setError('Pilih atau masukkan ID kunjungan terlebih dahulu.');
      return;
    }
    if (!trimmedNote) {
      setError('Catatan alasan klaim manual wajib diisi.');
      return;
    }

    const selectedVisit = candidateVisits.find((v) => v.id === trimmedVisitId);
    const effectiveTutorId = selectedVisit?.tutorId || tutorId;
    if (!effectiveTutorId) {
      setError('ID tutor belum terhubung pada akun ini. Hubungi admin.');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitManualVisitClaim({
        visitId: trimmedVisitId,
        studentId: selectedVisit?.studentId,
        tutorId: effectiveTutorId,
        note: trimmedNote,
      });
      setNote('');
      await load();
      setSuccess('Klaim manual berhasil diajukan dan menunggu persetujuan admin.');
      onHonorChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan klaim manual.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="tutor-honor-panel"
      className="bg-white rounded-3xl p-6 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col gap-5 border border-[rgba(42,40,35,0.08)]"
    >
      <div>
        <h3 className="text-base font-bold text-[#284230] mb-2">Periode &amp; Slip Honor</h3>
        {periods.length === 0 ? (
          <p className="text-xs text-[#6B675F]">Belum ada periode honor bulanan.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {periods.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[rgba(42,40,35,0.1)] px-3 py-2.5 text-xs"
              >
                <div>
                  <div className="font-bold text-[#1c1c18]">
                    {p.month} • {rupiah(p.total)}
                  </div>
                  <div className="text-[#6B675F]">
                    {STATUS_LABELS[p.status === 'draft' ? 'pending' : p.status].text}
                  </div>
                </div>
                {(p.status === 'approved' || p.status === 'paid') && (
                  <button
                    type="button"
                    onClick={() =>
                      void generateAndDownloadHonorSlipPdf({
                        tutorName,
                        period: p,
                        entries: entries.filter((e) => e.periodId === p.id),
                      })
                    }
                    className="rounded-xl bg-[#3F5A46] px-3 py-1.5 font-semibold text-white hover:bg-[#284230] cursor-pointer"
                  >
                    Unduh Slip PDF
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-[rgba(42,40,35,0.08)] pt-4">
        <h3 className="text-base font-bold text-[#284230] mb-2">Ajukan Kunjungan Manual</h3>
        <p className="text-[11px] text-[#6B675F] mb-3">
          Gunakan bila GPS terkendala atau lupa check-out agar ditinjau admin.
        </p>

        {error && (
          <div role="alert" className="mb-3 rounded-xl bg-red-50 p-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mb-3 rounded-xl bg-[#eef6ef] p-2.5 text-xs text-[#284230]">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmitClaim} className="flex flex-col gap-3 text-xs">
          <div className="flex flex-col gap-1">
            <label htmlFor="manual-claim-visit" className="font-semibold text-[#6B675F]">
              Pilih Kunjungan
            </label>
            {candidateVisits.length > 0 ? (
              <select
                id="manual-claim-visit"
                value={visitId}
                onChange={(ev) => setVisitId(ev.target.value)}
                className="rounded-xl border border-[rgba(42,40,35,0.15)] bg-[#FAF7F1] px-3 py-2 text-xs text-[#1c1c18]"
              >
                {candidateVisits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.studentName} • {v.time} ({v.id})
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="manual-claim-visit"
                type="text"
                placeholder="Masukkan ID kunjungan"
                value={visitId}
                onChange={(ev) => setVisitId(ev.target.value)}
                className="rounded-xl border border-[rgba(42,40,35,0.15)] bg-[#FAF7F1] px-3 py-2 text-xs text-[#1c1c18]"
              />
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="manual-claim-note" className="font-semibold text-[#6B675F]">
              Alasan Pengajuan Manual
            </label>
            <textarea
              id="manual-claim-note"
              rows={2}
              placeholder="Mis. GPS gagal mengunci koordinat karena hujan deras"
              value={note}
              onChange={(ev) => setNote(ev.target.value)}
              className="rounded-xl border border-[rgba(42,40,35,0.15)] bg-[#FAF7F1] p-2.5 text-xs text-[#1c1c18]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#C1683F] py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            {isSubmitting ? 'Mengirim...' : 'Ajukan Klaim Manual'}
          </button>
        </form>
      </div>
    </div>
  );
}
