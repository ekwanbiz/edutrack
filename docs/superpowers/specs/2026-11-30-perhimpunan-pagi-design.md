# Reka Bentuk "Perhimpunan Pagi" — RP e-Class

Status: **DILULUSKAN, dalam pembinaan** (30 Nov 2026). Mockup yang diluluskan: kanvas "RP e-Class – Reka Semula Perhimpunan Pagi" (3 skrin: Laman utama, Halaman kelas, Kehadiran).

## 1. Matlamat

Aplikasi mesti terasa **milik SMK Rantau Panjang**, bukan templat. Hanya **rupa** berubah. Semua fungsi, aliran, alamat (router), pangkalan data dan peraturan dalam `keputusan-edutrack.md` kekal.

## 2. Keputusan yang sudah dikunci (daripada cikgu)

| Perkara | Keputusan |
|---|---|
| Identiti | Biru tua `#13294F` + emas `#F2C200` (warna logo sekolah) |
| Gradien | Dibuang. Diganti **segitiga emas** (potongan pepenjuru logo RP) |
| Fon tajuk | Bricolage Grotesque (500 / 700 / 800) |
| Fon teks | Atkinson Hyperlegible (400 / 700) |
| Bahasa | "Barisan kelas" bernombor 01, 02, 03; "BARISAN 01" di banner kelas; "Barisan murid" di Kehadiran |
| Skop | Semua modul, dibina berperingkat, dalam cawangan `reka/perhimpunan-pagi` |

## 3. Apa berubah, apa tidak

**Berubah:** token warna, fon, header, kad, butang, tab, ikon modul, banner kelas, warna kelas, mod gelap, pil status.

**Tidak berubah (sengaja):** logik JavaScript, struktur data, laluan, tekan-lama, grid kad murid, peraturan notifikasi, kamera/scan, rekod tanpa internet, laporan PDF A4 (cetak), gambar kongsi PNG, sticker QR. Tiga yang terakhir bukan skrin app; hanya diperiksa supaya tidak rosak oleh token baharu.

## 4. Token (cadangan; semuanya diuji kontras ≥ 4.5:1 oleh `tools/semak-kontras.mjs`)

| Token | Cerah | Gelap | Kegunaan |
|---|---|---|---|
| `--navy` | `#13294F` | `#0F1C36` | header, butang utama, ikon modul utama |
| `--navy-2` | `#1B3463` | `#1B3463` | cip / butang atas latar navy |
| `--navy-3` | `#2A4D8F` | `#2A4D8F` | pautan hover, butang utama (gelap) |
| `--emas` | `#F2C200` | `#F2C200` | garis header, segitiga, butang Scan, teks aksen (gelap) |
| `--emas-teks` | `#7A5C00` | `#F2C200` | nombor barisan "01", tarikh kecil |
| `--bg` | `#F3F5FA` | `#0A1428` | latar halaman |
| `--card` | `#FFFFFF` | `#12213F` | kad |
| `--line` | `#D5DCEB` | `#26395F` | garis kad |
| `--soft` | `#E8ECF6` | `#1B2B4D` | latar ikon sekunder, tab |
| `--text` | `#12182B` | `#EEF2FA` | teks utama |
| `--sub` | `#4A5470` | `#AAB6D0` | teks kecil |
| `--muted` | `#66708A` | `#8D9AB8` | label paling pudar (naik daripada `#94A3B8`) |
| `--ok` / `--ok-bg` | `#1F6B45` / `#E3F4EA` | `#6EE7B7` / `#0E2B20` | hadir, siap |
| `--bahaya` / `--bahaya-bg` | `#B42318` / `#FEF4F3` | `#FDA29B` / `#3A1512` | tidak hadir |
| `--amaran` / `--amaran-bg` | `#7A4B00` / `#FEF3C7` | `#FDE68A` / `#3B2A08` | lewat, tahap Perhati |
| `--oren` / `--oren-bg` | `#9A3412` / `#FFEDD5` | `#FDBA74` / `#3D2814` | tidak siap, tahap Pantau |

