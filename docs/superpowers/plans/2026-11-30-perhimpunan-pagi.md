# Perhimpunan Pagi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gantikan rupa RP e-Class dengan identiti "Perhimpunan Pagi" (navy `#13294F` + emas `#F2C200`, segitiga emas, Bricolage Grotesque + Atkinson Hyperlegible) tanpa mengubah satu pun fungsi.

**Architecture:** Semua warna dan fon dipusatkan dalam token CSS (`styles.css` blok `:root` / `[data-mode="dark"]`); `app.js` hanya menukar penanda (class, rentetan warna terpacak) kepada token. Tiada struktur data atau laluan berubah. Dibina berperingkat dalam cawangan `reka/perhimpunan-pagi`, setiap peringkat dibuktikan dengan tangkapan skrin dan dua skrip semakan.

**Tech Stack:** HTML/CSS/JS tanpa langkah build, Supabase (tidak disentuh), Chrome tanpa kepala (harness), Node 18+ (skrip semakan, tanpa pakej luar), `@fontsource/*` (hanya untuk mengambil fail fon sekali).

**Spec:** `docs/superpowers/specs/2026-11-30-perhimpunan-pagi-design.md` (token, perbezaan mockup lawan app, soalan terbuka). Mockup: kanvas "RP e-Class – Reka Semula Perhimpunan Pagi" (`Main`, `Kelas`, `Kehadiran`).

## Global Constraints

- Cawangan `reka/perhimpunan-pagi`. **Jangan commit atau tolak ke `main`.** Penggabungan hanya selepas cikgu lulus (Tugas 12).
- Hanya rupa berubah. Tiada perubahan pada: logik `app.js` selain penanda/class/warna, `sb.*` panggilan, laluan hash, pangkalan data, `supabase/`.
- Kekalkan: grid kad murid + tekan lama (Kehadiran, Buku), bar notifikasi 2 × 2 dengan ikon + perkataan tahap, Setting/Akaun sebagai senarai tab, pil "✓ Disimpan", rekod tanpa internet.
- Teks: tiada saiz di bawah 12 px; kontras teks ≥ 4.5:1 (≥ 3:1 untuk teks ≥ 24 px); tahap/status tidak bergantung pada warna sahaja.
- Semua teks paparan Bahasa Melayu. Nama kelas, "Barisan kelas", "BARISAN 01", "Barisan murid" ikut mockup. **Tiada "MINGGU 43"** atau fakta rekaan lain.
- Fon dihoskan sendiri, jumlah ≤ 250 KB, `font-display: swap`; Plus Jakarta Sans dibuang.
- Tiada emoji dalam UI baharu; ikon SVG garis (`stroke-width` 2) seperti mockup.
- Naik versi (`VERSI`, `index.html` `?v=`, `sw.js` `CACHE` + `FILES`, `version.json`) **hanya** dalam Tugas 12 (kini 96 → 97).
- Jangan padam kod mati yang bukan berkaitan reka (cth. kod kad Tindakan, Seterusnya).
- Kemas kini `claude/keputusan-edutrack.md` dan `claude/teknikal-edutrack.md` pada Tugas 12.

## Review Focus

Lima keadaan yang spec tidak sebut tetapi paling mungkin mengena guru:

1. **Fon tidak dimuat / tanpa internet:** nama murid dalam grid (3 baris, 360 px) tidak boleh terpotong atau menolak grid keluar skrin; Kehadiran tanpa internet masih betul. (Tugas 1, 5)
2. **Nama panjang dalam Atkinson (lebih lebar):** "Zulkifli Iqbal Abdul Rahman…" pada 360 × 740 dan nama Cina/India dengan "a/l", tidak terpotong. (Tugas 5, 6, 7)
3. **Status dalam mod gelap:** Hadir / Tidak hadir / Lewat / Dikecualikan / TP1–TP6 / tahap notifikasi kekal ≥ 4.5:1 dan boleh dibezakan tanpa warna. (Tugas 1, 12)
4. **Guru dengan `et_tema` lama** (`teal`, `ungu`, `oren`, `biru`) atau `et_mod` tersimpan: tiada ralat, rupa baharu, mod gelap/cerah dipelihara. (Tugas 1)
5. **Cetakan tidak rosak:** laporan PDF (kelas, individu, idMe), sticker QR dan gambar ringkasan kongsi kekal betul pada kertas putih walaupun app dalam mod gelap. (Tugas 10, 12)

