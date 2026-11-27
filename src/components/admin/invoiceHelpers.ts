import { sanitizeWhatsAppText } from '../../utils/textEncoding';
import type { InvoiceRecord } from '../../types/database';

export type AdminInvoiceItem = InvoiceRecord;

export interface ComputedInvoiceStatus {
  displayStatus: string;
  isPaid: boolean;
  isOverdue: boolean;
  isDueToday: boolean;
  daysLate: number;
  daysRemaining: number;
  dueDate: Date;
  issueDate: Date;
}

export function getAdminMonogram(name: string): string {
  if (!name) return 'SA';
  const clean = name.replace(/^(Ibu|Bpk|Bapak|Kak|dr|Drs|Ir)\.?\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || 'SA';
}

export function parseMeetingDates(raw: string): number[] {
  return raw
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !isNaN(n) && n >= 1 && n <= 31);
}

/**
 * Mengurai tanggal terbit invoice berdasarkan createdAt, format date, atau nomor invoice.
 */
export function parseInvoiceIssueDate(inv: AdminInvoiceItem): Date {
  if (inv.createdAt) {
    const d = new Date(inv.createdAt);
    if (!isNaN(d.getTime())) return d;
  }

  const dateStr = (inv.date || '').trim();
  if (/hari ini/i.test(dateStr)) {
    return new Date();
  }

  const monthMap: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    mei: 4,
    may: 4,
    jun: 5,
    jul: 6,
    ags: 7,
    agu: 7,
    aug: 7,
    sep: 8,
    okt: 9,
    oct: 9,
    nov: 10,
    des: 11,
    dec: 11,
  };

  const matchDmy = dateStr.match(/^(\d{1,2})\s+([a-zA-Z]{3,})\s+(\d{4})/);
  if (matchDmy) {
    const day = parseInt(matchDmy[1], 10);
    const monKey = matchDmy[2].toLowerCase().slice(0, 3);
    const month = monthMap[monKey] ?? 8;
    const year = parseInt(matchDmy[3], 10);
    return new Date(year, month, day);
  }

  const matchIso = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchIso) {
    return new Date(
      parseInt(matchIso[1], 10),
      parseInt(matchIso[2], 10) - 1,
      parseInt(matchIso[3], 10)
    );
  }

  const matchInv = inv.inv.match(/(\d{4})-(\d{2})/);
  if (matchInv) {
    return new Date(parseInt(matchInv[1], 10), parseInt(matchInv[2], 10) - 1, 20);
  }

  return new Date();
}

/**
 * Format tanggal Indonesia singkat (contoh: 23 Sep 2026)
 */
export function formatIndoDate(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Menghitung status invoice secara dinamis berdasarkan tanggal hari berjalan dan batas jatuh tempo (3 hari).
 */
export function calculateInvoiceDynamicStatus(inv: AdminInvoiceItem): ComputedInvoiceStatus {
  const issueDate = parseInvoiceIssueDate(inv);
  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + 3);

  const isPaid = inv.status === 'LUNAS';
  if (isPaid) {
    return {
      displayStatus: 'LUNAS',
      isPaid: true,
      isOverdue: false,
      isDueToday: false,
      daysLate: 0,
      daysRemaining: 0,
      dueDate,
      issueDate,
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dueMidnight = new Date(dueDate);
  dueMidnight.setHours(0, 0, 0, 0);

  const diffMs = today.getTime() - dueMidnight.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return {
      displayStatus: `TERLAMBAT (H+${diffDays})`,
      isPaid: false,
      isOverdue: true,
      isDueToday: false,
      daysLate: diffDays,
      daysRemaining: 0,
      dueDate,
      issueDate,
    };
  } else if (diffDays === 0) {
    return {
      displayStatus: 'PENDING (Jatuh Tempo Hari Ini)',
      isPaid: false,
      isOverdue: false,
      isDueToday: true,
      daysLate: 0,
      daysRemaining: 0,
      dueDate,
      issueDate,
    };
  }

  const sisa = Math.abs(diffDays);
  return {
    displayStatus: `PENDING (Sisa ${sisa} Hari)`,
    isPaid: false,
    isOverdue: false,
    isDueToday: false,
    daysLate: 0,
    daysRemaining: sisa,
    dueDate,
    issueDate,
  };
}

export function buildInvoiceWhatsappUrl(inv: AdminInvoiceItem): string {
  const cleanPhone = (inv.whatsapp || '085173230198').replace(/[^0-9]/g, '');
  const phoneTarget = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;

  let text = '';
  if (inv.packageType === 'non_paket') {
    text =
      `Halo Bapak/Ibu ${inv.parent}, kami dari Lembaga Bimbel Privat Bright Future Magelang menginformasikan tagihan bimbingan belajar:\n\n` +
      `• *No. Invoice:* ${inv.inv}\n` +
      `• *Siswa:* ${inv.studentName || inv.parent}\n` +
      `• *Paket Belajar:* Non Paket (Sesi Fleksibel)\n` +
      `• *Periode Bulan:* ${inv.periodMonth || 'September 2026'}\n` +
      `• *Tanggal Pertemuan (${inv.totalMeetings || inv.meetingDates?.length || 0} sesi):*\n` +
      `Tanggal: ${inv.meetingDatesRaw || inv.meetingDates?.join(', ') || '-'}\n` +
      `• *Biaya per Pertemuan:* Rp ${(inv.costPerMeeting || 0).toLocaleString('id-ID')}\n` +
      `• *Total Tagihan:* Rp ${inv.amount.toLocaleString('id-ID')}\n` +
      `• *Kanal Bayar:* ${inv.channel}\n` +
      `• *Status:* ${inv.status}\n\n` +
      `Pembayaran dapat ditransfer via Midtrans (QRIS/Virtual Account). Bukti pembayaran otomatis terverifikasi di sistem kami. Terima kasih!`;
  } else {
    text =
      `Halo Bapak/Ibu ${inv.parent}, kami dari Lembaga Bimbel Privat Bright Future Magelang menginformasikan tagihan bimbingan belajar:\n\n` +
      `• *No. Invoice:* ${inv.inv}\n` +
      `• *Siswa:* ${inv.studentName || inv.parent}\n` +
      `• *Paket:* ${inv.package}\n` +
      `• *Total Tagihan:* Rp ${inv.amount.toLocaleString('id-ID')}\n` +
      `• *Kanal Bayar:* ${inv.channel}\n` +
      `• *Status:* ${inv.status}\n\n` +
      `Pembayaran dapat ditransfer via Midtrans (QRIS/Virtual Account). Terima kasih!`;
  }

  return `https://wa.me/${phoneTarget}?text=${encodeURIComponent(sanitizeWhatsAppText(text))}`;
}

export function detectDistrictFromAddress(address?: string): string {
  const addr = (address || '').toLowerCase();
  if (addr.includes('secang')) return 'Secang';
  if (addr.includes('mertoyudan')) return 'Mertoyudan';
  if (addr.includes('muntilan')) return 'Muntilan';
  if (addr.includes('borobudur')) return 'Borobudur';
  if (addr.includes('mungkid')) return 'Mungkid';
  if (addr.includes('tegalrejo')) return 'Tegalrejo';
  if (addr.includes('salaman')) return 'Salaman';
  if (addr.includes('grabag')) return 'Grabag';
  if (addr.includes('tempuran')) return 'Tempuran';
  if (addr.includes('sawangan')) return 'Sawangan';
  return 'Magelang';
}
