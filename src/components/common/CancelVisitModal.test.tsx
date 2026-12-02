import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { TutorVisitRecord } from '../../types/database';
import { DEFAULT_HONOR_SETTINGS } from '../../utils/cancellationPolicy';
import type { HonorRate } from '../../utils/honorCalculator';
import { CancelVisitModal } from './CancelVisitModal';

const rates: HonorRate[] = [
  { id: 'r1', level: 'sd', zone: 'Mertoyudan', program: 'reguler', amount: 40000 },
];

const scheduledIso = '2026-12-10T08:00:00Z';
const baseVisit: TutorVisitRecord = {
  id: 'v-100',
  studentId: 's-1',
  studentName: 'Rayhan Kusuma',
  level: 'SD Kelas 5',
  time: '15:00 WIB',
  status: 'antre',
  address: 'Mertoyudan',
  subject: 'Matematika',
  zone: 'Mertoyudan',
  program: 'reguler',
  tutorId: 't-1',
  scheduledAt: scheduledIso,
};

describe('CancelVisitModal (Pratinjau G15)', () => {
  it('batal siswa 2-24 jam dengan graceUsed=0 menampilkan 50% honor & sesi aman (kelonggaran), graceUsed=1 sesi hangus', () => {
    const now10hBefore = new Date(new Date(scheduledIso).getTime() - 10 * 3_600_000);
    const { rerender } = render(
      <CancelVisitModal
        visit={baseVisit}
        role="tutor"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        graceUsed={0}
        now={now10hBefore}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Jenis Pembatalan'), { target: { value: 'siswa' } });
    const preview = screen.getByTestId('cancel-consequence-preview');
    expect(preview).toHaveTextContent(/Rp\s*20\.000 \(50%\)/);
    expect(preview).toHaveTextContent(/kelonggaran 1× bulan ini/i);

    rerender(
      <CancelVisitModal
        visit={baseVisit}
        role="tutor"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        graceUsed={1}
        now={now10hBefore}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('cancel-consequence-preview')).toHaveTextContent(/hangus/i);
  });

  it('batal siswa <= 2 jam dan no_show dengan checkinAt menampilkan 100% honor & sesi hangus', () => {
    const now1hBefore = new Date(new Date(scheduledIso).getTime() - 1 * 3_600_000);
    render(
      <CancelVisitModal
        visit={{ ...baseVisit, checkinAt: '2026-12-10T07:55:00Z' }}
        role="tutor"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        now={now1hBefore}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Jenis Pembatalan'), { target: { value: 'siswa' } });
    let preview = screen.getByTestId('cancel-consequence-preview');
    expect(preview).toHaveTextContent(/Rp\s*40\.000 \(100%\)/);
    expect(preview).toHaveTextContent(/hangus/i);

    fireEvent.change(screen.getByLabelText('Jenis Pembatalan'), { target: { value: 'no_show' } });
    preview = screen.getByTestId('cancel-consequence-preview');
    expect(preview).toHaveTextContent(/Rp\s*40\.000 \(100%\)/);
    expect(preview).toHaveTextContent(/hangus/i);
  });

  it('opsi administratif hanya muncul untuk role admin, tidak untuk tutor', () => {
    const { rerender } = render(
      <CancelVisitModal
        visit={baseVisit}
        role="tutor"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByRole('option', { name: /Administratif/i })).toBeNull();

    rerender(
      <CancelVisitModal
        visit={baseVisit}
        role="admin"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole('option', { name: /Administratif/i })).toBeInTheDocument();
  });

  it('batal siswa tanpa scheduledAt menampilkan peringatan dan menonaktifkan tombol konfirmasi', () => {
    render(
      <CancelVisitModal
        visit={{ ...baseVisit, scheduledAt: undefined }}
        role="tutor"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Jenis Pembatalan'), { target: { value: 'siswa' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/scheduled_at/i);
    expect(screen.getByRole('button', { name: 'Konfirmasi Pembatalan' })).toBeDisabled();
  });

  it('klik Konfirmasi Pembatalan memanggil onConfirm dengan cancelKind dan note', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <CancelVisitModal
        visit={baseVisit}
        role="admin"
        rates={rates}
        settings={DEFAULT_HONOR_SETTINGS}
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Jenis Pembatalan'), { target: { value: 'administratif' } });
    fireEvent.change(screen.getByLabelText('Catatan Pembatalan (opsional)'), {
      target: { value: 'Libur nasional' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Konfirmasi Pembatalan' }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('administratif', 'Libur nasional'));
  });
});