Tambahan: service worker mesti menyimpan fon dan CSS baharu, kalau tidak telefon kekal rupa lama selepas naik versi. (Tugas 1, 12)

---

### Task 0: Alat bukti dalam repo

**Files:**
- Create: `tools/pratonton/bina.sh`, `tools/pratonton/supabase-palsu.js` (salin daripada `/tmp/harness/vendor/supabase.js`), `tools/pratonton/shot.sh`
- Create: `tools/semak-kontras.mjs`, `tools/semak-reka.mjs`
- Modify: `.gitignore` (tambah `/tools/pratonton/out/`)

**Interfaces:**
- Produces: `tools/pratonton/bina.sh` → salin `index.html styles.css app.js config.js sw.js fonts icons manifest.webmanifest vendor` ke `/tmp/harness`, tindih `vendor/supabase.js` dengan versi palsu. `tools/pratonton/shot.sh <nama> <#/laluan> [lebar tinggi] [cerah|gelap]` → `/tmp/bukti/<nama>.png` (skala 2×; gelap = suntik `localStorage et_mod=dark` melalui parameter `?mod=gelap` yang dibaca skrip harness sahaja, bukan app).
- Produces: `node tools/semak-kontras.mjs` → baca token daripada `styles.css` (`:root`, `[data-mode="dark"]`), semak senarai pasangan (teks, latar, minimum) yang ditulis dalam fail itu sendiri; keluar kod 1 jika ada pasangan di bawah minimum; cetak jadual.
- Produces: `node tools/semak-reka.mjs [--peringkat N]` → semak: (a) tiada `linear-gradient` di luar komen/print; (b) tiada `Plus Jakarta`; (c) tiada `data-theme="ungu|oren|biru|teal"`; (d) bilangan hex terpacak di luar blok token dan di luar senarai benarkan (`laporan`, `.label-page`, `kongsi`) tidak melebihi had peringkat, had turun setiap peringkat (fail `tools/had-hex.json`); keluar kod 1 jika gagal.

- [ ] **Step 1: Tulis skrip semakan dahulu.** Pasangan awal dalam `semak-kontras.mjs` ialah semua pasangan jadual token spec bahagian 4 (cerah dan gelap) dan 6 warna kelas dengan putih ≥ 4.5.
- [ ] **Step 2: Jalankan kedua-dua skrip pada kod semasa.** Jangkaan: `semak-kontras` GAGAL (token baharu belum wujud; `--muted` `#94A3B8` = 2.56); `semak-reka` GAGAL pada (a) (b) (c). Ini garis dasar.
- [ ] **Step 3: Tulis `bina.sh` dan `shot.sh`.** `shot.sh` sama seperti `/tmp/shot.sh` semasa + parameter mod. Pastikan `fonts/` yang belum wujud tidak menggagalkan `bina.sh` (guna `cp -r ... 2>/dev/null || true` hanya untuk `fonts`).
- [ ] **Step 4: Bukti garis dasar.** `bina.sh` kemudian `shot.sh dasar-utama "#/"`, `dasar-kelas "#/kelas/<id palsu>"`, `dasar-hadir "#/modul/attendx/<id palsu>"` pada 390 × 844 cerah. Semak fail PNG wujud dan bukan kosong. Ini rupa "sebelum" untuk dibandingkan.
- [ ] **Step 5: Commit** (selepas cikgu luluskan pelan): `git add tools .gitignore && git commit -m "alat: skrip kontras, semak reka, harness pratonton"`.

### Task 1: Token warna, fon dan buang tema lama

