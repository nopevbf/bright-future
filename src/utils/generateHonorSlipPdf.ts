import type { HonorEntryRow, PayrollPeriodRow } from '../lib/supabase/payrollRepo';

export interface HonorSlipInput {
  tutorName: string;
  period: PayrollPeriodRow;
  entries: HonorEntryRow[];
}

const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(n)}`;

/** Slip honor tidak memuat data rekening atau alamat (G17). */
export const generateAndDownloadHonorSlipPdf = async ({ tutorName, period, entries }: HonorSlipInput): Promise<void> => {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(40, 66, 48);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('BRIGHT FUTURE LEARNING CENTER', 15, 13);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`SLIP HONOR TUTOR • ${period.month}`, 15, 21);

  doc.setTextColor(42, 40, 35);
  doc.setFontSize(10);
  doc.text(`Tutor: ${tutorName}`, 15, 38);
  doc.text(`Status: ${period.status === 'paid' ? 'Sudah dibayar' : 'Disetujui'}`, 15, 44);

  let y = 56;
  doc.setFont('helvetica', 'bold');
  doc.text('Kunjungan', 15, y);
  doc.text('Alasan', 100, y);
  doc.text('Honor', pageWidth - 15, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');

  const approved = entries.filter((e) => e.status === 'approved');
  for (const e of approved) {
    y += 7;
    if (y > 270) { doc.addPage(); y = 20; }
    doc.text(e.visitId.slice(0, 28), 15, y);
    doc.text(e.reason, 100, y);
    doc.text(rupiah(e.amount ?? 0), pageWidth - 15, y, { align: 'right' });
  }

  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL', 15, y);
  doc.text(rupiah(period.total), pageWidth - 15, y, { align: 'right' });

  doc.save(`slip-honor-${tutorName.replace(/\s+/g, '-').toLowerCase()}-${period.month}.pdf`);
};
