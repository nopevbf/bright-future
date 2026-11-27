# Panduan Setup Supabase & Cutover Migrasi Bright Future

Dokumen ini memandu pembuatan project Supabase baru dari nol, menjalankan skema SQL, mengisi environment variable, serta menjalankan migrasi data dari Firestore.

## 1. Membuat Project Supabase Baru
1. Masuk ke [Supabase Dashboard](https://supabase.com/dashboard) → klik **New project**.
2. Pilih Organization, isi nama project (mis. `bright-future-magelang`).
3. **Region:** Pilih **Southeast Asia (Singapore) — `ap-southeast-1`** untuk latensi terendah dari Indonesia.
4. Simpan Database Password di password manager Anda.

## 2. Menjalankan Migrasi Skema SQL
Buka **SQL Editor** di dashboard Supabase, lalu jalankan 5 file berikut secara berurutan (atau gunakan Supabase CLI `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql` (11 tabel + indeks + publikasi Realtime selektif)
2. `supabase/migrations/0002_rpc_and_helpers.sql` (normalisasi WA, resolusi login, registrasi atomik, scoped checkout status, idempotent visit completion)
3. `supabase/migrations/0003_rls_policies.sql` (Row Level Security ketat 4 peran + verifikasi status aktif real-time)
4. `supabase/migrations/0004_storage.sql` (bucket privat `learning-materials` maks 10 MB untuk PDF/PNG/JPG)
5. `supabase/migrations/0005_table_grants.sql` (izin SQL tabel `service_role`, `authenticated`, dan akses non-PII `anon`)

## 3. Mengambil Kunci API & Mengisi Environment Variable
Di Supabase Dashboard → **Project Settings → API**:
- Salin **Project URL** ke `VITE_SUPABASE_URL`
- Salin **anon / public key** ke `VITE_SUPABASE_ANON_KEY`
- Salin **service_role key** ke `SUPABASE_SERVICE_ROLE_KEY` (**JANGAN PERNAH** memakai prefix `VITE_` untuk service role key!)

Isi di file `.env.local` (lokal) dan di **Vercel Project Settings → Environment Variables** (Production & Preview).

## 4. Menjalankan Migrasi Data Firestore → Supabase (One-Time)
Referensi project Firebase lama (`firebase-applet-config.json`):
- `FIREBASE_PROJECT_ID`: `jokikampus`
- `FIREBASE_DATABASE_ID`: `ai-studio-prdlaunchpad-4d4c77d8-f0ad-42c7-b5cb-a53ce7429255`

Langkah migrasi aman:
1. Unduh Firebase Service Account JSON dari Firebase Console dan simpan di luar folder git (mis. `C:\secrets\firebase-sa.json`).
2. Set path: `$env:FIREBASE_SERVICE_ACCOUNT_PATH="C:\secrets\firebase-sa.json"`
3. Jalankan dry-run terlebih dahulu untuk memvalidasi data & mendeteksi anomali:
   ```powershell
   npx tsx scripts/migrateFirestoreToSupabase.ts --dry-run
   ```
4. Eksekusi migrasi penuh ke Supabase Auth & PostgreSQL:
   ```powershell
   npx tsx scripts/migrateFirestoreToSupabase.ts --execute
   ```
5. Verifikasi integritas data, login sampel peran, dan isolasi RLS:
   ```powershell
   npx tsx scripts/verifySupabaseMigration.ts
   ```

## 5. Khusus Lingkungan Development / Staging (Opsional)
Untuk mengisi data contoh pada database kosong saat development lokal:
```powershell
npx tsx scripts/seedDevSupabase.ts
```
*(Skrip otomatis menolak berjalan jika `NODE_ENV=production`.)*
