-- UJI RLS: guru B (lulus) tidak boleh nampak/ubah/padam data guru A, dan pengguna tanpa log masuk (anon) tiada akses.
-- Cara jalan: Supabase -> SQL Editor (atau MCP execute_sql) -> tampal seluruh fail -> Run.
-- Selalu berakhir dengan RAISE EXCEPTION 'UJI RLS: ...' supaya SEMUA data ujian dibatalkan (tiada apa-apa tertinggal).
--   "UJI RLS: LULUS (n semakan)"  = selamat
--   "UJI RLS: GAGAL ..."          = ada kebocoran, JANGAN gabung perubahan; baiki polisi dahulu
-- Jalankan setiap kali jadual/lajur/polisi/fungsi pangkalan data ditambah atau diubah.
-- Jadual baharu: tambah ke senarai `semak_baca` dan blok "A cipta data" di bawah.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  k uuid; m uuid; t uuid; p uuid; r record; n int; gagal text := ''; jum int := 0;
  semak_baca text[] := array['kelas','murid','kelas_murid','kehadiran','tugasan','status_tugasan','catatan','penilaian','markah','buku','jadual','tetapan_guru','pbd_item','pbd_sub','pbd_tp','pbd_tp_sub','pengajaran','pengajaran_sub','tindakan_notif','kelas_tetapan','laporan_masalah'];
  tbl text;

