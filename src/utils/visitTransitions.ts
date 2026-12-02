export const VISIT_STATUSES = [
  'antre', 'berikutnya', 'berlangsung', 'selesai',
  'dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif', 'tidak_terkonfirmasi',
] as const;

export type VisitStatus = (typeof VISIT_STATUSES)[number];

const CANCELS: VisitStatus[] = ['dibatalkan', 'dibatalkan_tutor', 'dibatalkan_administratif'];

const ALLOWED: Record<VisitStatus, VisitStatus[]> = {
  antre: ['berikutnya', ...CANCELS, 'tidak_terkonfirmasi'],
  berikutnya: ['berlangsung', ...CANCELS, 'tidak_terkonfirmasi'],
  berlangsung: ['selesai', 'dibatalkan_tutor', 'dibatalkan_administratif'],
  tidak_terkonfirmasi: ['selesai', 'dibatalkan_administratif'],
  selesai: [],
  dibatalkan: [],
  dibatalkan_tutor: [],
  dibatalkan_administratif: [],
};

export function canTransition(from: VisitStatus, to: VisitStatus): boolean {
  return ALLOWED[from].includes(to);
}

export function assertTransition(from: VisitStatus, to: VisitStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Status kunjungan tidak dapat diubah dari "${from}" ke "${to}". Status sudah berubah, muat ulang.`);
  }
}
