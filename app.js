/* RP e-Class (repo: edutrack) — app guru (PWA). Fasa 1: akaun, kelas, murid, tema. */
(function () {
  'use strict';

  var cfg = window.EDUTRACK_CONFIG;
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  var $app = document.getElementById('app');
  var $sheet = document.getElementById('sheet-root');
  var $toast = document.getElementById('toast');

  /* Nombor versi app. Naikkan SERENTAK dengan version.json dan CACHE dalam sw.js. */
  var VERSI = '105';

  var S = { session: null, profil: null, kelas: [], murid: [], loaded: false, q: '', authTab: 'masuk', recovery: false, scanner: null };

  /* ---------- Simpanan pilihan (tema, mod) ---------- */
  var pref = {
    get: function (k, d) { try { var v = localStorage.getItem('et_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('et_' + k, JSON.stringify(v)); } catch (e) { /* abaikan */ } }
  };

  // Versi reka Perhimpunan Pagi: satu tema sahaja (warna sekolah). Pilihan tema lama dibuang; nilai 'et_tema' dalam telefon diabaikan.
  var THEMES = [
    { id: 'rp', nama: 'Biru Sekolah', color: '#13294F' }
  ];
  // Warna kelas (Perhimpunan Pagi): 6 warna pepejal, putih/emas atasnya >= 4.5:1 (disemak tools/semak-kontras.mjs).
  // 'g' dikekalkan sebagai nama medan (kini warna pepejal) supaya semua kod 'background:' + w.g terus berfungsi.
  var WARNA = [
    { g: '#13294F', fg: '#F2C200' },
    { g: '#1F6B45', fg: '#FFFFFF' },
    { g: '#9A3412', fg: '#FFFFFF' },
    { g: '#5B3A9A', fg: '#FFFFFF' },
    { g: '#0E6B73', fg: '#FFFFFF' },
    { g: '#8B1E3F', fg: '#FFFFFF' }
  ];
  function warna(i) { return WARNA[((i || 0) % WARNA.length + WARNA.length) % WARNA.length]; }

  function applyTheme() {
    var root = document.documentElement;
    var tema = 'rp'; // versi 65 (permintaan cikgu): pilihan tema dibuang — semua guru guna warna sekolah (navy & kuning)
    var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var mod = pref.get('mod', sysDark ? 'dark' : 'light');
    root.dataset.theme = tema;
    root.dataset.mode = mod;
    var t = THEMES.filter(function (x) { return x.id === tema; })[0] || THEMES[0];
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mod === 'dark' ? '#0A1428' : t.color);
  }

  /* ---------- Pembantu ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function inisial(n) {
    return String(n || '').trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() || '?';
  }
  function kodKelas(nama) {
    var p = String(nama || '').trim().split(/\s+/);
    if (p.length > 1 && /^\d/.test(p[0])) return (p[0].replace(/\D/g, '').slice(0, 1) + p[1].charAt(0)).toUpperCase();
    return String(nama || '?').replace(/\s/g, '').slice(0, 2).toUpperCase();
  }
  function isMod(m) { return document.documentElement.dataset.mode === m; }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  /* QR: pautan yang dicetak pada sticker. Hanya kod rawak, tiada nama murid. */
  function qrUrl(token) { return location.origin + location.pathname + '#/m/' + token; }
  function qrSvg(text) {
    var q = window.qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ scalable: true, margin: 0 });
  }
  function tokenBaru() {
    var a = new Uint8Array(9);
    window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function ambilToken(teks) {
    var t = String(teks || '').trim();
    var m = t.match(/#\/m\/([a-f0-9]{8,64})/i);
    if (m) return m[1].toLowerCase();
    if (/^[a-f0-9]{8,64}$/i.test(t)) return t.toLowerCase();
    return null;
  }
  /* Tarikh ikut waktu telefon (bukan UTC), format YYYY-MM-DD. */
  function isoTarikh(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function hariIni() { return isoTarikh(new Date()); }
  function tambahHari(iso, n) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + n);
    return isoTarikh(d);
  }
  var NAMA_HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
  var NAMA_BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
  // "Jum, 27 Nov" — untuk baris Beri / Hantar homework (versi 37)
  function tarikhPendek(iso) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return NAMA_HARI[d.getDay()].slice(0, 3) + ', ' + d.getDate() + ' ' + NAMA_BULAN[d.getMonth()]; }
  function labelBeriHantar(t) { return t.tarikh_hantar ? 'Beri ' + tarikhPendek(t.tarikh) + ' · Hantar ' + tarikhPendek(t.tarikh_hantar) : labelTarikh(t.tarikh, true); }
  function labelTarikh(iso, panjang) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    var t = NAMA_HARI[d.getDay()] + ', ' + d.getDate() + ' ' + NAMA_BULAN[d.getMonth()];
    if (panjang && d.getFullYear() !== new Date().getFullYear()) t += ' ' + d.getFullYear();
    if (iso === hariIni()) t = 'Hari ini · ' + t;
    return t;
  }
  function namaPendek(n) { return String(n || '').split(/\s+/).slice(0, 2).join(' '); }
  // Nama untuk grid & jadual (versi 31): nama PENUH (CSS potong pada 2 baris). Jika panjang, buang kata penghubung
  // (bin/binti/a/l/a/p...) dahulu — nama keluarga murid India & Cina di hujung yang membezakan murid.
  var PENGHUBUNG = /^(bin|binti|bt|bte|b\.|bt\.|a\/l|a\/p|s\/o|d\/o)$/i;
  function namaGrid(n) {
    var w = String(n || '').trim().split(/\s+/);
    if (w.join(' ').length <= 20) return w.join(' ');
    var t = w.filter(function (x, i) { return i === 0 || !PENGHUBUNG.test(x); });
    return t.length ? t.join(' ') : w.join(' ');
  }

  /* Pelayar mini dalam WhatsApp/Telegram/Facebook/Instagram sering menyekat kamera. */
  function pelayarMini() {
    var ua = navigator.userAgent || '';
    var nama = /FBAN|FBAV|FB_IAB|FBIOS/.test(ua) ? 'Facebook' : /Instagram/.test(ua) ? 'Instagram' : /WhatsApp/i.test(ua) ? 'WhatsApp' : /Telegram/i.test(ua) ? 'Telegram' : /Line\//.test(ua) ? 'LINE' : /TikTok|musical_ly|Bytedance/i.test(ua) ? 'TikTok' : /Twitter/i.test(ua) ? 'X' : '';
    if (nama) return nama;
    if (/Android/.test(ua) && /; wv\)/.test(ua)) return 'aplikasi lain';
    if (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua) && !navigator.standalone && !window.matchMedia('(display-mode: standalone)').matches) return 'aplikasi lain';
    return '';
  }
  function iPhone() { return /iPhone|iPad|iPod/.test(navigator.userAgent || ''); }
  function mesejKamera(e) {
    var m = String(e && (e.name || e.message || e)), mini = pelayarMini(), pelayar = iPhone() ? 'Safari' : 'Chrome';
    var bukaLuar = 'Tekan ⋮ atau ⋯ di penjuru atas, kemudian pilih "Buka dalam ' + pelayar + '". Atau tekan Salin pautan dan tampal dalam ' + pelayar + '.';
    if (mini) return { teks: 'RP e-Class sedang dibuka dalam ' + mini + ', yang menyekat kamera. ' + bukaLuar, salin: true };
    if (/NotAllowed|Permission|denied/i.test(m)) return { teks: iPhone()
      ? 'Kebenaran kamera ditolak. Buka Tetapan → Safari → Kamera → pilih Tanya atau Benarkan, kemudian cuba lagi.'
      : 'Kebenaran kamera ditolak. Tekan ikon di sebelah kiri alamat laman → Kebenaran → Kamera → Benarkan, kemudian cuba lagi.' };
    if (/NotReadable|TrackStart|Could not start/i.test(m)) return { teks: 'Kamera sedang digunakan oleh aplikasi lain (contohnya panggilan video). Tutup aplikasi itu, kemudian cuba lagi.' };
    if (/NotFound|no camera|Camera not found|DevicesNotFound/i.test(m)) return { teks: /Android|iPhone|iPad/.test(navigator.userAgent || '')
      ? 'Kamera tidak dijumpai. Tutup aplikasi lain yang menggunakan kamera, atau buka RP e-Class dalam ' + pelayar + ', kemudian cuba lagi.'
      : 'Peranti ini tiada kamera. Gunakan telefon untuk scan QR.' };
    if (!navigator.mediaDevices || /secure|insecure|not supported|NotSupported/i.test(m)) return { teks: 'Pelayar ini tidak membenarkan kamera. Buka RP e-Class dalam ' + pelayar + '.', salin: true };
    return { teks: 'Kamera tidak dapat dibuka (' + m + '). Cuba tutup dan buka semula app.' };
  }
  function tunjukRalatKamera(el, e, kelas) {
    var r = mesejKamera(e);
    el.className = kelas + ' err';
    el.innerHTML = esc(r.teks) + (r.salin ? '<br><button class="btn secondary" style="margin-top:10px;min-height:40px" data-act="salin-pautan">Salin pautan</button>' : '');
  }

  /* Skrin tidak malap semasa kamera dibuka (jika telefon menyokong). */
  function kunciSkrin() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (l) { S.wake = l; }).catch(function () { /* tidak disokong: abaikan */ });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && S.scanner && !S.wake) kunciSkrin(); });

  function hentiScanner() {
    if (S.wake) { try { S.wake.release(); } catch (e) { /* abaikan */ } S.wake = null; }
    if (S.scanner) { try { S.scanner.stop(); S.scanner.destroy(); } catch (e) { /* abaikan */ } S.scanner = null; }
  }

  var toastTimer = null;
  function toast(msg, undoFn) {
    clearTimeout(toastTimer);
    $toast.innerHTML = '<span>' + esc(msg) + '</span>' + (undoFn ? '<button type="button" data-toast-undo>Undo</button>' : '');
    $toast.classList.add('show');
    var b = $toast.querySelector('[data-toast-undo]');
    if (b) b.onclick = function () { $toast.classList.remove('show'); undoFn(); };
    toastTimer = setTimeout(function () { $toast.classList.remove('show'); }, undoFn ? 6000 : 3200);
  }

  function errMsg(e) {
    var m = (e && (e.message || e.error_description)) || String(e || '');
    if (/KOD_TIDAK_SAH|Database error saving new user/i.test(m)) return 'Kod pendaftaran tidak sah.';
    if (/Invalid login credentials/i.test(m)) return 'Emel atau kata laluan salah.';
    if (/Email not confirmed/i.test(m)) return 'Emel belum disahkan. Semak peti masuk emel anda.';
    if (/User already registered/i.test(m)) return 'Emel ini sudah didaftarkan. Sila log masuk.';
    if (/Password should be at least/i.test(m)) return 'Kata laluan mesti sekurang-kurangnya 6 aksara.';
    if (/rate limit|too many/i.test(m)) return 'Terlalu banyak cubaan. Cuba lagi sebentar.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Tiada sambungan internet.';
    if (/BUKAN_ADMIN/.test(m)) return 'Hanya admin boleh buat ini.';
    return m || 'Ralat tidak diketahui.';
  }

  /* ---------- Ikon ---------- */
  var I = {
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>',
    moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    palette: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.4-1.2-1.8-1.2-3 0-1.1.9-2 2-2H17a4 4 0 0 0 4-4c0-4-4-7-9-7z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/></svg>',
    star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><path d="M12 3l2.4 5.6L20 9l-4.3 3.8L17 18.5 12 15.5 7 18.5l1.3-5.7L4 9l5.6-.4z"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    download: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    print: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
    gear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    pin: function (on) { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 14v7"/></svg>'; },
    google: '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
    mark: '<svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="rpn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A4D8F"/><stop offset="1" stop-color="#13294F"/></linearGradient><linearGradient id="rpy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE14D"/><stop offset="1" stop-color="#F2C200"/></linearGradient><clipPath id="rpc"><rect width="64" height="64" rx="18"/></clipPath></defs><g clip-path="url(#rpc)"><rect width="64" height="64" fill="url(#rpn)"/><path d="M38 64L64 38V64Z" fill="url(#rpy)"/></g><g fill="none" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(32 31) scale(0.84) translate(-32.5 -32)"><path stroke="#fff" d="M14 46V18h8.5a7 7 0 0 1 0 14H14M23 32l6.5 14"/><path stroke="#fff" d="M36.5 46V18H45a7 7 0 0 1 0 14h-8.5"/></g></svg>', // logo RP e-Class (versi 35, Konsep A)
    qr: '<svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="gq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#6366F1"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#gq)"/><rect x="13" y="13" width="15" height="15" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><rect x="18.5" y="18.5" width="4" height="4" rx="1" fill="#fff"/><rect x="36" y="13" width="15" height="15" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><rect x="41.5" y="18.5" width="4" height="4" rx="1" fill="#fff"/><rect x="13" y="36" width="15" height="15" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><rect x="18.5" y="41.5" width="4" height="4" rx="1" fill="#fff"/><rect x="36" y="36" width="6" height="6" rx="1.5" fill="#FACC15"/><rect x="45" y="45" width="6" height="6" rx="1.5" fill="#fff"/><rect x="45" y="36" width="6" height="6" rx="1.5" fill="#fff"/><rect x="36" y="45" width="6" height="6" rx="1.5" fill="#F472B6"/></svg>'
  };

  var IK_MODUL = {
    attendx: '<path d="M4 12l4 4 8-9M14 16l2 2 4-5"/>',
    tasktrack: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    assessment: '<path d="M5 21V10M12 21V4M19 21v-7"/>',
    profil: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    pengajaran: '<path d="M4 19h16M6 15l4-4 3 3 5-6"/>',
    jadual: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    analisis: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13h6M9 17h4"/>',
    urus: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'
  };
  // 4 modul harian = navy + emas; 4 modul sekunder = lembut (keputusan mockup Perhimpunan Pagi).
  function ikonModul(id, size) {
    var utama = ['attendx', 'tasktrack', 'assessment', 'profil'].indexOf(id) >= 0;
    var s = size || 40, ik = Math.round(s * 0.5);
    return '<span class="mikon ' + (utama ? 'utama' : 'sekunder') + '" style="width:' + s + 'px;height:' + s + 'px;border-radius:' + Math.round(s * 0.3) + 'px"><svg width="' + ik + '" height="' + ik + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IK_MODUL[id] + '</svg></span>';
  }
  var IK = {
    imbas: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/></svg>',
    kalendar: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'
  };

  // Ikon modul rata (navy+emas / lembut) pada saiz tertentu — menggantikan logo gradien lama.
  function logo(id, size) { return ikonModul(id, size); }

  var MODUL = [
    { id: 'attendx', nama: 'Kehadiran', desc: 'Rekod kehadiran', },
    { id: 'tasktrack', nama: 'Buku', desc: 'Homework · kutip buku', },
    { id: 'assessment', nama: 'Penilaian', desc: 'PBD · kuiz · peperiksaan', },
    { id: 'profil', nama: 'Murid', desc: 'Profil murid · QR' },
    { id: 'pengajaran', nama: 'Pengajaran', desc: 'Belajar sampai mana' },
    { id: 'jadual', nama: 'Jadual', desc: 'Jadual waktu' },
    { id: 'analisis', nama: 'Report', desc: 'Statistik · laporan', },
    { id: 'urus', nama: 'Setting', desc: 'Murid kelas ini · QR' }
  ];

  /* ---------- Sheet ---------- */
  function openSheet(html, opts) {
    opts = opts || {};
    $sheet.innerHTML = '<div class="overlay" data-act="sheet-close-bg"><div class="sheet' + (opts.tall ? ' tall' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.label || 'Panel') + '"><div class="grab"></div>' + html + '</div></div>';
    var first = $sheet.querySelector(opts.focus || 'input, button:not([data-act="sheet-close-bg"])');
    if (first && opts.focus) setTimeout(function () { first.focus(); }, 60);
  }
  function closeSheet() { $sheet.innerHTML = ''; }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $sheet.innerHTML) closeSheet(); });

  /* ---------- Data ---------- */
  async function ensureProfil(force) {
    if (!S.session) return null;
    if (S.profil && !force) return S.profil;
    var r = await sb.from('profil').select('*').eq('id', S.session.user.id).maybeSingle();
    if (r.error) {
      var c = rangkaianGagal(r.error) && bacaCache();
      if (c && c.profil) { S.profil = c.profil; S.luarTalian = true; return S.profil; }
      throw r.error;
    }
    S.profil = r.data;
    return r.data;
  }

  async function loadData(force) {
    if (S.loaded && !force) return;
    var res = await Promise.all([
      sb.from('kelas').select('id,nama,subjek,warna,disemat,dicipta').order('dicipta'),
      sb.from('murid').select('id,nama,qr_token,kelas_murid(kelas_id,no_giliran)').order('nama'),
      sb.from('kelas_tetapan').select('kelas_id,bil_tp')
    ]);
    var e = res[0].error || res[1].error;
    if (e) {
      var c = rangkaianGagal(e) && bacaCache();
      if (!c) throw e;
      S.kelas = c.kelas || []; S.murid = c.murid || []; S.bilTp = c.bilTp || {}; S.loaded = true; S.luarTalian = true;
      return;
    }
    S.kelas = res[0].data || [];
    S.murid = res[1].data || [];
    S.bilTp = {}; (res[2].data || []).forEach(function (x) { S.bilTp[x.kelas_id] = x.bil_tp; });
    S.loaded = true; S.luarTalian = false;
    simpanCache();
    if (!S.susunLatar) { S.susunLatar = true; setTimeout(susunSemuaKelas, 0); }
  }
  // Kelas lama yang nombor giliran tersimpannya belum ikut abjad: kemas sekali selepas log masuk (senyap).
  async function susunSemuaKelas() {
    for (var i = 0; i < S.kelas.length; i++) {
      var list = muridKelas(S.kelas[i].id);
      if (list.some(function (m) { return m.noSimpan !== m.no; })) await susunGiliran(S.kelas[i].id);
    }
    simpanCache();
  }

  function muridKelas(kelasId) {
    return S.murid
      .map(function (m) {
        var l = (m.kelas_murid || []).filter(function (x) { return x.kelas_id === kelasId; })[0];
        return l ? { id: m.id, nama: m.nama, noSimpan: l.no_giliran } : null;
      })
      .filter(Boolean)
      .sort(bandingNama) // senarai SENTIASA A–Z ikut nama (permintaan cikgu, versi 24)
      .map(function (m, i) { m.no = i + 1; return m; });
  }
  function bilMurid(kelasId) { return muridKelas(kelasId).length; }
  function muridAktif() { return S.murid.filter(function (m) { return (m.kelas_murid || []).length > 0; }); }
  function cariKelas(id) { return S.kelas.filter(function (k) { return k.id === id; })[0]; }

  /* ---------- Rekod tanpa internet ----------
     Peti keluar (outbox) dalam telefon: rekod AttendX & TaskTrack yang gagal dihantar kerana tiada internet
     disimpan dahulu, kemudian dihantar automatik bila ada isyarat. Satu kunci = satu baris (murid + tarikh /
     murid + tugasan), jadi hantar dua kali tidak mencipta rekod berganda. Rekod yang ditolak pelayan TIDAK
     dipadam senyap: ia ditanda "gagal" dan guru yang memutuskan. */
  var JADUAL_LUAR = { kehadiran: 'kelas_id,murid_id,tarikh', status_tugasan: 'tugasan_id,murid_id' };
  function uid() { return S.session ? S.session.user.id : 'x'; }
  function simpanLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function bacaLS(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function bacaOutbox() { return bacaLS('et_outbox_' + uid(), []); }
  function tulisOutbox(a) { return simpanLS('et_outbox_' + uid(), a); }
  function kunciBaris(t, r) { return t + '|' + JADUAL_LUAR[t].split(',').map(function (c) { return r[c]; }).join('|'); }
  function rangkaianGagal(e) {
    if (navigator.onLine === false) return true;
    var m = String((e && (e.message || e.code)) || e || '');
    return /Failed to fetch|Load failed|NetworkError|network|fetch|timeout|JWT|PGRST301/i.test(m);
  }
  function masukOutbox(t, rows) {
    var ob = bacaOutbox(), idx = {}, now = Date.now();
    ob.forEach(function (x, i) { idx[x.k] = i; });
    rows.forEach(function (r) {
      var k = kunciBaris(t, r), item = { k: k, t: t, r: r, w: now };
      if (idx[k] !== undefined) ob[idx[k]] = item; else { idx[k] = ob.length; ob.push(item); }
    });
    var ok = tulisOutbox(ob);
    kemasPetunjukOutbox();
    return ok;
  }
  function keluarkanOutbox(dihantar) { // dihantar: { kunci: masa_tulis }
    var ob = bacaOutbox();
    var baki = ob.filter(function (x) { return !(dihantar[x.k] !== undefined && x.w <= dihantar[x.k]); });
    if (baki.length !== ob.length) tulisOutbox(baki);
  }
  var maklumLuar = false;
  // Satu tanda simpan yang SAMA untuk semua modul (versi 21): pil kecil di atas skrin.
  var tandaPemasa;
  function tandaDisimpan(luar) {
    var el = document.getElementById('tanda-simpan');
    if (!el) { el = document.createElement('div'); el.id = 'tanda-simpan'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = luar ? '⏳ Disimpan dalam telefon' : '✓ Disimpan';
    el.className = 'tunjuk' + (luar ? ' luar' : '');
    clearTimeout(tandaPemasa); tandaPemasa = setTimeout(function () { el.className = ''; }, 1400);
  }

  async function simpanRekod(t, rows) {
    var mula = Date.now();
    if (navigator.onLine === false) return masukOutbox(t, rows) ? (tandaDisimpan(true), { luar: true }) : { error: { message: 'Storan telefon penuh. Rekod tidak disimpan.' } };
    var r = await sb.from(t).upsert(rows, { onConflict: JADUAL_LUAR[t] });
    if (r.error && rangkaianGagal(r.error)) return masukOutbox(t, rows) ? (tandaDisimpan(true), { luar: true }) : { error: r.error };
    if (r.error) return { error: r.error };
    var d = {}; rows.forEach(function (x) { d[kunciBaris(t, x)] = mula; });
    keluarkanOutbox(d); // rekod lama dalam peti untuk murid yang sama sudah tidak relevan
    kemasPetunjukOutbox();
    tandaDisimpan();
    return { ok: true };
  }
  function maklumLuarTalian(res) {
    if (res && res.luar && !maklumLuar) { maklumLuar = true; toast('Tiada internet. Rekod disimpan dalam telefon dan akan dihantar automatik.'); }
  }
  function rekodLuar(t, tapis) {
    var o = {};
    bacaOutbox().forEach(function (x) { if (x.t === t && tapis(x.r)) o[x.k] = x.r; });
    return Object.keys(o).map(function (k) { return o[k]; });
  }

  var hantarSibuk = false;
  async function hantarOutbox(tunjuk) {
    if (hantarSibuk || !S.session) return;
    var ob = bacaOutbox().filter(function (x) { return !x.gagal; });
    if (!ob.length) { if (tunjuk) toast('Tiada rekod untuk dihantar.'); kemasPetunjukOutbox(); return; }
    if (navigator.onLine === false) { if (tunjuk) toast('Masih tiada internet.'); return; }
    hantarSibuk = true;
    var terhenti = false, berjaya = 0, gagal = 0;
    try {
      for (var t in JADUAL_LUAR) {
        var items = ob.filter(function (x) { return x.t === t; });
        for (var i = 0; i < items.length && !terhenti; i += 300) {
          var cebis = items.slice(i, i + 300);
          var r = await sb.from(t).upsert(cebis.map(function (x) { return x.r; }), { onConflict: JADUAL_LUAR[t] });
          if (!r.error) { var d = {}; cebis.forEach(function (x) { d[x.k] = x.w; }); keluarkanOutbox(d); berjaya += cebis.length; continue; }
          if (rangkaianGagal(r.error)) { terhenti = true; break; }
          // Ralat lain: hantar satu-satu untuk kenal pasti rekod yang ditolak.
          for (var j = 0; j < cebis.length; j++) {
            var x = cebis[j], r1 = await sb.from(t).upsert([x.r], { onConflict: JADUAL_LUAR[t] });
            if (!r1.error) { var d1 = {}; d1[x.k] = x.w; keluarkanOutbox(d1); berjaya++; }
            else if (rangkaianGagal(r1.error)) { terhenti = true; break; }
            else { tandaGagal(x, errMsg(r1.error)); gagal++; }
          }
        }
        if (terhenti) break;
      }
    } finally { hantarSibuk = false; kemasPetunjukOutbox(); if (S.ax && $app.querySelector('[data-ax-status]')) segarAttendX(); }
    if (berjaya && !terhenti) maklumLuar = false;
    if (tunjuk || berjaya || gagal) toast(terhenti ? 'Sambungan terputus. Akan cuba lagi.' : gagal ? berjaya + ' rekod dihantar, ' + gagal + ' ditolak. Tekan petunjuk untuk butiran.' : berjaya + ' rekod tertangguh telah dihantar.');
  }
  function tandaGagal(x, sebab) {
    var ob = bacaOutbox();
    ob.forEach(function (y) { if (y.k === x.k && y.w === x.w) { y.gagal = true; y.sebab = sebab; } });
    tulisOutbox(ob);
  }
  function kiraOutbox() {
    var ob = bacaOutbox();
    return { tunggu: ob.filter(function (x) { return !x.gagal; }).length, gagal: ob.filter(function (x) { return x.gagal; }).length };
  }
  function htmlOutbox() {
    var c = kiraOutbox();
    if (!c.tunggu && !c.gagal) return '';
    return '<button class="outbox-bar' + (c.gagal && !c.tunggu ? ' gagal' : '') + '" data-act="outbox">' +
      (c.tunggu ? '⏳ ' + c.tunggu + ' rekod belum dihantar' : '') + (c.tunggu && c.gagal ? ' · ' : '') + (c.gagal ? '⚠ ' + c.gagal + ' ditolak' : '') + '<b>' + (c.tunggu ? 'Hantar' : 'Lihat') + '</b></button>';
  }
  function kemasPetunjukOutbox() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-outbox]'), function (el) { el.innerHTML = htmlOutbox(); });
    var sc = $app.querySelector('[data-saved]'); if (sc) sc.outerHTML = savedChip();
  }
  function sheetOutbox() {
    var ob = bacaOutbox(), c = kiraOutbox();
    var nama = {}; S.murid.forEach(function (m) { nama[m.id] = m.nama; });
    var gagal = ob.filter(function (x) { return x.gagal; });
    openSheet('<div class="between"><h2>Rekod dalam telefon</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p class="sub" style="margin:0">' + (c.tunggu ? '<b>' + c.tunggu + ' rekod</b> disimpan dalam telefon kerana tiada internet. Ia akan dihantar automatik bila ada isyarat. <b>Jangan log keluar</b> sebelum ia dihantar.' : 'Tiada rekod menunggu.') + '</p>' +
      (c.tunggu ? '<button class="btn block" data-act="outbox-hantar">Hantar sekarang</button>' : '') +
      (gagal.length ? '<span class="section-title" style="margin-top:6px">Ditolak oleh pelayan (' + gagal.length + ')</span><p class="sub" style="margin:0">Biasanya kerana murid sudah dibuang dari kelas atau tugasan sudah dipadam. Rekod ini tidak dipadam sendiri.</p>' +
        '<div class="sheet-scroll">' + gagal.slice(0, 50).map(function (x) {
          var r = x.r, apa = x.t === 'kehadiran' ? 'Kehadiran ' + tarikhDMY(r.tarikh) + ': ' + (r.hadir ? 'Hadir' : 'Tidak hadir') : 'Homework: ' + (r.siap ? 'Siap' : 'Tidak siap');
          return '<div class="list-row"><span class="grow"><b style="display:block;font-size:14px">' + esc(nama[r.murid_id] || 'Murid tidak dijumpai') + '</b><span class="sub">' + esc(apa) + ' · ' + esc(x.sebab || '') + '</span></span></div>';
        }).join('') + '</div><button class="btn danger block" data-act="outbox-buang">Buang ' + gagal.length + ' rekod yang ditolak</button>' : ''),
      { label: 'Rekod dalam telefon' });
  }

  /* Salinan kecil dalam telefon supaya app boleh dibuka tanpa internet. Dipadam semasa log keluar. */
  function simpanCache() { simpanLS('et_cache_' + uid(), { profil: S.profil, kelas: S.kelas, murid: S.murid, bilTp: S.bilTp, t: Date.now() }); }
  function bacaCache() { return bacaLS('et_cache_' + uid(), null); }
  function padamCacheTelefon() {
    var buang = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^et_(cache|outbox)_/.test(k)) buang.push(k); }
    buang.forEach(function (k) { localStorage.removeItem(k); });
  }
  window.addEventListener('online', function () { hantarOutbox(false); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && navigator.onLine !== false) hantarOutbox(false); });
  setInterval(function () { if (navigator.onLine !== false && kiraOutbox().tunggu) hantarOutbox(false); }, 30000);

  /* ---------- Router ---------- */
  async function route() {
    if (S.hashKini && location.hash !== S.hashKini && !tinggalTdk()) { history.replaceState(null, '', S.hashKini); return; }
    if (S.hashKini !== location.hash) { S.tdk = null; S.langkah = (S.langkah || 0) + 1; }
    S.hashKini = location.hash;
    if (!/^#\/urus\/lapor/.test(location.hash)) S.halamanLalu = location.hash;
    closeSheet();
    hentiScanner();
    try {
      if (S.recovery) return renderSetPassword();
      if (!S.session) return renderAuth();
      var p = await ensureProfil();
      if (!p) return renderTiadaProfil();
      if (p.status === 'perlu_kod') return renderPerluKod();
      if (p.status === 'menunggu') return renderStatus('menunggu');
      if (p.status === 'ditolak') return renderStatus('ditolak');
      await loadData();
      var h = location.hash.replace(/^#\/?/, '').split('/');
      if (h[0] === 'kelas' && h[1]) return renderKelas(h[1]);
      if (h[0] === 'notif' && h[1] && h[2]) return renderNotif(h[1], h[2]);
      if (h[0] === 'urus' && h[1] === 'kelas' && h[2]) return renderUrusKelas(h[2], h[3]);
      if (h[0] === 'urus') return renderUrus(h[1]);
      if (h[0] === 'modul' && h[1] === 'murid' && h[2]) return renderSenaraiMurid(h[2]);
      if (h[0] === 'modul' && h[1] === 'pengajaran' && h[2]) return renderPengajaran(h[2]);
      if (h[0] === 'modul' && h[1] === 'jadual' && h[2]) return renderJadual(h[2]);
      if (h[0] === 'jadual-lihat') return renderJadualLihat();
      if (h[0] === 'jadual') return renderJadual(null);
      if (h[0] === 'modul' && h[1] === 'attendx' && h[2]) return renderAttendX(h[2], h[3]);
      if (h[0] === 'modul' && h[1] === 'tasktrack' && h[2] && (h[3] === 'kr' || h[3] === 'buku')) return renderTaskTrack(h[2], h[3]);
      if (h[0] === 'modul' && h[1] === 'tasktrack' && h[2] && h[3]) return renderTugasan(h[2], h[3]);
      if (h[0] === 'modul' && h[1] === 'tasktrack' && h[2]) return renderTaskTrack(h[2]);
      if (h[0] === 'kutip' && h[1] && h[2]) return renderKutip(h[1], h[2]);
      if (h[0] === 'buku' && h[1] && h[2]) return renderBuku(h[1], h[2], h[3]);
      if (h[0] === 'modul' && h[1] === 'assessment' && h[2]) return renderAssessment(h[2], h[3]);
      if (h[0] === 'pbd' && h[1] && h[2]) return renderPbdItem(h[1], h[2], h[3]);
      if (h[0] === 'nilai' && h[1] && h[2]) return renderPenilaian(h[1], h[2]);
      if (h[0] === 'modul' && h[1] === 'analisis' && h[2]) return renderAnalisis(h[2], h[3]);
      if (h[0] === 'laporan' && h[1] && h[2]) return renderLaporan(h[1], h[2], h[3], h[4]);
      if (h[0] === 'modul' && h[1]) return renderModul(h[1], h[2]);
      if (h[0] === 'cetak' && h[1]) return renderCetak(h[1]);
      if (h[0] === 'scan') return renderScan();
      if (h[0] === 'm' && h[1]) return bukaToken(h[1]);
      if (h[0] === 'murid' && h[1] && h[2] === 'buku') return renderBukuMurid(h[1]);
      if (h[0] === 'murid' && h[1] && h[2] === 'hadir') return renderHadirMurid(h[1]);
      if (h[0] === 'murid' && h[1] && h[2] === 'nilai') return renderNilaiMurid(h[1]);
      if (h[0] === 'murid' && h[1]) return renderMurid(h[1]);
      return renderHome();
    } catch (e) {
      renderRalat(e);
    }
  }

  function renderRalat(e) {
    $app.innerHTML = '<div class="page"><div class="empty" style="margin:auto"><h2>Tidak dapat memuatkan</h2><p class="sub">' + esc(errMsg(e)) + '</p><button class="btn" data-act="reload">Cuba lagi</button></div></div>';
  }

  /* ---------- Log masuk / daftar ---------- */
  function renderAuth(msg) {
    var daftar = S.authTab === 'daftar';
    $app.innerHTML =
      '<div class="auth">' +
        '<span class="segitiga" aria-hidden="true"></span>' +
        '<div class="stack auth-head" style="gap:14px"><div class="auth-logo" role="img" aria-label="Logo RP e-Class"></div>' +
        '<div><h1>RP <span style="color:var(--acc)">e-Class</span></h1><p class="sub" style="margin:4px 0 0">Pengurusan kelas untuk guru · versi ' + VERSI + '</p></div></div>' +
        // Versi 36: Google di atas (log masuk & daftar), cara emel kekal di bawah. Butang hanya dipapar bila
        // pembekal Google sudah diaktifkan di Supabase (semakGoogle), supaya guru tidak tersesat ke halaman ralat.
        '<div class="stack" data-google hidden style="gap:12px"><button class="btn block google-btn" type="button" data-act="google">' + I.google + 'Teruskan dengan Google</button>' +
        '<div class="atau"><span>atau guna emel</span></div></div>' +
        '<div class="tabs" role="tablist">' +
          '<button role="tab" aria-selected="' + !daftar + '" data-act="auth-tab" data-tab="masuk">Log masuk</button>' +
          '<button role="tab" aria-selected="' + daftar + '" data-act="auth-tab" data-tab="daftar">Daftar</button>' +
        '</div>' +
        '<form class="stack" style="gap:14px" data-form="' + (daftar ? 'daftar' : 'masuk') + '" novalidate>' +
          (daftar ? '<label class="field"><span>Nama</span><input class="input" name="nama" autocomplete="name" placeholder="Cikgu Aina binti Ali" required></label>' : '') +
          '<label class="field"><span>Emel</span><input class="input" name="emel" type="email" autocomplete="email" inputmode="email" placeholder="nama@gmail.com" required></label>' +
          '<label class="field"><span>Kata laluan</span><input class="input" name="laluan" type="password" autocomplete="' + (daftar ? 'new-password' : 'current-password') + '" placeholder="Sekurang-kurangnya 6 aksara" required></label>' +
          (daftar ? '<label class="field"><span>Kod pendaftaran</span><input class="input" name="kod" autocapitalize="characters" placeholder="Kod daripada admin" required></label>' : '') +
          '<p class="error" data-err>' + esc(msg || '') + '</p>' +
          '<button class="btn block" type="submit">' + (daftar ? 'Daftar akaun' : 'Log masuk') + '</button>' +
          (!daftar ? '<button class="btn ghost" type="button" data-act="lupa">Lupa kata laluan?</button>' : '<p class="sub" style="margin:0">Selepas daftar, akaun perlu diluluskan oleh admin sebelum boleh digunakan.</p>') +
        '</form>' +
        // Versi 64: pautan dasar privasi (syarat Google untuk publish log masuk Google).
        '<p class="sub" style="text-align:center;margin:4px 0 0"><a href="privasi.html" style="color:inherit">Dasar privasi</a></p>' +
      '</div>';
    semakGoogle();
  }
  // Tanya Supabase sama ada log masuk Google sudah diaktifkan (tetapan awam, tiada data guru).
  async function semakGoogle() {
    if (S.googleOn === undefined) {
      try {
        var res = await fetch(cfg.supabaseUrl + '/auth/v1/settings', { headers: { apikey: cfg.supabaseKey } });
        var j = await res.json(); S.googleOn = !!(j && j.external && j.external.google);
      } catch (e) { S.googleOn = false; }
    }
    var el = $app.querySelector('[data-google]'); if (el) el.hidden = !S.googleOn;
  }
  async function masukGoogle() {
    var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
    if (r.error) toast(errMsg(r.error));
  }

  // Akaun Google baharu: masukkan kod pendaftaran dahulu (status perlu_kod → menunggu kelulusan admin).
  function renderPerluKod() {
    $app.innerHTML = '<div class="auth">' +
      '<div class="auth-logo" role="img" aria-label="Logo RP e-Class"></div>' +
      '<h1>Satu langkah lagi</h1>' +
      '<p class="sub">Anda log masuk sebagai <b>' + esc(S.profil.emel || '') + '</b>. Masukkan kod pendaftaran daripada admin untuk meneruskan.</p>' +
      '<form class="stack" style="gap:14px" data-form="guna-kod" novalidate>' +
        '<label class="field"><span>Nama</span><input class="input" name="nama" autocomplete="name" value="' + esc(S.profil.nama || '') + '" placeholder="Cikgu Aina binti Ali" required></label>' +
        '<label class="field"><span>Kod pendaftaran</span><input class="input" name="kod" autocapitalize="characters" autocomplete="off" placeholder="Kod daripada admin" required></label>' +
        '<p class="error" data-err></p>' +
        '<button class="btn block" type="submit">Hantar</button>' +
        '<p class="sub" style="margin:0">Selepas itu, akaun perlu diluluskan oleh admin sebelum boleh digunakan.</p>' +
      '</form>' +
      '<button class="btn secondary block" data-act="keluar">Log keluar</button></div>';
  }
  async function submitGunaKod(form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var nama = form.nama.value.trim(), kod = form.kod.value.trim();
    if (!nama || !kod) { err.textContent = 'Isi nama dan kod pendaftaran.'; return; }
    btn.disabled = true; err.textContent = '';
    var r = await sb.rpc('guna_kod', { kod: kod, nama: nama });
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    if (!r.data) { err.textContent = 'Kod pendaftaran tidak sah.'; return; }
    await ensureProfil(true); route();
  }

  async function submitMasuk(form) {
    var f = new FormData(form), err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var emel = String(f.get('emel') || '').trim(), laluan = String(f.get('laluan') || '');
    if (!emel || !laluan) { err.textContent = 'Isi emel dan kata laluan.'; return; }
    btn.disabled = true; err.textContent = '';
    var r = await sb.auth.signInWithPassword({ email: emel, password: laluan });
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
  }

  async function submitDaftar(form) {
    var f = new FormData(form), err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var nama = String(f.get('nama') || '').trim(), emel = String(f.get('emel') || '').trim();
    var laluan = String(f.get('laluan') || ''), kod = String(f.get('kod') || '').trim();
    if (!nama || !emel || !laluan || !kod) { err.textContent = 'Isi semua maklumat.'; return; }
    if (laluan.length < 6) { err.textContent = 'Kata laluan mesti sekurang-kurangnya 6 aksara.'; return; }
    btn.disabled = true; err.textContent = '';
    var c = await sb.rpc('semak_kod', { kod: kod });
    if (c.error) { btn.disabled = false; err.textContent = errMsg(c.error); return; }
    if (!c.data) { btn.disabled = false; err.textContent = 'Kod pendaftaran tidak sah.'; return; }
    var r = await sb.auth.signUp({
      email: emel, password: laluan,
      options: { data: { nama: nama, kod: kod }, emailRedirectTo: location.origin + location.pathname }
    });
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    if (!r.data.session) {
      $app.innerHTML = '<div class="auth"><div class="auth-logo" role="img" aria-label="Logo RP e-Class"></div><h1>Semak emel anda</h1><p class="sub">Kami hantar pautan pengesahan ke <b>' + esc(emel) + '</b>. Tekan pautan tersebut, kemudian log masuk.</p><button class="btn block" data-act="ke-masuk">Ke log masuk</button></div>';
    }
  }

  async function lupaLaluan() {
    var input = $app.querySelector('input[name=emel]');
    var emel = input ? input.value.trim() : '';
    var err = $app.querySelector('[data-err]');
    if (!emel) { if (err) err.textContent = 'Taip emel anda dahulu, kemudian tekan "Lupa kata laluan?".'; return; }
    var r = await sb.auth.resetPasswordForEmail(emel, { redirectTo: location.origin + location.pathname });
    if (r.error) { if (err) err.textContent = errMsg(r.error); return; }
    toast('Pautan tetapan semula dihantar ke emel anda.');
  }

  function renderSetPassword() {
    $app.innerHTML = '<div class="auth"><div class="auth-logo" role="img" aria-label="Logo RP e-Class"></div><h1>Kata laluan baharu</h1>' +
      '<form class="stack" data-form="laluan-baru" novalidate><label class="field"><span>Kata laluan baharu</span><input class="input" type="password" name="laluan" autocomplete="new-password" required></label><p class="error" data-err></p><button class="btn block" type="submit">Simpan</button></form></div>';
  }

  function renderStatus(st) {
    var tunggu = st === 'menunggu';
    $app.innerHTML = '<div class="auth">' +
      '<div class="auth-logo" role="img" aria-label="Logo RP e-Class"></div>' +
      '<h1>' + (tunggu ? 'Menunggu kelulusan' : 'Akaun tidak diluluskan') + '</h1>' +
      '<p class="sub">' + (tunggu
        ? 'Terima kasih, ' + esc(S.profil.nama || 'Cikgu') + '. Akaun anda sudah didaftarkan dan sedang menunggu kelulusan admin. Sila cuba semula kemudian.'
        : 'Admin tidak meluluskan akaun ini. Hubungi admin RP e-Class sekolah anda.') + '</p>' +
      (tunggu ? '<button class="btn block" data-act="semak-status">Semak semula</button>' : '') +
      '<button class="btn secondary block" data-act="keluar">Log keluar</button></div>';
  }

  function renderTiadaProfil() {
    $app.innerHTML = '<div class="auth"><h1>Akaun tidak lengkap</h1><p class="sub">Profil akaun ini tidak dijumpai. Cuba log keluar dan daftar semula.</p><button class="btn block" data-act="keluar">Log keluar</button></div>';
  }

  /* ---------- Halaman utama ---------- */
  var KATA = [
    'Setiap murid berkembang pada masanya sendiri.',
    'Langkah kecil hari ini, kejayaan besar esok.',
    'Guru yang sabar melahirkan murid yang yakin.',
    'Satu kata semangat boleh mengubah hari seorang murid.',
    'Kemajuan lebih penting daripada kesempurnaan.',
    'Hari ini peluang baharu untuk setiap murid.',
    'Didik dengan hati, murid akan ingat sampai bila-bila.'
  ];

  // Nama sekolah ikut guru; kosong = nama sekolah asal app.
  function namaSekolah() { return ((S.profil && S.profil.sekolah) || '').trim() || 'SMK Rantau Panjang, Klang'; }

  function headerUtama() {
    // Perhimpunan Pagi: bar navy penuh lebar, garis emas 4 px, segitiga emas di sudut kanan atas.
    return '<header class="app-bar"><span class="segitiga" aria-hidden="true"></span>' +
      '<div class="brand"><span class="brand-mark">' + I.mark + '</span><span class="brand-teks"><span class="brand-name">RP <b>e-Class</b></span><span class="brand-sek">' + esc(namaSekolah()) + '</span></span></div>' +
      '<div class="row kanan" style="gap:8px">' +
        '<button class="icon-btn" data-act="mod" title="Mod cerah / gelap" aria-label="' + (isMod('dark') ? 'Tukar ke mod cerah' : 'Tukar ke mod gelap') + '">' + (isMod('dark') ? I.sun : I.moon) + '</button>' +
        '<a class="avatar-btn" href="#/urus" aria-label="Akaun saya" title="Akaun saya">' + esc(inisial(S.profil.nama)) + '</a>' +
      '</div></header>';
  }

  // Letak butang tambahan di hujung kanan kepala (cth. gear Tetapan di Jadual).
  function tambahKananKepala(kepala, html) {
    var i = kepala.lastIndexOf('</div></header>');
    return i < 0 ? kepala : kepala.slice(0, i) + '<div class="kepala-kanan">' + html + '</div>' + kepala.slice(i);
  }

  // Kepala halaman dalam (modul): bar navy + butang Kembali. Struktur '.row > .icon-btn[aria-label^=Kembali]' dikekalkan
  // supaya tekan tajuk = Kembali (versi 17) masih berfungsi.
  function kepalaHalaman(balik, tajuk, sub, aria) {
    var btn = balik === 'back'
      ? '<button class="icon-btn" data-act="back" aria-label="' + (aria || 'Kembali') + '">' + I.back + '</button>'
      : '<a class="icon-btn" href="' + balik + '" aria-label="' + (aria || 'Kembali') + '">' + I.back + '</a>';
    return '<header class="app-bar kepala-modul"><div class="row">' + btn +
      '<div class="kepala-teks"><h2>' + tajuk + '</h2>' + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div></div></header>';
  }

  function renderHome() {
    var now = new Date(), h = now.getHours();
    var ucapan = h < 12 ? 'Selamat pagi' : h < 14 ? 'Selamat tengah hari' : h < 19 ? 'Selamat petang' : 'Selamat malam';
    var hari = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'][now.getDay()];
    var bulan = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'][now.getMonth()];
    var nama = (S.profil.nama || '').replace(/^\s*(cikgu|cg\.?|teacher)\s+/i, '').split(/\s+/)[0] || '';
    $app.innerHTML = '<div class="page">' +
      headerUtama() +
      '<div class="salam"><span class="salam-tarikh">' + hari + ' · ' + now.getDate() + ' ' + bulan + '</span><h1>' + ucapan + (nama ? ', Cikgu ' + esc(nama) : '') + '</h1>' +
        (S.kelas.length ? '<p class="salam-sub">Barisan kelas anda sudah sedia.</p>' : '') + '</div>' +
      // Versi 66 (permintaan cikgu): kata-kata hikmah di halaman utama dibuang.
      '<label class="search">' + I.search + '<span class="sr">Cari murid atau kelas</span><input type="search" data-input="cari" placeholder="Cari murid atau kelas" value="' + esc(S.q) + '" autocomplete="off"></label>' +
      '<div class="between"><span class="seksyen-tajuk">Barisan kelas</span>' + savedChip() + '</div>' +
      '<div class="stack" data-home-list>' + homeList() + '</div>' +
      '<span class="sub">' + S.kelas.length + ' kelas · ' + muridAktif().length + ' murid</span>' +
      // Versi 74 (permintaan cikgu): bawah sekali hanya SATU butang → gambar jadual penuh skrin (landskap, lihat sahaja).
      '<a class="hj-btn" href="#/jadual-lihat"><span class="hj-ikon">' + IK.kalendar + '</span><span class="grow"><b>Jadual saya</b><span class="sub">Lihat jadual minggu ini</span></span>' + I.chev + '</a>' +
    '</div>';
  }

  /* ---------- Gambar jadual (versi 74): penuh skrin, landskap, LIHAT SAHAJA ----------
     Dibuka dari butang "Jadual saya" di halaman utama. Telefon menegak → grid diputar 90° supaya
     dipapar landskap; telefon mendatar / komputer → terus. Tiada butang ubah: edit dalam kelas → Jadual. */
  async function renderJadualLihat() {
    var tutup = '<a class="jl-tutup" href="#/" aria-label="Tutup jadual">' + I.close + '</a>';
    $app.innerHTML = '<div class="jl"><div class="jl-putar"><p class="sub" style="margin:auto">Memuatkan jadual…</p>' + tutup + '</div></div>';
    var res = await Promise.all([
      sb.from('tetapan_guru').select('jadual_mula,jadual_minit,jadual_bil,jadual_rehat_selepas,jadual_rehat_minit,jadual_masa').maybeSingle(),
      sb.from('jadual').select('id,hari,waktu,panjang,kelas_id,teks')
    ]);
    if (location.hash !== '#/jadual-lihat') return;
    var e = res[0].error || res[1].error, box = $app.querySelector('.jl-putar');
    if (e) { box.innerHTML = '<p class="sub" style="margin:auto">' + esc(rangkaianGagal(e) ? 'Perlu internet untuk buka jadual.' : errMsg(e)) + '</p>' + tutup; return; }
    var t = Object.assign({}, TJ_ASAL, res[0].data || {});
    t.jadual_mula = String(t.jadual_mula).slice(0, 5);
    var slot = res[1].data || [], lajur = lajurJadual(t), colOf = {}, kini = new Date().getDay();
    var cols = '54px ' + lajur.map(function (c, i) { if (!c.rehat) colOf[c.n] = i + 2; return c.rehat ? 'minmax(22px, .4fr)' : 'minmax(0, 1fr)'; }).join(' ');
    var sel = ['<span style="grid-column:1;grid-row:1"></span>'];
    lajur.forEach(function (c, i) {
      if (c.rehat) sel.push('<span class="jd-rehat" style="grid-column:' + (i + 2) + ';grid-row:1 / span ' + (HARI_JADUAL.length + 1) + '">REHAT</span>');
      else sel.push('<span class="jd-kepala" style="grid-column:' + (i + 2) + ';grid-row:1"><b>' + c.n + '</b><span>' + keJam(c.mula) + '–' + keJam(c.tamat) + '</span></span>');
    });
    HARI_JADUAL.forEach(function (h, ri) {
      var r = ri + 2, guna = {};
      sel.push('<span class="jd-hari' + (h === kini ? ' kini' : '') + '" style="grid-row:' + r + ';position:static">' + NAMA_HARI[h].slice(0, 3) + '</span>');
      slot.filter(function (s) { return s.hari === h; }).forEach(function (s) {
        var akhir = s.waktu + s.panjang - 1;
        if (!colOf[s.waktu] || !colOf[akhir]) return;
        for (var w = s.waktu; w <= akhir; w++) guna[w] = 1;
        var k = s.kelas_id && cariKelas(s.kelas_id), wk = k ? warna(k.warna) : null;
        sel.push('<span class="jd-slot' + (k ? '' : ' lain') + '" style="grid-column:' + colOf[s.waktu] + ' / ' + (colOf[akhir] + 1) + ';grid-row:' + r + (wk ? ';background:' + wk.g + ';color:#fff' : '') + '">' + esc(k ? k.nama : s.teks) + (k && k.subjek ? '<small>' + esc(k.subjek) + '</small>' : '') + '</span>');
      });
      for (var n = 1; n <= t.jadual_bil; n++) if (!guna[n]) sel.push('<span class="jl-kosong" style="grid-column:' + colOf[n] + ';grid-row:' + r + '"></span>');
    });
    var nama = (S.profil && S.profil.nama) || '';
    box.innerHTML = '<div class="jl-atas"><a class="brand-mark" href="#/" aria-label="Kembali ke halaman utama" style="width:28px;height:28px">' + I.mark.replace(/width="34" height="34"/, 'width="28" height="28"') + '</a><b>Jadual ' + esc(nama ? 'Cikgu ' + nama.replace(/^\s*(cikgu|cg\.?)\s+/i, '') : '') + '</b>' +
        (slot.length ? '' : '<span class="sub">· belum diisi — isi dalam kelas → Jadual</span>') + '</div>' +
      '<div class="jl-grid" style="grid-template-columns:' + cols + ';grid-template-rows:40px repeat(' + HARI_JADUAL.length + ', minmax(0, 1fr))">' + sel.join('') + '</div>' + tutup;
  }

  /* ---------- Jadual di halaman utama (versi 73) ----------
     Kad dengan tab hari Isn–Jum (lalai hari ini; Sabtu/Ahad → Isnin). Setiap slot: masa, jalur warna kelas,
     nama kelas + subjek → tekan terus ke halaman kelas. "Lihat penuh" → grid jadual. Tarik, bukan tolak:
     tiada notifikasi, guru sendiri yang tatal ke bawah. */
  async function muatJadualUtama() {
    var res = await Promise.all([
      sb.from('tetapan_guru').select('jadual_mula,jadual_minit,jadual_bil,jadual_rehat_selepas,jadual_rehat_minit,jadual_masa').maybeSingle(),
      sb.from('jadual').select('id,hari,waktu,panjang,kelas_id,teks')
    ]);
    if (res[0].error || res[1].error) return; // senyap: bahagian ini pilihan
    var t = Object.assign({}, TJ_ASAL, res[0].data || {});
    t.jadual_mula = String(t.jadual_mula).slice(0, 5);
    S.homeJd = { t: t, slot: res[1].data || [] };
    var el = $app.querySelector('[data-home-jadual]');
    if (el) el.innerHTML = htmlJadualUtama();
  }
  function hariLalai() { var d = new Date().getDay(); return d >= 1 && d <= 5 ? d : 1; }
  function htmlJadualUtama() {
    var j = S.homeJd, t = j.t, hari = S.homeHari || hariLalai(), kini = new Date().getDay();
    var bil = function (h) { return j.slot.filter(function (s) { return s.hari === h; }).length; };
    var tab = HARI_JADUAL.map(function (h) {
      return '<button class="hj-tab' + (h === hari ? ' pilih' : '') + '" data-act="hj-hari" data-h="' + h + '" aria-pressed="' + (h === hari) + '">' +
        '<span>' + NAMA_HARI[h].slice(0, 3) + '</span>' + (bil(h) ? '<i>' + bil(h) + '</i>' : '<i class="kosong">–</i>') + (h === kini ? '<b class="hj-kini" aria-label="hari ini"></b>' : '') + '</button>';
    }).join('');
    var slot = j.slot.filter(function (s) { return s.hari === hari; }).sort(function (a, b) { return a.waktu - b.waktu; });
    var isi = slot.map(function (s) {
      var a = infoWaktu(t, s.waktu), b = infoWaktu(t, s.waktu + s.panjang - 1);
      var masa = a && b ? keJam(a.mula) + '<span>' + keJam(b.tamat) + '</span>' : 'W' + s.waktu;
      var k = s.kelas_id && cariKelas(s.kelas_id), w = k ? warna(k.warna) : null;
      var waktuLbl = 'Waktu ' + s.waktu + (s.panjang > 1 ? '–' + (s.waktu + s.panjang - 1) : '');
      var badan = '<span class="hj-masa">' + masa + '</span><span class="hj-jalur" style="background:' + (w ? w.g : 'var(--line)') + '"></span>' +
        '<span class="grow" style="min-width:0"><b>' + esc(k ? k.nama : s.teks) + '</b><span class="sub">' + esc((k && k.subjek ? k.subjek + ' · ' : '') + waktuLbl) + '</span></span>';
      return k ? '<a class="hj-slot" href="#/kelas/' + k.id + '">' + badan + '<span class="muted">' + I.chev + '</span></a>' : '<div class="hj-slot lain">' + badan + '</div>';
    }).join('');
    var pautanPenuh = S.kelas.length ? '<a class="hj-penuh" href="#/jadual">Lihat penuh ' + I.chev.replace('width="18" height="18"', 'width="14" height="14"') + '</a>' : '';
    return '<div class="between" style="margin-top:6px"><span class="section-title">Jadual</span>' + pautanPenuh + '</div>' +
      '<div class="card hj-kad"><div class="hj-tabs" role="group" aria-label="Pilih hari">' + tab + '</div>' +
        (isi ? '<div class="hj-senarai">' + isi + '</div>'
          : '<p class="sub hj-tiada">' + (j.slot.length ? 'Tiada kelas pada hari ' + NAMA_HARI[hari] + '.' : 'Belum ada jadual. Tekan <a href="#/jadual">Lihat penuh</a> untuk mula isi.') + '</p>') +
      '</div>';
  }

  function savedChip() {
    var on = navigator.onLine !== false, c = kiraOutbox();
    if (c.tunggu || c.gagal) return '<button class="saved off" data-saved data-act="outbox">' + (c.tunggu ? '⏳ ' + c.tunggu + ' rekod belum dihantar' : '⚠ ' + c.gagal + ' rekod ditolak') + '</button>';
    return '<span class="saved' + (on ? '' : ' off') + '" data-saved>' + (on ? I.check + 'Semua rekod disimpan' : 'Luar talian') + '</span>';
  }

  // Susunan kelas: disemat dahulu, kemudian ikut tarikh cipta. Nombor "Barisan 01, 02…" mengikut susunan ini.
  function kelasTersusun() {
    return S.kelas.slice().sort(function (a, b) { return (b.disemat - a.disemat) || (new Date(a.dicipta) - new Date(b.dicipta)); });
  }
  function nomborBarisan(id) {
    var n = kelasTersusun().findIndex(function (k) { return k.id === id; }) + 1;
    return (n < 10 ? '0' : '') + n;
  }

  function homeList() {
    var q = S.q.trim().toLowerCase(), out = '';
    if (q) {
      var mm = muridAktif().filter(function (m) { return m.nama.toLowerCase().indexOf(q) >= 0; }).slice(0, 5);
      if (mm.length) {
        out += '<span class="section-title">Murid</span>';
        out += mm.map(function (m) {
          var k = cariKelas((m.kelas_murid[0] || {}).kelas_id);
          // Versi 84 (permintaan cikgu): tekan murid dari carian → terus ke profil murid (dahulu ke halaman kelas).
          return '<a class="card murid-row" href="#/murid/' + m.id + '"><span class="murid-av">' + esc(inisial(m.nama)) + '</span><span class="grow"><span style="display:block;font-weight:700">' + esc(m.nama) + '</span><span class="sub">' + esc(k ? k.nama + (k.subjek ? ' · ' + k.subjek : '') : '') + '</span></span></a>';
        }).join('');
      }
    }
    var ks = kelasTersusun()
      .filter(function (k) { return !q || (k.nama + ' ' + k.subjek).toLowerCase().indexOf(q) >= 0; });
    if (!S.kelas.length) {
      out += '<div class="card empty"><span style="font-size:0">' + logo('urus', 56) + '</span><h2>Mula dengan kelas pertama</h2><p class="sub">Tambah kelas dan subjek yang cikgu ajar, kemudian masukkan senarai murid.</p><button class="btn" data-act="tambah-kelas">Tambah kelas</button></div>';
    } else if (!ks.length && !out.match(/murid-row/)) {
      out += '<p class="sub">Tiada kelas atau murid sepadan.</p>';
    }
    out += ks.map(function (k, no) {
      var w = warna(k.warna);
      return '<div class="card kelas-card"><a class="kelas-link" href="#/kelas/' + k.id + '">' +
        '<span class="kelas-no" aria-hidden="true">' + (no < 9 ? '0' : '') + (no + 1) + '</span>' +
        '<span class="kelas-av" style="background:' + w.g + ';color:' + w.fg + '"><span>' + esc(kodKelas(k.nama)) + '</span></span>' +
        '<span class="grow"><span class="kelas-name" style="display:block">' + esc(k.nama) + '</span><span class="sub">' + esc((k.subjek ? k.subjek + ' · ' : '') + bilMurid(k.id) + ' murid') + '</span></span></a>' +
        '<button class="pin' + (k.disemat ? ' on' : '') + '" data-act="pin" data-id="' + k.id + '" aria-pressed="' + !!k.disemat + '" aria-label="' + (k.disemat ? 'Nyahsemat kelas' : 'Semat kelas di atas') + '">' + I.pin(k.disemat) + '</button></div>';
    }).join('');
    if (S.kelas.length && !q) out += '<button class="tambah-baris" data-act="tambah-kelas">+ Tambah kelas</button>';
    return out;
  }

  function sheetTema() {
    openSheet('<h2>Tampilan</h2>' +
      '<div class="stack" style="gap:8px"><span class="section-title">Mod</span><div class="seg">' +
        '<button data-act="set-mod" data-mod="light" aria-pressed="' + isMod('light') + '">Cerah</button>' +
        '<button data-act="set-mod" data-mod="dark" aria-pressed="' + isMod('dark') + '">Gelap</button></div></div>' +
      '<button class="btn block" data-act="sheet-close">Siap</button>', { label: 'Tampilan' });
  }

  function sheetKelasBaru() {
    openSheet('<h2>Tambah kelas</h2>' +
      '<form class="stack" style="gap:14px" data-form="kelas-baru" novalidate>' +
        '<label class="field"><span>Nama kelas</span><input class="input" name="nama" placeholder="4 Bestari" required></label>' +
        pilihSubjek('') +
        '<div class="field"><span>Warna</span><div class="swatches">' + swatches(S.kelas.length % WARNA.length) + '</div><input type="hidden" name="warna" value="' + (S.kelas.length % WARNA.length) + '"></div>' +
        '<p class="error" data-err></p>' +
        '<button class="btn block" type="submit">Tambah kelas</button>' +
      '</form>', { label: 'Tambah kelas', focus: 'input[name=nama]' });
  }
  /* ---------- Pilih subjek (versi 32): senarai + kotak carian ----------
     Subjek dipilih (bukan ditaip) supaya ejaan sama di semua kelas — senarai Bab PBD dikongsi ikut nama subjek.
     Subjek yang guru sudah guna dipapar dahulu; jika tiada dalam senarai, guru boleh "Guna" apa yang ditaip. */
  var SUBJEK_KSSM = ['Asas Sains Komputer', 'Bahasa Arab', 'Bahasa Cina', 'Bahasa Iban', 'Bahasa Inggeris', 'Bahasa Kadazandusun',
    'Bahasa Melayu', 'Bahasa Punjabi', 'Bahasa Semai', 'Bahasa Tamil', 'Biologi', 'Ekonomi', 'Fizik', 'Geografi',
    'Grafik Komunikasi Teknikal', 'Kesusasteraan Cina', 'Kesusasteraan Melayu Komunikatif', 'Kesusasteraan Tamil', 'Kimia',
    'Literature in English', 'Lukisan Kejuruteraan', 'Matematik', 'Matematik Tambahan', 'Pendidikan Al-Quran dan As-Sunnah',
    'Pendidikan Islam', 'Pendidikan Jasmani', 'Pendidikan Jasmani dan Kesihatan', 'Pendidikan Kesihatan', 'Pendidikan Moral',
    'Pendidikan Muzik', 'Pendidikan Seni Visual', 'Pendidikan Syariah Islamiah', 'Perniagaan', 'Pertanian',
    'Prinsip Perakaunan', 'Reka Bentuk dan Teknologi', 'Reka Cipta', 'Sains', 'Sains Komputer', 'Sains Rumah Tangga',
    'Sains Sukan', 'Sains Tambahan', 'Sejarah', 'Tasawwur Islam', 'Teknologi Maklumat dan Komunikasi'];
  function kunciSubjek(x) { return String(x || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function subjekSaya() {
    var lihat = {}, out = [];
    S.kelas.forEach(function (k) { var n = String(k.subjek || '').trim(); if (n && !lihat[kunciSubjek(n)]) { lihat[kunciSubjek(n)] = 1; out.push(n); } });
    return out.sort(function (a, b) { return a.localeCompare(b, 'ms', { sensitivity: 'base' }); });
  }
  function pilihSubjek(nilai) {
    return '<div class="field" data-subjek-pilih><span>Subjek</span>' +
      '<input type="hidden" name="subjek" value="' + esc(nilai) + '">' +
      '<button type="button" class="input subjek-btn" data-act="subjek-buka" aria-expanded="false" aria-haspopup="listbox">' +
        '<span class="grow" data-subjek-label>' + (nilai ? esc(nilai) : '<span class="muted">Pilih subjek</span>') + '</span>' +
        '<span class="subjek-panah">' + I.chev + '</span></button>' +
      '<div class="subjek-panel" hidden>' +
        '<div class="search subjek-cari">' + I.search + '<input type="search" data-subjek-cari placeholder="Cari subjek" autocomplete="off" aria-label="Cari subjek" enterkeyhint="done"></div>' +
        '<div class="subjek-senarai" role="listbox" data-subjek-senarai></div>' +
      '</div></div>';
  }
  function senaraiSubjek(box) {
    var q = kunciSubjek(box.querySelector('[data-subjek-cari]').value), kini = kunciSubjek(box.querySelector('input[name=subjek]').value);
    var saya = subjekSaya(), kSaya = saya.map(kunciSubjek);
    var lain = SUBJEK_KSSM.filter(function (x) { return kSaya.indexOf(kunciSubjek(x)) < 0; });
    var cocok = function (x) { return !q || kunciSubjek(x).indexOf(q) >= 0; };
    var baris = function (x) {
      var on = kunciSubjek(x) === kini;
      return '<button type="button" class="subjek-item" role="option" aria-selected="' + on + '" data-subjek="' + esc(x) + '">' + esc(x) + (on ? I.check : '') + '</button>';
    };
    var a = saya.filter(cocok), b = lain.filter(cocok), html = '';
    var tepat = q && saya.concat(SUBJEK_KSSM).some(function (x) { return kunciSubjek(x) === q; });
    var taip = box.querySelector('[data-subjek-cari]').value.trim().replace(/\s+/g, ' ');
    if (a.length) html += '<div class="subjek-tajuk">Subjek anda</div>' + a.map(baris).join('');
    if (b.length) html += (a.length ? '<div class="subjek-tajuk">Subjek KSSM</div>' : '') + b.map(baris).join('');
    // Tiada dalam senarai → guru boleh guna apa yang ditaip (di bawah sekali supaya padanan senarai dipilih dahulu)
    if (q && !tepat) html += '<button type="button" class="subjek-item subjek-guna" data-subjek="' + esc(taip) + '">+ Guna "' + esc(taip) + '"</button>';
    if (!a.length && !b.length && !q) html += '<p class="sub" style="padding:8px 4px;margin:0">Tiada subjek.</p>';
    box.querySelector('[data-subjek-senarai]').innerHTML = html;
  }
  function tutupSubjek(box) {
    box.querySelector('.subjek-panel').hidden = true;
    box.querySelector('[data-act=subjek-buka]').setAttribute('aria-expanded', 'false');
  }
  function setSubjek(box, nilai) {
    box.querySelector('input[name=subjek]').value = nilai;
    box.querySelector('[data-subjek-label]').innerHTML = nilai ? esc(nilai) : '<span class="muted">Pilih subjek</span>';
    tutupSubjek(box);
  }
  document.addEventListener('click', function (e) {
    var it = e.target.closest('[data-subjek]');
    if (it) { setSubjek(it.closest('[data-subjek-pilih]'), it.dataset.subjek); return; }
  });
  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-subjek-cari]')) senaraiSubjek(e.target.closest('[data-subjek-pilih]'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.matches('[data-subjek-cari]')) return;
    e.preventDefault(); // jangan hantar borang; pilih baris pertama
    var box = e.target.closest('[data-subjek-pilih]'), first = box.querySelector('[data-subjek]');
    if (first) setSubjek(box, first.dataset.subjek);
  });

  function swatches(sel) {
    return WARNA.map(function (w, i) { return '<button type="button" class="swatch" data-act="pilih-warna" data-warna="' + i + '" aria-pressed="' + (i === sel) + '" aria-label="Warna ' + (i + 1) + '" style="background:' + w.g + '"></button>'; }).join('');
  }

  /* ======================================================================
     Versi 72 (permintaan cikgu 29 Nov 2026): modul JADUAL & PENGAJARAN.
     Kedua-duanya kotak dalam halaman kelas (di bawah Penilaian & Murid).
     ====================================================================== */

  /* ---------- Jadual: grid hari (kiri) × waktu ke berapa + masa (atas) ----------
     Satu jadual untuk SEMUA kelas guru (lihat sahaja — app tidak mengesan waktu).
     Masa dikira daripada tetapan waktu sekolah (sekali sahaja, butang ⚙). */
  var HARI_JADUAL = [1, 2, 3, 4, 5]; // Isnin–Jumaat
  var TJ_ASAL = { jadual_mula: '07:30', jadual_minit: 30, jadual_bil: 10, jadual_rehat_selepas: 6, jadual_rehat_minit: 20 };
  function minitKe(hhmm) { var p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function keJam(m) { return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2); }
  // Senarai lajur: setiap waktu {n, mula, tamat} dan satu lajur rehat {rehat:true}
  // Versi 83: masa setiap waktu boleh ditetapkan sendiri (jadual_masa = ["7:35-8:05", …]); jika tiada, dikira.
  function masaKira(t) {
    var out = [], m = minitKe(t.jadual_mula);
    for (var n = 1; n <= t.jadual_bil; n++) {
      out.push([m, m + t.jadual_minit]); m += t.jadual_minit;
      if (n === t.jadual_rehat_selepas && n < t.jadual_bil) m += t.jadual_rehat_minit;
    }
    return out;
  }
  function masaWaktu(t) {
    var c = Array.isArray(t.jadual_masa) && t.jadual_masa.length === t.jadual_bil ? t.jadual_masa.map(function (x) { var p = String(x).split('-'); return [minitKe(p[0]), minitKe(p[1])]; }) : null;
    return c && c.every(function (p) { return p[0] < p[1]; }) ? c : masaKira(t);
  }
  function lajurJadual(t) {
    var m2 = masaWaktu(t), out = [];
    m2.forEach(function (p, i) {
      var n = i + 1;
      out.push({ n: n, mula: p[0], tamat: p[1] });
      if (n === t.jadual_rehat_selepas && n < t.jadual_bil && m2[i + 1] && m2[i + 1][0] > p[1]) out.push({ rehat: true, mula: p[1], tamat: m2[i + 1][0] });
    });
    return out;
  }

  function infoWaktu(t, n) { return lajurJadual(t).filter(function (c) { return c.n === n; })[0]; }

  async function renderJadual(kelasId) {
    var k = kelasId ? cariKelas(kelasId) : null;
    if (kelasId && !k) return go('#/');
    // Versi 73: boleh dibuka dari halaman utama (#/jadual) tanpa kelas — Kembali ke halaman utama.
    var hash = location.hash, kepala = k ? kepalaModul(k, 'jadual', 'Jadual')
      : kepalaHalaman('#/', 'Jadual', 'Semua kelas saya');
    if (!S.jd) $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    var res = await Promise.all([
      sb.from('tetapan_guru').select('jadual_mula,jadual_minit,jadual_bil,jadual_rehat_selepas,jadual_rehat_minit,jadual_masa').maybeSingle(),
      sb.from('jadual').select('id,hari,waktu,panjang,kelas_id,teks')
    ]);
    if (location.hash !== hash) return;
    var e = res[0].error || res[1].error;
    if (e) { $app.innerHTML = '<div class="page">' + kepala + '<div class="card empty"><p class="sub">' + esc(rangkaianGagal(e) ? 'Perlu internet untuk buka jadual.' : errMsg(e)) + '</p></div></div>'; return; }
    var t = Object.assign({}, TJ_ASAL, res[0].data || {});
    t.jadual_mula = String(t.jadual_mula).slice(0, 5);
    S.jd = { kelasId: kelasId, t: t, slot: res[1].data || [], kepala: kepala };
    lukisJadual();
  }
  function lukisJadual() {
    var j = S.jd, t = j.t, lajur = lajurJadual(t), colOf = {}, hariIniNo = new Date().getDay();
    var cols = '48px ' + lajur.map(function (c, i) { if (!c.rehat) colOf[c.n] = i + 2; return c.rehat ? '28px' : '72px'; }).join(' ');
    var sel = ['<span style="grid-column:1;grid-row:1"></span>'];
    lajur.forEach(function (c, i) {
      if (c.rehat) sel.push('<span class="jd-rehat" style="grid-column:' + (i + 2) + ';grid-row:1 / span ' + (HARI_JADUAL.length + 1) + '">REHAT</span>');
      else sel.push('<span class="jd-kepala" style="grid-column:' + (i + 2) + ';grid-row:1"><b>' + c.n + '</b><span>' + keJam(c.mula) + '–' + keJam(c.tamat) + '</span></span>');
    });
    var bilKelas = {}, bilLain = 0;
    HARI_JADUAL.forEach(function (h, ri) {
      var r = ri + 2, guna = {};
      sel.push('<span class="jd-hari' + (h === hariIniNo ? ' kini' : '') + '" style="grid-row:' + r + '">' + NAMA_HARI[h].slice(0, 3) + '</span>');
      j.slot.filter(function (s) { return s.hari === h; }).forEach(function (s) {
        var akhir = s.waktu + s.panjang - 1;
        if (!colOf[s.waktu] || !colOf[akhir]) return; // di luar bilangan waktu semasa
        for (var w = s.waktu; w <= akhir; w++) guna[w] = 1;
        var k = s.kelas_id && cariKelas(s.kelas_id), wk = k ? warna(k.warna) : null;
        var label = k ? k.nama : s.teks;
        if (k) bilKelas[k.id] = (bilKelas[k.id] || 0) + s.panjang; else bilLain += s.panjang;
        sel.push('<button class="jd-slot' + (k ? '' : ' lain') + '" data-act="jd-isi" data-id="' + s.id + '" style="grid-column:' + colOf[s.waktu] + ' / ' + (colOf[akhir] + 1) + ';grid-row:' + r + (wk ? ';background:' + wk.g + ';color:#fff' : '') + '" aria-label="' + esc(NAMA_HARI[h] + ' waktu ' + s.waktu + (s.panjang > 1 ? '–' + akhir : '') + ': ' + label) + '">' + esc(label) + (k && k.subjek ? '<small>' + esc(k.subjek) + '</small>' : '') + '</button>');
      });
      for (var n = 1; n <= t.jadual_bil; n++) if (!guna[n]) sel.push('<button class="jd-kosong" data-act="jd-isi" data-hari="' + h + '" data-waktu="' + n + '" style="grid-column:' + colOf[n] + ';grid-row:' + r + '" aria-label="' + NAMA_HARI[h] + ' waktu ' + n + ' kosong"></button>');
    });
    var jum = Object.keys(bilKelas).reduce(function (a, id) { return a + bilKelas[id]; }, 0) + bilLain;
    var cip = Object.keys(bilKelas).map(function (id) { var k = cariKelas(id), w = warna(k.warna); return '<span class="chip chip-kelas" style="background:' + w.g + ';color:' + w.fg + '">' + esc(k.nama) + ' · ' + bilKelas[id] + ' waktu</span>'; }).join('') +
      (bilLain ? '<span class="chip" style="background:var(--soft);color:var(--sub)">Lain-lain · ' + bilLain + ' waktu</span>' : '');
    $app.innerHTML = '<div class="page">' +
      tambahKananKepala(j.kepala, '<button class="icon-btn" data-act="jd-tetapan" aria-label="Tetapan waktu sekolah" title="Tetapan waktu sekolah">' + I.gear + '</button>') +
      '<div class="card jd-kad"><div class="jd-skrol"><div class="jd-grid" style="grid-template-columns:' + cols + ';grid-template-rows:44px repeat(' + HARI_JADUAL.length + ', 52px)">' + sel.join('') + '</div></div></div>' +
      '<p class="sub" style="margin:0">' + jum + ' waktu seminggu · leret ke kanan untuk waktu seterusnya. Tekan petak kosong untuk isi, petak berisi untuk ubah.</p>' +
      (cip ? '<div class="row" style="gap:8px;flex-wrap:wrap">' + cip + '</div>' : '') +
    '</div>';
  }
  function sheetIsiJadual(el) {
    var j = S.jd, s = el.dataset.id ? j.slot.filter(function (x) { return x.id === el.dataset.id; })[0] : null;
    var hari = s ? s.hari : +el.dataset.hari, waktu = s ? s.waktu : +el.dataset.waktu, panjang = s ? s.panjang : 1;
    var c = infoWaktu(j.t, waktu);
    var kelasChip = S.kelas.map(function (k) {
      return '<label class="chip-radio"><input type="radio" name="kelas" value="' + k.id + '"' + (s && s.kelas_id === k.id ? ' checked' : '') + '><span>' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</span></label>';
    }).join('');
    openSheet('<form class="stack" style="gap:14px" data-form="jadual" data-id="' + (s ? s.id : '') + '" data-hari="' + hari + '" data-waktu="' + waktu + '" novalidate>' +
      '<div class="between"><div><h2>' + NAMA_HARI[hari] + ' · Waktu ' + waktu + '</h2><span class="sub">' + keJam(c.mula) + ' – ' + keJam(c.tamat) + '</span></div><button class="icon-sm" type="button" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      (kelasChip ? '<fieldset class="tangani-pilih"><legend class="field"><span>Kelas</span></legend>' + kelasChip + '</fieldset>' : '') +
      '<label class="field"><span>Atau tulis sendiri</span><input class="input" name="teks" maxlength="40" value="' + esc(s && s.teks ? s.teks : '') + '" placeholder="cth. Mesyuarat, Relief, Kokurikulum"></label>' +
      '<div class="between"><div><span class="sub" style="display:block">Panjang</span><b data-jd-masa>' + labelPanjang(waktu, panjang) + '</b></div>' +
        '<div class="row" style="gap:8px"><button class="icon-btn" type="button" data-act="jd-panjang" data-d="-1" aria-label="Kurang satu waktu">−</button><b data-jd-pj style="min-width:20px;text-align:center;font-size:18px">' + panjang + '</b><button class="icon-btn" type="button" data-act="jd-panjang" data-d="1" aria-label="Tambah satu waktu">+</button></div></div>' +
      '<input type="hidden" name="panjang" value="' + panjang + '">' +
      '<p class="error" data-err style="margin:0"></p><button class="btn block" type="submit">Simpan</button>' +
      (s ? '<button class="btn ghost block" type="button" data-act="jd-kosongkan" data-id="' + s.id + '" style="color:var(--danger)">Kosongkan petak</button>' : '') +
    '</form>', { label: 'Isi jadual' });
  }
  function labelPanjang(waktu, panjang) {
    var a = infoWaktu(S.jd.t, waktu), b = infoWaktu(S.jd.t, waktu + panjang - 1);
    return panjang + ' waktu' + (a && b ? ' · ' + keJam(a.mula) + ' – ' + keJam(b.tamat) : '');
  }
  function ubahPanjangJadual(el) {
    var form = el.closest('form'), inp = form.panjang, n = Math.max(1, Math.min(8, +inp.value + (+el.dataset.d)));
    var waktu = +form.dataset.waktu;
    if (waktu + n - 1 > S.jd.t.jadual_bil) n = S.jd.t.jadual_bil - waktu + 1;
    inp.value = n;
    form.querySelector('[data-jd-pj]').textContent = n;
    form.querySelector('[data-jd-masa]').textContent = labelPanjang(waktu, n);
  }
  async function simpanJadual(form) {
    var j = S.jd, err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var hari = +form.dataset.hari, waktu = +form.dataset.waktu, panjang = +form.panjang.value, id = form.dataset.id;
    var teks = form.teks.value.trim(), kelas = (form.querySelector('input[name=kelas]:checked') || {}).value || null;
    if (teks) kelas = null; // tulisan sendiri mengatasi pilihan kelas
    if (!teks && !kelas) { err.textContent = 'Pilih kelas atau tulis sendiri.'; return; }
    var akhir = waktu + panjang - 1, rs = j.t.jadual_rehat_selepas;
    if (akhir > j.t.jadual_bil) { err.textContent = 'Melebihi bilangan waktu sehari (' + j.t.jadual_bil + ').'; return; }
    if (rs > 0 && rs < j.t.jadual_bil && waktu <= rs && akhir > rs) { err.textContent = 'Slot tidak boleh merentasi waktu rehat. Buat dua slot berasingan.'; return; }
    var tindih = j.slot.filter(function (s) { return s.hari === hari && s.id !== id && s.waktu <= akhir && s.waktu + s.panjang - 1 >= waktu; })[0];
    if (tindih) { var tk = tindih.kelas_id && cariKelas(tindih.kelas_id); err.textContent = 'Bertindih dengan ' + (tk ? tk.nama : tindih.teks) + ' (waktu ' + tindih.waktu + '). Pendekkan atau kosongkan slot itu dahulu.'; return; }
    btn.disabled = true; err.textContent = '';
    var data = { hari: hari, waktu: waktu, panjang: panjang, kelas_id: kelas, teks: teks || null };
    var r = id ? await sb.from('jadual').update(data).eq('id', id) : await sb.from('jadual').insert(data);
    if (r.error) { btn.disabled = false; err.textContent = rangkaianGagal(r.error) ? 'Perlu internet untuk simpan jadual.' : errMsg(r.error); return; }
    closeSheet(); tandaDisimpan(); S.homeJd = null; renderJadual(j.kelasId);
  }
  async function kosongkanJadual(id) {
    var j = S.jd, s = j.slot.filter(function (x) { return x.id === id; })[0];
    var r = await sb.from('jadual').delete().eq('id', id);
    if (r.error) { toast(rangkaianGagal(r.error) ? 'Perlu internet.' : errMsg(r.error)); return; }
    closeSheet(); renderJadual(j.kelasId);
    toast('Petak dikosongkan.', s ? async function () {
      var u = await sb.from('jadual').insert({ hari: s.hari, waktu: s.waktu, panjang: s.panjang, kelas_id: s.kelas_id, teks: s.teks });
      if (u.error) toast(errMsg(u.error)); else renderJadual(j.kelasId);
    } : null);
  }
  function barisMasaJadual(senarai) {
    return senarai.map(function (p, i) {
      return '<div class="jd-masa-baris"><b>Waktu ' + (i + 1) + '</b><input class="input" type="time" name="m' + i + '" value="' + keJamPenuh(p[0]) + '" aria-label="Waktu ' + (i + 1) + ' mula"><span>–</span><input class="input" type="time" name="t' + i + '" value="' + keJamPenuh(p[1]) + '" aria-label="Waktu ' + (i + 1) + ' tamat"></div>';
    }).join('');
  }
  function keJamPenuh(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function sheetTetapanJadual() {
    var t = S.jd.t;
    openSheet('<form class="stack" style="gap:12px;flex:1;min-height:0" data-form="jadual-tetapan" novalidate>' +
      '<div class="between"><h2>Waktu sekolah</h2><button class="icon-sm" type="button" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<div class="sheet-scroll" style="gap:12px;padding:2px">' +
        '<p class="sub" style="margin:0">Isi cepat: tetapkan masa mula & minit sewaktu, tekan <b>Kira semula</b>. Kemudian ubah mana-mana waktu yang berbeza.</p>' +
        '<div class="jd-tetap">' +
          '<label class="field"><span>Waktu 1 mula</span><input class="input" type="time" name="mula" value="' + esc(t.jadual_mula) + '"></label>' +
          '<label class="field"><span>Satu waktu (minit)</span><input class="input" type="number" inputmode="numeric" name="minit" min="10" max="120" value="' + t.jadual_minit + '"></label>' +
          '<label class="field"><span>Bilangan waktu sehari</span><input class="input" type="number" inputmode="numeric" name="bil" min="1" max="16" value="' + t.jadual_bil + '"></label>' +
          '<label class="field"><span>Rehat selepas waktu</span><input class="input" type="number" inputmode="numeric" name="rs" min="0" max="16" value="' + t.jadual_rehat_selepas + '"></label>' +
          '<label class="field"><span>Rehat (minit)</span><input class="input" type="number" inputmode="numeric" name="rm" min="0" max="90" value="' + t.jadual_rehat_minit + '"></label>' +
          '<div class="field" style="justify-content:flex-end"><button class="btn secondary block" type="button" data-act="jd-kira">Kira semula</button></div>' +
        '</div>' +
        '<span class="section-title" style="margin:4px 0 0">Masa setiap waktu</span>' +
        '<div class="stack" style="gap:8px" data-jd-masa-senarai>' + barisMasaJadual(masaWaktu(t)) + '</div>' +
      '</div>' +
      '<p class="error" data-err style="margin:0"></p><button class="btn block" type="submit">Simpan</button>' +
    '</form>', { label: 'Waktu sekolah', tall: true });
  }
  function kiraSemulaMasa(form) {
    var t = { jadual_mula: form.mula.value || '07:30', jadual_minit: +form.minit.value || 30, jadual_bil: Math.max(1, Math.min(16, +form.bil.value || 10)), jadual_rehat_selepas: +form.rs.value || 0, jadual_rehat_minit: +form.rm.value || 0 };
    form.querySelector('[data-jd-masa-senarai]').innerHTML = barisMasaJadual(masaKira(t));
  }
  async function simpanTetapanJadual(form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var bil = +form.bil.value, rs = +form.rs.value, rm = +form.rm.value, minit = +form.minit.value;
    if (!(bil >= 1 && bil <= 16)) { err.textContent = 'Bilangan waktu mesti 1–16.'; return; }
    if (!(minit >= 10 && minit <= 120)) { err.textContent = 'Satu waktu mesti 10–120 minit.'; return; }
    if (!(rs >= 0 && rs <= 16) || !(rm >= 0 && rm <= 90)) { err.textContent = 'Semak tetapan rehat.'; return; }
    if (!form['m' + (bil - 1)]) kiraSemulaMasa(form); // bilangan waktu berubah tanpa Kira semula
    var masa = [], sebelum = -1;
    for (var i = 0; i < bil; i++) {
      var a = form['m' + i] && form['m' + i].value, b = form['t' + i] && form['t' + i].value;
      if (!a || !b) { err.textContent = 'Isi masa mula & tamat Waktu ' + (i + 1) + '.'; return; }
      if (minitKe(b) <= minitKe(a)) { err.textContent = 'Waktu ' + (i + 1) + ': masa tamat mesti selepas masa mula.'; return; }
      if (minitKe(a) < sebelum) { err.textContent = 'Waktu ' + (i + 1) + ' bermula sebelum Waktu ' + i + ' tamat.'; return; }
      sebelum = minitKe(b);
      masa.push(keJam(minitKe(a)) + '-' + keJam(minitKe(b)));
    }
    btn.disabled = true; err.textContent = '';
    var d = { jadual_mula: keJamPenuh(minitKe(form['m0'].value)), jadual_minit: minit, jadual_bil: bil, jadual_rehat_selepas: rs, jadual_rehat_minit: rm, jadual_masa: masa };
    var r = await sb.from('tetapan_guru').upsert(Object.assign({ guru_id: uid() }, d), { onConflict: 'guru_id' });
    if (r.error) { btn.disabled = false; err.textContent = rangkaianGagal(r.error) ? 'Perlu internet untuk simpan.' : errMsg(r.error); return; }
    closeSheet(); tandaDisimpan(); renderJadual(S.jd.kelasId);
  }


  /* ---------- Pengajaran: belajar sampai mana (subtopik PBD + catatan) ----------
     Satu "Rekod pengajaran" = tarikh + subtopik diajar (boleh banyak) + catatan → tanda ✓ sekali gus. */
  async function renderPengajaran(kelasId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    var hash = location.hash, kepala = kepalaModul(k, 'pengajaran', 'Pengajaran');
    if (!(S.aj && S.aj.kelasId === kelasId)) $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    var res = await Promise.all([
      sb.from('pbd_item').select('id,tajuk,urutan,pbd_sub(id,tajuk,urutan)').eq('subjek', subjekKunci(k)).order('urutan'),
      sb.from('pengajaran').select('id,tarikh,catatan,dicipta,pengajaran_sub(sub_id)').eq('kelas_id', kelasId).order('tarikh', { ascending: false }).order('dicipta', { ascending: false }).limit(500)
    ]);
    if (location.hash !== hash) return;
    var e = res[0].error || res[1].error;
    if (e) { $app.innerHTML = '<div class="page">' + kepala + '<div class="card empty"><p class="sub">' + esc(rangkaianGagal(e) ? 'Perlu internet untuk buka Pengajaran.' : errMsg(e)) + '</p></div></div>'; return; }
    var bab = (res[0].data || []).map(function (b) { b.pbd_sub = (b.pbd_sub || []).sort(function (x, y) { return x.urutan - y.urutan; }); return b; });
    S.aj = { kelasId: kelasId, bab: bab, rekod: res[1].data || [], kepala: kepala };
    lukisPengajaran();
  }
  function ringkasAjar(aj) {
    var diajar = {}, terakhir = {}, namaSub = {};
    aj.bab.forEach(function (b) { b.pbd_sub.forEach(function (s) { namaSub[s.id] = s.tajuk; }); });
    // rekod disusun terbaru dahulu → tarikh pertama diajar = yang paling lama
    aj.rekod.forEach(function (r) { (r.pengajaran_sub || []).forEach(function (x) { diajar[x.sub_id] = r.tarikh; }); });
    var akhir = aj.rekod.filter(function (r) { return (r.pengajaran_sub || []).length; })[0];
    if (akhir) akhir.pengajaran_sub.forEach(function (x) { terakhir[x.sub_id] = 1; });
    var jum = 0, siap = 0;
    aj.bab.forEach(function (b) { b.pbd_sub.forEach(function (s) { jum++; if (diajar[s.id]) siap++; }); });
    return { diajar: diajar, terakhir: terakhir, akhir: akhir, jum: jum, siap: siap, pct: jum ? Math.round(siap / jum * 100) : 0, namaSub: namaSub };
  }
  function lukisPengajaran() {
    var aj = S.aj, g = ringkasAjar(aj);
    var kemajuan = '<div class="card stack" style="padding:16px;gap:10px">' +
      '<div class="between"><b>Kemajuan silibus</b><b style="font-size:22px;color:var(--acc)">' + g.pct + '%</b></div>' +
      '<div class="meter"><span style="width:' + Math.max(g.pct, 2) + '%;background:var(--acc)"></span></div>' +
      '<span class="sub">' + (g.jum ? g.siap + ' daripada ' + g.jum + ' subtopik sudah diajar' : 'Belum ada subtopik. Tambah Bab & subtopik dalam Penilaian → PBD.') +
        (g.akhir ? ' · terakhir ' + esc(tarikhPendek(g.akhir.tarikh)) : '') + '</span></div>';
    // Versi 85 (idea 1 & 2, cikgu setuju): banyak Bab & subtopik panjang →
    // (1) kad "Seterusnya" = subtopik selepas yang terakhir diajar, satu tekan untuk tanda;
    // (2) Bab jadi akordion: tertutup = satu baris (tajuk, n/m, bar kecil); Bab "Seterusnya" terbuka sendiri.
    var flat = [];
    aj.bab.forEach(function (bb) { bb.pbd_sub.forEach(function (x) { flat.push({ s: x, b: bb }); }); });
    var idxAkhir = -1;
    flat.forEach(function (f, i) { if (g.terakhir[f.s.id]) idxAkhir = i; });
    var lepas = flat.filter(function (f, i) { return i > idxAkhir && !g.diajar[f.s.id]; })[0] || flat.filter(function (f) { return !g.diajar[f.s.id]; })[0];
    aj.bukaBab = aj.bukaBab || {};
    var terbuka = function (bb) { return aj.bukaBab[bb.id] !== undefined ? aj.bukaBab[bb.id] : !!(lepas && lepas.b.id === bb.id); };
    // Versi 91 (permintaan cikgu): kad "Seterusnya" disembunyikan (Bab semasa masih terbuka sendiri).
    var seterusnya = true || !flat.length ? '' : lepas
      ? '<div class="card aj-next"><span class="aj-next-label">Seterusnya</span><b>' + esc(lepas.s.tajuk) + '</b><span class="sub">' + esc(lepas.b.tajuk) + '</span>' +
          '<button class="btn block" data-act="aj-tanda" data-id="' + lepas.s.id + '">' + I.check + ' Tanda diajar hari ini</button></div>'
      : '<div class="card aj-next siap"><b>✓ Semua subtopik sudah diajar</b><span class="sub">Tahniah! Silibus untuk kelas ini selesai.</span></div>';
    var babHtml = aj.bab.map(function (bb) {
      var sx = bb.pbd_sub, n = sx.filter(function (x) { return g.diajar[x.id]; }).length, buka = terbuka(bb);
      var keadaan = !sx.length ? 'kosong' : n === sx.length ? 'habis' : n ? 'separa' : 'belum';
      var ikon = keadaan === 'habis' ? I.check : keadaan === 'separa' ? '◐' : '○';
      var pct = sx.length ? Math.round(n / sx.length * 100) : 0;
      return '<div class="card aj-bab ' + keadaan + '">' +
        '<button class="aj-bab-tajuk" data-act="aj-bab" data-id="' + bb.id + '" aria-expanded="' + buka + '">' +
          '<span class="aj-bab-ikon" aria-hidden="true">' + ikon + '</span>' +
          '<span class="grow" style="min-width:0"><b>' + esc(bb.tajuk) + '</b>' + (sx.length ? '<span class="aj-bab-bar"><span style="width:' + pct + '%"></span></span>' : '') + '</span>' +
          (sx.length ? '<span class="aj-bab-bil">' + n + '/' + sx.length + '</span>' : '') +
          '<span class="aj-panah' + (buka ? ' buka' : '') + '">' + I.chev + '</span></button>' +
        (!buka ? '' : sx.length ? sx.map(function (x) {
          var d = g.diajar[x.id], akhir = g.terakhir[x.id];
          // Versi 82 (permintaan cikgu): tekan terus kotak subtopik = tanda diajar hari ini (tekan lagi = batal).
          return '<button class="aj-sub' + (d ? ' ya' : '') + (akhir ? ' akhir' : '') + '" data-act="aj-tanda" data-id="' + x.id + '" aria-pressed="' + !!d + '"><span class="aj-tanda" aria-hidden="true">' + (d ? I.check : '') + '</span><span class="grow">' + esc(x.tajuk) + '</span>' +
            (d ? '<span class="aj-tarikh">' + esc(tarikhPendek(d)) + (akhir ? ' · terakhir' : '') + '</span>' : '<span class="aj-tarikh">Tekan bila diajar</span>') + '</button>';
        }).join('') : '<p class="sub" style="margin:4px 0 6px">Tiada subtopik — tambah dalam Penilaian.</p>') + '</div>';
    }).join('');
    var sejarah = aj.rekod.map(function (r) {
      var subs = (r.pengajaran_sub || []).map(function (x) { return g.namaSub[x.sub_id]; }).filter(Boolean);
      return '<div class="aj-rekod"><div class="between"><b style="color:var(--acc);font-size:13px">' + esc(tarikhPendek(r.tarikh)) + '</b><button class="icon-sm" data-act="aj-padam" data-id="' + r.id + '" aria-label="Padam rekod ' + esc(tarikhPendek(r.tarikh)) + '">' + I.trash + '</button></div>' +
        (subs.length ? '<b style="font-size:14px">' + esc(subs.join(', ')) + '</b>' : '') +
        (r.catatan ? '<span class="sub" style="white-space:pre-line">' + esc(r.catatan) + '</span>' : '') + '</div>';
    }).join('');
    $app.innerHTML = '<div class="page">' + aj.kepala + kemajuan + seterusnya +
      '<button class="btn secondary block" data-act="aj-rekod">+ Catatan</button>' +
      (aj.bab.length ? '<span class="section-title">Bab &amp; subtopik</span>' + babHtml : '') +
      // Versi 75 (permintaan cikgu): Sejarah pengajaran jadi BUTANG — tekan untuk buka senarai & terus skrol ke situ.
      '<button class="aj-sejarah-btn" data-act="aj-sejarah" aria-expanded="' + !!aj.buka + '">' + I.clock + '<span class="grow">Sejarah pengajaran</span>' +
        (aj.rekod.length ? '<span class="chip" style="background:var(--tint-now);color:var(--acc)">' + aj.rekod.length + '</span>' : '') +
        '<span class="aj-panah' + (aj.buka ? ' buka' : '') + '">' + I.chev + '</span></button>' +
      (aj.buka ? '<div data-aj-sejarah>' + (sejarah ? '<div class="card" style="padding:4px 16px">' + sejarah + '</div>' : '<div class="card empty"><p class="sub">Belum ada rekod. Tekan kotak subtopik selepas mengajar, atau + Catatan.</p></div>') + '</div>' : '') +
    '</div>';
  }
  // Versi 82: butang atas = "+ Catatan" sahaja (pilih tarikh + catatan). Subtopik ditanda terus pada kotaknya.
  function sheetRekodAjar() {
    openSheet('<form class="stack" style="gap:12px" data-form="pengajaran" novalidate>' +
      '<div class="between"><h2>Catatan pengajaran</h2><button class="icon-sm" type="button" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<label class="field"><span>Tarikh</span><input class="input" type="date" name="tarikh" value="' + hariIni() + '" max="' + hariIni() + '" required></label>' +
      '<label class="field"><span>Catatan</span><textarea class="input catatan-in" name="catatan" maxlength="500" rows="4" placeholder="cth. Habis m/s 36, latihan 2.4 jadi homework"></textarea></label>' +
      '<p class="error" data-err style="margin:0"></p><button class="btn block" type="submit">Simpan</button>' +
    '</form>', { label: 'Catatan pengajaran' });
  }
  // Tekan kotak subtopik: belum diajar → tanda diajar HARI INI (dikumpul dalam satu rekod hari ini; Undo);
  // sudah diajar → pengesahan, kemudian batal tanda (rekod hari itu yang kosong dipadam).
  async function tandaAjar(subId) {
    var aj = S.aj, g = ringkasAjar(aj), nama = g.namaSub[subId] || 'subtopik';
    if (aj.sibuk) return;
    if (g.diajar[subId]) {
      if (!confirm('Batal tanda "' + nama + '" sebagai sudah diajar?')) return;
      aj.sibuk = true;
      var rekodIds = aj.rekod.filter(function (r) { return (r.pengajaran_sub || []).some(function (x) { return x.sub_id === subId; }); }).map(function (r) { return r.id; });
      var d = await sb.from('pengajaran_sub').delete().eq('sub_id', subId).in('pengajaran_id', rekodIds);
      aj.sibuk = false;
      if (d.error) { toast(rangkaianGagal(d.error) ? 'Perlu internet.' : errMsg(d.error)); return; }
      var kosong = aj.rekod.filter(function (r) { return rekodIds.indexOf(r.id) >= 0 && !r.catatan && (r.pengajaran_sub || []).length === 1; }).map(function (r) { return r.id; });
      if (kosong.length) await sb.from('pengajaran').delete().in('id', kosong);
      tandaDisimpan(); renderPengajaran(aj.kelasId);
      return;
    }
    aj.sibuk = true;
    var hari = hariIni(), r = aj.rekod.filter(function (x) { return x.tarikh === hari; })[0], pid = r && r.id;
    if (!pid) {
      var b = await sb.from('pengajaran').insert({ kelas_id: aj.kelasId, tarikh: hari }).select('id').single();
      if (b.error) { aj.sibuk = false; toast(rangkaianGagal(b.error) ? 'Perlu internet untuk simpan.' : errMsg(b.error)); return; }
      pid = b.data.id;
    }
    var t = await sb.from('pengajaran_sub').insert({ pengajaran_id: pid, sub_id: subId });
    aj.sibuk = false;
    if (t.error) { toast(rangkaianGagal(t.error) ? 'Perlu internet untuk simpan.' : errMsg(t.error)); return; }
    tandaDisimpan(); renderPengajaran(aj.kelasId);
    toast(nama + ' ditanda diajar hari ini.', async function () {
      await sb.from('pengajaran_sub').delete().eq('pengajaran_id', pid).eq('sub_id', subId);
      if (!r) await sb.from('pengajaran').delete().eq('id', pid);
      renderPengajaran(aj.kelasId);
    });
  }
  async function simpanPengajaran(form) {
    var aj = S.aj, err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var tarikh = form.tarikh.value, catatan = form.catatan.value.trim();
    var subs = Array.prototype.map.call(form.querySelectorAll('input[name=sub]:checked'), function (x) { return x.value; });
    if (!tarikh) { err.textContent = 'Pilih tarikh.'; return; }
    if (tarikh > hariIni()) { err.textContent = 'Tidak boleh rekod tarikh akan datang.'; return; }
    if (!subs.length && !catatan) { err.textContent = 'Tulis catatan dahulu.'; return; }
    btn.disabled = true; err.textContent = '';
    var r = await sb.from('pengajaran').insert({ kelas_id: aj.kelasId, tarikh: tarikh, catatan: catatan || null }).select('id').single();
    if (r.error) { btn.disabled = false; err.textContent = rangkaianGagal(r.error) ? 'Perlu internet untuk simpan.' : errMsg(r.error); return; }
    if (subs.length) {
      var r2 = await sb.from('pengajaran_sub').insert(subs.map(function (s) { return { pengajaran_id: r.data.id, sub_id: s }; }));
      if (r2.error) { await sb.from('pengajaran').delete().eq('id', r.data.id); btn.disabled = false; err.textContent = errMsg(r2.error); return; }
    }
    closeSheet(); tandaDisimpan(); renderPengajaran(aj.kelasId);
  }
  async function padamPengajaran(id) {
    var aj = S.aj, r0 = aj.rekod.filter(function (x) { return x.id === id; })[0];
    if (!r0 || !confirm('Padam rekod pengajaran ' + tarikhPendek(r0.tarikh) + '?\nTanda ✓ subtopik daripada rekod ini juga akan hilang.')) return;
    var r = await sb.from('pengajaran').delete().eq('id', id);
    if (r.error) { toast(rangkaianGagal(r.error) ? 'Perlu internet.' : errMsg(r.error)); return; }
    toast('Rekod dipadam.'); renderPengajaran(aj.kelasId);
  }

  /* ---------- Halaman kelas ---------- */
  function renderKelas(id) {
    var k = cariKelas(id);
    if (!k) return go('#/');
    S.kelasTerakhir = k.id;
    var w = warna(k.warna), bil = bilMurid(k.id);
    $app.innerHTML = '<div class="page">' +
      '<section class="banner">' +
        '<span class="segitiga bawah" style="--seg:110px" aria-hidden="true"></span>' +
        '<div class="row banner-atas"><a class="icon-btn" href="#/" aria-label="Kembali ke senarai kelas">' + I.back + '</a><span class="banner-barisan">BARISAN ' + nomborBarisan(k.id) + '</span></div>' +
        '<div class="grow stack" style="gap:8px"><div class="row" style="gap:12px"><span class="kelas-av" style="width:48px;height:48px;background:' + w.g + ';color:' + w.fg + '"><span>' + esc(kodKelas(k.nama)) + '</span></span><h1>' + esc(k.nama) + '</h1></div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap">' +
            (k.subjek ? '<span class="chip pill">' + esc(k.subjek) + '</span>' : '') +
            '<button class="chip pill-btn" data-act="senarai-murid" data-id="' + k.id + '">' + bil + ' murid ' + I.chev.replace('width="18" height="18"', 'width="12" height="12"') + '</button></div></div>' +
          // Versi 53 (permintaan cikgu): butang carian bulat di kanan banner dibuang. Cari murid masih melalui cip "n murid" (senarai ada kotak carian).
      '</section>' +
      '<div class="notif-bar" data-notif hidden></div>' +
      '<div class="modul-grid">' + MODUL.map(function (m) {
        var inner = ikonModul(m.id) + '<span class="mteks"><strong>' + m.nama + '</strong><small>' + m.desc + '</small></span>';
        if (m.id === 'urus') return '<a class="modul" href="#/urus/kelas/' + k.id + '">' + inner + '</a>';
        if (m.id === 'profil') return '<button class="modul" data-act="senarai-murid" data-id="' + k.id + '">' + inner + '</button>';
        return '<a class="modul" href="#/modul/' + m.id + '/' + k.id + '">' + inner + '</a>';
      }).join('') + '</div>' +
      '<div class="scan-wrap"><button class="scan-btn" data-act="scan">' + IK.imbas + 'Scan profil murid</button></div>' +
    '</div>';
    muatNotif(k.id);
  }

  /* ---------- Bar notifikasi halaman kelas (versi 25) ----------
     Hanya jenis yang ada murid dipaparkan; tiada langsung = bar hilang sendiri.
     Kiraan dari pangkalan data (RPC ikut RLS guru). */
  // Tahap warna (ditetapkan cikgu, versi 27). Ambang: [kuning, oren, merah].
  var TAHAP = [
    { id: 'kuning', ikon: '○', kata: 'Perhati', no: 'var(--amaran)', bg: 'var(--amaran-bg)', bd: 'var(--amaran-bd)' },
    { id: 'oren', ikon: '●', kata: 'Pantau', no: 'var(--oren)', bg: 'var(--oren-bg)', bd: 'var(--oren-bd)' },
    { id: 'merah', ikon: '⚠', kata: 'Tindakan segera', no: 'var(--bahaya)', bg: 'var(--bahaya-bg)', bd: 'var(--bahaya-bd)' }
  ];
  var NOTIF = [
    { id: 'lama', label: 'Tak hadir', had: [3, 5, 7], unit: 'hari', ikutMurid: true,
      nota: 'Tidak hadir berturut-turut (rekod kehadiran terkini). Nama hilang sendiri bila murid hadir.' },
    { id: 'kr', label: 'Homework tak siap', had: [1, 3, 5], unit: 'kali', ikutMurid: true,
      nota: 'Bilangan homework yang masih Tidak siap. Nama hilang sendiri bila ditanda Siap.' },
    { id: 'buku', label: 'Buku tak hantar', had: [1, 3, 5], unit: 'kali', ikutMurid: true,
      nota: 'Bilangan Kutip buku yang masih Tidak hantar. Nama hilang sendiri bila ditanda Hantar.' },
    { id: 'tp', label: 'TP1 / TP2', had: [3, 7, 10], unit: 'Bab', ikutMurid: false,
      nota: 'Murid dengan TP1 atau TP2 dalam sekurang-kurangnya satu Bab. Warna ikut bilangan murid: kuning 3, oren 7, merah 10.' }
  ];
  NOTIF.forEach(function (n) { n.hadAsal = n.had.slice(); });
  function hadNotifSah(a) { return Array.isArray(a) && a.length === 3 && a.every(function (x) { return Number.isInteger(x) && x >= 1 && x <= 99; }) && a[0] < a[1] && a[1] < a[2]; }
  function terapHadNotif(cfg) {
    NOTIF.forEach(function (n) { n.had = (cfg && hadNotifSah(cfg[n.id])) ? cfg[n.id].slice() : n.hadAsal.slice(); });
  }
  function tahapDari(had, n) { return n >= had[2] ? 2 : n >= had[1] ? 1 : n >= had[0] ? 0 : -1; }
  var TUNDA_HARI = 7; // "Dah tangani" senyapkan notifikasi murid itu 7 hari, kecuali jadi lebih teruk
  async function muatNotif(kelasId) {
    var res = await Promise.all([
      sb.rpc('tak_hadir_berturut', { p_kelas: kelasId, p_min: 1 }),
      sb.rpc('kr_tertunggak', { p_kelas: kelasId }),
      sb.rpc('buku_tak_hantar', { p_kelas: kelasId }),
      sb.rpc('tp_rendah', { p_kelas: kelasId, p_had: 2 }),
      sb.from('tindakan_notif').select('murid_id,jenis,tahap,tindakan,tunda_hingga,dicipta').eq('kelas_id', kelasId).gte('tunda_hingga', hariIni()),
      sb.from('tetapan_guru').select('had_notif').maybeSingle()
    ]);
    // Versi 101: had amaran ikut tetapan cikgu (Setting → Amaran); jika tiada, guna had asal.
    terapHadNotif(res[5] && !res[5].error && res[5].data ? res[5].data.had_notif : null);
    var tunda = {}; // tunda[jenis][murid] = rekod terkini
    if (!res[4].error) (res[4].data || []).forEach(function (x) { (tunda[x.jenis] = tunda[x.jenis] || {})[x.murid_id] = x; });
    var d = { kelasId: kelasId, kotak: [] };
    NOTIF.forEach(function (n, i) {
      var r = res[i], semua = {}, aktif = {}, senyap = {};
      if (!r.error) (r.data || []).forEach(function (x) { semua[x.murid_id] = x.bil || 1; });
      var ids = Object.keys(semua), tKelas = tahapDari(n.had, ids.length);
      ids.forEach(function (id) {
        var t = n.ikutMurid ? tahapDari(n.had, semua[id]) : tKelas, tg = tunda[n.id] && tunda[n.id][id];
        if (n.ikutMurid && t < 0) return;
        if (tg && t <= tg.tahap) senyap[id] = { bil: semua[id], t: t, rekod: tg }; // sudah ditangani & tidak lebih teruk
        else aktif[id] = { bil: semua[id], t: t };
      });
      var aIds = Object.keys(aktif);
      var tKotak = n.ikutMurid ? aIds.reduce(function (mx, id) { return Math.max(mx, aktif[id].t); }, -1) : (aIds.length ? tKelas : -1);
      d[n.id] = { aktif: aktif, senyap: senyap };
      if (tKotak >= 0) d.kotak.push({ n: n, bil: aIds.length, t: tKotak });
    });
    S.notif = d;
    var el = $app.querySelector('[data-notif]');
    if (!el || S.kelasTerakhir !== kelasId) return;
    el.hidden = !d.kotak.length;
    el.innerHTML = d.kotak.map(function (x) {
      var w = TAHAP[x.t];
      return '<button class="alert" data-act="notif" data-jenis="' + x.n.id + '" data-id="' + kelasId + '" data-tahap="' + w.id + '" style="background:' + w.bg + ';border-color:' + w.bd + ';color:' + w.no + '" aria-label="' + x.n.label + ': ' + x.bil + ' murid, ' + w.kata + '">' +
        '<b><i class="tahap-ikon" aria-hidden="true">' + w.ikon + '</i>' + x.bil + '</b><span class="notif-teks"><span>' + x.n.label + '</span><small class="tahap-kata">' + w.kata + '</small></span></button>';
    }).join('');
  }
  function cipTahap(t, teks) {
    var w = TAHAP[t];
    return '<span class="chip" style="background:' + w.bg + ';color:' + w.no + '" title="' + w.kata + '">' + w.ikon + ' ' + teks + '</span>';
  }
  // Versi 68–69 (permintaan cikgu): kotak notifikasi → halaman SENARAI NAMA murid (seperti dahulu, tapi halaman penuh).
  // Tekan nama → terus ke halaman murid itu bagi jenis berkenaan: Tak hadir → Kehadiran murid (tarikh & sebab),
  // Homework / Buku → Belum selesai murid, TP1/TP2 → Penilaian murid. Butang Tangani kekal di sebelah nama.
  var NOTIF_MODUL = { lama: ['attendx', 'hadir'], kr: ['tasktrack', 'buku'], buku: ['tasktrack', 'buku'], tp: ['assessment', 'nilai'] };
  function sheetNotif(kelasId, jenis) { S.nfBuka = false; go('#/notif/' + kelasId + '/' + jenis); }
  async function renderNotif(kelasId, jenis) {
    var n = NOTIF.filter(function (x) { return x.id === jenis; })[0], k = cariKelas(kelasId);
    if (!n || !k) return go('#/');
    var mod = NOTIF_MODUL[jenis], hash = location.hash;
    var kepala = kepalaModul(k, mod[0], n.label, '#/kelas/' + k.id);
    if (!(S.notif && S.notif.kelasId === kelasId)) $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    S.kelasTerakhir = kelasId;
    await muatNotif(kelasId);
    if (location.hash !== hash) return;
    var v = (S.notif && S.notif[jenis]) || { aktif: {}, senyap: {} };
    var susun = function (o) { return muridKelas(kelasId).filter(function (m) { return o[m.id]; }).sort(function (a, b) { return o[b.id].t - o[a.id].t || o[b.id].bil - o[a.id].bil || bandingNama(a, b); }); };
    var aktif = susun(v.aktif), senyap = susun(v.senyap);
    var petunjuk = '<span class="sub">' + TAHAP.map(function (w, i) { return w.ikon + ' ' + w.kata + ' ' + n.had[i] + (n.ikutMurid ? '' : ' murid'); }).join(' · ') + (n.ikutMurid ? ' ' + n.unit : '') + '</span>';
    var pautan = function (m) { return '#/murid/' + m.id + '/' + mod[1]; };
    var baris = function (m) {
      var x = v.aktif[m.id], w = TAHAP[x.t];
      return '<div class="notif-row"><a class="list-row" style="color:inherit;text-decoration:none" href="' + pautan(m) + '"><span class="murid-av" style="width:36px;height:36px;font-size:13px;background:' + w.bg + ';color:' + w.no + '">' + esc(inisial(m.nama)) + '</span><span class="grow" style="font-size:15px;font-weight:600">' + esc(m.nama) + '</span>' + cipTahap(x.t, x.bil + ' ' + n.unit) + '</a>' +
        '<button class="btn secondary tangani-btn" data-act="tangani" data-jenis="' + jenis + '" data-id="' + kelasId + '" data-murid="' + m.id + '">Tangani</button></div>';
    };
    var barisSenyap = function (m) {
      var x = v.senyap[m.id];
      return '<a class="list-row senyap" style="color:inherit;text-decoration:none" href="' + pautan(m) + '"><span class="murid-av" style="width:36px;height:36px;font-size:13px;background:var(--soft);color:var(--muted)">' + esc(inisial(m.nama)) + '</span><span class="grow"><b style="display:block;font-size:14px">' + esc(m.nama) + '</b><span class="sub">✓ ' + esc(x.rekod.tindakan) + ' · senyap hingga ' + labelTarikh(x.rekod.tunda_hingga) + '</span></span><span class="chip" style="background:var(--soft);color:var(--muted)">' + x.bil + ' ' + n.unit + '</span></a>';
    };
    $app.innerHTML = '<div class="page">' + kepala +
      '<p class="sub" style="margin:0">' + n.nota + ' Tekan nama untuk lihat butiran.</p>' + petunjuk +
      '<div class="card" style="padding:4px 14px">' + (aktif.length ? aktif.map(baris).join('') : '<p class="sub" style="padding:12px 2px">✓ Tiada murid yang perlu ditangani.</p>') + '</div>' +
      // Versi 76 (permintaan cikgu): "Sudah ditangani" jadi butang (sama seperti Sejarah pengajaran) — tekan untuk buka & skrol.
      (senyap.length ? '<button class="aj-sejarah-btn" data-act="nf-ditangani" data-jenis="' + jenis + '" aria-expanded="' + !!S.nfBuka + '">' + I.check + '<span class="grow">Sudah ditangani</span>' +
        '<span class="chip" style="background:var(--tint-now);color:var(--acc)">' + senyap.length + '</span><span class="aj-panah' + (S.nfBuka ? ' buka' : '') + '">' + I.chev + '</span></button>' +
        (S.nfBuka ? '<div class="card" style="padding:4px 14px">' + senyap.map(barisSenyap).join('') + '</div>' : '') : '') +
    '</div>';
  }

  var PILIH_TINDAKAN = ['Hubungi ibu bapa', 'Bercakap dengan murid', 'Rujuk guru kelas / kaunselor', 'Bimbingan / kelas tambahan', 'Lain-lain'];
  function sheetTangani(kelasId, jenis, muridId) {
    var n = NOTIF.filter(function (x) { return x.id === jenis; })[0], m = muridKelas(kelasId).filter(function (x) { return x.id === muridId; })[0];
    var x = S.notif && S.notif[jenis] && S.notif[jenis].aktif[muridId];
    if (!n || !m || !x) return;
    openSheet('<form class="stack" style="gap:12px" data-form="tangani" data-id="' + kelasId + '" data-jenis="' + jenis + '" data-murid="' + muridId + '" data-tahap="' + x.t + '" data-bil="' + x.bil + '" novalidate>' +
      '<div class="between"><h2>Tangani</h2><button class="icon-sm" type="button" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p style="margin:0"><b>' + esc(m.nama) + '</b><br><span class="sub">' + n.label + ' · </span>' + cipTahap(x.t, x.bil + ' ' + n.unit) + '</p>' +
      '<fieldset class="tangani-pilih"><legend class="field"><span>Apa yang cikgu buat?</span></legend>' +
        PILIH_TINDAKAN.map(function (p, i) { return '<label class="chip-radio"><input type="radio" name="pilih" value="' + p + '"' + (i === 0 ? ' checked' : '') + '><span>' + p + '</span></label>'; }).join('') +
      '</fieldset>' +
      '<label class="field"><span>Nota (pilihan)</span><textarea class="input catatan-in" name="nota" maxlength="200" placeholder="cth. Ibu kata murid demam"></textarea></label>' +
      '<p class="sub" style="margin:0">Disimpan dalam Catatan murid. Notifikasi murid ini disenyapkan ' + TUNDA_HARI + ' hari, kecuali keadaan jadi lebih teruk.</p>' +
      '<p class="error" data-err></p><button class="btn block" type="submit">Simpan tindakan</button>' +
    '</form>', { label: 'Tangani' });
  }
  async function simpanTangani(form) {
    var n = NOTIF.filter(function (x) { return x.id === form.dataset.jenis; })[0], btn = form.querySelector('[type=submit]'), err = form.querySelector('[data-err]');
    var pilih = (form.querySelector('input[name=pilih]:checked') || {}).value || 'Lain-lain', nota = form.nota.value.trim();
    var tindakan = pilih + (nota ? ': ' + nota : '');
    var kelasId = form.dataset.id, muridId = form.dataset.murid, t = +form.dataset.tahap;
    btn.disabled = true; err.textContent = '';
    var r1 = await sb.from('tindakan_notif').insert({ murid_id: muridId, kelas_id: kelasId, jenis: n.id, tahap: t, tindakan: tindakan.slice(0, 300), tunda_hingga: tambahHari(hariIni(), TUNDA_HARI) });
    if (r1.error) { btn.disabled = false; err.textContent = rangkaianGagal(r1.error) ? 'Perlu internet untuk simpan tindakan.' : errMsg(r1.error); return; }
    // rekod juga dalam Catatan murid (supaya ada sejarah tindakan)
    var r2 = await sb.from('catatan').insert({ murid_id: muridId, teks: (TAHAP[t].ikon + ' ' + n.label + ' (' + form.dataset.bil + ' ' + n.unit + '): ' + tindakan).slice(0, 500) });
    if (r2.error) toast('Tindakan disimpan, tetapi catatan gagal: ' + errMsg(r2.error));
    else tandaDisimpan();
    closeSheet();
    renderNotif(kelasId, n.id);
  }

  // Versi 54 (permintaan cikgu: "pelik bila tekan profil murid terus naik senarai"): senarai murid kini HALAMAN penuh
  // seperti modul lain (dahulu panel yang naik dari bawah). Kotak Murid & cip "n murid" kedua-duanya buka halaman ini.
  function renderSenaraiMurid(kelasId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'profil', 'Murid') +
      '<label class="search">' + I.search + '<span class="sr">Cari nama murid</span><input type="search" data-input="cari-murid" data-id="' + k.id + '" placeholder="Cari nama murid (' + bilMurid(k.id) + ')" autocomplete="off"></label>' +
      '<div class="card" style="padding:4px 14px" data-murid-list>' + senaraiMuridHtml(k.id, '') + '</div>' +
    '</div>';
  }
  function senaraiMuridHtml(kelasId, q) {
    var list = muridKelas(kelasId).filter(function (m) { return !q || m.nama.toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    if (!list.length) return '<p class="sub" style="padding:12px 2px">' + (q ? 'Tiada murid sepadan.' : 'Belum ada murid. Tambah murid melalui Setting.') + '</p>';
    return list.map(function (m, i) {
      return '<button class="list-row" data-act="profil-murid" data-id="' + m.id + '"><span style="width:24px;font-size:12px;font-weight:700;color:var(--muted)">' + (m.no || i + 1) + '</span><span class="murid-av" style="width:36px;height:36px;font-size:13px">' + esc(inisial(m.nama)) + '</span><span class="grow" style="font-size:15px;font-weight:600">' + esc(m.nama) + '</span><span class="muted">' + I.chev + '</span></button>';
    }).join('');
  }

  /* ---------- AttendX ---------- */
  var SEBAB = ['MC', 'Ponteng', 'Aktiviti sekolah', 'Cuti', 'Lain-lain'];

  async function renderAttendX(kelasId, tarikh) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    var hari = hariIni();
    var t = /^\d{4}-\d{2}-\d{2}$/.test(tarikh || '') ? tarikh : hari;
    if (t > hari) t = hari;
    $app.innerHTML = '<div class="page">' + kepalaHalaman('#/kelas/' + k.id, 'Kehadiran', esc(k.nama + (k.subjek ? ' · ' + k.subjek : ''))) + '<p class="sub">Memuatkan…</p></div>';
    var res = await Promise.all([
      sb.from('kehadiran').select('murid_id,hadir,sebab').eq('kelas_id', k.id).eq('tarikh', t),
      sb.rpc('ringkasan_kehadiran', { p_kelas: k.id, p_had: 30 })
    ]);
    var luar = !!(res[0].error && rangkaianGagal(res[0].error));
    if (res[0].error && !luar) throw res[0].error;
    if (location.hash.indexOf('#/modul/attendx/' + k.id) !== 0) return;
    var cKey = 'et_cache_ax_' + uid() + '_' + k.id, rows = {}, tahu = !luar;
    if (!luar) {
      (res[0].data || []).forEach(function (r) { rows[r.murid_id] = { hadir: r.hadir, sebab: r.sebab }; });
      simpanLS(cKey, { tarikh: t, rows: rows });
    } else {
      var c = bacaLS(cKey, null);
      if (c && c.tarikh === t) { rows = c.rows || {}; tahu = true; }
    }
    rekodLuar('kehadiran', function (r) { return r.kelas_id === k.id && r.tarikh === t; }).forEach(function (r) { rows[r.murid_id] = { hadir: r.hadir, sebab: r.sebab }; });
    var ada = Object.keys(rows).length > 0;
    S.ax = { kelasId: k.id, tarikh: t, rows: rows, ada: ada, sejarah: res[1].error ? ((S.ax && S.ax.kelasId === k.id && S.ax.sejarah) || []) : (res[1].data || []), luar: luar, tahu: tahu || ada };
    lukisAttendX();
  }

  function lukisAttendX() {
    var ax = S.ax, k = cariKelas(ax.kelasId), hari = hariIni();
    var murid = muridKelas(k.id);
    var tak = murid.filter(function (m) { return ax.rows[m.id] && ax.rows[m.id].hadir === false; }).length;
    var lepas = tambahHari(ax.tarikh, -1), depan = tambahHari(ax.tarikh, 1);
    $app.innerHTML = '<div class="page">' +
      kepalaHalaman('#/kelas/' + k.id, 'Kehadiran', esc(k.nama + (k.subjek ? ' · ' + k.subjek : ''))) +
      '<div data-outbox>' + htmlOutbox() + '</div>' +
      (ax.luar ? '<div class="card luar-nota">' + (ax.tahu ? 'Tiada internet. Rekod disimpan dalam telefon dan dihantar automatik bila ada isyarat.' : '<b>Tiada internet</b> dan rekod tarikh ini belum pernah dibuka di telefon ini. Jika kehadiran hari ini sudah direkod sebelum ini (di telefon lain), tunggu ada internet supaya rekod itu tidak tertindih.') + '</div>' : '') +

      '<div class="card between" style="padding:8px">' +
        '<a class="icon-sm" href="#/modul/attendx/' + k.id + '/' + lepas + '" aria-label="Hari sebelumnya">' + I.back + '</a>' +
        '<b style="font-size:15px;text-align:center">' + esc(labelTarikh(ax.tarikh, true)) + '</b>' +
        (ax.tarikh < hari ? '<a class="icon-sm" href="#/modul/attendx/' + k.id + '/' + depan + '" aria-label="Hari seterusnya">' + I.chev + '</a>' : '<span style="width:40px"></span>') +
      '</div>' +

      '<div class="ax-jubin">' +
        '<div class="jubin"><b data-ax-hadir>' + (ax.ada ? murid.length - tak : '–') + '</b><span>Hadir</span></div>' +
        '<div class="jubin tidak"><b data-ax-tak>' + (ax.ada ? tak : '–') + '</b><span>Tidak hadir</span></div>' +
        '<div class="jubin"><b>' + murid.length + '</b><span>Jumlah</span></div>' +
      '</div>' +
      '<div class="between">' + statusAx(ax) + '</div>' +

      (murid.length
        ? (!ax.ada
            ? '<button class="btn block" data-act="ax-semua" data-ax-semua>' + I.check + ' Semua hadir</button>' +
              '<p class="sub" style="margin:0">Tekan <b>Semua hadir</b> dahulu, kemudian tekan <b>Tidak</b> pada murid yang tidak hadir.</p>'
            : '<p class="sub" style="margin:0">Tekan <b>Hadir</b> atau <b>Tidak</b> pada setiap murid. Untuk tidak hadir, pilih sebab di bawah nama. Tekan nama = tukar pantas; tekan lama = pilih sebab.</p>') +
          '<span class="seksyen-tajuk">Barisan murid</span>' +
          '<div class="ax-senarai' + (ax.ada ? '' : ' belum') + '" data-ax-grid>' + gridAttendX(murid) + '</div>'
        : '<div class="card empty"><p class="sub">Belum ada murid dalam kelas ini.</p><a class="btn" href="#/urus/kelas/' + k.id + '/tambah">Tambah murid</a></div>') +

      '<span class="seksyen-tajuk" style="margin-top:6px">Sejarah kehadiran</span>' +
      '<div data-ax-sejarah>' + htmlSejarah() + '</div>' +
    '</div>';
  }

  function statusAx(ax) {
    if (!ax.ada) return '<span class="chip chip-amaran" data-ax-status>Belum direkod</span>';
    var dlm = rekodLuar('kehadiran', function (r) { return r.kelas_id === ax.kelasId && r.tarikh === ax.tarikh; }).length;
    return dlm ? '<span class="chip chip-amaran" data-ax-status>⏳ Dalam telefon</span>' : '<span class="chip chip-ok" data-ax-status>' + I.check + ' Disimpan</span>';
  }

  // Senarai baris: nama + butang Hadir/Tidak; jika tidak hadir, cip sebab di bawah. Tekan nama / tekan lama kekal sebagai jalan pintas.
  function gridAttendX(murid) {
    var ax = S.ax;
    return murid.map(function (m, i) {
      var r = ax.rows[m.id], off = r && r.hadir === false, on = ax.ada && !off;
      var sebab = off ? '<div class="ax-sebab" role="group" aria-label="Sebab tidak hadir">' + SEBAB.map(function (s) {
        return '<button class="ax-cip" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="0" data-sebab="' + esc(s) + '" aria-pressed="' + (r.sebab === s) + '">' + esc(s) + '</button>';
      }).join('') + '</div>' : '';
      return '<div class="ax-baris' + (off ? ' off' : on ? ' on' : '') + '">' +
        '<div class="ax-atas">' +
          '<button class="ax-nama-btn" data-ax-murid="' + m.id + '" aria-label="' + esc(m.nama) + (off ? ', tidak hadir' : on ? ', hadir' : ', belum ditanda') + '. Tekan untuk tukar, tekan lama untuk sebab"><i class="ax-no">' + (m.no || i + 1) + '</i><span class="ax-nama">' + esc(namaGrid(m.nama)) + '</span></button>' +
          '<div class="ax-pilih">' +
            '<button class="ax-b hadir" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="1" aria-pressed="' + !!on + '" aria-label="Hadir: ' + esc(m.nama) + '">Hadir</button>' +
            '<button class="ax-b tidak" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="0" aria-pressed="' + !!off + '" aria-label="Tidak hadir: ' + esc(m.nama) + '">Tidak</button>' +
          '</div>' +
        '</div>' + sebab + '</div>';
    }).join('');
  }

  function segarAttendX() {
    var ax = S.ax, k = cariKelas(ax.kelasId), murid = muridKelas(k.id);
    var tak = murid.filter(function (m) { return ax.rows[m.id] && ax.rows[m.id].hadir === false; }).length;
    var g = $app.querySelector('[data-ax-grid]'); if (g) g.innerHTML = gridAttendX(murid);
    var h = $app.querySelector('[data-ax-hadir]'); if (h) h.textContent = ax.ada ? String(murid.length - tak) : '–';
    var th = $app.querySelector('[data-ax-tak]'); if (th) th.textContent = ax.ada ? String(tak) : '–';
    var stc = $app.querySelector('[data-ax-status]');
    if (stc && ax.ada) stc.outerHTML = statusAx(ax);
  }

  /* Simpan satu murid. Jika hari ini belum direkod, cipta rekod untuk SEMUA murid sekali gus. */
  async function setHadir(muridId, hadir, sebab) {
    hadir = hadir === true;
    var ax = S.ax, k = cariKelas(ax.kelasId);
    var sebelum = JSON.parse(JSON.stringify(ax.rows)), adaSebelum = ax.ada;
    var payload;
    if (!ax.ada) {
      payload = muridKelas(k.id).map(function (m) {
        var me = m.id === muridId;
        return { kelas_id: k.id, murid_id: m.id, tarikh: ax.tarikh, hadir: me ? hadir : true, sebab: me && !hadir ? (sebab || null) : null };
      });
      payload.forEach(function (p) { ax.rows[p.murid_id] = { hadir: p.hadir, sebab: p.sebab }; });
    } else {
      payload = [{ kelas_id: k.id, murid_id: muridId, tarikh: ax.tarikh, hadir: hadir, sebab: hadir ? null : (sebab || null) }];
      ax.rows[muridId] = { hadir: hadir, sebab: payload[0].sebab };
    }
    segarAttendX();
    var r = await simpanRekod('kehadiran', payload);
    if (r.error) {
      ax.rows = sebelum; ax.ada = adaSebelum; segarAttendX();
      toast('Tidak disimpan: ' + errMsg(r.error));
      return;
    }
    maklumLuarTalian(r);
    if (!adaSebelum) { ax.ada = true; if (r.luar) lukisAttendX(); else await muatSejarah(); }
    else kemasSejarahSetempat();
  }

  async function simpanSemuaHadir() {
    var ax = S.ax, k = cariKelas(ax.kelasId);
    var payload = muridKelas(k.id).map(function (m) { return { kelas_id: k.id, murid_id: m.id, tarikh: ax.tarikh, hadir: true, sebab: null }; });
    var r = await simpanRekod('kehadiran', payload);
    if (r.error) { toast('Tidak disimpan: ' + errMsg(r.error)); return; }
    payload.forEach(function (p) { ax.rows[p.murid_id] = { hadir: true, sebab: null }; });
    ax.ada = true;
    if (r.luar) { lukisAttendX(); maklumLuarTalian(r); return; }
    await muatSejarah();
    toast('Semua hadir. Tekan Tidak pada murid yang tidak hadir.');
  }

  async function muatSejarah() {
    var r = await sb.rpc('ringkasan_kehadiran', { p_kelas: S.ax.kelasId, p_had: 30 });
    if (!r.error) S.ax.sejarah = r.data || [];
    lukisAttendX();
  }
  function kemasSejarahSetempat() {
    var ax = S.ax, murid = muridKelas(ax.kelasId);
    var tak = murid.filter(function (m) { return ax.rows[m.id] && ax.rows[m.id].hadir === false; }).length;
    ax.sejarah.forEach(function (s) { if (s.tarikh === ax.tarikh) { s.jumlah = murid.length; s.tidak_hadir = tak; } });
    lukisSejarah();
  }

  /* ---------- Sejarah kehadiran (versi 33): pilih tarikh → ringkasan hari itu ----------
     Kotak pilih tarikh (gaya sama dengan pilih subjek). Tarikh yang sedang dibuka di grid menggunakan rekod
     semasa (ax.rows); tarikh lain dimuat dari pangkalan data sekali dan disimpan dalam S.ax.sejButir. */
  // Versi 40 (permintaan cikgu): tiada tarikh dipilih secara lalai — hanya satu kotak pilih tarikh.
  // Senarai murid tidak hadir muncul hanya selepas guru pilih tarikh.
  function sejarahPilihan() {
    var ax = S.ax;
    return ax.sejPilih && ax.sejarah.some(function (s) { return s.tarikh === ax.sejPilih; }) ? ax.sejPilih : null;
  }
  function ringkasSej(s) { return (s.jumlah - s.tidak_hadir) + '/' + s.jumlah + ' hadir' + (s.tidak_hadir ? ' · ' + s.tidak_hadir + ' tidak hadir' : ''); }
  function htmlSejarah() {
    var ax = S.ax, k = cariKelas(ax.kelasId);
    if (!ax.sejarah.length) return '<p class="sub" style="margin:0">Belum ada rekod kehadiran untuk kelas ini.</p>';
    var t = sejarahPilihan(), s = t && ax.sejarah.filter(function (x) { return x.tarikh === t; })[0];
    ax.sejPilih = t;
    return '<div class="card stack" style="padding:' + (t ? '14px' : '10px') + ';gap:12px">' +
      '<div data-sej-pilih>' +
        '<button type="button" class="input subjek-btn" data-act="sej-buka" aria-expanded="false" aria-haspopup="listbox" aria-label="Pilih tarikh sejarah">' +
          (t
            ? '<span class="grow"><b style="display:block;font-size:15px">' + esc(labelTarikh(t, true)) + '</b><span class="sub" style="font-weight:500;font-size:13px">' + ringkasSej(s) + '</span></span>'
            : '<span class="grow"><b style="display:block;font-size:15px">Pilih tarikh</b><span class="sub" style="font-weight:500;font-size:13px">' + ax.sejarah.length + ' hari direkod</span></span>') +
          '<span class="subjek-panah">' + I.chev + '</span></button>' +
        '<div class="subjek-panel" hidden><div class="subjek-senarai" role="listbox">' + ax.sejarah.map(function (x) {
          var on = x.tarikh === t;
          return '<button type="button" class="subjek-item sej-item" role="option" aria-selected="' + on + '" data-sej="' + x.tarikh + '"><span class="grow"><span style="display:block">' + esc(labelTarikh(x.tarikh, true)) + '</span><span class="sub" style="font-weight:500;font-size:13px">' + (x.jumlah - x.tidak_hadir) + '/' + x.jumlah + ' hadir</span></span>' + (x.tidak_hadir ? '<span class="badge" style="background:#FFEDD5;color:#9A3412">' + x.tidak_hadir + ' tak hadir</span>' : '<span class="badge" style="background:var(--tint-now);color:var(--ok)">Semua hadir</span>') + '</button>';
        }).join('') + '</div></div>' +
      '</div>' +
      (t ? '<div data-sej-butir>' + htmlButirSej(t) + '</div>' +
        (t !== ax.tarikh ? '<a class="btn secondary block" href="#/modul/attendx/' + k.id + '/' + t + '">Ubah rekod tarikh ini</a>' : '<p class="sub" style="margin:0;text-align:center">Rekod tarikh ini sedang dibuka di atas.</p>') : '') +
    '</div>';
  }
  function htmlButirSej(t) {
    var ax = S.ax, murid = muridKelas(ax.kelasId), nama = {};
    murid.forEach(function (m) { nama[m.id] = m; });
    var senarai;
    if (t === ax.tarikh) senarai = Object.keys(ax.rows).filter(function (id) { return ax.rows[id].hadir === false; }).map(function (id) { return { murid_id: id, sebab: ax.rows[id].sebab }; });
    else senarai = (ax.sejButir || {})[t];
    if (senarai === undefined) { muatButirSej(t); return '<p class="sub" style="margin:0">Memuatkan…</p>'; }
    if (senarai === null) return '<p class="sub" style="margin:0">Tidak dapat dimuat. Perlu internet untuk melihat sejarah.</p>';
    if (!senarai.length) return '<p class="sub" style="margin:0">' + I.check + ' Semua murid hadir.</p>';
    senarai = senarai.map(function (r) { return { m: nama[r.murid_id], sebab: r.sebab }; }).filter(function (x) { return x.m; }).sort(function (a, b) { return a.m.no - b.m.no; });
    return '<div class="stack" style="gap:0"><span class="tdk-h" style="margin-bottom:4px">Tidak hadir (' + senarai.length + ')</span>' + senarai.map(function (x) {
      return '<button class="list-row" data-act="profil-murid" data-id="' + x.m.id + '" style="min-height:44px"><span class="muted" style="width:22px;font-size:12px;font-weight:700">' + x.m.no + '</span><span class="grow" style="font-size:15px;font-weight:600">' + esc(x.m.nama) + '</span>' + (x.sebab ? '<span class="badge" style="background:#FFEDD5;color:#9A3412">' + esc(x.sebab) + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  async function muatButirSej(t) {
    var ax = S.ax; ax.sejButir = ax.sejButir || {};
    if (ax.sejMuat === t) return; ax.sejMuat = t;
    var r = await sb.from('kehadiran').select('murid_id,sebab').eq('kelas_id', ax.kelasId).eq('tarikh', t).eq('hadir', false);
    if (S.ax !== ax) return;
    ax.sejMuat = null;
    ax.sejButir[t] = r.error ? null : (r.data || []);
    if (ax.sejPilih === t) { var el = $app.querySelector('[data-sej-butir]'); if (el) el.innerHTML = htmlButirSej(t); }
  }
  function lukisSejarah() { var el = $app.querySelector('[data-ax-sejarah]'); if (el) el.innerHTML = htmlSejarah(); }
  document.addEventListener('click', function (e) {
    var it = e.target.closest('[data-sej]');
    if (!it || !S.ax) return;
    S.ax.sejPilih = it.dataset.sej;
    if (S.ax.sejButir && S.ax.sejButir[it.dataset.sej] === null) delete S.ax.sejButir[it.dataset.sej]; // cuba lagi
    lukisSejarah();
  });

  function sheetSebab(muridId) {
    var m = muridKelas(S.ax.kelasId).filter(function (x) { return x.id === muridId; })[0];
    if (!m) return;
    var r = S.ax.rows[muridId];
    openSheet('<h2>' + esc(m.nama) + '</h2><p class="sub" style="margin:0">' + esc(labelTarikh(S.ax.tarikh, true)) + '</p>' +
      '<div class="stack" style="gap:8px">' +
        '<button class="btn secondary block" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="1">Hadir</button>' +
        '<button class="btn block" style="background:var(--oren);color:var(--on-navy)" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="0">Tidak hadir (tiada sebab)</button>' +
        '<span class="section-title" style="margin-top:6px">Tidak hadir kerana</span>' +
        '<div class="theme-grid">' + SEBAB.map(function (s) {
          var on = r && r.hadir === false && r.sebab === s;
          return '<button class="theme-opt" style="align-items:center;min-height:48px" aria-pressed="' + on + '" data-act="ax-pilih" data-id="' + m.id + '" data-hadir="0" data-sebab="' + esc(s) + '">' + esc(s) + '</button>';
        }).join('') + '</div>' +
      '</div>', { label: 'Sebab tidak hadir' });
  }

  /* Tekan = tukar hadir/tidak hadir. Tekan lama (0.5 saat) = pilih sebab. */
  var tekanLama = { timer: null, fired: false };
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('[data-ax-murid]');
    if (!el) return;
    tekanLama.fired = false;
    clearTimeout(tekanLama.timer);
    if (!S.ax || !S.ax.ada) return;
    tekanLama.timer = setTimeout(function () {
      tekanLama.fired = true;
      if (navigator.vibrate) navigator.vibrate(30);
      sheetSebab(el.dataset.axMurid);
    }, 500);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    document.addEventListener(ev, function () { clearTimeout(tekanLama.timer); }, true);
  });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-ax-murid]')) e.preventDefault(); });
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-ax-murid]');
    if (!el) return;
    if (tekanLama.fired) { tekanLama.fired = false; return; }
    if (!S.ax.ada) {
      toast('Tekan "Semua hadir" dahulu.');
      var b = $app.querySelector('[data-ax-semua]');
      if (b) { b.classList.remove('goyang'); void b.offsetWidth; b.classList.add('goyang'); }
      return;
    }
    var id = el.dataset.axMurid, r = S.ax.rows[id];
    var kiniTak = !!(r && r.hadir === false);
    setHadir(id, kiniTak, null); // tidak hadir -> hadir, hadir -> tidak hadir
  });

  /* ---------- TaskTrack: senarai tugasan ---------- */
  function kepalaModul(k, id, nama, balik) {
    return kepalaHalaman(balik || '#/kelas/' + k.id, nama, esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')));
  }

  /* Dua jenis tugasan: 'kr' homework, 'buku' kutip buku (tidak semestinya homework). */
  function kataTT(jenis) {
    return jenis === 'buku'
      ? { label: 'Kutip buku', ya: 'Hantar', tak: 'Tidak hantar', semua: 'Semua hantar', tajuk: 'cth. Buku Latihan' }
      : { label: 'Homework', ya: 'Siap', tak: 'Tidak siap', semua: 'Semua siap', tajuk: 'cth. Latihan m/s 34' };
  }

  async function renderTaskTrack(kelasId, tab) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    tab = tab === 'buku' ? 'buku' : (tab === 'kr' ? 'kr' : pref.get('tt_tab', 'kr'));
    pref.set('tt_tab', tab);
    var hash = location.hash, kt = kataTT(tab);
    var tabs = '<div class="seg"><button data-act="tt-tab" data-id="' + k.id + '" data-tab="kr" aria-pressed="' + (tab === 'kr') + '">Homework</button><button data-act="tt-tab" data-id="' + k.id + '" data-tab="buku" aria-pressed="' + (tab === 'buku') + '">Kutip buku</button></div>';
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku') + tabs + '<p class="sub">Memuatkan…</p></div>';
    var rr = await Promise.all([
      sb.rpc('ringkasan_tugasan', { p_kelas: k.id, p_had: 100, p_jenis: tab }),
      tab === 'buku' ? sb.from('buku').select('id,nama,dicipta').eq('kelas_id', k.id) : Promise.resolve({ data: [] })
    ]);
    var r = rr[0];
    var luar = !!(r.error && rangkaianGagal(r.error)), cKey = 'et_cache_ttl_' + uid() + '_' + k.id + '_' + tab;
    var bukuJadual = rr[1].error ? bacaLS(cKey + '_b', []) : (rr[1].data || []);
    if (tab === 'buku' && !rr[1].error) simpanLS(cKey + '_b', bukuJadual);
    if (r.error && !luar) throw r.error;
    if (location.hash !== hash) return;
    var bil = muridKelas(k.id).length, list = luar ? bacaLS(cKey, []) : (r.data || []);
    if (!luar) simpanLS(cKey, list.slice(0, 30));
    // Versi 105: kiraan "belum hantar" = murid yang masih Tidak hantar dalam MANA-MANA kutipan (bukan kutipan terakhir sahaja)
    var takBuku = tab === 'buku' ? bacaLS(cKey + '_t', []) : [];
    if (tab === 'buku' && !luar) {
      var tb = await takHantarBuku(list.map(function (t) { return t.id; }));
      if (tb) { takBuku = tb; simpanLS(cKey + '_t', takBuku); }
      if (location.hash !== hash) return;
    }
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku') + tabs +
      '<div data-outbox>' + htmlOutbox() + '</div>' +
      (luar ? '<div class="card luar-nota">Tiada internet. Senarai ini salinan terakhir dalam telefon; ' + (tab === 'buku' ? 'kutip buku' : 'homework') + ' baharu perlu internet.</div>' : '') +
      (tab === 'buku'
        ? '<button class="btn block" data-act="buku-tambah" data-id="' + k.id + '">+ Tambah buku</button>'
        : '<button class="btn block" data-act="tt-baru" data-id="' + k.id + '" data-jenis="kr">+ Homework baharu</button>') +
      (tab === 'buku' ? senaraiBukuHtml(k, list, bukuJadual, takBuku) : list.length ? '<div class="card list-card">' + list.map(function (t) {
        var info = t.ditanda ? t.siap + '/' + bil + ' ' + kt.ya.toLowerCase() : 'Belum ditanda';
        return '<a class="list-item" href="#/modul/tasktrack/' + k.id + '/' + t.id + '"><span class="grow"><b style="display:block;font-size:15px">' + esc(t.tajuk) + '</b><span class="sub">' + esc(tab === 'buku' ? labelTarikh(t.tarikh, true) : labelBeriHantar(t)) + ' · ' + info + '</span></span>' +
          (t.tidak_siap ? '<span class="chip chip-oren">' + t.tidak_siap + (tab === 'buku' ? ' tak hantar' : ' tak siap') + '</span>' : (t.ditanda ? '<span class="chip" style="background:var(--tint-now);color:var(--ok)">' + I.check + '</span>' : '')) +
          '<span class="muted">' + I.chev + '</span></a>';
      }).join('') + '</div>'
      : '<div class="card empty"><p class="sub">Belum ada homework. Tekan <b>+ Homework baharu</b> untuk mula.</p></div>') +
    '</div>';
  }

  /* ---------- Kutip buku: Buku -> tarikh kutipan (versi 30) ----------
     Satu "buku" = semua tugasan jenis 'buku' dengan nama sama (huruf besar/kecil & ruang tidak dikira).
     Tiada jadual baharu: kutipan dikumpul ikut nama. */
  function kunciBuku(t) { return String(t || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function kumpulBuku(list) {
    var o = {}, urut = [];
    list.forEach(function (t) {
      var kk = kunciBuku(t.tajuk);
      if (!o[kk]) { o[kk] = { kunci: kk, nama: t.tajuk.trim(), kutipan: [], akhir: t.tarikh }; urut.push(o[kk]); }
      var b = o[kk]; b.kutipan.push(t);
      if (t.tarikh >= b.akhir) b.akhir = t.tarikh;
      if (t.tarikh <= (b.awal || '9999')) { b.awal = t.tarikh; b.nama = t.tajuk.trim(); } // nama ikut kutipan pertama (ejaan asal)
    });
    return urut.sort(function (a, b) { return a.akhir < b.akhir ? 1 : a.akhir > b.akhir ? -1 : a.nama.localeCompare(b.nama); });
  }
  // Versi 39: buku dari jadual `buku` (boleh tiada kutipan lagi) digabung dengan buku dari kutipan lama.
  function gabungBuku(list, bukuJadual) {
    var buku = kumpulBuku(list), ada = {};
    buku.forEach(function (b) { ada[b.kunci] = b; });
    (bukuJadual || []).forEach(function (x) {
      var kk = kunciBuku(x.nama);
      if (ada[kk]) { ada[kk].nama = x.nama.trim(); ada[kk].bukuId = x.id; return; }
      ada[kk] = { kunci: kk, nama: x.nama.trim(), kutipan: [], akhir: null, bukuId: x.id, baru: String(x.dicipta || '').slice(0, 10) };
      buku.push(ada[kk]);
    });
    return buku.sort(function (a, b) { var x = a.akhir || a.baru || '', y = b.akhir || b.baru || ''; return x < y ? 1 : x > y ? -1 : a.nama.localeCompare(b.nama); });
  }
  // Versi 105: semua rekod Tidak hantar (siap = false, tiada ket) bagi kutipan-kutipan ini, termasuk rekod dalam telefon.
  // Pulang [{tugasan_id, murid_id}] atau null jika gagal.
  async function takHantarBuku(ids) {
    var peta = {};
    for (var i = 0; i < ids.length; i += 100) {
      for (var dari = 0; ; dari += 1000) {
        var r = await sb.from('status_tugasan').select('tugasan_id,murid_id').in('tugasan_id', ids.slice(i, i + 100)).eq('siap', false).is('ket', null).range(dari, dari + 999);
        if (r.error) return null;
        (r.data || []).forEach(function (x) { peta[x.tugasan_id + '|' + x.murid_id] = x; });
        if (!r.data || r.data.length < 1000) break;
      }
    }
    rekodLuar('status_tugasan', function (x) { return ids.indexOf(x.tugasan_id) >= 0; }).forEach(function (x) {
      var kk = x.tugasan_id + '|' + x.murid_id;
      if (statusBuku(x.siap, x.ket) === 'tak') peta[kk] = { tugasan_id: x.tugasan_id, murid_id: x.murid_id }; else delete peta[kk];
    });
    return Object.keys(peta).map(function (kk) { return peta[kk]; });
  }
  // Bilangan murid (bukan rekod) yang masih belum hantar dalam mana-mana kutipan buku itu.
  function bilBelumHantar(b, takBuku, muridAda) {
    var idKutipan = {}, orang = {};
    b.kutipan.forEach(function (t) { idKutipan[t.id] = 1; });
    (takBuku || []).forEach(function (x) { if (idKutipan[x.tugasan_id] && muridAda[x.murid_id]) orang[x.murid_id] = 1; });
    return Object.keys(orang).length;
  }
  function senaraiBukuHtml(k, list, bukuJadual, takBuku) {
    var buku = gabungBuku(list, bukuJadual), muridAda = {};
    muridKelas(k.id).forEach(function (m) { muridAda[m.id] = 1; });
    S.senaraiBuku = { kelasId: k.id, buku: buku };
    if (!buku.length) return '<div class="card empty"><p class="sub">Belum ada buku. Tekan <b>+ Tambah buku</b> dan taip nama buku (cth. Math 1). Kemudian buka buku itu untuk mula kutip.</p></div>';
    return '<div class="card list-card">' + buku.map(function (b) {
      var belum = bilBelumHantar(b, takBuku, muridAda);
      return '<a class="list-item" href="#/buku/' + k.id + '/' + encodeURIComponent(b.kunci) + '"><span class="grow"><b style="display:block;font-size:15px">' + esc(b.nama) + '</b><span class="sub">' + (b.kutipan.length ? b.kutipan.length + ' kutipan · terakhir ' + esc(labelTarikh(b.akhir, true)) : 'Belum ada kutipan') + '</span></span>' +
        (belum ? '<span class="chip chip-oren">' + belum + ' belum hantar</span>' : '') +
        '<span class="muted">' + I.chev + '</span></a>';
    }).join('') + '</div>';
  }

  // Status satu murid dalam satu kutipan: hantar | lewat | tak | kecuali | null (belum ditanda)
  function statusBuku(siap, ket) {
    if (siap === undefined || siap === null) return null;
    if (ket === 'kecuali') return 'kecuali';
    if (siap) return ket === 'lewat' ? 'lewat' : 'hantar';
    return 'tak';
  }
  var ST_BUKU = {
    hantar: { kata: 'Hantar', simbol: '✓', bg: 'var(--ok-bg)', fg: 'var(--ok)', siap: true, ket: null },
    lewat: { kata: 'Lewat', simbol: '⏱', bg: 'var(--amaran-bg)', fg: 'var(--amaran)', siap: true, ket: 'lewat' },
    tak: { kata: 'Tidak hantar', simbol: '✗', bg: 'var(--oren-bg)', fg: 'var(--oren)', siap: false, ket: null },
    kecuali: { kata: 'Dikecualikan', simbol: '–', bg: 'var(--soft)', fg: 'var(--sub)', siap: false, ket: 'kecuali' }
  };

  async function renderBuku(kelasId, kunci, paparan) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    kunci = kunciBuku(decodeURIComponent(kunci || ''));
    paparan = paparan === 'jadual' ? 'jadual' : 'tarikh';
    var hash = location.hash, balik = '#/modul/tasktrack/' + k.id + '/buku';
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', balik) + '<p class="sub">Memuatkan…</p></div>';
    var rx = await Promise.all([
      sb.from('tugasan').select('id,tajuk,tarikh').eq('kelas_id', k.id).eq('jenis', 'buku').order('tarikh', { ascending: false }).limit(1000),
      sb.from('buku').select('id,nama').eq('kelas_id', k.id)
    ]);
    var r1 = rx[0].error ? rx[0] : rx[1];
    if (r1.error) {
      if (rangkaianGagal(r1.error)) { $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', balik) + '<div class="card luar-nota">Tiada internet. Halaman buku perlukan internet.</div></div>'; return; }
      throw r1.error;
    }
    var kutipan = (rx[0].data || []).filter(function (t) { return kunciBuku(t.tajuk) === kunci; });
    if (location.hash !== hash) return;
    var baris = (rx[1].data || []).filter(function (x) { return kunciBuku(x.nama) === kunci; })[0];
    if (!kutipan.length && !baris) { toast('Buku tidak dijumpai.'); return go(balik); }
    if (!kutipan.length) { // buku baharu: belum ada kutipan
      S.buku = { kelasId: k.id, kunci: kunci, nama: baris.nama.trim(), kutipan: [], bukuId: baris.id };
      $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', balik) +
        '<div class="card between" style="padding:14px 16px"><div class="grow" style="min-width:0"><b style="display:block;font-size:17px">' + esc(S.buku.nama) + '</b><span class="sub">Belum ada kutipan</span></div><button class="icon-sm" data-act="buku-ubah" aria-label="Ubah nama atau padam buku">' + I.edit + '</button></div>' +
        '<button class="btn block" data-act="buku-kutip">+ Tarikh kutipan</button>' +
        '<div class="card empty"><p class="sub">Tekan <b>+ Tarikh kutipan</b> dan pilih tarikh. Kemudian buka tarikh itu untuk <b>Scan kutip buku</b>.</p></div></div>';
      return;
    }
    var ids = kutipan.map(function (t) { return t.id; }), st = [];
    for (var i = 0; i < ids.length; i += 100) { // berperingkat: had 1000 baris setiap panggilan
      for (var dari = 0; ; dari += 1000) {
        var r2 = await sb.from('status_tugasan').select('tugasan_id,murid_id,siap,ket').in('tugasan_id', ids.slice(i, i + 100)).range(dari, dari + 999);
        if (r2.error) throw r2.error;
        st = st.concat(r2.data || []);
        if (!r2.data || r2.data.length < 1000) break;
      }
    }
    if (location.hash !== hash) return;
    var peta = {}; // peta[tugasan][murid] = status
    st.forEach(function (x) { (peta[x.tugasan_id] = peta[x.tugasan_id] || {})[x.murid_id] = statusBuku(x.siap, x.ket); });
    rekodLuar('status_tugasan', function (x) { return ids.indexOf(x.tugasan_id) >= 0; }).forEach(function (x) { (peta[x.tugasan_id] = peta[x.tugasan_id] || {})[x.murid_id] = statusBuku(x.siap, x.ket); });
    var nama = kutipan[kutipan.length - 1].tajuk.trim(), murid = muridKelas(k.id); // ejaan kutipan pertama
    if (baris) nama = baris.nama.trim();
    S.buku = { kelasId: k.id, kunci: kunci, nama: nama, kutipan: kutipan, bukuId: baris && baris.id };

    // Ringkasan buku: kadar hantar (lewat dikira hantar; dikecualikan tidak dikira) + murid paling kerap tak hantar
    var jum = { hantar: 0, lewat: 0, tak: 0, kecuali: 0 }, takMurid = {};
    kutipan.forEach(function (t) { var p = peta[t.id] || {}; murid.forEach(function (m) { var v = p[m.id]; if (v) { jum[v]++; if (v === 'tak') takMurid[m.id] = (takMurid[m.id] || 0) + 1; } }); });
    var dikira = jum.hantar + jum.lewat + jum.tak, kadar = dikira ? Math.round((jum.hantar + jum.lewat) / dikira * 100) : null;
    var kerap = murid.filter(function (m) { return takMurid[m.id]; }).sort(function (a, b) { return takMurid[b.id] - takMurid[a.id] || bandingNama(a, b); }).slice(0, 3);
    // Versi 42 (permintaan cikgu): tiada statistik (kadar hantar, lewat, …) — kad nama buku sahaja, kemudian senarai tarikh.
    var ringkasan = '<div class="card" style="padding:14px 16px">' +
      '<div class="between"><div class="grow" style="min-width:0"><b style="display:block;font-size:17px">' + esc(nama) + '</b><span class="sub">' + kutipan.length + ' kutipan</span></div><button class="icon-sm" data-act="buku-ubah" aria-label="Ubah nama atau padam buku">' + I.edit + '</button></div>' +
    '</div>';

    // Versi 105: murid yang masih belum hantar (semua tarikh) — butang buka/tutup, tertutup secara lalai.
    var belum = murid.filter(function (m) { return kutipan.some(function (t) { return (peta[t.id] || {})[m.id] === 'tak'; }); });
    var belumHtml = belum.length ? '<button class="aj-sejarah-btn" data-act="belum-buka" aria-expanded="false">' + I.clock + '<span class="grow">Belum hantar</span>' +
        '<span class="chip chip-oren">' + belum.length + ' murid</span><span class="aj-panah">' + I.chev + '</span></button>' +
      '<div class="card list-card" data-belum-box hidden>' + belum.map(function (m) {
        var tarikh = kutipan.filter(function (t) { return (peta[t.id] || {})[m.id] === 'tak'; }).map(function (t) { return labelTarikh(t.tarikh); }).reverse();
        return '<a class="list-item" href="#/murid/' + m.id + '/buku"><span class="grow"><b style="display:block;font-size:15px">' + esc(m.nama) + '</b><span class="sub">Tak hantar: ' + esc(tarikh.join(' · ')) + '</span></span><span class="muted">' + I.chev + '</span></a>';
      }).join('') + '<p class="sub" style="margin:0;padding:10px 16px">Tekan nama untuk tanda hantar. Nama hilang dari senarai bila semua sudah dihantar.</p></div>'
      : '';
    var seg = '<div class="seg lembut"><button data-act="buku-paparan" data-v="tarikh" aria-pressed="' + (paparan === 'tarikh') + '">Tarikh kutipan</button><button data-act="buku-paparan" data-v="jadual" aria-pressed="' + (paparan === 'jadual') + '">Jadual rekod</button></div>';
    var isi;
    if (paparan === 'tarikh') {
      isi = '<div class="card list-card">' + kutipan.map(function (t) {
        var p = peta[t.id] || {}, c = { hantar: 0, lewat: 0, tak: 0, kecuali: 0 }, ada = 0;
        murid.forEach(function (m) { var v = p[m.id]; if (v) { c[v]++; ada++; } });
        var info = ada ? (c.hantar + c.lewat) + '/' + murid.length + ' hantar' + (c.lewat ? ' · ' + c.lewat + ' lewat' : '') + (c.kecuali ? ' · ' + c.kecuali + ' dikecualikan' : '') : 'Belum ditanda';
        return '<div class="kutipan-baris"><a class="list-item" href="#/modul/tasktrack/' + k.id + '/' + t.id + '"><span class="grow"><b style="display:block;font-size:15px">' + esc(labelTarikh(t.tarikh, true)) + '</b><span class="sub">' + info + '</span></span>' +
          (c.tak ? '<span class="chip chip-oren">' + c.tak + ' tak hantar</span>' : ada ? '<span class="chip" style="background:var(--tint-now);color:var(--ok)">' + I.check + '</span>' : '') +
          '</a><button class="icon-sm kutipan-menu" data-act="kutipan-menu" data-id="' + t.id + '" aria-label="Tukar tarikh atau padam kutipan ' + esc(labelTarikh(t.tarikh, true)) + '">⋯</button></div>';
      }).join('') + '</div>';
    } else {
      var lajur = kutipan.slice().reverse(); // lama -> baharu, kiri ke kanan
      isi = '<div class="card" style="padding:0;overflow:hidden"><div class="jadual-buku-wrap"><table class="jadual-buku"><thead><tr><th class="nama">Murid</th>' +
        lajur.map(function (t) { var p = t.tarikh.split('-'); return '<th>' + (+p[2]) + '/' + (+p[1]) + '</th>'; }).join('') + '<th title="Jumlah tak hantar">✗</th></tr></thead><tbody>' +
        murid.map(function (m) {
          return '<tr><th class="nama">' + m.no + '. ' + esc(namaGrid(m.nama)) + '</th>' + lajur.map(function (t) {
            var v = (peta[t.id] || {})[m.id], w = v && ST_BUKU[v];
            return '<td' + (w ? ' style="background:' + w.bg + ';color:' + w.fg + '" title="' + w.kata + '"' : '') + '>' + (w ? w.simbol : '') + '</td>';
          }).join('') + '<td class="jum">' + (takMurid[m.id] || '') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' +
        '<p class="sub" style="margin:0">' + ['hantar', 'lewat', 'tak', 'kecuali'].map(function (x) { return ST_BUKU[x].simbol + ' ' + ST_BUKU[x].kata; }).join(' · ') + '. Leret ke kanan untuk tarikh lain.</p>';
    }
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', balik) +
      '<div data-outbox>' + htmlOutbox() + '</div>' + ringkasan + belumHtml +
      '<button class="btn block" data-act="buku-kutip">+ Tarikh kutipan</button>' +
      seg + isi + '</div>';
  }

  function sheetKutipanMenu(id) {
    var b = S.buku, t = b.kutipan.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    openSheet('<div class="between"><h2>' + esc(labelTarikh(t.tarikh, true)) + '</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p class="sub" style="margin:0">Kutipan ' + esc(b.nama) + '</p>' +
      '<form class="stack" style="gap:12px" data-form="kutipan-tarikh" data-id="' + id + '" novalidate>' +
        '<label class="field"><span>Tukar tarikh kutipan</span><input class="input" name="tarikh" type="date" value="' + t.tarikh + '" max="' + hariIni() + '" required></label>' +
        '<p class="error" data-err></p><button class="btn block" type="submit">Simpan tarikh</button></form>' +
      '<div class="stack" style="gap:8px;margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">' +
        '<button class="btn danger block" data-act="kutipan-padam" data-id="' + id + '">' + I.trash + ' Padam kutipan ini</button>' +
        '<p class="sub" style="margin:0;text-align:center">Rekod hantar murid untuk tarikh ini sahaja akan dipadam.</p></div>', { label: 'Kutipan ' + labelTarikh(t.tarikh, true) });
  }
  async function simpanTarikhKutipan(form) {
    var b = S.buku, id = form.dataset.id, tarikh = form.tarikh.value, err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var t = b.kutipan.filter(function (x) { return x.id === id; })[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarikh)) { err.textContent = 'Pilih tarikh.'; return; }
    if (tarikh > hariIni()) { err.textContent = 'Tarikh tidak boleh selepas hari ini.'; return; }
    if (!t || tarikh === t.tarikh) { closeSheet(); return; }
    if (b.kutipan.some(function (x) { return x.id !== id && x.tarikh === tarikh; })) { err.textContent = 'Buku ini sudah ada kutipan pada tarikh itu.'; return; }
    btn.disabled = true;
    var r = await sb.from('tugasan').update({ tarikh: tarikh }).eq('id', id);
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet(); tandaDisimpan(); route();
  }
  async function padamKutipan(id) {
    var b = S.buku, t = b.kutipan.filter(function (x) { return x.id === id; })[0];
    if (!t || !confirm('Padam kutipan ' + b.nama + ' pada ' + labelTarikh(t.tarikh, true) + '?\nRekod hantar murid untuk tarikh ini akan hilang dan tidak boleh dikembalikan.')) return;
    var r = await sb.from('tugasan').delete().eq('id', id);
    if (r.error) { toast(errMsg(r.error)); return; }
    tulisOutbox(bacaOutbox().filter(function (x) { return !(x.t === 'status_tugasan' && x.r.tugasan_id === id); }));
    if (b.kutipan.length === 1 && !b.bukuId) await sb.from('buku').insert({ kelas_id: b.kelasId, nama: b.nama }); // kekalkan buku dalam senarai
    closeSheet(); toast('Kutipan dipadam.'); route();
  }

  function sheetTambahBuku(kelasId) {
    openSheet('<h2>Tambah buku</h2><form class="stack" style="gap:14px" data-form="buku-tambah" data-kelas="' + kelasId + '" novalidate>' +
      '<label class="field"><span>Nama buku</span><input class="input" name="nama" maxlength="120" placeholder="cth. Math 1" required></label>' +
      '<p class="sub" style="margin:0">Buku ditambah ke senarai. Buka buku itu bila mahu kutip.</p>' +
      '<p class="error" data-err></p><button class="btn block" type="submit">Tambah</button></form>', { label: 'Tambah buku', focus: 'input[name=nama]' });
  }
  async function simpanTambahBuku(form) {
    var kelasId = form.dataset.kelas, nama = form.nama.value.trim().replace(/\s+/g, ' '), err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    if (!nama) { err.textContent = 'Taip nama buku.'; return; }
    var kk = kunciBuku(nama), sedia = ((S.senaraiBuku && S.senaraiBuku.kelasId === kelasId && S.senaraiBuku.buku) || []).filter(function (b) { return b.kunci === kk; })[0];
    if (sedia && sedia.bukuId) { closeSheet(); toast('Buku "' + sedia.nama + '" sudah ada.'); return go('#/buku/' + kelasId + '/' + encodeURIComponent(kk)); }
    btn.disabled = true;
    var r = await sb.from('buku').insert({ kelas_id: kelasId, nama: sedia ? sedia.nama : nama });
    btn.disabled = false;
    if (r.error && r.error.code !== '23505') { err.textContent = errMsg(r.error); return; } // 23505 = nama sama sudah ada
    closeSheet(); tandaDisimpan();
    go('#/buku/' + kelasId + '/' + encodeURIComponent(kk));
  }

  function sheetKutipBuku() {
    var b = S.buku;
    // Versi 41 (permintaan cikgu): halaman buku hanya cipta tarikh; scan dibuat di dalam tarikh itu.
    openSheet('<h2>Tarikh kutipan: ' + esc(b.nama) + '</h2>' +
      '<form class="stack" style="gap:14px" data-form="kutip-buku" novalidate>' +
        '<label class="field"><span>Tarikh kutipan</span><input class="input" name="tarikh" type="date" value="' + hariIni() + '" max="' + hariIni() + '" required></label>' +
        '<p class="sub" style="margin:0">Selepas itu, tarikh dibuka. Tekan <b>Scan kutip buku</b> di dalamnya. Jika tarikh ini sudah ada, app buka tarikh itu.</p>' +
        '<p class="error" data-err></p><button class="btn block" type="submit">Tambah tarikh</button></form>', { label: 'Tarikh kutipan' });
  }
  async function simpanKutipBuku(form) {
    var b = S.buku, err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]'), tarikh = form.tarikh.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarikh)) { err.textContent = 'Pilih tarikh.'; return; }
    if (tarikh > hariIni()) { err.textContent = 'Tarikh tidak boleh selepas hari ini.'; return; }
    var ada = b.kutipan.filter(function (t) { return t.tarikh === tarikh; })[0], id = ada && ada.id;
    if (!id) {
      btn.disabled = true;
      var r = await sb.from('tugasan').insert({ kelas_id: b.kelasId, tajuk: b.nama, tarikh: tarikh, jenis: 'buku' }).select('id').single();
      btn.disabled = false;
      if (r.error) { err.textContent = errMsg(r.error); return; }
      id = r.data.id;
    }
    closeSheet(); S.tt = null;
    if (ada) toast('Tarikh ini sudah ada — dibuka.'); else tandaDisimpan();
    go('#/modul/tasktrack/' + b.kelasId + '/' + id);
  }
  function sheetUbahBuku() {
    var b = S.buku;
    openSheet('<h2>Ubah buku</h2><form class="stack" style="gap:14px" data-form="buku-nama" novalidate>' +
      '<label class="field"><span>Nama buku</span><input class="input" name="nama" maxlength="120" value="' + esc(b.nama) + '" required></label>' +
      (b.kutipan.length ? '<p class="sub" style="margin:0">Nama ditukar untuk semua ' + b.kutipan.length + ' kutipan buku ini.</p>' : '') +
      '<p class="error" data-err></p><button class="btn block" type="submit">Simpan nama</button></form>' +
      // Versi 38: padam buku (semua kutipannya). Diletak dalam sheet ✏️ supaya senarai tidak semak & tidak tersalah tekan.
      '<div class="stack" style="gap:8px;margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">' +
        '<button class="btn danger block" data-act="buku-padam">' + I.trash + ' Padam buku ini</button>' +
        '<p class="sub" style="margin:0;text-align:center">' + (b.kutipan.length ? 'Semua ' + b.kutipan.length + ' kutipan dan rekod hantar murid untuk buku ini akan dipadam.' : 'Buku ini belum ada kutipan.') + '</p>' +
      '</div>', { label: 'Ubah buku' });
  }
  async function padamBuku() {
    var b = S.buku, ids = b.kutipan.map(function (t) { return t.id; });
    if (!confirm('Padam buku "' + b.nama + '"?' + (ids.length ? '\n' + ids.length + ' kutipan dan semua rekod Hantar / Lewat / Tidak hantar murid untuk buku ini akan hilang dan tidak boleh dikembalikan.' : ''))) return;
    if (b.bukuId) { var rb = await sb.from('buku').delete().eq('id', b.bukuId); if (rb.error) { toast(errMsg(rb.error)); return; } }
    for (var i = 0; i < ids.length; i += 100) {
      var r = await sb.from('tugasan').delete().in('id', ids.slice(i, i + 100));
      if (r.error) { toast(errMsg(r.error)); return; }
    }
    // Rekod dalam telefon (belum dihantar) untuk kutipan ini tidak lagi berguna — buang supaya tidak jadi "gagal".
    tulisOutbox(bacaOutbox().filter(function (x) { return !(x.t === 'status_tugasan' && ids.indexOf(x.r.tugasan_id) >= 0); }));
    closeSheet(); toast('Buku "' + b.nama + '" dipadam.');
    location.replace('#/modul/tasktrack/' + b.kelasId + '/buku');
  }
  async function simpanNamaBuku(form) {
    var b = S.buku, nama = form.nama.value.trim().replace(/\s+/g, ' '), err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    if (!nama) { err.textContent = 'Nama tidak boleh kosong.'; return; }
    btn.disabled = true;
    if (b.bukuId) {
      var rb = await sb.from('buku').update({ nama: nama }).eq('id', b.bukuId);
      if (rb.error) { btn.disabled = false; err.textContent = rb.error.code === '23505' ? 'Nama ini sudah digunakan untuk buku lain.' : errMsg(rb.error); return; }
    }
    var r = b.kutipan.length ? await sb.from('tugasan').update({ tajuk: nama }).in('id', b.kutipan.map(function (t) { return t.id; })) : { error: null };
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet(); tandaDisimpan();
    location.replace('#/buku/' + b.kelasId + '/' + encodeURIComponent(kunciBuku(nama)));
  }

  // Tekan lama nama murid dalam kutipan buku = pilih status (Hantar / Lewat / Tidak hantar / Dikecualikan)
  function sheetStatusBuku(muridId) {
    var tt = S.tt, m = muridKelas(tt.kelasId).filter(function (x) { return x.id === muridId; })[0];
    if (!m) return;
    var kini = statusBuku(tt.rows[muridId], tt.ket[muridId]);
    openSheet('<div class="between"><h2>' + esc(m.nama) + '</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p class="sub" style="margin:0">' + esc(tt.tugasan.tajuk) + ' · ' + esc(labelTarikh(tt.tugasan.tarikh, true)) + '</p>' +
      '<div class="stack" style="gap:8px">' + ['hantar', 'lewat', 'tak', 'kecuali'].map(function (x) {
        var w = ST_BUKU[x];
        return '<button class="btn block st-buku" aria-pressed="' + (kini === x) + '" style="background:' + w.bg + ';color:' + w.fg + '" data-act="buku-st" data-id="' + muridId + '" data-st="' + x + '">' + w.simbol + ' ' + w.kata + '</button>';
      }).join('') + '</div>' +
      '<p class="sub" style="margin:0">Dikecualikan (cth. MC) tidak dikira tak hantar dan tidak masuk notifikasi.</p>', { label: 'Status buku' });
  }

  function sheetTugasanBaru(kelasId, t, jenis) {
    jenis = t ? (t.jenis || 'kr') : (jenis || 'kr');
    var kt = kataTT(jenis);
    openSheet('<h2>' + (t ? 'Ubah ' + kt.label.toLowerCase() : jenis === 'buku' ? 'Buku baharu' : kt.label + ' baharu') + '</h2>' +
      '<form class="stack" style="gap:14px" data-form="tugasan" data-kelas="' + kelasId + '" data-jenis="' + jenis + '"' + (t ? ' data-id="' + t.id + '"' : '') + ' novalidate>' +
        '<label class="field"><span>' + (jenis === 'buku' ? 'Nama buku' : 'Tajuk') + '</span><input class="input" name="tajuk" maxlength="120" placeholder="' + kt.tajuk + '" value="' + (t ? esc(t.tajuk) : '') + '" required></label>' +
        (jenis === 'buku'
          ? '<label class="field"><span>Tarikh</span><input class="input" name="tarikh" type="date" value="' + (t ? t.tarikh : hariIni()) + '" required></label>'
          // Homework (versi 37): tarikh beri + tarikh hantar. Homework baharu: tarikh hantar wajib dipilih guru (tiada nilai asal).
          : '<div class="row" style="gap:10px;align-items:flex-start"><label class="field grow" style="min-width:0"><span>Tarikh beri</span><input class="input" name="tarikh" type="date" value="' + (t ? t.tarikh : hariIni()) + '" required></label>' +
            '<label class="field grow" style="min-width:0"><span>Tarikh hantar</span><input class="input" name="hantar" type="date" value="' + (t && t.tarikh_hantar ? t.tarikh_hantar : '') + '" min="' + (t ? t.tarikh : hariIni()) + '"' + (t ? '' : ' required') + '></label></div>') +
        '<p class="error" data-err></p><button class="btn block" type="submit">' + (t ? 'Simpan' : jenis === 'buku' ? 'Mula scan' : 'Cipta') + '</button></form>',
      { label: t ? 'Ubah tajuk' : kt.label + ' baharu', focus: 'input[name=tajuk]' });
  }

  // Borang homework: tarikh hantar tidak boleh sebelum tarikh beri — had (min) dikemas bila tarikh beri berubah.
  document.addEventListener('change', function (e) {
    var f = e.target.form;
    if (!f || f.dataset.form !== 'tugasan' || e.target.name !== 'tarikh' || !f.hantar) return;
    f.hantar.min = e.target.value;
    if (f.hantar.value && f.hantar.value < e.target.value) f.hantar.value = e.target.value;
  });
  async function simpanTugasan(form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var tajuk = form.tajuk.value.trim(), tarikh = form.tarikh ? form.tarikh.value : hariIni();
    if (!tajuk) { err.textContent = 'Tajuk tidak boleh kosong.'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarikh)) { err.textContent = 'Pilih tarikh.'; return; }
    var kelasId = form.dataset.kelas, id = form.dataset.id, ubah = { tajuk: tajuk, tarikh: tarikh };
    if (form.hantar) {
      var hantar = form.hantar.value;
      if (!hantar && !id) { err.textContent = 'Pilih tarikh hantar.'; return; }
      if (hantar && hantar < tarikh) { err.textContent = 'Tarikh hantar tidak boleh sebelum tarikh beri.'; return; }
      ubah.tarikh_hantar = hantar || null;
    }
    btn.disabled = true;
    var r = id
      ? await sb.from('tugasan').update(ubah).eq('id', id)
      : await sb.from('tugasan').insert(Object.assign({ kelas_id: kelasId, jenis: form.dataset.jenis === 'buku' ? 'buku' : 'kr' }, ubah)).select('id').single();
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet();
    if (id) { if (S.tt && S.tt.tugasan.id === id) { Object.assign(S.tt.tugasan, ubah); lukisTugasan(); } toast('Dikemas kini.'); }
    else if (form.dataset.jenis === 'buku') { sediaBunyi(); S.tt = null; go('#/kutip/' + kelasId + '/' + r.data.id); }
    else go('#/modul/tasktrack/' + kelasId + '/' + r.data.id);
  }

  async function padamTugasan() {
    var tt = S.tt;
    var kt = kataTT(tt.tugasan.jenis);
    if (!confirm('Padam ' + kt.label.toLowerCase() + ' "' + tt.tugasan.tajuk + '"?\nSemua tanda ' + kt.ya + ' / ' + kt.tak + ' untuk rekod ini akan hilang dan tidak boleh dikembalikan.')) return;
    var r = await sb.from('tugasan').delete().eq('id', tt.tugasan.id);
    if (r.error) { toast(errMsg(r.error)); return; }
    toast('Tugasan dipadam.');
    go(tt.tugasan.jenis === 'buku' ? '#/buku/' + tt.kelasId + '/' + encodeURIComponent(kunciBuku(tt.tugasan.tajuk)) : '#/modul/tasktrack/' + tt.kelasId + '/kr');
  }

  /* ---------- TaskTrack: satu tugasan ---------- */
  async function muatTugasan(kelasId, tugasanId) {
    var res = await Promise.all([
      sb.from('tugasan').select('id,tajuk,tarikh,tarikh_hantar,kelas_id,jenis').eq('id', tugasanId).maybeSingle(),
      sb.from('status_tugasan').select('murid_id,siap,ket').eq('tugasan_id', tugasanId)
    ]);
    var e = res[0].error || res[1].error, cKey = 'et_cache_tt_' + uid() + '_' + tugasanId, tugasan, rows = {}, ket = {}, luar = false;
    if (e) {
      var c = rangkaianGagal(e) && bacaLS(cKey, null);
      if (!c) throw e;
      tugasan = c.tugasan; rows = c.rows || {}; ket = c.ket || {}; luar = true;
    } else {
      if (!res[0].data || res[0].data.kelas_id !== kelasId) return false;
      tugasan = res[0].data;
      (res[1].data || []).forEach(function (x) { rows[x.murid_id] = x.siap; if (x.ket) ket[x.murid_id] = x.ket; });
      simpanLS(cKey, { tugasan: tugasan, rows: rows, ket: ket });
    }
    if (tugasan.kelas_id !== kelasId) return false;
    rekodLuar('status_tugasan', function (r) { return r.tugasan_id === tugasanId; }).forEach(function (r) { rows[r.murid_id] = r.siap; if (r.ket) ket[r.murid_id] = r.ket; else delete ket[r.murid_id]; });
    // Versi 39: kutip buku → murid yang tidak hadir pada tarikh kutipan (rekod Kehadiran kelas itu)
    var takHadir = {};
    if (tugasan.jenis === 'buku' && !luar) {
      var rk = await sb.from('kehadiran').select('murid_id,sebab').eq('kelas_id', kelasId).eq('tarikh', tugasan.tarikh).eq('hadir', false);
      if (!rk.error) (rk.data || []).forEach(function (x) { takHadir[x.murid_id] = x.sebab || ''; });
    }
    S.tt = { kelasId: kelasId, tugasan: tugasan, rows: rows, ket: ket, luar: luar, takHadir: takHadir };
    return true;
  }

  async function renderTugasan(kelasId, tugasanId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', '#/modul/tasktrack/' + k.id + '/' + pref.get('tt_tab', 'kr')) + '<p class="sub">Memuatkan…</p></div>';
    var ada = await muatTugasan(k.id, tugasanId);
    if (location.hash !== '#/modul/tasktrack/' + k.id + '/' + tugasanId) return;
    if (!ada) { toast('Tugasan tidak dijumpai.'); return go('#/modul/tasktrack/' + k.id); }
    lukisTugasan();
  }

  function kiraTT() {
    var tt = S.tt, murid = muridKelas(tt.kelasId), siap = 0, tak = 0, kosong = 0;
    var kecuali = 0;
    murid.forEach(function (m) { var v = tt.rows[m.id]; if (v === true) siap++; else if (v === false) { if ((tt.ket || {})[m.id] === 'kecuali') kecuali++; else tak++; } else kosong++; });
    return { murid: murid, siap: siap, tak: tak, kecuali: kecuali, kosong: kosong, mula: siap + tak + kecuali > 0 };
  }

  function lukisTugasan() {
    var tt = S.tt, k = cariKelas(tt.kelasId), c = kiraTT(), kt = kataTT(tt.tugasan.jenis), bk = tt.tugasan.jenis === 'buku';
    var balik = bk ? '#/buku/' + k.id + '/' + encodeURIComponent(kunciBuku(tt.tugasan.tajuk)) : '#/modul/tasktrack/' + k.id + '/kr';
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'tasktrack', 'Buku', balik) +
      '<div data-outbox>' + htmlOutbox() + '</div>' +
      (tt.luar ? '<div class="card luar-nota">Tiada internet. Tanda disimpan dalam telefon dan dihantar automatik bila ada isyarat.</div>' : '') +
      '<div class="card between" style="padding:12px 14px;gap:8px"><div class="grow" style="min-width:0"><b style="display:block;font-size:16px">' + esc(tt.tugasan.tajuk) + '</b><span class="sub">' + kt.label + ' · ' + esc(tt.tugasan.jenis === 'buku' ? labelTarikh(tt.tugasan.tarikh, true) : labelBeriHantar(tt.tugasan)) + '</span></div>' +
        '<button class="icon-sm" data-act="tt-ubah" aria-label="Ubah tajuk dan tarikh">' + I.edit + '</button><button class="icon-sm" data-act="tt-padam" aria-label="Padam tugasan" style="color:var(--danger)">' + I.trash + '</button></div>' +
      '<div class="card between" style="padding:14px 16px">' +
        '<div class="row" style="align-items:baseline;gap:6px"><span style="font-size:30px;font-weight:800;color:var(--acc)" data-tt-siap>' + (c.mula ? c.siap : '–') + '</span><span class="sub">/ ' + c.murid.length + ' ' + kt.ya.toLowerCase() + '</span></div>' +
        (c.tak ? '<span class="chip chip-oren" data-tt-tak>' + c.tak + ' ' + kt.tak.toLowerCase() + (c.kecuali ? ' · ' + c.kecuali + ' dikecualikan' : '') + '</span>' : c.mula && !c.kosong ? '<span class="chip" style="background:var(--tint-now);color:var(--ok)" data-tt-tak>' + I.check + ' ' + kt.semua + '</span>' : '<span class="chip" style="background:#FEF3C7;color:#92400E" data-tt-tak>' + (c.mula ? c.kosong + ' belum ditanda' : 'Belum ditanda') + '</span>') +
      '</div>' +
      (c.murid.length
        ? '<div class="tt-aksi">' +
            (bk ? '<button class="btn" data-act="tt-kutip">' + I.qr.replace(/width="34" height="34"/, 'width="22" height="22"') + ' Scan kutip buku</button>' : '') +
            (c.kosong ? '<button class="btn' + (bk ? ' secondary' : '') + '" data-act="tt-semua" data-tt-semua>' + I.check + (c.mula ? ' Baki ' + kt.semua.toLowerCase() : ' ' + kt.semua) + '</button>' : '') +
          '</div>' +
          '<p class="sub" style="margin:0">' + (c.mula ? 'Tekan nama murid untuk tukar <b>' + kt.ya + ' / ' + kt.tak + '</b>.' + (bk ? ' Tekan lama untuk <b>Lewat</b> atau <b>Dikecualikan</b>.' : '') : (tt.tugasan.jenis === 'buku' ? 'Tekan <b>Scan kutip buku</b> untuk scan buku yang dihantar, atau <b>Semua hantar</b> lalu tekan nama yang tidak hantar.' : 'Tekan <b>Semua siap</b>, kemudian tekan nama murid yang tidak siap.')) + '</p>' +
          (bk && tt.takHadir && Object.keys(tt.takHadir).length ? '<p class="sub" style="margin:0">' + Object.keys(tt.takHadir).length + ' murid tidak hadir pada tarikh ini (ikut Kehadiran). Jika buku mereka tidak di-scan, mereka ditanda <b>Dikecualikan</b> bila Selesai. Tekan nama untuk tukar ke <b>Hantar</b> (cth. kawan tolong hantar).</p>' : '') +
          '<div class="ax-grid' + (c.mula ? '' : ' belum') + '" data-tt-grid>' + gridTugasan(c.murid) + '</div>'
        : '<div class="card empty"><p class="sub">Belum ada murid dalam kelas ini.</p><a class="btn" href="#/urus/kelas/' + k.id + '/tambah">Tambah murid</a></div>') +
    '</div>';
  }

  function gridTugasan(murid) {
    var tt = S.tt, kt = kataTT(tt.tugasan.jenis);
    return murid.map(function (m, i) {
      var v = tt.rows[m.id], ket = (tt.ket || {})[m.id], on = v === true, off = v === false;
      var stb = tt.tugasan.jenis === 'buku' ? statusBuku(v, ket) : null, lain = stb === 'lewat' || stb === 'kecuali';
      var label = lain ? ST_BUKU[stb].simbol + ' ' + ST_BUKU[stb].kata : off ? '✗ ' + kt.tak : on ? '✓ ' + kt.ya : '';
      return '<button class="ax-kad' + (stb === 'kecuali' ? ' kecuali' : off ? ' off' : on ? ' on' : '') + (stb === 'lewat' ? ' lewat' : '') + '" data-tt-murid="' + m.id + '" aria-label="' + esc(m.nama) + ', ' + (label ? label.slice(2).toLowerCase() : 'belum ditanda') + '">' +
        '<span class="ax-nama"><i class="ax-no">' + (m.no || i + 1) + '</i><wbr>' + esc(namaGrid(m.nama)) + '</span>' +
        '<span class="ax-st">' + label + '</span>' +
        (tt.takHadir && m.id in tt.takHadir ? '<span class="ax-hadir">Tak hadir' + (tt.takHadir[m.id] ? ' · ' + esc(tt.takHadir[m.id]) : '') + '</span>' : '') + '</button>';
    }).join('');
  }

  async function simpanStatus(pasangan) {
    var tt = S.tt, sebelum = Object.assign({}, tt.rows), ketSebelum = Object.assign({}, tt.ket);
    pasangan.forEach(function (p) { tt.rows[p[0]] = p[1]; if (p[2]) tt.ket[p[0]] = p[2]; else delete tt.ket[p[0]]; });
    lukisTugasan();
    var r = await simpanRekod('status_tugasan', pasangan.map(function (p) {
      return { tugasan_id: tt.tugasan.id, murid_id: p[0], siap: p[1], ket: p[2] || null };
    }));
    if (r.error) { tt.rows = sebelum; tt.ket = ketSebelum; lukisTugasan(); toast('Tidak disimpan: ' + errMsg(r.error)); return false; }
    maklumLuarTalian(r);
    if (r.luar) lukisTugasan();
    return true;
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-tt-murid]');
    if (!el || !S.tt) return;
    if (tekanBuku.fired) { tekanBuku.fired = false; return; }
    var c = kiraTT(), id = el.dataset.ttMurid, v = S.tt.rows[id];
    if (!c.mula) {
      toast(S.tt.tugasan.jenis === 'buku' ? 'Tekan "Scan kutip buku" atau "Semua hantar" dahulu.' : 'Tekan "Semua siap" dahulu.');
      var b = $app.querySelector('[data-tt-semua]');
      if (b) { b.classList.remove('goyang'); void b.offsetWidth; b.classList.add('goyang'); }
      return;
    }
    simpanStatus([[id, v === false]]); // tidak siap / dikecualikan -> siap; siap / lewat / kosong -> tidak siap
  });
  // Kutip buku: tekan lama (0.5 saat) = pilih Hantar / Lewat / Tidak hantar / Dikecualikan
  var tekanBuku = { timer: null, fired: false };
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('[data-tt-murid]');
    if (!el || !S.tt || S.tt.tugasan.jenis !== 'buku') return;
    tekanBuku.fired = false; clearTimeout(tekanBuku.timer);
    tekanBuku.timer = setTimeout(function () { tekanBuku.fired = true; if (navigator.vibrate) navigator.vibrate(30); sheetStatusBuku(el.dataset.ttMurid); }, 500);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { document.addEventListener(ev, function () { clearTimeout(tekanBuku.timer); }, true); });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-tt-murid]') && S.tt && S.tt.tugasan.jenis === 'buku') e.preventDefault(); });

  /* ---------- Kutip Buku: scan tanpa henti ---------- */
  var bunyi = null;
  function sediaBunyi() {
    try { if (!bunyi) bunyi = new (window.AudioContext || window.webkitAudioContext)(); if (bunyi.state === 'suspended') bunyi.resume(); } catch (e) { bunyi = null; }
  }
  function bip(tinggi) {
    if (!bunyi) return;
    try {
      var o = bunyi.createOscillator(), g = bunyi.createGain();
      o.frequency.value = tinggi ? 1320 : 330; o.type = 'sine';
      g.gain.setValueAtTime(0.25, bunyi.currentTime); g.gain.exponentialRampToValueAtTime(0.001, bunyi.currentTime + 0.15);
      o.connect(g); g.connect(bunyi.destination); o.start(); o.stop(bunyi.currentTime + 0.16);
    } catch (e) { /* abaikan */ }
  }

  async function renderKutip(kelasId, tugasanId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    if (!S.tt || S.tt.tugasan.id !== tugasanId) {
      if (!(await muatTugasan(kelasId, tugasanId))) return go('#/modul/tasktrack/' + kelasId);
    }
    var tt = S.tt, murid = muridKelas(kelasId), dalamKelas = {};
    murid.forEach(function (m) { dalamKelas[m.id] = m; });
    var sudah = {}; // murid yang sudah dikira dalam sesi ini
    $app.innerHTML = '<div class="scan-page">' +
      '<video playsinline muted></video>' +
      '<div class="scan-top"><button class="scan-btn-round" data-act="kutip-tutup" aria-label="Tutup">' + I.close + '</button><div style="text-align:center;min-width:0"><b style="display:block">Kutip Buku</b><span style="font-size:12px;opacity:.85">' + esc(tt.tugasan.tajuk) + '</span></div><span style="width:44px"></span></div>' +
      '<div class="scan-frame" aria-hidden="true"></div>' +
      '<div class="kutip-bawah">' +
        '<div class="kutip-kira"><b data-kutip-n>0</b><span>/ ' + murid.length + ' buku</span></div>' +
        '<div class="kutip-nama" data-kutip-msg>Halakan kamera ke QR buku. Scan terus satu demi satu.</div>' +
        '<div class="kutip-luar" data-kutip-luar></div>' +
        '<button class="btn block" data-act="kutip-selesai">Selesai</button>' +
      '</div>' +
    '</div>';
    var video = $app.querySelector('video'), msg = $app.querySelector('[data-kutip-msg]'), nEl = $app.querySelector('[data-kutip-n]');
    function kira() { nEl.textContent = String(murid.filter(function (m) { return tt.rows[m.id] === true; }).length); }
    function tunjuk(t, jenis) { msg.textContent = t; msg.className = 'kutip-nama' + (jenis ? ' ' + jenis : ''); }
    kira();
    if (!window.QrScanner) { tunjuk('Pembaca QR gagal dimuatkan. Muat semula app.', 'err'); return; }
    var abaiToken = {}; // QR bukan kelas ini: jangan ulang amaran setiap bingkai
    var sc = new window.QrScanner(video, function (res) {
      var t = ambilToken(res && res.data);
      if (!t || abaiToken[t]) return;
      var m = S.murid.filter(function (x) { return x.qr_token === t; })[0];
      if (!m || !dalamKelas[m.id]) {
        abaiToken[t] = true; setTimeout(function () { delete abaiToken[t]; }, 3000);
        bip(false); if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        tunjuk(m ? m.nama + ' bukan murid kelas ini.' : 'QR ini bukan murid dalam senarai anda.', 'err');
        return;
      }
      if (sudah[m.id]) return; // buku sama: senyap
      sudah[m.id] = true;
      var lama = tt.rows[m.id];
      tt.rows[m.id] = true;
      bip(true); if (navigator.vibrate) navigator.vibrate(40);
      tunjuk('✓ ' + m.nama, 'ok'); kira();
      if (lama === true) return; // sudah siap dari awal
      simpanRekod('status_tugasan', [{ tugasan_id: tt.tugasan.id, murid_id: m.id, siap: true, ket: null }]).then(function (r) {
        if (r.error) { tt.rows[m.id] = lama; delete sudah[m.id]; kira(); tunjuk('Tidak disimpan (' + m.nama + '): ' + errMsg(r.error), 'err'); }
        else if (r.luar) { var ob = $app.querySelector('[data-kutip-luar]'); if (ob) ob.textContent = 'Tiada internet: ' + kiraOutbox().tunggu + ' rekod disimpan dalam telefon'; }
      });
    }, { returnDetailedScanResult: true, preferredCamera: 'environment', maxScansPerSecond: 15, highlightScanRegion: false });
    S.scanner = sc;
    if (!navigator.mediaDevices) { tunjukRalatKamera(msg, 'NotSupported', 'kutip-nama'); return; }
    sc.start().then(kunciSkrin).catch(function (e) { tunjukRalatKamera(msg, e, 'kutip-nama'); });
  }

  async function selesaiKutip() {
    var tt = S.tt, murid = muridKelas(tt.kelasId);
    var baki = murid.filter(function (m) { return tt.rows[m.id] === undefined; });
    hentiScanner();
    if (baki.length) {
      // Murid tidak hadir hari itu (Kehadiran) → Dikecualikan, bukan Tidak hantar (pilihan cikgu, versi 39)
      var th = tt.takHadir || {};
      var r = await simpanRekod('status_tugasan', baki.map(function (m) { return { tugasan_id: tt.tugasan.id, murid_id: m.id, siap: false, ket: m.id in th ? 'kecuali' : null }; }));
      maklumLuarTalian(r);
      if (r.error) { toast('Tidak disimpan: ' + errMsg(r.error)); return go('#/modul/tasktrack/' + tt.kelasId + '/' + tt.tugasan.id); }
      baki.forEach(function (m) { tt.rows[m.id] = false; if (m.id in th) tt.ket[m.id] = 'kecuali'; });
    }
    var tak = murid.filter(function (m) { return tt.rows[m.id] === false && tt.ket[m.id] !== 'kecuali'; }).length;
    var kec = murid.filter(function (m) { return tt.rows[m.id] === false && tt.ket[m.id] === 'kecuali'; }).length;
    toast((tak ? tak + ' murid tidak hantar.' : 'Semua buku dihantar!') + (kec ? ' ' + kec + ' dikecualikan (tak hadir).' : ''));
    go('#/modul/tasktrack/' + tt.kelasId + '/' + tt.tugasan.id);
  }

  /* ---------- Assessment ---------- */
  // Versi 44: bilangan TP boleh ditetapkan setiap kelas (jadual kelas_tetapan; lalai 6). Warna diregang
  // supaya TP tertinggi kelas itu sentiasa paling gelap.
  function bilTp(kelasId) { return (S.bilTp && S.bilTp[kelasId]) || 6; }
  function senaraiTp(kelasId) { var a = []; for (var i = 1; i <= bilTp(kelasId); i++) a.push(i); return a; }
  function warnaTp(t, kelasId) {
    var n = bilTp(kelasId), i = n >= 6 ? t : Math.round(1 + (t - 1) * 5 / (n - 1));
    return TP_WARNA[Math.min(6, Math.max(1, i))];
  }
  /* Versi 46 (pilihan cikgu): TP1 merah -> TP6 hijau, warna lembut + nombor gelap (kontras >= 5:1).
     Label TP sentiasa ditulis, jadi guru rabun warna merah-hijau masih boleh baca. */
  var TP_WARNA = { 1: ['#FCA5A5', '#7F1D1D'], 2: ['#FED7AA', '#7C2D12'], 3: ['#FDE68A', '#713F12'], 4: ['#D9F99D', '#365314'], 5: ['#86EFAC', '#14532D'], 6: ['#15803D', '#FFFFFF'] };
  var JENIS = { kuiz: 'Kuiz', peperiksaan: 'Peperiksaan' };
  function subjekKunci(k) { return String((k && k.subjek) || '').trim().toLowerCase(); }
  function nomb(n) { n = Number(n); return Math.round(n * 10) / 10 + ''; }

  async function renderAssessment(kelasId, tab) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    tab = ['pbd', 'kuiz', 'peperiksaan'].indexOf(tab) >= 0 ? tab : 'pbd';
    var hash = location.hash;
    var tabs = '<div class="seg">' + [['pbd', 'PBD'], ['kuiz', 'Kuiz'], ['peperiksaan', 'Peperiksaan']].map(function (t) {
      return '<button data-act="as-tab" data-id="' + k.id + '" data-tab="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'Penilaian') + tabs + '<p class="sub">Memuatkan…</p></div>';
    var bil = muridKelas(k.id).length, body;
    if (tab === 'pbd') {
      var r = await sb.rpc('ringkasan_pbd', { p_kelas: k.id });
      if (r.error) throw r.error;
      var list = r.data || [];
      body = '<button class="btn block" data-act="pbd-tulis" data-id="' + k.id + '">+ Tulis Bab</button>' +
        '<p class="sub" style="margin:0">Senarai Bab ini untuk subjek <b>' + esc(k.subjek || '(tiada subjek)') + '</b> dan dikongsi dengan semua kelas ' + esc(k.subjek || 'tanpa subjek') + ' anda. Buka Bab untuk beri TP pada subtopik; TP Bab dikira sendiri.</p>' +
        (list.length ? '<div class="card list-card">' + list.map(function (it) {
          return '<a class="list-item" href="#/pbd/' + k.id + '/' + it.id + '"><span class="grow"><b style="display:block;font-size:15px">' + esc(it.tajuk) + '</b><span class="sub">' + (it.ditanda ? it.ditanda + '/' + bil + ' ditanda · purata TP ' + nomb(it.purata) : 'Belum ditanda') + '</span></span><span class="muted">' + I.chev + '</span></a>';
        }).join('') + '</div>' : '<div class="card empty"><p class="sub">Belum ada Bab. Tekan <b>+ Tulis Bab</b>. Boleh tampal banyak baris sekali gus.</p></div>');
    } else {
      var r2 = await sb.rpc('ringkasan_penilaian', { p_kelas: k.id, p_jenis: tab });
      if (r2.error) throw r2.error;
      await muatGred();
      var pl = r2.data || [];
      body = '<button class="btn block" data-act="nilai-baru" data-id="' + k.id + '" data-jenis="' + tab + '">+ ' + JENIS[tab] + ' baharu</button>' +
        '<button class="list-row card" style="padding:10px 14px" data-act="gred"><span class="grow"><b style="display:block;font-size:14px">Gred huruf</b><span class="sub">' + (S.gred ? ringkasGred() : 'Belum ditetapkan. Tekan untuk tetapkan.') + '</span></span>' + I.chev + '</button>' +
        (pl.length ? '<div class="card list-card">' + pl.map(function (p) {
          var pct = p.dimasuk ? Math.round(p.purata / p.markah_penuh * 100) : 0;
          return '<a class="list-item" href="#/nilai/' + k.id + '/' + p.id + '"><span class="grow"><b style="display:block;font-size:15px">' + esc(p.tajuk) + '</b><span class="sub">' + esc(labelTarikh(p.tarikh, true)) + ' · ' + (p.dimasuk ? p.dimasuk + '/' + bil + ' dimasuk · purata ' + nomb(p.purata) + '/' + nomb(p.markah_penuh) + ' (' + pct + '%' + (S.gred ? ', ' + esc(gredUntuk(pct)) : '') + ')' : 'Belum ada markah · /' + nomb(p.markah_penuh)) + '</span></span><span class="muted">' + I.chev + '</span></a>';
        }).join('') + '</div>' : '<div class="card empty"><p class="sub">Belum ada ' + JENIS[tab].toLowerCase() + '.</p></div>');
    }
    if (location.hash !== hash) return;
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'Penilaian') + tabs + body + '</div>';
  }

  function sheetTulisBab(kelasId) {
    var k = cariKelas(kelasId);
    openSheet('<h2>Tulis Bab · ' + esc(k.subjek || 'tiada subjek') + '</h2>' +
      '<form class="stack" style="gap:14px" data-form="pbd-tulis" data-kelas="' + kelasId + '" novalidate>' +
        '<label class="field"><span>Satu Bab setiap baris (boleh tampal dari DSKP / Word)</span><textarea class="input" name="senarai" placeholder="Bab 1 Nombor Bulat&#10;Bab 2 Pecahan&#10;Bab 3 Perpuluhan"></textarea></label>' +
        '<p class="error" data-err></p><button class="btn block" type="submit">Simpan</button></form>',
      { label: 'Tulis Bab', focus: 'textarea' });
  }

  async function simpanBab(form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var k = cariKelas(form.dataset.kelas);
    var baris = form.senarai.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!baris.length) { err.textContent = 'Tulis sekurang-kurangnya satu Bab.'; return; }
    if (baris.some(function (x) { return x.length > 150; })) { err.textContent = 'Setiap Bab maksimum 150 aksara.'; return; }
    btn.disabled = true;
    var ada = await sb.rpc('ringkasan_pbd', { p_kelas: k.id });
    var mula = ((ada.data || []).reduce(function (m, x) { return Math.max(m, x.urutan || 0); }, 0)) + 1;
    var r = await sb.from('pbd_item').insert(baris.map(function (t, i) { return { subjek: subjekKunci(k), tajuk: t, urutan: mula + i }; }));
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet(); toast(baris.length + ' Bab disimpan.'); route();
  }

  /* PBD: satu Bab */
  // Versi 43: halaman Bab (TP Bab, diberi guru) atau subtopik (subId; TP panduan) + mod Eviden.
  async function renderPbdItem(kelasId, itemId, subId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    var hash = location.hash;
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'PBD', '#/modul/assessment/' + k.id + '/pbd') + '<p class="sub">Memuatkan…</p></div>';
    // Versi 44: eviden & TP hanya pada subtopik. Halaman Bab = senarai subtopik + ringkasan setiap subtopik.
    // Versi 62 (permintaan cikgu): fungsi Eviden dibuang — tiada lagi bacaan jadual eviden.
    // Versi 87: TP subtopik dimuat HANYA untuk subtopik Bab ini, dan berhalaman (had 1000 baris Supabase) —
    // sebelum ini semua TP kelas dimuat sekali, jadi petak jadi kosong bila lebih 1000 baris.
    var qEv = subId ? { data: [], error: null } : (async function () {
      var sr = await sb.from('pbd_sub').select('id').eq('item_id', itemId);
      if (sr.error) return sr;
      var ids = (sr.data || []).map(function (x) { return x.id; }), semua = [];
      if (!ids.length) return { data: [], error: null };
      for (var dari = 0; ; dari += 1000) {
        var tr = await sb.from('pbd_tp_sub').select('sub_id,murid_id,tp').eq('kelas_id', k.id).in('sub_id', ids)
          .order('sub_id').order('murid_id').range(dari, dari + 999);
        if (tr.error) return tr;
        semua = semua.concat(tr.data || []);
        if (!tr.data || tr.data.length < 1000) break;
      }
      return { data: semua, error: null };
    })();
    var res = await Promise.all([
      sb.from('pbd_item').select('id,tajuk,subjek').eq('id', itemId).maybeSingle(),
      subId ? sb.from('pbd_tp_sub').select('murid_id,tp').eq('sub_id', subId).eq('kelas_id', k.id)
            : sb.from('pbd_tp').select('murid_id,tp').eq('item_id', itemId).eq('kelas_id', k.id),
      sb.from('pbd_sub').select('id,tajuk,urutan').eq('item_id', itemId).order('urutan'),
      qEv
    ]);
    res.forEach(function (x) { if (x.error) throw x.error; });
    if (location.hash !== hash) return;
    if (!res[0].data || res[0].data.subjek !== subjekKunci(k)) { toast('Bab tidak dijumpai.'); return go('#/modul/assessment/' + k.id + '/pbd'); }
    var subs = res[2].data || [], sub = subId ? subs.filter(function (x) { return x.id === subId; })[0] : null;
    if (subId && !sub) { toast('Subtopik tidak dijumpai.'); return go('#/pbd/' + k.id + '/' + itemId); }
    var rows = {}, ev = {};
    (res[1].data || []).forEach(function (x) { rows[x.murid_id] = x.tp; });
    var statSub = {}, sel = {};
    if (subId) (res[3].data || []).forEach(function (x) { ev[x.murid_id] = (ev[x.murid_id] || 0) + 1; });
    else (res[3].data || []).forEach(function (x) { (sel[x.sub_id] = sel[x.sub_id] || {})[x.murid_id] = x.tp; });
    var lama = S.pbd && S.pbd.item && S.pbd.item.id === itemId ? S.pbd : null;
    S.pbd = { kelasId: k.id, item: res[0].data, sub: sub || null, subs: subs, rows: rows, ev: ev, statSub: statSub, sel: sel,
              pilih: Math.min((S.pbd && S.pbd.pilih) || 3, bilTp(k.id)), mod: lama ? lama.mod : 'tp' };
    lukisPbd();
  }

  // Versi 45 (permintaan cikgu): halaman Bab = SATU JADUAL — murid (baris, kiri melekat) × subtopik (lajur)
  // + lajur TP Bab (dikira). Pilih TP di atas, tekan petak untuk isi; "Semua kosong → TPx" isi semua petak kosong.
  function tpBabTempatan(muridId) { // sama dengan pangkalan data: purata dibundar
    var p = S.pbd, jum = 0, n = 0;
    p.subs.forEach(function (x) { var t = p.sel[x.id] && p.sel[x.id][muridId]; if (t) { jum += t; n++; } });
    return n ? Math.round(jum / n) : null;
  }
  function lukisBab() {
    var p = S.pbd, k = cariKelas(p.kelasId), murid = muridKelas(k.id), bil = bilTp(k.id);
    var kosong = 0, isi = 0, jumBab = 0, nBab = 0;
    murid.forEach(function (m) {
      p.subs.forEach(function (x) { if (p.sel[x.id] && p.sel[x.id][m.id]) isi++; else kosong++; });
      var tb = tpBabTempatan(m.id); if (tb) { jumBab += tb; nBab++; }
    });
    var sx = window.scrollX, jadualLama = $app.querySelector('.pbd-jadual'), kiri = jadualLama ? jadualLama.scrollLeft : 0, y = window.scrollY;
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'PBD', '#/modul/assessment/' + k.id + '/pbd') +
      '<div class="card between" style="padding:12px 14px;gap:8px"><div class="grow" style="min-width:0"><b style="display:block;font-size:16px">' + esc(p.item.tajuk) + '</b>' +
        '<span class="sub">TP Bab: ' + (nBab ? nBab + '/' + murid.length + ' murid · purata TP ' + nomb(jumBab / nBab) : 'belum ada') + '</span></div>' +
        '<button class="icon-sm" data-act="pbd-ubah" aria-label="Ubah tajuk Bab">' + I.edit + '</button><button class="icon-sm" data-act="pbd-padam" aria-label="Padam Bab" style="color:var(--danger)">' + I.trash + '</button></div>' +
      (p.subs.length && murid.length
        ? '<div class="tp-pilih" role="group" aria-label="Pilih TP" style="--bil:' + bil + '">' + senaraiTp(k.id).map(function (t) {
            var w = warnaTp(t, k.id);
            return '<button class="tp-btn" data-act="tp-pilih" data-tp="' + t + '" aria-pressed="' + (p.pilih === t) + '" style="background:' + w[0] + ';color:' + w[1] + '"><b>TP' + t + '</b></button>';
          }).join('') + '</div>' +
          '<div class="pbd-jadual"><table><thead><tr><th class="nm">Murid</th>' +
            // Versi 48 (permintaan cikgu): butang "Semua TPx" di atas setiap lajur subtopik — isi petak KOSONG lajur itu sahaja,
            // supaya TP yang sudah dilaras satu-satu tidak ditimpa. Lajur penuh → butang ✓ pudar (tidak boleh ditekan).
            p.subs.map(function (x) {
              var kos = murid.filter(function (m) { return !(p.sel[x.id] && p.sel[x.id][m.id]); }).length, w = warnaTp(p.pilih, k.id);
              return '<th title="' + esc(x.tajuk) + '">' +
                (kos ? '<button class="lajur-semua" data-act="tp-semua-lajur" data-id="' + x.id + '" style="background:' + w[0] + ';color:' + w[1] + '" aria-label="' + esc('Semua kosong dalam ' + x.tajuk + ' → TP' + p.pilih + ' (' + kos + ' murid)') + '">Semua<b>TP' + p.pilih + '</b></button>'
                     : '<span class="lajur-semua penuh" aria-label="Semua murid sudah ada TP">✓</span>') +
                '<span class="kod">' + esc(kodSub(x.tajuk)) + '</span></th>';
            }).join('') +
            '<th class="bab">Purata TP</th></tr></thead><tbody>' +
            murid.map(function (m, i) {
              var tb = tpBabTempatan(m.id), wb = tb ? warnaTp(tb, k.id) : null;
              return '<tr><th class="nm"><i class="ax-no">' + (m.no || i + 1) + '</i>' + esc(namaGrid(m.nama)) + '</th>' +
                p.subs.map(function (x) {
                  var t = p.sel[x.id] && p.sel[x.id][m.id], w = t ? warnaTp(t, k.id) : null;
                  return '<td><button data-pbd-sel="' + x.id + '|' + m.id + '" aria-label="' + esc(m.nama + ', ' + x.tajuk + (t ? ', TP' + t : ', kosong')) + '"' + (t ? ' style="background:' + w[0] + ';color:' + w[1] + '"' : '') + '>' + (t || '·') + '</button></td>';
                }).join('') +
                '<td class="bab">' + (tb ? '<span style="background:' + wb[0] + ';color:' + wb[1] + '">' + tb + '</span>' : '–') + '</td></tr>';
            }).join('') +
          '</tbody></table></div>'
        : '<div class="card empty"><p class="sub">' + (p.subs.length ? 'Belum ada murid dalam kelas ini.' : 'Belum ada subtopik. Tekan <b>+ Subtopik</b> dan tampal senarai subtopik (satu baris setiap subtopik). Jadual TP akan muncul di sini.') + '</p></div>') +
      '<div class="row" style="gap:10px"><button class="btn secondary grow" data-act="pbd-sub-tambah">+ Subtopik</button>' + (p.subs.length ? '<button class="btn ghost grow" data-act="pbd-sub-urus">' + I.edit + ' Ubah / padam</button>' : '') + '</div>' +
    '</div>';
    var jb = $app.querySelector('.pbd-jadual'); if (jb && kiri) jb.scrollLeft = kiri;
    if (jadualLama) window.scrollTo(sx, y);
  }
  // Tajuk lajur pendek: "1.1 Fungsi" → "1.1"; jika tiada nombor, 8 aksara pertama.
  function kodSub(t) { var m = /^\s*(\d+(?:\.\d+)+)/.exec(t || ''); return m ? m[1] : String(t || '').slice(0, 8); }
  async function simpanSel(senarai) { // senarai: [[subId, muridId, tp|null], …]
    var p = S.pbd, lama = JSON.parse(JSON.stringify(p.sel));
    senarai.forEach(function (x) { var c = p.sel[x[0]] = p.sel[x[0]] || {}; if (x[2]) c[x[1]] = x[2]; else delete c[x[1]]; });
    lukisBab();
    var naik = senarai.filter(function (x) { return x[2]; }), buang = senarai.filter(function (x) { return !x[2]; }), e = null;
    for (var i = 0; i < naik.length && !e; i += 300) {
      var r = await sb.from('pbd_tp_sub').upsert(naik.slice(i, i + 300).map(function (x) { return { sub_id: x[0], murid_id: x[1], kelas_id: p.kelasId, tp: x[2] }; }), { onConflict: 'sub_id,murid_id' });
      e = r.error;
    }
    for (var j = 0; j < buang.length && !e; j++) {
      var r2 = await sb.from('pbd_tp_sub').delete().eq('sub_id', buang[j][0]).eq('murid_id', buang[j][1]);
      e = r2.error;
    }
    if (S.pbd !== p) return;
    if (e) { p.sel = lama; lukisBab(); toast('Tidak disimpan: ' + errMsg(e)); }
    else tandaDisimpan();
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-pbd-sel]');
    if (!el || !S.pbd || S.pbd.sub) return;
    var a = el.dataset.pbdSel.split('|'), kini = S.pbd.sel[a[0]] && S.pbd.sel[a[0]][a[1]];
    simpanSel([[a[0], a[1], kini === S.pbd.pilih ? null : S.pbd.pilih]]);
  });

  function lukisPbd() {
    if (!S.pbd.sub) return lukisBab();
    var p = S.pbd, k = cariKelas(p.kelasId), murid = muridKelas(k.id), ev = p.ev || {};
    var kira = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }, kosong = 0, jum = 0, n = 0;
    murid.forEach(function (m) { var t = p.rows[m.id]; if (t) { kira[t]++; jum += t; n++; } else kosong++; });
    var mEv = false; // versi 62: tiada mod Eviden
    var balik = '#/pbd/' + k.id + '/' + p.item.id;
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'PBD', balik) +
      '<div class="card between" style="padding:12px 14px;gap:8px"><div class="grow" style="min-width:0"><span class="sub" style="display:block">' + esc(p.item.tajuk) + '&nbsp;›</span><b style="display:block;font-size:16px">' + esc(p.sub.tajuk) + '</b><span class="sub">TP subtopik · ' + (n ? n + '/' + murid.length + ' ditanda · purata TP ' + nomb(jum / n) : 'belum ditanda') + '</span></div>' +
            '<button class="icon-sm" data-act="pbd-sub-ubah" aria-label="Ubah atau padam subtopik">' + I.edit + '</button></div>' +
      (mEv ? '' : '<div class="tp-pilih" role="group" aria-label="Pilih TP" style="--bil:' + bilTp(k.id) + '">' + senaraiTp(k.id).map(function (t) {
        var w = warnaTp(t, k.id), on = p.pilih === t;
        return '<button class="tp-btn" data-act="tp-pilih" data-tp="' + t + '" aria-pressed="' + on + '" style="background:' + w[0] + ';color:' + w[1] + '"><b>TP' + t + '</b><span>' + kira[t] + '</span></button>';
      }).join('') + '</div>' +
      (kosong && murid.length ? '<button class="btn block" data-act="tp-semua">' + I.check + ' Semua ' + (n ? 'baki ' : '') + '→ TP' + p.pilih + ' <span style="opacity:.8;font-weight:600">(' + kosong + ' murid)</span></button>' : '')) +
      (murid.length
        ? '<p class="sub" style="margin:0">' + (mEv ? 'Tekan nama murid untuk tambah atau lihat eviden (gambar / nota) bagi subtopik ini.' : 'Pilih TP di atas, kemudian tekan nama murid. Tekan sekali lagi dengan TP yang sama untuk padam.') + '</p>' +
          '<div class="ax-grid">' + murid.map(function (m, i) {
            // Versi 31: kotak kekal putih; hanya label TP berwarna (mudah nampak siapa TP rendah).
            var t = p.rows[m.id], w = t ? warnaTp(t, k.id) : null;
            return '<button class="ax-kad' + (t ? ' ada-tp' : '') + '" data-pbd-murid="' + m.id + '" aria-label="' + esc(m.nama) + (t ? ', TP' + t : ', belum ditanda') + '">' +
              '<span class="ax-nama"><i class="ax-no">' + (m.no || i + 1) + '</i><wbr>' + esc(namaGrid(m.nama)) + '</span>' +
              (t ? '<span class="tp-cip" style="background:' + w[0] + ';color:' + w[1] + '">TP' + t + '</span>' : '<span class="ax-st"></span>') +
              '</button>';
          }).join('') + '</div>'
        : '<div class="card empty"><p class="sub">Belum ada murid dalam kelas ini.</p></div>') +
    '</div>';
  }

  async function simpanTp(pasangan) {
    var p = S.pbd, sebelum = Object.assign({}, p.rows);
    var buang = pasangan.filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; });
    var simpan = pasangan.filter(function (x) { return x[1]; });
    pasangan.forEach(function (x) { if (x[1]) p.rows[x[0]] = x[1]; else delete p.rows[x[0]]; });
    lukisPbd();
    var jd = p.sub ? 'pbd_tp_sub' : 'pbd_tp', kunci = p.sub ? 'sub_id' : 'item_id', idInduk = p.sub ? p.sub.id : p.item.id;
    var r1 = simpan.length ? await sb.from(jd).upsert(simpan.map(function (x) { var o = { murid_id: x[0], kelas_id: p.kelasId, tp: x[1] }; o[kunci] = idInduk; return o; }), { onConflict: kunci + ',murid_id' }) : { error: null };
    var r2 = buang.length ? await sb.from(jd).delete().eq(kunci, idInduk).in('murid_id', buang) : { error: null };
    var e = r1.error || r2.error;
    if (e) { p.rows = sebelum; lukisPbd(); toast('Tidak disimpan: ' + errMsg(e)); }
    else tandaDisimpan();
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-pbd-murid]');
    if (!el || !S.pbd) return;
    var id = el.dataset.pbdMurid, kini = S.pbd.rows[id];

    simpanTp([[id, kini === S.pbd.pilih ? null : S.pbd.pilih]]);
  });

  function sheetUbahBab() {
    var it = S.pbd.item;
    openSheet('<h2>Ubah tajuk Bab</h2><form class="stack" style="gap:14px" data-form="pbd-ubah" novalidate><label class="field"><span>Tajuk</span><input class="input" name="tajuk" maxlength="150" value="' + esc(it.tajuk) + '" required></label><p class="sub" style="margin:0">Perubahan ini berlaku untuk semua kelas ' + esc(cariKelas(S.pbd.kelasId).subjek || '') + ' anda.</p><p class="error" data-err></p><button class="btn block" type="submit">Simpan</button></form>', { label: 'Ubah tajuk Bab', focus: 'input[name=tajuk]' });
  }
  async function padamBab() {
    var p = S.pbd, k = cariKelas(p.kelasId);
    if (!confirm('Padam Bab "' + p.item.tajuk + '"?\nBab ini akan hilang daripada SEMUA kelas ' + (k.subjek || '') + ' anda, bersama semua TP murid untuk Bab ini. Tidak boleh dikembalikan.')) return;
    var r = await sb.from('pbd_item').delete().eq('id', p.item.id);
    if (r.error) { toast(errMsg(r.error)); return; }
    toast('Bab dipadam.'); go('#/modul/assessment/' + k.id + '/pbd');
  }

  /* ---------- Subtopik (versi 43) ---------- */
  function sheetTulisSub() {
    var p = S.pbd;
    openSheet('<h2>Subtopik · ' + esc(p.item.tajuk) + '</h2>' +
      '<form class="stack" style="gap:14px" data-form="pbd-sub-tulis" novalidate>' +
        '<label class="field"><span>Satu subtopik setiap baris (boleh tampal dari DSKP)</span><textarea class="input" name="senarai" placeholder="1.1 Fungsi&#10;1.2 Persamaan Kuadratik&#10;1.3 Graf"></textarea></label>' +
        '<p class="sub" style="margin:0">Subtopik dikongsi semua kelas ' + esc(cariKelas(p.kelasId).subjek || '') + ' anda, sama seperti Bab.</p>' +
        '<p class="error" data-err></p><button class="btn block" type="submit">Simpan</button></form>', { label: 'Tambah subtopik', focus: 'textarea' });
  }
  async function simpanSub(form) {
    var p = S.pbd, err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var baris = form.senarai.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!baris.length) { err.textContent = 'Tulis sekurang-kurangnya satu subtopik.'; return; }
    if (baris.some(function (x) { return x.length > 150; })) { err.textContent = 'Setiap subtopik maksimum 150 aksara.'; return; }
    var mula = p.subs.reduce(function (m, x) { return Math.max(m, x.urutan || 0); }, 0) + 1;
    btn.disabled = true;
    var r = await sb.from('pbd_sub').insert(baris.map(function (t, i) { return { item_id: p.item.id, tajuk: t, urutan: mula + i }; }));
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet(); toast(baris.length + ' subtopik disimpan.'); route();
  }
  // Versi 95 (permintaan cikgu): Ubah / padam subtopik dari halaman Bab — senarai, tekan pensel (ubah tajuk) atau tong (padam).
  function sheetUrusSub() {
    var p = S.pbd;
    openSheet('<div class="between"><h2>Ubah / padam subtopik</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p class="sub" style="margin:0">' + esc(p.item.tajuk) + '</p>' +
      '<div class="sheet-scroll stack" style="gap:6px">' + p.subs.map(function (x) {
        return '<div class="row" style="gap:6px;align-items:center"><span class="grow" style="font-weight:600;min-width:0;overflow-wrap:anywhere">' + esc(x.tajuk) + '</span>' +
          '<button class="icon-sm" data-act="pbd-sub-ubah" data-id="' + x.id + '" aria-label="Ubah ' + esc(x.tajuk) + '">' + I.edit + '</button>' +
          '<button class="icon-sm" data-act="pbd-sub-padam" data-id="' + x.id + '" aria-label="Padam ' + esc(x.tajuk) + '">' + I.trash + '</button></div>';
      }).join('') + '</div>', { label: 'Urus subtopik', tall: true });
  }
  function sheetUbahSub(id) {
    var x = S.pbd.subs.filter(function (y) { return y.id === id; })[0] || S.pbd.sub;
    if (!x) return;
    openSheet('<h2>Ubah subtopik</h2><form class="stack" style="gap:14px" data-form="pbd-sub-ubah" data-id="' + x.id + '" novalidate>' +
      '<label class="field"><span>Tajuk</span><input class="input" name="tajuk" maxlength="150" value="' + esc(x.tajuk) + '" required></label>' +
      '<p class="error" data-err></p><button class="btn block" type="submit">Simpan tajuk</button></form>', { label: 'Ubah subtopik' });
  }
  async function simpanUbahSub(form) {
    var err = form.querySelector('[data-err]'), t = form.tajuk.value.trim(), id = form.dataset.id;
    if (!t) { err.textContent = 'Tajuk tidak boleh kosong.'; return; }
    var r = await sb.from('pbd_sub').update({ tajuk: t }).eq('id', id);
    if (r.error) { err.textContent = errMsg(r.error); return; }
    S.pbd.subs.forEach(function (y) { if (y.id === id) y.tajuk = t; });
    if (S.pbd.sub && S.pbd.sub.id === id) S.pbd.sub.tajuk = t;
    closeSheet(); lukisPbd(); tandaDisimpan();
  }
  async function padamSub(id) {
    var p = S.pbd, x = p.subs.filter(function (y) { return y.id === id; })[0];
    if (!x) return;
    if (!confirm('Padam subtopik "' + x.tajuk + '"?\nSemua TP subtopik ini (semua kelas subjek ini) dan tanda "sudah diajar" di Pengajaran akan hilang dan tidak boleh dikembalikan. TP Bab dikira semula.')) return;
    var r = await sb.from('pbd_sub').delete().eq('id', id);
    if (r.error) { toast(errMsg(r.error)); return; }
    closeSheet(); toast('Subtopik dipadam.');
    if (p.sub && p.sub.id === id) go('#/pbd/' + p.kelasId + '/' + p.item.id); else route();
  }

  // Versi 95: kod Eviden dibuang sepenuhnya (jadual & storan eviden dipadam daripada pangkalan data).

  /* Kuiz / peperiksaan */
  function sheetPenilaian(kelasId, jenis, p) {
    openSheet('<h2>' + (p ? 'Ubah ' + JENIS[p.jenis].toLowerCase() : JENIS[jenis] + ' baharu') + '</h2>' +
      '<form class="stack" style="gap:14px" data-form="penilaian" data-kelas="' + kelasId + '" data-jenis="' + (p ? p.jenis : jenis) + '"' + (p ? ' data-id="' + p.id + '"' : '') + ' novalidate>' +
        '<label class="field"><span>Tajuk</span><input class="input" name="tajuk" maxlength="120" placeholder="' + (jenis === 'kuiz' || (p && p.jenis === 'kuiz') ? 'cth. Kuiz Bab 2' : 'cth. Ujian Pertengahan Tahun') + '" value="' + (p ? esc(p.tajuk) : '') + '" required></label>' +
        '<label class="field"><span>Markah penuh</span><input class="input" name="penuh" type="number" inputmode="decimal" min="1" max="1000" step="0.5" value="' + (p ? nomb(p.markah_penuh) : 100) + '" required></label>' +
        '<p class="error" data-err></p><button class="btn block" type="submit">' + (p ? 'Simpan' : 'Cipta') + '</button></form>',
      { label: 'Penilaian', focus: 'input[name=tajuk]' });
  }

  async function simpanPenilaian(form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var tajuk = form.tajuk.value.trim(), penuh = parseFloat(form.penuh.value);
    if (!tajuk) { err.textContent = 'Tajuk tidak boleh kosong.'; return; }
    if (!(penuh > 0 && penuh <= 1000)) { err.textContent = 'Markah penuh mesti antara 1 dan 1000.'; return; }
    var id = form.dataset.id;
    if (id && S.nilai) {
      var tinggi = Object.keys(S.nilai.rows).reduce(function (m, k) { return Math.max(m, S.nilai.rows[k]); }, 0);
      if (tinggi > penuh) { err.textContent = 'Ada markah murid (' + nomb(tinggi) + ') lebih tinggi daripada markah penuh baharu.'; return; }
    }
    btn.disabled = true;
    var r = id
      ? await sb.from('penilaian').update({ tajuk: tajuk, markah_penuh: penuh }).eq('id', id)
      : await sb.from('penilaian').insert({ kelas_id: form.dataset.kelas, jenis: form.dataset.jenis, tajuk: tajuk, markah_penuh: penuh, tarikh: hariIni() }).select('id').single();
    btn.disabled = false;
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet();
    if (id) { S.nilai.p.tajuk = tajuk; S.nilai.p.markah_penuh = penuh; lukisPenilaian(); toast('Dikemas kini.'); }
    else go('#/nilai/' + form.dataset.kelas + '/' + r.data.id);
  }

  async function renderPenilaian(kelasId, id) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    var hash = location.hash;
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', 'Penilaian', '#/modul/assessment/' + k.id) + '<p class="sub">Memuatkan…</p></div>';
    var res = await Promise.all([
      sb.from('penilaian').select('id,kelas_id,jenis,tajuk,markah_penuh,tarikh').eq('id', id).maybeSingle(),
      sb.from('markah').select('murid_id,markah').eq('penilaian_id', id)
    ]);
    if (res[0].error) throw res[0].error;
    if (res[1].error) throw res[1].error;
    if (location.hash !== hash) return;
    if (!res[0].data || res[0].data.kelas_id !== k.id) { toast('Tidak dijumpai.'); return go('#/modul/assessment/' + k.id); }
    var rows = {};
    (res[1].data || []).forEach(function (x) { rows[x.murid_id] = Number(x.markah); });
    await muatGred();
    S.nilai = { kelasId: k.id, p: res[0].data, rows: rows };
    lukisPenilaian();
  }

  /* Gred huruf: julat ditetapkan guru sendiri, disimpan dalam tetapan_guru.gred */
  async function muatGred(paksa) {
    if (S.gred !== undefined && !paksa) return S.gred;
    var r = await sb.from('tetapan_guru').select('gred').maybeSingle();
    if (r.error) { S.gred = null; return null; }
    S.gred = (r.data && r.data.gred) || null;
    return S.gred;
  }
  function gredUntuk(peratus) {
    if (!S.gred || peratus == null || isNaN(peratus)) return '';
    var g = S.gred.slice().sort(function (a, b) { return b.min - a.min; });
    for (var i = 0; i < g.length; i++) if (peratus >= g[i].min) return g[i].g;
    return '';
  }
  function ringkasGred() {
    return S.gred ? S.gred.slice().sort(function (a, b) { return b.min - a.min; }).map(function (x) { return esc(x.g) + ' ≥' + x.min + '%'; }).join(' · ') : '';
  }
  function sheetGred() {
    var g = (S.gred || []).slice().sort(function (a, b) { return b.min - a.min; });
    var baris = '';
    for (var i = 0; i < 12; i++) {
      var x = g[i] || {};
      baris += '<div class="gred-row"><input class="input" name="g' + i + '" maxlength="4" placeholder="' + (i === 0 ? 'cth. A' : '') + '" value="' + esc(x.g || '') + '" aria-label="Gred ' + (i + 1) + '"><span class="sub">jika ≥</span><input class="input" name="m' + i + '" type="number" inputmode="numeric" min="0" max="100" placeholder="' + (i === 0 ? '80' : '') + '" value="' + (x.min != null ? x.min : '') + '" aria-label="Peratus minimum gred ' + (i + 1) + '"><span class="sub">%</span></div>';
    }
    openSheet('<h2>Gred huruf</h2><p class="sub" style="margin:0">Tetapkan sendiri ikut panduan sekolah anda. Gred terendah mesti bermula dari 0%. Terpakai untuk semua kuiz dan peperiksaan anda.</p>' +
      // Versi 52: baris gred dalam kotak yang boleh diskrol; butang Simpan sentiasa kelihatan di bawah (dahulu terkeluar skrin laptop).
      '<form data-form="gred" novalidate style="display:flex;flex-direction:column;gap:10px;flex:1;min-height:0">' +
        '<div class="sheet-scroll" style="gap:8px;padding:2px">' + baris + '</div>' +
        '<p class="error" data-err style="margin:0"></p><button class="btn block" type="submit">Simpan</button><button class="btn ghost block" type="button" data-act="gred-kosong">Tidak guna gred</button></form>',
      { label: 'Gred huruf', tall: true });
  }
  async function simpanGred(form, kosong) {
    // Versi 51: ralat juga dipapar sebagai toast — dahulu hanya teks merah di bawah 8 baris, mudah terlepas pandang.
    var errEl = form.querySelector('[data-err]'), err = { set textContent(t) { errEl.textContent = t; toast(t); } }, g = [];
    errEl.textContent = '';
    if (!kosong) {
      for (var i = 0; i < 12; i++) {
        var a = form['g' + i].value.trim(), m = form['m' + i].value.trim();
        if (!a && !m) continue;
        if (!a || m === '') { err.textContent = 'Baris ' + (i + 1) + ': isi kedua-dua gred dan peratus.'; return; }
        var n = Number(m);
        if (!(n >= 0 && n <= 100) || Math.round(n) !== n) { err.textContent = 'Baris ' + (i + 1) + ': peratus mesti nombor bulat 0 hingga 100.'; return; }
        if (g.some(function (x) { return x.min === n; })) { err.textContent = 'Peratus ' + n + '% berulang.'; return; }
        g.push({ g: a, min: n });
      }
      if (!g.length) { err.textContent = 'Isi sekurang-kurangnya satu gred, atau tekan "Tidak guna gred".'; return; }
      if (!g.some(function (x) { return x.min === 0; })) { err.textContent = 'Gred terendah mesti bermula dari 0%.'; return; }
    }
    var r = await sb.from('tetapan_guru').upsert({ guru_id: S.session.user.id, gred: kosong ? null : g }, { onConflict: 'guru_id' });
    if (r.error) { err.textContent = errMsg(r.error); return; }
    S.gred = kosong ? null : g;
    closeSheet(); toast(kosong ? 'Gred tidak digunakan.' : 'Gred disimpan.'); route();
  }

  function statNilai() {
    var n = S.nilai, murid = muridKelas(n.kelasId);
    var v = murid.map(function (m) { return n.rows[m.id]; }).filter(function (x) { return x !== undefined; });
    if (!v.length) return 'Belum ada markah';
    var jum = v.reduce(function (a, b) { return a + b; }, 0), pen = Number(n.p.markah_penuh);
    var t = v.length + '/' + murid.length + ' dimasuk · purata <b>' + nomb(jum / v.length) + '</b> (' + Math.round(jum / v.length / pen * 100) + '%) · tertinggi ' + nomb(Math.max.apply(null, v)) + ' · terendah ' + nomb(Math.min.apply(null, v));
    if (S.gred) {
      var kira = {};
      v.forEach(function (x) { var g = gredUntuk(x / pen * 100); kira[g] = (kira[g] || 0) + 1; });
      t += '<br>Gred: ' + S.gred.slice().sort(function (a, b) { return b.min - a.min; }).map(function (x) { return '<b>' + esc(x.g) + '</b> ' + (kira[x.g] || 0); }).join(' · ');
    }
    return t;
  }

  function lukisPenilaian() {
    var n = S.nilai, k = cariKelas(n.kelasId), murid = muridKelas(k.id), pen = Number(n.p.markah_penuh);
    $app.innerHTML = '<div class="page">' + kepalaModul(k, 'assessment', JENIS[n.p.jenis], '#/modul/assessment/' + k.id + '/' + n.p.jenis) +
      '<div class="card between" style="padding:12px 14px;gap:8px"><div class="grow" style="min-width:0"><b style="display:block;font-size:16px">' + esc(n.p.tajuk) + '</b><span class="sub">' + esc(labelTarikh(n.p.tarikh, true)) + ' · markah penuh ' + nomb(pen) + '</span></div>' +
        '<button class="icon-sm" data-act="nilai-ubah" aria-label="Ubah">' + I.edit + '</button><button class="icon-sm" data-act="nilai-padam" aria-label="Padam" style="color:var(--danger)">' + I.trash + '</button></div>' +
      '<div class="card" style="padding:12px 14px"><span class="sub" data-nilai-stat>' + statNilai() + '</span></div>' +
      (murid.length ? '<p class="sub" style="margin:0">Taip markah, tekan <b>Next / Enter</b> untuk ke murid seterusnya. Kosongkan untuk padam.</p>' +
        '<div class="card list-card">' + murid.map(function (m, i) {
          var v = n.rows[m.id];
          return '<label class="list-item markah-row"><span class="grow" style="font-size:14px;font-weight:600">' + (m.no || i + 1) + '. ' + esc(m.nama) + '</span>' +
            '<input class="input markah-in" data-markah-murid="' + m.id + '" type="number" inputmode="decimal" enterkeyhint="next" min="0" max="' + pen + '" step="0.5" value="' + (v !== undefined ? nomb(v) : '') + '" aria-label="Markah ' + esc(m.nama) + '"><span class="sub" style="width:40px">/' + nomb(pen) + '</span>' +
            (S.gred ? '<b class="gred-chip" data-gred-murid="' + m.id + '">' + esc(v !== undefined ? gredUntuk(v / pen * 100) : '') + '</b>' : '') + '</label>';
        }).join('') + '</div>'
      : '<div class="card empty"><p class="sub">Belum ada murid dalam kelas ini.</p></div>') +
    '</div>';
  }

  async function simpanMarkah(input) {
    var n = S.nilai, id = input.dataset.markahMurid, pen = Number(n.p.markah_penuh);
    var raw = input.value.trim(), lama = n.rows[id];
    if (raw === '') {
      if (lama === undefined) return;
      delete n.rows[id];
      var rd = await sb.from('markah').delete().eq('penilaian_id', n.p.id).eq('murid_id', id);
      if (rd.error) { n.rows[id] = lama; input.value = nomb(lama); toast('Tidak dipadam: ' + errMsg(rd.error)); }
    } else {
      var v = parseFloat(raw.replace(',', '.'));
      if (isNaN(v) || v < 0 || v > pen) { input.classList.add('salah'); toast('Markah mesti antara 0 dan ' + nomb(pen) + '.'); return; }
      input.classList.remove('salah');
      if (lama === v) return;
      n.rows[id] = v;
      var r = await sb.from('markah').upsert({ penilaian_id: n.p.id, murid_id: id, markah: v }, { onConflict: 'penilaian_id,murid_id' });
      if (r.error) { if (lama === undefined) delete n.rows[id]; else n.rows[id] = lama; input.value = lama === undefined ? '' : nomb(lama); toast('Tidak disimpan: ' + errMsg(r.error)); }
      else { input.classList.add('ok'); tandaDisimpan(); setTimeout(function () { input.classList.remove('ok'); }, 900); }
    }
    var st = $app.querySelector('[data-nilai-stat]'); if (st) st.innerHTML = statNilai();
    var gc = $app.querySelector('[data-gred-murid="' + id + '"]'); if (gc) gc.textContent = n.rows[id] !== undefined ? gredUntuk(n.rows[id] / pen * 100) : '';
  }
  document.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('[data-markah-murid]')) simpanMarkah(e.target); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('[data-markah-murid]')) return;
    e.preventDefault();
    var all = Array.prototype.slice.call($app.querySelectorAll('[data-markah-murid]')), i = all.indexOf(e.target);
    if (all[i + 1]) { all[i + 1].focus(); all[i + 1].select(); } else e.target.blur();
  });

  async function padamPenilaian() {
    var n = S.nilai;
    if (!confirm('Padam ' + JENIS[n.p.jenis].toLowerCase() + ' "' + n.p.tajuk + '"?\nSemua markah murid untuknya akan hilang dan tidak boleh dikembalikan.')) return;
    var r = await sb.from('penilaian').delete().eq('id', n.p.id);
    if (r.error) { toast(errMsg(r.error)); return; }
    toast('Dipadam.'); go('#/modul/assessment/' + n.kelasId + '/' + n.p.jenis);
  }

  /* ---------- Analisis ---------- */
  var TEMPOH = { '30': '30 hari', tahun: 'Tahun ini', semua: 'Semua' };
  function dariTempoh(t) {
    if (t === 'semua') return null;
    if (t === 'tahun') return new Date().getFullYear() + '-01-01';
    return tambahHari(hariIni(), -30);
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : null; }
  var HAD_ASAL = { had_hadir: 80, had_kr: 2, had_tp: 3, had_markah: 40 };

  async function muatAnalisis(k, tempoh) {
    var dari = dariTempoh(tempoh);
    var res = await Promise.all([
      sb.rpc('analisis_murid', { p_kelas: k.id, p_dari: dari }),
      sb.rpc('ringkasan_kehadiran', { p_kelas: k.id, p_had: 400 }),
      sb.rpc('ringkasan_tugasan', { p_kelas: k.id, p_had: 300, p_jenis: 'kr' }),
      sb.rpc('taburan_pbd', { p_kelas: k.id }),
      sb.rpc('ringkasan_penilaian', { p_kelas: k.id, p_jenis: 'kuiz' }),
      sb.rpc('ringkasan_penilaian', { p_kelas: k.id, p_jenis: 'peperiksaan' }),
      sb.from('tetapan_guru').select('had_hadir,had_kr,had_tp,had_markah,gred').maybeSingle()
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    S.gred = (res[6].data && res[6].data.gred) || null;
    function lepas(x) { return !dari || x.tarikh >= dari; }
    var nilai = (res[4].data || []).map(function (p) { p.jenis = 'kuiz'; return p; })
      .concat((res[5].data || []).map(function (p) { p.jenis = 'peperiksaan'; return p; }))
      .filter(lepas).sort(function (a, b) { return a.tarikh < b.tarikh ? 1 : -1; });
    return {
      kelasId: k.id, tempoh: tempoh, dari: dari,
      murid: res[0].data || [],
      hadir: (res[1].data || []).filter(lepas),
      tugasan: (res[2].data || []).filter(lepas),
      pbd: res[3].data || [],
      nilai: nilai,
      had: Object.assign({}, HAD_ASAL, res[6].data || {})
    };
  }

  function sebabPerhatian(x, had) {
    var r = [], ph = pct(x.hadir_ya, x.hadir_jum);
    if (x.hadir_jum && ph < had.had_hadir) r.push('Hadir ' + ph + '%');
    if (x.kr_tak >= had.had_kr) r.push(x.kr_tak + ' Homework tak siap');
    if (x.tp_bil && Number(x.tp_purata) < Number(had.had_tp)) r.push('TP purata ' + nomb(x.tp_purata));
    if (x.mk_bil && Number(x.mk_pct) < had.had_markah) r.push('Markah ' + Math.round(x.mk_pct) + '%');
    return r;
  }

  function ringkasKelas(an) {
    var hy = 0, hj = 0, ks = 0, kj = 0, tp = [], mk = [];
    an.murid.forEach(function (x) {
      hy += x.hadir_ya; hj += x.hadir_jum; ks += x.kr_siap; kj += x.kr_jum;
      if (x.tp_bil) tp.push(Number(x.tp_purata));
      if (x.mk_bil) mk.push(Number(x.mk_pct));
    });
    function avg(a) { return a.length ? a.reduce(function (p, c) { return p + c; }, 0) / a.length : null; }
    return { hadir: pct(hy, hj), kr: pct(ks, kj), tp: avg(tp), mk: avg(mk) };
  }

  async function renderAnalisis(kelasId, tempoh) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    tempoh = TEMPOH[tempoh] ? tempoh : '30';
    var hash = location.hash;
    var tabs = '<div class="seg">' + Object.keys(TEMPOH).map(function (t) {
      return '<button data-act="an-tempoh" data-id="' + k.id + '" data-t="' + t + '" aria-pressed="' + (t === tempoh) + '">' + TEMPOH[t] + '</button>';
    }).join('') + '</div>';
    var kepala = kepalaModul(k, 'analisis', 'Report');
    $app.innerHTML = '<div class="page">' + kepala + tabs + '<p class="sub">Memuatkan…</p></div>';
    var an = await muatAnalisis(k, tempoh);
    if (location.hash !== hash) return;
    S.an = an;
    var nama = {}; muridKelas(k.id).forEach(function (m) { nama[m.id] = m; });
    var rk = ringkasKelas(an);
    function tile(label, nilai, sub) {
      return '<div class="an-tile"><span class="an-tile-l">' + label + '</span><b>' + (nilai === null ? '–' : nilai) + '</b><span class="an-tile-s">' + sub + '</span></div>';
    }

    // Kehadiran: bar harian (lama -> baru)
    var hd = an.hadir.slice(0, 30).reverse();
    var cartaHadir = hd.length ? '<div class="an-bars" role="img" aria-label="Peratus hadir setiap hari">' +
      '<span class="an-grid" style="bottom:50%"></span><span class="an-grid" style="bottom:100%"></span>' +
      hd.map(function (d) {
        var p = pct(d.jumlah - d.tidak_hadir, d.jumlah);
        var tip = labelTarikh(d.tarikh) + ': ' + (d.jumlah - d.tidak_hadir) + '/' + d.jumlah + ' hadir (' + p + '%)';
        return '<button class="an-bar" data-tip="' + esc(tip) + '" title="' + esc(tip) + '"><span style="height:' + Math.max(p, 2) + '%"></span></button>';
      }).join('') + '</div><div class="between an-axis"><span>' + esc(labelTarikh(hd[0].tarikh).replace('Hari ini · ', '')) + '</span><span>100% · 50%</span><span>' + esc(labelTarikh(hd[hd.length - 1].tarikh).replace('Hari ini · ', '')) + '</span></div>' : '<p class="sub">Tiada rekod kehadiran dalam tempoh ini.</p>';
    var kerapTak = an.murid.filter(function (x) { return x.hadir_jum - x.hadir_ya > 0; })
      .sort(function (a, b) { return (b.hadir_jum - b.hadir_ya) - (a.hadir_jum - a.hadir_ya); }).slice(0, 3);

    // KR
    var tg = an.tugasan.slice(0, 8);
    var cartaKr = tg.length ? tg.map(function (t) {
      var p = pct(t.siap, t.ditanda);
      return barMendatar(t.tajuk, t.ditanda ? t.siap + '/' + t.ditanda + ' siap' : 'Belum ditanda', p, 'var(--acc)');
    }).join('') : '<p class="sub">Tiada tugasan dalam tempoh ini.</p>';
    var kerapKr = an.murid.filter(function (x) { return x.kr_tak > 0; }).sort(function (a, b) { return b.kr_tak - a.kr_tak; }).slice(0, 3);

    // PBD: bar bertindan setiap Bab
    var bab = [], ikut = {};
    an.pbd.forEach(function (r) { if (!ikut[r.item_id]) { ikut[r.item_id] = { tajuk: r.tajuk, tp: {}, jum: 0 }; bab.push(ikut[r.item_id]); } ikut[r.item_id].tp[r.tp] = r.bil; ikut[r.item_id].jum += r.bil; });
    var cartaPbd = bab.length ? '<div class="an-legend">' + senaraiTp(k.id).map(function (t) { return '<span><i style="background:' + warnaTp(t, k.id)[0] + '"></i>TP' + t + '</span>'; }).join('') + '</div>' +
      bab.map(function (b) {
        return '<div class="an-hrow"><div class="between"><span class="an-hl">' + esc(b.tajuk) + '</span><span class="an-hv">' + b.jum + ' murid</span></div><div class="an-stack">' +
          [1, 2, 3, 4, 5, 6].filter(function (t) { return b.tp[t]; }).map(function (t) {
            var w = b.tp[t] / b.jum * 100, tip = b.tajuk + ' · TP' + t + ': ' + b.tp[t] + ' murid', wt = warnaTp(t, k.id);
            return '<button data-tip="' + esc(tip) + '" title="' + esc(tip) + '" style="flex:' + b.tp[t] + ';background:' + wt[0] + ';color:' + wt[1] + '">' + (w >= 9 ? 'TP' + t : '') + '</button>';
          }).join('') + '</div></div>';
      }).join('') : '<p class="sub">Belum ada TP direkod.</p>';

    // Kuiz & peperiksaan
    var nl = an.nilai.slice(0, 8);
    var cartaNilai = nl.length ? nl.map(function (p) {
      var pc = p.dimasuk ? Math.round(p.purata / p.markah_penuh * 100) : null;
      return barMendatar((p.jenis === 'kuiz' ? 'Kuiz · ' : 'Peperiksaan · ') + p.tajuk, p.dimasuk ? 'purata ' + nomb(p.purata) + '/' + nomb(p.markah_penuh) : 'Belum ada markah', pc, '#7C3AED');
    }).join('') : '<p class="sub">Tiada kuiz / peperiksaan dalam tempoh ini.</p>';

    // Perlu perhatian
    var perhatian = an.murid.map(function (x) { return { x: x, m: nama[x.murid_id], r: sebabPerhatian(x, an.had) }; })
      .filter(function (o) { return o.m && o.r.length; }).sort(function (a, b) { return b.r.length - a.r.length || (a.m.no || 0) - (b.m.no || 0); });

    function senaraiMurid(arr, teks) {
      return arr.length ? '<div class="an-mini">' + arr.map(function (x) { var m = nama[x.murid_id]; return m ? '<button data-act="profil-murid" data-id="' + m.id + '"><span>' + esc(namaPendek(m.nama)) + '</span><b>' + teks(x) + '</b></button>' : ''; }).join('') + '</div>' : '';
    }

    // Versi 99: setiap bahagian jadi tab; kandungan hanya dipaparkan bila tab ditekan.
    var tabAn = [
      { id: 'ringkas', nama: 'Ringkasan' },
      { id: 'perhatian', nama: 'Perhatian' + (perhatian.length ? ' <span class="an-bil">' + perhatian.length + '</span>' : '') },
      { id: 'hadir', nama: 'Kehadiran' },
      { id: 'kr', nama: 'Homework' },
      { id: 'pbd', nama: 'PBD' },
      { id: 'nilai', nama: 'Kuiz' }
    ];
    var tabKini = tabAn.some(function (t) { return t.id === S.anTab; }) ? S.anTab : 'ringkas';
    var bar = '<div class="seg lembut skrol" role="tablist" aria-label="Bahagian Report">' + tabAn.map(function (t) {
      return '<button role="tab" data-act="an-tab" data-t="' + t.id + '" aria-pressed="' + (t.id === tabKini) + '">' + t.nama + '</button>';
    }).join('') + '</div>';
    function panel(id, isi) { return '<div class="an-panel stack" data-panel="' + id + '" role="tabpanel"' + (id === tabKini ? '' : ' hidden') + '>' + isi + '</div>'; }

    $app.innerHTML = '<div class="page">' + kepala + tabs + bar +
      panel('ringkas',
        '<div class="an-tiles">' +
          tile('Hadir', rk.hadir === null ? null : rk.hadir + '%', 'purata kelas') +
          tile('Homework siap', rk.kr === null ? null : rk.kr + '%', 'semua tugasan') +
          tile('Purata TP', rk.tp === null ? null : nomb(rk.tp), 'TP semasa') +
          tile('Markah', rk.mk === null ? null : Math.round(rk.mk) + '%', 'kuiz & periksa') +
        '</div>' +
        '<button class="btn block" data-act="an-laporan">' + I.print + ' Laporan (PDF)</button>') +
      panel('perhatian',
        '<div class="card an-card"><div class="between"><b>⚠ Perlu perhatian</b><button class="icon-sm" data-act="an-had" aria-label="Tetapkan had perhatian">' + I.gear + '</button></div>' +
          '<span class="sub">Hadir &lt; ' + an.had.had_hadir + '% · Homework tak siap ≥ ' + an.had.had_kr + ' · TP &lt; ' + nomb(an.had.had_tp) + ' · Markah &lt; ' + an.had.had_markah + '%</span>' +
          (perhatian.length ? '<div class="list-card" style="margin-top:6px">' + perhatian.map(function (o) {
            return '<button class="list-row" data-act="profil-murid" data-id="' + o.m.id + '"><span class="grow" style="min-width:0"><b style="display:block;font-size:14px">' + esc(o.m.nama) + '</b><span class="row" style="gap:4px;flex-wrap:wrap;margin-top:3px">' + o.r.map(function (r) { return '<span class="chip an-chip">' + esc(r) + '</span>'; }).join('') + '</span></span><span class="muted">' + I.chev + '</span></button>';
          }).join('') + '</div>' : '<p class="sub" style="margin:6px 0 0">Tiada murid. Bagus!</p>') +
        '</div>') +
      panel('hadir', '<div class="card an-card"><b>Kehadiran</b>' + cartaHadir + (kerapTak.length ? '<span class="an-sub">Paling kerap tidak hadir</span>' + senaraiMurid(kerapTak, function (x) { return (x.hadir_jum - x.hadir_ya) + ' kali'; }) : '') + '</div>') +
      panel('kr', '<div class="card an-card"><b>Homework</b>' + cartaKr + (kerapKr.length ? '<span class="an-sub">Paling banyak tertunggak</span>' + senaraiMurid(kerapKr, function (x) { return x.kr_tak + ' homework'; }) : '') + '</div>') +
      panel('pbd', '<div class="card an-card"><b>PBD</b><span class="sub">TP semasa setiap Bab (tidak ikut tempoh)</span>' + cartaPbd + '</div>') +
      panel('nilai', '<div class="card an-card"><b>Kuiz &amp; peperiksaan</b><span class="sub">Purata kelas sebagai % markah penuh</span>' + cartaNilai + '</div>') +
    '</div>';
  }

  function barMendatar(label, nilai, p, warnaBar) {
    var tip = label + ': ' + nilai + (p === null ? '' : ' (' + p + '%)');
    return '<div class="an-hrow" data-tip="' + esc(tip) + '" title="' + esc(tip) + '"><div class="between"><span class="an-hl">' + esc(label) + '</span><span class="an-hv">' + esc(nilai) + (p === null ? '' : ' · <b>' + p + '%</b>') + '</span></div>' +
      '<div class="an-track"><span style="width:' + (p === null ? 0 : Math.max(p, 1.5)) + '%;background:' + warnaBar + '"></span></div></div>';
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-tip]');
    if (el && !e.target.closest('[data-act]')) toast(el.dataset.tip);
  });

  function sheetHad() {
    var h = S.an.had;
    function f(n, label, v, min, max, step) { return '<label class="field"><span>' + label + '</span><input class="input" name="' + n + '" type="number" inputmode="decimal" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" required></label>'; }
    openSheet('<h2>Had "Perlu perhatian"</h2><p class="sub" style="margin:0">Murid masuk senarai jika memenuhi <b>mana-mana</b> satu syarat. Tetapan ini untuk semua kelas anda.</p>' +
      '<form class="stack" style="gap:12px" data-form="had" novalidate>' +
        f('had_hadir', 'Kehadiran di bawah (%)', h.had_hadir, 0, 100, 1) +
        f('had_kr', 'Homework tak siap sekurang-kurangnya', h.had_kr, 1, 50, 1) +
        f('had_tp', 'Purata TP di bawah', nomb(h.had_tp), 1, 6, 0.5) +
        f('had_markah', 'Purata markah di bawah (%)', h.had_markah, 0, 100, 1) +
        '<p class="error" data-err></p><button class="btn block" type="submit">Simpan</button><button class="btn ghost block" type="button" data-act="had-asal">Guna had cadangan</button></form>',
      { label: 'Had perhatian' });
  }
  async function simpanHad(form) {
    var err = form.querySelector('[data-err]');
    var v = { had_hadir: parseInt(form.had_hadir.value, 10), had_kr: parseInt(form.had_kr.value, 10), had_tp: parseFloat(form.had_tp.value), had_markah: parseInt(form.had_markah.value, 10) };
    if (!(v.had_hadir >= 0 && v.had_hadir <= 100) || !(v.had_markah >= 0 && v.had_markah <= 100)) { err.textContent = 'Peratus mesti antara 0 dan 100.'; return; }
    if (!(v.had_kr >= 1 && v.had_kr <= 50)) { err.textContent = 'Homework mesti antara 1 dan 50.'; return; }
    if (!(v.had_tp >= 1 && v.had_tp <= 6)) { err.textContent = 'TP mesti antara 1 dan 6.'; return; }
    v.guru_id = S.session.user.id;
    var r = await sb.from('tetapan_guru').upsert(v, { onConflict: 'guru_id' });
    if (r.error) { err.textContent = errMsg(r.error); return; }
    closeSheet(); toast('Had disimpan.'); route();
  }

  function sheetLaporan() {
    var an = S.an, k = cariKelas(an.kelasId);
    openSheet('<div class="between"><h2>Laporan</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
      '<p class="sub" style="margin:0">Tempoh: <b>' + TEMPOH[an.tempoh] + '</b>. Pilih jenis, semak pratonton, kemudian Cetak → <b>Simpan sebagai PDF</b>.</p>' +
      '<a class="list-row" href="#/laporan/' + k.id + '/kelas/' + an.tempoh + '"><span class="grow"><b style="display:block">Laporan kelas</b><span class="sub">Ringkasan + jadual semua murid</span></span>' + I.chev + '</a>' +
      '<a class="list-row" href="#/laporan/' + k.id + '/idme/' + an.tempoh + '"><span class="grow"><b style="display:block">Helaian salin ke idMe</b><span class="sub">Ikut nombor giliran: kehadiran, TP setiap Bab, cadangan TP keseluruhan, peperiksaan</span></span>' + I.chev + '</a>' +
      '<a class="list-row" href="#/laporan/' + k.id + '/murid/' + an.tempoh + '"><span class="grow"><b style="display:block">Laporan individu — semua murid</b><span class="sub">Satu halaman setiap murid (' + muridKelas(k.id).length + ' halaman) · pilih halaman semasa cetak</span></span>' + I.chev + '</a>', { label: 'Laporan', tall: true });
  }

  /* ---------- Laporan (PDF melalui cetak) ---------- */
  async function renderLaporan(kelasId, jenis, tempoh, muridId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/');
    tempoh = TEMPOH[tempoh] ? tempoh : '30';
    var hash = location.hash, balik = '#/modul/analisis/' + k.id + '/' + tempoh;
    $app.innerHTML = '<div class="page">' + kepalaHalaman(balik, 'Laporan', '') + '<p class="sub">Menyediakan laporan…</p></div>';
    var an = (S.an && S.an.kelasId === k.id && S.an.tempoh === tempoh) ? S.an : await muatAnalisis(k, tempoh);
    var butir = (jenis === 'murid' || jenis === 'idme') ? await muatButiran(k, an) : null;
    if (location.hash !== hash) return;
    var murid = muridKelas(k.id), info = {};
    an.murid.forEach(function (x) { info[x.murid_id] = x; });
    var html, tajuk;
    if (jenis === 'kelas') { html = laporanKelas(k, an, murid, info); tajuk = 'Laporan kelas'; }
    else if (jenis === 'idme') { html = laporanIdme(k, an, murid, info, butir); tajuk = 'Helaian salin ke idMe'; }
    else {
      var pilih = muridId ? murid.filter(function (m) { return m.id === muridId; }) : murid;
      if (!pilih.length) { toast('Murid tidak dijumpai.'); return go(balik); }
      html = pilih.map(function (m) { return laporanMurid(k, an, m, info[m.id], butir); }).join('');
      tajuk = muridId ? 'Laporan ' + pilih[0].nama : 'Laporan individu (' + pilih.length + ' murid)';
    }
    var helai = (html.match(/class="label-page/g) || []).length;
    $app.innerHTML = '<div class="page">' +
      kepalaHalaman(balik, esc(tajuk), esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + ' · ' + TEMPOH[tempoh] + ' · ' + helai + ' helai A4') +
      '<div class="card" style="padding:12px 14px"><span class="sub">Tekan <b>Cetak</b>, kemudian pilih pencetak <b>Simpan sebagai PDF</b> untuk dapatkan fail PDF, atau pilih pencetak sebenar.' + (jenis === 'murid' ? ' <b>Ulasan guru</b> boleh diubah terus dalam pratonton: tekan ayat itu dan taip.' : '') + (jenis === 'idme' ? ' Susunan ikut nombor giliran. <b>TP akhir</b> ialah keputusan anda; lajur Cadangan hanya purata Bab yang dibundarkan.' : '') + '</span></div>' +
      '<button class="btn block" data-act="cetak">' + I.print + ' Cetak / Simpan PDF</button>' +
      '<div class="preview-wrap">' + html + '</div>' +
    '</div>';
    S.cetakHtml = html;
    skalaPratonton();
  }

  async function muatButiran(k, an) {
    var dari = an.dari, tgIds = an.tugasan.map(function (t) { return t.id; }), pnIds = an.nilai.map(function (p) { return p.id; });
    var qH = sb.from('kehadiran').select('murid_id,tarikh,sebab').eq('kelas_id', k.id).eq('hadir', false).order('tarikh', { ascending: false }).limit(1000);
    if (dari) qH = qH.gte('tarikh', dari);
    var res = await Promise.all([
      qH,
      tgIds.length ? sb.from('status_tugasan').select('murid_id,tugasan_id').in('tugasan_id', tgIds).eq('siap', false).limit(1000) : { data: [] },
      sb.from('pbd_tp').select('murid_id,item_id,tp').eq('kelas_id', k.id).limit(1000),
      pnIds.length ? sb.from('markah').select('murid_id,penilaian_id,markah').in('penilaian_id', pnIds).limit(1000) : { data: [] },
      sb.rpc('ringkasan_pbd', { p_kelas: k.id })
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    return { tak: res[0].data || [], kr: res[1].data || [], tp: res[2].data || [], mk: res[3].data || [], bab: res[4].data || [] };
  }

  function kepalaLaporan(k, an, tajuk) {
    return '<div class="lap-head"><div class="lap-brand">' + I.mark.replace('width="34" height="34"', 'width="26" height="26"') + '<span>RP e-Class</span></div>' +
      '<div class="lap-title"><b>' + esc(tajuk) + '</b><span>' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + ' · Tempoh: ' + TEMPOH[an.tempoh] + (an.dari ? ' (dari ' + esc(an.dari.split('-').reverse().join('/')) + ')' : '') + '</span></div>' +
      '<div class="lap-meta">Guru: ' + esc(S.profil.nama || '') + ((S.profil && S.profil.sekolah) ? '<br>' + esc(S.profil.sekolah) : '') + '<br>Dicetak: ' + esc(hariIni().split('-').reverse().join('/')) + '</div></div>';
  }

  function laporanKelas(k, an, murid, info) {
    var rk = ringkasKelas(an), per = 26, halaman = [];
    var bab = {}, urut = [];
    an.pbd.forEach(function (r) { if (!bab[r.item_id]) { bab[r.item_id] = { tajuk: r.tajuk, tp: {} }; urut.push(bab[r.item_id]); } bab[r.item_id].tp[r.tp] = r.bil; });
    var muka1 = '<div class="label-page lap-page">' + kepalaLaporan(k, an, 'Laporan Kelas') +
      '<div class="lap-tiles"><div><span>Kehadiran</span><b>' + (rk.hadir === null ? '–' : rk.hadir + '%') + '</b></div><div><span>Homework siap</span><b>' + (rk.kr === null ? '–' : rk.kr + '%') + '</b></div><div><span>Purata TP</span><b>' + (rk.tp === null ? '–' : nomb(rk.tp)) + '</b></div><div><span>Purata markah</span><b>' + (rk.mk === null ? '–' : Math.round(rk.mk) + '%') + '</b></div><div><span>Bil. murid</span><b>' + murid.length + '</b></div></div>' +
      '<h3>Taburan TP setiap Bab</h3>' + (urut.length ? '<table class="lap-t"><thead><tr><th>Bab</th>' + senaraiTp(k.id).map(function (t) { return '<th class="c">TP' + t + '</th>'; }).join('') + '</tr></thead><tbody>' +
        urut.map(function (b) { return '<tr><td>' + esc(b.tajuk) + '</td>' + senaraiTp(k.id).map(function (t) { return '<td class="c">' + (b.tp[t] || '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="lap-kosong">Belum ada TP direkod.</p>') +
      '<h3>Kuiz &amp; peperiksaan</h3>' + (an.nilai.length ? '<table class="lap-t"><thead><tr><th>Penilaian</th><th>Tarikh</th><th class="c">Dimasuk</th><th class="c">Purata</th><th class="c">%</th></tr></thead><tbody>' +
        an.nilai.slice(0, 14).map(function (p) { return '<tr><td>' + (p.jenis === 'kuiz' ? 'Kuiz' : 'Peperiksaan') + ' · ' + esc(p.tajuk) + '</td><td>' + esc(p.tarikh.split('-').reverse().join('/')) + '</td><td class="c">' + p.dimasuk + '/' + murid.length + '</td><td class="c">' + (p.dimasuk ? nomb(p.purata) + '/' + nomb(p.markah_penuh) : '–') + '</td><td class="c">' + (p.dimasuk ? Math.round(p.purata / p.markah_penuh * 100) + '%' : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="lap-kosong">Tiada kuiz / peperiksaan dalam tempoh ini.</p>') +
      '</div>';
    halaman.push(muka1);
    for (var i = 0; i < Math.max(murid.length, 1); i += per) {
      var cebis = murid.slice(i, i + per);
      halaman.push('<div class="label-page lap-page">' + kepalaLaporan(k, an, 'Laporan Kelas — Senarai Murid' + (murid.length > per ? ' (' + (i / per + 1) + '/' + Math.ceil(murid.length / per) + ')' : '')) +
        '<table class="lap-t lap-murid"><thead><tr><th class="c">No</th><th>Nama</th><th class="c">Hadir</th><th class="c">Homework siap</th><th class="c">Purata TP</th><th class="c">Markah</th><th>Perhatian</th></tr></thead><tbody>' +
        cebis.map(function (m, j) {
          var x = info[m.id] || { hadir_jum: 0, hadir_ya: 0, kr_jum: 0, kr_siap: 0, kr_tak: 0, tp_bil: 0, mk_bil: 0 };
          var r = sebabPerhatian(x, an.had);
          return '<tr><td class="c">' + (m.no || i + j + 1) + '</td><td>' + esc(m.nama) + '</td><td class="c">' + (x.hadir_jum ? pct(x.hadir_ya, x.hadir_jum) + '%' : '–') + '</td><td class="c">' + (x.kr_jum ? x.kr_siap + '/' + x.kr_jum : '–') + '</td><td class="c">' + (x.tp_bil ? nomb(x.tp_purata) : '–') + '</td><td class="c">' + (x.mk_bil ? Math.round(x.mk_pct) + '%' : '–') + '</td><td class="lap-r">' + esc(r.join(', ')) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<p class="lap-nota">Perhatian: hadir &lt; ' + an.had.had_hadir + '%, Homework tak siap ≥ ' + an.had.had_kr + ', purata TP &lt; ' + nomb(an.had.had_tp) + ', purata markah &lt; ' + an.had.had_markah + '%. PBD ialah TP semasa (tidak ikut tempoh).</p></div>');
    }
    return halaman.join('');
  }

  /* ---------- Kongsi ringkasan murid (gambar) ---------- */
  function pilihKelasKongsi(muridId) {
    var m = S.murid.filter(function (x) { return x.id === muridId; })[0];
    var links = (m.kelas_murid || []).map(function (l) { return cariKelas(l.kelas_id); }).filter(Boolean);
    if (links.length === 1) return sediaKongsi(m, links[0]);
    openSheet('<h2>Ringkasan untuk kelas mana?</h2>' + links.map(function (k) {
      return '<button class="list-row" data-act="kongsi-kelas" data-id="' + m.id + '" data-kelas="' + k.id + '"><span class="grow"><b>' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</b></span>' + I.chev + '</button>';
    }).join(''), { label: 'Pilih kelas' });
  }

  async function sediaKongsi(m, k) {
    openSheet('<h2>Menyediakan gambar…</h2><p class="sub">Sila tunggu sebentar.</p>', { label: 'Menyediakan' });
    try {
      var an = await muatAnalisis(k, 'tahun'), b = await muatButiran(k, an);
      var x = an.murid.filter(function (r) { return r.murid_id === m.id; })[0] || { hadir_jum: 0, hadir_ya: 0, kr_jum: 0, kr_siap: 0, kr_tak: 0, tp_bil: 0, mk_bil: 0 };
      var lk = muridKelas(k.id).filter(function (y) { return y.id === m.id; })[0] || { nama: m.nama };
      var tgNama = {}; an.tugasan.forEach(function (t) { tgNama[t.id] = t.tajuk; });
      var tpM = {}; b.tp.forEach(function (r) { if (r.murid_id === m.id) tpM[r.item_id] = r.tp; });
      var mkM = {}; b.mk.forEach(function (r) { if (r.murid_id === m.id) mkM[r.penilaian_id] = Number(r.markah); });
      var tpBab = b.bab.filter(function (it) { return tpM[it.id]; }).map(function (it) { return { tajuk: it.tajuk, tp: tpM[it.id] }; });
      var d = {
        nama: m.nama, kelas: k.nama + (k.subjek ? ' · ' + k.subjek : ''), x: x,
        tak: b.tak.filter(function (r) { return r.murid_id === m.id; }).map(function (r) { return labelTarikh(r.tarikh).replace('Hari ini · ', '') + (r.sebab ? ' (' + r.sebab + ')' : ''); }),
        kr: b.kr.filter(function (r) { return r.murid_id === m.id; }).map(function (r) { return tgNama[r.tugasan_id]; }).filter(Boolean),
        tp: tpBab,
        mk: an.nilai.filter(function (p) { return mkM[p.id] !== undefined; }).map(function (p) { var pc = Math.round(mkM[p.id] / p.markah_penuh * 100); return p.tajuk + ': ' + nomb(mkM[p.id]) + '/' + nomb(p.markah_penuh) + ' (' + pc + '%' + (S.gred ? ', ' + gredUntuk(pc) : '') + ')'; }),
        ulasan: ulasanAuto(lk, x, an.had, tpBab)
      };
      var blob = await lukisRingkasan(d);
      S.failKongsi = new File([blob], 'RP-eClass-' + m.nama.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40) + '.png', { type: 'image/png' });
      var url = URL.createObjectURL(blob);
      openSheet('<div class="between"><h2>Ringkasan ' + esc(namaPendek(m.nama)) + '</h2><button class="icon-sm" data-act="sheet-close" aria-label="Tutup">' + I.close + '</button></div>' +
        '<div class="sheet-scroll"><img src="' + url + '" alt="Ringkasan prestasi ' + esc(m.nama) + '" style="width:100%;border-radius:12px;border:1px solid var(--line)"></div>' +
        '<p class="sub" style="margin:0">Semak dahulu. Pastikan anda menghantar kepada ibu bapa <b>murid ini sahaja</b>. Gambar akan kekal dalam telefon penerima.</p>' +
        '<button class="btn block" data-act="kongsi-fail">' + I.share + ' Kongsi (WhatsApp, Telegram…)</button><button class="btn ghost block" data-act="muat-fail">Muat turun gambar</button>',
        { label: 'Ringkasan murid', tall: true });
    } catch (e) { closeSheet(); toast('Gagal: ' + errMsg(e)); }
  }

  async function lukisRingkasan(d) {
    if (document.fonts && document.fonts.load) { try { await Promise.all([document.fonts.load('400 20px "Atkinson Hyperlegible"'), document.fonts.load('700 20px "Atkinson Hyperlegible"')]); } catch (e) { /* abaikan: guna system-ui */ } }
    var W = 1080, P = 64, F = '"Atkinson Hyperlegible", system-ui, sans-serif';
    var c = document.createElement('canvas'), g = c.getContext('2d');
    function balut(teks, saiz, berat, lebar) {
      g.font = berat + ' ' + saiz + 'px ' + F;
      var kata = String(teks).split(/\s+/), out = [], baris = '';
      kata.forEach(function (w) { var cuba = baris ? baris + ' ' + w : w; if (g.measureText(cuba).width > lebar && baris) { out.push(baris); baris = w; } else baris = cuba; });
      if (baris) out.push(baris);
      return out;
    }
    var x = d.x;
    var bahagian = [
      ['Tidak hadir', d.tak.length ? d.tak.slice(0, 6).join(', ') + (d.tak.length > 6 ? ' dan ' + (d.tak.length - 6) + ' lagi' : '') : 'Tiada.'],
      ['Homework belum siap', d.kr.length ? d.kr.slice(0, 6).join(', ') + (d.kr.length > 6 ? ' dan ' + (d.kr.length - 6) + ' lagi' : '') : 'Tiada.'],
      ['PBD', d.tp.length ? d.tp.slice(0, 10).map(function (t) { return t.tajuk + ' — TP' + t.tp; }).join('\n') : 'Belum ada TP direkod.'],
      ['Kuiz & peperiksaan', d.mk.length ? d.mk.slice(0, 6).join('\n') : 'Tiada markah tahun ini.'],
      ['Ulasan guru', d.ulasan]
    ];
    // kira tinggi
    var lebar = W - 2 * P, H = 420;
    bahagian.forEach(function (s) { H += 70; s[1].split('\n').forEach(function (l) { H += balut(l, 30, '500', lebar).length * 42; }); H += 10; });
    H += 110;
    c.width = W; c.height = H;
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#13294F'; g.fillRect(0, 0, W, 120); g.fillStyle = '#F2C200'; g.fillRect(0, 116, W, 4);
    g.fillStyle = '#FFFFFF'; g.font = '800 40px ' + F; g.textBaseline = 'middle'; g.fillText('RP e-Class', P, 60);
    g.font = '600 28px ' + F; g.textAlign = 'right'; g.fillText('Ringkasan prestasi · ' + hariIni().split('-').reverse().join('/'), W - P, 60); g.textAlign = 'left';
    var y = 190;
    g.textBaseline = 'alphabetic'; g.fillStyle = '#0F172A'; g.font = '800 50px ' + F;
    balut(d.nama, 50, '800', lebar).forEach(function (l) { g.fillText(l, P, y); y += 60; });
    g.fillStyle = '#475569'; g.font = '600 30px ' + F; g.fillText(d.kelas + ' · Tahun ini', P, y); y += 40;
    var tiles = [['Kehadiran', x.hadir_jum ? pct(x.hadir_ya, x.hadir_jum) + '%' : '–'], ['Homework siap', x.kr_jum ? x.kr_siap + '/' + x.kr_jum : '–'], ['Purata TP', x.tp_bil ? nomb(x.tp_purata) : '–'], ['Markah', x.mk_bil ? Math.round(x.mk_pct) + '%' : '–']];
    var tw = (lebar - 3 * 16) / 4;
    tiles.forEach(function (t, i) {
      var tx = P + i * (tw + 16);
      g.fillStyle = '#F1F5F9'; if (g.roundRect) { g.beginPath(); g.roundRect(tx, y, tw, 130, 22); g.fill(); } else g.fillRect(tx, y, tw, 130);
      g.fillStyle = '#475569'; g.font = '700 24px ' + F; g.fillText(t[0], tx + 20, y + 42);
      g.fillStyle = '#0F172A'; g.font = '800 46px ' + F; g.fillText(t[1], tx + 20, y + 100);
    });
    y += 130 + 20;
    bahagian.forEach(function (s) {
      y += 56; g.fillStyle = '#13294F'; g.font = '800 32px ' + F; g.fillText(s[0], P, y); y += 14;
      g.fillStyle = '#1E293B';
      s[1].split('\n').forEach(function (l) { balut(l, 30, '500', lebar).forEach(function (b2) { y += 42; g.font = '500 30px ' + F; g.fillText(b2, P, y); }); });
      y += 10;
    });
    g.fillStyle = '#94A3B8'; g.font = '600 24px ' + F; g.fillText('Guru: ' + (S.profil.nama || '') + ' · Dijana oleh RP e-Class', P, H - 44);
    return new Promise(function (ok) { c.toBlob(ok, 'image/png'); });
  }

  /* Helaian untuk memudahkan menaip semula ke idMe (tiada muat naik terus ke idMe). */
  function laporanIdme(k, an, murid, info, b) {
    var PER = 24, BAB_SEMUKA = 8, hal = [];
    var sebab = {}; b.tak.forEach(function (r) { var s = sebab[r.murid_id] = sebab[r.murid_id] || {}; var kk = r.sebab || 'tiada sebab'; s[kk] = (s[kk] || 0) + 1; });
    var tpM = {}; b.tp.forEach(function (r) { (tpM[r.murid_id] = tpM[r.murid_id] || {})[r.item_id] = r.tp; });
    var mk = {}; b.mk.forEach(function (r) { mk[r.penilaian_id + '|' + r.murid_id] = Number(r.markah); });
    var exam = an.nilai.filter(function (p) { return p.jenis === 'peperiksaan'; })[0] || an.nilai[0] || null;
    var bab = b.bab.filter(function (it) { return it.ditanda > 0; });
    for (var i = 0; i < Math.max(murid.length, 1); i += PER) {
      var cebis = murid.slice(i, i + PER);
      hal.push('<div class="label-page lap-page">' + kepalaLaporan(k, an, 'Helaian salin ke idMe' + (murid.length > PER ? ' (' + (i / PER + 1) + '/' + Math.ceil(murid.length / PER) + ')' : '')) +
        '<table class="lap-t lap-murid"><thead><tr><th class="c">No</th><th>Nama</th><th class="c">Hadir</th><th>Tidak hadir (sebab)</th><th class="c">Purata TP</th><th class="c">Cadangan TP</th><th class="c" style="width:16mm">TP akhir</th>' +
        (exam ? '<th class="c">' + esc((exam.jenis === 'kuiz' ? 'Kuiz: ' : '') + exam.tajuk) + '</th>' : '') + '</tr></thead><tbody>' +
        cebis.map(function (m, j) {
          var x = info[m.id] || { hadir_jum: 0, hadir_ya: 0, tp_bil: 0 }, s = sebab[m.id] || {};
          var tak = Object.keys(s).map(function (kk) { return kk + ' ' + s[kk]; }).join(', ');
          var nilai = exam && mk[exam.id + '|' + m.id] !== undefined ? mk[exam.id + '|' + m.id] : null;
          var pc = nilai === null ? null : Math.round(nilai / exam.markah_penuh * 100);
          return '<tr><td class="c">' + (m.no || i + j + 1) + '</td><td>' + esc(m.nama) + '</td><td class="c">' + (x.hadir_jum ? x.hadir_ya + '/' + x.hadir_jum : '–') + '</td><td class="lap-r">' + esc(tak) + '</td>' +
            '<td class="c">' + (x.tp_bil ? nomb(x.tp_purata) : '–') + '</td><td class="c"><b>' + (x.tp_bil ? 'TP' + Math.round(Number(x.tp_purata)) : '–') + '</b></td><td class="c lap-isi"></td>' +
            (exam ? '<td class="c">' + (pc === null ? '–' : nomb(nilai) + ' (' + pc + '%' + (S.gred ? ' ' + esc(gredUntuk(pc)) : '') + ')') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>' +
        '<p class="lap-nota">Cadangan TP = purata TP semua Bab, dibundarkan (2.5 → 3). TP keseluruhan ialah pertimbangan guru: tulis keputusan anda dalam lajur TP akhir sebelum mengisi idMe. Kehadiran dan peperiksaan ikut tempoh dipilih; TP ialah TP semasa.</p></div>');
    }
    for (var a = 0; a < bab.length; a += BAB_SEMUKA) {
      var bb = bab.slice(a, a + BAB_SEMUKA);
      for (var i2 = 0; i2 < Math.max(murid.length, 1); i2 += PER) {
        var cb = murid.slice(i2, i2 + PER);
        hal.push('<div class="label-page lap-page">' + kepalaLaporan(k, an, 'Helaian idMe — TP setiap Bab') +
          '<table class="lap-t lap-murid"><thead><tr><th class="c">No</th><th>Nama</th>' + bb.map(function (it, n) { return '<th class="c">B' + (a + n + 1) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          cb.map(function (m, j) { var t = tpM[m.id] || {}; return '<tr><td class="c">' + (m.no || i2 + j + 1) + '</td><td>' + esc(m.nama) + '</td>' + bb.map(function (it) { return '<td class="c">' + (t[it.id] ? 'TP' + t[it.id] : '') + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table><p class="lap-nota">' + bb.map(function (it, n) { return '<b>B' + (a + n + 1) + '</b> = ' + esc(it.tajuk); }).join(' · ') + '</p></div>');
      }
    }
    return hal.join('');
  }

  /* Ayat ulasan automatik (tanpa AI): dipilih ikut data murid dan had "Perlu perhatian" guru. */
  function ulasanAuto(m, x, had, tpBab) {
    var n = namaPendek(m.nama), ay = [], p;
    if (x.hadir_jum) {
      p = pct(x.hadir_ya, x.hadir_jum);
      ay.push(p >= 95 ? n + ' hadir dengan sangat konsisten (' + p + '%).' : p >= had.had_hadir ? 'Kehadiran ' + n + ' baik (' + p + '%).' : 'Kehadiran ' + n + ' perlu diberi perhatian (' + p + '%); kerjasama ibu bapa amat dihargai.');
    }
    if (x.kr_jum) ay.push(x.kr_tak === 0 ? 'Semua homework disiapkan.' : x.kr_tak < had.had_kr ? 'Kebanyakan homework disiapkan (' + x.kr_siap + '/' + x.kr_jum + ').' : 'Terdapat ' + x.kr_tak + ' homework yang belum disiapkan; mohon dipantau di rumah.');
    if (x.tp_bil) {
      var t = Number(x.tp_purata);
      ay.push(t >= 5 ? 'Penguasaan PBD sangat baik (purata TP ' + nomb(t) + ').' : t >= Number(had.had_tp) ? 'Penguasaan PBD memuaskan (purata TP ' + nomb(t) + ').' : 'Penguasaan beberapa Bab masih di tahap awal (purata TP ' + nomb(t) + '); latihan tambahan disyorkan.');
      if (tpBab && tpBab.length > 1) {
        var s2 = tpBab.slice().sort(function (a, b) { return b.tp - a.tp; });
        if (s2[0].tp > s2[s2.length - 1].tp) {
          ay.push('Paling menguasai: ' + s2[0].tajuk + '.');
          if (s2[s2.length - 1].tp < Number(had.had_tp)) ay.push('Perlu bimbingan: ' + s2[s2.length - 1].tajuk + '.');
        }
      }
    }
    if (x.mk_bil) {
      p = Math.round(x.mk_pct);
      ay.push(p >= 80 ? 'Prestasi kuiz dan peperiksaan cemerlang (' + p + '%).' : p >= had.had_markah ? 'Prestasi kuiz dan peperiksaan sederhana (' + p + '%).' : 'Prestasi kuiz dan peperiksaan perlu dipertingkat (' + p + '%).');
    }
    return ay.length ? ay.join(' ') : 'Belum ada rekod yang mencukupi untuk ulasan.';
  }

  function laporanMurid(k, an, m, x, b) {
    x = x || { hadir_jum: 0, hadir_ya: 0, kr_jum: 0, kr_siap: 0, kr_tak: 0, tp_bil: 0, mk_bil: 0 };
    var tak = b.tak.filter(function (r) { return r.murid_id === m.id; });
    var tgNama = {}; an.tugasan.forEach(function (t) { tgNama[t.id] = t.tajuk; });
    var kr = b.kr.filter(function (r) { return r.murid_id === m.id; }).map(function (r) { return tgNama[r.tugasan_id]; }).filter(Boolean);
    var tpM = {}; b.tp.forEach(function (r) { if (r.murid_id === m.id) tpM[r.item_id] = r.tp; });
    var mkM = {}; b.mk.forEach(function (r) { if (r.murid_id === m.id) mkM[r.penilaian_id] = Number(r.markah); });
    var babAda = b.bab.filter(function (it) { return tpM[it.id]; });
    var nilaiAda = an.nilai.filter(function (p) { return mkM[p.id] !== undefined; }).slice(0, 12);
    return '<div class="label-page lap-page">' + kepalaLaporan(k, an, 'Laporan Prestasi Murid') +
      '<div class="lap-murid-head"><b>' + esc(m.nama) + '</b><span>No. giliran: ' + (m.no || '–') + '</span></div>' +
      '<div class="lap-tiles"><div><span>Kehadiran</span><b>' + (x.hadir_jum ? pct(x.hadir_ya, x.hadir_jum) + '%' : '–') + '</b><small>' + x.hadir_ya + '/' + x.hadir_jum + ' hari</small></div><div><span>Homework siap</span><b>' + (x.kr_jum ? x.kr_siap + '/' + x.kr_jum : '–') + '</b><small>' + x.kr_tak + ' belum siap</small></div><div><span>Purata TP</span><b>' + (x.tp_bil ? nomb(x.tp_purata) : '–') + '</b><small>' + x.tp_bil + ' Bab</small></div><div><span>Purata markah</span><b>' + (x.mk_bil ? Math.round(x.mk_pct) + '%' : '–') + '</b><small>' + x.mk_bil + ' penilaian</small></div></div>' +
      '<div class="lap-2col"><div><h3>Tidak hadir</h3>' + (tak.length ? '<ul>' + tak.slice(0, 12).map(function (r) { return '<li>' + esc(labelTarikh(r.tarikh, true).replace('Hari ini · ', '')) + (r.sebab ? ' — ' + esc(r.sebab) : '') + '</li>'; }).join('') + (tak.length > 12 ? '<li>dan ' + (tak.length - 12) + ' lagi</li>' : '') + '</ul>' : '<p class="lap-kosong">Tiada.</p>') + '</div>' +
      '<div><h3>Homework belum siap</h3>' + (kr.length ? '<ul>' + kr.slice(0, 12).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (kr.length > 12 ? '<li>dan ' + (kr.length - 12) + ' lagi</li>' : '') + '</ul>' : '<p class="lap-kosong">Tiada.</p>') + '</div></div>' +
      '<h3>PBD (TP semasa)</h3>' + (babAda.length ? '<table class="lap-t"><thead><tr><th>Bab</th><th class="c" style="width:22mm">TP</th></tr></thead><tbody>' + babAda.map(function (it) { return '<tr><td>' + esc(it.tajuk) + '</td><td class="c"><b>TP' + tpM[it.id] + '</b></td></tr>'; }).join('') + '</tbody></table>' : '<p class="lap-kosong">Belum ada TP direkod.</p>') +
      '<h3>Kuiz &amp; peperiksaan</h3>' + (nilaiAda.length ? '<table class="lap-t"><thead><tr><th>Penilaian</th><th class="c">Markah</th><th class="c">%</th>' + (S.gred ? '<th class="c">Gred</th>' : '') + '<th class="c">Purata kelas</th></tr></thead><tbody>' + nilaiAda.map(function (p) { var pc = Math.round(mkM[p.id] / p.markah_penuh * 100); return '<tr><td>' + (p.jenis === 'kuiz' ? 'Kuiz' : 'Peperiksaan') + ' · ' + esc(p.tajuk) + '</td><td class="c">' + nomb(mkM[p.id]) + '/' + nomb(p.markah_penuh) + '</td><td class="c">' + pc + '%</td>' + (S.gred ? '<td class="c"><b>' + esc(gredUntuk(pc)) + '</b></td>' : '') + '<td class="c">' + Math.round(p.purata / p.markah_penuh * 100) + '%</td></tr>'; }).join('') + '</tbody></table>' : '<p class="lap-kosong">Tiada markah dalam tempoh ini.</p>') +
      '<h3>Ulasan guru</h3><div class="lap-ulasan" contenteditable="true" spellcheck="false">' + esc(ulasanAuto(m, x, an.had, babAda.map(function (it) { return { tajuk: it.tajuk, tp: tpM[it.id] }; }))) + '</div><div class="lap-garis"></div>' +
      '<div class="lap-ttd"><div>Tandatangan guru</div><div>Tandatangan ibu bapa / penjaga</div></div>' +
    '</div>';
  }

  /* ---------- Modul (akan datang) ---------- */
  function renderModul(id, kelasId) {
    var m = MODUL.filter(function (x) { return x.id === id; })[0];
    var k = cariKelas(kelasId);
    if (!m || !k) return go('#/');
    $app.innerHTML = '<div class="page">' +
      kepalaHalaman('#/kelas/' + k.id, esc(m.nama), esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')), 'Kembali ke ' + esc(k.nama)) +
      '<div class="card empty" style="margin-top:20px;padding:32px 20px">' + logo(m.id, 88) +
        '<h2>Sedang dibina</h2><p class="sub">Modul ' + m.nama + ' akan tersedia dalam kemas kini seterusnya.</p>' +
        (m.rancang ? '<ul style="text-align:left;margin:6px 0 0;padding-left:20px;color:var(--sub);font-size:14px;line-height:1.7">' + m.rancang.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      '</div></div>';
  }

  /* ---------- Urus (akaun, kelas, admin) ---------- */
  // Versi 90 (permintaan cikgu): Akaun saya = senarai tab (Akaun, Kelas, Data saya, Admin); tekan untuk masuk.
  async function renderUrus(tab) {
    var admin = S.profil.peranan === 'admin';
    var judul = { akaun: 'Akaun', kelas: 'Kelas', amaran: 'Amaran', lapor: 'Lapor masalah', data: 'Data saya' };
    if (admin) judul.admin = 'Admin';
    if (!judul[tab]) tab = '';
    var kepala = tab
      ? kepalaHalaman('#/urus', judul[tab], '', 'Kembali ke Akaun saya')
      : kepalaHalaman('#/', 'Akaun saya', '', 'Kembali ke halaman utama');
    var isi = '';
    if (!tab) {
      isi = '<div class="card list-card">' + Object.keys(judul).map(function (t) {
        return '<a class="list-item" href="#/urus/' + t + '"><span class="grow" style="font-weight:600">' + judul[t] + '</span><span class="muted">' + I.chev + '</span></a>';
      }).join('') + '</div>';
    } else if (tab === 'akaun') {
      isi = '<form class="card stack" style="padding:16px;gap:12px" data-form="akaun" novalidate>' +
        '<label class="field"><span>Nama</span><input class="input" name="nama" value="' + esc(S.profil.nama) + '"></label>' +
        '<label class="field"><span>Nama sekolah (pilihan)</span><input class="input" name="sekolah" maxlength="80" placeholder="SMK Rantau Panjang, Klang" value="' + esc(S.profil.sekolah || '') + '"></label>' +
        '<p class="sub" style="margin:0">' + esc(S.profil.emel || '') + (admin ? ' · <b style="color:var(--acc)">Admin</b>' : '') + '</p>' +
        '<div class="row"><button class="btn" type="submit">Simpan</button><button class="btn secondary" type="button" data-act="keluar">Log keluar</button></div>' +
      '</form>';
    } else if (tab === 'kelas') {
      isi = '<div class="between"><span class="sub">' + S.kelas.length + ' kelas</span><button class="btn ghost" data-act="tambah-kelas">+ Tambah kelas</button></div>' +
      (S.kelas.length ? '<div class="card list-card">' + S.kelas.map(function (k) {
        var w = warna(k.warna);
        return '<a class="list-item" href="#/urus/kelas/' + k.id + '"><span class="kelas-av" style="width:40px;height:40px;border-radius:12px;font-size:14px;background:' + w.g + ';color:' + w.fg + '"><span>' + esc(kodKelas(k.nama)) + '</span></span><span class="grow"><b style="display:block">' + esc(k.nama) + '</b><span class="sub">' + esc((k.subjek ? k.subjek + ' · ' : '') + bilMurid(k.id) + ' murid') + '</span></span><span class="muted">' + I.chev + '</span></a>';
      }).join('') + '</div>' : '<p class="sub">Belum ada kelas.</p>');
    } else if (tab === 'amaran') {
      isi = '<p class="sub">Memuatkan…</p>';
    } else if (tab === 'lapor') {
      isi = '<form class="card stack" style="padding:16px;gap:12px" data-form="lapor" novalidate>' +
        '<label class="field"><span>Apa masalahnya?</span><textarea class="input" name="mesej" rows="5" maxlength="1000" placeholder="Contoh: Butang Hadir tak jalan di kelas 5A"></textarea></label>' +
        '<p class="sub" style="margin:0">Laporan terus sampai kepada admin. Tiada nama murid diperlukan.</p>' +
        '<p class="error" data-err></p><button class="btn" type="submit">Hantar</button></form>' +
        '<div class="stack" data-lapor-saya style="gap:6px"></div>';
    } else if (tab === 'data') {
      isi = '<div class="card stack" style="padding:16px;gap:10px"><b>Muat turun semua data</b><span class="sub">Satu fail CSV (boleh dibuka dengan Excel atau Google Sheets) mengandungi semua murid, kehadiran, homework, TP dan markah anda. Simpan sebagai salinan pendua, contohnya sebulan sekali.</span><button class="btn secondary" data-act="eksport-csv">' + I.download + ' Muat turun CSV</button></div>';
    } else {
      isi = (admin ? '<div class="card stack" style="padding:16px;gap:10px" data-admin-lapor><span class="sub">Memuatkan laporan…</span></div><div class="card stack" style="padding:16px;gap:12px" data-admin-ruang><span class="sub">Memuatkan penggunaan…</span></div><div class="card stack" style="padding:16px;gap:12px" data-admin-kod><span class="sub">Memuatkan kod…</span></div><div class="card list-card" data-admin-guru><div class="list-item sub">Memuatkan senarai guru…</div></div>' : '');
    }
    $app.innerHTML = '<div class="page">' + kepala + isi + '</div>';
    if (!tab) $app.querySelector('.page').insertAdjacentHTML('beforeend', '<p class="sub" style="text-align:center;margin:8px 0 0">RP e-Class versi ' + VERSI + '</p>');
    if (tab === 'admin' && admin) { muatLaporAdmin(); muatRuang(); muatKod(); muatGuru(); }
    if (tab === 'lapor') muatLaporSaya();
    if (!tab && admin) lencanaLapor();
    if (tab === 'amaran') muatTabAmaran();
  }

  // Versi 101 (permintaan cikgu): tab Amaran — cikgu tetapkan sendiri bilangan untuk setiap amaran.
  // Versi 103 (permintaan cikgu): Lapor masalah — guru hantar dalam app, admin baca & tanda Selesai.
  function peranti() { return String(navigator.userAgent || '').slice(0, 300); }
  async function hantarLapor(form) {
    var err = form.querySelector('[data-err]'), mesej = String(form.mesej.value || '').trim();
    if (!mesej) { err.textContent = 'Sila tulis masalahnya.'; return; }
    if (mesej.length > 1000) { err.textContent = 'Maksimum 1,000 aksara.'; return; }
    err.textContent = '';
    var r = await sb.from('laporan_masalah').insert({ mesej: mesej, versi: String(VERSI), halaman: String(S.halamanLalu || '').slice(0, 200), peranti: peranti() });
    if (r.error) { err.textContent = rangkaianGagal(r.error) ? 'Perlu internet untuk hantar laporan. Cuba lagi bila ada talian.' : errMsg(r.error); return; }
    form.mesej.value = ''; toast('Laporan dihantar. Terima kasih.'); muatLaporSaya();
  }
  async function muatLaporSaya() {
    var box = $app.querySelector('[data-lapor-saya]'); if (!box) return;
    var r = await sb.from('laporan_masalah').select('id,mesej,selesai,dicipta').eq('guru_id', S.session.user.id).order('dicipta', { ascending: false }).limit(5);
    if (r.error || !$app.querySelector('[data-lapor-saya]') || !(r.data || []).length) return;
    box.innerHTML = '<span class="section-title">Laporan saya</span>' + r.data.map(function (x) {
      return '<div class="card" style="padding:10px 14px"><div class="between"><span class="sub">' + esc(new Date(x.dicipta).toLocaleDateString('ms-MY')) + '</span><span class="badge ' + (x.selesai ? 'ok' : 'wait') + '">' + (x.selesai ? 'Selesai' : 'Dihantar') + '</span></div><div style="white-space:pre-wrap;word-break:break-word;font-size:14px;margin-top:4px">' + esc(x.mesej) + '</div></div>';
    }).join('');
  }
  async function muatLaporAdmin() {
    var box = $app.querySelector('[data-admin-lapor]'); if (!box) return;
    var r = await sb.from('laporan_masalah').select('id,mesej,versi,halaman,peranti,selesai,dicipta,profil(nama)').order('selesai').order('dicipta', { ascending: false }).limit(50);
    if (!$app.querySelector('[data-admin-lapor]')) return;
    if (r.error) { box.innerHTML = '<p class="error" style="margin:0">' + esc(errMsg(r.error)) + '</p>'; return; }
    var baru = (r.data || []).filter(function (x) { return !x.selesai; }).length;
    box.innerHTML = '<div class="between"><b>Laporan masalah</b><span class="badge ' + (baru ? 'wait' : 'ok') + '">' + (baru ? baru + ' baru' : 'Tiada baru') + '</span></div>' +
      ((r.data || []).length ? (r.data || []).map(function (x) {
        var dr = x.profil && x.profil.nama ? x.profil.nama : 'Guru';
        return '<div class="card" style="padding:10px 14px;' + (x.selesai ? 'opacity:.6' : '') + '"><div class="between"><b style="font-size:14px">' + esc(dr) + '</b><span class="sub">' + esc(new Date(x.dicipta).toLocaleString('ms-MY', { dateStyle: 'short', timeStyle: 'short' })) + '</span></div>' +
          '<div style="white-space:pre-wrap;word-break:break-word;font-size:14px;margin:4px 0">' + esc(x.mesej) + '</div>' +
          '<div class="sub" style="word-break:break-all">v' + esc(x.versi || '?') + ' · ' + esc(x.halaman || '-') + '</div>' +
          '<div class="sub" style="word-break:break-word;font-size:11px">' + esc(x.peranti || '') + '</div>' +
          (x.selesai ? '' : '<button class="btn secondary" style="margin-top:6px;min-height:36px" data-act="lapor-selesai" data-id="' + x.id + '">Tanda selesai</button>') + '</div>';
      }).join('') : '<p class="sub" style="margin:0">Belum ada laporan.</p>');
  }
  async function lencanaLapor() {
    var r = await sb.from('laporan_masalah').select('id', { count: 'exact', head: true }).eq('selesai', false);
    if (r.error || !r.count) return;
    var a = $app.querySelector('a[href="#/urus/admin"]');
    if (a && !a.querySelector('.an-bil')) a.querySelector('.grow').insertAdjacentHTML('beforeend', ' <span class="an-bil">' + r.count + '</span>');
  }

  async function muatTabAmaran() {
    var r = await sb.from('tetapan_guru').select('had_notif,had_hadir,had_kr,had_tp,had_markah').maybeSingle();
    if (!/^#\/urus\/(kelas\/[^/]+\/)?amaran$/.test(location.hash)) return;
    var box = $app.querySelector('.page'); if (!box) return;
    if (r.error) { box.insertAdjacentHTML('beforeend', '<p class="error">' + esc(rangkaianGagal(r.error) ? 'Perlu internet untuk buka tetapan ini.' : errMsg(r.error)) + '</p>'); box.querySelector('p.sub') && box.querySelector('p.sub').remove(); return; }
    var d = r.data || {}, cfg = d.had_notif || {}, hr = Object.assign({}, HAD_ASAL, d.had_hadir == null ? {} : { had_hadir: d.had_hadir, had_kr: d.had_kr, had_tp: Number(d.had_tp), had_markah: d.had_markah });
    function no(nama, v, min, max, step) { return '<input class="input am-no" name="' + nama + '" type="number" inputmode="decimal" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" required>'; }
    var kad = NOTIF.map(function (n) {
      var h = hadNotifSah(cfg[n.id]) ? cfg[n.id] : n.hadAsal;
      return '<div class="card an-card"><b>' + n.label + '</b><span class="sub">' + n.nota.split('. ')[0].replace(/\.$/, '') + '. Masukkan bilangan (' + (n.ikutMurid ? n.unit : 'murid') + ') untuk setiap tahap.</span>' +
        '<div class="am-baris">' + TAHAP.map(function (w, i) {
          return '<label class="am-lajur"><span style="color:' + w.no + '">' + w.ikon + ' ' + w.kata + '</span>' + no('n_' + n.id + '_' + i, h[i], 1, 99, 1) + '</label>';
        }).join('') + '</div></div>';
    }).join('');
    var lapor = '<div class="card an-card"><b>Senarai "Perlu perhatian" (Report)</b><span class="sub">Murid masuk senarai jika memenuhi mana-mana satu syarat.</span>' +
      '<label class="field"><span>Kehadiran di bawah (%)</span>' + no('had_hadir', hr.had_hadir, 0, 100, 1) + '</label>' +
      '<label class="field"><span>Homework tak siap sekurang-kurangnya</span>' + no('had_kr', hr.had_kr, 1, 50, 1) + '</label>' +
      '<label class="field"><span>Purata TP di bawah</span>' + no('had_tp', nomb(hr.had_tp), 1, 6, 0.5) + '</label>' +
      '<label class="field"><span>Purata markah di bawah (%)</span>' + no('had_markah', hr.had_markah, 0, 100, 1) + '</label></div>';
    var p = $app.querySelector('.page'), lama = p.querySelector('p.sub'); if (lama) lama.remove();
    p.insertAdjacentHTML('beforeend', '<form class="stack" style="gap:12px" data-form="amaran" novalidate>' +
      '<p class="sub" style="margin:0">Amaran di halaman kelas muncul bila bilangan mencapai nombor yang cikgu tetapkan. Contoh: Tak hadir 10 / 12 / 14 = amaran pertama baru muncul selepas 10 hari. Nombor mesti menaik. Untuk semua kelas cikgu.</p>' +
      kad + lapor + '<p class="error" data-err></p><button class="btn block" type="submit">Simpan</button><button class="btn ghost block" type="button" data-act="amaran-asal">Guna had cadangan</button></form>');
  }
  async function simpanAmaran(form) {
    var err = form.querySelector('[data-err]'), cfg = {};
    for (var i = 0; i < NOTIF.length; i++) {
      var n = NOTIF[i], a = [0, 1, 2].map(function (j) { return Number(form['n_' + n.id + '_' + j].value); });
      if (!hadNotifSah(a)) { err.textContent = n.label + ': isi nombor bulat 1–99 dan mesti menaik (Perhati < Pantau < Tindakan segera).'; return; }
      cfg[n.id] = a;
    }
    var v = { had_hadir: parseInt(form.had_hadir.value, 10), had_kr: parseInt(form.had_kr.value, 10), had_tp: parseFloat(form.had_tp.value), had_markah: parseInt(form.had_markah.value, 10) };
    if (!(v.had_hadir >= 0 && v.had_hadir <= 100) || !(v.had_markah >= 0 && v.had_markah <= 100)) { err.textContent = 'Peratus mesti antara 0 dan 100.'; return; }
    if (!(v.had_kr >= 1 && v.had_kr <= 50)) { err.textContent = 'Homework mesti antara 1 dan 50.'; return; }
    if (!(v.had_tp >= 1 && v.had_tp <= 6)) { err.textContent = 'TP mesti antara 1 dan 6.'; return; }
    v.had_notif = cfg; v.guru_id = S.session.user.id;
    var r = await sb.from('tetapan_guru').upsert(v, { onConflict: 'guru_id' });
    if (r.error) { err.textContent = errMsg(r.error); return; }
    terapHadNotif(cfg); toast('Amaran disimpan.');
  }

  // Versi 63 (permintaan cikgu): meter penggunaan — admin tahu bila perlu naik taraf pelan Supabase.
  // Had pelan percuma: pangkalan data 500 MB. Hijau < 70%, kuning 70–89% (bersedia), merah ≥ 90% (naik taraf sekarang).
  // Bila penuh, pangkalan data jadi "baca sahaja" — guru tidak boleh simpan rekod baharu.
  var HAD_DB = 500 * 1024 * 1024, HAD_GURU = 20;
  async function muatRuang() {
    var box = $app.querySelector('[data-admin-ruang]');
    if (!box) return;
    var r = await sb.rpc('guna_ruang');
    if (!$app.querySelector('[data-admin-ruang]')) return;
    if (r.error) { box.innerHTML = '<p class="error" style="margin:0">' + esc(errMsg(r.error)) + '</p>'; return; }
    var d = r.data, pct = Math.min(100, Math.round(d.db_bait / HAD_DB * 100)), mb = Math.round(d.db_bait / 1048576);
    var tahap = pct >= 90 ? { w: 'var(--danger)', bg: 'var(--bahaya-bg)', t: '⚠ Naik taraf', n: 'Ruang hampir penuh. Bila penuh, guru tidak boleh simpan rekod baharu. Naik taraf ke pelan Pro di supabase.com (Billing).' }
              : pct >= 70 ? { w: 'var(--amaran)', bg: 'var(--amaran-bg)', t: '● Bersedia naik taraf', n: 'Ruang semakin penuh. Rancang naik taraf ke pelan Pro dalam masa terdekat, atau arkib data tahun lepas.' }
              : { w: 'var(--ok)', bg: 'var(--ok-bg)', t: '✓ Selamat', n: 'Pelan percuma masih mencukupi.' };
    var guruTinggi = d.guru_lulus >= HAD_GURU;
    box.innerHTML = '<div class="between"><b>Penggunaan sistem</b><span class="meter-tahap" style="background:' + tahap.bg + ';color:' + tahap.w + '">' + tahap.t + '</span></div>' +
      '<div><div class="between sub" style="margin-bottom:6px"><span>Pangkalan data</span><b style="color:var(--text)">' + mb + ' / 500 MB (' + pct + '%)</b></div>' +
        '<div class="meter"><span style="width:' + Math.max(pct, 2) + '%;background:' + tahap.w + '"></span></div></div>' +
      '<div class="between sub"><span>Guru aktif (lulus)</span><b style="color:' + (guruTinggi ? 'var(--amaran)' : 'var(--text)') + '">' + d.guru_lulus + ' / ~' + HAD_GURU + '</b></div>' +
      '<div class="between sub"><span>Murid · rekod</span><b style="color:var(--text)">' + d.murid + ' · ' + Number(d.rekod).toLocaleString('ms-MY') + '</b></div>' +
      '<p class="sub" style="margin:0">' + tahap.n + (guruTinggi && pct < 70 ? ' Bilangan guru sudah melebihi anggaran pelan percuma — pantau meter ini setiap bulan.' : '') + '</p>';
  }

  async function muatKod() {
    var box = $app.querySelector('[data-admin-kod]');
    if (!box) return;
    var r = await sb.rpc('kod_semasa');
    if (r.error) { box.innerHTML = '<p class="error">' + esc(errMsg(r.error)) + '</p>'; return; }
    box.innerHTML = '<span class="field"><span>Kod pendaftaran guru</span></span><div class="between"><span class="kod-box">' + esc(r.data) + '</span><button class="btn secondary" data-act="salin-kod" data-kod="' + esc(r.data) + '">Salin</button></div>' +
      '<p class="sub" style="margin:0">Kongsi kod ini dengan guru yang mahu mendaftar. Tukar kod jika ia tersebar; kod lama terus tidak sah.</p>' +
      '<button class="btn danger" data-act="tukar-kod">Tukar kod</button>';
  }

  async function muatGuru() {
    var box = $app.querySelector('[data-admin-guru]');
    if (!box) return;
    var r = await sb.from('profil').select('id,nama,emel,status,dicipta').eq('peranan', 'guru').neq('status', 'perlu_kod').order('dicipta', { ascending: false }); // belum masukkan kod: tidak dipapar (versi 36)
    if (r.error) { box.innerHTML = '<div class="list-item error">' + esc(errMsg(r.error)) + '</div>'; return; }
    var list = (r.data || []).sort(function (a, b) { return (a.status === 'menunggu' ? 0 : 1) - (b.status === 'menunggu' ? 0 : 1); });
    if (!list.length) { box.innerHTML = '<div class="list-item sub">Belum ada guru lain mendaftar.</div>'; return; }
    var lbl = { menunggu: ['wait', 'Menunggu'], lulus: ['ok', 'Lulus'], ditolak: ['no', 'Ditolak'] };
    box.innerHTML = list.map(function (g) {
      var b = lbl[g.status] || ['wait', g.status];
      return '<div class="list-item"><span class="murid-av">' + esc(inisial(g.nama)) + '</span><span class="grow"><b style="display:block">' + esc(g.nama || '(tiada nama)') + '</b><span class="sub" style="word-break:break-all">' + esc(g.emel || '') + '</span></span>' +
        '<span class="stack" style="gap:6px;align-items:flex-end"><span class="badge ' + b[0] + '">' + b[1] + '</span>' +
        (g.status !== 'lulus' ? '<button class="btn" style="min-height:36px;padding:6px 12px;font-size:13px" data-act="status-guru" data-id="' + g.id + '" data-status="lulus">Lulus</button>' : '') +
        (g.status === 'menunggu' ? '<button class="btn danger" style="min-height:36px;padding:6px 12px;font-size:13px" data-act="status-guru" data-id="' + g.id + '" data-status="ditolak">Tolak</button>' : '') +
        (g.status === 'lulus' ? '<button class="btn ghost" style="min-height:32px;font-size:13px;color:var(--danger)" data-act="status-guru" data-id="' + g.id + '" data-status="ditolak">Batal akses</button>' : '') +
        '</span></div>';
    }).join('');
  }

  /* ---------- Urus kelas ---------- */
  // Versi 88 (permintaan cikgu): Setting kelas = senarai tab; tekan satu tab untuk masuk (tiada borang terbuka serentak).
  function renderUrusKelas(id, tab) {
    var k = cariKelas(id);
    if (!k) return go('#/urus/kelas');
    var h = location.hash.replace(/^#\/?/, '').split('/');
    if (!tab && h[0] === 'urus' && h[1] === 'kelas' && h[2] === id) tab = h[3] || '';
    var murid = muridKelas(k.id), asas = '#/urus/kelas/' + k.id;
    var judul = { maklumat: 'Maklumat kelas', tambah: 'Tambah murid', senarai: 'Senarai murid', amaran: 'Amaran' };
    if (!judul[tab]) tab = '';
    var kepala = tab
      ? kepalaHalaman(asas, judul[tab], esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')), 'Kembali ke Setting')
      : kepalaHalaman('#/kelas/' + k.id, 'Setting ' + esc(k.nama), esc(k.subjek || ''), 'Kembali ke ' + esc(k.nama));
    var isi = '';
    if (!tab) {
      var baris = function (t, nama) { return '<a class="list-item" href="' + asas + '/' + t + '"><span class="grow" style="font-weight:600">' + nama + '</span><span class="muted">' + I.chev + '</span></a>'; };
      isi = '<div class="card list-card">' +
        baris('maklumat', 'Maklumat kelas') +
        baris('tambah', 'Tambah murid') +
        baris('senarai', 'Senarai murid') +
        baris('amaran', 'Amaran') +
      '</div>' +
      '<button class="btn danger block" style="margin-top:14px" data-act="padam-kelas" data-id="' + k.id + '">Padam kelas ini</button>';
    } else if (tab === 'maklumat') {
      isi = '<form class="card stack" style="padding:16px;gap:12px" data-form="kelas-edit" data-id="' + k.id + '" novalidate>' +
        '<label class="field"><span>Nama kelas</span><input class="input" name="nama" value="' + esc(k.nama) + '" required></label>' +
        pilihSubjek(k.subjek || '') +
        '<div class="field"><span>Warna</span><div class="swatches">' + swatches(k.warna) + '</div><input type="hidden" name="warna" value="' + k.warna + '"></div>' +
        '<div class="field"><span>Bilangan TP (PBD)</span><div class="seg bil-tp" role="group" aria-label="Bilangan TP">' + [2, 3, 4, 5, 6].map(function (n) { return '<button type="button" data-act="bil-tp" data-v="' + n + '" aria-pressed="' + (bilTp(k.id) === n) + '">TP1–' + n + '</button>'; }).join('') + '</div><input type="hidden" name="bil_tp" value="' + bilTp(k.id) + '"></div>' +
        '<p class="error" data-err></p><button class="btn" type="submit">Simpan</button>' +
      '</form>';
    } else if (tab === 'tambah') {
      isi = '<form class="card stack" style="padding:16px;gap:12px" data-form="tampal" data-id="' + k.id + '" novalidate>' +
        '<label class="field"><span>Tampal senarai nama (satu nama setiap baris)</span><textarea class="input" name="senarai" placeholder="Adam Danial&#10;Aisyah Sofea&#10;Amirul Hakim"></textarea></label>' +
        '<p class="sub" style="margin:0">Boleh salin terus dari Excel, Google Sheet atau WhatsApp. Nombor di depan nama akan dibuang secara automatik.</p>' +
        '<p class="error" data-err></p><button class="btn" type="submit">Tambah murid</button>' +
      '</form>';
    } else if (tab === 'amaran') {
      isi = '<p class="sub">Memuatkan…</p>';
    } else {
      isi = (murid.length ? '<div class="between"><span class="sub">' + murid.length + ' murid</span><a class="btn ghost" href="#/cetak/' + k.id + '">Cetak sticker QR</a></div>' +
        '<div class="card list-card">' + murid.map(function (m, i) {
          return '<div class="list-item" data-murid-row="' + m.id + '"><span style="width:24px;font-size:12px;font-weight:700;color:var(--muted)">' + (m.no || i + 1) + '</span><span class="grow" style="font-weight:600">' + esc(m.nama) + '</span>' +
            '<button class="icon-sm" data-act="edit-murid" data-id="' + m.id + '" aria-label="Ubah nama / QR ' + esc(m.nama) + '">' + I.edit + '</button>' +
            '<button class="icon-sm" data-act="buang-murid" data-id="' + m.id + '" data-kelas="' + k.id + '" aria-label="Buang ' + esc(m.nama) + ' dari kelas">' + I.trash + '</button></div>';
        }).join('') + '</div>' : '<p class="sub">Belum ada murid dalam kelas ini.</p>');
    }
    $app.innerHTML = '<div class="page">' + kepala + isi + '</div>';
    if (tab === 'amaran') muatTabAmaran();
  }

  function bersihSenarai(text) {
    return String(text || '').split(/\r?\n/).map(function (line) {
      var cells = line.split('\t').map(function (c) { return c.trim(); }).filter(Boolean);
      var best = cells.sort(function (a, b) { return (b.replace(/[^A-Za-z@'’\s]/g, '').length) - (a.replace(/[^A-Za-z@'’\s]/g, '').length); })[0] || '';
      return best.replace(/^\s*\d+\s*[.)\-:]?\s*/, '').replace(/\s+/g, ' ').trim();
    }).filter(function (n) { return n && /[A-Za-zÀ-￿]/.test(n); });
  }

  // Nombor giliran sentiasa ikut abjad nama (permintaan cikgu, versi 19). Hanya baris yang berubah dihantar.
  function bandingNama(a, b) { return a.nama.localeCompare(b.nama, 'ms', { sensitivity: 'base', numeric: true }); }
  async function susunGiliran(kelasId) {
    var list = muridKelas(kelasId).slice().sort(bandingNama), ubah = [];
    list.forEach(function (m, i) { if (m.noSimpan !== i + 1) ubah.push({ kelas_id: kelasId, murid_id: m.id, no_giliran: i + 1 }); });
    if (!ubah.length) return { ok: true };
    var r = await sb.from('kelas_murid').upsert(ubah, { onConflict: 'kelas_id,murid_id' });
    if (r.error) toast('Nama disimpan, tetapi nombor giliran belum disusun: ' + errMsg(r.error));
    else ubah.forEach(function (u) { // kemas salinan dalam telefon tanpa muat semula
      S.murid.forEach(function (m) { if (m.id === u.murid_id) (m.kelas_murid || []).forEach(function (l) { if (l.kelas_id === kelasId) l.no_giliran = u.no_giliran; }); });
    });
    return r;
  }

  async function tambahMurid(kelasId, form) {
    var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
    var names = bersihSenarai(form.senarai.value);
    var ada = muridKelas(kelasId).map(function (m) { return m.nama.toLowerCase(); });
    var seen = {};
    names = names.filter(function (n) { var l = n.toLowerCase(); if (seen[l] || ada.indexOf(l) >= 0) return false; seen[l] = 1; return true; });
    if (!names.length) { err.textContent = 'Tiada nama baharu untuk ditambah.'; return; }
    btn.disabled = true; err.textContent = '';
    var r = await sb.from('murid').insert(names.map(function (n) { return { nama: n }; })).select('id,nama');
    if (r.error) { btn.disabled = false; err.textContent = errMsg(r.error); return; }
    var start = muridKelas(kelasId).reduce(function (mx, m) { return Math.max(mx, m.no || 0); }, 0);
    var byName = {}; r.data.forEach(function (m) { byName[m.nama] = m.id; });
    var links = names.map(function (n, i) { return { kelas_id: kelasId, murid_id: byName[n], no_giliran: start + i + 1 }; });
    var r2 = await sb.from('kelas_murid').insert(links);
    btn.disabled = false;
    if (r2.error) { err.textContent = errMsg(r2.error); return; }
    await loadData(true);
    if (!(await susunGiliran(kelasId)).error) await loadData(true);
    toast(names.length + ' murid ditambah.');
    go('#/urus/kelas/' + kelasId + '/senarai');
  }

  function editMurid(id) {
    var m = S.murid.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    // Versi 34: QR murid & Jana QR baharu dipindah dari profil Murid ke sini (Setting kelas → ✏️).
    openSheet('<h2>Ubah murid</h2><form class="stack" style="gap:14px" data-form="murid-edit" data-id="' + id + '" novalidate><label class="field"><span>Nama</span><input class="input" name="nama" value="' + esc(m.nama) + '" required></label><p class="error" data-err></p><button class="btn block" type="submit">Simpan nama</button></form>' +
      '<div class="stack" style="gap:10px;align-items:center;margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">' +
        '<span class="section-title" style="align-self:flex-start">QR murid</span>' +
        '<div class="qr-box" role="img" aria-label="Kod QR ' + esc(m.nama) + '">' + qrSvg(qrUrl(m.qr_token)) + '</div>' +
        '<p class="sub" style="margin:0;text-align:center">QR ini hanya mengandungi kod rawak. Orang lain yang scan tidak akan nampak apa-apa.</p>' +
        '<button class="btn danger block" data-act="jana-qr" data-id="' + m.id + '">Jana QR baharu (sticker hilang)</button>' +
      '</div>', { label: 'Ubah murid' });
  }

  async function buangMurid(muridId, kelasId) {
    var m = muridKelas(kelasId).filter(function (x) { return x.id === muridId; })[0];
    if (!m) return;
    // Versi 100 (permintaan cikgu): sahkan DUA kali sebelum buang murid.
    var kls = cariKelas(kelasId), nk = kls ? kls.nama + (kls.subjek ? ' · ' + kls.subjek : '') : 'kelas ini';
    if (!window.confirm('Buang "' + m.nama + '" dari ' + nk + '?')) return;
    if (!window.confirm('PASTI? "' + m.nama + '" akan keluar dari senarai ' + nk + '.\nTekan OK sekali lagi untuk buang.')) return;
    var r = await sb.from('kelas_murid').delete().eq('kelas_id', kelasId).eq('murid_id', muridId);
    if (r.error) { toast(errMsg(r.error)); return; }
    await loadData(true);
    if (!(await susunGiliran(kelasId)).error) await loadData(true);
    renderUrusKelas(kelasId);
    toast(m.nama + ' dibuang dari kelas.', async function () {
      var u = await sb.from('kelas_murid').insert({ kelas_id: kelasId, murid_id: muridId, no_giliran: m.no });
      if (u.error) { toast(errMsg(u.error)); return; }
      await loadData(true);
      if (!(await susunGiliran(kelasId)).error) await loadData(true);
      if (location.hash.indexOf('#/urus/kelas/' + kelasId) === 0) renderUrusKelas(kelasId);
    });
  }


  /* ---------- Cetak sticker QR (A4, 3 x 8 = 24 label) ---------- */
  function labelHalaman(k, list) {
    var pages = [];
    for (var i = 0; i < list.length; i += 24) pages.push(list.slice(i, i + 24));
    return pages.map(function (p) {
      return '<div class="label-page">' + p.map(function (m) {
        return '<div class="label"><div class="qr">' + qrSvg(qrUrl(m.qr_token)) + '</div><div class="txt">' +
          '<span class="n">' + esc(m.nama) + '</span><span class="k">' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</span><span class="b">RP e-Class</span></div></div>';
      }).join('') + '</div>';
    }).join('');
  }

  function renderCetak(kelasId) {
    var k = cariKelas(kelasId);
    if (!k) return go('#/urus/kelas');
    var tok = {}; S.murid.forEach(function (m) { tok[m.id] = m.qr_token; });
    var list = muridKelas(k.id).map(function (m) { return { nama: m.nama, qr_token: tok[m.id] }; });
    var muka = Math.max(1, Math.ceil(list.length / 24));
    $app.innerHTML = '<div class="page">' +
      kepalaHalaman('#/urus/kelas/' + k.id + '/senarai', 'Cetak sticker QR', esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + ' · ' + list.length + ' murid · ' + muka + ' helai A4') +
      '<div class="card stack" style="padding:16px;gap:8px">' +
        '<b>Sebelum cetak</b>' +
        '<ol class="sub" style="margin:0;padding-left:18px;line-height:1.7">' +
          '<li>Masukkan kertas label A4 <b>24 keping (3 × 8, 70 × 37 mm)</b>.</li>' +
          '<li>Dalam tetingkap cetak, pilih saiz <b>A4</b>, skala <b>100% / Actual size</b>, dan margin <b>None</b>.</li>' +
          '<li>Cuba cetak 1 helai atas kertas biasa dahulu dan tindihkan pada kertas label untuk semak kedudukan.</li>' +
        '</ol>' +
      '</div>' +
      '<div class="row"><button class="btn grow" data-act="cetak">Cetak</button><button class="btn secondary" data-act="garis-panduan" aria-pressed="false">Garis label</button></div>' +
      '<div class="preview-wrap">' + labelHalaman(k, list) + '</div>' +
    '</div>';
    skalaPratonton();
    S.cetakHtml = labelHalaman(k, list);
  }

  function skalaPratonton() {
    var w = $app.querySelector('.preview-wrap');
    if (!w) return;
    var pages = w.querySelectorAll('.label-page');
    pages.forEach(function (p) { p.style.zoom = ''; });
    var px = pages.length ? pages[0].getBoundingClientRect().width : 794;
    var sc = w.clientWidth / (px || 794);
    pages.forEach(function (p, i) { p.style.zoom = sc; p.style.marginBottom = i < pages.length - 1 ? (8 / sc) + 'px' : '0'; });
  }
  window.addEventListener('resize', function () { if (/^#\/cetak\//.test(location.hash)) skalaPratonton(); });

  function cetakSekarang() {
    var root = document.getElementById('print-root');
    var w = $app.querySelector('.preview-wrap');
    if (w && w.querySelector('.lap-page')) {
      var c = w.cloneNode(true);
      Array.prototype.forEach.call(c.querySelectorAll('.label-page'), function (p) { p.style.zoom = ''; p.style.marginBottom = ''; });
      Array.prototype.forEach.call(c.querySelectorAll('[contenteditable]'), function (e) { e.removeAttribute('contenteditable'); });
      root.innerHTML = c.innerHTML;
    } else root.innerHTML = S.cetakHtml || '';
    setTimeout(function () { window.print(); }, 50);
  }
  window.addEventListener('afterprint', function () { var r = document.getElementById('print-root'); if (r) r.innerHTML = ''; });

  /* ---------- Scan QR ---------- */
  function renderScan() {
    $app.innerHTML = '<div class="scan-page">' +
      '<video playsinline muted></video>' +
      '<div class="scan-top"><button class="scan-btn-round" data-act="back" aria-label="Tutup scan">' + I.close + '</button><b>Scan profil murid</b><span style="width:44px"></span></div>' +
      '<div class="scan-frame" aria-hidden="true"></div>' +
      '<div class="scan-msg" data-scan-msg>Halakan kamera ke sticker QR pada buku</div>' +
    '</div>';
    var video = $app.querySelector('video'), msg = $app.querySelector('[data-scan-msg]');
    if (!window.QrScanner) { msg.textContent = 'Pembaca QR gagal dimuatkan. Muat semula app.'; msg.className = 'scan-msg err'; return; }
    var sibuk = false;
    var sc = new window.QrScanner(video, function (res) {
      if (sibuk) return;
      sibuk = true;
      var t = ambilToken(res && res.data);
      if (!t) { tunjuk('Ini bukan QR RP e-Class.', true); return lepas(); }
      cariToken(t).then(function (m) {
        if (!m) { tunjuk('Murid ini tiada dalam senarai anda.', true); return lepas(); }
        if (navigator.vibrate) navigator.vibrate(60);
        hentiScanner();
        go('#/murid/' + m.id);
      }).catch(function (e) { tunjuk(errMsg(e), true); lepas(); });
    }, { returnDetailedScanResult: true, preferredCamera: 'environment', maxScansPerSecond: 8 });
    function tunjuk(t, err) { msg.textContent = t; msg.className = 'scan-msg' + (err ? ' err' : ''); }
    function lepas() { setTimeout(function () { sibuk = false; tunjuk('Halakan kamera ke sticker QR pada buku'); }, 1800); }
    S.scanner = sc;
    if (!navigator.mediaDevices) { tunjukRalatKamera(msg, 'NotSupported', 'scan-msg'); return; }
    sc.start().then(kunciSkrin).catch(function (e) { sibuk = true; tunjukRalatKamera(msg, e, 'scan-msg'); });
  }

  async function cariToken(t) {
    var m = S.murid.filter(function (x) { return x.qr_token === t; })[0];
    if (m) return m;
    var r = await sb.from('murid').select('id').eq('qr_token', t).maybeSingle();
    if (r.error) throw r.error;
    if (r.data) await loadData(true);
    return r.data;
  }

  async function bukaToken(t) {
    var tok = ambilToken('#/m/' + t);
    var m = tok ? await cariToken(tok) : null;
    if (m) { location.replace('#/murid/' + m.id); return; }
    $app.innerHTML = '<div class="page"><div class="empty" style="margin:auto"><h2>Murid tidak dijumpai</h2><p class="sub">QR ini bukan milik murid dalam senarai anda, atau kod QR telah ditukar.</p><a class="btn" href="#/">Ke halaman utama</a></div></div>';
  }

  /* ---------- Student Profile (asas) ---------- */
  function renderMurid(id) {
    var m = S.murid.filter(function (x) { return x.id === id; })[0];
    if (!m) return go('#/');
    var links = (m.kelas_murid || []).map(function (l) { return { k: cariKelas(l.kelas_id), no: (muridKelas(l.kelas_id).filter(function (x) { return x.id === m.id; })[0] || {}).no }; }).filter(function (x) { return x.k; });
    var w = warna(links.length ? links[0].k.warna : 3);
    $app.innerHTML = '<div class="page">' +
      kepalaHalaman('back', 'Murid', '') +
      '<div class="card profil-head">' +
        '<span class="profil-av" style="background:' + w.g + ';color:' + w.fg + '">' + esc(inisial(m.nama)) + '</span>' +
        '<h1 style="font-size:22px">' + esc(m.nama) + '</h1>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:center">' + links.map(function (x) {
          return '<a class="chip" style="background:var(--tint-now);color:var(--acc)" href="#/kelas/' + x.k.id + '">' + esc(x.k.nama + (x.k.subjek ? ' · ' + x.k.subjek : '')) + '</a>'; // versi 61: nombor giliran tidak dipapar (permintaan cikgu)
        }).join('') + '</div>' +
      '</div>' +
      // Versi 56 (permintaan cikgu): kad Tindakan (PBD + Homework) dibuang dari profil. Data tidak dipadam.
      // Kod kad (muatTindakan / lukisTindakan) dikekalkan supaya mudah dipulihkan jika cikgu mahu semula.
      '<span class="section-title">Rekod</span>' +
      '<div class="card list-card">' +
        // Versi 59: kotak Kehadiran boleh ditekan → halaman semua rekod kehadiran murid + sebab.
        '<a class="list-item" style="align-items:flex-start;color:inherit;text-decoration:none" href="#/murid/' + m.id + '/hadir">' + logo('attendx', 36) + '<span class="grow" data-prof-hadir><b style="display:block">Kehadiran</b><span class="sub">Memuatkan…</span></span><span class="muted" style="align-self:center">' + I.chev + '</span></a>' +
        // Versi 55 (permintaan cikgu): kotak Buku boleh ditekan → halaman homework/buku yang BELUM selesai untuk murid ini.
        '<a class="list-item" style="align-items:flex-start;color:inherit;text-decoration:none" href="#/murid/' + m.id + '/buku">' + logo('tasktrack', 36) + '<span class="grow" data-prof-kr><b style="display:block">Buku</b><span class="sub">Memuatkan…</span></span><span class="muted" style="align-self:center">' + I.chev + '</span></a>' +
        // Versi 60 (permintaan cikgu): kotak Penilaian tidak tulis apa-apa — tekan untuk baca semua (PBD + kuiz/peperiksaan).
        '<a class="list-item" style="color:inherit;text-decoration:none" href="#/murid/' + m.id + '/nilai">' + logo('assessment', 36) + '<span class="grow"><b style="display:block">Penilaian</b></span><span class="muted">' + I.chev + '</span></a>' +
      '</div>' +
      // Versi 92 (permintaan cikgu): butang Kongsi dibuang dari profil Murid — perkongsian akan dibuat dari Report.
      (false && links.length ? '<button class="btn secondary block" data-act="kongsi-murid" data-id="' + m.id + '">' + I.share + ' Kongsi ringkasan kepada ibu bapa</button>' : '') +
      // Versi 57 (permintaan cikgu): Catatan di bawah sekali.
      // Versi 94 (permintaan cikgu): Catatan = butang buka/tutup (tertutup secara lalai); tekan → terbuka & skrol ke situ.
      '<button class="aj-sejarah-btn" data-act="cat-buka" aria-expanded="false">' + I.edit + '<span class="grow">Catatan</span><span class="chip" data-cat-bil hidden></span><span class="aj-panah">' + I.chev + '</span></button>' +
      '<div class="card stack" style="padding:14px 16px;gap:10px" data-catatan-box hidden>' +
        '<form class="row" style="gap:8px;align-items:flex-end" data-form="catatan" data-id="' + m.id + '" novalidate><textarea class="input grow catatan-in" name="teks" maxlength="500" rows="1" placeholder="cth. Lupa bawa buku, jumpa ibu bapa…" aria-label="Catatan baharu"></textarea><button class="btn" type="submit" style="min-height:48px">Simpan</button></form>' +
        '<div data-catatan><span class="sub">Memuatkan…</span></div>' +
      '</div>' +
    '</div>';
    muatHadirMurid(m.id, links);
    muatKrMurid(m.id, links);
    muatCatatan(m.id);
  }

  /* ---------- Penilaian murid (versi 60): PBD (TP Bab + TP setiap subtopik) dan kuiz/peperiksaan, ikut kelas ----------
     Dibuka dari profil Murid → Rekod → Penilaian. Baca sahaja; untuk ubah guna modul Penilaian. */
  async function renderNilaiMurid(muridId) {
    var m = S.murid.filter(function (x) { return x.id === muridId; })[0];
    if (!m) return go('#/');
    var kepala = kepalaHalaman('back', 'Penilaian', esc(m.nama));
    $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    var res = await Promise.all([
      sb.from('pbd_tp').select('item_id,tp,kelas_id,pbd_item(tajuk,urutan)').eq('murid_id', muridId).limit(1000),
      sb.from('pbd_tp_sub').select('tp,kelas_id,pbd_sub(tajuk,urutan,item_id)').eq('murid_id', muridId).limit(2000),
      sb.from('markah').select('markah,penilaian(tajuk,markah_penuh,tarikh,jenis,kelas_id)').eq('murid_id', muridId).limit(1000),
      muatGred()
    ]);
    if (location.hash !== '#/murid/' + muridId + '/nilai') return;
    var e = res[0].error || res[1].error || res[2].error;
    if (e) { $app.innerHTML = '<div class="page">' + kepala + '<div class="card empty"><p class="sub">' + esc(rangkaianGagal(e) ? 'Perlu internet untuk lihat rekod ini.' : errMsg(e)) + '</p></div></div>'; return; }
    var bab = (res[0].data || []).filter(function (x) { return x.pbd_item && cariKelas(x.kelas_id); });
    var sub = (res[1].data || []).filter(function (x) { return x.pbd_sub && cariKelas(x.kelas_id); });
    var mk = (res[2].data || []).filter(function (x) { return x.penilaian && cariKelas(x.penilaian.kelas_id); });
    var kelasIds = [];
    bab.forEach(function (x) { if (kelasIds.indexOf(x.kelas_id) < 0) kelasIds.push(x.kelas_id); });
    mk.forEach(function (x) { if (kelasIds.indexOf(x.penilaian.kelas_id) < 0) kelasIds.push(x.penilaian.kelas_id); });
    function cip(tp, kid) { var w = warnaTp(tp, kid); return '<span class="nm-tp" style="background:' + w[0] + ';color:' + w[1] + '">TP' + tp + '</span>'; }
    var html = kelasIds.map(function (kid) {
      var k = cariKelas(kid);
      var b = bab.filter(function (x) { return x.kelas_id === kid; }).sort(function (x, y) { return x.pbd_item.urutan - y.pbd_item.urutan; });
      var n = mk.filter(function (x) { return x.penilaian.kelas_id === kid; }).sort(function (x, y) { return x.penilaian.tarikh < y.penilaian.tarikh ? 1 : -1; });
      var pbd = b.length ? '<span class="section-title">PBD</span>' + b.map(function (x) {
        var s2 = sub.filter(function (y) { return y.kelas_id === kid && y.pbd_sub.item_id === x.item_id; }).sort(function (p, q) { return p.pbd_sub.urutan - q.pbd_sub.urutan; });
        return '<div class="nm-bab"><div class="nm-baris"><b>' + esc(x.pbd_item.tajuk) + '</b>' + cip(x.tp, kid) + '</div>' +
          s2.map(function (y) { return '<div class="nm-baris nm-sub"><span>' + esc(y.pbd_sub.tajuk) + '</span>' + cip(y.tp, kid) + '</div>'; }).join('') + '</div>';
      }).join('') : '';
      var nilai = n.length ? '<span class="section-title">Kuiz &amp; peperiksaan</span>' + n.map(function (x) {
        var p = x.penilaian, pc = Math.round(x.markah / p.markah_penuh * 100), g = S.gred ? gredUntuk(pc) : '';
        return '<div class="nm-baris"><span style="min-width:0"><b style="display:block">' + esc(p.tajuk) + '</b><span class="sub">' + (p.jenis === 'kuiz' ? 'Kuiz' : 'Peperiksaan') + ' · ' + esc(tarikhPendek(p.tarikh)) + '</span></span>' +
          '<span style="text-align:right;flex-shrink:0"><b>' + nomb(x.markah) + '/' + nomb(p.markah_penuh) + '</b><span class="sub" style="display:block">' + pc + '%' + (g ? ' · ' + esc(g) : '') + '</span></span></div>';
      }).join('') : '';
      return '<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;gap:8px"><b style="font-size:15px">' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</b>' + pbd + nilai + '</div>';
    }).join('');
    $app.innerHTML = '<div class="page">' + kepala + (html || '<div class="card empty"><p class="sub">Belum ada rekod PBD atau markah.</p></div>') + '</div>';
  }

  /* ---------- Kehadiran murid (versi 59): semua tarikh tidak hadir + sebab, ikut kelas & bulan ----------
     Dibuka dari profil Murid → Rekod → Kehadiran. Baca sahaja; untuk ubah rekod guna modul Kehadiran. */
  async function renderHadirMurid(muridId) {
    var m = S.murid.filter(function (x) { return x.id === muridId; })[0];
    if (!m) return go('#/');
    var kepala = kepalaHalaman('back', 'Kehadiran', esc(m.nama));
    $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    var r = await sb.from('kehadiran').select('kelas_id,tarikh,hadir,sebab').eq('murid_id', muridId).order('tarikh', { ascending: false }).limit(2000);
    if (location.hash !== '#/murid/' + muridId + '/hadir') return;
    if (r.error) { $app.innerHTML = '<div class="page">' + kepala + '<div class="card empty"><p class="sub">' + esc(rangkaianGagal(r.error) ? 'Perlu internet untuk lihat rekod ini.' : errMsg(r.error)) + '</p></div></div>'; return; }
    var data = (r.data || []).filter(function (h) { return cariKelas(h.kelas_id); }), kelasIds = [];
    data.forEach(function (h) { if (kelasIds.indexOf(h.kelas_id) < 0) kelasIds.push(h.kelas_id); });
    var thnKini = hariIni().slice(0, 4);
    var html = kelasIds.map(function (kid) {
      var k = cariKelas(kid), d = data.filter(function (h) { return h.kelas_id === kid; }), tak = d.filter(function (h) { return !h.hadir; });
      var hadir = d.length - tak.length, pct = Math.round(hadir / d.length * 100), bulan = [], ikut = {};
      tak.forEach(function (h) { var kn = h.tarikh.slice(0, 7); if (!ikut[kn]) { ikut[kn] = []; bulan.push(kn); } ikut[kn].push(h); });
      return '<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;gap:10px">' +
        '<div class="between"><b style="font-size:15px">' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</b><b style="color:' + (pct < 80 ? 'var(--danger)' : 'var(--ok)') + '">' + pct + '%</b></div>' +
        '<span class="sub">Hadir ' + hadir + ' daripada ' + d.length + ' hari direkod · tidak hadir ' + tak.length + '</span>' +
        (tak.length ? bulan.map(function (kn) {
          var thn = kn.slice(0, 4), nama = NAMA_BULAN[+kn.slice(5, 7) - 1] + (thn !== thnKini ? ' ' + thn : '');
          return '<div class="hm-bulan"><span class="section-title">' + esc(nama) + ' (' + ikut[kn].length + ')</span>' +
            ikut[kn].slice().sort(function (a, b) { return a.tarikh < b.tarikh ? -1 : 1; }).map(function (h) { return '<div class="hm-baris"><span>' + esc(tarikhPendek(h.tarikh)) + '</span><span class="hm-sebab' + (h.sebab ? '' : ' kosong') + '">' + esc(h.sebab || 'Tiada sebab') + '</span></div>'; }).join('') + '</div>';
        }).join('') : '<span class="sub">✓ Tiada rekod tidak hadir.</span>') +
      '</div>';
    }).join('');
    $app.innerHTML = '<div class="page">' + kepala + (html || '<div class="card empty"><p class="sub">Belum ada rekod kehadiran.</p></div>') + '</div>';
  }

  /* ---------- Buku murid (versi 55): semua homework Tidak siap + buku Tidak hantar untuk SEORANG murid ----------
     Dibuka dari profil Murid → Rekod → Buku. Tekan Siap / Hantar → disimpan terus (boleh tanpa internet, guna peti
     keluar yang sama dengan modul Buku), item hilang dari senarai, toast dengan Undo. */
  async function renderBukuMurid(muridId) {
    var m = S.murid.filter(function (x) { return x.id === muridId; })[0];
    if (!m) return go('#/');
    var kepala = kepalaHalaman('back', 'Belum selesai', esc(m.nama));
    $app.innerHTML = '<div class="page">' + kepala + '<p class="sub">Memuatkan…</p></div>';
    var r = await sb.from('status_tugasan').select('tugasan_id,siap,ket,tugasan(id,tajuk,tarikh,tarikh_hantar,kelas_id,jenis)').eq('murid_id', muridId).eq('siap', false).limit(1000);
    if (location.hash !== '#/murid/' + muridId + '/buku') return;
    if (r.error) { $app.innerHTML = '<div class="page">' + kepala + '<div class="card empty"><p class="sub">' + esc(rangkaianGagal(r.error) ? 'Perlu internet untuk lihat senarai ini.' : errMsg(r.error)) + '</p></div></div>'; return; }
    // rekod dalam telefon (belum dihantar) mengatasi pelayan
    var luar = {}; rekodLuar('status_tugasan', function (x) { return x.murid_id === muridId; }).forEach(function (x) { luar[x.tugasan_id] = x; });
    var item = (r.data || []).filter(function (x) {
      if (!x.tugasan || !cariKelas(x.tugasan.kelas_id)) return false;
      var o = luar[x.tugasan_id]; if (o) return !o.siap && o.ket !== 'kecuali';
      return x.ket !== 'kecuali';
    }).map(function (x) { return x.tugasan; });
    item.sort(function (a, b) { return (a.tarikh_hantar || a.tarikh) < (b.tarikh_hantar || b.tarikh) ? 1 : -1; });
    S.bukuMurid = { muridId: muridId, item: item, kepala: kepala };
    lukisBukuMurid();
  }
  function lukisBukuMurid() {
    var b = S.bukuMurid, banyakKelas = {};
    b.item.forEach(function (t) { banyakKelas[t.kelas_id] = 1; });
    var multi = Object.keys(banyakKelas).length > 1;
    function senarai(jenis, tajuk, butang) {
      var list = b.item.filter(function (t) { return (t.jenis === 'buku') === (jenis === 'buku'); });
      if (!list.length) return '';
      return '<span class="section-title">' + tajuk + ' (' + list.length + ')</span><div class="card" style="padding:4px 16px">' + list.map(function (t) {
        var k = cariKelas(t.kelas_id);
        // Versi 81 (cikgu keliru): butang navy "✓ Siap" nampak seperti status sudah siap. Kini status sebenar ditunjuk
        // dengan cip oren "✗ Belum siap / ✗ Tidak hantar", dan butang ialah tindakan bergaris "Tanda siap / Tanda hantar".
        return '<div class="bm-baris"><span class="grow" style="min-width:0"><b>' + esc(t.tajuk) + '</b><span class="sub">' + esc(t.tarikh_hantar ? labelBeriHantar(t) : labelTarikh(t.tarikh, true)) + (multi && k ? ' · ' + esc(k.nama + (k.subjek ? ' ' + k.subjek : '')) : '') + '</span>' +
          '<span class="bm-status">✗ ' + (jenis === 'buku' ? 'Tidak hantar' : 'Belum siap') + '</span></span>' +
          '<button class="btn bm-btn" data-act="bm-siap" data-id="' + t.id + '" aria-label="Tanda ' + esc(t.tajuk) + ' sebagai ' + butang.toLowerCase() + '">Tanda ' + butang.toLowerCase() + '</button></div>';
      }).join('') + '</div>';
    }
    $app.innerHTML = '<div class="page">' + b.kepala +
      (b.item.length ? '<p class="sub" style="margin:0">Bila murid sudah siap / hantar, tekan <b>Tanda siap</b> atau <b>Tanda hantar</b>. Item itu akan hilang dari senarai (boleh Undo).</p>' : '') +
      (b.item.length
        ? senarai('kr', 'Homework belum siap', 'Siap') + senarai('buku', 'Buku tidak hantar', 'Hantar')
        : '<div class="card empty"><p class="sub" style="font-size:15px">✓ Tiada homework atau buku tertunggak.</p></div>') +
    '</div>';
  }
  async function bmSiap(id) {
    var b = S.bukuMurid, t = b.item.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    b.item = b.item.filter(function (x) { return x.id !== id; });
    lukisBukuMurid();
    var res = await simpanRekod('status_tugasan', [{ tugasan_id: id, murid_id: b.muridId, siap: true, ket: null }]);
    if (S.bukuMurid !== b) return;
    if (res.error) { b.item.push(t); lukisBukuMurid(); toast('Tidak disimpan: ' + errMsg(res.error)); return; }
    maklumLuarTalian(res);
    toast((t.jenis === 'buku' ? 'Hantar: ' : 'Siap: ') + t.tajuk, async function () {
      var u = await simpanRekod('status_tugasan', [{ tugasan_id: id, murid_id: b.muridId, siap: false, ket: null }]);
      if (u.error) { toast('Undo gagal: ' + errMsg(u.error)); return; }
      if (S.bukuMurid === b) { b.item.push(t); b.item.sort(function (x, y) { return (x.tarikh_hantar || x.tarikh) < (y.tarikh_hantar || y.tarikh) ? 1 : -1; }); lukisBukuMurid(); }
    });
  }

  /* ---------- Tindakan pantas dalam Student Profile (selepas scan QR) ---------- */
  async function muatTindakan(muridId, kelasId) {
    var box = $app.querySelector('[data-tindakan]');
    if (!box) return;
    var m = S.murid.filter(function (x) { return x.id === muridId; })[0], k = cariKelas(kelasId), hari = hariIni();
    var links = (m.kelas_murid || []).map(function (l) { return cariKelas(l.kelas_id); }).filter(Boolean);
    var lamaT = S.tdk, lamaU = ubahTdk();
    var res = await Promise.all([
      { data: [], error: null },
      sb.rpc('ringkasan_tugasan', { p_kelas: k.id, p_had: 5, p_jenis: 'kr' }),
      { data: [], error: null },
      sb.rpc('ringkasan_pbd', { p_kelas: k.id }),
      sb.from('pbd_tp_sub').select('sub_id,tp').eq('murid_id', muridId).eq('kelas_id', k.id)
    ]);
    // Versi 44: TP diberi pada subtopik — senarai subtopik bagi semua Bab subjek kelas ini, ikut susunan Bab.
    var babList = res[3].data || [], babIkut = {};
    babList.forEach(function (b, i) { babIkut[b.id] = { tajuk: b.tajuk, urut: i }; });
    var rs = babList.length ? await sb.from('pbd_sub').select('id,tajuk,urutan,item_id').in('item_id', babList.map(function (b) { return b.id; })) : { data: [] };
    var subList = (rs.data || []).filter(function (x) { return babIkut[x.item_id]; }).map(function (x) { return { id: x.id, tajuk: x.tajuk, urutan: x.urutan, item_id: x.item_id, bab: babIkut[x.item_id].tajuk, babUrut: babIkut[x.item_id].urut }; })
      .sort(function (a, b) { return a.babUrut - b.babUrut || a.urutan - b.urutan; });
    if (!$app.querySelector('[data-tindakan]')) return;
    var luar = res.some(function (r) { return r.error && rangkaianGagal(r.error); });
    // kehadiran hari ini (pelayan atau salinan telefon) + rekod dalam peti
    var hadirRows = {}, adaHari = false;
    if (!res[0].error) { (res[0].data || []).forEach(function (r) { hadirRows[r.murid_id] = r; }); adaHari = (res[0].data || []).length > 0; }
    else { var c = bacaLS('et_cache_ax_' + uid() + '_' + k.id, null); if (c && c.tarikh === hari) { hadirRows = c.rows || {}; adaHari = Object.keys(hadirRows).length > 0; } }
    rekodLuar('kehadiran', function (r) { return r.kelas_id === k.id && r.tarikh === hari; }).forEach(function (r) { hadirRows[r.murid_id] = r; adaHari = true; });
    var tugasan = (res[1].data || []).concat(res[2].data || []);
    var stRes = tugasan.length ? await sb.from('status_tugasan').select('tugasan_id,siap').eq('murid_id', muridId).in('tugasan_id', tugasan.map(function (t) { return t.id; })) : { data: [] };
    var st = {}; (stRes.data || []).forEach(function (x) { st[x.tugasan_id] = x.siap; });
    rekodLuar('status_tugasan', function (r) { return r.murid_id === muridId; }).forEach(function (r) { st[r.tugasan_id] = r.siap; });
    var tpM = {}; (res[4].data || []).forEach(function (x) { tpM[x.sub_id] = x.tp; });
    S.tdk = { muridId: muridId, kelasId: k.id, hadir: hadirRows[muridId] || null, adaHari: adaHari, st: st, tugasan: { kr: res[1].data || [], buku: res[2].data || [] }, bab: subList, tp: tpM, babPilih: (S.tdk && S.tdk.kelasId === k.id && S.tdk.babPilih) || null, luar: luar, tpAsal: Object.assign({}, tpM), stAsal: Object.assign({}, st), disimpan: false, sedang: false };
    if (lamaT && lamaT.muridId === muridId && lamaT.kelasId === k.id) { // muat semula halaman yang sama: kekalkan pilihan yang belum disimpan
      lamaU.tp.forEach(function (i) { if (lamaT.tp[i]) S.tdk.tp[i] = lamaT.tp[i]; else delete S.tdk.tp[i]; });
      lamaU.st.forEach(function (i) { S.tdk.st[i] = lamaT.st[i]; });
    }
    if (!S.tdk.babPilih) { var b0 = S.tdk.bab.filter(function (b) { return !tpM[b.id]; })[0] || S.tdk.bab[0]; S.tdk.babPilih = b0 ? b0.id : null; }
    lukisTindakan(links);
  }

  function lukisTindakan(links) {
    var t = S.tdk, k = cariKelas(t.kelasId), box = $app.querySelector('[data-tindakan]');
    if (!box) return;
    if (!links) { var m = S.murid.filter(function (x) { return x.id === t.muridId; })[0]; links = (m.kelas_murid || []).map(function (l) { return cariKelas(l.kelas_id); }).filter(Boolean); }
    var h = t.hadir, tak = h && h.hadir === false;
    function seg(aktif, butang) {
      return '<div class="tdk-seg">' + butang.map(function (b) { return '<button data-act="' + b[0] + '"' + b[2] + ' aria-pressed="' + (aktif === b[3]) + '" class="' + (aktif === b[3] ? 'on ' + (b[4] || '') : '') + '">' + b[1] + '</button>'; }).join('') + '</div>';
    }
    function senaraiTugasan(jenis) {
      var kt = kataTT(jenis), list = t.tugasan[jenis];
      if (!list.length) return '<p class="sub" style="margin:0">Tiada ' + kt.label.toLowerCase() + '.</p>';
      return list.map(function (g) {
        var v = t.st[g.id];
        return '<div class="tdk-row"><span class="grow"><b>' + esc(g.tajuk) + '</b><span class="sub">' + esc(g.tarikh_hantar ? labelBeriHantar(g) : labelTarikh(g.tarikh).replace('Hari ini · ', 'Hari ini, ')) + '</span></span>' +
          seg(v === true ? 'y' : v === false ? 'n' : '', [['tdk-tg', '✓ ' + kt.ya, ' data-id="' + g.id + '" data-v="1"', 'y', 'ok'], ['tdk-tg', '✗ ' + kt.tak, ' data-id="' + g.id + '" data-v="0"', 'n', 'no']]) + '</div>';
      }).join('');
    }
    var bab = t.bab.filter(function (b) { return b.id === t.babPilih; })[0];
    box.innerHTML = '<div class="card stack tdk" style="padding:14px 16px;gap:12px">' +
      '<div class="between"><b style="font-size:16px">Tindakan</b>' + (links.length > 1 ? '' : '<span class="sub">' + esc(k.nama + (k.subjek ? ' · ' + k.subjek : '')) + '</span>') + '</div>' +
      (links.length > 1 ? '<div class="row" style="gap:6px;flex-wrap:wrap">' + links.map(function (x) { return '<button class="chip tdk-kelas' + (x.id === k.id ? ' on' : '') + '" data-act="tdk-kelas" data-id="' + x.id + '">' + esc(x.nama + (x.subjek ? ' · ' + x.subjek : '')) + '</button>'; }).join('') + '</div>' : '') +
      '<p class="sub" style="margin:-6px 0 0">Untuk murid ini sahaja. Untuk seluruh kelas, guna <b>Penilaian</b> / <b>Buku</b>.</p>' +
      (t.luar ? '<div class="luar-nota" style="padding:8px 10px">Tiada internet: tanda homework disimpan dalam telefon; PBD perlu internet.</div>' : '') +
      '<div class="stack" style="gap:6px"><span class="tdk-h">PBD</span>' +
        (t.bab.length ? '<select class="input" data-input="tdk-bab" aria-label="Pilih subtopik">' + t.bab.map(function (b, i) {
            var kepala = i === 0 || t.bab[i - 1].item_id !== b.item_id, akhir = i === t.bab.length - 1 || t.bab[i + 1].item_id !== b.item_id;
            return (kepala ? '<optgroup label="' + esc(b.bab) + '">' : '') + '<option value="' + b.id + '"' + (b.id === t.babPilih ? ' selected' : '') + '>' + esc(b.tajuk) + (t.tp[b.id] ? ' — TP' + t.tp[b.id] : '') + '</option>' + (akhir ? '</optgroup>' : '');
          }).join('') + '</select>' +
          '<div class="tp-pilih" style="--bil:' + bilTp(k.id) + '">' + senaraiTp(k.id).map(function (n) { var on = bab && t.tp[bab.id] === n, w = warnaTp(n, k.id); return '<button class="tp-btn" data-act="tdk-tp" data-v="' + n + '" aria-pressed="' + on + '" style="background:' + w[0] + ';color:' + w[1] + '"><b>TP' + n + '</b></button>'; }).join('') + '</div>' +
          '<span class="sub">Tekan TP yang sama sekali lagi untuk padam.</span>'
        : '<p class="sub" style="margin:0">Belum ada subtopik untuk subjek ini. Tambah subtopik dalam Penilaian → PBD → Bab.</p>') +
      '</div>' +
      '<div class="stack" style="gap:6px"><span class="tdk-h">Homework</span>' + senaraiTugasan('kr') + '</div>' +
      butangSimpanTdk() +
    '</div>';
  }

  async function tdkHadir(hadir, sebab) {
    var t = S.tdk, k = cariKelas(t.kelasId), hari = hariIni();
    var baris = { kelas_id: k.id, murid_id: t.muridId, tarikh: hari, hadir: hadir, sebab: hadir ? null : (sebab || null) };
    var payload = t.adaHari ? [baris] : muridKelas(k.id).map(function (m) { return m.id === t.muridId ? baris : { kelas_id: k.id, murid_id: m.id, tarikh: hari, hadir: true, sebab: null }; });
    var lama = t.hadir, adaLama = t.adaHari;
    t.hadir = baris; t.adaHari = true; lukisTindakan();
    var r = await simpanRekod('kehadiran', payload);
    if (r.error) { t.hadir = lama; t.adaHari = adaLama; lukisTindakan(); toast('Tidak disimpan: ' + errMsg(r.error)); return; }
    maklumLuarTalian(r);
    toast(hadir ? 'Ditanda hadir.' : 'Ditanda tidak hadir' + (sebab ? ' (' + sebab + ')' : '') + '.' + (!adaLama ? ' Murid lain dikira hadir.' : ''));
    var m = S.murid.filter(function (x) { return x.id === t.muridId; })[0];
    muatHadirMurid(t.muridId, (m.kelas_murid || []).map(function (l) { return { k: cariKelas(l.kelas_id) }; }).filter(function (x) { return x.k; }));
  }

  // Tekan TP / Siap hanya MEMILIH. Simpan berlaku bila guru tekan butang Simpan (permintaan cikgu, versi 18).
  function ubahTdk() {
    var t = S.tdk; if (!t) return { tp: [], st: [] };
    var ids = {}; Object.keys(t.tp).concat(Object.keys(t.tpAsal)).forEach(function (i) { ids[i] = 1; });
    return {
      tp: Object.keys(ids).filter(function (i) { return (t.tp[i] || null) !== (t.tpAsal[i] || null); }),
      st: Object.keys(t.st).filter(function (i) { return t.st[i] !== t.stAsal[i]; })
    };
  }
  function kiraUbahTdk() { var u = ubahTdk(); return u.tp.length + u.st.length; }
  function butangSimpanTdk() { // baris status (simpan terus; butang hanya muncul jika gagal)
    var t = S.tdk, n = kiraUbahTdk();
    if (t.sedang) return '<div class="tdk-st">Menyimpan…</div>';
    if (n) return '<button class="btn block" data-act="tdk-simpan">Cuba lagi (' + n + ' belum disimpan)</button>';
    if (t.disimpan) return '<div class="tdk-ok" role="status">' + (t.disimpan === 'luar' ? '⏳ Disimpan dalam telefon — dihantar bila ada internet' : '✓ Disimpan') + '</div>';
    return '<div class="tdk-st">Disimpan terus bila ditekan.</div>';
  }
  function tdkTugasan(tugasanId, siap) {
    var t = S.tdk; t.st[tugasanId] = siap; simpanTdk();
  }
  function tdkTp(n) {
    var t = S.tdk, id = t.babPilih;
    if (!id) return;
    if (t.tp[id] === n) delete t.tp[id]; else t.tp[id] = n;
    simpanTdk();
  }
  async function simpanTdk() {
    var t = S.tdk, u = ubahTdk(), gagal = [], luar = false;
    if (t.sedang) { t.lagi = true; lukisTindakan(); return; } // tekanan cepat: simpan selepas yang ini siap
    if (!u.tp.length && !u.st.length) { lukisTindakan(); return; }
    t.sedang = true; t.lagi = false; lukisTindakan();
    var stNilai = {}, tpNilai = {}; // nilai yang dihantar sekarang (guru mungkin tekan lagi semasa menunggu)
    u.st.forEach(function (id) { stNilai[id] = t.st[id]; }); u.tp.forEach(function (id) { tpNilai[id] = t.tp[id] || null; });
    if (u.st.length) {
      var r1 = await simpanRekod('status_tugasan', u.st.map(function (id) { return { tugasan_id: id, murid_id: t.muridId, siap: stNilai[id] }; }));
      if (r1.error) gagal.push('Homework: ' + errMsg(r1.error));
      else { u.st.forEach(function (id) { t.stAsal[id] = stNilai[id]; }); if (r1.luar) luar = true; }
    }
    var naik = u.tp.filter(function (id) { return tpNilai[id]; }), padam = u.tp.filter(function (id) { return !tpNilai[id]; });
    if (naik.length) {
      var r2 = await sb.from('pbd_tp_sub').upsert(naik.map(function (id) { return { sub_id: id, murid_id: t.muridId, kelas_id: t.kelasId, tp: tpNilai[id] }; }), { onConflict: 'sub_id,murid_id' });
      if (r2.error) gagal.push('PBD: ' + errMsg(r2.error)); else naik.forEach(function (id) { t.tpAsal[id] = tpNilai[id]; });
    }
    if (padam.length) {
      var r3 = await sb.from('pbd_tp_sub').delete().eq('murid_id', t.muridId).in('sub_id', padam);
      if (r3.error) gagal.push('PBD: ' + errMsg(r3.error)); else padam.forEach(function (id) { delete t.tpAsal[id]; });
    }
    if (S.tdk !== t) return; // guru sudah tukar halaman
    t.sedang = false;
    t.disimpan = gagal.length ? false : (luar ? 'luar' : true);
    lukisTindakan();
    if (t.lagi && !gagal.length) { simpanTdk(); return; }
    if (gagal.length) toast('Belum disimpan — ' + gagal[0] + '. Tekan Cuba lagi.');
    else { if (!luar) tandaDisimpan(); kemasPetunjukOutbox(); }
    var m = S.murid.filter(function (x) { return x.id === t.muridId; })[0];
    muatKrMurid(t.muridId, (m.kelas_murid || []).map(function (l) { return { k: cariKelas(l.kelas_id) }; }).filter(function (x) { return x.k; }));
    muatAsMurid(t.muridId);
  }
  function tinggalTdk() {
    return !S.tdk || !kiraUbahTdk() || confirm('Ada ' + kiraUbahTdk() + ' perubahan belum disimpan dalam kad Tindakan.\nTinggalkan tanpa simpan?');
  }

  /* ---------- Catatan murid ---------- */
  async function muatCatatan(muridId) {
    var r = await sb.from('catatan').select('id,teks,dicipta').eq('murid_id', muridId).order('dicipta', { ascending: false }).limit(20);
    var el = $app.querySelector('[data-catatan]');
    if (!el) return;
    if (r.error) { el.innerHTML = '<span class="sub">' + esc(errMsg(r.error)) + '</span>'; return; }
    var list = r.data || [];
    var bil = $app.querySelector('[data-cat-bil]');
    if (bil) { bil.textContent = list.length; bil.hidden = !list.length; bil.style.cssText = 'background:var(--tint-now);color:var(--acc)'; }
    el.innerHTML = list.length ? list.map(function (c) {
      var d = new Date(c.dicipta);
      return '<div class="catatan-row"><span class="grow"><span style="display:block;white-space:pre-wrap">' + esc(c.teks) + '</span><span class="sub">' + esc(labelTarikh(isoTarikh(d), true).replace('Hari ini · ', 'Hari ini, ')) + ' · ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + '</span></span><button class="icon-sm" data-act="catatan-padam" data-id="' + c.id + '" aria-label="Padam catatan">' + I.trash + '</button></div>';
    }).join('') : '<span class="sub">Belum ada catatan.</span>';
  }
  async function simpanCatatan(form) {
    var teks = form.teks.value.trim(), btn = form.querySelector('[type=submit]');
    if (!teks) { form.teks.focus(); return; }
    btn.disabled = true;
    var r = await sb.from('catatan').insert({ murid_id: form.dataset.id, teks: teks });
    btn.disabled = false;
    if (r.error) { toast('Tidak disimpan: ' + errMsg(r.error)); return; }
    form.teks.value = ''; toast('Catatan disimpan.'); muatCatatan(form.dataset.id);
  }

  async function muatHadirMurid(muridId, links) {
    var r = await sb.from('kehadiran').select('kelas_id,tarikh,hadir,sebab').eq('murid_id', muridId).order('tarikh', { ascending: false }).limit(1000);
    var el = $app.querySelector('[data-prof-hadir]');
    if (!el) return;
    if (r.error) { el.innerHTML = '<b style="display:block">Kehadiran</b><span class="error">' + esc(errMsg(r.error)) + '</span>'; return; }
    var data = r.data || [];
    if (!data.length) { el.innerHTML = '<b style="display:block">Kehadiran</b><span class="sub">Belum ada rekod kehadiran.</span>'; return; }
    var perKelas = links.map(function (x) {
      var d = data.filter(function (h) { return h.kelas_id === x.k.id; });
      var hadir = d.filter(function (h) { return h.hadir; }).length;
      return { k: x.k, jumlah: d.length, hadir: hadir };
    }).filter(function (x) { return x.jumlah > 0; });
    // Versi 58 (permintaan cikgu): tarikh tidak hadir diringkaskan — dikumpul ikut bulan (terbaru dahulu),
    // hari dalam bulan ditulis menaik, cth. "Dis: 1 · Nov: 3, 5, 12". Tahun ditulis jika bukan tahun ini.
    var tak = data.filter(function (h) { return !h.hadir; }), thnKini = hariIni().slice(0, 4), bulan = [], ikut = {};
    tak.forEach(function (h) {
      var kunci = h.tarikh.slice(0, 7);
      if (!ikut[kunci]) { ikut[kunci] = []; bulan.push(kunci); }
      ikut[kunci].push(h);
    });
    var ringkas = bulan.map(function (kunci) {
      var thn = kunci.slice(0, 4), nama = NAMA_BULAN[+kunci.slice(5, 7) - 1] + (thn !== thnKini ? ' ' + thn : '');
      var hari = ikut[kunci].slice().sort(function (a, b) { return a.tarikh < b.tarikh ? -1 : 1; }).map(function (h) { return +h.tarikh.slice(8, 10); }); // versi 59: sebab dibaca dalam halaman Kehadiran murid
      return '<b>' + esc(nama) + ':</b> ' + esc(hari.join(', '));
    }).join(' · ');
    el.innerHTML = '<b style="display:block">Kehadiran</b>' +
      perKelas.map(function (x) {
        var pct = Math.round(x.hadir / x.jumlah * 100);
        return '<span class="sub" style="display:block">' + esc(x.k.nama + (x.k.subjek ? ' · ' + x.k.subjek : '')) + ': <b style="color:' + (pct < 80 ? 'var(--danger)' : 'var(--ok)') + '">' + pct + '%</b> (' + x.hadir + '/' + x.jumlah + ')</span>';
      }).join('') +
      (tak.length ? '<span class="sub" style="display:block;margin-top:6px">Tidak hadir (' + tak.length + '): ' + ringkas + '</span>' : '<span class="sub" style="display:block;margin-top:6px">Tiada rekod tidak hadir.</span>');
  }

  async function muatKrMurid(muridId, links) {
    var r = await sb.from('status_tugasan').select('siap,ket,tugasan(tajuk,tarikh,kelas_id,jenis)').eq('murid_id', muridId).limit(1000);
    var el = $app.querySelector('[data-prof-kr]');
    if (!el) return;
    if (r.error) { el.innerHTML = '<b style="display:block">Buku</b><span class="error">' + esc(errMsg(r.error)) + '</span>'; return; }
    var semua = (r.data || []).filter(function (x) { return x.tugasan; });
    var data = semua.filter(function (x) { return x.tugasan.jenis !== 'buku'; });
    var bukuTak = semua.filter(function (x) { return x.tugasan.jenis === 'buku' && !x.siap && x.ket !== 'kecuali'; }).sort(function (a, b) { return a.tugasan.tarikh < b.tugasan.tarikh ? 1 : -1; });
    var nBuku = bukuTak.length ? '<span class="sub" style="display:block;margin-top:6px"><b>Buku tidak hantar:</b> ' + bukuTak.slice(0, 5).map(function (h) { return esc(h.tugasan.tajuk); }).join(', ') + (bukuTak.length > 5 ? ' dan ' + (bukuTak.length - 5) + ' lagi' : '') + '</span>' : '';
    if (!data.length) { el.innerHTML = '<b style="display:block">Buku</b><span class="sub">Belum ada rekod homework.</span>' + nBuku; return; }
    var perKelas = links.map(function (x) {
      var d = data.filter(function (h) { return h.tugasan.kelas_id === x.k.id; });
      return { k: x.k, jumlah: d.length, siap: d.filter(function (h) { return h.siap; }).length };
    }).filter(function (x) { return x.jumlah > 0; });
    var tak = data.filter(function (h) { return !h.siap; }).sort(function (a, b) { return a.tugasan.tarikh < b.tugasan.tarikh ? 1 : -1; });
    el.innerHTML = '<b style="display:block">Buku</b>' +
      perKelas.map(function (x) {
        return '<span class="sub" style="display:block">' + esc(x.k.nama + (x.k.subjek ? ' · ' + x.k.subjek : '')) + ': <b>' + x.siap + '/' + x.jumlah + '</b> siap</span>';
      }).join('') +
      (tak.length ? '<span class="sub" style="display:block;margin-top:6px;color:var(--oren)"><b>Belum siap:</b> ' + tak.slice(0, 5).map(function (h) { return esc(h.tugasan.tajuk); }).join(', ') + (tak.length > 5 ? ' dan ' + (tak.length - 5) + ' lagi' : '') + '</span>' : '<span class="sub" style="display:block;margin-top:6px">Tiada homework tertunggak.</span>') + nBuku;
  }

  async function muatAsMurid(muridId) {
    var res = await Promise.all([
      sb.from('pbd_tp').select('tp,kelas_id,pbd_item(tajuk,urutan,subjek)').eq('murid_id', muridId).limit(1000),
      sb.from('markah').select('markah,penilaian(tajuk,markah_penuh,tarikh,jenis)').eq('murid_id', muridId).limit(1000)
    ]);
    var el = $app.querySelector('[data-prof-as]');
    if (!el) return;
    var e = res[0].error || res[1].error;
    if (e) { el.innerHTML = '<b style="display:block">Penilaian</b><span class="error">' + esc(errMsg(e)) + '</span>'; return; }
    var tp = (res[0].data || []).filter(function (x) { return x.pbd_item; }).sort(function (a, b) { return a.pbd_item.urutan - b.pbd_item.urutan; });
    var mk = (res[1].data || []).filter(function (x) { return x.penilaian; }).sort(function (a, b) { return a.penilaian.tarikh < b.penilaian.tarikh ? 1 : -1; });
    if (!tp.length && !mk.length) { el.innerHTML = '<b style="display:block">Penilaian</b><span class="sub">Belum ada rekod PBD atau markah.</span>'; return; }
    el.innerHTML = '<b style="display:block">Penilaian</b>' +
      (tp.length ? '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">' + tp.map(function (x) {
        var w = warnaTp(x.tp, x.kelas_id);
        return '<span class="chip" style="background:' + w[0] + ';color:' + w[1] + '" title="' + esc(x.pbd_item.tajuk) + '">' + esc(x.pbd_item.tajuk.length > 22 ? x.pbd_item.tajuk.slice(0, 21) + '…' : x.pbd_item.tajuk) + ' · TP' + x.tp + '</span>';
      }).join('') + '</div>' : '') +
      (mk.length ? '<span class="sub" style="display:block;margin-top:6px">' + mk.slice(0, 5).map(function (x) {
        return esc(x.penilaian.tajuk) + ': <b>' + nomb(x.markah) + '/' + nomb(x.penilaian.markah_penuh) + '</b> (' + Math.round(x.markah / x.penilaian.markah_penuh * 100) + '%)';
      }).join('<br>') + '</span>' : '');
  }

  async function janaQrBaru(id) {
    var m = S.murid.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    if (!window.confirm('Jana QR baharu untuk ' + m.nama + '? Sticker lama terus tidak boleh digunakan, dan sticker baharu perlu dicetak.')) return;
    var r = await sb.from('murid').update({ qr_token: tokenBaru() }).eq('id', id);
    if (r.error) { toast(errMsg(r.error)); return; }
    await loadData(true);
    toast('QR baharu dijana. Cetak semula sticker murid ini.');
    editMurid(id); // papar QR baharu dalam sheet yang sama
  }

  /* ---------- Tindakan (klik) ---------- */
  var ACT = {
    'google': function () { masukGoogle(); },
    'sej-buka': function (el) {
      var panel = el.parentNode.querySelector('.subjek-panel'), buka = panel.hidden;
      panel.hidden = !buka; el.setAttribute('aria-expanded', String(buka));
      if (buka) { var on = panel.querySelector('[aria-selected=true]'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    },
    'subjek-buka': function (el) {
      var box = el.closest('[data-subjek-pilih]'), panel = box.querySelector('.subjek-panel');
      if (!panel.hidden) { tutupSubjek(box); return; }
      panel.hidden = false; el.setAttribute('aria-expanded', 'true');
      var cari = box.querySelector('[data-subjek-cari]'); cari.value = '';
      senaraiSubjek(box);
      setTimeout(function () { cari.focus(); }, 30);
    },
    'reload': function () { S.loaded = false; route(); },
    'auth-tab': function (el) { S.authTab = el.dataset.tab; renderAuth(); },
    'ke-masuk': function () { S.authTab = 'masuk'; renderAuth(); },
    'lupa': function () { lupaLaluan(); },
    'keluar': async function () {
      var c = kiraOutbox();
      if ((c.tunggu || c.gagal) && !confirm((c.tunggu + c.gagal) + ' rekod belum dihantar dan akan HILANG jika anda log keluar sekarang.\nTekan Batal, sambung ke internet, dan tunggu rekod dihantar dahulu.\n\nLog keluar juga?')) return;
      padamCacheTelefon();
      await sb.auth.signOut(); S.profil = null; S.loaded = false; S.kelas = []; S.murid = []; location.hash = '#/'; renderAuth(); },
    'semak-status': async function () { await ensureProfil(true); route(); },
    'mod': function () { pref.set('mod', isMod('dark') ? 'light' : 'dark'); applyTheme(); route(); },
    'tema': function () { sheetTema(); },
    'set-mod': function (el) { pref.set('mod', el.dataset.mod); applyTheme(); sheetTema(); rerenderBelakang(); },
    'sheet-close': function () { closeSheet(); },
    'jd-isi': function (el) { sheetIsiJadual(el); },
    'jd-panjang': function (el) { ubahPanjangJadual(el); },
    'jd-kosongkan': function (el) { kosongkanJadual(el.dataset.id); },
    'jd-tetapan': function () { sheetTetapanJadual(); },
    'jd-kira': function (el) { kiraSemulaMasa(el.closest('form')); },
    'hj-hari': function (el) { S.homeHari = +el.dataset.h; var b = $app.querySelector('[data-home-jadual]'); if (b && S.homeJd) b.innerHTML = htmlJadualUtama(); },
    'aj-rekod': function () { sheetRekodAjar(); },
    'aj-tanda': function (el) { tandaAjar(el.dataset.id); },
    'aj-bab': function (el) {
      var aj = S.aj; if (!aj) return;
      aj.bukaBab = aj.bukaBab || {};
      aj.bukaBab[el.dataset.id] = el.getAttribute('aria-expanded') !== 'true';
      var y = window.scrollY; lukisPengajaran(); window.scrollTo(0, y);
    },
    'aj-padam': function (el) { padamPengajaran(el.dataset.id); },
    'nf-ditangani': function (el) {
      S.nfBuka = !S.nfBuka;
      var m = location.hash.split('/');
      Promise.resolve(renderNotif(m[2], m[3])).then(function () {
        var b = S.nfBuka && $app.querySelector('[data-act=nf-ditangani]');
        if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    'belum-buka': function (el) {
      var box = $app.querySelector('[data-belum-box]'); if (!box) return;
      var buka = box.hidden; box.hidden = !buka;
      el.setAttribute('aria-expanded', String(buka));
      var pn = el.querySelector('.aj-panah'); if (pn) pn.classList.toggle('buka', buka);
    },
    'cat-buka': function (el) {
      var box = $app.querySelector('[data-catatan-box]'); if (!box) return;
      var buka = box.hidden; box.hidden = !buka;
      el.setAttribute('aria-expanded', String(buka));
      var pn = el.querySelector('.aj-panah'); if (pn) pn.classList.toggle('buka', buka);
      if (buka) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    'aj-sejarah': function () {
      if (!S.aj) return;
      S.aj.buka = !S.aj.buka; lukisPengajaran();
      var b = $app.querySelector(S.aj.buka ? '[data-act=aj-sejarah]' : null);
      if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    'sheet-close-bg': function (el, e) { if (e.target === el) closeSheet(); },
    'tambah-kelas': function () { sheetKelasBaru(); },
    'pilih-warna': function (el) {
      var wrap = el.closest('form');
      wrap.querySelectorAll('.swatch').forEach(function (s) { s.setAttribute('aria-pressed', String(s === el)); });
      wrap.querySelector('input[name=warna]').value = el.dataset.warna;
    },
    'pin': async function (el) {
      var k = cariKelas(el.dataset.id); if (!k) return;
      var baru = !k.disemat; k.disemat = baru;
      var list = $app.querySelector('[data-home-list]'); if (list) list.innerHTML = homeList();
      var r = await sb.from('kelas').update({ disemat: baru }).eq('id', k.id);
      if (r.error) { k.disemat = !baru; toast(errMsg(r.error)); if (list) list.innerHTML = homeList(); }
    },
    'scan': function () { go('#/scan'); },
    'bm-siap': function (el) { bmSiap(el.dataset.id); },
    'back': function () { if ((S.langkah || 0) > 1) history.back(); else go('#/'); }, // jangan keluar dari app jika halaman ini dibuka terus
    'cetak': function () { cetakSekarang(); },
    'garis-panduan': function (el) { var w = $app.querySelector('.preview-wrap'); if (w) { w.classList.toggle('guides'); el.setAttribute('aria-pressed', String(w.classList.contains('guides'))); } },
    'jana-qr': function (el) { janaQrBaru(el.dataset.id); },
    'alert': function () { toast('Akan aktif selepas modul Buku siap.'); },
    'notif': function (el) { sheetNotif(el.dataset.id, el.dataset.jenis); },
    'tangani': function (el) { sheetTangani(el.dataset.id, el.dataset.jenis, el.dataset.murid); },
    'an-tab': function (el) {
      var t = el.dataset.t; S.anTab = t;
      document.querySelectorAll('[data-act="an-tab"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); });
      document.querySelectorAll('.an-panel').forEach(function (p) { p.hidden = p.dataset.panel !== t; });
      el.scrollIntoView({ inline: 'center', block: 'nearest' });
    },
    'an-tempoh': function (el) { location.replace('#/modul/analisis/' + el.dataset.id + '/' + el.dataset.t); },
    'an-had': function () { sheetHad(); },
    'lapor-selesai': async function (el) {
      var r = await sb.from('laporan_masalah').update({ selesai: true }).eq('id', el.dataset.id);
      if (r.error) { toast(errMsg(r.error)); return; }
      muatLaporAdmin();
    },
    'amaran-asal': function (el) {
      var f = el.closest('form');
      NOTIF.forEach(function (n) { n.hadAsal.forEach(function (x, j) { f['n_' + n.id + '_' + j].value = x; }); });
      Object.keys(HAD_ASAL).forEach(function (k) { f[k].value = HAD_ASAL[k]; });
    },
    'had-asal': function (el) { var f = el.closest('form'); Object.keys(HAD_ASAL).forEach(function (k) { f[k].value = HAD_ASAL[k]; }); },
    'an-laporan': function () { sheetLaporan(); },
    'eksport-csv': function (el) { eksportCsv(el); },
    'outbox': function () { sheetOutbox(); },
    'outbox-hantar': async function () { closeSheet(); await hantarOutbox(true); },
    'outbox-buang': function () { if (!confirm('Buang rekod yang ditolak? Ia tidak boleh dikembalikan.')) return; tulisOutbox(bacaOutbox().filter(function (x) { return !x.gagal; })); closeSheet(); kemasPetunjukOutbox(); toast('Rekod yang ditolak dibuang.'); },
    'gred': function () { sheetGred(); },
    'gred-kosong': function (el) { simpanGred(el.closest('form'), true); },
    'kongsi-murid': function (el) { pilihKelasKongsi(el.dataset.id); },
    'kongsi-kelas': function (el) { var m = S.murid.filter(function (x) { return x.id === el.dataset.id; })[0]; sediaKongsi(m, cariKelas(el.dataset.kelas)); },
    'kongsi-fail': function () { var f = S.failKongsi; if (!f) return; if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {}); else { muatTurun(f); toast('Gambar dimuat turun. Hantar melalui WhatsApp.'); } },
    'muat-fail': function () { if (S.failKongsi) muatTurun(S.failKongsi); },
    'kongsi-csv': function () { var f = S.failCsv; if (!f) return; navigator.share({ files: [f], title: f.name }).then(closeSheet).catch(function (e) { if (!/Abort/i.test(String(e && e.name))) { muatTurun(f); closeSheet(); } }); },
    'muat-csv': function () { if (S.failCsv) muatTurun(S.failCsv); closeSheet(); },
    'salin-pautan': function () { var u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast('Pautan disalin. Tampal dalam pelayar.'); }).catch(function () { window.prompt('Salin pautan ini:', u); }); },
    'as-tab': function (el) { location.replace('#/modul/assessment/' + el.dataset.id + '/' + el.dataset.tab); },
    'pbd-tulis': function (el) { sheetTulisBab(el.dataset.id); },
    'pbd-ubah': function () { sheetUbahBab(); },
    'pbd-padam': function () { padamBab(); },
    'tp-pilih': function (el) { S.pbd.pilih = +el.dataset.tp; lukisPbd(); },
    'pbd-mod': function (el) { S.pbd.mod = el.dataset.v; lukisPbd(); },
    'bil-tp': function (el) { var f = el.closest('form'); f.bil_tp.value = el.dataset.v; f.querySelectorAll('[data-act="bil-tp"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); },
    'pbd-sub-tambah': function () { sheetTulisSub(); },
    'pbd-sub-urus': function () { sheetUrusSub(); },
    'pbd-sub-ubah': function (el) { sheetUbahSub(el.dataset.id); },
    'pbd-sub-padam': function (el) { padamSub(el.dataset.id || (S.pbd.sub && S.pbd.sub.id)); },
    'tp-semua-lajur': function (el) {
      var p = S.pbd, id = el.dataset.id, c = p.sel[id] || {};
      var list = muridKelas(p.kelasId).filter(function (m) { return !c[m.id]; }).map(function (m) { return [id, m.id, p.pilih]; });
      if (list.length) simpanSel(list);
    },
    'tp-semua': function () { var p = S.pbd; simpanTp(muridKelas(p.kelasId).filter(function (m) { return !p.rows[m.id]; }).map(function (m) { return [m.id, p.pilih]; })); },
    'nilai-baru': function (el) { sheetPenilaian(el.dataset.id, el.dataset.jenis); },
    'nilai-ubah': function () { sheetPenilaian(S.nilai.kelasId, null, S.nilai.p); },
    'nilai-padam': function () { padamPenilaian(); },
    'tt-baru': function (el) { sheetTugasanBaru(el.dataset.id, null, el.dataset.jenis); },
    'tt-tab': function (el) { location.replace('#/modul/tasktrack/' + el.dataset.id + '/' + el.dataset.tab); },
    'tt-ubah': function () { sheetTugasanBaru(S.tt.kelasId, S.tt.tugasan); },
    'tt-padam': function () { padamTugasan(); },
    'buku-kutip': function () { sheetKutipBuku(); },
    'buku-ubah': function () { sheetUbahBuku(); },
    'buku-padam': function () { padamBuku(); },
    'buku-tambah': function (el) { sheetTambahBuku(el.dataset.id); },
    'kutipan-menu': function (el) { sheetKutipanMenu(el.dataset.id); },
    'kutipan-padam': function (el) { padamKutipan(el.dataset.id); },
    'buku-paparan': function (el) { location.replace('#/buku/' + S.buku.kelasId + '/' + encodeURIComponent(S.buku.kunci) + (el.dataset.v === 'jadual' ? '/jadual' : '')); },
    'buku-st': function (el) { var w = ST_BUKU[el.dataset.st]; closeSheet(); simpanStatus([[el.dataset.id, w.siap, w.ket]]); },
    'tt-semua': function () { var tt = S.tt; simpanStatus(muridKelas(tt.kelasId).filter(function (m) { return tt.rows[m.id] === undefined; }).map(function (m) { return [m.id, true]; })); },
    'tt-kutip': function () { sediaBunyi(); go('#/kutip/' + S.tt.kelasId + '/' + S.tt.tugasan.id); },
    'kutip-selesai': function () { selesaiKutip(); },
    'kutip-tutup': function () { hentiScanner(); go('#/modul/tasktrack/' + S.tt.kelasId + '/' + S.tt.tugasan.id); },
    'ax-semua': function () { simpanSemuaHadir(); },
    'ax-pilih': function (el) { closeSheet(); setHadir(el.dataset.id, el.dataset.hadir === '1', el.dataset.sebab || null); },
    'senarai-murid': function (el) { go('#/modul/murid/' + el.dataset.id); },
    'profil-murid': function (el) { go('#/murid/' + el.dataset.id); },
    'tdk-kelas': function (el) { if (!tinggalTdk()) return; S.kelasTerakhir = el.dataset.id; S.tdk = null; muatTindakan(location.hash.split('/')[2], el.dataset.id); },
    'tdk-hadir': function (el) { var on = el.getAttribute('aria-pressed') === 'true'; if (on) return; tdkHadir(el.dataset.v === '1', null); },
    'tdk-sebab': function (el) { var h = S.tdk.hadir; tdkHadir(false, h && h.sebab === el.dataset.v ? null : el.dataset.v); },
    'tdk-tg': function (el) { tdkTugasan(el.dataset.id, el.dataset.v === '1'); },
    'tdk-tp': function (el) { tdkTp(+el.dataset.v); },
    'tdk-simpan': function () { simpanTdk(); },
    'catatan-padam': async function (el) {
      if (!confirm('Padam catatan ini? Tidak boleh dikembalikan.')) return;
      var r = await sb.from('catatan').delete().eq('id', el.dataset.id);
      if (r.error) { toast(errMsg(r.error)); return; }
      toast('Catatan dipadam.'); muatCatatan(location.hash.split('/')[2]);
    },
    'edit-murid': function (el) { editMurid(el.dataset.id); },
    'buang-murid': function (el) { buangMurid(el.dataset.id, el.dataset.kelas); },
    'padam-kelas': async function (el) {
      var k = cariKelas(el.dataset.id); if (!k) return;
      if (!window.confirm('Padam kelas "' + k.nama + (k.subjek ? ' · ' + k.subjek : '') + '"? Semua rekod kelas ini akan dipadam dan tidak boleh dikembalikan.')) return;
      var r = await sb.from('kelas').delete().eq('id', k.id);
      if (r.error) { toast(errMsg(r.error)); return; }
      await loadData(true); toast('Kelas dipadam.'); go('#/urus/kelas');
    },
    'salin-kod': function (el) {
      var kod = el.dataset.kod;
      if (navigator.clipboard) navigator.clipboard.writeText(kod).then(function () { toast('Kod disalin.'); }, function () { toast('Kod: ' + kod); });
      else toast('Kod: ' + kod);
    },
    'tukar-kod': async function () {
      if (!window.confirm('Tukar kod pendaftaran? Kod lama terus tidak boleh digunakan.')) return;
      var r = await sb.rpc('tukar_kod', { kod_baru: null });
      if (r.error) { toast(errMsg(r.error)); return; }
      toast('Kod baharu: ' + r.data); muatKod();
    },
    'status-guru': async function (el) {
      var r = await sb.rpc('tetap_status_guru', { guru: el.dataset.id, status_baru: el.dataset.status });
      if (r.error) { toast(errMsg(r.error)); return; }
      toast(el.dataset.status === 'lulus' ? 'Guru diluluskan.' : 'Status guru dikemas kini.'); muatGuru();
    }
  };

  function rerenderBelakang() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    if (!h[0]) renderHome();
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var fn = ACT[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A') e.preventDefault();
    fn(el, e);
  });

  // Kepala halaman: tekan logo atau tajuk = sama seperti butang Kembali (sasaran lebih besar untuk ibu jari).
  function butangKembali(row) {
    var b = row && row.firstElementChild;
    return b && b.matches('.icon-btn[aria-label^="Kembali"]') ? b : null;
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('a,button,input,select,textarea,label,[data-act]')) return;
    var row = e.target.closest('.row');
    while (row && !butangKembali(row)) row = row.parentElement && row.parentElement.closest('.row');
    var b = butangKembali(row);
    if (b && e.target !== row) b.click(); // ruang kosong di hujung baris tidak dikira
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset.input === 'cari') {
      S.q = el.value;
      var list = $app.querySelector('[data-home-list]');
      if (list) list.innerHTML = homeList();
    } else if (el.dataset.input === 'cari-murid') {
      var box = $app.querySelector('[data-murid-list]');
      if (box) box.innerHTML = senaraiMuridHtml(el.dataset.id, el.value.trim());
    } else if (el.dataset.input === 'tdk-bab' && S.tdk) {
      S.tdk.babPilih = el.value; lukisTindakan();
    }
  });

  /* ---------- Borang ---------- */
  var FORM = {
    'guna-kod': submitGunaKod,
    'tugasan': simpanTugasan,
    'catatan': simpanCatatan,
    'kutip-buku': simpanKutipBuku,
    'buku-nama': simpanNamaBuku,
    'buku-tambah': simpanTambahBuku,
    'kutipan-tarikh': simpanTarikhKutipan,
    'tangani': simpanTangani,
    'jadual': simpanJadual,
    'jadual-tetapan': simpanTetapanJadual,
    'pengajaran': simpanPengajaran,
    'pbd-tulis': simpanBab,
    'gred': function (form) { return simpanGred(form, false); },
    'had': simpanHad,
    'amaran': simpanAmaran,
    'lapor': hantarLapor,
    'penilaian': simpanPenilaian,
    'pbd-sub-tulis': simpanSub,
    'pbd-sub-ubah': simpanUbahSub,
    'pbd-ubah': async function (form) {
      var err = form.querySelector('[data-err]'), t = form.tajuk.value.trim();
      if (!t) { err.textContent = 'Tajuk tidak boleh kosong.'; return; }
      var r = await sb.from('pbd_item').update({ tajuk: t }).eq('id', S.pbd.item.id);
      if (r.error) { err.textContent = errMsg(r.error); return; }
      S.pbd.item.tajuk = t; closeSheet(); lukisPbd(); toast('Tajuk dikemas kini.');
    },
    'masuk': submitMasuk,
    'daftar': submitDaftar,
    'laluan-baru': async function (form) {
      var err = form.querySelector('[data-err]'), v = form.laluan.value;
      if (v.length < 6) { err.textContent = 'Kata laluan mesti sekurang-kurangnya 6 aksara.'; return; }
      var r = await sb.auth.updateUser({ password: v });
      if (r.error) { err.textContent = errMsg(r.error); return; }
      S.recovery = false; toast('Kata laluan dikemas kini.'); route();
    },
    'kelas-baru': async function (form) {
      var err = form.querySelector('[data-err]'), btn = form.querySelector('[type=submit]');
      var nama = form.nama.value.trim(), subjek = form.subjek.value.trim(), w = parseInt(form.warna.value, 10) || 0;
      if (!nama) { err.textContent = 'Isi nama kelas.'; return; }
      btn.disabled = true;
      var r = await sb.from('kelas').insert({ nama: nama, subjek: subjek, warna: w }).select('id').single();
      btn.disabled = false;
      if (r.error) { err.textContent = errMsg(r.error); return; }
      await loadData(true); closeSheet(); toast('Kelas ditambah. Masukkan senarai murid.'); go('#/urus/kelas/' + r.data.id + '/tambah');
    },
    'kelas-edit': async function (form) {
      var err = form.querySelector('[data-err]');
      var nama = form.nama.value.trim();
      if (!nama) { err.textContent = 'Isi nama kelas.'; return; }
      var r = await sb.from('kelas').update({ nama: nama, subjek: form.subjek.value.trim(), warna: parseInt(form.warna.value, 10) || 0 }).eq('id', form.dataset.id);
      if (r.error) { err.textContent = errMsg(r.error); return; }
      var bil = parseInt(form.bil_tp.value, 10) || 6;
      if (bil !== bilTp(form.dataset.id)) {
        var lebih = await sb.from('pbd_tp_sub').select('murid_id').eq('kelas_id', form.dataset.id).gt('tp', bil).limit(1000);
        var nl = (lebih.data || []).length;
        if (nl && !confirm(nl + ' rekod TP subtopik dalam kelas ini lebih tinggi daripada TP' + bil + '. Rekod itu tidak diubah — semak semula di PBD. Teruskan?')) return;
        var rt = await sb.from('kelas_tetapan').upsert({ kelas_id: form.dataset.id, bil_tp: bil }, { onConflict: 'kelas_id' });
        if (rt.error) { err.textContent = errMsg(rt.error); return; }
      }
      await loadData(true); toast('Maklumat kelas disimpan.'); go('#/urus/kelas/' + form.dataset.id);
    },
    'tampal': function (form) { return tambahMurid(form.dataset.id, form); },
    'murid-edit': async function (form) {
      var err = form.querySelector('[data-err]'), nama = form.nama.value.trim();
      if (!nama) { err.textContent = 'Isi nama murid.'; return; }
      var r = await sb.from('murid').update({ nama: nama }).eq('id', form.dataset.id);
      if (r.error) { err.textContent = errMsg(r.error); return; }
      await loadData(true);
      var mm = S.murid.filter(function (x) { return x.id === form.dataset.id; })[0], ok = true;
      for (var i = 0; mm && i < (mm.kelas_murid || []).length; i++) if ((await susunGiliran(mm.kelas_murid[i].kelas_id)).error) ok = false;
      if (ok) await loadData(true);
      closeSheet(); toast('Nama murid dikemas kini.'); route();
    },
    'akaun': async function (form) {
      var nama = form.nama.value.trim();
      if (!nama) { toast('Isi nama.'); return; }
      var sek = form.sekolah.value.trim().replace(/\s+/g, ' ');
      if (sek.length > 80) { toast('Nama sekolah terlalu panjang (maksimum 80 aksara).'); return; }
      var r = await sb.from('profil').update({ nama: nama, sekolah: sek || null }).eq('id', S.profil.id);
      if (r.error) { toast(errMsg(r.error)); return; }
      S.profil.nama = nama; S.profil.sekolah = sek || null; toast('Disimpan.'); renderUrus('akaun');
    }
  };

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    var fn = FORM[form.dataset.form];
    if (fn) Promise.resolve(fn(form)).catch(function (er) { toast(errMsg(er)); });
  });

  /* ---------- Status rangkaian ---------- */
  function kemasSaved() { var el = $app.querySelector('[data-saved]'); if (el) el.outerHTML = savedChip(); }
  window.addEventListener('online', kemasSaved);
  window.addEventListener('offline', kemasSaved);

  /* ---------- Muat turun semua data (CSV) ---------- */
  async function ambilSemua(table, cols, susun) {
    var semua = [], dari = 0, SAIZ = 1000;
    for (;;) {
      var q = sb.from(table).select(cols);
      susun.forEach(function (c) { q = q.order(c); });
      var r = await q.range(dari, dari + SAIZ - 1);
      if (r.error) throw r.error;
      semua = semua.concat(r.data || []);
      if (!r.data || r.data.length < SAIZ) return semua;
      dari += SAIZ;
    }
  }
  function sel(v) { v = v == null ? '' : String(v); return /[",\r\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function tarikhDMY(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }

  async function eksportCsv(btn) {
    btn.disabled = true; var asal = btn.innerHTML; btn.textContent = 'Menyediakan…';
    try {
      var res = await Promise.all([
        ambilSemua('kehadiran', 'kelas_id,murid_id,tarikh,hadir,sebab', ['tarikh', 'kelas_id', 'murid_id']),
        ambilSemua('status_tugasan', 'tugasan_id,murid_id,siap,ket,tugasan(kelas_id,tajuk,tarikh,tarikh_hantar,jenis)', ['tugasan_id', 'murid_id']),
        ambilSemua('pbd_tp', 'item_id,kelas_id,murid_id,tp,pbd_item(tajuk,urutan)', ['item_id', 'murid_id']),
        ambilSemua('markah', 'penilaian_id,murid_id,markah,penilaian(kelas_id,jenis,tajuk,tarikh,markah_penuh)', ['penilaian_id', 'murid_id'])
      ]);
      var kelas = {}; S.kelas.forEach(function (k) { kelas[k.id] = k; });
      var murid = {}, no = {};
      S.murid.forEach(function (m) { murid[m.id] = m; });
      S.kelas.forEach(function (k) { muridKelas(k.id).forEach(function (x) { no[k.id + '|' + x.id] = x.no; }); });
      var baris = [['Jenis', 'Kelas', 'Subjek', 'No', 'Nama murid', 'Tarikh', 'Perkara', 'Nilai', 'Catatan']];
      function b(jenis, kelasId, muridId, tarikh, perkara, nilai, catatan) {
        var k = kelas[kelasId] || {}, m = murid[muridId] || {};
        baris.push([jenis, k.nama || '', k.subjek || '', no[kelasId + '|' + muridId] || '', m.nama || '(murid telah dibuang)', tarikhDMY(tarikh), perkara, nilai, catatan || '']);
      }
      S.kelas.forEach(function (k) { muridKelas(k.id).forEach(function (m) { b('Murid', k.id, m.id, '', 'Senarai murid', '', ''); }); });
      res[0].forEach(function (r) { b('Kehadiran', r.kelas_id, r.murid_id, r.tarikh, 'Kehadiran', r.hadir ? 'Hadir' : 'Tidak hadir', r.sebab); });
      res[1].forEach(function (r) { if (!r.tugasan) return; var bk = r.tugasan.jenis === 'buku'; b(bk ? 'Kutip buku' : 'Homework', r.tugasan.kelas_id, r.murid_id, r.tugasan.tarikh, r.tugasan.tajuk, bk ? ST_BUKU[statusBuku(r.siap, r.ket)].kata : (r.siap ? 'Siap' : 'Tidak siap'), !bk && r.tugasan.tarikh_hantar ? 'Tarikh hantar ' + tarikhDMY(r.tugasan.tarikh_hantar) : ''); });
      res[2].forEach(function (r) { if (r.pbd_item) b('PBD', r.kelas_id, r.murid_id, '', r.pbd_item.tajuk, 'TP' + r.tp, ''); });
      res[3].forEach(function (r) { var p = r.penilaian; if (p) b(p.jenis === 'kuiz' ? 'Kuiz' : 'Peperiksaan', p.kelas_id, r.murid_id, p.tarikh, p.tajuk, nomb(r.markah) + '/' + nomb(p.markah_penuh), Math.round(r.markah / p.markah_penuh * 100) + '%'); });
      var csv = '﻿' + baris.map(function (r) { return r.map(sel).join(','); }).join('\r\n');
      var nama = 'RP-eClass-data-' + hariIni() + '.csv';
      var fail = new File([csv], nama, { type: 'text/csv' });
      var mudahAlih = /Android|iPhone|iPad/.test(navigator.userAgent || '');
      if (mudahAlih && navigator.canShare && navigator.canShare({ files: [fail] })) {
        S.failCsv = fail;
        openSheet('<h2>Fail sedia</h2><p class="sub" style="margin:0">' + (baris.length - 1) + ' baris data. Tekan Simpan, kemudian pilih <b>Simpan ke Fail</b>, <b>Google Drive</b> atau aplikasi lain.</p><button class="btn block" data-act="kongsi-csv">' + I.download + ' Simpan</button><button class="btn ghost block" data-act="muat-csv">Muat turun terus</button>', { label: 'Fail sedia' });
      } else { muatTurun(fail); toast('Fail dimuat turun: ' + nama); }
    } catch (e) { toast('Gagal: ' + errMsg(e)); }
    btn.disabled = false; btn.innerHTML = asal;
  }
  function muatTurun(fail) {
    var url = URL.createObjectURL(fail), a = document.createElement('a');
    a.href = url; a.download = fail.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  /* ---------- Versi baharu ---------- */
  var semakTerakhir = 0;
  function semakVersi() {
    if (Date.now() - semakTerakhir < 60000) return;
    semakTerakhir = Date.now();
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update().catch(function () {}); }).catch(function () {});
    }
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.v && String(d.v) !== VERSI && !document.getElementById('versi-baru')) {
        var el = document.createElement('div');
        el.id = 'versi-baru';
        el.setAttribute('role', 'status');
        el.innerHTML = '<span>Versi baharu RP e-Class tersedia.</span><button type="button">Muat semula</button>';
        el.querySelector('button').onclick = function () { location.reload(); };
        document.body.appendChild(el);
      }
    }).catch(function () { /* luar talian: abaikan */ });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') semakVersi(); });

  /* ---------- Tiada zoom (versi 78, permintaan cikgu) ----------
     Meta viewport (maximum-scale=1, user-scalable=no) untuk Android; iPhone Safari mengabaikannya,
     jadi gerak cubit (gesture) juga disekat di sini. Komputer: Ctrl + roda / Ctrl +/−. */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // Dua kali tekan: disekat oleh CSS touch-action: manipulation (bukan JS — supaya tekan pantas pada grid Kehadiran tidak terhalang).
  window.addEventListener('wheel', function (e) { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].indexOf(e.key) >= 0) e.preventDefault(); });

  /* ---------- Kekal log masuk (versi 71) ---------- */
  var TIDAK_AKTIF_MS = 30 * 24 * 60 * 60 * 1000;
  function tandaAktif() { if (S.session) pref.set('aktif_' + S.session.user.id, Date.now()); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') tandaAktif(); });

  /* ---------- Mula ---------- */
  async function init() {
    applyTheme();
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', function () { if (pref.get('mod', null) === null) { applyTheme(); route(); } });
    }
    // Kembali dari Google dengan ralat (cth. guru tekan Batal): papar mesej dan bersihkan alamat.
    var ralatOauth = /error_description=([^&]+)/.exec(location.hash + location.search);
    var r = await sb.auth.getSession();
    S.session = r.data.session;
    // Versi 71 (permintaan cikgu): kekal log masuk — tidak perlu log masuk semula setiap kali buka app.
    // Supabase menyimpan sesi dalam telefon dan memperbaharuinya sendiri. Log keluar automatik HANYA jika app
    // tidak dibuka lebih 30 hari (keselamatan jika telefon hilang / ditukar). Jika ada rekod belum dihantar,
    // jangan log keluar (rekod itu akan hilang) — tunggu sehingga dihantar.
    if (S.session) {
      var akhir = pref.get('aktif_' + S.session.user.id, null), c0 = kiraOutbox();
      if (akhir && Date.now() - akhir > TIDAK_AKTIF_MS && !(c0.tunggu || c0.gagal)) {
        padamCacheTelefon();
        await sb.auth.signOut();
        S.session = null;
        setTimeout(function () { toast('Anda dilog keluar kerana app tidak digunakan lebih 30 hari. Sila log masuk semula.'); }, 300);
      }
    }
    tandaAktif();
    if (ralatOauth && !S.session) {
      setTimeout(function () { toast('Log masuk Google tidak berjaya: ' + decodeURIComponent(ralatOauth[1].replace(/\+/g, ' '))); }, 300);
      history.replaceState(null, '', location.pathname + '#/');
    }
    sb.auth.onAuthStateChange(function (ev, session) {
      var sebelum = S.session && S.session.user.id;
      S.session = session;
      if (ev === 'PASSWORD_RECOVERY') { S.recovery = true; route(); return; }
      if (ev === 'SIGNED_OUT') { S.profil = null; S.loaded = false; route(); return; }
      if (ev === 'SIGNED_IN') tandaAktif();
      if (ev === 'SIGNED_IN' && (session && session.user.id) !== sebelum) { S.profil = null; S.loaded = false; setTimeout(route, 0); }
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeunload', function (e) { if (S.tdk && kiraUbahTdk()) { e.preventDefault(); e.returnValue = ''; } });
    route();
    semakVersi();
  }

  init();
})();