**Files:**
- Create: `fonts/` (Bricolage Grotesque 500/700/800 + Atkinson Hyperlegible 400/700, `latin`, woff2) dan `fonts/LESEN.txt` (OFL)
- Modify: `styles.css:1-27` (blok tema/token), `styles.css` (tambah `@font-face` di atas), `index.html:16-18` (buang pautan Google Fonts, tambah `<link rel="preload">` untuk 2 fon utama), `sw.js` (`FILES` + fon), `app.js:25-31,49-53,794-806,41-47` (`THEMES`, `applyTheme`, `sheetTema`)
- Test: `tools/semak-kontras.mjs`, `tools/semak-reka.mjs`

**Interfaces:**
- Produces (CSS): token dalam spec bahagian 4: `--navy --navy-2 --navy-3 --emas --emas-teks --bg --card --text --sub --muted --line --soft --ok --ok-bg --bahaya --bahaya-bg --amaran --amaran-bg --oren --oren-bg`; fon `--font-tajuk` (Bricolage) dan `--font` (Atkinson, menggantikan Plus Jakarta). Alias lama dikekalkan sementara supaya modul belum dimigrasi tidak rosak: `--acc` = `--navy` (cerah) / `--emas` (gelap), `--accent`, `--accent-soft`, `--tint-now`, `--danger`, `--grad` (jadi `none`).
- Produces (JS): `applyTheme()` tetap tetapkan `dataset.theme='rp'` dan `dataset.mode`; `THEMES` tinggal satu entri (`rp`); `sheetTema()` hanya bahagian Mod; kunci `et_tema` tidak dibaca.
- Produces: `h1, h2, .section-title, .brand-name` guna `var(--font-tajuk)`.

- [ ] **Step 1: Kemas kini senarai pasangan `semak-kontras.mjs`** dengan nilai mod gelap muktamad (jalankan skrip, laras nilai gelap cadangan sehingga semua ≥ 4.5; catat nilai akhir dalam spec bahagian 4).
- [ ] **Step 2: Ambil fail fon** dengan `npm pack @fontsource/bricolage-grotesque @fontsource/atkinson-hyperlegible` dalam folder sementara (bukan dalam repo), salin hanya fail `latin-<berat>-normal.woff2`. Semak jumlah saiz ≤ 250 KB; jika melebihi, guna `latin-wght` pembolehubah untuk Bricolage sahaja.
- [ ] **Step 3: Tulis token + `@font-face`** dalam `styles.css`; buang 4 blok `[data-theme]` selain `rp` dan `:root` teal lama; sediakan alias lama (lihat Interfaces). `font-display: swap`; tindan `font-family` fallback `system-ui`.
- [ ] **Step 4: Ubah `app.js`**: `THEMES` satu entri; `applyTheme` tiada rujukan `THEMES[...]` selain `color`; meta `theme-color` = `#13294F` cerah / `#0A1428` gelap; `sheetTema` tanpa bahagian Tema; buang kelas `.theme-grid/.theme-opt` jika tiada penggunaan lain (cari dahulu).
- [ ] **Step 5: `sw.js`**: tambah semua fail `fonts/*.woff2` ke `FILES`; jangan naik `CACHE` lagi (Tugas 12).
- [ ] **Step 6: Jalankan** `node tools/semak-kontras.mjs` → LULUS; `node tools/semak-reka.mjs --peringkat 1` → (b) dan (c) LULUS, (a) masih dibenarkan gagal pada peringkat ini.
- [ ] **Step 7: Uji Review Focus 4 dan 1.** Dalam harness set `localStorage.et_tema='teal'` dan `et_mod='dark'` kemudian muat semula: tiada ralat konsol; rupa baharu, mod gelap kekal. Blokir permintaan fon (hapus `fonts/` dalam `/tmp/harness`): halaman masih tersusun dengan fallback.
- [ ] **Step 8: Bukti.** `shot` laman utama, kelas dan Kehadiran, cerah + gelap, 390 × 844 (6 gambar). Hantar kepada cikgu. **Gerbang G1: tunggu "ok" cikgu sebelum Tugas 2** (token menentukan semua yang lain).
- [ ] **Step 9: Commit** `reka 1/12: token warna, fon dihoskan, buang tema lama`.

