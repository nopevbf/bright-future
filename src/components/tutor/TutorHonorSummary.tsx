import { useEffect, useMemo, useState } from 'react';
import { fetchHonorEntries, type HonorEntryRow } from '../../lib/supabase';
import { monthKeyWib } from '../../utils/payrollAggregator';
import { STATUS_LABELS } from '../../utils/statusLabels';

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;

export function summarizeHonor(entries: HonorEntryRow[], month: string) {
  const s = { approved: 0, pending: 0, rejected: 0, needsRate: 0 };
  for (const e of entries) {
    if (monthKeyWib(new Date(e.createdAt)) !== month) continue;
    if (e.amount === null) s.needsRate += 1;
    else s[e.status] += e.amount;
  }
  return s;
}

/** Tiga angka terpisah (Disetujui/Menunggu/Ditolak) dari satu sumber data yang sama dengan slip (G16). */
export function TutorHonorSummary({
  monthLabel,
  completedCount,
  refreshKey = 0,
}: {
  monthLabel: string;
  completedCount: number;
  refreshKey?: number;
}) {
  const [entries, setEntries] = useState<HonorEntryRow[]>([]);

  useEffect(() => {
    let alive = true;
    // RLS membatasi baris ke milik tutor yang login.
    fetchHonorEntries().then((rows) => alive && setEntries(rows)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [completedCount, refreshKey]);

  const s = useMemo(() => summarizeHonor(entries, monthKeyWib(new Date())), [entries]);

  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_1px_12px_rgba(42,40,35,0.06)] flex flex-col gap-3 border border-[rgba(42,40,35,0.08)]">
      <span className="text-[11px] text-[#6B675F] uppercase tracking-wider font-semibold">
        Honor ({monthLabel})
      </span>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <div data-testid="dynamic-tutor-honor" className="text-lg font-extrabold text-[#284230]">{rupiah(s.approved)}</div>
          <div className="text-[10px] text-[#6B675F]">{STATUS_LABELS.approved.text}</div>
        </div>
        <div>
          <div data-testid="honor-pending" className="text-lg font-extrabold text-[#C1683F]">{rupiah(s.pending)}</div>
          <div className="text-[10px] text-[#6B675F]">{STATUS_LABELS.pending.text}</div>
        </div>
        <div>
          <div data-testid="honor-rejected" className="text-lg font-extrabold text-[#6B675F]">{rupiah(s.rejected)}</div>
          <div className="text-[10px] text-[#6B675F]">{STATUS_LABELS.rejected.text}</div>
        </div>
      </div>
      {s.needsRate > 0 && (
        <span className="text-[11px] text-[#C1683F]">
          {s.needsRate} kunjungan menunggu tarif dari admin. {STATUS_LABELS.needs_rate.action}
        </span>
      )}
      <span data-testid="dynamic-tutor-session-count" className="text-xs text-[#6B675F]">
        {completedCount} Sesi selesai
      </span>
    </div>
  );
}
