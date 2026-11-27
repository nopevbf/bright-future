export interface ManagedStudent {
  id: string;
  studentName: string;
  level: string;
  grade: string;
  schoolOrigin: string;
  parentName: string;
  parentRelation: 'Ibu' | 'Ayah' | 'Wali';
  whatsapp: string;
  address: string;
  district: string;
  tutorId?: string;
  tutorName: string;
  subjects: string[];
  packageSessions: number;
  completedSessions: number;
  status: 'aktif' | 'perlu_perpanjang' | 'cuti';
  joinDate: string;
  lastEvaluationScore?: number;
  notes?: string;
}

export const MAGELANG_DISTRICTS = [
  'Semua Wilayah Magelang',
  'Secang',
  'Mertoyudan',
  'Muntilan',
  'Mungkid',
  'Borobudur',
  'Tegalrejo',
  'Salaman',
  'Grabag',
  'Tempuran',
  'Sawangan',
];