### Task 2: Header dan segitiga emas

**Files:**
- Modify: `styles.css` (`.app-bar`, `.brand*`, `.icon-btn`, `.avatar-btn`, tambah `.segitiga`), `app.js:647-657` (`headerUtama`), `app.js:1678` (`kepalaModul`)

**Interfaces:**
- Produces: `.segitiga` (kelas CSS, atribut `data-saiz` tidak digunakan; saiz melalui `--seg`, lalai 64 px); `headerUtama()` tanpa perubahan tandatangan, penanda ikut mockup `Main` (navy, garis emas 4 px, segitiga kanan atas, `brand-name` Bricolage 17 px, butang mod 44 × 44 radius 12, inisial emas).
- Produces: `kepalaModul(k, id, nama, balik)` tanpa perubahan tandatangan; butang ← 44 × 44 navy-2, tajuk modul Bricolage 22 px, baris kecil "2 Kreatif · <tarikh>" seperti mockup `Kehadiran`.
- Consumes: token Tugas 1.

- [ ] **Step 1: Tambah ujian token** dalam `semak-reka.mjs`: wujud `.segitiga` dalam CSS dan tiada `border-top: ... solid` hiasan bulatan `deco` dalam `.app-bar`.
- [ ] **Step 2: Jalankan** → GAGAL.
- [ ] **Step 3: Laksanakan** `.segitiga` dengan `clip-path: polygon(100% 0, 100% 100%, 0 0)` (kanan atas) dan varian `.segitiga.bawah`; ubah `.app-bar`, `.brand`, `.icon-btn`, `.avatar-btn`; `kepalaModul` guna kelas baharu.
- [ ] **Step 4: Jalankan** semak-reka → LULUS. Semak 12 laluan modul dibuka tanpa ralat konsol (skrip harness sedia ada).
- [ ] **Step 5: Bukti** header pada laman utama + 3 modul, cerah/gelap. **Step 6: Commit** `reka 2/12: header dan segitiga emas`.

### Task 3: Laman utama

**Files:**
- Modify: `app.js:658-675` (`renderHome`), `app.js` (`homeList`, `savedChip` — cari dengan `grep`), `app.js:20-47` (`WARNA`, `warna()`), `styles.css` (`.search`, `.kelas-card`, `.kelas-av`, `.kelas-link`, `.hj-btn`, `.chip` status simpan)

**Interfaces:**
- Produces: `warna(i)` → `{ bg: '#...', fg: '#FFFFFF' }` (menggantikan `{ g, dot, d2 }`) daripada 6 warna pepejal spec bahagian 7. Semua pemanggil `warna(...).g/.dot/.d2` dikemas dalam tugas ini dan Tugas 4 (cari dengan `grep -n "\.g\b\|\.dot\|\.d2" app.js`).
- Produces: baris kelas = nombor "01/02/03" (susunan senarai, Bricolage 13 px, `--emas-teks`) + petak inisial 44 px + nama + "Subjek · n murid" + `I.chev`; tajuk bahagian "Barisan kelas"; kad "Jadual saya" ikut mockup (navy, ikon emas).
- Produces: salam "Selamat pagi, Cikgu <nama>" (logik ucapan sedia ada), baris kecil "<HARI> · <tarikh> <BULAN>" huruf besar tanpa nombor minggu, baris "Barisan kelas anda sudah sedia." hanya jika ada ≥ 1 kelas.

- [ ] **Step 1: Ujian:** tambah ke `semak-kontras.mjs` 6 warna kelas atas putih; tambah ke `semak-reka.mjs` bahawa `renderHome` tidak mengandungi "MINGGU". Jalankan → GAGAL.
- [ ] **Step 2: Laksanakan** `WARNA`/`warna()` dan `renderHome`/`homeList`. Carian, "n kelas · n murid", chip simpan dan butang Jadual kekal berfungsi (pemilih `[data-input=cari]`, `data-home-list`, `.hj-btn` tidak berubah).
- [ ] **Step 3: Jalankan** kedua-dua skrip → LULUS. Uji dalam harness: taip dalam carian → hasil muncul; tekan kelas → `#/kelas/<id>`; tiada kelas → keadaan kosong masih dipapar.
- [ ] **Step 4: Bukti** laman utama (3 kelas, 1 kelas, 0 kelas) cerah + gelap + 360 px. **Step 5: Commit** `reka 3/12: laman utama, barisan kelas`.

