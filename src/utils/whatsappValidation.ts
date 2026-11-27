import { checkWhatsappRegistered } from '../lib/supabase/registrationsRepo';

/**
 * Filter text to only allow numeric digits (0-9).
 */
export function cleanNumericOnly(value: string): string {
  if (!value) return '';
  return value.replace(/[^0-9]/g, '');
}

/**
 * Normalize an Indonesian mobile/WhatsApp phone number into a standard '08...' format.
 */
export function normalizeIndonesianPhone(phone: string): string {
  if (!phone) return '';
  let digits = cleanNumericOnly(phone);
  if (digits.startsWith('62')) {
    digits = '0' + digits.slice(2);
  } else if (digits.startsWith('8')) {
    digits = '0' + digits;
  }
  return digits;
}

/**
 * Compares two phone numbers to verify if they refer to the same WhatsApp number.
 */
export function isSamePhoneNumber(phoneA: string, phoneB: string): boolean {
  const normA = normalizeIndonesianPhone(phoneA);
  const normB = normalizeIndonesianPhone(phoneB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 9 && normB.length >= 9) {
    if (normA.endsWith(normB) || normB.endsWith(normA)) {
      return true;
    }
  }
  return false;
}

/**
 * Validates the format of an Indonesian WhatsApp number.
 */
export function validateIndonesianWhatsappFormat(phone: string): {
  isValid: boolean;
  error?: string;
} {
  const digits = cleanNumericOnly(phone);

  if (!digits) {
    return { isValid: false, error: 'Nomor WhatsApp wajib diisi.' };
  }

  const normalized = normalizeIndonesianPhone(phone);
  if (!normalized.startsWith('08')) {
    return {
      isValid: false,
      error: 'Nomor WhatsApp tidak valid. Format harus diawali 08 (contoh: 081234567890).',
    };
  }

  if (digits.length < 10) {
    return {
      isValid: false,
      error: `Nomor WhatsApp terlalu pendek (${digits.length} digit). Minimal 10 digit angka.`,
    };
  }

  if (digits.length > 15) {
    return {
      isValid: false,
      error: `Nomor WhatsApp terlalu panjang (${digits.length} digit). Maksimal 15 digit angka.`,
    };
  }

  return { isValid: true };
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  studentName?: string;
  studentId?: string;
  source?: 'database' | 'system';
}

/**
 * Checks whether a given WhatsApp number is already registered via zero-PII Supabase RPC.
 */
export async function checkStudentWhatsappDuplicate(
  phone: string
): Promise<DuplicateCheckResult> {
  const normalizedInput = normalizeIndonesianPhone(phone);
  if (!normalizedInput || normalizedInput.length < 9) {
    return { isDuplicate: false };
  }

  try {
    const result = await checkWhatsappRegistered(normalizedInput);
    if (result.isDuplicate) {
      return {
        isDuplicate: true,
        source: 'database',
      };
    }
  } catch (error) {
    console.warn('Could not check WhatsApp registration via Supabase RPC:', error);
  }

  return { isDuplicate: false };
}
