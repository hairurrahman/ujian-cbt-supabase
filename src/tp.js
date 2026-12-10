// Rumus murni untuk rekap per TP (Tujuan Pembelajaran) dan rapor semester.
// Tidak bergantung pada React/DOM supaya mudah diuji.

const safeJSON = (s, fb) => { try { const v = typeof s === "string" ? JSON.parse(s) : s; return v ?? fb; } catch { return fb; } };
const bulat2 = (n) => Math.round(n * 100) / 100;

// Kode TP dibandingkan tanpa peduli huruf besar/kecil dan spasi ganda
export const kunciTP = (k) => String(k ?? "").trim().replace(/\s+/g, " ").toUpperCase();
export const rapikanTP = (k) => String(k ?? "").trim().replace(/\s+/g, " ");

// Pengelompokan nama asesmen: SAS = Sumatif Akhir Semester
export function adalahSAS(nama, daftarSAS) {
  if (Array.isArray(daftarSAS)) return daftarSAS.includes(nama);
  return /akhir\s*semester|akhir\s*tahun|\bsas\b|\bsat\b|\bpas\b|\bpat\b/i.test(String(nama || ""));
}

// Nilai akhir satu baris hasil (sama dengan rumus di Rekap Hasil)
export function nilaiAkhirHasil(h, bobotObj = 80, bobotEsai = 20) {
  const obj = Number(h.skorObjektif || 0);
  const esai = (h.skorEsai !== undefined && h.skorEsai !== "" && h.skorEsai !== null) ? Number(h.skorEsai) : null;
  const adaEsai = h.adaEsai === "TRUE" || h.adaEsai === true || (h.jawabanEsai && h.jawabanEsai !== "" && h.jawabanEsai !== "[]");
  if (!adaEsai) return obj;
  if (esai !== null) return Math.round(obj * (bobotObj / 100) + esai * (bobotEsai / 100));
  return obj;
}

// Capaian per TP dari SATU hasil ujian siswa.
// tpBySoalId: { idSoal: "kodeTP" } dari tabel soal (kebenaran utama). Cadangan: field tp di detailJawaban.
// skorFn: skorOtomatis(jenis, {opsi,jawabanBenar,jawaban,point})
// Hasil: { [kunciTP]: { kode, dapat, max, n, pending } }  — soal isian/uraian yang belum dikoreksi
// TIDAK dihitung (agar persen TP tidak anjlok), hanya dicatat di `pending`.
export function hitungTPHasil(h, tpBySoalId, skorFn) {
  const out = {};
  const detail = safeJSON(h.detailJawaban, null);
  if (!detail || typeof detail !== "object") return out;
  const isianDet = safeJSON(h.detailSkorIsian, {});
  const esaiDet = safeJSON(h.detailSkorEsai, {});
  let iIsian = 0, iEsai = 0;
  for (const [id, d] of Object.entries(detail)) {
    if (!d || typeof d !== "object") continue;
    const kode = rapikanTP((tpBySoalId && tpBySoalId[id]) || d.tp || "");
    const jenis = d.jenis;
    // Uraian tidak punya poin (nilai guru 1–10), untuk TP dihitung berbobot 10
    const pt = d.jenis === "Uraian/Esai" ? 10 : (Number(d.point) || 0);
    // indeks isian/uraian harus naik untuk SETIAP soal jenis itu, termasuk yang tanpa TP
    let dapat = null;
    if (jenis === "Isian Singkat") {
      const idx = iIsian++;
      if (isianDet[idx] !== undefined && isianDet[idx] !== null && isianDet[idx] !== "") dapat = Number(isianDet[idx]) === 1 ? pt : 0;
    } else if (jenis === "Uraian/Esai") {
      const idx = iEsai++;
      const v = esaiDet[idx];
      if (v !== undefined && v !== null && v !== "") dapat = bulat2(pt * Math.min(10, Math.max(0, Number(v) || 0)) / 10);
    } else {
      const r = skorFn(jenis, { opsi: d.opsi, jawabanBenar: d.jawabanBenar, jawaban: d.jawaban, point: pt });
      dapat = r ? r.dapat : 0;
    }
    if (!kode) continue;
    const k = kunciTP(kode);
    if (!out[k]) out[k] = { kode, dapat: 0, max: 0, n: 0, pending: 0 };
    out[k].n++;
    if (dapat === null) { out[k].pending++; continue; }
    out[k].dapat = bulat2(out[k].dapat + dapat);
    out[k].max = bulat2(out[k].max + pt);
  }
  return out;
}

