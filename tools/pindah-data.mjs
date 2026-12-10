// ================================================================
// pindah-data.mjs — Salin data Firestore → Supabase (HANYA MEMBACA Firestore)
// Jalankan di komputer Anda (Node 18+):
//   set SUPABASE_URL=https://xxxx.supabase.co
//   set SUPABASE_SERVICE_KEY=eyJ...   (service_role key, JANGAN dimasukkan ke aplikasi/Vercel)
//   node tools/pindah-data.mjs --dry-run        (hanya hitung, tidak menulis)
//   node tools/pindah-data.mjs                  (salin semua)
//   node tools/pindah-data.mjs --tanpa-hasil    (salin soal/siswa/token/config saja)
//   node tools/pindah-data.mjs --tanpa-kelas    (jangan salin tabel kelas & sandi guru)
// ================================================================
const FB_PROJECT = process.env.FIREBASE_PROJECT_ID || "ujian-digital";
const FB_KEY     = process.env.FIREBASE_API_KEY || "AIzaSyCnwRmJCv15nV2lFvZT8HhAzpq0a6s8rl0";
const FB_BASE    = process.env.FIRESTORE_BASE || `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;
const SB_URL     = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_SERVICE = process.env.SUPABASE_SERVICE_KEY || "";
const DRY        = process.argv.includes("--dry-run");
const TANPA_HASIL = process.argv.includes("--tanpa-hasil");
const TANPA_KELAS = process.argv.includes("--tanpa-kelas");

if (!DRY && (!SB_URL || !SB_SERVICE)) {
  console.error("Isi SUPABASE_URL dan SUPABASE_SERVICE_KEY dulu (atau pakai --dry-run)."); process.exit(1);
}

// ── Baca Firestore (REST, hanya GET) ─────────────────────────────
function fromFV(fv) {
  if (!fv) return null;
  if ("nullValue" in fv) return null;
  if ("booleanValue" in fv) return fv.booleanValue;
  if ("integerValue" in fv) return Number(fv.integerValue);
  if ("doubleValue" in fv) return fv.doubleValue;
  if ("stringValue" in fv) return fv.stringValue;
  if ("timestampValue" in fv) return fv.timestampValue;
  if ("arrayValue" in fv) return (fv.arrayValue.values || []).map(fromFV);
  if ("mapValue" in fv) return fieldsToObj(fv.mapValue.fields || {});
  return null;
}
const fieldsToObj = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromFV(v)]));

async function fsList(collection) {
  const docs = []; let pageToken = null;
  do {
    const url = `${FB_BASE}/${collection}?key=${FB_KEY}&pageSize=300` + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
    const r = await fetch(url);
    if (r.status === 404) return docs;
    if (!r.ok) throw new Error(`Firestore LIST ${collection}: ${r.status}`);
    const j = await r.json();
    for (const d of j.documents || []) docs.push({ id: d.name.split("/").pop(), ...fieldsToObj(d.fields || {}) });
    pageToken = j.nextPageToken || null;
  } while (pageToken);
  return docs;
}
async function fsGet(path) {
  const r = await fetch(`${FB_BASE}/${path}?key=${FB_KEY}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Firestore GET ${path}: ${r.status}`);
  const d = await r.json();
  return d.fields ? { id: d.name.split("/").pop(), ...fieldsToObj(d.fields) } : null;
}

// ── Tulis Supabase ───────────────────────────────────────────────
const stat = {};
async function tulis(table, rows, conflict) {
  stat[table] = (stat[table] || 0) + rows.length;
  if (DRY || rows.length === 0) return;
  for (let i = 0; i < rows.length; i += 200) {
    const r = await fetch(`${SB_URL}/rest/v1/${table}?on_conflict=${conflict}`, {
      method: "POST",
      headers: { apikey: SB_SERVICE, ...(SB_SERVICE.startsWith("eyJ") ? { Authorization: `Bearer ${SB_SERVICE}` } : {}), "Content-Type": "application/json",
                 Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 200)),
    });
    if (!r.ok) throw new Error(`Supabase ${table}: ${r.status} ${await r.text()}`);
  }
}

// ── Aturan penamaan koleksi lama (sama dengan firestore.js) ──────
const DEFAULT_MAPEL = ["Bahasa Indonesia","Pendidikan Pancasila","IPAS","Matematika","Seni Rupa","Bahasa Madura","Pendidikan Agama Islam","PJOK"];
const DEFAULT_ASESMEN = ["Sumatif 1","Sumatif 2","Sumatif 3","Sumatif 4","Sumatif 5","Sumatif 6","Sumatif 7","Sumatif 8","Asesmen Akhir Semester"];
const col = (ns, name) => ns ? `${ns}_${name}` : name;
const cfgNs = (ns, doc) => ns ? `${ns}_config/${doc}` : `config/${doc}`;
function soalCol(ns, mapel, asesmen) {
  const m = { "Bahasa Indonesia":"BINDO","Pendidikan Pancasila":"PPKN","IPAS":"IPAS","Matematika":"MTK","Seni Rupa":"SENRUPA","Bahasa Madura":"BMADURA","Pendidikan Agama Islam":"PAI","PJOK":"PJOK" };
  const k = m[mapel] || mapel.replace(/\s+/g, "").substring(0, 8).toUpperCase();
  const base = `soal_${k}_${asesmen.replace(/\s+/g, "")}`;
  return ns ? `${ns}_${base}` : base;
}
const S = (v) => (v === undefined || v === null ? "" : String(v));

async function pindahKelas(ns) {
  console.log(`\n=== Kelas ns="${ns}" ===`);

  // config
  for (const key of ["pengaturan", "bobot", "mapel", "asesmen", "kkm", "stats"]) {
    const d = await fsGet(cfgNs(ns, key));
    if (d) { const { id, ...data } = d; await tulis("config", [{ ns, key, data }], "ns,key"); }
  }
  const mapelDoc = await fsGet(cfgNs(ns, "mapel"));
  const asesmenDoc = await fsGet(cfgNs(ns, "asesmen"));
  const daftarMapel = [...DEFAULT_MAPEL, ...(mapelDoc?.kustom || [])];
  const daftarAsesmen = [...DEFAULT_ASESMEN, ...(asesmenDoc?.kustom || [])];

  // siswa
  const siswa = await fsList(col(ns, "siswa"));
  await tulis("siswa", siswa.map(d => ({ ns, nisn: S(d.nisn || d.id), nama: S(d.nama), kelas: S(d.kelas), terdaftar: S(d.terdaftar) })), "ns,nisn");

  // token
  const token = await fsList(col(ns, "token"));
  await tulis("token", token.filter(d => d.mapel && d.asesmen).map(d => ({ ns, mapel: S(d.mapel), asesmen: S(d.asesmen), token: S(d.token).toUpperCase(), aktif: S(d.aktif) || "FALSE" })), "ns,mapel,asesmen");

  // soal: satu koleksi per mapel × asesmen
  let nSoal = 0;
  for (const mapel of daftarMapel) for (const asesmen of daftarAsesmen) {
    const docs = await fsList(soalCol(ns, mapel, asesmen));
    if (!docs.length) continue;
    nSoal += docs.length;
    await tulis("soal", docs.map(d => ({
      ns, mapel, asesmen, id: S(d.id), soal: S(d.soal), gambar: S(d.gambar), jenis_soal: S(d.jenisSoal),
      opsi: S(d.opsi) || "[]", jawaban_benar: S(d.jawabanBenar) || "[]", point: Number(d.point) || 0,
      jawaban_referensi: S(d.jawabanReferensi), pilihan: S(d.pilihan) || "[]",
      stimulus: S(d.stimulus), stimulus_judul: S(d.stimulusJudul), stimulus_id: S(d.stimulusId),
    })), "ns,mapel,asesmen,id");
  }
  console.log(`  siswa ${siswa.length}, token ${token.length}, soal ${nSoal}`);

  // hasil
  if (!TANPA_HASIL) {
    const hasil = await fsList(col(ns, "hasil"));
    await tulis("hasil", hasil.map(d => { const { id, ...data } = d;
      return { ns, id, mapel: S(d.mapel), asesmen: S(d.asesmen), nisn: S(d.nisn), data }; }), "ns,id");
    console.log(`  hasil ${hasil.length}`);
  }
}

(async () => {
  console.log(DRY ? "MODE UJI (tidak menulis apa pun)" : "Menyalin ke Supabase...");
  const kelas = await fsList("admin_kelas");
  const nsList = new Set([""]);
  for (const k of kelas) if (k.namespace !== undefined && k.namespace !== null) nsList.add(k.namespace); else nsList.add(k.id + "_ns");
  if (!TANPA_KELAS) {
    await tulis("kelas", kelas.map(d => ({
      id: d.id, nama_kelas: S(d.namaKelas), tingkat: S(d.tingkat), password: S(d.password),
      namespace: (d.namespace !== undefined && d.namespace !== null) ? S(d.namespace) : d.id + "_ns",
      is_default: d.isDefault === true || d.isDefault === "true", created_at: S(d.createdAt),
    })), "id");
  }
  for (const ns of nsList) await pindahKelas(ns);
  console.log("\nRingkasan baris:", stat);
  console.log(DRY ? "Selesai (uji)." : "Selesai. Data Firestore tidak diubah.");
})().catch(e => { console.error("GAGAL:", e.message); process.exit(1); });
