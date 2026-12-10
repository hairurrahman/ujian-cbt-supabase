# 🏫 Portal Ujian Digital — Versi Supabase

> **Karya:** Hairur Rahman

Klon dari Portal Ujian Digital yang memakai **Supabase (PostgreSQL)** sebagai database,
menggantikan Firestore. Tampilan dan fitur sama (multi-kelas, PG/PGK/Benar-Salah,
Menjodohkan, Isian Singkat, Uraian, stimulus bersama, rekap, PDF).
Proyek lama (Firestore) berdiri sendiri dan tidak terpengaruh.

*Aplikasi Web Asesmen — Copyright © 2026 Hairur Rahman*

---

## Isi proyek yang berbeda dari versi Firestore

| File | Keterangan |
|---|---|
| `src/supabase.js` | Pengganti `firestore.js` (nama fungsi & bentuk hasil sama persis) |
| `src/App.jsx` | Sama dengan versi Firestore; hanya satu baris beda: `import * as FS from "./supabase.js"` |
| `schema.sql` | Tabel database + hak akses, dijalankan sekali di Supabase |
| `tools/pindah-data.mjs` | Salin data Firestore → Supabase (hanya MEMBACA Firestore) |
| `.env.example` | Contoh isi `.env` |

---

## A. Siapkan folder klon

1. **Cek Node.js.** Buka Command Prompt, ketik `node -v`. Kalau muncul versi (mis. v20.x), lanjut.
   Kalau error, pasang dari nodejs.org (versi LTS), lalu buka Command Prompt baru.
2. **Salin proyek lama** ke folder baru, mis. `D:\Deploy\Portal Ujian Supabase`.
   Salin semua isi **kecuali** folder `node_modules`, `dist`, dan `.git`.
3. **Ekstrak paket klon** (`Klon Supabase Tahap A.zip`) ke folder baru itu, pilih **timpa (replace)**.
   Pastikan `src\supabase.js` ada, `src\App.jsx` sudah versi baru, dan `schema.sql`,
   `tools\pindah-data.mjs`, `.env.example` ada di folder utama.
4. Di Command Prompt:
   ```
   cd /d "D:\Deploy\Portal Ujian Supabase"
   npm install
   ```
   Tunggu selesai. Folder `node_modules` akan terbentuk.

## B. Buat database di Supabase

5. Buka **supabase.com** → **New project**. Isi nama, buat *database password* (simpan), pilih region
   terdekat (mis. Singapore).
   Di bagian **Data access**:
   - ✅ **Enable Data API**: wajib dicentang (aplikasi memakai REST API).
   - ✅ **Grant API access to new tables automatically**: biarkan tercentang (bawaan).
   - **Enable RLS on new tables automatically**: boleh kosong, `schema.sql` mengaturnya sendiri.

   Klik Create, tunggu beberapa menit sampai proyek siap.
6. Ambil tiga nilai:
   - **Project URL** (`https://xxxx.supabase.co`): di **Project Settings → Data API**
     atau halaman utama (Home) proyek.
   - **Publishable key** (`sb_publishable_...`): di **Project Settings → API Keys**.
     Pengganti "anon key" lama. Aman dipakai di aplikasi.
   - **Secret key** (`sb_secret_...`): di halaman API Keys yang sama. Pengganti "service_role".
     **Rahasia**, hanya untuk skrip pindah data (langkah 11).
7. Buka **SQL Editor** (ikon `>_`). Buat query/snippet baru (tombol **+** atau **New**; bila editor kosong sudah
   terbuka, langsung pakai). Buka `schema.sql` dengan Notepad, salin **seluruh** isinya, tempel, klik **Run**
   (atau Ctrl+Enter). Harus muncul "Success". Cek di **Table Editor** bahwa 6 tabel ada:
   `config`, `siswa`, `token`, `soal`, `hasil`, `kelas`.

## C. Uji di komputer

8. Di folder klon, salin `.env.example` menjadi file baru bernama `.env`, lalu isi:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   ```
   (Nama variabel memakai "ANON_KEY", tetapi isinya **Publishable key**.)
9. Jalankan:
   ```
   npm run dev
   ```
   Buka alamat yang muncul (biasanya `http://localhost:5173`).
   Setiap kali `.env` diubah, hentikan (Ctrl+C) lalu jalankan lagi.
10. Uji berurutan: masuk sebagai guru (sandi bawaan `guru123` bila data belum disalin), tambah siswa, buat token,
    tambah satu soal, lalu coba ujian sebagai siswa, kumpulkan, dan lihat di rekap.
    Cek di **Table Editor** Supabase bahwa barisnya masuk.

## D. Salin data lama dari Firestore (opsional)

Tanpa langkah ini klon mulai kosong.

11. Di Command Prompt, folder klon (isi `set` ini diulang bila jendelanya ditutup):
    ```
    set SUPABASE_URL=https://xxxx.supabase.co
    set SUPABASE_SERVICE_KEY=sb_secret_...
    node tools\pindah-data.mjs --dry-run
    ```
    `--dry-run` **hanya menghitung**, tidak menulis ke Supabase. Pastikan jumlah siswa, soal, dan hasil masuk akal.
12. Salin sungguhan (**tanpa** `--dry-run`):
    ```
    node tools\pindah-data.mjs
    ```
    Harus muncul "Selesai. Data Firestore tidak diubah."
    Opsi tambahan:
    - `--tanpa-hasil` : jangan bawa nilai/hasil lama
    - `--tanpa-kelas` : jangan salin tabel kelas dan sandi guru
13. Muat ulang aplikasi. Sandi guru ikut tersalin, jadi pakai sandi lama, bukan `guru123`.
    Skrip aman dijalankan ulang (data yang sama ditimpa, tidak dobel).