Fakta yang diukur: pasangan mockup lulus (`#8A6A00` atas `#F3F5FA` = 4.65; emas atas navy = 8.57; putih atas navy = 14.41). **Dua perkara perlu dibetulkan:** `#8A6A00` atas `#E8ECF6` hanya 4.29 (gagal) dan `--muted` semasa app `#94A3B8` atas putih hanya 2.56 (gagal, sudah ada dalam dapatan UX no. 9). Warna mod gelap di atas ialah **cadangan**, nilai tepat dimuktamadkan oleh skrip kontras dalam Tugas 1.

## 5. Soalan terbuka — cadangan jawapan

**5 tema:** cadangan **BUANG sepenuhnya**.
- Pilihan tema sudah dibuang daripada skrin dalam versi 65 (permintaan cikgu); hanya kod mati tinggal (`THEMES`, `sheetTema` bahagian tema, 4 blok `[data-theme]` dalam CSS, mod gelap setiap tema).
- Prinsip "rasa milik sekolah" bercanggah dengan tema yang boleh ditukar guru.
- Mengekalkan 5 tema = 5 × token, 5 × semakan kontras, 5 × mod gelap, tanpa faedah.
- Personalisasi sudah ada melalui **warna kelas** (bahagian 7). Mod **cerah / gelap kekal**.
- Guru yang pernah memilih tema: nilai `et_tema` dalam telefon diabaikan, tiada ralat.

**Mod gelap:** disesuaikan dengan jadual token di atas. Prinsip: latar navy-hitam (bukan kelabu neutral), emas jadi warna aksen teks (menggantikan `--accent-soft`), garis kuning bawah header kekal, segitiga emas kekal tetapi kurang terang (`opacity .85`).

## 6. Mockup lawan app sebenar — perbezaan yang perlu cikgu sahkan

Mockup ialah arah rupa, bukan susun atur baharu (cikgu: kekalkan komponen dan fungsi). Empat perbezaan:

| Mockup | App sebenar | Cadangan |
|---|---|---|
| Kehadiran: senarai baris dengan butang Hadir/Tidak setiap murid + cip sebab di bawah | Grid kad murid, tekan = tidak hadir, **tekan lama** = sebab (keputusan 27 Nov) | **Kekalkan grid.** Pakai rupa baharu (kad, warna hijau/oren, pil) sahaja |
| Kelas: cip notifikasi satu baris mendatar | Bar 2 × 2: ikon + nombor + label + perkataan tahap (keputusan v28/v31; tahap tidak bergantung pada warna) | **Kekalkan 2 × 2** dengan ikon + perkataan; hanya restyle |
| Laman utama: "ISNIN · 30 NOVEMBER · MINGGU 43" | App tiada nombor minggu sekolah | **Buang "MINGGU 43"** (rekaan); kekal hari + tarikh |
| Ikon modul: 4 navy + emas, 4 lembut | 8 modul, setiap satu ada warna sendiri sekarang | **Ikut mockup** (4 utama navy+emas: Kehadiran, Buku, Penilaian, Murid; 4 sekunder lembut: Pengajaran, Jadual, Report, Setting). Selari dengan "padat, tidak semak" |

## 7. Warna kelas

Sekarang setiap kelas ada gradien + 2 bulatan hiasan (`WARNA` dalam `app.js`). Diganti **6 warna pepejal**, putih atas setiap satu ≥ 4.5:1: navy `#13294F`, hijau `#1F6B45`, coklat-oren `#9A3412`, ungu `#5B3A9A`, teal `#0E6B73`, merah-anggur `#8B1E3F` (nilai disahkan skrip). Dipakai pada: petak inisial di senarai "Barisan kelas". **Banner halaman kelas sentiasa navy** (ikut mockup), dengan petak inisial berwarna kelas. Soalan ini belum pernah dijawab cikgu (rujuk dokumen keputusan), jadi ini cadangan.

Kesan: kelas sedia ada akan bertukar warna (indeks sama, warna baharu). Data tidak diubah.

## 8. Fon

