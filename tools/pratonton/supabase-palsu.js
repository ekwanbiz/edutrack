/* Stub Supabase untuk gambar skrin panduan — DATA PALSU, tiada sambungan rangkaian. */
(function () {
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var id = (function () { var n = 0; return function (p) { n++; return p + n; }; })();
  var T = {};
  var G = 'guru1';
  T.profil = [{ id: G, nama: 'Cikgu Aisyah', emel: 'aisyah@gmail.com', peranan: 'guru', status: 'lulus', dicipta: '2026-01-05' }];
  T.kelas = [
    { id: 'k1', guru_id: G, nama: '2 Kreatif', subjek: 'Matematik', warna: 0, disemat: false, dicipta: '2026-01-06' },
    { id: 'k2', guru_id: G, nama: '3 Bestari', subjek: 'Matematik', warna: 2, disemat: false, dicipta: '2026-01-07' },
    { id: 'k3', guru_id: G, nama: '4 Cemerlang', subjek: 'Matematik', warna: 4, disemat: false, dicipta: '2026-01-08' }
  ];
  var nama1 = ['Adam Danial bin Hafiz', 'Aisyah Sofea binti Razak', 'Amirul Hakim bin Zainal', 'Arjun a/l Kumar', 'Chong Wei Jie', 'Farah Nabila binti Omar',
    'Haziq Irfan bin Rosli', 'Lim Mei Ling', 'Muhammad Danish bin Ali', 'Nurul Izzah binti Ahmad', 'Priya a/p Suresh', 'Zulkifli Iqbal bin Hassan'];
  var nama2 = ['Ali bin Hamid', 'Bella Tan', 'Hana binti Yusof', 'Kavin a/l Raju', 'Siti Aminah binti Kadir', 'Wong Jia Hao'];
  var nama3 = ['Daniel bin Aziz', 'Ee Ling Tan', 'Nur Aina binti Salleh', 'Rajesh a/l Mohan'];
  T.murid = []; T.kelas_murid = [];
  [[nama1, 'k1'], [nama2, 'k2'], [nama3, 'k3']].forEach(function (p) {
    p[0].slice().sort().forEach(function (n, i) {
      var m = { id: id('m'), guru_id: G, nama: n, qr_token: 'qr' + n.length + i, dicipta: '2026-01-10' };
      T.murid.push(m); T.kelas_murid.push({ kelas_id: p[1], murid_id: m.id, guru_id: G, no_giliran: i + 1 });
    });
  });
  var M1 = T.kelas_murid.filter(function (x) { return x.kelas_id === 'k1'; }).map(function (x) { return x.murid_id; });
  T.kelas_tetapan = [{ kelas_id: 'k1', guru_id: G, bil_tp: 6 }, { kelas_id: 'k2', guru_id: G, bil_tp: 6 }, { kelas_id: 'k3', guru_id: G, bil_tp: 4 }];
  function hari(n) { var d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }
  function sekolah(n) { var d = new Date(); var k = 0; while (k < n) { d.setDate(d.getDate() - 1); var w = d.getDay(); if (w !== 0 && w !== 6) k++; } return d.toISOString().slice(0, 10); }
  T.kehadiran = [];
  for (var h = 1; h <= 7; h++) {
    var t = sekolah(h);
    M1.forEach(function (mid, i) {
      var tak = (i === 3 && h <= 4) || (i === 7 && h === 2) || (i === 10 && h === 5);
      T.kehadiran.push({ kelas_id: 'k1', murid_id: mid, tarikh: t, hadir: !tak, sebab: tak ? (i === 3 ? 'MC' : null) : null, guru_id: G });
    });
  }
  T.tugasan = [
    { id: 't1', kelas_id: 'k1', tajuk: 'Latihan 2.1 m/s 34', tarikh: sekolah(6), tarikh_hantar: sekolah(4), jenis: 'kr', guru_id: G, dicipta: '' },
    { id: 't2', kelas_id: 'k1', tajuk: 'Latihan 2.2 m/s 38', tarikh: sekolah(3), tarikh_hantar: sekolah(1), jenis: 'kr', guru_id: G, dicipta: '' },
    { id: 't3', kelas_id: 'k1', tajuk: 'Lembaran kerja Ungkapan Algebra', tarikh: sekolah(1), tarikh_hantar: hari(-3), jenis: 'kr', guru_id: G, dicipta: '' },
    { id: 'b1', kelas_id: 'k1', tajuk: 'Buku Latihan', tarikh: sekolah(9), jenis: 'buku', guru_id: G },
    { id: 'b2', kelas_id: 'k1', tajuk: 'Buku Latihan', tarikh: sekolah(4), jenis: 'buku', guru_id: G },
    { id: 'b3', kelas_id: 'k1', tajuk: 'Buku Latihan', tarikh: sekolah(1), jenis: 'buku', guru_id: G },
    { id: 'b4', kelas_id: 'k1', tajuk: 'Buku Nota', tarikh: sekolah(2), jenis: 'buku', guru_id: G }
  ];
  T.buku = [{ id: 'bk1', guru_id: G, kelas_id: 'k1', nama: 'Buku Latihan' }, { id: 'bk2', guru_id: G, kelas_id: 'k1', nama: 'Buku Nota' }];
  T.status_tugasan = [];
  function st(tid, mid, siap, ket) { T.status_tugasan.push({ tugasan_id: tid, murid_id: mid, siap: siap, ket: ket || null, guru_id: G }); }
  M1.forEach(function (mid, i) {
    st('t1', mid, i !== 3 && i !== 8); st('t2', mid, i !== 3 && i !== 5 && i !== 8); st('t3', mid, i < 6);
    ['b1', 'b2', 'b3'].forEach(function (b, j) {
      var v = (i === 8 && j > 0) || (i === 3 && j === 2) ? 'tak' : (i === 5 && j === 1) ? 'lewat' : (i === 10 && j === 2) ? 'kecuali' : 'hantar';
      st(b, mid, v === 'hantar' || v === 'lewat', v === 'lewat' ? 'lewat' : v === 'kecuali' ? 'kecuali' : null);
    });
    st('b4', mid, i % 5 !== 2);
  });
  T.pbd_item = []; T.pbd_sub = []; T.pbd_tp_sub = []; T.pbd_tp = [];
  var bab = [['Bab 1 Nombor Nisbah', ['1.1 Nombor Nisbah', '1.2 Penambahan dan Penolakan', '1.3 Pendaraban dan Pembahagian']],
    ['Bab 2 Faktor dan Gandaan', ['2.1 Faktor', '2.2 Gandaan', '2.3 Faktor Sepunya Terbesar']],
    ['Bab 3 Ungkapan Algebra', ['3.1 Pemboleh ubah', '3.2 Ungkapan algebra', '3.3 Pengembangan dan pemfaktoran', '3.4 Operasi algebra']]];
  bab.forEach(function (b, bi) {
    var it = { id: 'i' + bi, guru_id: G, subjek: 'matematik', tajuk: b[0], urutan: bi + 1 }; T.pbd_item.push(it);
    b[1].forEach(function (s, si) {
      var sb = { id: 's' + bi + '_' + si, guru_id: G, item_id: it.id, tajuk: s, urutan: si + 1 }; T.pbd_sub.push(sb);
      if (bi < 2 || (bi === 2 && si < 2)) M1.forEach(function (mid, mi) {
        var tp = Math.max(1, Math.min(6, Math.round(3.6 + (rnd() - 0.45) * 3.2 - (mi === 8 ? 1.5 : 0) + (mi === 0 ? 1 : 0))));
        T.pbd_tp_sub.push({ sub_id: sb.id, murid_id: mid, kelas_id: 'k1', tp: tp, guru_id: G });
      });
    });
  });
  T.penilaian = [
    { id: 'p1', kelas_id: 'k1', jenis: 'kuiz', tajuk: 'Kuiz 1 Nombor Nisbah', markah_penuh: 30, tarikh: sekolah(18), guru_id: G },
    { id: 'p2', kelas_id: 'k1', jenis: 'kuiz', tajuk: 'Kuiz 2 Faktor dan Gandaan', markah_penuh: 30, tarikh: sekolah(8), guru_id: G },
    { id: 'p3', kelas_id: 'k1', jenis: 'peperiksaan', tajuk: 'Peperiksaan Pertengahan Tahun', markah_penuh: 100, tarikh: sekolah(25), guru_id: G }
  ];
  T.markah = [];
  T.penilaian.forEach(function (p) { M1.forEach(function (mid, i) { T.markah.push({ penilaian_id: p.id, murid_id: mid, markah: Math.round(p.markah_penuh * Math.max(0.2, Math.min(1, 0.45 + rnd() * 0.5 - (i === 8 ? 0.2 : 0)))), guru_id: G }); }); });
  T.pengajaran = [
    { id: 'a1', guru_id: G, kelas_id: 'k1', tarikh: sekolah(12), catatan: 'Habis m/s 20', dicipta: '' },
    { id: 'a2', guru_id: G, kelas_id: 'k1', tarikh: sekolah(6), catatan: 'Latihan 2.1 jadi homework', dicipta: '' },
    { id: 'a3', guru_id: G, kelas_id: 'k1', tarikh: sekolah(2), catatan: '', dicipta: '' }
  ];
  T.pengajaran_sub = [['a1', 's0_0'], ['a1', 's0_1'], ['a2', 's0_2'], ['a2', 's1_0'], ['a3', 's1_1']].map(function (x) { return { pengajaran_id: x[0], sub_id: x[1], guru_id: G }; });
  T.jadual = [
    { id: 'j1', guru_id: G, hari: 1, waktu: 1, panjang: 2, kelas_id: 'k1', teks: null }, { id: 'j2', guru_id: G, hari: 1, waktu: 5, panjang: 1, kelas_id: 'k2', teks: null },
    { id: 'j3', guru_id: G, hari: 2, waktu: 3, panjang: 2, kelas_id: 'k3', teks: null }, { id: 'j4', guru_id: G, hari: 2, waktu: 7, panjang: 1, kelas_id: null, teks: 'Mesyuarat' },
    { id: 'j5', guru_id: G, hari: 3, waktu: 1, panjang: 1, kelas_id: 'k2', teks: null }, { id: 'j6', guru_id: G, hari: 3, waktu: 4, panjang: 2, kelas_id: 'k1', teks: null },
    { id: 'j7', guru_id: G, hari: 4, waktu: 2, panjang: 2, kelas_id: 'k3', teks: null }, { id: 'j8', guru_id: G, hari: 4, waktu: 8, panjang: 1, kelas_id: 'k2', teks: null },
    { id: 'j9', guru_id: G, hari: 5, waktu: 1, panjang: 1, kelas_id: 'k1', teks: null }, { id: 'j10', guru_id: G, hari: 5, waktu: 5, panjang: 2, kelas_id: 'k3', teks: null }
  ];
  T.tetapan_guru = [{ guru_id: G, had_hadir: 80, had_kr: 2, had_tp: 3, had_markah: 40, gred: null,
    jadual_mula: '7:35', jadual_minit: 30, jadual_bil: 10, jadual_rehat_selepas: 6, jadual_rehat_minit: 20, jadual_masa: null }];
  T.catatan = [
    { id: 'c1', murid_id: M1[3], teks: 'Hubungi ibu bapa: tak hadir 4 hari, MC', guru_id: G, dicipta: new Date().toISOString() },
    { id: 'c2', murid_id: M1[3], teks: 'Lupa bawa buku latihan', guru_id: G, dicipta: new Date(Date.now() - 864e5 * 3).toISOString() }
  ];
  T.tindakan_notif = [];

  var EMB = {
    murid: { kelas_murid: { fk: 'murid_id', many: true } },
    pbd_item: { pbd_sub: { fk: 'item_id', many: true } },
    pengajaran: { pengajaran_sub: { fk: 'pengajaran_id', many: true } },
    status_tugasan: { tugasan: { fk: 'tugasan_id', one: true } },
    pbd_tp_sub: { pbd_sub: { fk: 'sub_id', one: true } },
    pbd_tp: { pbd_item: { fk: 'item_id', one: true } },
    markah: { penilaian: { fk: 'penilaian_id', one: true } }
  };
  function Q(tabel) {
    var q = { f: [], ord: [], lim: null, rng: null, mode: 'many', op: 'select', emb: [] };
    var o = {
      select: function (c) { var re = /(\w+)\(([^()]*)\)/g, m; while ((m = re.exec(c || ''))) q.emb.push(m[1]); return o; },
      eq: function (c, v) { q.f.push(function (r) { return r[c] === v; }); return o; },
      neq: function (c, v) { q.f.push(function (r) { return r[c] !== v; }); return o; },
      in: function (c, v) { q.f.push(function (r) { return v.indexOf(r[c]) >= 0; }); return o; },
      is: function (c, v) { q.f.push(function (r) { return (r[c] == null) === (v === null); }); return o; },
      gt: function (c, v) { q.f.push(function (r) { return r[c] > v; }); return o; },
      gte: function (c, v) { q.f.push(function (r) { return r[c] >= v; }); return o; },
      lt: function (c, v) { q.f.push(function (r) { return r[c] < v; }); return o; },
      lte: function (c, v) { q.f.push(function (r) { return r[c] <= v; }); return o; },
      order: function (c, a) { q.ord.push([c, !(a && a.ascending === false)]); return o; },
      limit: function (n) { q.lim = n; return o; },
      range: function (a, b) { q.rng = [a, b]; return o; },
      maybeSingle: function () { q.mode = 'maybe'; return o; },
      single: function () { q.mode = 'single'; return o; },
      insert: function () { q.op = 'w'; return o; }, upsert: function () { q.op = 'w'; return o; },
      update: function () { q.op = 'w'; return o; }, delete: function () { q.op = 'w'; return o; },
      then: function (ok, bad) {
        var out;
        if (q.op === 'w') out = { data: q.mode === 'many' ? [] : { id: 'baru' }, error: null };
        else {
          var rows = (T[tabel] || []).filter(function (r) { return q.f.every(function (f) { return f(r); }); }).map(function (r) { return Object.assign({}, r); });
          q.ord.slice().reverse().forEach(function (od) { rows.sort(function (a, b) { return (a[od[0]] > b[od[0]] ? 1 : a[od[0]] < b[od[0]] ? -1 : 0) * (od[1] ? 1 : -1); }); });
          if (q.rng) rows = rows.slice(q.rng[0], q.rng[1] + 1);
          if (q.lim) rows = rows.slice(0, q.lim);
          rows.forEach(function (r) {
            q.emb.forEach(function (e) {
              var m = (EMB[tabel] || {})[e]; if (!m) return;
              if (m.many) r[e] = (T[e] || []).filter(function (c) { return c[m.fk] === r.id; });
              else r[e] = (T[e] || []).filter(function (c) { return c.id === r[m.fk]; })[0] || null;
            });
          });
          out = { data: q.mode === 'many' ? rows : (rows[0] || null), error: null };
        }
        return Promise.resolve(out).then(ok, bad);
      }
    };
    return o;
  }
  function di(k) { return T.kelas_murid.filter(function (x) { return x.kelas_id === k; }).map(function (x) { return x.murid_id; }); }
  function rpc(nama, a) {
    var k = a && a.p_kelas, out = [], ids = k ? di(k) : [];
    if (nama === 'ringkasan_kehadiran') {
      var per = {}; T.kehadiran.filter(function (r) { return r.kelas_id === k; }).forEach(function (r) { var p = per[r.tarikh] = per[r.tarikh] || { tarikh: r.tarikh, jumlah: 0, tidak_hadir: 0 }; p.jumlah++; if (!r.hadir) p.tidak_hadir++; });
      out = Object.keys(per).sort().reverse().map(function (x) { return per[x]; });
    } else if (nama === 'ringkasan_tugasan') {
      out = T.tugasan.filter(function (t) { return t.kelas_id === k && t.jenis === a.p_jenis; }).sort(function (x, y) { return x.tarikh < y.tarikh ? 1 : -1; }).map(function (t) {
        var s = T.status_tugasan.filter(function (x) { return x.tugasan_id === t.id; });
        return { id: t.id, tajuk: t.tajuk, tarikh: t.tarikh, ditanda: s.length, siap: s.filter(function (x) { return x.siap; }).length, tidak_siap: s.filter(function (x) { return !x.siap; }).length, jenis: t.jenis, tarikh_hantar: t.tarikh_hantar || null };
      });
    } else if (nama === 'ringkasan_pbd') {
      out = T.pbd_item.map(function (it) {
        var subs = T.pbd_sub.filter(function (s) { return s.item_id === it.id; }).map(function (s) { return s.id; });
        var tp = T.pbd_tp_sub.filter(function (x) { return x.kelas_id === k && subs.indexOf(x.sub_id) >= 0; }), per = {};
        tp.forEach(function (x) { (per[x.murid_id] = per[x.murid_id] || []).push(x.tp); });
        var ms = Object.keys(per); var pur = ms.length ? ms.reduce(function (s, m) { return s + Math.round(per[m].reduce(function (a, b) { return a + b; }, 0) / per[m].length); }, 0) / ms.length : null;
        return { id: it.id, tajuk: it.tajuk, urutan: it.urutan, ditanda: ms.length, purata: pur };
      });
    } else if (nama === 'ringkasan_penilaian') {
      out = T.penilaian.filter(function (p) { return p.kelas_id === k && p.jenis === a.p_jenis; }).map(function (p) {
        var m = T.markah.filter(function (x) { return x.penilaian_id === p.id; });
        return { id: p.id, tajuk: p.tajuk, tarikh: p.tarikh, markah_penuh: p.markah_penuh, dimasuk: m.length, purata: m.length ? m.reduce(function (s, x) { return s + x.markah; }, 0) / m.length : null };
      });
    } else if (nama === 'tak_hadir_berturut') {
      var tarikh = Object.keys(T.kehadiran.filter(function (r) { return r.kelas_id === k; }).reduce(function (o, r) { o[r.tarikh] = 1; return o; }, {})).sort().reverse();
      ids.forEach(function (m) { var n = 0; for (var i = 0; i < tarikh.length; i++) { var r = T.kehadiran.filter(function (x) { return x.murid_id === m && x.tarikh === tarikh[i]; })[0]; if (r && !r.hadir) n++; else break; } if (n >= (a.p_min || 3)) out.push({ murid_id: m, bil: n }); });
    } else if (nama === 'kr_tertunggak' || nama === 'buku_tak_hantar') {
      var j = nama === 'kr_tertunggak' ? 'kr' : 'buku', tg = T.tugasan.filter(function (t) { return t.kelas_id === k && t.jenis === j; }).map(function (t) { return t.id; });
      ids.forEach(function (m) { var n = T.status_tugasan.filter(function (x) { return x.murid_id === m && tg.indexOf(x.tugasan_id) >= 0 && !x.siap && x.ket !== 'kecuali'; }).length; if (n >= 1) out.push({ murid_id: m, bil: n }); });
    } else if (nama === 'tp_rendah') {
      ids.forEach(function (m) { var n = T.pbd_tp_sub.filter(function (x) { return x.murid_id === m && x.kelas_id === k && x.tp <= a.p_had; }).length; if (n) out.push({ murid_id: m, bil: n }); });
    } else if (nama === 'analisis_murid') {
      ids.forEach(function (m) {
        var h = T.kehadiran.filter(function (x) { return x.murid_id === m && x.kelas_id === k; }), kr = T.status_tugasan.filter(function (x) { return x.murid_id === m && /^t/.test(x.tugasan_id); });
        var tp = T.pbd_tp_sub.filter(function (x) { return x.murid_id === m && x.kelas_id === k; }), mk = T.markah.filter(function (x) { return x.murid_id === m; });
        out.push({ murid_id: m, hadir_jum: h.length, hadir_ya: h.filter(function (x) { return x.hadir; }).length, kr_jum: kr.length, kr_siap: kr.filter(function (x) { return x.siap; }).length, kr_tak: kr.filter(function (x) { return !x.siap; }).length,
          tp_bil: tp.length, tp_purata: tp.length ? tp.reduce(function (s, x) { return s + x.tp; }, 0) / tp.length : null, mk_bil: mk.length, mk_pct: mk.length ? 60 : null });
      });
    } else if (nama === 'taburan_pbd') {
      T.pbd_item.forEach(function (it) { for (var t = 1; t <= 6; t++) { var n = 0; ids.forEach(function (m) { var tt = T.pbd_tp_sub.filter(function (x) { return x.murid_id === m && x.sub_id.split('_')[0] === 's' + it.id.slice(1); }); if (tt.length && Math.round(tt.reduce(function (s, x) { return s + x.tp; }, 0) / tt.length) === t) n++; }); if (n) out.push({ item_id: it.id, tajuk: it.tajuk, urutan: it.urutan, tp: t, bil: n }); } });
    }
    return Promise.resolve({ data: out, error: null });
  }
  var sesi = { access_token: 'x', refresh_token: 'x', expires_at: 9999999999, user: { id: G, email: 'aisyah@gmail.com', user_metadata: { full_name: 'Cikgu Aisyah' } } };
  var client = {
    from: function (t) { return Q(t); }, rpc: rpc,
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: /tanpa=1/.test(location.search) ? null : sesi } }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signOut: function () { return Promise.resolve({}); }, updateUser: function () { return Promise.resolve({ error: null }); }
    },
    storage: { from: function () { return { upload: function () { return Promise.resolve({}); }, remove: function () { return Promise.resolve({}); } }; } }
  };
  window.supabase = { createClient: function () { return client; } };
})();
