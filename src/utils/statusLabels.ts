export const ALL_STATUSES = [
  'dijadwalkan', 'berjalan', 'selesai', 'dibatalkan',
  'dibatalkan_tutor', 'dibatalkan_administratif', 'tidak_terkonfirmasi',
  'pending', 'approved', 'rejected', 'paid',
  'needs_rate', 'perlu_verifikasi', 'legacy',
] as const;

export type Status = (typeof ALL_STATUSES)[number];

export interface StatusLabel {
  text: string;
  reason: string;
  action: string;
}

export const STATUS_LABELS: Record<Status, StatusLabel> = {
  dijadwalkan: { text: 'Dijadwalkan', reason: 'Kunjungan sudah terjadwal.', action: 'Tidak ada tindakan.' },
  berjalan: { text: 'Sedang berlangsung', reason: 'Tutor sudah check-in.', action: 'Tutor melakukan check-out setelah sesi selesai.' },
  selesai: { text: 'Selesai', reason: 'Check-in dan check-out tercatat.', action: 'Honor diproses otomatis.' },
  dibatalkan: { text: 'Dibatalkan siswa', reason: 'Siswa atau orang tua membatalkan sesi.', action: 'Lihat rincian honor dan sesi pada aturan pembatalan.' },
  dibatalkan_tutor: { text: 'Dibatalkan tutor', reason: 'Tutor tidak dapat hadir.', action: 'Admin menjadwalkan ulang. Sesi siswa tidak berkurang.' },
  dibatalkan_administratif: { text: 'Dibatalkan admin', reason: 'Libur atau kejadian khusus.', action: 'Admin menjadwalkan ulang. Sesi siswa aman.' },
  tidak_terkonfirmasi: { text: 'Belum terkonfirmasi', reason: 'Jadwal lewat tanpa check-in atau pembatalan.', action: 'Ajukan kunjungan manual atau hubungi admin.' },
  pending: { text: 'Menunggu persetujuan', reason: 'Admin belum meninjau honor ini.', action: 'Tidak perlu berbuat apa-apa.' },
  approved: { text: 'Disetujui', reason: 'Admin sudah menyetujui honor.', action: 'Menunggu pembayaran bulanan.' },
  rejected: { text: 'Ditolak', reason: 'Admin menolak honor ini.', action: 'Hubungi admin untuk alasan lengkapnya.' },
  paid: { text: 'Sudah dibayar', reason: 'Admin menandai honor sudah ditransfer.', action: 'Unduh slip honor bila perlu.' },
  needs_rate: { text: 'Tarif belum tersedia', reason: 'Kombinasi jenjang, zona, dan program belum punya tarif.', action: 'Admin melengkapi tarif. Anda tidak perlu berbuat apa-apa.' },
  perlu_verifikasi: { text: 'Lokasi perlu diverifikasi', reason: 'Akurasi GPS kurang baik.', action: 'Ajukan kunjungan manual.' },
  legacy: { text: 'Data lama', reason: 'Terjadi sebelum sistem honor baru berlaku.', action: 'Honor dibayar dengan cara lama.' },
};
