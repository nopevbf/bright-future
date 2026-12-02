import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { DEFAULT_HONOR_SETTINGS } from '../../utils/cancellationPolicy';

const repo = vi.hoisted(() => ({
  fetchHonorEntries: vi.fn(),
  fetchPayrollPeriods: vi.fn(),
  fetchHonorRates: vi.fn(),
  upsertHonorRate: vi.fn(),
  deleteHonorRate: vi.fn(),
  fetchHonorSettings: vi.fn(),
  updateHonorSettings: vi.fn(),
  decideHonorEntry: vi.fn(),
  approvePayrollPeriod: vi.fn(),
  markPayrollPaid: vi.fn(),
}));
const visitsRepo = vi.hoisted(() => ({
  fetchTutorVisits: vi.fn(),
  cancelTutorVisit: vi.fn(),
}));
vi.mock('../../lib/supabase/payrollRepo', () => repo);
vi.mock('../../lib/supabase/visitsRepo', () => visitsRepo);
vi.mock('../../utils/generateHonorSlipPdf', () => ({ generateAndDownloadHonorSlipPdf: vi.fn() }));

import { AdminPayrollTab, sortQueue } from './AdminPayrollTab';

const entry = (o: Record<string, unknown>) => ({
  id: 'e1', visitId: 'v1', studentId: null, tutorId: 't1', periodId: null, rateId: null,
  amount: 40000, reason: 'manual', status: 'pending', needsRate: false, note: null,
  createdAt: '2026-01-01T00:00:00Z', ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  repo.fetchHonorEntries.mockResolvedValue([]);
  repo.fetchPayrollPeriods.mockResolvedValue([]);
  repo.fetchHonorRates.mockResolvedValue([]);
  repo.fetchHonorSettings.mockResolvedValue({ ...DEFAULT_HONOR_SETTINGS });
  visitsRepo.fetchTutorVisits.mockResolvedValue([]);
  visitsRepo.cancelTutorVisit.mockResolvedValue({
    visitId: 'v1',
    alreadyProcessed: false,
    status: 'dibatalkan_administratif',
    graceApplied: false,
  });
});

describe('AdminPayrollTab', () => {
  it('sortQueue: terlama dulu', () => {
    const r = sortQueue([entry({ id: 'b', createdAt: '2026-02-01T00:00:00Z' }), entry({ id: 'a' })] as never);
    expect(r.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('entri needs_rate tampil dan tidak bisa disetujui sebelum nominal diisi', async () => {
    repo.fetchHonorEntries.mockResolvedValue([entry({ amount: null, needsRate: true })]);
    render(<AdminPayrollTab />);
    const btn = await screen.findByRole('button', { name: 'Setujui' });
    expect(screen.getByText(/Tarif belum tersedia •/i)).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it('menyetujui entri needs_rate setelah mengisi nominal manual', async () => {
    repo.fetchHonorEntries.mockResolvedValue([entry({ amount: null, needsRate: true })]);
    repo.decideHonorEntry.mockResolvedValue(undefined);
    render(<AdminPayrollTab />);

    const input = await screen.findByLabelText('Nominal honor e1');
    fireEvent.change(input, { target: { value: '45000' } });

    const btn = screen.getByRole('button', { name: 'Setujui' });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);

    await waitFor(() =>
      expect(repo.decideHonorEntry).toHaveBeenCalledWith({
        id: 'e1',
        status: 'approved',
        amount: 45000,
      })
    );
  });

  it('menyetujui entri memanggil repo lalu memuat ulang', async () => {
    repo.fetchHonorEntries.mockResolvedValue([entry({})]);
    repo.decideHonorEntry.mockResolvedValue(undefined);
    render(<AdminPayrollTab />);
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(repo.decideHonorEntry).toHaveBeenCalledWith({ id: 'e1', status: 'approved' }));
    expect(repo.fetchHonorEntries.mock.calls.length).toBeGreaterThan(1);
  });

  it('error dari server (periode masih ada pending) ditampilkan', async () => {
    repo.fetchPayrollPeriods.mockResolvedValue([
      { id: 'p1', tutorId: 't1', month: '2026-01', status: 'draft', total: 0, paidAt: null },
    ]);
    repo.approvePayrollPeriod.mockRejectedValue(new Error('Masih ada 1 entri pending atau tanpa tarif.'));
    render(<AdminPayrollTab />);
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui periode' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Masih ada 1 entri/);
  });

  it('menyimpan tarif baru memanggil upsertHonorRate dan menampilkan pesan sukses', async () => {
    repo.upsertHonorRate.mockResolvedValue(undefined);
    render(<AdminPayrollTab />);

    fireEvent.change(await screen.findByLabelText('Jenjang'), { target: { value: 'sd' } });
    fireEvent.change(screen.getByLabelText('Zona / Kecamatan'), { target: { value: 'Mertoyudan' } });
    fireEvent.change(screen.getByLabelText('Program'), { target: { value: 'reguler' } });
    fireEvent.change(screen.getByLabelText('Nominal (Rp)'), { target: { value: '40000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Tarif' }));

    await waitFor(() =>
      expect(repo.upsertHonorRate).toHaveBeenCalledWith({
        level: 'sd',
        zone: 'Mertoyudan',
        program: 'reguler',
        amount: 40000,
      })
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/Tarif honor berhasil disimpan/i);
  });

  it('menghapus tarif yang sudah dipakai menampilkan pesan error', async () => {
    repo.fetchHonorRates.mockResolvedValue([
      { id: 'r1', level: 'sd', zone: 'Mertoyudan', program: 'reguler', amount: 40000 },
    ]);
    repo.deleteHonorRate.mockRejectedValue(
      new Error('Tarif sudah dipakai pada riwayat honor sehingga tidak bisa dihapus.')
    );
    render(<AdminPayrollTab />);

    fireEvent.click(await screen.findByRole('button', { name: 'Hapus' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/riwayat honor/i);
  });

  it('menyimpan pengaturan honor valid dan menolak pengaturan tidak valid', async () => {
    repo.updateHonorSettings.mockResolvedValue(undefined);
    render(<AdminPayrollTab />);

    const fullInput = await screen.findByLabelText('Batas batal penuh (jam)');
    const partialInput = screen.getByLabelText('Batas batal sebagian (jam)');

    // Invalid: full > partial
    fireEvent.change(fullInput, { target: { value: '30' } });
    fireEvent.change(partialInput, { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Pengaturan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/tidak boleh lebih besar/i);
    expect(repo.updateHonorSettings).not.toHaveBeenCalled();

    // Valid
    fireEvent.change(fullInput, { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Tanggal cut-over (opsional)'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Pengaturan' }));

    await waitFor(() =>
      expect(repo.updateHonorSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          cancelFullHours: 3,
          cancelPartialHours: 24,
          cutoverAt: new Date('2026-12-01T00:00:00+07:00'),
        })
      )
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/Pengaturan honor berhasil disimpan/i);
  });
});
