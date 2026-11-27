import crypto from 'node:crypto';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { AuthRole } from '../src/types/database';

export const DEFAULT_FIREBASE_PROJECT_ID = 'jokikampus';
export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-prdlaunchpad-4d4c77d8-f0ad-42c7-b5cb-a53ce7429255';

export interface MigrationCliFlags {
  dryRun: boolean;
  limit?: number;
}

export function parseCliFlags(argv: string[]): MigrationCliFlags {
  const execute = argv.includes('--execute');
  const limitArg = argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : undefined;
  return {
    dryRun: !execute,
    limit: limit && !isNaN(limit) ? limit : undefined,
  };
}

export function normalizeWhatsapp(phone?: string | null): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function unwrapFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return String(val.stringValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const values = val.arrayValue?.values;
    return Array.isArray(values) ? values.map(unwrapFirestoreValue) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = unwrapFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function unwrapFirestoreDocument(doc: { name?: string; fields?: Record<string, any> }): Record<string, any> {
  const docId = doc.name ? doc.name.split('/').pop() || '' : '';
  const out: Record<string, any> = { _docId: docId };
  const fields = doc.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = unwrapFirestoreValue(v);
  }
  return out;
}

export function buildDeterministicLoginEmail(role: AuthRole, identifier: string): string {
  const clean = (identifier || '').trim().toLowerCase();
  if (role === 'admin' && clean.includes('@')) {
    return clean;
  }
  const slugSource =
    /^[0-9+\-\s()]+$/.test(clean) && !/[a-z]/i.test(clean)
      ? normalizeWhatsapp(clean)
      : clean.replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `${role}.${slugSource || 'user'}@portal.brightfuture.local`;
}

export interface TransformedPortalAccount {
  role: AuthRole;
  subRole?: string;
  identifier: string;
  loginEmail: string;
  name: string;
  whatsappNormalized: string;
  whatsapp?: string;
  summary: string;
  studentId?: string;
  tutorId?: string;
  authPassword: string;
  needsPasswordReset: boolean;
  status: 'active' | 'revoked' | 'inactive';
}

export function transformPortalAccountForMigration(doc: Record<string, any>): TransformedPortalAccount {
  const rawRole = String(doc.role || 'siswa').toLowerCase();
  const role: AuthRole =
    rawRole === 'tutor' || rawRole === 'siswa' || rawRole === 'orang_tua' ? rawRole : 'admin';
  const subRole =
    rawRole === 'super_admin' || rawRole === 'finance' || rawRole === 'academic'
      ? rawRole
      : undefined;
  const identifier = String(doc.identifier || doc.email || doc.studentId || doc._docId || '').trim();
  const rawPassword = String(doc.password || '');
  const needsPasswordReset = rawPassword.length < 6;
  const authPassword = needsPasswordReset
    ? `BfReset#${crypto.randomBytes(6).toString('hex')}`
    : rawPassword;

  return {
    role,
    subRole,
    identifier,
    loginEmail: buildDeterministicLoginEmail(role, identifier),
    name: String(doc.name || 'Pengguna Bright Future'),
    whatsapp: doc.whatsapp ? String(doc.whatsapp) : undefined,
    whatsappNormalized: normalizeWhatsapp(doc.whatsapp || identifier),
    summary: String(doc.summary || ''),
    studentId: doc.studentId ? String(doc.studentId) : undefined,
    tutorId: doc.tutorId ? String(doc.tutorId) : undefined,
    authPassword,
    needsPasswordReset,
    status: doc.status === 'revoked' ? 'revoked' : 'active',
  };
}

