import { describe, it, expect, vi } from 'vitest';
import { createPublicRegistration, checkWhatsappRegistered } from '../registrationsRepo';
import { getPublicCheckoutStatus } from '../invoicesRepo';
import { saveTutorAssignmentAtomic } from '../tutorsRepo';
import { completeTutorVisit } from '../visitsRepo';
import { uploadMaterialFile, createLearningMaterial } from '../materialsRepo';
import { saveMaintenanceStatus } from '../settingsRepo';

describe('Supabase Repositories (TDD + 3 Security/Reliability Rules)', () => {
  it('Rule 1: createPublicRegistration returns scoped checkoutToken via atomic RPC', async () => {
    const mockClient = {
      rpc: vi.fn(async () => ({
        data: {
          studentId: 'BF-2026-11-001',
          invoiceNumber: 'INV-2026-11-001',
          checkoutToken: 'tok_abc123',
          expiresAt: '2026-11-28T16:00:00Z',
        },
        error: null,
      })),
    } as any;

    const result = await createPublicRegistration(
      {
        studentId: 'BF-2026-11-001',
        invoiceNumber: 'INV-2026-11-001',
        studentName: 'Budi Santoso',
        level: 'sd',
        parentName: 'Ibu Sari',
        whatsapp: '081234567890',
        homeAddress: 'Jl. Pahlawan No. 10 Magelang',
        selectedSchedule: ['Senin 15:30'],
        submittedAt: '2026-11-27T16:00:00Z',
        totalAmount: 480000,
      },
      mockClient
    );

    expect(mockClient.rpc).toHaveBeenCalledWith('create_public_registration', expect.any(Object));
    expect(result.checkoutToken).toBe('tok_abc123');
    expect(result.invoiceNumber).toBe('INV-2026-11-001');
  });

  it('Rule 1: getPublicCheckoutStatus uses scoped token RPC and returns authorized:false when token missing', async () => {
    const mockClient = { rpc: vi.fn() } as any;
    const emptyRes = await getPublicCheckoutStatus('INV-1', '', mockClient);
    expect(emptyRes.authorized).toBe(false);
    expect(mockClient.rpc).not.toHaveBeenCalled();

    mockClient.rpc.mockResolvedValueOnce({
      data: { authorized: true, invoiceStatus: 'LUNAS', paymentStatus: 'paid', isPaid: true },
      error: null,
    });
    const validRes = await getPublicCheckoutStatus('INV-1', 'tok_abc123', mockClient);
    expect(validRes.authorized).toBe(true);
    expect(validRes.isPaid).toBe(true);
  });

  it('checkWhatsappRegistered queries zero-PII RPC instead of scanning table', async () => {
    const mockClient = {
      rpc: vi.fn(async () => ({ data: { isDuplicate: true }, error: null })),
    } as any;

    const res = await checkWhatsappRegistered('+62 812-3456-7890', mockClient);
    expect(mockClient.rpc).toHaveBeenCalledWith('check_whatsapp_registered', {
      p_phone: '+62 812-3456-7890',
    });
    expect(res).toEqual({ isDuplicate: true });
  });

  it('saveTutorAssignmentAtomic executes assign_tutor_atomic RPC atomically', async () => {
    const mockClient = {
      rpc: vi.fn(async () => ({ error: null })),
    } as any;

    await saveTutorAssignmentAtomic(
      {
        id: 'BF-01',
        studentId: 'BF-01',
        studentName: 'Kevin',
        tutorId: 'tutor-anindya',
        tutorName: 'Kak Anindya, S.Pd.',
        district: 'Secang',
        level: 'SD UMUM',
        status: 'aktif',
        assignedAt: '2026-11-27T10:00:00Z',
      },
      undefined,
      mockClient
    );

    expect(mockClient.rpc).toHaveBeenCalledWith('assign_tutor_atomic', expect.any(Object));
  });

  it('Rule 3: completeTutorVisit calls idempotent RPC with explicit idempotency key', async () => {
    const mockClient = {
      rpc: vi.fn(async () => ({
        data: { visitId: 'visit-01', alreadyProcessed: false, sessionIncremented: true },
        error: null,
      })),
    } as any;

    const res = await completeTutorVisit(
      'visit-01',
      'idem-visit-01-123',
      { studentId: 'BF-01', score: 90, notes: 'Bagus' },
      mockClient
    );

    expect(mockClient.rpc).toHaveBeenCalledWith('complete_tutor_visit', {
      p_visit_id: 'visit-01',
      p_idempotency_key: 'idem-visit-01-123',
      p_payload: { studentId: 'BF-01', score: 90, notes: 'Bagus' },
    });
    expect(res.sessionIncremented).toBe(true);
  });

  it('materialsRepo enforces 10MB file limit and supports both Supabase Storage & Google Drive links', async () => {
    const mockClient = {
      storage: {
        from: vi.fn(() => ({
          upload: vi.fn(async () => ({ data: { path: 'tutor/u1/modul.pdf' }, error: null })),
        })),
      },
      from: vi.fn(() => ({
        insert: vi.fn(async () => ({ error: null })),
      })),
    } as any;

    const oversizedFile = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.pdf', {
      type: 'application/pdf',
    });
    await expect(uploadMaterialFile(oversizedFile, 'u1', mockClient)).rejects.toThrow(/10 MB/);

    const validFile = new File(['hello'], 'modul.pdf', { type: 'application/pdf' });
    const uploaded = await uploadMaterialFile(validFile, 'u1', mockClient);
    expect(uploaded.storagePath).toContain('tutor/u1/');

    const created = await createLearningMaterial(
      {
        type: 'modul',
        title: 'Modul Pecahan',
        level: 'SD 5',
        subject: 'Matematika',
        description: 'Materi inti',
        uploadedBy: 'Kak Anindya',
        uploaderUserId: 'u1',
        uploaderRole: 'tutor',
        driveUrl: 'https://drive.google.com/drive/folders/abc',
      },
      mockClient
    );
    expect(created.status).toBe('menunggu_review');
    expect(created.driveUrl).toBe('https://drive.google.com/drive/folders/abc');
  });

  it('settingsRepo saves maintenance status to system_settings without throwing on success', async () => {
    const upsertMock = vi.fn(async () => ({ error: null }));
    const mockClient = {
      from: vi.fn(() => ({
        upsert: upsertMock,
      })),
    } as any;

    await saveMaintenanceStatus(true, 7, 'Upgrade Supabase', mockClient);
    expect(mockClient.from).toHaveBeenCalledWith('system_settings');
    expect(upsertMock).toHaveBeenCalled();
  });
});