// Jika siswa mengulang paket yang sama (remedial), pakai percobaan dengan nilai tertinggi
export function pilihPercobaanTerbaik(hasilList, bobotObj, bobotEsai) {
  const peta = new Map();
  for (const h of hasilList) {
    const k = [h.nisn, h.mapel, h.asesmen].join("\u0001");
    const n = nilaiAkhirHasil(h, bobotObj, bobotEsai);
    const cur = peta.get(k);
    if (!cur || n >= cur.n) peta.set(k, { h, n });
  }
  return [...peta.values()].map(x => x.h);
}

// Rekap TP satu mapel.
// soalPerAsesmen: { [asesmen]: [soal...] } (soal punya id, tp)
// Hasil: { tpList:[{kode,deskripsi,jumlahSoal}], siswa:[{nisn,nama,kelas,tp:{kunci:{persen,dapat,max,pending}}}], ringkas:{kunci:{...}} }
export function bangunRekapTP({ hasilList, soalPerAsesmen, tpMaster = [], skorFn, kktp, getKriteria, bobotObj = 80, bobotEsai = 20 }) {
  const deskr = new Map(tpMaster.map(t => [kunciTP(t.kode), t.deskripsi || ""]));
  const kodeAsli = new Map(tpMaster.map(t => [kunciTP(t.kode), rapikanTP(t.kode)]));
  const jumlahSoal = {};     // kunci → total soal bertanda TP ini di semua paket
  const tpPerAsesmen = {};   // asesmen → { idSoal: kode }
  for (const [as, list] of Object.entries(soalPerAsesmen || {})) {
    const m = {};
    for (const s of list) {
      const kode = rapikanTP(s.tp);
      if (!kode) continue;
      m[s.id] = kode;
      const k = kunciTP(kode);
      jumlahSoal[k] = (jumlahSoal[k] || 0) + 1;
      if (!kodeAsli.has(k)) kodeAsli.set(k, kode);
    }
    tpPerAsesmen[as] = m;
  }
  const terpilih = pilihPercobaanTerbaik(hasilList, bobotObj, bobotEsai);
  const siswaMap = new Map();
  for (const h of terpilih) {
    const per = hitungTPHasil(h, tpPerAsesmen[h.asesmen] || {}, skorFn);
    let s = siswaMap.get(h.nisn);
    if (!s) { s = { nisn: h.nisn, nama: h.nama || "", kelas: h.noAbsen || "", tp: {} }; siswaMap.set(h.nisn, s); }
    for (const [k, v] of Object.entries(per)) {
      if (!kodeAsli.has(k)) kodeAsli.set(k, v.kode);
      const c = s.tp[k] || (s.tp[k] = { dapat: 0, max: 0, pending: 0, n: 0 });
      c.dapat = bulat2(c.dapat + v.dapat); c.max = bulat2(c.max + v.max); c.pending += v.pending; c.n += v.n;
    }
  }
  const siswa = [...siswaMap.values()].map(s => {
    for (const c of Object.values(s.tp)) c.persen = c.max > 0 ? Math.round(c.dapat / c.max * 100) : null;
    return s;
  }).sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));

  // urutan TP: master dulu (urutan master), lalu kode lain yang ditemukan di soal/hasil
  // hanya TP yang benar-benar muncul pada soal/hasil paket yang dipilih (bukan seluruh master)
  const semua = new Set(Object.keys(jumlahSoal));
  siswa.forEach(s => Object.keys(s.tp).forEach(k => semua.add(k)));
  const urutMaster = tpMaster.map(t => kunciTP(t.kode));
  const sisa = [...semua].filter(k => !urutMaster.includes(k)).sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  const tpList = [...urutMaster.filter(k => semua.has(k)), ...sisa].map(k => ({
    kunci: k, kode: kodeAsli.get(k) || k, deskripsi: deskr.get(k) || "", jumlahSoal: jumlahSoal[k] || 0,
  }));

  const ringkas = {};
  for (const t of tpList) {
    const nilai = siswa.map(s => s.tp[t.kunci]?.persen).filter(v => v !== null && v !== undefined);
    const tercapai = nilai.filter(v => getKriteria(v, kktp) === "Baik" || getKriteria(v, kktp) === "Istimewa").length;
    ringkas[t.kunci] = {
      jumlahSiswa: nilai.length,
      rata: nilai.length ? Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length) : null,
      tercapai,
      persenTercapai: nilai.length ? Math.round(tercapai / nilai.length * 100) : null,
      sebaran: {
        "Kurang": nilai.filter(v => getKriteria(v, kktp) === "Kurang").length,
        "Memadai": nilai.filter(v => getKriteria(v, kktp) === "Memadai").length,
        "Baik": nilai.filter(v => getKriteria(v, kktp) === "Baik").length,
        "Istimewa": nilai.filter(v => getKriteria(v, kktp) === "Istimewa").length,
      },
    };
  }
  return { tpList, siswa, ringkas };
}