export function transformFirestoreDocForTable(
  collection: string,
  doc: Record<string, any>
): Record<string, any> {
  switch (collection) {
    case 'registrations':
      return {
        student_id: doc.studentId || doc._docId,
        student_name: doc.studentName || '',
        level: String(doc.level || 'sd').toLowerCase(),
        parent_name: doc.parentName || '',
        whatsapp: doc.whatsapp || '',
        whatsapp_normalized: normalizeWhatsapp(doc.whatsapp),
        home_address: doc.homeAddress || '',
        address_notes: doc.addressNotes || null,
        selected_schedule: Array.isArray(doc.selectedSchedule) ? doc.selectedSchedule : [],
        special_notes: doc.specialNotes || null,
        has_sibling_discount: Boolean(doc.hasSiblingDiscount),
        total_sessions: Number(doc.totalSessions) || 8,
        total_amount: Number(doc.totalAmount) || 0,
        applied_discount: Number(doc.appliedDiscount) || 0,
        invoice_number: doc.invoiceNumber || '',
        payment_method: doc.paymentMethod || 'midtrans',
        payment_status: doc.paymentStatus || 'pending',
        assigned_tutor_id: doc.assignedTutorId || null,
        assigned_tutor: doc.assignedTutor || null,
        assigned_at: doc.assignedAt || null,
        created_at: doc.createdAt || doc.submittedAt || new Date().toISOString(),
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    case 'invoices':
      return {
        inv: doc.inv || doc._docId,
        student_id: doc.studentId || null,
        parent: doc.parent || doc.parentName || '',
        student_name: doc.studentName || null,
        package_type: doc.packageType === 'non_paket' ? 'non_paket' : 'paket',
        package_name: doc.package || 'Paket Belajar',
        channel: doc.channel || 'Midtrans',
        amount: Number(doc.amount) || 0,
        status: doc.status || 'PENDING',
        invoice_date: doc.date || '',
        period_month: doc.periodMonth || null,
        meeting_dates: Array.isArray(doc.meetingDates) ? doc.meetingDates : null,
        meeting_dates_raw: doc.meetingDatesRaw || null,
        cost_per_meeting: doc.costPerMeeting !== undefined ? Number(doc.costPerMeeting) : null,
        total_meetings: doc.totalMeetings !== undefined ? Number(doc.totalMeetings) : null,
        whatsapp: doc.whatsapp || null,
        whatsapp_normalized: normalizeWhatsapp(doc.whatsapp),
        paid_at: doc.paidAt || null,
        created_at: doc.createdAt || new Date().toISOString(),
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    case 'managed_students':
      return {
        id: doc.id || doc._docId,
        student_name: doc.studentName || '',
        level: doc.level || 'SD UMUM',
        grade: doc.grade || 'SD',
        school_origin: doc.schoolOrigin || 'Kab. Magelang',
        parent_name: doc.parentName || '',
        parent_relation: doc.parentRelation || 'Ibu',
        whatsapp: doc.whatsapp || '',
        whatsapp_normalized: normalizeWhatsapp(doc.whatsapp),
        address: doc.address || '',
        district: doc.district || 'Magelang',
        tutor_id: doc.tutorId || null,
        tutor_name: doc.tutorName || 'Belum Ditugaskan',
        subjects: Array.isArray(doc.subjects) ? doc.subjects : [],
        package_sessions: Number(doc.packageSessions) || 8,
        completed_sessions: Number(doc.completedSessions) || 0,
        status: doc.status || 'aktif',
        join_date: doc.joinDate || new Date().toISOString().split('T')[0],
        last_evaluation_score: doc.lastEvaluationScore ?? null,
        notes: doc.notes || null,
        custom_profile: doc.customProfile || {},
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    case 'active_tutors':
      return {
        id: doc.id || doc._docId,
        name: doc.name || '',
        univ: doc.univ || '',
        spec: doc.spec || '',
        load: doc.load || null,
        status: doc.status || 'Tersedia',
        rating: Number(doc.rating) || 5.0,
        district: doc.district || null,
        phone: doc.phone || doc.whatsapp || null,
        email: doc.email || null,
      };
    case 'tutor_registrations':
      return {
        id: doc.id || doc._docId,
        full_name: doc.fullName || '',
        whatsapp: doc.whatsapp || '',
        whatsapp_normalized: normalizeWhatsapp(doc.whatsapp),
        education: doc.education || '',
        subjects: doc.subjects || '',
        district: doc.district || '',
        experience_notes: doc.experienceNotes || '',
        status: doc.status || 'pending_review',
        admin_notes: doc.adminNotes || null,
        created_at: doc.createdAt || doc.submittedAt || new Date().toISOString(),
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    case 'tutor_assignments':
      return {
        assignment_id: doc.id || doc.assignmentId || doc.studentId || doc._docId,
        student_id: doc.studentId || doc._docId,
        student_name: doc.studentName || '',
        tutor_id: doc.tutorId || null,
        tutor_name: doc.tutorName || '',
        tutor_phone: doc.tutorPhone || null,
        district: doc.district || '',
        level: doc.level || '',
        grade: doc.grade || null,
        address: doc.address || null,
        parent_name: doc.parentName || null,
        whatsapp: doc.whatsapp || null,
        whatsapp_normalized: normalizeWhatsapp(doc.whatsapp),
        subjects: Array.isArray(doc.subjects) ? doc.subjects : [],
        schedule: Array.isArray(doc.schedule) ? doc.schedule : [],
        match_score: doc.matchScore ?? null,
        status: doc.status || 'aktif',
        assigned_at: doc.assignedAt || new Date().toISOString(),
        notes: doc.notes || null,
      };
    case 'tutor_visits':
      return {
        id: doc.id || doc._docId,
        student_id: doc.studentId || null,
        student_name: doc.studentName || '',
        level: doc.level || '',
        visit_time: doc.time || '',
        status: doc.status || 'antre',
        address: doc.address || '',
        subject: doc.subject || '',
        score: doc.score ?? null,
        focus_rating: doc.focusRating ?? null,
        independence_rating: doc.independenceRating ?? null,
        notes: doc.notes || null,
        parent_wa: doc.parentWa || null,
        parent_wa_normalized: normalizeWhatsapp(doc.parentWa),
        parent_name: doc.parentName || null,
        duration_minutes: doc.durationMinutes ?? 70,
        elapsed_minutes: doc.elapsedMinutes ?? 0,
        is_sent_to_parent: Boolean(doc.isSentToParent),
        tutor_id: doc.tutorId || null,
        tutor_name: doc.tutorName || null,
        has_photo: Boolean(doc.hasPhoto),
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    case 'learning_materials': {
      const rawStatus = String(doc.status || 'menunggu_review').toLowerCase();
      const status =
        rawStatus === 'published' || rawStatus === 'disetujui'
          ? 'disetujui'
          : rawStatus === 'rejected' || rawStatus === 'ditolak'
          ? 'ditolak'
          : 'menunggu_review';
      return {
        id: doc.id || doc._docId,
        type: doc.type || 'modul',
        title: doc.title || '',
        level: doc.level || '',
        subject: doc.subject || '',
        category: doc.category || null,
        description: doc.description || '',
        curriculum: doc.curriculum || null,
        uploaded_by: doc.uploadedBy || 'Admin',
        uploader_role: doc.uploaderRole === 'admin' ? 'admin' : 'tutor',
        status,
        rejection_reason: doc.rejectionReason || null,
        drive_url: doc.driveUrl || doc.fileUrl || null,
        file_url: doc.fileUrl || null,
        file_name: doc.fileName || null,
        file_size: doc.fileSize || null,
        reviewed_by: doc.reviewedBy || null,
        reviewed_at: doc.reviewedAt || null,
        created_at: doc.createdAt || new Date().toISOString(),
        updated_at: doc.updatedAt || new Date().toISOString(),
      };
    }
    default:
      return doc;
  }
}

async function getGoogleAccessToken(sa: { client_email: string; private_key: string }): Promise<string> {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(sa.private_key, 'base64url');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${signature}`,
    }),
  });
  const json: any = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(`OAuth2 Google error: ${JSON.stringify(json)}`);
  }
  return json.access_token;
}

async function fetchFirestoreCollection(
  token: string,
  projectId: string,
  databaseId: string,
  collection: string
): Promise<Record<string, any>[]> {
  const allDocs: Record<string, any>[] = [];
  let pageToken = '';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/${collection}`;

  do {
    const url = pageToken ? `${baseUrl}?pageSize=300&pageToken=${encodeURIComponent(pageToken)}` : `${baseUrl}?pageSize=300`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return [];
    const data: any = await res.json();
    if (!res.ok) {
      throw new Error(`Firestore read failed for ${collection}: ${JSON.stringify(data)}`);
    }
    for (const doc of data.documents || []) {
      allDocs.push(unwrapFirestoreDocument(doc));
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return allDocs;
}

export async function runMigration() {
  dotenv.config({ path: '.env.local' });
  dotenv.config();

  const flags = parseCliFlags(process.argv.slice(2));
  let saPath =
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '').trim();
  if (!saPath) {
    const fallbackJson = fs
      .readdirSync(process.cwd())
      .find((f) => /firebase-adminsdk.*\.json$/i.test(f) || f === 'firebase-service-account.json');
    if (fallbackJson) {
      saPath = fallbackJson;
    }
  }
  const projectId = process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  const databaseId =
    process.env.FIREBASE_DATABASE_ID ||
    process.env.FIRESTORE_DATABASE_ID ||
    DEFAULT_FIRESTORE_DATABASE_ID;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!saPath || !fs.existsSync(saPath)) {
    throw new Error(
      'File Service Account Firebase tidak ditemukan (set GOOGLE_APPLICATION_CREDENTIALS atau FIREBASE_SERVICE_ACCOUNT_PATH).'
    );
  }
  if (!flags.dryRun && (!supabaseUrl || !serviceRoleKey)) {
    throw new Error('VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi untuk --execute.');
  }

  console.log(`[Migrate] Project: ${projectId} | DB: ${databaseId}`);
  console.log(`[Migrate] Mode: ${flags.dryRun ? 'DRY-RUN (no writes)' : 'EXECUTE (live upsert)'}`);

  const sa = JSON.parse(fs.readFileSync(saPath, 'utf-8'));
  const accessToken = await getGoogleAccessToken(sa);

  // Fetch system_settings first so active_tutors wrapped in system_settings/active_tutors can be unpacked before FK tables
  const settingsDocs = await fetchFirestoreCollection(
    accessToken,
    projectId,
    databaseId,
    'system_settings'
  );
  const embeddedActiveTutors: Record<string, any>[] = [];
  for (const sDoc of settingsDocs) {
    if (sDoc._docId === 'active_tutors' && Array.isArray(sDoc.tutors)) {
      for (const t of sDoc.tutors) {
        embeddedActiveTutors.push({ ...t, id: t.id || t.name });
      }
    }
  }

  // Order matters: active_tutors & tutor_registrations MUST precede FK-dependent tables
  const tables: Array<{ collection: string; onConflict: string }> = [
    { collection: 'active_tutors', onConflict: 'id' },
    { collection: 'tutor_registrations', onConflict: 'id' },
    { collection: 'registrations', onConflict: 'student_id' },
    { collection: 'managed_students', onConflict: 'id' },
    { collection: 'invoices', onConflict: 'inv' },
    { collection: 'tutor_assignments', onConflict: 'student_id' },
    { collection: 'tutor_visits', onConflict: 'id' },
    { collection: 'learning_materials', onConflict: 'id' },
  ];

  const supabase = flags.dryRun
    ? null
    : createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

  const report: Record<string, number> = {};
  const resetRequired: string[] = [];
  const validTutorIds = new Set<string>();
  let upsertErrors = 0;

  for (const { collection, onConflict } of tables) {
    let docs = await fetchFirestoreCollection(accessToken, projectId, databaseId, collection);

    if (collection === 'active_tutors') {
      const expanded: Record<string, any>[] = [...embeddedActiveTutors];
      for (const d of docs) {
        if (Array.isArray(d.tutors)) {
          for (const t of d.tutors) expanded.push({ ...t, id: t.id || t.name });
        } else if (Array.isArray(d.items)) {
          for (const t of d.items) expanded.push({ ...t, id: t.id || t.name });
        } else {
          expanded.push(d);
        }
      }
      docs = expanded;
    }

    const sliced = flags.limit ? docs.slice(0, flags.limit) : docs;
    report[collection] = sliced.length;

    let rows = sliced.map((d) => transformFirestoreDocForTable(collection, d));

    if (collection === 'active_tutors') {
      for (const r of rows) {
        if (r.id) validTutorIds.add(String(r.id));
      }
    } else {
      rows = rows.map((r) => {
        if ('assigned_tutor_id' in r && r.assigned_tutor_id && !validTutorIds.has(String(r.assigned_tutor_id))) {
          return { ...r, assigned_tutor_id: null };
        }
        if ('tutor_id' in r && r.tutor_id && !validTutorIds.has(String(r.tutor_id))) {
          return { ...r, tutor_id: null };
        }
        return r;
      });
    }

    if (!flags.dryRun && supabase && rows.length > 0) {
      const { error } = await supabase.from(collection).upsert(rows, { onConflict });
      if (error) {
        upsertErrors++;
        console.error(`[Migrate] Upsert error on ${collection}:`, error.message);
      }
    }
  }

  // Migrate Portal & Admin Credentials to Supabase Auth + profiles
  const portalDocs = await fetchFirestoreCollection(
    accessToken,
    projectId,
    databaseId,
    'portal_credentials'
  );
  const adminDocs = await fetchFirestoreCollection(
    accessToken,
    projectId,
    databaseId,
    'admin_credentials'
  );

  const allAuthDocs = [
    ...adminDocs.map((d) => ({ ...d, role: d.role || 'super_admin' })),
    ...portalDocs,
  ];
  report.auth_accounts = allAuthDocs.length;

  const existingUsersByEmail = new Map<string, string>();
  if (!flags.dryRun && supabase) {
    const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of listData?.users || []) {
      if (u.email) existingUsersByEmail.set(u.email.toLowerCase(), u.id);
    }
  }

  for (const raw of allAuthDocs) {
    const acc = transformPortalAccountForMigration(raw);
    if (!acc.identifier) continue;
    if (acc.needsPasswordReset) {
      resetRequired.push(`${acc.role}:${acc.identifier}`);
    }

    if (!flags.dryRun && supabase) {
      let userId = existingUsersByEmail.get(acc.loginEmail.toLowerCase());
      const appMeta = {
        role: acc.role,
        sub_role: acc.subRole || null,
        identifier: acc.identifier,
      };
      if (!userId) {
        const { data: userRes, error: createErr } = await supabase.auth.admin.createUser({
          email: acc.loginEmail,
          password: acc.authPassword,
          email_confirm: true,
          app_metadata: appMeta,
          user_metadata: {
            role: acc.role,
            sub_role: acc.subRole || null,
            identifier: acc.identifier,
            name: acc.name,
          },
        });
        userId = userRes?.user?.id;
        if (userId) {
          existingUsersByEmail.set(acc.loginEmail.toLowerCase(), userId);
        } else if (createErr) {
          console.warn(`[Migrate] Auth create warning (${acc.loginEmail}):`, createErr.message);
        }
      } else {
        const { error: metaErr } = await supabase.auth.admin.updateUserById(userId, {
          app_metadata: appMeta,
        });
        if (metaErr) {
          console.warn(`[Migrate] Auth app_metadata sync warning (${acc.loginEmail}):`, metaErr.message);
        }
      }

      if (userId) {
        const safeTutorId =
          acc.tutorId && validTutorIds.has(acc.tutorId) ? acc.tutorId : null;
        const { error: profErr } = await supabase.from('profiles').upsert(
          {
            id: userId,
            role: acc.role,
            sub_role: acc.subRole || null,
            identifier: acc.identifier,
            login_email: acc.loginEmail,
            name: acc.name,
            whatsapp: acc.whatsapp || null,
            whatsapp_normalized: acc.whatsappNormalized || null,
            summary: acc.summary,
            student_id: acc.studentId || null,
            tutor_id: safeTutorId,
            is_verified: true,
            status: acc.status,
          },
          { onConflict: 'role,identifier' }
        );
        if (profErr) {
          upsertErrors++;
          console.error(`[Migrate] Profile upsert error (${acc.loginEmail}):`, profErr.message);
        }
      }
    }
  }

  // Settings (exclude active_tutors wrapper already normalized into active_tutors table)
  const remainingSettings = settingsDocs.filter((s) => s._docId !== 'active_tutors');
  report.system_settings = remainingSettings.length;
  if (!flags.dryRun && supabase && remainingSettings.length > 0) {
    for (const sDoc of remainingSettings) {
      const key =
        sDoc._docId === 'midtrans_config'
          ? 'midtrans'
          : sDoc._docId === 'maintenance_status'
          ? 'maintenance'
          : sDoc._docId;
      const { _docId: _ignored, ...value } = sDoc;
      const { error: setErr } = await supabase
        .from('system_settings')
        .upsert({ key, value }, { onConflict: 'key' });
      if (setErr) {
        upsertErrors++;
        console.error(`[Migrate] Settings upsert error (${key}):`, setErr.message);
      }
    }
  }

  console.log('[Migrate] Summary Report:', JSON.stringify(report, null, 2));
  if (resetRequired.length > 0) {
    console.warn(
      '[Migrate] Akun dengan password <6 karakter (di-reset acak, harap reset via Admin):',
      resetRequired
    );
  }
  if (upsertErrors > 0) {
    throw new Error(`Migrasi selesai dengan ${upsertErrors} error upsert.`);
  }
}

const isDirectCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('migrateFirestoreToSupabase.ts');

if (isDirectCli) {
  runMigration().catch((err) => {
    console.error('[Migrate] Fatal:', err);
    process.exit(1);
  });
}
