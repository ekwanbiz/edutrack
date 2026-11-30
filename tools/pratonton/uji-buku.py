from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']); pg=b.new_page(viewport={'width':360,'height':740})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///tmp/harness/index.html#/modul/tasktrack/k1/kr'); pg.wait_for_selector('.list-item, .list-row'); pg.wait_for_timeout(600)
    print('Kutip tab:'); pg.click('.seg button:nth-child(2)'); pg.wait_for_timeout(500); print(' hash', pg.evaluate('location.hash'))
    pg.click('.seg button:nth-child(1)'); pg.wait_for_timeout(400)
    pg.locator('.list-card a, .list-card button').first.click(); pg.wait_for_selector('.ax-kad'); pg.wait_for_timeout(400)
    before=pg.locator('.ax-kad.off').count(); pg.locator('.ax-kad').nth(0).click(); pg.wait_for_timeout(500)
    print(' off sebelum',before,'selepas',pg.locator('.ax-kad.off').count())
    pg.click('.kepala-modul .icon-btn'); pg.wait_for_timeout(500); print(' kembali ->',pg.evaluate('location.hash'))
    pg.click('.kepala-teks h2'); pg.wait_for_timeout(500); print(' tap tajuk ->',pg.evaluate('location.hash'))
    print('ralat',errs); b.close()
