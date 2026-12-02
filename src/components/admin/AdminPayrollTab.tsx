import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  fetchHonorEntries,
  fetchPayrollPeriods,
  fetchHonorRates,
  upsertHonorRate,
  deleteHonorRate,
  fetchHonorSettings,
  updateHonorSettings,
  decideHonorEntry,
  approvePayrollPeriod,
  markPayrollPaid,
  type HonorEntryRow,
  type PayrollPeriodRow,
} from '../../lib/supabase/payrollRepo';
import { fetchTutorVisits, cancelTutorVisit } from '../../lib/supabase/visitsRepo';
import type { TutorVisitRecord } from '../../types/database';
import { CancelVisitModal } from '../common/CancelVisitModal';
import { DEFAULT_HONOR_SETTINGS, type HonorSettings } from '../../utils/cancellationPolicy';
import type { HonorRate } from '../../utils/honorCalculator';
import { MAGELANG_DISTRICT_COORDINATES } from '../../utils/magelangCoordinates';
import { monthKeyWib } from '../../utils/payrollAggregator';
import { STATUS_LABELS, type Status } from '../../utils/statusLabels';
import { generateAndDownloadHonorSlipPdf } from '../../utils/generateHonorSlipPdf';

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;
const LEVELS = ['calistung', 'tk', 'sd', 'smp', 'sma'] as const;
const ZONE_SUGGESTIONS = Object.keys(MAGELANG_DISTRICT_COORDINATES);