### Task 4: Halaman kelas dan bar notifikasi

**Files:**
- Modify: `app.js:1247-1276` (`renderKelas`), `app.js` (`MODUL`, `logo()` ikon modul, `TAHAP`, pemaparan kotak notifikasi), `styles.css` (`.banner*`, `.notif-bar`, `.alert`, `.modul*`, `.scan-wrap`, `.scan-btn`)

**Interfaces:**
- Produces: banner navy + garis emas + `.segitiga.bawah` 110 px + "BARISAN <nn>" (nn = kedudukan kelas dalam senarai) + `h1` Bricolage 34 px + cip subjek + butang cip "<n> murid ›" (`data-act="senarai-murid"` kekal); petak inisial berwarna kelas.
- Produces: `logo(id, saiz)` menerima gaya: `utama` (navy + glif emas) untuk `attendx, tasktrack, assessment, profil`; `sekunder` (latar `--soft` + glif navy) untuk `pengajaran, jadual, analisis, urus`. Glif garis seperti mockup; `MODUL` tidak diubah.
- Produces: `TAHAP[i]` dengan medan `no, bg, bd` diganti token (`--amaran`, `--oren`, `--bahaya` + `-bg`); ikon ○ ● ⚠ dan perkataan tahap kekal.
- Produces: butang Scan kuning (`--emas`, teks navy, tinggi 52).

- [ ] **Step 1: Ujian:** semak-reka: `renderKelas` tiada `w.g`/`deco` bulatan; skrip kontras: `TAHAP` tiga pasangan cerah + gelap ≥ 4.5. Jalankan → GAGAL.
- [ ] **Step 2: Laksanakan.** Kekalkan `muatNotif(k.id)`, kotak 2 × 2, `data-notif`, keadaan `hidden` bila kosong.
- [ ] **Step 3: Jalankan** skrip → LULUS. Harness: kelas dengan 0, 2 dan 4 notifikasi; tekan kotak → `#/notif/<kelas>/<jenis>` masih dibuka.
- [ ] **Step 4: Bukti** halaman kelas (0 / 4 notifikasi) cerah + gelap + 360 px. **Gerbang G2: tunggu "ok" cikgu** (header + utama + kelas menetapkan rupa cangkerang) sebelum modul. **Step 5: Commit** `reka 4/12: halaman kelas, bar notifikasi, ikon modul`.

### Task 5: Kehadiran (modul perintis)

**Files:**
- Modify: `app.js:1456-1560` (`lukisAttendX`, `gridAttendX`, `htmlSejarah`, sheet sebab), `styles.css` (`.ax-*`, `.pil-simpan`/`#tanda-simpan`, `.outbox-bar`, `.subjek-btn`/`.subjek-panel` kegunaan sejarah)

**Interfaces:**
- Produces: tiga jubin ringkasan (Hadir hijau, Tidak hadir merah, Jumlah navy + angka emas, Bricolage 24 px) menggantikan kad "— / n hadir" semasa **tanpa** mengubah logik kiraan (sebelum rekod tunjuk gabungan tarikh + kiraan seperti keputusan dapatan 7 jika sudah ada; jika tidak, kekalkan teks sedia ada).
- Produces: tajuk "Barisan murid" + butang "Semua hadir" (pil `--soft`); kad murid grid: Hadir = putih + tanda ✓ `--ok` kecil; Tidak hadir = `--oren-bg` + sempadan `--oren`; label "Tak hadir · sebab" kekal.
- Consumes: **tiada perubahan** pada `simpanRekod`, `tekanBuku`/tekan lama, `htmlButirSej`.

