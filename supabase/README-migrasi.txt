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