function toWibDateInput(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

function parseNonNegInt(raw: string | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  const n = Number(raw.trim());
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** Antrean admin diurutkan berdasarkan umur (terlama dulu), lalu nominal terbesar. */
export function sortQueue(entries: HonorEntryRow[]): HonorEntryRow[] {
  return [...entries].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || (b.amount ?? 0) - (a.amount ?? 0)
  );
}

export function AdminPayrollTab() {
  const [entries, setEntries] = useState<HonorEntryRow[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriodRow[]>([]);
  const [rates, setRates] = useState<HonorRate[]>([]);
  const [settings, setSettings] = useState<HonorSettings>(DEFAULT_HONOR_SETTINGS);
  const [visits, setVisits] = useState<TutorVisitRecord[]>([]);
  const [visitToCancel, setVisitToCancel] = useState<TutorVisitRecord | null>(null);
  const [cutoverDateStr, setCutoverDateStr] = useState('');
  const [manualAmounts, setManualAmounts] = useState<Record<string, string>>({});

  // Form matriks tarif
  const [rateLevel, setRateLevel] = useState<string>('sd');
  const [rateZone, setRateZone] = useState('');
  const [rateProgram, setRateProgram] = useState('reguler');
  const [rateAmount, setRateAmount] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    const [e, p, r, s] = await Promise.all([
      fetchHonorEntries(),
      fetchPayrollPeriods(),
      fetchHonorRates(),
      fetchHonorSettings(),
    ]);
    setEntries(e);
    setPeriods(p);
    setRates(r);
    setSettings(s);
    setCutoverDateStr(toWibDateInput(s.cutoverAt));
    void fetchTutorVisits()
      .then((v) => setVisits(v))
      .catch(() => setVisits([]));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const queue = useMemo(
    () => sortQueue(entries.filter((e) => e.status === 'pending' || e.needsRate)),
    [entries]
  );

  const activeVisits = useMemo(
    () =>
      visits.filter(
        (v) =>
          !['selesai', 'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif'].includes(
            v.status
          )
      ),
    [visits]
  );

  const run = async (id: string, action: () => Promise<void>, successMessage?: string) => {
    if (busyId) return; // cegah klik ganda (G8)
    setBusyId(id);
    setError('');
    setSuccess('');
    try {
      await action();
      await load();
      if (successMessage) setSuccess(successMessage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyId('');
    }
  };

  const handleSaveRate = async (ev: FormEvent) => {
    ev.preventDefault();
    const parsedAmount = parseNonNegInt(rateAmount);
    if (!rateZone.trim() || parsedAmount === null) {
      setError('Lengkapi zona dan nominal tarif bilangan bulat sebelum menyimpan.');
      setSuccess('');
      return;
    }
    await run(
      'save-rate',
      async () => {
        await upsertHonorRate({
          level: rateLevel,
          zone: rateZone.trim(),
          program: rateProgram.trim() || 'reguler',
          amount: parsedAmount,
        });
        setRateZone('');
        setRateProgram('reguler');
        setRateAmount('');
      },
      'Tarif honor berhasil disimpan.'
    );
  };

  const handleSaveSettings = async (ev: FormEvent) => {
    ev.preventDefault();
    if (settings.cancelFullHours > settings.cancelPartialHours) {
      setError('Batas batal penuh tidak boleh lebih besar dari batas batal sebagian.');
      setSuccess('');
      return;
    }
    const nextSettings: HonorSettings = {
      ...settings,
      cutoverAt: cutoverDateStr ? new Date(`${cutoverDateStr}T00:00:00+07:00`) : null,
    };
    await run(
      'save-settings',
      () => updateHonorSettings(nextSettings),
      'Pengaturan honor berhasil disimpan (berlaku untuk kunjungan berikutnya).'
    );
  };

  return (
    <section data-testid="admin-payroll-tab" className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-[#284230]">Honor Tutor</h2>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-xl bg-[#eef6ef] p-3 text-sm text-[#284230]">
          {success}
        </div>
      )}

      {/* 1. Antrean peninjauan */}
      <div>
        <h3 className="mb-2 font-semibold text-[#284230]">Antrean peninjauan ({queue.length})</h3>
        {queue.length === 0 ? (
          <p className="text-sm text-[#6B675F]">Tidak ada entri yang menunggu.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {queue.map((e) => {
              const label = STATUS_LABELS[(e.needsRate ? 'needs_rate' : 'pending') as Status];
              const parsedManual = e.amount === null ? parseNonNegInt(manualAmounts[e.id]) : e.amount;
              const canApprove = !busyId && parsedManual !== null;
              return (
                <li key={e.id} className="rounded-xl border bg-white p-3 text-sm">
                  <div className="font-semibold">
                    {label.text} • {e.amount === null ? 'tarif belum ada' : rupiah(e.amount)}
                  </div>
                  <div className="text-[#6B675F]">
                    {e.reason} • kunjungan {e.visitId} {e.note ? `• ${e.note}` : ''}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {e.amount === null && (
                      <input
                        type="number"
                        min="0"
                        step="500"
                        aria-label={`Nominal honor ${e.id}`}
                        placeholder="Isi nominal (Rp)"
                        value={manualAmounts[e.id] ?? ''}
                        onChange={(ev) =>
                          setManualAmounts((prev) => ({ ...prev, [e.id]: ev.target.value }))
                        }
                        className="w-40 rounded-lg border px-2.5 py-1 text-sm"
                      />
                    )}
                    <button
                      disabled={!canApprove}
                      onClick={() =>
                        run(e.id, async () => {
                          if (e.amount === null) {
                            await decideHonorEntry({
                              id: e.id,
                              status: 'approved',
                              amount: parsedManual,
                            });
                            setManualAmounts((prev) => {
                              const next = { ...prev };
                              delete next[e.id];
                              return next;
                            });
                          } else {
                            await decideHonorEntry({ id: e.id, status: 'approved' });
                          }
                        })
                      }
                      className="rounded-lg bg-[#3F5A46] px-3 py-1 text-white disabled:opacity-40"
                    >
                      Setujui
                    </button>
                    <button
                      disabled={!!busyId}
                      onClick={() => run(e.id, () => decideHonorEntry({ id: e.id, status: 'rejected' }))}
                      className="rounded-lg border px-3 py-1 disabled:opacity-40"
                    >
                      Tolak
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 2. Periode bulanan */}
      <div>
        <h3 className="mb-2 font-semibold text-[#284230]">Periode bulanan</h3>
        {periods.length === 0 ? (
          <p className="text-sm text-[#6B675F]">
            Belum ada periode bulanan. Periode otomatis terbentuk saat tutor menyelesaikan sesi kunjungan, lalu tombol Setujui periode, Tandai dibayar, dan Slip PDF akan muncul di sini.
          </p>
        ) : (
        <ul className="flex flex-col gap-2">
          {periods.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-xl border bg-white p-3 text-sm">
              <span>
                {p.tutorId} • {p.month} • {STATUS_LABELS[p.status === 'draft' ? 'pending' : p.status].text} •{' '}
                {rupiah(p.total)}
              </span>
              <span className="flex gap-2">
                {p.status === 'draft' && (
                  <button
                    disabled={!!busyId}
                    onClick={() => run(p.id, () => approvePayrollPeriod(p.id))}
                    className="rounded-lg bg-[#3F5A46] px-3 py-1 text-white disabled:opacity-40"
                  >
                    Setujui periode
                  </button>
                )}
                {p.status === 'approved' && (
                  <button
                    disabled={!!busyId}
                    onClick={() => run(p.id, () => markPayrollPaid(p.id))}
                    className="rounded-lg bg-[#C1683F] px-3 py-1 text-white disabled:opacity-40"
                  >
                    Tandai dibayar
                  </button>
                )}
                {p.status !== 'draft' && (
                  <button
                    onClick={() =>
                      generateAndDownloadHonorSlipPdf({
                        tutorName: p.tutorId,
                        period: p,
                        entries: entries.filter((e) => e.periodId === p.id),
                      })
                    }
                    className="rounded-lg border px-3 py-1"
                  >
                    Slip PDF
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        )}
      </div>

      {/* 3. Matriks Tarif Honor */}
      <div className="rounded-2xl border bg-white p-4">
        <h3 className="mb-3 font-semibold text-[#284230]">Matriks Tarif Honor</h3>
        <form onSubmit={handleSaveRate} className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor="rate-level" className="text-xs font-medium text-[#6B675F]">
              Jenjang
            </label>
            <select
              id="rate-level"
              value={rateLevel}
              onChange={(ev) => setRateLevel(ev.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rate-zone" className="text-xs font-medium text-[#6B675F]">
              Zona / Kecamatan
            </label>
            <input
              id="rate-zone"
              type="text"
              list="honor-zone-list"
              placeholder="Mis. Mertoyudan"
              value={rateZone}
              onChange={(ev) => setRateZone(ev.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
            <datalist id="honor-zone-list">
              {ZONE_SUGGESTIONS.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rate-program" className="text-xs font-medium text-[#6B675F]">
              Program
            </label>
            <input
              id="rate-program"
              type="text"
              value={rateProgram}
              onChange={(ev) => setRateProgram(ev.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rate-amount" className="text-xs font-medium text-[#6B675F]">
              Nominal (Rp)
            </label>
            <input
              id="rate-amount"
              type="number"
              min="0"
              step="500"
              placeholder="40000"
              value={rateAmount}
              onChange={(ev) => setRateAmount(ev.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={!!busyId}
            className="rounded-lg bg-[#3F5A46] px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
          >
            Simpan Tarif
          </button>
        </form>

        <div className="mt-4">
          {rates.length === 0 ? (
            <p className="text-sm text-[#6B675F]">
              Belum ada tarif honor tersimpan. Kunjungan selesai akan masuk antrean sebagai tarif belum tersedia.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rates.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm"
                >
                  <span>
                    <strong className="uppercase">{r.level}</strong> • {r.zone} • {r.program} •{' '}
                    <span className="font-semibold text-[#284230]">{rupiah(r.amount)}</span>
                  </span>
                  <span className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRateLevel(r.level);
                        setRateZone(r.zone);
                        setRateProgram(r.program);
                        setRateAmount(String(r.amount));
                      }}
                      className="rounded-lg border px-2.5 py-1 text-xs"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={!!busyId}
                      onClick={() => run(`del-${r.id}`, () => deleteHonorRate(r.id), 'Tarif dihapus.')}
                      className="rounded-lg border px-2.5 py-1 text-xs text-red-700 disabled:opacity-40"
                    >
                      Hapus
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 4. Pengaturan Ambang & Cut-over */}
      <div className="rounded-2xl border bg-white p-4">
        <h3 className="mb-3 font-semibold text-[#284230]">Pengaturan Ambang &amp; Cut-over</h3>
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="set-cancel-full" className="text-xs font-medium text-[#6B675F]">
              Batas batal penuh (jam)
            </label>
            <input
              id="set-cancel-full"
              type="number"
              min="0"
              value={settings.cancelFullHours}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, cancelFullHours: Number(ev.target.value) || 0 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-cancel-partial" className="text-xs font-medium text-[#6B675F]">
              Batas batal sebagian (jam)
            </label>
            <input
              id="set-cancel-partial"
              type="number"
              min="0"
              value={settings.cancelPartialHours}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, cancelPartialHours: Number(ev.target.value) || 0 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-cancel-pct" className="text-xs font-medium text-[#6B675F]">
              Honor batal sebagian (%)
            </label>
            <input
              id="set-cancel-pct"
              type="number"
              min="0"
              max="100"
              value={settings.cancelPartialPct}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, cancelPartialPct: Number(ev.target.value) || 0 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-grace" className="text-xs font-medium text-[#6B675F]">
              Kelonggaran batal / bulan
            </label>
            <input
              id="set-grace"
              type="number"
              min="0"
              value={settings.graceAllowancePerMonth}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, graceAllowancePerMonth: Number(ev.target.value) || 0 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-min-session" className="text-xs font-medium text-[#6B675F]">
              Durasi minimum sesi (menit)
            </label>
            <input
              id="set-min-session"
              type="number"
              min="0"
              value={settings.minSessionMinutes}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, minSessionMinutes: Number(ev.target.value) || 0 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-gps-acc" className="text-xs font-medium text-[#6B675F]">
              Batas akurasi GPS (meter)
            </label>
            <input
              id="set-gps-acc"
              type="number"
              min="1"
              value={settings.maxGpsAccuracyM}
              onChange={(ev) =>
                setSettings((s) => ({ ...s, maxGpsAccuracyM: Number(ev.target.value) || 1 }))
              }
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-cutover" className="text-xs font-medium text-[#6B675F]">
              Tanggal cut-over (opsional)
            </label>
            <input
              id="set-cutover"
              type="date"
              value={cutoverDateStr}
              onChange={(ev) => setCutoverDateStr(ev.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={!!busyId}
              className="w-full rounded-lg bg-[#3F5A46] px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>

      {/* 5. Kunjungan Aktif (Pembatalan Admin) */}
      {activeVisits.length > 0 && (
        <div className="rounded-2xl border bg-white p-4">
          <h3 className="mb-3 font-semibold text-[#284230]">Kunjungan Aktif (Pembatalan Admin)</h3>
          <ul className="flex flex-col gap-2">
            {activeVisits.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm"
              >
                <span>
                  <strong>{v.studentName}</strong> • {v.level} • {v.time} ({v.status})
                </span>
                <button
                  type="button"
                  disabled={!!busyId}
                  onClick={() => setVisitToCancel(v)}
                  className="rounded-lg border px-3 py-1 text-xs font-semibold text-[#C1683F] disabled:opacity-40"
                >
                  Batalkan
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {visitToCancel && (
        <CancelVisitModal
          visit={visitToCancel}
          role="admin"
          rates={rates}
          settings={settings}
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
          onConfirm={async (cancelKind, note) => {
            await cancelTutorVisit({
              visitId: visitToCancel.id,
              cancelKind,
              idempotencyKey: `visit_cancel_${visitToCancel.id}_${cancelKind}`,
              note,
              payload: visitToCancel,
            });
            setVisitToCancel(null);
            await load();
            setError('');
            setSuccess(`Kunjungan ${visitToCancel.studentName} berhasil dibatalkan.`);
          }}
          onClose={() => setVisitToCancel(null)}
        />
      )}
    </section>
  );
}
