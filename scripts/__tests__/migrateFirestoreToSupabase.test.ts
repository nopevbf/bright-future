import { describe, it, expect } from 'vitest';
import {
  unwrapFirestoreValue,
  unwrapFirestoreDocument,
  parseCliFlags,
  transformPortalAccountForMigration,
  transformFirestoreDocForTable,
} from '../migrateFirestoreToSupabase';

describe('Firestore -> Supabase Migration Script Pure Logic (TDD & SQA-ISTQB)', () => {
  it('TC-MIG-001: unwraps nested Firestore REST API field types accurately', () => {
    const rawDoc = {
      name: 'projects/jokikampus/databases/db/documents/registrations/BF-001',
      fields: {
        studentId: { stringValue: 'BF-001' },
        studentName: { stringValue: 'Naufal Al-Ghifari' },
        totalAmount: { integerValue: '280000' },
        rating: { doubleValue: 4.9 },
        hasSiblingDiscount: { booleanValue: true },
        notes: { nullValue: null },
        selectedSchedule: {
          arrayValue: {
            values: [{ stringValue: 'Senin 15:30' }, { stringValue: 'Rabu 15:30' }],
          },
        },
        customProfile: {
          mapValue: {
            fields: {
              dream: { stringValue: 'Dokter' },
            },
          },
        },
      },
    };

    const unwrapped = unwrapFirestoreDocument(rawDoc);
    expect(unwrapped._docId).toBe('BF-001');
    expect(unwrapped.studentName).toBe('Naufal Al-Ghifari');
    expect(unwrapped.totalAmount).toBe(280000);
    expect(unwrapped.rating).toBe(4.9);
    expect(unwrapped.hasSiblingDiscount).toBe(true);
    expect(unwrapped.notes).toBeNull();
    expect(unwrapped.selectedSchedule).toEqual(['Senin 15:30', 'Rabu 15:30']);
    expect(unwrapped.customProfile).toEqual({ dream: 'Dokter' });
  });

  it('TC-MIG-002: unwrapFirestoreValue handles missing or empty array/map gracefully', () => {
    expect(unwrapFirestoreValue({ arrayValue: {} })).toEqual([]);
    expect(unwrapFirestoreValue({ mapValue: {} })).toEqual({});
    expect(unwrapFirestoreValue({})).toBeNull();
  });

  it('TC-MIG-003: parseCliFlags defaults to dryRun=true unless --execute is passed', () => {
    expect(parseCliFlags([]).dryRun).toBe(true);
    expect(parseCliFlags(['--limit=10']).dryRun).toBe(true);
    expect(parseCliFlags(['--execute']).dryRun).toBe(false);
  });

  it('TC-MIG-004 (Rule 2): transforms multi-role accounts with unique loginEmail and flags <6 char passwords', () => {
    const tutorAcc = transformPortalAccountForMigration({
      role: 'tutor',
      identifier: '081234567890',
      name: 'Kak Anindya',
      password: '123',
      whatsapp: '081234567890',
    });

    const parentAcc = transformPortalAccountForMigration({
      role: 'orang_tua',
      identifier: '081234567890',
      name: 'Ibu Anindya',
      password: 'password123',
      whatsapp: '081234567890',
    });

    expect(tutorAcc.loginEmail).not.toBe(parentAcc.loginEmail);
    expect(tutorAcc.loginEmail).toContain('tutor.');
    expect(parentAcc.loginEmail).toContain('orang_tua.');
    expect(tutorAcc.needsPasswordReset).toBe(true);
    expect(tutorAcc.authPassword.length).toBeGreaterThanOrEqual(6);
    expect(parentAcc.needsPasswordReset).toBe(false);
    expect(parentAcc.authPassword).toBe('password123');
  });

  it('TC-MIG-005: maps Firestore registration & invoice documents to Supabase snake_case rows', () => {
    const regRow = transformFirestoreDocForTable('registrations', {
      _docId: 'BF-2026-1',
      studentId: 'BF-2026-1',
      studentName: 'Kevin Pratama',
      level: 'sd',
      parentName: 'Ibu Deasy',
      whatsapp: '085173230198',
      homeAddress: 'Secang',
      selectedSchedule: ['Senin 15:30'],
      totalSessions: 8,
      totalAmount: 280000,
      paymentStatus: 'verified',
      createdAt: '2026-09-20T08:00:00.000Z',
    });

    expect(regRow.student_id).toBe('BF-2026-1');
    expect(regRow.whatsapp_normalized).toBe('6285173230198');
    expect(regRow.payment_status).toBe('verified');

    const invRow = transformFirestoreDocForTable('invoices', {
      _docId: 'BF-INV-001',
      inv: 'BF-INV-001',
      parent: 'Ibu Deasy',
      studentName: 'Kevin Pratama',
      packageType: 'paket',
      package: 'Paket 8 Sesi SD',
      channel: 'QRIS',
      amount: 280000,
      status: 'LUNAS',
      date: '20 Sep 2026',
    });

    expect(invRow.inv).toBe('BF-INV-001');
    expect(invRow.status).toBe('LUNAS');

    const assignRow = transformFirestoreDocForTable('tutor_assignments', {
      _docId: 'BF-2026-1',
      studentId: 'BF-2026-1',
      studentName: 'Kevin Pratama',
      tutorName: 'Kak Anindya, S.Pd.',
      district: 'Secang',
      level: 'SD',
      status: 'aktif',
    });

    expect(assignRow.student_id).toBe('BF-2026-1');
    expect(assignRow.assignment_id).toBe('BF-2026-1');
    expect(assignRow.id).toBeUndefined();
  });
});