// Rapor semester satu mapel: rata-rata sumatif × persenSumatif + SAS × persenSAS.
// Bila salah satu komponen belum ada, nilai dihitung dari komponen yang ada (ditandai lengkap=false).
export function hitungRapor({ hasilList, persenSumatif = 70, persenSAS = 30, sasAsesmen = null, bobotObj = 80, bobotEsai = 20 }) {
  const terpilih = pilihPercobaanTerbaik(hasilList, bobotObj, bobotEsai);
  const peta = new Map();
  for (const h of terpilih) {
    let s = peta.get(h.nisn);
    if (!s) { s = { nisn: h.nisn, nama: h.nama || "", kelas: h.noAbsen || "", sumatif: [], sas: [] }; peta.set(h.nisn, s); }
    const n = nilaiAkhirHasil(h, bobotObj, bobotEsai);
    (adalahSAS(h.asesmen, sasAsesmen) ? s.sas : s.sumatif).push({ asesmen: h.asesmen, nilai: n });
  }
  const rata = (a) => a.length ? a.reduce((x, y) => x + y.nilai, 0) / a.length : null;
  return [...peta.values()].map(s => {
    const rs = rata(s.sumatif), ra = rata(s.sas);
    let nilai = null, lengkap = true;
    if (rs !== null && ra !== null) nilai = rs * persenSumatif / 100 + ra * persenSAS / 100;
    else if (rs !== null) { nilai = rs; lengkap = false; }
    else if (ra !== null) { nilai = ra; lengkap = false; }
    return { ...s, rataSumatif: rs === null ? null : Math.round(rs), nilaiSAS: ra === null ? null : Math.round(ra), nilaiRapor: nilai === null ? null : Math.round(nilai), lengkap };
  }).sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
}

// Kalimat deskripsi capaian siswa (bahan rapor)
export function deskripsiCapaian(nama, tpList, tpSiswa, kktp, getKriteria) {
  const tercapai = [], perlu = [];
  for (const t of tpList) {
    const c = tpSiswa[t.kunci];
    if (!c || c.persen === null || c.persen === undefined) continue;
    const kat = getKriteria(c.persen, kktp);
    const teks = t.deskripsi ? t.deskripsi : t.kode;
    (kat === "Baik" || kat === "Istimewa" ? tercapai : perlu).push(teks);
  }
  const gabung = (a) => a.length <= 1 ? a.join("") : a.length === 2 ? a.join(" dan ") : a.slice(0, -1).join(", ") + ", dan " + a[a.length - 1];
  const bagian = [];
  if (tercapai.length) bagian.push(`${nama} sudah mencapai tujuan pembelajaran: ${gabung(tercapai)}.`);
  if (perlu.length) bagian.push(`${nama} perlu penguatan pada: ${gabung(perlu)}.`);
  return bagian.join(" ");
}

// TP dengan capaian tertinggi dan terendah seorang siswa (untuk narasi rapor).
// Seri (persen sama) ikut semua. Bila semua TP bernilai sama, TP Rendah dikosongkan.
export function tpTertinggiTerendah(tpList, tpSiswa) {
  const ada = tpList.filter(t => tpSiswa[t.kunci] && tpSiswa[t.kunci].persen !== null && tpSiswa[t.kunci].persen !== undefined);
  if (!ada.length) return { tinggi: [], rendah: [] };
  const nilai = ada.map(t => tpSiswa[t.kunci].persen);
  const mx = Math.max(...nilai), mn = Math.min(...nilai);
  return {
    tinggi: ada.filter(t => tpSiswa[t.kunci].persen === mx),
    rendah: mx === mn ? [] : ada.filter(t => tpSiswa[t.kunci].persen === mn),
  };
}
export const teksTP = (daftar) => daftar.map(t => t.deskripsi ? `${t.kode} (${t.deskripsi})` : t.kode).join("; ");

// Label kolom sumatif: "Sumatif 4" → "S4"; nama lain disingkat
export function labelSumatif(nama) {
  const n = String(nama || "").trim();
  const m = n.match(/^(?:sumatif|sum|s)\s*[-.]?\s*(\d+)$/i) || n.match(/sumatif\s*(?:bab\s*)?(\d+)/i);
  if (m) return "S" + m[1];
  return n.length > 10 ? n.slice(0, 9) + "…" : n;
}
// Tebakan awal semester dari nama asesmen
export function tebakSemester(nama) {
  if (/ganjil/i.test(nama)) return "ganjil";
  if (/genap/i.test(nama)) return "genap";
  return "";
}
