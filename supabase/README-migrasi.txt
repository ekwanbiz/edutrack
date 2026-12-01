2026-11-28 notifikasi_kelas_buku_tp: fungsi buku_tak_hantar(p_kelas) & tp_rendah(p_kelas, p_had=2), security invoker, execute untuk authenticated sahaja.
2026-11-28 tak_hadir_berturut: bilangan tidak hadir berturut-turut terkini setiap murid (security invoker, authenticated sahaja).
2026-11-28 tindakan_notif: jadual rekod 'Dah tangani' (RLS: pemilik + lulus; with check kelas & murid milik guru). Diuji: pemilik 1, orang lain 0, tambah disekat, ubah 0.
2026-11-28 status_tugasan_ket: lajur ket ('lewat'|'kecuali', kosong untuk rekod lama); buku_tak_hantar & kr_tertunggak tidak kira 'kecuali'. Disahkan: 146 rekod, 0 berubah.

== Versi 36 (29 Nov 2026): log masuk Google ==
Migrasi: log_masuk_google_perlu_kod + guna_kod_semak_baris
- profil.status kini: perlu_kod | menunggu | lulus | ditolak
- handle_new_user: daftar emel masih wajib kod; daftar Google (provider <> 'email') tanpa kod -> status perlu_kod (nama dari full_name/name)
- lindungi_profil: pengguna tidak boleh ubah status sendiri, kecuali perlu_kod -> menunggu melalui guna_kod (bendera et.guna_kod)
- guna_kod(kod, nama): security definer, authenticated sahaja; kod betul -> menunggu
- tetap_status_guru: tidak mengubah akaun perlu_kod
- Kod pendaftaran ditetapkan: BEA0100 (permintaan cikgu)
Ujian (DO block, dibatalkan dengan RAISE): 13/13 lulus.

== Versi 37 (29 Nov 2026): tarikh hantar homework ==
Migrasi: tugasan_tarikh_hantar (dengan kebenaran cikgu; 9 rekod sedia ada tidak diubah)
- tugasan.tarikh_hantar date (boleh kosong) + check tarikh_hantar >= tarikh
- ringkasan_tugasan: tambah lajur tarikh_hantar (fungsi dicipta semula; execute: authenticated, service_role)

== Versi 39 (29 Nov 2026): jadual buku ==
Migrasi: jadual_buku
- buku (id, guru_id default auth.uid(), kelas_id -> kelas on delete cascade, nama 1-120, dicipta)
- indeks unik (kelas_id, nama huruf kecil + ruang tunggal)
- RLS buku_milik: guru sendiri + lulus; tambah hanya ke kelas sendiri; anon tiada akses
Ujian (DO block, dibatalkan dengan RAISE): 7/7 lulus.

== Versi 43 (29 Nov 2026): PBD subtopik & eviden ==
Migrasi: pbd_subtopik_eviden (jadual baharu sahaja; jadual sedia ada tidak diubah)
- pbd_sub (item_id -> pbd_item cascade, tajuk 1-150, urutan) — dikongsi ikut subjek seperti Bab
- pbd_tp_sub (sub_id, murid_id) PK, kelas_id, tp 1-6 — TP panduan; TP Bab kekal dalam pbd_tp
- eviden (murid, kelas, item, sub boleh null, jenis gambar|nota, teks <=500, laluan) + check
- RLS: guru sendiri + lulus; tambah hanya untuk kelas/murid/Bab sendiri; laluan gambar mesti dalam folder <guru_id>/
- storage bucket 'eviden': peribadi, had 1 MB, image/jpeg|webp|png; polisi baca/tambah/padam folder sendiri sahaja
- App padam fail storan dahulu (buangFailEviden) sebelum padam subtopik / Bab / kelas (cascade pangkalan data tidak padam fail)
Ujian (DO block, dibatalkan dengan RAISE): 15/15 lulus.

== Versi 44 (29 Nov 2026): TP ikut subtopik sahaja + bilangan TP setiap kelas ==
Migrasi: tp_ikut_subtopik (keputusan cikgu: purata dibundar; kira semula semua sekarang)
- pbd_tp_sandaran: salinan 27 TP Bab lama (sebelum dikira semula); RLS tanpa polisi (tiada akses app)
- kelas_tetapan (kelas_id PK, bil_tp 2-6 lalai 6) + RLS
- kira_tp_bab(item, murid, kelas): pbd_tp = round(avg(TP subtopik)); tiada → dipadam
- trigger pbd_tp_sub (selepas tambah/ubah/padam) → kira_tp_bab; sebelum tambah/ubah → TP <= bil_tp (TP_MELEBIHI_HAD)
- trigger pbd_sub sebelum padam → padam TP subtopiknya dahulu (TP Bab dikira semula)
- pbd_tp dikosongkan & dikira semula daripada 56 TP subtopik → 28 TP Bab (28/28 sepadan)
Ujian (DO block, dibatalkan): 3.5→4, 2.5→3, padam subtopik / TP → dikira semula / dipadam; kelas 4 TP: TP5 disekat; sandaran disekat untuk guru.

UJI RLS (2 Dis 2026): supabase/uji-rls.sql — tampal dalam SQL Editor selepas apa-apa perubahan jadual/polisi/fungsi.
  Keputusan "UJI RLS: LULUS (n semakan)" = selamat; "GAGAL" = ada kebocoran. Semua data ujian dibatalkan sendiri.
UJI REGRESSION APP: bash tools/uji-semua.sh  (kontras, semakan reka, sintaks, versi, 26 ujian pelayar). Keluar 0 = lulus.
