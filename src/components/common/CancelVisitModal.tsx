import { useMemo, useState, type FormEvent } from 'react';
import type { TutorVisitRecord } from '../../types/database';
import type { HonorSettings } from '../../utils/cancellationPolicy';
import type { HonorRate } from '../../utils/honorCalculator';
import { buildCancellationHonorEntry, type CancelKind } from '../../utils/honorEntryBuilder';

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;

export interface CancelVisitModalProps {
  visit: TutorVisitRecord;
  role: 'tutor' | 'admin';
  rates: HonorRate[];
  settings: HonorSettings;
  graceUsed?: number;
  now?: Date;
  onConfirm: (cancelKind: CancelKind, note: string) => Promise<void>;
  onClose: () => void;
}

const ALL_OPTIONS: { value: CancelKind; label: string; adminOnly?: boolean }[] = [
  { value: 'siswa', label: 'Siswa / Orang Tua Membatalkan' },
  { value: 'tutor', label: 'Tutor Berhalangan' },
  { value: 'no_show', label: 'Siswa Tidak Hadir (No-show)' },
  { value: 'administratif', label: 'Libur / Pembatalan Administratif', adminOnly: true },
];

export function CancelVisitModal({
  visit,
  role,
  rates,
  settings,
  graceUsed = 0,
  now,
  onConfirm,
  onClose,
}: CancelVisitModalProps) {
  const [cancelKind, setCancelKind] = useState<CancelKind>('tutor');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const options = useMemo(
    () => ALL_OPTIONS.filter((opt) => !opt.adminOnly || role === 'admin'),
    [role]
  );

  const preview = useMemo(() => {
    if (cancelKind === 'siswa' && !visit.scheduledAt) {
      return {
        ok: false as const,
        error:
          'Jadwal terstruktur (scheduled_at) belum tercatat pada kunjungan ini. Pembatalan siswa memerlukan jadwal lengkap.',
      };
    }
    const evaluatedAt = now ?? new Date();
    try {
      const plan = buildCancellationHonorEntry({
        visitId: visit.id,
        studentId: visit.studentId,
        tutorId: visit.tutorId || 'preview-tutor',
        substituteTutorId: visit.substituteTutorId,
        currentStatus: visit.status,
        cancelKind,
        level: visit.level,
        zone: visit.zone,
        program: visit.program,
        scheduledAt: visit.scheduledAt ? new Date(visit.scheduledAt) : evaluatedAt,
        cancelledAt: evaluatedAt,
        tutorCheckedIn: Boolean(visit.checkinAt),
        graceUsed,
        isLegacy: visit.isLegacy,
        rates,
        settings,
      });
      return { ok: true as const, plan };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Status kunjungan tidak dapat dibatalkan.',
      };
    }
  }, [cancelKind, visit, now, graceUsed, rates, settings]);

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!preview.ok || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      await onConfirm(cancelKind, note.trim());
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal membatalkan kunjungan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  let honorPreviewText = 'Rp 0 (0%)';
  let sessionPreviewText = 'Sesi paket aman (tidak berkurang)';

  if (preview.ok) {
    const { entry, evaluation, graceApplied } = preview.plan;
    if (entry.create && entry.needsRate) {
      honorPreviewText = 'Tarif belum tersedia (masuk tinjauan admin)';
    } else if (entry.create && entry.amount !== null) {
      honorPreviewText = `${rupiah(entry.amount)} (${evaluation.honorPct}%)`;
    }

    if (evaluation.sessionConsumed) {
      sessionPreviewText = 'Sesi paket siswa hangus (berkurang 1)';
    } else if (graceApplied) {
      sessionPreviewText = 'Sesi paket aman (memakai kelonggaran 1× bulan ini)';
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi Pembatalan Kunjungan"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-[rgba(42,40,35,0.1)] bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#284230]">Batalkan Kunjungan</h3>
            <p className="text-xs text-[#6B675F]">
              {visit.studentName} • {visit.time}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pembatalan"
            className="text-[#6B675F] hover:text-[#1c1c18]"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="flex flex-col gap-1">
            <label htmlFor="cancel-kind-select" className="font-semibold text-[#6B675F]">
              Jenis Pembatalan
            </label>
            <select
              id="cancel-kind-select"
              value={cancelKind}
              onChange={(ev) => setCancelKind(ev.target.value as CancelKind)}
              className="rounded-xl border border-[rgba(42,40,35,0.15)] bg-[#FAF7F1] px-3 py-2 text-xs text-[#1c1c18]"
            >
              {options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {!preview.ok ? (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
              {preview.error}
            </div>
          ) : (
            <div
              data-testid="cancel-consequence-preview"
              className="rounded-2xl border border-[rgba(42,40,35,0.1)] bg-[#FAF7F1] p-3 space-y-1"
            >
              <div className="font-bold text-[#284230]">Pratinjau Konsekuensi</div>
              <div>
                <span className="text-[#6B675F]">Perkiraan honor tutor: </span>
                <strong className="text-[#1c1c18]">{honorPreviewText}</strong>
              </div>
              <div>
                <span className="text-[#6B675F]">Dampak sesi paket: </span>
                <strong className="text-[#1c1c18]">{sessionPreviewText}</strong>
              </div>
            </div>
          )}

          {submitError && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
              {submitError}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="cancel-visit-note" className="font-semibold text-[#6B675F]">
              Catatan Pembatalan (opsional)
            </label>
            <textarea
              id="cancel-visit-note"
              rows={2}
              placeholder="Mis. Orang tua mengabari siswa sakit"
              value={note}
              onChange={(ev) => setNote(ev.target.value)}
              className="rounded-xl border border-[rgba(42,40,35,0.15)] bg-[#FAF7F1] p-2.5 text-xs text-[#1c1c18]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[rgba(42,40,35,0.15)] px-4 py-2 font-semibold text-[#1c1c18]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!preview.ok || isSubmitting}
              className="rounded-xl bg-[#C1683F] px-4 py-2 font-bold text-white disabled:opacity-40 cursor-pointer"
            >
              {isSubmitting ? 'Memproses...' : 'Konfirmasi Pembatalan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