- [ ] **Step 1: Ujian:** harness skrip (Node + Chrome `--dump-dom`) memuat `#/modul/attendx/<id>`, memastikan: bilangan `.ax-kad` = bilangan murid; tekan "Semua hadir" → semua `.on`; tekan satu → `.off`; tekan lama (tahan 500 ms) → sheet sebab dibuka. Jalankan pada kod semasa → LULUS (garis dasar), kemudian pada kod baharu selepas Step 3 mesti kekal LULUS.
- [ ] **Step 2: Jalankan semak-kontras** untuk pasangan Hadir/Tidak hadir/Lewat/Dikecualikan cerah + gelap → pastikan LULUS.
- [ ] **Step 3: Laksanakan** rupa. Uji Review Focus 2 + 1: nama "Zulkifli Iqbal Abdul Rahman…" dan "Muhammad Haziq Aiman a/l Subramaniam" pada 360 × 740, 3 baris, tiada terpotong; fon diblokir → grid masih muat.
- [ ] **Step 4: Bukti** (sebelum rekod / selepas Semua hadir / seorang tidak hadir + sheet sebab / sejarah terbuka), cerah + gelap. **Gerbang G3: tunggu "ok" cikgu** (Kehadiran menetapkan rupa grid yang dipakai Buku, Penilaian). **Step 5: Commit** `reka 5/12: Kehadiran`.

### Task 6: Buku (Homework, Kutip buku, Jadual rekod)

**Files:**
- Modify: `app.js` (`renderTaskTrack`, `renderBuku`, `lukisTugasan`, `gridTugasan`, `lukisKutip`, jadual rekod), `styles.css` (`.seg`, `.seg.lembut`, `.kutipan-baris`, `.buku-*`, `.ax-kad.lewat/.kecuali`)

**Interfaces:**
- Produces: tab `Homework | Kutip buku` dan `Tarikh kutipan | Jadual rekod` guna `.seg.lembut` (aktif = kad putih + teks navy); butang tindakan (`+ Tarikh kutipan`, `Scan kutip buku`) navy atau emas dan **tidak sama rupa dengan tab** (keputusan v96 dikekalkan).
- Consumes: gaya grid Tugas 5.

- [ ] **Step 1: Ujian harness** (seperti Tugas 5): homework → "Semua siap" → tekan seorang → `.off`; kutip → tekan lama → sheet 4 status. Skrip kontras: Lewat, Dikecualikan cerah + gelap. **Step 2: Laksanakan.** **Step 3: Jalankan** ujian + skrip → LULUS. **Step 4: Bukti** (homework, senarai buku, tarikh kutipan, jadual rekod). **Step 5: Commit** `reka 6/12: Buku`.

### Task 7: Penilaian (PBD, kuiz, peperiksaan)

**Files:**
- Modify: `app.js` (`renderAssessment`, `renderPbdItem`, `lukisBab`, `TP_WARNA`, `warnaTp`, `renderNilai`/markah, sheet gred), `styles.css` (`.pbd-jadual`, `.tp-cip`, `.tp-pilih`, `.markah-in`)

**Interfaces:**
- Produces: `TP_WARNA` nilai muktamad cerah + gelap (lembut, nombor gelap) dikekalkan daripada keputusan v46 (TP1 merah → TP6 hijau tua) tetapi disahkan ≥ 4.5 dalam kedua-dua mod; `warnaTp(tp, kelasId)` tandatangan tidak berubah.
- Produces: jadual Bab: lajur nama melekat, tajuk 1.1 / 1.2 tulisan Atkinson, butang "Semua TPx" kecil, lajur "Purata TP" dengan latar `--soft`.

- [ ] **Step 1: Ujian:** harness: Bab → "Semua TP3" lajur 1.1 → semua petak kosong lajur itu = TP3, yang sudah ada tidak ditimpa (jumlah `.tp-cip` sebelum/selepas); TP Bab = purata dibundar. Kontras TP1–TP6 cerah + gelap. **Step 2: Laksanakan.** **Step 3: Jalankan** → LULUS. **Step 4: Bukti** (senarai Bab, jadual Bab, kuiz isi markah, sheet gred) cerah + gelap + 360 px (jadual lebar leret ke kanan, lajur nama kekal). **Step 5: Commit** `reka 7/12: Penilaian`.

