-- ================================================================
-- Skema Supabase — Portal Ujian Digital (klon)
-- Jalankan SEKALI di Supabase → SQL Editor → New query → Run
-- Kolom "ns" = namespace kelas (sama dengan di aplikasi lama; kelas utama = '')
-- ================================================================

create table if not exists config (
  ns   text not null default '',
  key  text not null,                       -- pengaturan | bobot | mapel | asesmen | kkm | stats
  data jsonb not null default '{}'::jsonb,
  primary key (ns, key)
);

create table if not exists siswa (
  ns        text not null default '',
  nisn      text not null,
  nama      text not null default '',
  kelas     text not null default '',
  terdaftar text not null default '',
  primary key (ns, nisn)
);

create table if not exists token (
  ns      text not null default '',
  mapel   text not null,
  asesmen text not null,
  token   text not null default '',
  aktif   text not null default 'FALSE',    -- 'TRUE' | 'FALSE' (sama seperti aplikasi lama)
  primary key (ns, mapel, asesmen)
);

create table if not exists soal (
  ns                text not null default '',
  mapel             text not null,
  asesmen           text not null,
  id                text not null,
  soal              text not null default '',
  gambar            text not null default '',
  jenis_soal        text not null default '',
  opsi              text not null default '[]',
  jawaban_benar     text not null default '[]',
  point             numeric not null default 0,
  jawaban_referensi text not null default '',
  pilihan           text not null default '[]',
  stimulus          text not null default '',
  stimulus_judul    text not null default '',
  stimulus_id       text not null default '',
  created_at        timestamptz not null default now(),
  primary key (ns, mapel, asesmen, id)
);
create index if not exists soal_paket_idx on soal (ns, mapel, asesmen);

create table if not exists hasil (
  ns         text not null default '',
  id         text not null,
  mapel      text not null default '',
  asesmen    text not null default '',
  nisn       text not null default '',
  data       jsonb not null default '{}'::jsonb,   -- isi hasil persis seperti dokumen Firestore
  created_at timestamptz not null default now(),
  primary key (ns, id)
);
create index if not exists hasil_mapel_idx on hasil (ns, mapel);

create table if not exists kelas (
  id         text primary key,
  nama_kelas text not null default '',
  tingkat    text not null default '',
  password   text not null default '',
  namespace  text not null default '',
  is_default boolean not null default false,
  created_at text not null default ''
);

-- Gabung (merge) sebagian field hasil, dipakai saat guru menyimpan koreksi
create or replace function hasil_merge(p_ns text, p_id text, p_patch jsonb)
returns integer language plpgsql as $$
declare n integer;
begin
  update hasil set data = coalesce(data, '{}'::jsonb) || p_patch
   where ns = p_ns and id = p_id;
  get diagnostics n = row_count;
  return n;
end $$;

-- ----------------------------------------------------------------
-- Hak akses (RLS)
-- CATATAN: Tahap A ini meniru perilaku aplikasi lama (tanpa login Supabase):
-- siapa pun yang memegang anon key dapat membaca/menulis tabel ini.
-- Ini SAMA tingkat keamanannya dengan versi Firestore sekarang. Pengamanan
-- sebenarnya (login guru + penilaian di server) adalah tahap B.
-- ----------------------------------------------------------------
alter table config enable row level security;
alter table siswa  enable row level security;
alter table token  enable row level security;
alter table soal   enable row level security;
alter table hasil  enable row level security;
alter table kelas  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['config','siswa','token','soal','hasil','kelas'] loop
    execute format('drop policy if exists akses_aplikasi on %I', t);
    execute format('create policy akses_aplikasi on %I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;
