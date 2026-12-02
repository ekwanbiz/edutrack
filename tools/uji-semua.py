"""Regression: semua ujian pelayar dalam satu skrip. Dijalankan oleh tools/uji-semua.sh (harness sudah dibina).
Setiap semakan: LULUS / GAGAL. Keluar dengan kod 1 jika ada GAGAL."""
import sys, subprocess, time, json
from playwright.sync_api import sync_playwright

F = 'file:///tmp/harness/index.html'
H = 'http://localhost:8765/index.html'
hasil = []
def semak(nama, ok, butir=''):
    hasil.append(ok); print(('  LULUS  ' if ok else '  GAGAL  ') + nama + ((' — ' + str(butir)) if (butir != '' and not ok) else ''), flush=True)

LALUAN = ['#/','#/kelas/k1','#/modul/attendx/k1','#/modul/tasktrack/k1','#/modul/tasktrack/k1/kr','#/modul/tasktrack/k1/buku','#/modul/tasktrack/k1/t1','#/modul/assessment/k1','#/modul/assessment/k1/kuiz','#/modul/assessment/k1/peperiksaan','#/modul/murid/k1','#/murid/m1','#/murid/m1/hadir','#/murid/m1/buku','#/murid/m1/nilai','#/modul/pengajaran/k1','#/modul/jadual/k1','#/jadual','#/jadual-lihat','#/modul/analisis/k1','#/laporan/k1/kelas/30','#/laporan/k1/murid/30','#/laporan/k1/idme/30','#/urus','#/urus/akaun','#/urus/kelas','#/urus/data','#/urus/kelas/k1','#/urus/kelas/k1/tambah','#/urus/kelas/k1/senarai','#/cetak/k1']

def baru(b, w=360, h=740, **kw):
    pg = b.new_page(viewport={'width': w, 'height': h}, **kw); pg.set_default_timeout(6000); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e))); return pg

def laluan(b):
    print('1. Semua laluan (31 × 2 saiz × cerah/gelap)')
    bad = []
    for w, h in ((390, 844), (360, 740)):
        for mod in ('', '?mod=gelap'):
            for r in LALUAN:
                pg = baru(b, w, h); pg.goto(F + mod + r); pg.wait_for_timeout(500)
                ov = pg.evaluate('document.documentElement.scrollWidth>window.innerWidth+1')
                if pg.errs or ov: bad.append((w, mod or 'cerah', r, pg.errs[:1], 'melimpah' if ov else ''))
                pg.close()
    semak('124 pemeriksaan laluan tiada ralat JS & tiada limpahan', not bad, bad[:3])