### Task 8: Murid (senarai, profil, rekod murid)

**Files:**
- Modify: `app.js` (`renderMuridSenarai`, `renderMurid`, halaman `#/murid/<id>/buku|hadir|nilai`, butang Catatan `aj-sejarah-btn`), `styles.css` (`.aj-sejarah-btn`, `.list-item`, `.list-row`, `.avatar`)

- [ ] **Step 1: Ujian:** harness: senarai murid + carian; profil → Rekod → Buku → "Tanda siap" → item hilang + toast Undo; butang Catatan buka/tutup (`aria-expanded`). **Step 2: Laksanakan** (profil: kepala murid, jubin rekod, Catatan). **Step 3: Jalankan** → LULUS. **Step 4: Bukti** + imbas QR (halaman `#/scan` mesej kamera). **Step 5: Commit** `reka 8/12: Murid`.

### Task 9: Pengajaran dan Jadual

**Files:**
- Modify: `app.js` (`lukisPengajaran`, akordion Bab, `renderJadual`, `renderJadualLihat`, sheet slot/waktu), `styles.css` (`.pg-*`, `.jd-*`, `.jl*`)

- [ ] **Step 1: Ujian:** harness: tekan subtopik → ditanda "diajar hari ini" + toast Undo; Jadual: tekan petak kosong → sheet; `#/jadual-lihat` pada 844 × 390 (landskap) dan menegak (diputar 90°) tiada tersembunyi. **Step 2: Laksanakan** (petak jadual ikut `warna(kelas).bg`; hari ini = emas). **Step 3: Jalankan** → LULUS. **Step 4: Bukti** (kedua-dua orientasi). **Step 5: Commit** `reka 9/12: Pengajaran dan Jadual`.

### Task 10: Report dan laporan

**Files:**
- Modify: `app.js` (`renderAnalisis`, `sheetLaporan`, pratonton laporan hanya bahagian skrin, `sediakanKongsi`/`sediaKongsi` sheet), `styles.css` (`.an-*`, `.rp-*`); **jangan ubah** gaya cetak (`@media print`, `.label-page`, `#print-root`) dan lukisan canvas gambar kongsi.

- [ ] **Step 1: Ujian:** harness: Report tiga tempoh; Laporan → individu → ikon kongsi → pratonton gambar muncul; `semak-reka` mengecualikan blok cetak dan canvas daripada kiraan hex. **Step 2: Laksanakan.** **Step 3: Jalankan** → LULUS. **Step 4: Uji Review Focus 5:** dalam mod gelap, jana laporan kelas dan sticker QR menggunakan `Page.printToPDF` Chrome; muat PDF → raster `pdftoppm`; latar putih, teks gelap, tiada token gelap bocor. **Step 5: Bukti** (skrin Report + PDF halaman 1). **Step 6: Commit** `reka 10/12: Report`.

### Task 11: Setting, Akaun, log masuk, sheet, toast, status

**Files:**
- Modify: `app.js` (`renderAuth`, `renderPerluKod`, menunggu kelulusan, `renderUrus`, `renderUrusKelas`, `openSheet/closeSheet` markup, `toast`, `tandaDisimpan`, `savedChip`, `outbox-bar`, sepanduk versi, `renderBoot`), `styles.css` (`.sheet*`, `.toast`, `.seg`, `.field`, `.btn*`, `.auth*`, `.boot-logo`)

- [ ] **Step 1: Ujian:** harness: log masuk (butang Google tersembunyi/muncul), Setting kelas tiga baris tab, Akaun saya tiga/empat tab, sheet Tambah kelas + pilih subjek, toast Undo. **Step 2: Laksanakan** (skrin log masuk: navy + segitiga + logo 80 px di tengah, saiz logo tidak berubah antara skrin). **Step 3: Jalankan** → LULUS. **Step 4: Bukti.** **Step 5: Commit** `reka 11/12: Setting, Akaun, log masuk, sheet`.