- **Dihoskan sendiri** (`fonts/*.woff2`, subset Latin, `font-display: swap`) dan disimpan oleh service worker. Sebab: app mesti berfungsi tanpa internet (Kehadiran, Buku); pautan Google Fonts yang ada sekarang hanya berfungsi bila ada internet.
- Sumber: pakej npm `@fontsource/*` (npm boleh dicapai dari persekitaran ini). Had saiz jumlah ≤ 250 KB.
- Saiz teks: tiada teks di bawah 12 px. Atkinson lebih lebar daripada Plus Jakarta Sans, jadi nama murid 3 baris dalam grid mesti diuji pada 360 px.
- Plus Jakarta Sans dibuang daripada `index.html` dan `sw.js`.

## 9. Segitiga emas

Satu kelas CSS `.segitiga` (`clip-path: polygon`, bukan bulatan/gradien). Tempat: sudut kanan atas header (64 px), sudut kanan bawah banner kelas (110 px), kad "Jadual saya" ikon, skrin log masuk / muat. Tiada animasi baharu. Logo `I.mark` dan `icons/*` sudah ada sudut kuning, tidak diubah.

## 10. Risiko

| Risiko | Kesan | Cara kawal |
|---|---|---|
| ±167 warna hex terpacak dalam `app.js` dan ±206 dalam `styles.css` | Skrin lupa ditukar, kekal teal | Tugas 12: skrip `semak-reka.mjs` kira hex di luar blok token; sasaran 0 di luar senarai kecuali yang dibenarkan (laporan cetak) |
| Fon gagal dimuat | Nama murid beralih, grid terkeluar | `font-display: swap` + fallback `system-ui`; uji tanpa fon |
| Cawangan tidak boleh diuji di telefon | Cikgu hanya nampak tangkapan skrin | Lihat soalan no. 3 di bawah |
| Penggabungan separuh jalan | App campur dua rupa | Gabung ke `main` **sekali sahaja**, di akhir, selepas cikgu lulus |
| Cache lama service worker | Pengguna nampak rupa lama | Naik versi 97 pada penggabungan; fon dalam senarai `FILES` |

## 11. Bukti setiap peringkat

Pelayar Chrome tanpa kepala + pangkalan data palsu (harness), 390 × 844 dan 360 × 740, cerah dan gelap, disimpan dan dihantar kepada cikgu. Ditambah dua skrip automatik: kontras dan token. Tidak diuji: telefon sebenar (cikgu semak), ramai guru serentak (tiada perubahan).

## 12. Soalan untuk cikgu (perlu jawapan sebelum bina)

1. **Buang 5 tema** (cadangan) atau kekal? (bahagian 5)
2. **Empat perbezaan mockup lawan app** (bahagian 6): setuju dengan cadangan?
3. **Pratonton di telefon:** cawangan tidak ditayang di `ekwanbiz.github.io/edutrack`. Pilihan A (cadangan): tangkapan skrin + cikgu lulus, gabung sekali di akhir. Pilihan B: saya sediakan folder pratonton berasingan supaya cikgu boleh buka di telefon (kerja tambahan, ditambah ke `main` sebagai fail statik).
4. **Warna kelas** (bahagian 7): banner navy + petak inisial berwarna kelas, setuju?

## 13. Keputusan cikgu (30 Nov 2026, 10:09)

1. Empat perbezaan mockup lawan app: **ikut mockup**. Implikasi: Kehadiran ditukar daripada grid kepada senarai baris Hadir/Tidak + cip sebab (tekan lama dikekalkan sebagai jalan pintas); bar notifikasi jadi baris cip (ikon ○ ● ⚠ + perkataan tahap dikekalkan dalam cip supaya tahap tidak bergantung pada warna); ikon modul 4 utama + 4 sekunder; "MINGGU 43" tidak dibina (tiada data minggu sekolah dalam app).
2. Kontras: **satu nilai untuk semua latar**: `--emas-teks` = `#7A5C00` (lulus atas `--bg`, `--card` dan `--soft`); `--muted` = `#66708A`.
3. Pratonton: **tangkapan skrin sahaja** (pilihan A).
4. Warna kelas: **setuju** (banner navy, petak inisial berwarna kelas).
5. 5 tema: cadangan buang diterima (tiada bantahan); dilaksanakan dalam Tugas 1.