def kehadiran(b):
    print('2. Kehadiran')
    pg = baru(b); pg.goto(F + '#/modul/attendx/k1'); pg.wait_for_selector('.ax-baris'); pg.wait_for_timeout(500)
    pg.click('[data-ax-semua]'); pg.wait_for_selector('.ax-baris.on'); pg.wait_for_timeout(400)
    n = pg.locator('.ax-baris').count()
    semak('Semua hadir: semua baris hadir', pg.locator('.ax-baris.on').count() == n, n)
    rows = pg.locator('.ax-baris')
    rows.nth(1).locator('.ax-b.tidak').click(); pg.wait_for_timeout(300)
    semak('Tekan Tidak: 1 baris off + cip sebab muncul', pg.locator('.ax-baris.off').count() == 1 and pg.locator('.ax-cip').count() >= 4)
    pg.locator('.ax-cip', has_text='MC').first.click(); pg.wait_for_timeout(300)
    semak('Cip MC dipilih', 'MC' in pg.locator('.ax-cip[aria-pressed="true"]').inner_text())
    rows.nth(2).locator('.ax-nama-btn').click(); pg.wait_for_timeout(300)
    semak('Tekan nama = tukar ke tidak hadir', pg.locator('.ax-baris.off').count() == 2)
    rows.nth(2).locator('.ax-b.hadir').click(); pg.wait_for_timeout(300)
    semak('Hadir balik', pg.locator('.ax-baris.off').count() == 1)
    bx = rows.nth(3).locator('.ax-nama-btn').bounding_box()
    pg.mouse.move(bx['x'] + 20, bx['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    semak('Tekan lama buka helaian sebab', pg.locator('.sheet, [role=dialog]').count() > 0)
    semak('Tiada ralat JS', not pg.errs, pg.errs); pg.close()
    # nama sangat panjang tidak melimpah
    pg = baru(b); pg.goto(F + '#/modul/attendx/k1'); pg.wait_for_selector('.ax-baris'); pg.wait_for_timeout(400)
    semak('Nama panjang: tiada limpahan', not pg.evaluate('document.documentElement.scrollWidth>window.innerWidth+1')); pg.close()

def buku(b):
    print('3. Buku (Homework)')
    pg = baru(b); pg.goto(F + '#/modul/tasktrack/k1/kr'); pg.wait_for_selector('.list-item, .list-row'); pg.wait_for_timeout(500)
    pg.locator('.list-card a, .list-card button').first.click(); pg.wait_for_selector('.ax-kad'); pg.wait_for_timeout(300)
    sebelum = pg.locator('.ax-kad.off').count(); pg.locator('.ax-kad').nth(0).click(); pg.wait_for_timeout(400)
    semak('Tekan murid menukar status', pg.locator('.ax-kad.off').count() != sebelum)
    pg.click('.kepala-modul .icon-btn'); pg.wait_for_timeout(400)
    semak('Butang Kembali', '/tasktrack/' in pg.evaluate('location.hash'))
    pg.locator('.list-card a, .list-card button').first.click(); pg.wait_for_selector('.ax-kad'); pg.wait_for_timeout(300)
    pg.click('.kepala-teks h2'); pg.wait_for_timeout(400)
    semak('Tekan tajuk = Kembali', pg.locator('.ax-kad').count() == 0)
    semak('Tiada ralat JS', not pg.errs, pg.errs); pg.close()

def sekolah(b):
    print('4. Nama sekolah')
    pg = baru(b); pg.goto(F + '#/'); pg.wait_for_selector('.brand-sek'); pg.wait_for_timeout(300)
    semak('Lalai: SMK Rantau Panjang, Klang', pg.inner_text('.brand-sek') == 'SMK Rantau Panjang, Klang')
    pg.goto(F + '#/urus/akaun'); pg.wait_for_selector('input[name=sekolah]')
    pg.fill('input[name=sekolah]', '  SK   Taman  <b>Maju</b> '); pg.click('form[data-form=akaun] button[type=submit]'); pg.wait_for_timeout(500)
    pg.goto(F + '#/'); pg.wait_for_selector('.brand-sek'); pg.wait_for_timeout(300)
    semak('Nama disimpan, ruang dirapikan, HTML tidak disuntik', pg.inner_text('.brand-sek') == 'SK Taman <b>Maju</b>' and pg.locator('.brand-sek b').count() == 0, pg.inner_text('.brand-sek'))
    pg.goto(F + '#/laporan/k1/kelas/30'); pg.wait_for_selector('.lap-head', timeout=8000)
    semak('Kepala laporan ada nama sekolah', 'SK Taman' in pg.inner_text('.lap-meta'))
    pg.goto(F + '#/urus/akaun'); pg.wait_for_selector('input[name=sekolah]'); pg.fill('input[name=sekolah]', ''); pg.click('form[data-form=akaun] button[type=submit]'); pg.wait_for_timeout(400)
    pg.goto(F + '#/'); pg.wait_for_selector('.brand-sek'); pg.wait_for_timeout(300)
    semak('Kosongkan = kembali ke lalai', pg.inner_text('.brand-sek') == 'SMK Rantau Panjang, Klang')
    pg.goto(F + '#/urus/akaun'); pg.wait_for_selector('input[name=sekolah]'); pg.fill('input[name=sekolah]', 'X' * 81)
    semak('Had 80 aksara', len(pg.input_value('input[name=sekolah]')) == 80)
    semak('Tiada ralat JS', not pg.errs, pg.errs); pg.close()

def cetak(b):
    print('5. Cetak laporan')
    pg = baru(b, 390, 844); pg.goto(F + '#/laporan/k1/kelas/30'); pg.wait_for_selector('.lap-head', timeout=8000); pg.wait_for_timeout(500)
    pg.evaluate('window.print=function(){}'); pg.click('[data-act="cetak"]'); pg.wait_for_timeout(300)
    pg.pdf(path='/tmp/uji-cetak.pdf', format='A4', print_background=True)
    import os; semak('PDF A4 dijana', os.path.getsize('/tmp/uji-cetak.pdf') > 5000)
    semak('Tiada ralat JS', not pg.errs, pg.errs); pg.close()

def luar_talian(b):
    print('6. Luar talian & fon (pelayan localhost)')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', '/tmp/harness'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1.2)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(H + '#/'); pg.wait_for_timeout(2500)
        semak('Service worker aktif', pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))"))
        nf = pg.evaluate("caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.keys()))).then(a=>a.flat().filter(r=>r.url.includes('fonts/')).length))")
        semak('5 fon dalam simpanan', nf == 5, nf)
        ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(2000)
        semak('Buka tanpa internet', pg.locator('.brand-sek').count() > 0)
        semak('Tiada ralat JS luar talian', not pg.errs, pg.errs); ctx.close()
        ctx = b.new_context(viewport={'width': 360, 'height': 740}); pg = ctx.new_page(); pg.route('**/*.woff2', lambda r: r.abort())
        pg.goto(H + '#/modul/attendx/k1'); pg.wait_for_timeout(1500)
        semak('Fon disekat: Kehadiran masih berfungsi', pg.locator('.ax-baris').count() > 0 and not pg.evaluate('document.documentElement.scrollWidth>window.innerWidth+1'))
        ctx.close()
    finally:
        srv.terminate()

def report(b):
    print('7. Report (tab)')
    pg = baru(b); pg.goto(F + '#/modul/analisis/k1'); pg.wait_for_selector('[data-act="an-tab"]'); pg.wait_for_timeout(600)
    semak('6 tab wujud', pg.locator('[data-act="an-tab"]').count() == 6, pg.locator('[data-act="an-tab"]').count())
    semak('Hanya 1 panel kelihatan (Ringkasan)', pg.locator('.an-panel:visible').count() == 1 and pg.locator('.an-panel:visible .an-tiles').count() == 1)
    for t in ('perhatian', 'hadir', 'kr', 'pbd', 'nilai'):
        pg.click('[data-act="an-tab"][data-t="%s"]' % t); pg.wait_for_timeout(200)
        semak('Tab %s: hanya panelnya kelihatan' % t, pg.locator('.an-panel:visible').count() == 1 and pg.locator('.an-panel:visible').get_attribute('data-panel') == t)
    pg.click('[data-act="an-tab"][data-t="hadir"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="an-tempoh"]:not([aria-pressed="true"])'); pg.wait_for_selector('[data-act="an-tab"]'); pg.wait_for_timeout(700)
    semak('Tukar tempoh: tab Kehadiran kekal', pg.locator('.an-panel:visible').get_attribute('data-panel') == 'hadir')
    semak('Tiada limpahan halaman', not pg.evaluate('document.documentElement.scrollWidth>window.innerWidth+1'))
    semak('Tiada ralat JS', not pg.errs, pg.errs); pg.close()

if __name__ == '__main__':
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        for f in (laluan, kehadiran, buku, sekolah, cetak, luar_talian, report):
            try: f(b)
            except Exception as e:  # satu bahagian terhempas = GAGAL, bahagian lain diteruskan
                semak('%s terhempas' % f.__name__, False, str(e).split('\n')[0][:160])
        b.close()
    g = hasil.count(False)
    print('\nJUMLAH: %d lulus, %d gagal' % (hasil.count(True), g)); sys.exit(1 if g else 0)