14. **Amankan kunci.** Secret key memberi akses penuh ke database. Jangan masukkan ke `.env`, Vercel, atau GitHub.
    Setelah migrasi selesai, buat kunci baru (**New secret key**) dan hapus yang lama bila kunci pernah terlihat orang lain.

## E. Deploy ke Vercel

15. Buat repository GitHub **baru** untuk klon. Di Command Prompt folder klon:
    ```
    git init
    git add .
    git commit -m "Klon Supabase"
    git branch -M main
    git remote add origin https://github.com/NAMAANDA/NAMA-REPO-BARU.git
    git push -u origin main
    ```
    `.env` tidak ikut ter-upload (sudah ada di `.gitignore`).
16. Di **vercel.com**: **Add New → Project**, pilih repository baru itu.
17. Sebelum **Deploy**, buka **Environment Variables**, tambahkan `VITE_SUPABASE_URL` dan
    `VITE_SUPABASE_ANON_KEY` (isi: Publishable key), nilainya sama dengan `.env`. Lalu Deploy.
18. Bila variabel diubah kemudian, lakukan **Redeploy** (nilainya tertanam saat build).
19. Perubahan kode berikutnya: `git add .` → `git commit -m "Update"` → `git push origin main`;
    Vercel membangun ulang otomatis. Tunggu status deploy **Ready**, lalu muat ulang paksa
    (Ctrl+Shift+R) atau buka lewat tab incognito agar tidak memakai cache lama.

---

## Cara kerja login & asesmen (Tahap 1)

- **Login siswa = NISN + Token.** Mata pelajaran dan asesmen ditentukan otomatis dari token.
- **Token unik per kelas**, huruf besar otomatis, simbol bebas. Token yang sudah dipakai paket lain ditolak
  (pesan menyebut paket pemakainya). Bila data lama punya token kembar, siswa diberi pilihan ujian.
- **Nama asesmen bebas**: ketik saat membuat token atau soal (mis. "Sumatif Bab 1", "Sumatif Akhir Semester Ganjil").
  Nama yang pernah dipakai muncul sebagai tombol saran; spasi berlebih dirapikan otomatis.
  Sumatif 1–8 selalu tersedia sebagai saran. Tidak ada lagi menu "Jenis Asesmen" di Manajemen Mapel.

## Sesi ujian terkunci (logika keamanan terbaru)

- Tabel `sesi` menyimpan status kunci ujian siswa dan log pelanggaran (terkunci / disetujui / ditolak / dilanjutkan).
  Jawaban siswa tetap di perangkat siswa, hanya status kunci yang ke server.
- Pada login, setelah paket diketahui dari token, aplikasi memeriksa status kunci. Siswa yang terkunci atau ditolak
  tidak bisa masuk sampai guru memutuskan. Guru mengelola lewat menu sesi di panel guru.
- **Kalau database sudah dibuat sebelum fitur ini, jalankan ulang `schema.sql` di SQL Editor** (aman diulang,
  tidak menghapus data) supaya tabel `sesi` terbentuk. Data sesi tidak ikut dipindah dari Firestore karena bersifat sementara.

## Sebelum dipakai ujian

- Uji satu siklus penuh di klon: siswa mengerjakan → kumpulkan → cek rekap → koreksi isian/uraian → simpan.
- Uji beban dengan banyak HP/tab sekaligus (rencana 200 siswa masuk serentak). Satu siswa memakai 2 permintaan
  saat masuk (cek token + ambil soal) dan 1 saat mengumpulkan.
- Pantau pemakaian: klik nama organisasi (kiri atas) → **Usage**; ukuran database juga di
  **Reports → Database**.
- **Paket gratis** (cek ulang di supabase.com/pricing): database 500 MB, egress 5 GB/bulan,
  proyek **dijeda otomatis setelah 1 minggu tanpa aktivitas**, maksimal 2 proyek aktif.
  Bila terjeda: dashboard → **Restore project**. Aktifkan beberapa hari sebelum ujian.
  Untuk ujian besar, paket Pro (mulai $25/bulan, tidak dijeda) bisa dinyalakan sebulan saja.

## Keamanan (Tahap A)

Tingkat keamanan **setara versi Firestore**:
- Kunci jawaban ikut terkirim ke browser siswa.
- Sandi guru tersimpan polos di tabel `kelas`.
- Aturan akses (RLS) mengizinkan pemegang Publishable key membaca/menulis tabel, sama seperti aturan terbuka sebelumnya.

Perbaikan sebenarnya (login guru, penilaian di server) direncanakan sebagai **Tahap B**.

## Bila ada masalah

| Gejala | Kemungkinan penyebab |
|---|---|
| Aplikasi kosong / "Supabase belum dikonfigurasi" | `.env` salah/belum diisi, atau dev server belum di-restart; di Vercel belum diisi lalu Redeploy |
| Error 401 / "Invalid API key" | Kunci salah salin; pakai **Publishable key**, bukan Secret key |
| "permission denied for table ..." | `schema.sql` belum dijalankan penuh sampai bagian akhir (hak akses) |
| "relation ... does not exist" | `schema.sql` belum dijalankan |
| Siswa selesai tapi hasil tidak masuk | Aplikasi menampilkan status gagal dan jawaban tetap di HP siswa; tekan **Kirim Ulang ke Server** saat internet/Supabase pulih |
| `pindah-data` gagal "GAGAL: ..." | Periksa `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, dan `schema.sql` sudah dijalankan |
| Situs Vercel masih tampil versi lama | Tunggu deploy **Ready**, lalu Ctrl+Shift+R atau incognito |