begin
  -- ===== 0. Struktur: setiap jadual awam mesti ada RLS; anon tiada hak jadual =====
  for r in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    gagal := gagal || '[RLS mati: ' || r.relname || '] '; end loop;
  jum := jum + 1;
  for r in select table_name from information_schema.role_table_grants
           where table_schema = 'public' and grantee = 'anon' loop
    gagal := gagal || '[anon ada hak: ' || r.table_name || '] '; end loop;
  jum := jum + 1;

  -- ===== 1. Cipta 2 guru lulus + data guru A (sebagai superuser, dibatalkan di hujung) =====
  insert into auth.users(id,instance_id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
    (a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','uji.a@contoh.my','{"provider":"email"}',jsonb_build_object('kod',(select kod_daftar from public.tetapan limit 1)),now(),now()),
    (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','uji.b@contoh.my','{"provider":"email"}',jsonb_build_object('kod',(select kod_daftar from public.tetapan limit 1)),now(),now());
  insert into auth.users(id,instance_id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
    (adm,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','uji.c@contoh.my','{"provider":"email"}',jsonb_build_object('kod',(select kod_daftar from public.tetapan limit 1)),now(),now());
  update public.profil set status = 'lulus' where id in (a, b, adm);
  update public.profil set peranan = 'admin' where id = adm;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.kelas(nama, subjek) values ('UJI-A','Matematik') returning id into k;
  insert into public.murid(nama) values ('Murid Uji A') returning id into m;
  insert into public.kelas_murid(kelas_id, murid_id, no_giliran) values (k, m, 1);
  insert into public.kehadiran(kelas_id, murid_id, tarikh, hadir) values (k, m, current_date, true);
  insert into public.tugasan(kelas_id, tajuk, jenis) values (k, 'Tugasan A', 'kr') returning id into t;
  insert into public.status_tugasan(tugasan_id, murid_id, siap) values (t, m, true);
  insert into public.catatan(murid_id, teks) values (m, 'rahsia A');
  insert into public.penilaian(kelas_id, jenis, tajuk, markah_penuh) values (k, 'kuiz', 'Kuiz A', 10) returning id into p;
  insert into public.markah(penilaian_id, murid_id, markah) values (p, m, 5);
  insert into public.buku(kelas_id, nama) values (k, 'Buku A');
  insert into public.jadual(hari, waktu, kelas_id) values (1, 1, k);
  insert into public.tindakan_notif(murid_id, kelas_id, jenis, tahap, tindakan) values (m, k, 'lama', 1, 'uji');
  insert into public.laporan_masalah(mesej, versi) values ('laporan A', '102');
  -- A sendiri mesti nampak datanya (jika tidak, ujian B tidak bermakna)
  select count(*) into n from public.kelas where id = k; jum := jum + 1;
  if n <> 1 then gagal := gagal || '[A tak nampak kelas sendiri] '; end if;
  select count(*) into n from public.kehadiran where kelas_id = k; jum := jum + 1;
  if n <> 1 then gagal := gagal || '[A tak nampak kehadiran sendiri] '; end if;

  -- ===== 2. Guru B (lulus): tidak nampak / tidak boleh ubah / padam / tambah ke data A =====
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  foreach tbl in array semak_baca loop
    execute format('select count(*) from public.%I', tbl) into n; jum := jum + 1;
    if n <> 0 then gagal := gagal || '[B nampak ' || n || ' baris ' || tbl || '] '; end if;
  end loop;

  update public.kelas set nama = 'DIRAMPAS' where id = k; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B ubah kelas A] '; end if;
  update public.murid set nama = 'DIRAMPAS' where id = m; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B ubah murid A] '; end if;
  update public.kehadiran set hadir = false where kelas_id = k; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B ubah kehadiran A] '; end if;
  update public.catatan set teks = 'DIRAMPAS' where murid_id = m; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B ubah catatan A] '; end if;
  delete from public.kelas where id = k; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B padam kelas A] '; end if;
  delete from public.murid where id = m; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B padam murid A] '; end if;

  -- tambah rekod ke kelas/murid/tugasan A mesti disekat
  begin insert into public.kehadiran(kelas_id, murid_id, tarikh, hadir) values (k, m, current_date - 1, true);
        gagal := gagal || '[B tambah kehadiran ke kelas A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.kelas_murid(kelas_id, murid_id, no_giliran) values (k, m, 9);
        gagal := gagal || '[B sisip kelas_murid ke A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.tugasan(kelas_id, tajuk, jenis) values (k, 'Palsu', 'kr');
        gagal := gagal || '[B tambah tugasan ke kelas A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.status_tugasan(tugasan_id, murid_id, siap) values (t, m, false);
        gagal := gagal || '[B tanda status_tugasan A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.catatan(murid_id, teks) values (m, 'palsu');
        gagal := gagal || '[B tulis catatan murid A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.markah(penilaian_id, murid_id, markah) values (p, m, 1);
        gagal := gagal || '[B beri markah penilaian A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.buku(kelas_id, nama) values (k, 'Palsu');
        gagal := gagal || '[B tambah buku ke kelas A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.jadual(hari, waktu, kelas_id) values (2, 1, k);
        gagal := gagal || '[B letak kelas A dalam jadual] '; exception when others then null; end; jum := jum + 1;

  -- laporan_masalah: B tidak boleh hantar atas nama A, tidak boleh pintas 'selesai', tidak boleh ubah/padam laporan A
  begin insert into public.laporan_masalah(guru_id, mesej) values (a, 'palsu atas nama A');
        gagal := gagal || '[B hantar laporan atas nama A] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.laporan_masalah(mesej, selesai) values ('pintas', true);
        gagal := gagal || '[B hantar laporan terus selesai] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.laporan_masalah(mesej) values ('   ');
        gagal := gagal || '[mesej kosong diterima] '; exception when others then null; end; jum := jum + 1;
  begin insert into public.laporan_masalah(mesej) values (repeat('x', 1001));
        gagal := gagal || '[mesej > 1000 aksara diterima] '; exception when others then null; end; jum := jum + 1;
  update public.laporan_masalah set selesai = true where guru_id = a; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B tanda laporan A selesai] '; end if;
  begin delete from public.laporan_masalah where guru_id = a; get diagnostics n = row_count;
        if n <> 0 then gagal := gagal || '[B padam laporan A] '; end if;
  exception when insufficient_privilege then null; end; jum := jum + 1;
  insert into public.laporan_masalah(mesej, versi) values ('laporan B', '102');
  select count(*) into n from public.laporan_masalah; jum := jum + 1;
  if n <> 1 then gagal := gagal || '[B nampak ' || n || ' laporan (patut 1: miliknya)] '; end if;
  update public.laporan_masalah set selesai = true where guru_id = b; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B tanda laporan sendiri selesai (hak admin)] '; end if;

  -- fungsi ringkasan (RPC) atas kelas A mesti kosong
  select count(*) into n from public.ringkasan_kehadiran(k, 80); jum := jum + 1;
  if n <> 0 then gagal := gagal || '[RPC ringkasan_kehadiran bocor] '; end if;
  select count(*) into n from public.tak_hadir_berturut(k, 3); jum := jum + 1;
  if n <> 0 then gagal := gagal || '[RPC tak_hadir_berturut bocor] '; end if;

  -- profil: B tidak nampak A, tidak boleh naik taraf diri / ubah profil A
  select count(*) into n from public.profil where id = a; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B nampak profil A] '; end if;
  update public.profil set nama = 'DIRAMPAS' where id = a; get diagnostics n = row_count; jum := jum + 1;
  if n <> 0 then gagal := gagal || '[B ubah profil A] '; end if;
  update public.profil set peranan = 'admin', status = 'lulus' where id = b;
  if (select peranan from public.profil where id = b) <> 'guru' then gagal := gagal || '[B jadi admin] '; end if; jum := jum + 1;
  begin perform public.kod_semasa(); gagal := gagal || '[B boleh panggil kod_semasa (admin)] '; exception when others then null; end; jum := jum + 1;
  begin perform public.guna_ruang(); gagal := gagal || '[B boleh panggil guna_ruang (admin)] '; exception when others then null; end; jum := jum + 1;

  -- ===== 2b. Admin (cikgu): nampak semua laporan, hanya boleh tukar 'selesai' =====
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select count(*) into n from public.laporan_masalah; jum := jum + 1;
  if n <> 2 then gagal := gagal || '[admin nampak ' || n || ' laporan (patut 2)] '; end if;
  update public.laporan_masalah set selesai = true where guru_id = a; get diagnostics n = row_count; jum := jum + 1;
  if n <> 1 then gagal := gagal || '[admin tak boleh tanda selesai] '; end if;
  begin update public.laporan_masalah set mesej = 'DIUBAH' where guru_id = a;
        gagal := gagal || '[admin boleh ubah isi mesej] '; exception when others then null; end; jum := jum + 1;

  -- ===== 3. Anon (belum log masuk): tiada akses =====
  reset role; set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  foreach tbl in array array['kelas','murid','kehadiran','profil','catatan','laporan_masalah'] loop
    begin execute format('select count(*) from public.%I', tbl) into n;
          if n <> 0 then gagal := gagal || '[anon nampak ' || tbl || '] '; end if;
    exception when insufficient_privilege then null; end; jum := jum + 1;
  end loop;

  reset role;
  if gagal <> '' then raise exception 'UJI RLS: GAGAL — %', gagal; end if;
  raise exception 'UJI RLS: LULUS (% semakan)', jum;
end $$;
