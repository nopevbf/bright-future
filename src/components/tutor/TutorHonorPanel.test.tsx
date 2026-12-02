import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { TutorVisitRecord } from '../../types/database';

const repo = vi.hoisted(() => ({
  fetchPayrollPeriods: vi.fn(),
  fetchHonorEntries: vi.fn(),
  submitManualVisitClaim: vi.fn(),
}));
const pdfMock = vi.hoisted(() => ({
  generateAndDownloadHonorSlipPdf: vi.fn(),
}));

vi.mock('../../lib/supabase/payrollRepo', () => repo);
vi.mock('../../utils/generateHonorSlipPdf', () => pdfMock);

import { TutorHonorPanel } from './TutorHonorPanel';

const sampleVisits: TutorVisitRecord[] = [
  {
    id: 'v-1',
    studentId: 's-1',
    studentName: 'Rayhan Kusuma',
    level: 'SD Kelas 5',
    time: '13:30 - 14:40 WIB',
    status: 'antre',
    address: 'Mertoyudan',
    subject: 'Matematika',
    tutorId: 't-1',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  repo.fetchPayrollPeriods.mockResolvedValue([]);
  repo.fetchHonorEntries.mockResolvedValue([]);
  repo.submitManualVisitClaim.mockResolvedValue(undefined);
  pdfMock.generateAndDownloadHonorSlipPdf.mockResolvedValue(undefined);
});

describe('TutorHonorPanel', () => {
  it('menampilkan tombol Unduh Slip PDF hanya untuk periode approved/paid dan memanggil generator PDF', async () => {
    repo.fetchPayrollPeriods.mockResolvedValue([
      { id: 'p-draft', tutorId: 't-1', month: '2026-12', status: 'draft', total: 40000, paidAt: null },
      { id: 'p-paid', tutorId: 't-1', month: '2026-11', status: 'paid', total: 80000, paidAt: '2026-12-01T00:00:00Z' },
    ]);
    const paidEntries = [
      {
        id: 'e-1',
        visitId: 'v-old',
        studentId: 's-1',
        tutorId: 't-1',
        periodId: 'p-paid',
        rateId: 'r-1',
        amount: 80000,
        reason: 'completed',
        status: 'approved',
        needsRate: false,
        note: null,
        createdAt: '2026-11-10T00:00:00Z',
      },
    ];
    repo.fetchHonorEntries.mockResolvedValue(paidEntries);

    render(<TutorHonorPanel tutorName="Kak Anindya" tutorId="t-1" visits={sampleVisits} />);

    const buttons = await screen.findAllByRole('button', { name: 'Unduh Slip PDF' });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);

    expect(pdfMock.generateAndDownloadHonorSlipPdf).toHaveBeenCalledWith({
      tutorName: 'Kak Anindya',
      period: expect.objectContaining({ id: 'p-paid', month: '2026-11' }),
      entries: paidEntries,
    });
  });

  it('mengajukan klaim manual valid memanggil submitManualVisitClaim dan onHonorChanged', async () => {
    const onHonorChanged = vi.fn();
    render(
      <TutorHonorPanel
        tutorName="Kak Anindya"
        tutorId="t-1"
        visits={sampleVisits}
        onHonorChanged={onHonorChanged}
      />
    );

    fireEvent.change(await screen.findByLabelText('Alasan Pengajuan Manual'), {
      target: { value: 'GPS sulit terkunci di lokasi siswa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajukan Klaim Manual' }));

    await waitFor(() =>
      expect(repo.submitManualVisitClaim).toHaveBeenCalledWith({
        visitId: 'v-1',
        studentId: 's-1',
        tutorId: 't-1',
        note: 'GPS sulit terkunci di lokasi siswa',
      })
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/berhasil diajukan/i);
    expect(onHonorChanged).toHaveBeenCalledTimes(1);
  });

  it('catatan kosong menampilkan error tanpa memanggil submitManualVisitClaim', async () => {
    render(<TutorHonorPanel tutorName="Kak Anindya" tutorId="t-1" visits={sampleVisits} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan Klaim Manual' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/wajib diisi/i);
    expect(repo.submitManualVisitClaim).not.toHaveBeenCalled();
  });

  it('error duplikat dari server ditampilkan pada role alert', async () => {
    repo.submitManualVisitClaim.mockRejectedValue(
      new Error('Kunjungan ini sudah memiliki entri honor aktif.')
    );
    render(<TutorHonorPanel tutorName="Kak Anindya" tutorId="t-1" visits={sampleVisits} />);

    fireEvent.change(await screen.findByLabelText('Alasan Pengajuan Manual'), {
      target: { value: 'Lupa checkout' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajukan Klaim Manual' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/sudah memiliki entri honor aktif/i);
  });
});
