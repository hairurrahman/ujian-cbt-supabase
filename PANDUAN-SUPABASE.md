# Klon Portal Ujian Digital → Supabase (Tahap A)

Proyek lama (Firestore) TIDAK diubah. Ini proyek terpisah dengan database sendiri.

## Isi paket (salin ke folder klon, timpa file yang sama)
- `src/supabase.js`   — pengganti firestore.js (fungsi & hasil sama persis)
- `src/App.jsx`       — sama dengan versi terbaru; hanya 1 baris beda: `import * as FS from "./supabase.js"`
- `schema.sql`        — tabel database
- `tools/pindah-data.mjs` — salin data Firestore → Supabase (opsional, hanya membaca Firestore)
- `.env.example`

## Langkah
1. Buat folder klon: salin seluruh proyek lama ke folder baru (mis. `Portal-Ujian-Supabase`), buang folder `.git` lalu `git init` dan buat repository GitHub baru. Timpa file dari paket ini.
2. supabase.com → New project. Catat **Project URL** dan **anon public key** (Settings → API).
3. Supabase → SQL Editor → New query → tempel isi `schema.sql` → Run.
4. Lokal: buat `.env` dari `.env.example`, lalu `npm run dev` dan coba (login guru kelas, tambah siswa, token, soal, ujian).
5. Vercel → import repository baru → Settings → Environment Variables: isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` → Deploy.
6. (Opsional) salin data lama, di folder klon:
   ```
   set SUPABASE_URL=https://xxxx.supabase.co
   set SUPABASE_SERVICE_KEY=<service_role key>
   node tools/pindah-data.mjs --dry-run
   node tools/pindah-data.mjs
   ```
   Opsi: `--tanpa-hasil` (tanpa nilai lama), `--tanpa-kelas` (tanpa tabel kelas & sandi guru).
   Service key hanya untuk skrip ini, JANGAN dimasukkan ke .env aplikasi atau Vercel.
   Tanpa langkah 6, klon mulai kosong dan sandi guru kelas utama bawaan `guru123`.

## Catatan
- Keamanan setara versi Firestore sekarang (kunci jawaban ke browser siswa, sandi guru polos). Perbaikannya = Tahap B.
- Sebelum ujian 200 siswa: cek batas paket Supabase di dashboard, dan uji dengan banyak HP/tab sekaligus.
- Proyek gratis Supabase bisa "tidur" bila lama tak dipakai; buka dashboard dan Restore bila perlu.