### Task 12: Sapuan akhir, naik versi 97, dokumen, serah

**Files:**
- Modify: `app.js` (`VERSI`), `index.html` (`?v=97`), `sw.js` (`CACHE` `edutrack-v97`, `FILES` `?v=97`), `version.json`, `claude/keputusan-edutrack.md`, `claude/teknikal-edutrack.md` (melalui `project_write`), `README.md` (jika menyebut tema/fon)

- [ ] **Step 1: Sapu hex terpacak.** `node tools/semak-reka.mjs` (had akhir = hanya senarai benarkan: laporan cetak, `.label-page`, canvas kongsi, `TP_WARNA`, `WARNA`, token) → mesti LULUS; baki di `app.js` ditukar kepada token atau class.
- [ ] **Step 2: Sapu 17 skrin lama** (`#/`, kelas, 8 modul, murid, notif, laporan, urus, jadual-lihat, scan, buku, nilai, pbd) cerah + gelap pada 390 × 844 dan 360 × 740: tiada ralat konsol, tiada teks terpotong, tiada teks < 12 px (`getComputedStyle` pada semua nod teks dalam skrip harness).
- [ ] **Step 3: Sapu kontras mod gelap** dengan `semak-kontras.mjs` + pemeriksaan harness pada nod teks sebenar (≥ 4.5:1 mengikut latar terkomputasi).
- [ ] **Step 4: Offline + cache.** Harness: muat sekali, putuskan rangkaian, muat semula → app dan fon muncul daripada cache; `sw.js FILES` mengandungi semua `fonts/*.woff2` dan `styles.css?v=97`.
- [ ] **Step 5: Naik versi 97** (empat tempat) dan `node --check app.js`.
- [ ] **Step 6: Kemas kini dokumen projek:** `keputusan-edutrack.md` (bahagian Tema visual: tema dibuang, token, fon, segitiga, warna kelas, mod gelap; versi 97) dan `teknikal-edutrack.md` (token, fon dihoskan, alat `tools/`), `project_write` dengan `local_path`.
- [ ] **Step 7: Serah, bukan gabung.** Hantar kepada cikgu: set tangkapan akhir (cerah + gelap, semua modul), keputusan setiap skrip, senarai yang tidak diuji (telefon sebenar, kamera, kongsi WhatsApp). **Gabung ke `main` dan tolak hanya selepas cikgu lulus.** Selepas lulus: `git switch main && git merge --no-ff reka/perhimpunan-pagi`, tolak, sahkan versi 97 di laman (GitHub Pages mungkin ambil seminit).
- [ ] **Step 8: Commit** `reka 12/12: sapuan akhir, versi 97`.

## Self-Review

- **Liputan spec:** token (T1), fon (T1), tema dibuang (T1), segitiga (T2), "Barisan kelas" bernombor (T3, T4), warna kelas (T3, T4), mod gelap (T1, T12), empat perbezaan mockup (T3 Minggu 43, T4 2×2 + ikon modul, T5 grid), cawangan (T0, T12), bukti setiap peringkat (setiap tugas + G1–G3). Tiada jurang.
- **Konsistensi jenis:** `warna(i)` bertukar daripada `{g,dot,d2}` kepada `{bg,fg}`: pemanggil dikemas dalam T3 dan T4, dicari melalui `grep` (disebut dalam Interfaces T3). `logo(id, saiz)`, `kepalaModul`, `headerUtama`, `warnaTp` tandatangan tidak berubah.
- **Perkadaran:** pelan memegang keputusan (fail, nama, nilai, ujian), bukan kod badan; blok kod tiada kerana setiap langkah ditentukan oleh nama fungsi, token dan ujian.
- **Risiko terbuka:** (a) nilai gelap muktamad ditetapkan skrip dalam T1; (b) soalan cikgu no. 1–4 dalam spec bahagian 12 mesti dijawab sebelum T1.
