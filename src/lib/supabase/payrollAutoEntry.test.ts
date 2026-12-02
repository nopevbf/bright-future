import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { completeTutorVisit, cancelTutorVisit, startTutorVisit } from './visitsRepo';
import { saveTutorAssignmentAtomic } from './tutorsRepo';
import {
  fetchHonorSettings,
  upsertHonorRate,
  deleteHonorRate,
  updateHonorSettings,
} from './payrollRepo';
import { DEFAULT_HONOR_SETTINGS } from '../../utils/cancellationPolicy';

function mockClient(rpcImpl: (fn: string, args: Record<string, unknown>) => unknown, settingsRow?: Record<string, unknown> | null) {
  return {
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => rpcImpl(fn, args)),
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: settingsRow ?? null, error: null }),
        }),
      }),
    })),
  } as unknown as SupabaseClient;
}

describe('payrollAutoEntry repo integration', () => {
  it('completeTutorVisit mengembalikan hasil honorEntry dari RPC', async () => {
    const client = mockClient(async () => ({
      data: {
        visitId: 'v-1',
        alreadyProcessed: false,
        sessionIncremented: true,
        honorEntry: {
          created: true,
          status: 'approved',
          amount: 40000,
          reason: 'completed',
          needsRate: false,
          periodId: 'p-1',
          periodMonth: '2026-12',
        },
      },
      error: null,
    }));

    const res = await completeTutorVisit(
      'v-1',
      'key-1',
      { studentId: 's-1', zone: 'Mertoyudan', program: 'reguler', geofencePassed: true },
      client
    );

    expect(res.honorEntry).toEqual({
      created: true,
      status: 'approved',
      amount: 40000,
      reason: 'completed',
      needsRate: false,
      periodId: 'p-1',
      periodMonth: '2026-12',
    });
    expect(client.rpc).toHaveBeenCalledWith('complete_tutor_visit', {
      p_visit_id: 'v-1',
      p_idempotency_key: 'key-1',
      p_payload: { studentId: 's-1', zone: 'Mertoyudan', program: 'reguler', geofencePassed: true },
    });
  });

  it('cancelTutorVisit memanggil RPC cancel_tutor_visit dengan parameter lengkap', async () => {
    const client = mockClient(async () => ({
      data: {
        visitId: 'v-2',
        alreadyProcessed: false,
        status: 'dibatalkan',
        honorPct: 50,
        sessionConsumed: false,
        graceApplied: true,
        honorEntry: {
          created: true,
          status: 'approved',
          amount: 20000,
          reason: 'late_cancel_partial',
          needsRate: false,
          periodMonth: '2026-12',
        },
      },
      error: null,
    }));

    const res = await cancelTutorVisit(
      { visitId: 'v-2', cancelKind: 'siswa', idempotencyKey: 'cancel-2', note: 'Sakit mendadak' },
      client
    );

    expect(client.rpc).toHaveBeenCalledWith('cancel_tutor_visit', {
      p_visit_id: 'v-2',
      p_cancel_kind: 'siswa',
      p_idempotency_key: 'cancel-2',
      p_note: 'Sakit mendadak',
      p_payload: null,
    });
    expect(res.graceApplied).toBe(true);
    expect(res.honorEntry?.amount).toBe(20000);

    await cancelTutorVisit(
      {
        visitId: 'v-2b',
        cancelKind: 'tutor',
        idempotencyKey: 'cancel-2b',
        payload: { studentId: 's-1', studentName: 'Rayhan', tutorId: 't-1' },
      },
      client
    );
    expect(client.rpc).toHaveBeenLastCalledWith('cancel_tutor_visit', {
      p_visit_id: 'v-2b',
      p_cancel_kind: 'tutor',
      p_idempotency_key: 'cancel-2b',
      p_note: null,
      p_payload: { studentId: 's-1', studentName: 'Rayhan', tutorId: 't-1' },
    });
  });

  it('cancelTutorVisit melempar error saat RPC mengembalikan error', async () => {
    const client = mockClient(async () => ({
      data: null,
      error: { message: 'Transisi status kunjungan selesai -> dibatalkan tidak diizinkan.' },
    }));

    await expect(
      cancelTutorVisit({ visitId: 'v-3', cancelKind: 'siswa', idempotencyKey: 'cancel-3' }, client)
    ).rejects.toThrow(/tidak diizinkan/i);
  });

  it('fetchHonorSettings memetakan field baru dan memakai fallback DEFAULT_HONOR_SETTINGS bila kosong', async () => {
    const fallbackClient = mockClient(async () => ({ data: null, error: null }), null);
    expect(await fetchHonorSettings(fallbackClient)).toEqual(DEFAULT_HONOR_SETTINGS);

    const configuredClient = mockClient(async () => ({ data: null, error: null }), {
      cancel_full_hours: 3,
      cancel_partial_hours: 24,
      cancel_partial_pct: 60,
      grace_allowance_per_month: 2,
      min_session_minutes: 45,
      max_gps_accuracy_m: 80,
      cutover_at: '2026-12-01T00:00:00Z',
    });

    const settings = await fetchHonorSettings(configuredClient);
    expect(settings).toEqual({
      cancelFullHours: 3,
      cancelPartialHours: 24,
      cancelPartialPct: 60,
      graceAllowancePerMonth: 2,
      minSessionMinutes: 45,
      maxGpsAccuracyM: 80,
      cutoverAt: new Date('2026-12-01T00:00:00Z'),
    });
  });

  it('upsertHonorRate menormalisasi input dan memvalidasi zona serta nominal', async () => {
    const upsertSpy = vi.fn(async () => ({ error: null }));
    const client = {
      from: vi.fn(() => ({ upsert: upsertSpy })),
    } as unknown as SupabaseClient;

    await upsertHonorRate(
      { level: ' SD ', zone: ' Mertoyudan ', program: ' Reguler ', amount: 45000 },
      client
    );
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'sd',
        zone: 'Mertoyudan',
        program: 'reguler',
        amount: 45000,
      }),
      { onConflict: 'level,zone,program' }
    );

    await expect(
      upsertHonorRate({ level: 'sd', zone: '   ', program: 'reguler', amount: 40000 }, client)
    ).rejects.toThrow(/zona/i);

    await expect(
      upsertHonorRate({ level: 'sd', zone: 'Mertoyudan', program: 'reguler', amount: -100 }, client)
    ).rejects.toThrow(/bilangan bulat/i);

    await expect(
      upsertHonorRate({ level: 'sd', zone: 'Mertoyudan', program: 'reguler', amount: 40000.5 }, client)
    ).rejects.toThrow(/bilangan bulat/i);
  });

  it('deleteHonorRate menerjemahkan error 23503 menjadi pesan riwayat honor', async () => {
    const eqOk = vi.fn(async () => ({ error: null }));
    const okClient = {
      from: vi.fn(() => ({ delete: () => ({ eq: eqOk }) })),
    } as unknown as SupabaseClient;
    await expect(deleteHonorRate('r1', okClient)).resolves.toBeUndefined();
    expect(eqOk).toHaveBeenCalledWith('id', 'r1');

    const fkClient = {
      from: vi.fn(() => ({
        delete: () => ({ eq: async () => ({ error: { code: '23503', message: 'fk violation' } }) }),
      })),
    } as unknown as SupabaseClient;
    await expect(deleteHonorRate('r2', fkClient)).rejects.toThrow(/riwayat honor/i);
  });

  it('updateHonorSettings memvalidasi batas jam & persentase lalu upsert ke snake_case', async () => {
    const upsertSpy = vi.fn(async () => ({ error: null }));
    const client = {
      from: vi.fn(() => ({ upsert: upsertSpy })),
    } as unknown as SupabaseClient;

    await expect(
      updateHonorSettings({ ...DEFAULT_HONOR_SETTINGS, cancelFullHours: 30, cancelPartialHours: 24 }, client)
    ).rejects.toThrow(/lebih besar/i);

    await expect(
      updateHonorSettings({ ...DEFAULT_HONOR_SETTINGS, cancelPartialPct: 120 }, client)
    ).rejects.toThrow(/0 dan 100/i);

    const cutover = new Date('2026-12-01T00:00:00+07:00');
    await updateHonorSettings({ ...DEFAULT_HONOR_SETTINGS, minSessionMinutes: 40, cutoverAt: cutover }, client);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 1,
        cancel_full_hours: 2,
        cancel_partial_hours: 24,
        cancel_partial_pct: 50,
        grace_allowance_per_month: 1,
        min_session_minutes: 40,
        max_gps_accuracy_m: 100,
        cutover_at: cutover.toISOString(),
      }),
      { onConflict: 'id' }
    );

    await updateHonorSettings({ ...DEFAULT_HONOR_SETTINGS, cutoverAt: null }, client);
    expect(upsertSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ cutover_at: null }),
      { onConflict: 'id' }
    );
  });

  it('saveTutorAssignmentAtomic mengirim parameter lengkap dan melempar error asli bila RPC gagal', async () => {
    const okClient = mockClient(async () => ({ data: null, error: null }));
    await saveTutorAssignmentAtomic(
      {
        id: 'BF-01',
        studentId: 'BF-01',
        studentName: 'Kevin',
        tutorId: 'tutor-1',
        tutorName: 'Kak Anindya',
        district: 'Secang',
        level: 'SD',
        status: 'aktif',
        assignedAt: '2026-12-02T00:00:00Z',
      },
      undefined,
      okClient
    );
    expect(okClient.rpc).toHaveBeenCalledWith(
      'assign_tutor_atomic',
      expect.objectContaining({
        assignment: expect.objectContaining({
          studentId: 'BF-01',
          tutorId: 'tutor-1',
          tutorName: 'Kak Anindya',
        }),
        managed_student: null,
      })
    );

    const errClient = mockClient(async () => ({
      data: null,
      error: { message: 'violates foreign key constraint "tutor_assignments_tutor_id_fkey"' },
    }));
    await expect(
      saveTutorAssignmentAtomic(
        {
          id: 'BF-01',
          studentId: 'BF-01',
          studentName: 'Kevin',
          tutorName: 'Kak Anindya',
          district: 'Secang',
          level: 'SD',
          status: 'aktif',
          assignedAt: '2026-12-02T00:00:00Z',
        },
        undefined,
        errClient
      )
    ).rejects.toThrow(/tutor_assignments_tutor_id_fkey/i);
  });

  it('startTutorVisit memanggil RPC start_tutor_visit dan meneruskan error', async () => {
    const okClient = mockClient(async () => ({
      data: {
        visitId: 'v-start-1',
        status: 'berlangsung',
        checkinAt: '2026-12-02T15:00:00Z',
        tutorId: 'tutor-1',
      },
      error: null,
    }));

    const res = await startTutorVisit(
      'v-start-1',
      { studentName: 'Rayhan', tutorId: 'tutor-1' },
      okClient
    );
    expect(okClient.rpc).toHaveBeenCalledWith('start_tutor_visit', {
      p_visit_id: 'v-start-1',
      p_payload: { studentName: 'Rayhan', tutorId: 'tutor-1' },
    });
    expect(res.status).toBe('berlangsung');
    expect(res.checkinAt).toBe('2026-12-02T15:00:00Z');

    const errClient = mockClient(async () => ({
      data: null,
      error: { message: 'Akses ditolak: sesi kunjungan ini bukan milik tutor yang login.' },
    }));
    await expect(startTutorVisit('v-start-2', {}, errClient)).rejects.toThrow(/Akses ditolak/i);
  });
});
