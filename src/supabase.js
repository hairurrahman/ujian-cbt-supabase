// ================================================================
// supabase.js — Layer data Supabase (pengganti firestore.js)
// Nama fungsi, parameter, dan bentuk hasil SAMA dengan firestore.js,
// jadi App.jsx tidak perlu diubah selain satu baris import.
// Tanpa library tambahan: memakai fetch ke PostgREST (REST API Supabase).
// ns = "" → kelas utama; ns = "k5" dst → kelas lain (kolom "ns" di tiap tabel)
// ================================================================

let SB_URL = String(import.meta.env?.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
let SB_KEY = String(import.meta.env?.VITE_SUPABASE_ANON_KEY || "");
// Hanya untuk pengujian di luar browser
export function _setKoneksi(url, key) { SB_URL = String(url).replace(/\/+$/, ""); SB_KEY = String(key); }

const PAGE = 1000;

// ── Helper REST ──────────────────────────────────────────────────
async function rest(method, path, { params, body, prefer } = {}) {
  if (!SB_URL || !SB_KEY) throw new Error("Supabase belum dikonfigurasi (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).");
  const qs = params && Object.keys(params).length ? "?" + new URLSearchParams(params).toString() : "";
  const r = await fetch(`${SB_URL}/rest/v1/${path}${qs}`, {
    method,
    headers: {
      apikey: SB_KEY,
      // Kunci lama (JWT, diawali "eyJ") perlu header Authorization; kunci baru "sb_publishable_..." cukup di apikey
      ...(SB_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SB_KEY}` } : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.message || `${method} ${path} gagal: ${r.status}`);
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const eq = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, "eq." + v]));

// Ambil semua baris (dipaginasi supaya >1000 baris tetap lengkap)
async function sbList(table, filters = {}, select = "*", order = null) {
  const out = [];
  for (let offset = 0; ; offset += PAGE) {
    const rows = await rest("GET", table, {
      params: { select, ...eq(filters), ...(order ? { order } : {}), limit: String(PAGE), offset: String(offset) },
    });
    if (!rows || rows.length === 0) break;
    out.push(...rows);
    if (rows.length < PAGE) break; // halaman terakhir: tak perlu permintaan kosong tambahan
  }
  return out;
}
async function sbOne(table, filters, select = "*") {
  const rows = await rest("GET", table, { params: { select, ...eq(filters), limit: "1" } });
  return rows && rows[0] ? rows[0] : null;
}
const sbUpsert = (table, row, conflict, ignore = false) =>
  rest("POST", table, {
    params: { on_conflict: conflict },
    body: row,
    prefer: `resolution=${ignore ? "ignore" : "merge"}-duplicates,return=minimal`,
  });
const sbDelete = (table, filters) => rest("DELETE", table, { params: eq(filters) });

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function hasilDocId(nisn, mapel, asesmen, waktu) {
  const safe = (s) => String(s).replace(/[^a-zA-Z0-9]/g, "_");
  return `${safe(nisn)}_${safe(mapel)}_${safe(asesmen)}_${safe(waktu)}`.substring(0, 200);
}

// ── Config (jsonb per kelas) ─────────────────────────────────────
// Di versi Firestore: config global & config kelas utama berbagi dokumen yang sama (ns = "")
async function cfgGet(ns, key) {
  const row = await sbOne("config", { ns, key }, "data");
  return row ? { id: key, ...(row.data || {}) } : null;
}
const cfgSet = (ns, key, data) => sbUpsert("config", { ns, key, data }, "ns,key");

// ── Default data ──────────────────────────────────────────────────
const DEFAULT_MAPEL = [
  "Bahasa Indonesia","Pendidikan Pancasila","IPAS","Matematika",
  "Seni Rupa","Bahasa Madura","Pendidikan Agama Islam","PJOK"
];
const DEFAULT_ASESMEN = [
  "Sumatif 1","Sumatif 2","Sumatif 3","Sumatif 4",
  "Sumatif 5","Sumatif 6","Sumatif 7","Sumatif 8",
];
// Nama asesmen bebas: spasi berlebih dirapikan, selebihnya terserah guru
const normAsesmen = (a) => String(a ?? "").replace(/\s+/g, " ").trim();
// Token: huruf besar, spasi di awal/akhir dibuang, simbol bebas
const normToken = (t) => String(t ?? "").trim().toUpperCase();

// ================================================================
// PENGATURAN
// ================================================================
export async function getPengaturan() {
  try {
    const doc = await cfgGet("", "pengaturan");
    return { status:"success", data: doc || {} };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function simpanPengaturan(data) {
  try {
    const keys = ["logoUrl","namaSekolah","namaGuru","nipGuru","kotaTTD","durasiMenit","spreadsheetUrl","fotoGuru"];
    const payload = {};
    for (const k of keys) payload[k] = data[k] !== undefined ? String(data[k]) : "";
    await cfgSet("", "pengaturan", payload);
    return { status:"success", message:"Pengaturan berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getPengaturanKelas(ns = "") {
  try {
    const doc = await cfgGet(ns, "pengaturan");
    return { status:"success", data: doc || {} };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function simpanPengaturanKelas(data, ns = "") {
  try {
    const keys = ["logoUrl","namaSekolah","namaGuru","nipGuru","kotaTTD","durasiMenit","fotoGuru"];
    const payload = {};
    for (const k of keys) payload[k] = data[k] !== undefined ? String(data[k]) : "";
    await cfgSet(ns, "pengaturan", payload);
    return { status:"success", message:"Pengaturan kelas berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// BOBOT NILAI
// ================================================================
export async function getBobotNilai(ns = "") {
  try {
    const doc = await cfgGet(ns, "bobot");
    if (!doc) return { status:"success", data:{ bobot_objektif:"80", bobot_esai:"20" } };
    return { status:"success", data:{ bobot_objektif: doc.bobot_objektif||"80", bobot_esai: doc.bobot_esai||"20" } };
  } catch(e) { return { status:"success", data:{ bobot_objektif:"80", bobot_esai:"20" } }; }
}
export async function simpanBobotNilai({ bobot_objektif, bobot_esai }, ns = "") {
  try {
    await cfgSet(ns, "bobot", { bobot_objektif: String(bobot_objektif), bobot_esai: String(bobot_esai) });
    return { status:"success", message:"Bobot berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// MAPEL & ASESMEN KUSTOM
// ================================================================
export async function getAllMapel(ns = "") {
  try {
    const doc = await cfgGet(ns, "mapel");
    return { status:"success", data:[...DEFAULT_MAPEL, ...(doc?.kustom || [])] };
  } catch(e) { return { status:"success", data:[...DEFAULT_MAPEL] }; }
}
// Daftar asesmen = Sumatif 1–8 + semua nama yang pernah dipakai di soal / token / hasil kelas ini
// (+ nama kustom lama yang tercatat di config). Tidak ada daftar tetap yang harus dikelola guru.
export async function getAllAsesmen(ns = "") {
  try {
    const [s, t, h, cfg] = await Promise.all([
      sbList("soal", { ns }, "asesmen"),
      sbList("token", { ns }, "asesmen"),
      sbList("hasil", { ns }, "asesmen"),
      cfgGet(ns, "asesmen"),
    ]);
    const set = new Set(DEFAULT_ASESMEN);
    for (const r of [...s, ...t, ...h]) { const a = normAsesmen(r.asesmen); if (a) set.add(a); }
    for (const a of (cfg?.kustom || [])) { const n = normAsesmen(a); if (n) set.add(n); }
    const rank = (a) => (/^sumatif \d+$/i.test(a) ? 0 : 1);
    const list = [...set].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "id", { numeric: true }));
    return { status:"success", data: list };
  } catch(e) { return { status:"success", data:[...DEFAULT_ASESMEN] }; }
}
export async function tambahMapelKustom({ nama }, ns = "") {
  try {
    const n = String(nama).trim();
    if (!n) return { status:"error", message:"Nama mapel tidak boleh kosong" };
    if (DEFAULT_MAPEL.includes(n)) return { status:"error", message:"Mapel bawaan tidak bisa ditambahkan lagi" };
    const kustom = (await cfgGet(ns, "mapel"))?.kustom || [];
    if (kustom.includes(n)) return { status:"error", message:"Mapel sudah ada" };
    await cfgSet(ns, "mapel", { kustom: [...kustom, n] });
    return { status:"success", message:"Mapel kustom berhasil ditambahkan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusMapelKustom({ nama }, ns = "") {
  try {
    const n = String(nama).trim();
    if (DEFAULT_MAPEL.includes(n)) return { status:"error", message:"Mapel bawaan tidak bisa dihapus" };
    const kustom = ((await cfgGet(ns, "mapel"))?.kustom || []).filter(m => m !== n);
    await cfgSet(ns, "mapel", { kustom });
    return { status:"success", message:"Mapel kustom dihapus" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function tambahAsesmenKustom({ nama }, ns = "") {
  try {
    const n = String(nama).trim();
    if (!n) return { status:"error", message:"Nama asesmen tidak boleh kosong" };
    if (DEFAULT_ASESMEN.includes(n)) return { status:"error", message:"Asesmen bawaan tidak bisa ditambahkan lagi" };
    const kustom = (await cfgGet(ns, "asesmen"))?.kustom || [];
    if (kustom.includes(n)) return { status:"error", message:"Asesmen sudah ada" };
    await cfgSet(ns, "asesmen", { kustom: [...kustom, n] });
    return { status:"success", message:"Asesmen kustom berhasil ditambahkan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusAsesmenKustom({ nama }, ns = "") {
  try {
    const n = String(nama).trim();
    if (DEFAULT_ASESMEN.includes(n)) return { status:"error", message:"Asesmen bawaan tidak bisa dihapus" };
    const kustom = ((await cfgGet(ns, "asesmen"))?.kustom || []).filter(a => a !== n);
    await cfgSet(ns, "asesmen", { kustom });
    return { status:"success", message:"Asesmen kustom dihapus" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// KKM
// ================================================================
export async function getKKM(ns = "") {
  try {
    const doc = await cfgGet(ns, "kkm");
    return { status:"success", data: doc ? { ...doc } : {} };
  } catch(e) { return { status:"success", data:{} }; }
}
export async function simpanKKM({ kkm }, ns = "") {
  try {
    const payload = {};
    for (const [mapel, nilai] of Object.entries(kkm || {})) {
      if (mapel && !isNaN(nilai)) payload[mapel] = Number(nilai);
    }
    delete payload.id;
    await cfgSet(ns, "kkm", payload);
    return { status:"success", message:"KKM berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// TP (Tujuan Pembelajaran), KKTP per mapel, pengaturan rapor
// Disimpan di tabel config (tanpa tabel baru): key "tp", "kktp_mapel", "rapor"
// ================================================================
const bersihDoc = (d) => { const o = { ...(d || {}) }; delete o.id; return o; };

export async function getSemuaTP(ns = "") {
  try { return { status:"success", data: bersihDoc(await cfgGet(ns, "tp")) }; }
  catch(e) { return { status:"error", message:e.message, data:{} }; }
}
export async function simpanDaftarTP(mapel, daftar, ns = "") {
  try {
    if (!mapel) return { status:"error", message:"Mapel belum dipilih." };
    const doc = bersihDoc(await cfgGet(ns, "tp"));
    const seen = new Set();
    const bersih = [];
    for (const t of daftar || []) {
      const kode = String(t.kode || "").trim().replace(/\s+/g, " ");
      if (!kode) continue;
      const k = kode.toUpperCase();
      if (seen.has(k)) continue;
      seen.add(k);
      bersih.push({ kode, deskripsi: String(t.deskripsi || "").trim() });
    }
    doc[mapel] = bersih;
    await cfgSet(ns, "tp", doc);
    return { status:"success", jumlah: bersih.length };
  } catch(e) { return { status:"error", message:e.message }; }
}

export async function getKKTPMapel(ns = "") {
  try { return { status:"success", data: bersihDoc(await cfgGet(ns, "kktp_mapel")) }; }
  catch(e) { return { status:"error", message:e.message, data:{} }; }
}
// interval = {pb,bk,ck}; null → hapus (kembali ke KKTP umum)
export async function simpanKKTPMapel(mapel, interval, ns = "") {
  try {
    const doc = bersihDoc(await cfgGet(ns, "kktp_mapel"));
    if (!interval) delete doc[mapel];
    else doc[mapel] = { pb: Number(interval.pb), bk: Number(interval.bk), ck: Number(interval.ck) };
    await cfgSet(ns, "kktp_mapel", doc);
    return { status:"success" };
  } catch(e) { return { status:"error", message:e.message }; }
}

export const RAPOR_DEFAULT = { persenSumatif: 70, persenSAS: 30, sasAsesmen: null, asesmen: {} };
export async function getPengaturanRapor(ns = "") {
  try {
    const d = bersihDoc(await cfgGet(ns, "rapor"));
    return { status:"success", data: { ...RAPOR_DEFAULT, ...d } };
  } catch(e) { return { status:"error", message:e.message, data:{ ...RAPOR_DEFAULT } }; }
}
export async function simpanPengaturanRapor(p, ns = "") {
  try {
    const ps = Number(p.persenSumatif), pa = Number(p.persenSAS);
    if (!(ps >= 0) || !(pa >= 0) || ps + pa !== 100) return { status:"error", message:"Persentase Sumatif + SAS harus 100." };
    // asesmen: { "Sumatif 1": { semester: "ganjil"|"genap"|"", sas: true|false } }
    const asesmen = (p.asesmen && typeof p.asesmen === "object") ? p.asesmen : {};
    await cfgSet(ns, "rapor", { persenSumatif: ps, persenSAS: pa, sasAsesmen: Array.isArray(p.sasAsesmen) ? p.sasAsesmen : null, asesmen });
    return { status:"success" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// SISWA
// ================================================================
export async function getSiswa(ns = "") {
  try {
    const rows = await sbList("siswa", { ns }, "nisn,nama,kelas");
    return { status:"success", data: rows.map(d => ({ nisn:d.nisn, nama:d.nama||"", kelas:d.kelas||"" })) };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getSiswaByNISN({ nisn }, ns = "") {
  try {
    const n = String(nisn).trim();
    const doc = await sbOne("siswa", { ns, nisn: n });
    if (!doc) return { status:"error", message:"NISN tidak ditemukan" };
    return { status:"success", data:{ nisn: doc.nisn||n, nama: doc.nama||"", kelas: doc.kelas||"" } };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function tambahSiswa({ nisn, nama, kelas }, ns = "") {
  try {
    const n = String(nisn).trim();
    const existing = await sbOne("siswa", { ns, nisn: n }, "nisn");
    if (existing) return { status:"error", message:"NISN sudah terdaftar!" };
    await sbUpsert("siswa", {
      ns, nisn: n, nama: String(nama).trim(), kelas: String(kelas).trim(),
      terdaftar: new Date().toLocaleString("id-ID"),
    }, "ns,nisn");
    return { status:"success", message:"Siswa berhasil ditambahkan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusSiswa({ nisn }, ns = "") {
  try {
    await sbDelete("siswa", { ns, nisn: String(nisn).trim() });
    return { status:"success", message:"Siswa berhasil dihapus" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// TOKEN
// ================================================================
export async function validasiToken({ mapel, asesmen, token }, ns = "") {
  try {
    const doc = await sbOne("token", { ns, mapel, asesmen });
    return cekToken(doc, token);
  } catch(e) { return { status:"error", message:e.message }; }
}
function cekToken(doc, token) {
  if (!doc) return { status:"error", message:"Token tidak ditemukan." };
  if (String(doc.token || "").toUpperCase() !== String(token).toUpperCase())
    return { status:"error", message:"Token tidak sesuai." };
  if (doc.aktif !== "TRUE")
    return { status:"error", aktif:"FALSE", message:"Token sedang dinonaktifkan oleh guru." };
  return { status:"success", aktif:"TRUE", message:"Token valid dan aktif." };
}
export async function getDaftarToken(ns = "") {
  try {
    const rows = await sbList("token", { ns });
    return { status:"success", data: rows.map(d => ({ mapel:d.mapel||"", asesmen:d.asesmen||"", token:d.token||"", aktif:d.aktif||"FALSE" })) };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Token tidak boleh sama dengan token paket lain di kelas yang sama (login siswa hanya memakai token)
async function tokenDipakaiPaketLain(ns, token, mapel, asesmen) {
  const rows = await sbList("token", { ns, token }, "mapel,asesmen");
  return rows.find(r => !(r.mapel === mapel && r.asesmen === asesmen)) || null;
}
export async function simpanToken({ mapel, asesmen, token }, ns = "") {
  try {
    const t = normToken(token);
    const a = normAsesmen(asesmen);
    if (!t) return { status:"error", message:"Token tidak boleh kosong." };
    if (!a) return { status:"error", message:"Nama asesmen tidak boleh kosong." };
    const dup = await tokenDipakaiPaketLain(ns, t, mapel, a);
    if (dup) return { status:"error", message:`Token "${t}" sudah dipakai ${dup.mapel} - ${dup.asesmen}. Gunakan token lain.` };
    await sbUpsert("token", { ns, mapel, asesmen: a, token: t, aktif:"TRUE" }, "ns,mapel,asesmen");
    return { status:"success", message:"Token disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Login siswa: cari paket (mapel + asesmen) dari token saja
export async function cariToken({ token }, ns = "") {
  try {
    const t = normToken(token);
    if (!t) return { status:"error", message:"Token harus diisi." };
    const rows = await sbList("token", { ns, token: t }, "mapel,asesmen,aktif");
    if (rows.length === 0) return { status:"error", message:"Token tidak ditemukan." };
    return { status:"success", data: rows.map(r => ({ mapel: r.mapel, asesmen: r.asesmen, aktif: r.aktif || "FALSE" })) };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function updateTokenStatus({ mapel, asesmen, token, status }, ns = "") {
  try {
    const doc = await sbOne("token", { ns, mapel, asesmen }, "mapel");
    if (!doc) return { status:"error", message:"Token tidak ditemukan." };
    await rest("PATCH", "token", { params: eq({ ns, mapel, asesmen }), body: { aktif: String(status).toUpperCase() }, prefer: "return=minimal" });
    return { status:"success", aktif: String(status).toUpperCase(), message:`Token berhasil di${status==="TRUE"?"aktifkan":"nonaktifkan"}.` };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusToken({ mapel, asesmen }, ns = "") {
  try {
    await sbDelete("token", { ns, mapel, asesmen });
    return { status: "success", message: "Token berhasil dihapus." };
  } catch(e) { return { status: "error", message: e.message }; }
}
export async function editToken({ mapel, asesmen, tokenLama, tokenBaru }, ns = "") {
  try {
    const doc = await sbOne("token", { ns, mapel, asesmen });
    if (!doc) return { status:"error", message:"Token tidak ditemukan." };
    if (String(doc.token || "").toUpperCase() !== normToken(tokenLama))
      return { status:"error", message:"Token lama tidak sesuai." };
    const baru = normToken(tokenBaru);
    if (!baru) return { status:"error", message:"Token tidak boleh kosong." };
    const dup = await tokenDipakaiPaketLain(ns, baru, mapel, asesmen);
    if (dup) return { status:"error", message:`Token "${baru}" sudah dipakai ${dup.mapel} - ${dup.asesmen}. Gunakan token lain.` };
    await rest("PATCH", "token", { params: eq({ ns, mapel, asesmen }), body: { token: baru }, prefer: "return=minimal" });
    return { status:"success", message:"Token berhasil diubah." };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// SOAL
// ================================================================
const soalDariRow = (r) => ({
  id: r.id, soal: r.soal || "", gambar: r.gambar || "", jenisSoal: r.jenis_soal || "",
  opsi: r.opsi || "[]", jawabanBenar: r.jawaban_benar || "[]", point: Number(r.point) || 0,
  jawabanReferensi: r.jawaban_referensi || "", mapel: r.mapel, asesmen: r.asesmen,
  pilihan: r.pilihan || "[]", stimulus: r.stimulus || "", stimulusJudul: r.stimulus_judul || "",
  stimulusId: r.stimulus_id || "", tp: r.tp || "",
});
const soalKeRow = (ns, p, id) => ({
  ns, mapel: p.mapel, asesmen: p.asesmen, id,
  soal: p.soal ?? "", gambar: p.gambar || "", jenis_soal: p.jenisSoal || "",
  opsi: p.opsi || "[]", jawaban_benar: p.jawabanBenar || "[]", point: Number(p.point) || 0,
  jawaban_referensi: p.jawabanReferensi || "", pilihan: p.pilihan || "[]",
  stimulus: p.stimulus || "", stimulus_judul: p.stimulusJudul || "", stimulus_id: p.stimulusId || "",
  tp: String(p.tp || "").trim(),
});

export async function getSoal({ mapel, asesmen, token }, ns = "") {
  try {
    // Token & soal diambil serentak (2 permintaan paralel) agar cepat saat banyak siswa masuk bersamaan
    const [tokenDoc, rows] = await Promise.all([
      sbOne("token", { ns, mapel, asesmen }),
      sbList("soal", { ns, mapel, asesmen }),
    ]);
    const validasi = cekToken(tokenDoc, token);
    if (validasi.status !== "success") return validasi;
    const soalList = rows.map(soalDariRow);
    if (soalList.length === 0) return { status:"error", message:`Belum ada soal untuk ${mapel} - ${asesmen}.` };

    const objektif = soalList.filter(s => s.jenisSoal !== "Uraian/Esai");
    const urai     = soalList.filter(s => s.jenisSoal === "Uraian/Esai");

    // Acak soal objektif per unit; soal dengan stimulus bersama tetap berurutan
    const urutAsli = (arr) => arr.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const unit = [];
    const grup = new Map();
    for (const s of urutAsli(objektif)) {
      if (s.stimulusId) {
        if (!grup.has(s.stimulusId)) { const u = []; grup.set(s.stimulusId, u); unit.push(u); }
        grup.get(s.stimulusId).push(s);
      } else unit.push([s]);
    }
    for (let i = unit.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unit[i], unit[j]] = [unit[j], unit[i]];
    }
    return { status:"success", soal:[...unit.flat(), ...urutAsli(urai)] };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getSoalGuru({ mapel, asesmen }, ns = "") {
  try {
    const rows = await sbList("soal", { ns, mapel, asesmen });
    return { status:"success", soal: rows.map(soalDariRow) };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Ringan: hanya id, asesmen, tp (tanpa gambar/teks soal) untuk Rekap TP
export async function getTPSoalMapel(mapel, ns = "") {
  try {
    const rows = await sbList("soal", { ns, mapel }, "id,asesmen,tp");
    const per = {};
    for (const r of rows) (per[r.asesmen] = per[r.asesmen] || []).push({ id: r.id, tp: r.tp || "" });
    return { status:"success", data: per };
  } catch(e) { return { status:"error", message:e.message, data:{} }; }
}
export async function tambahSoal(p, ns = "") {
  try {
    const id = genId();
    await sbUpsert("soal", soalKeRow(ns, { ...p, asesmen: normAsesmen(p.asesmen) }, id), "ns,mapel,asesmen,id");
    return { status:"success", message:"Soal berhasil disimpan", id };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function editSoal(p, ns = "") {
  try {
    const row = soalKeRow(ns, p, p.id);
    await sbUpsert("soal", row, "ns,mapel,asesmen,id");
    return { status:"success", message:"Soal berhasil diperbarui." };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Terapkan judul + isi stimulus ke SEMUA soal yang memakai stimulusId yang sama
export async function updateStimulusGrup({ mapel, asesmen, stimulusId, stimulus, stimulusJudul }, ns = "") {
  try {
    if (!stimulusId) return { status:"success", diperbarui:0 };
    const rows = await rest("PATCH", "soal", {
      params: { ...eq({ ns, mapel, asesmen, stimulus_id: stimulusId }), select: "id" },
      body: { stimulus: stimulus || "", stimulus_judul: stimulusJudul || "" },
      prefer: "return=representation",
    });
    return { status:"success", diperbarui: (rows || []).length };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusSoal({ id, mapel, asesmen }, ns = "") {
  try {
    await sbDelete("soal", { ns, mapel, asesmen, id });
    return { status:"success", message:"Soal berhasil dihapus." };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// HASIL UJIAN
// ================================================================
const hasilDariRow = (r) => ({ id: r.id, ...(r.data || {}) });

export async function simpanHasil(p, ns = "") {
  try {
    const waktu = p.waktu || new Date().toLocaleString("id-ID");
    const adaEsai = p.adaEsai === true || p.adaEsai === "true";
    const adaIsian = p.adaIsian === true || p.adaIsian === "true";
    const docId = hasilDocId(p.nisn, p.mapel, p.asesmen, waktu);
    const data = {
      nama:p.nama||"", nisn:String(p.nisn||""), noAbsen:String(p.noAbsen||""),
      mapel:p.mapel||"", asesmen:p.asesmen||"",
      skorObjektif:Number(p.nilai||0), skorEsai:"",
      nilaiAkhir: (adaEsai || adaIsian) ? "" : Number(p.nilai||0),
      token:p.token||"", waktu, adaEsai: adaEsai?"TRUE":"FALSE",
      jawabanEsai:p.jawabanEsai||"", detailSkorEsai:"",
      detailJawaban:p.detailJawaban||"",
      adaIsian: adaIsian?"TRUE":"FALSE",
      jawabanIsian:p.jawabanIsian||"", detailSkorIsian:"",
      poinOtomatis:Number(p.poinOtomatis||0),
      poinMaksOtomatis:Number(p.poinMaksOtomatis||0),
      poinMaksIsian:Number(p.poinMaksIsian||0),
    };
    await sbUpsert("hasil", { ns, id: docId, mapel: data.mapel, asesmen: data.asesmen, nisn: data.nisn, data }, "ns,id");
    return { status:"success", message:"Hasil berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getHasilPerMapel({ mapel }, ns = "") {
  try {
    const rows = await sbList("hasil", { ns, mapel });
    return { status:"success", data: rows.map(hasilDariRow) };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getHasil(ns = "") {
  try {
    const rows = await sbList("hasil", { ns });
    return { status:"success", data: rows.map(hasilDariRow) };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusHasil({ nisn, mapel, asesmen, waktu }, ns = "") {
  try {
    await sbDelete("hasil", { ns, id: hasilDocId(nisn, mapel, asesmen, waktu) });
    return { status:"success", message:"Data hasil berhasil dihapus." };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Gabung sebagian field ke hasil yang sudah ada (tidak menimpa field lain)
async function mergeHasil(ns, id, patch) {
  const n = await rest("POST", "rpc/hasil_merge", { body: { p_ns: ns, p_id: id, p_patch: patch } });
  if (!n) throw new Error("Data hasil tidak ditemukan (mungkin sudah dihapus).");
}
export async function simpanKoreksiEsai({ nisn, mapel, asesmen, waktu, skorEsai, detailSkorEsai }, ns = "") {
  try {
    await mergeHasil(ns, hasilDocId(nisn, mapel, asesmen, waktu), {
      skorEsai: Number(skorEsai||0), detailSkorEsai: detailSkorEsai||"",
    });
    return { status:"success", message:"Koreksi berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}
// Koreksi gabungan: isian singkat (Benar/Salah) dan/atau uraian. Hanya field yang dikirim yang diperbarui.
export async function simpanKoreksiLengkap({ nisn, mapel, asesmen, waktu, skorEsai, detailSkorEsai, detailSkorIsian, skorObjektif }, ns = "") {
  try {
    const patch = {};
    if (skorEsai !== undefined)        patch.skorEsai = Number(skorEsai||0);
    if (detailSkorEsai !== undefined)  patch.detailSkorEsai = detailSkorEsai||"";
    if (detailSkorIsian !== undefined) patch.detailSkorIsian = detailSkorIsian||"";
    if (skorObjektif !== undefined)    patch.skorObjektif = Number(skorObjektif||0);
    if (Object.keys(patch).length === 0) return { status:"success", message:"Tidak ada perubahan" };
    await mergeHasil(ns, hasilDocId(nisn, mapel, asesmen, waktu), patch);
    return { status:"success", message:"Koreksi berhasil disimpan" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// SESI UJIAN TERKUNCI — per kelas (ns)
// Hanya status kunci + log pelanggaran yang disimpan di server (kecil).
// Jawaban siswa TETAP di localStorage perangkat siswa.
// status: "terkunci" | "disetujui" | "ditolak" | "dilanjutkan"
// ================================================================
function sesiDocId(nisn, mapel, asesmen) {
  const safe = (s) => String(s).replace(/[^a-zA-Z0-9]/g, "_");
  return `${safe(String(nisn).trim())}_${safe(mapel)}_${safe(asesmen)}`.substring(0, 200);
}
const sesiDariRow = (r) => ({
  id: r.id, nisn: r.nisn || "", nama: r.nama || "", noAbsen: r.no_absen || "",
  mapel: r.mapel || "", asesmen: r.asesmen || "", status: r.status || "",
  jenis: r.jenis || "", lamaDetik: Number(r.lama_detik) || 0,
  soalKe: Number(r.soal_ke) || 0, totalSoal: Number(r.total_soal) || 0,
  log: r.log || "[]", dikunciPada: r.dikunci_pada || "", diputuskanPada: r.diputuskan_pada || "",
});
export async function kunciSesi({ nisn, nama, noAbsen, mapel, asesmen, jenis, lamaDetik, soalKe, totalSoal, log }, ns = "") {
  try {
    await sbUpsert("sesi", {
      ns, id: sesiDocId(nisn, mapel, asesmen),
      nisn: String(nisn).trim(), nama: nama || "", no_absen: String(noAbsen || ""),
      mapel, asesmen, status: "terkunci",
      jenis: jenis || "", lama_detik: Number(lamaDetik) || 0,
      soal_ke: Number(soalKe) || 0, total_soal: Number(totalSoal) || 0,
      log: JSON.stringify(log || []),
      dikunci_pada: new Date().toLocaleString("id-ID"), diputuskan_pada: "",
    }, "ns,id");
    return { status:"success" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getSesi({ nisn, mapel, asesmen }, ns = "") {
  try {
    const row = await sbOne("sesi", { ns, id: sesiDocId(nisn, mapel, asesmen) });
    return { status:"success", data: row ? sesiDariRow(row) : null };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function getDaftarSesi(ns = "") {
  try {
    const rows = await sbList("sesi", { ns });
    return { status:"success", data: rows.map(sesiDariRow) };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function putuskanSesi({ nisn, mapel, asesmen, status }, ns = "") {
  try {
    const id = sesiDocId(nisn, mapel, asesmen);
    const row = await sbOne("sesi", { ns, id }, "id");
    if (!row) return { status:"error", message:"Data sesi tidak ditemukan." };
    await rest("PATCH", "sesi", { params: eq({ ns, id }), body: { status, diputuskan_pada: new Date().toLocaleString("id-ID") }, prefer: "return=minimal" });
    return { status:"success" };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function hapusSesi({ nisn, mapel, asesmen }, ns = "") {
  try {
    await sbDelete("sesi", { ns, id: sesiDocId(nisn, mapel, asesmen) });
    return { status:"success" };
  } catch(e) { return { status:"error", message:e.message }; }
}

// ================================================================
// STATISTIK
// ================================================================
export async function getStats(ns = "") {
  try {
    const [siswa, hasil, statsDoc] = await Promise.all([
      sbList("siswa", { ns }, "nisn"),
      sbList("hasil", { ns }, "id"),
      cfgGet(ns, "stats"),
    ]);
    return { status:"success", data:{ siswa:siswa.length, soal:statsDoc?.jumlahSoal || 0, hasil:hasil.length } };
  } catch(e) { return { status:"error", message:e.message }; }
}
export async function updateSoalCounter(delta, ns = "") {
  try {
    const doc = await cfgGet(ns, "stats");
    const cur = doc?.jumlahSoal || 0;
    await cfgSet(ns, "stats", { jumlahSoal: Math.max(0, cur + delta) });
  } catch {}
}

// ================================================================
// MANAJEMEN KELAS (tabel "kelas")
// ================================================================
const KELAS_DEFAULT_DOC = {
  id        : "kelas6",
  namaKelas : "Kelas 6",
  tingkat   : "6",
  password  : "guru123",
  namespace : "",
  isDefault : true,
};

export async function getKelasList() {
  try {
    const rows = await sbList("kelas");
    const list = rows.map(d => ({
      id        : d.id,
      namaKelas : d.nama_kelas || "",
      tingkat   : d.tingkat    || "",
      password  : d.password   || "",
      namespace : (d.namespace !== undefined && d.namespace !== null) ? d.namespace : d.id + "_ns",
      isDefault : d.is_default === true,
      createdAt : d.created_at || "",
    }));
    if (!list.some(k => k.isDefault)) list.unshift(KELAS_DEFAULT_DOC);
    list.sort((a, b) => (a.isDefault ? -1 : b.isDefault ? 1 : (a.tingkat||"9").localeCompare(b.tingkat||"9")));
    return { status: "success", data: list };
  } catch(e) {
    return { status: "success", data: [KELAS_DEFAULT_DOC] };
  }
}
export async function tambahKelas({ namaKelas, tingkat, password, namespace }) {
  try {
    const id = "kelas_" + Date.now();
    const ns = namespace || id + "_ns";
    await sbUpsert("kelas", {
      id, nama_kelas: String(namaKelas).trim(), tingkat: String(tingkat || ""),
      password: String(password).trim(), namespace: ns, is_default: false,
      created_at: new Date().toISOString(),
    }, "id");
    return { status: "success", id, namespace: ns };
  } catch(e) { return { status: "error", message: e.message }; }
}
export async function editKelas({ id, namaKelas, tingkat, password, isDefault }) {
  try {
    const body = isDefault
      ? { password: String(password).trim() }
      : { nama_kelas: String(namaKelas).trim(), tingkat: String(tingkat || ""), password: String(password).trim() };
    if (isDefault) {
      // Kelas utama mungkin belum ada barisnya → pastikan ada lalu ubah sandi
      await ensureKelas6();
    }
    await rest("PATCH", "kelas", { params: eq({ id }), body, prefer: "return=minimal" });
    return { status: "success" };
  } catch(e) { return { status: "error", message: e.message }; }
}
export async function hapusKelas({ id }) {
  try {
    await sbDelete("kelas", { id });
    return { status: "success" };
  } catch(e) { return { status: "error", message: e.message }; }
}
export async function ensureKelas6() {
  try {
    await sbUpsert("kelas", {
      id: "kelas6", nama_kelas: "Kelas 6", tingkat: "6", password: "guru123",
      namespace: "", is_default: true, created_at: new Date().toISOString(),
    }, "id", true);
    return { status: "success" };
  } catch(e) { return { status: "error", message: e.message }; }
}
