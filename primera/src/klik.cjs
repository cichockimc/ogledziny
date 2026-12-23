// Test przyciskow na gotowej paczce: node gen/klik.cjs <port> (serwer w katalogu, w ktorym strona lezy pod /primera/)
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : 'ZLE ', n); };
  for (const [nm, o] of [['telefon', { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }], ['komputer', { viewport: { width: 1200, height: 700 } }]]) {
    const p = await (await b.newContext(o)).newPage();
    p.on('pageerror', (e) => { bad++; console.log('BLAD JS', e.message); });
    const url = `http://localhost:${process.argv[2]}/primera/index.html`;
    await p.goto(url + '?still');
    await p.waitForFunction('document.body.classList.contains("gotowe")', null, { timeout: 90000 });
    const on = () => p.evaluate('window.__drv.on');
    const vis = (s) => p.isVisible(s);
    ok(nm + ': na zewnatrz widac "Wizytowka" i "Miejsce kierowcy"', await vis('#b-wiz') && await vis('#b-kier') && !(await vis('#b-wroc')));
    await p.screenshot({ path: `shots/klik_${nm}_1.png` });
    await p.click('#b-kier'); await p.waitForFunction('window.__drv.on', null, { timeout: 20000 });
    ok(nm + ': w srodku widac tylko "Na zewnatrz"', await vis('#b-wroc') && !(await vis('#b-wiz')) && !(await vis('#b-kier')));
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `shots/klik_${nm}_2.png` });
    const y0 = await p.evaluate('window.__drv.yaw');
    await p.mouse.move(200, 400); await p.mouse.down(); await p.mouse.move(120, 400, { steps: 3 }); await p.mouse.up();
    ok(nm + ': przeciagniecie obraca glowe', (await p.evaluate('window.__drv.yaw')) - y0 > 0.05);
    await p.click('#b-wroc'); await p.waitForFunction('!window.__drv.on', null, { timeout: 20000 });
    ok(nm + ': przycisk wraca na zewnatrz', !(await on()) && await vis('#b-kier') && !p.url().includes('#kierowca'));
    await p.click('#b-kier'); await p.waitForFunction('window.__drv.on', null, { timeout: 20000 });
    await p.goBack(); await p.waitForFunction('!window.__drv.on', null, { timeout: 20000 });
    ok(nm + ': "wstecz" w przegladarce wraca na zewnatrz', p.url().includes('/primera/'));
    await p.goto('about:blank'); await p.goto(url + '?still#kierowca');
    await p.waitForFunction('window.__drv && window.__drv.on', null, { timeout: 90000 });
    await p.click('#b-wroc'); await p.waitForFunction('!window.__drv.on', null, { timeout: 20000 });
    ok(nm + ': wejscie wprost z adresu i powrot', p.url().includes('/primera/'));
    await p.route('https://lab.cichocki.co.uk/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>w</title>' }));
    await p.click('#b-wiz'); await p.waitForURL('https://lab.cichocki.co.uk/', { timeout: 20000 });
    ok(nm + ': "Wizytowka" prowadzi na lab.cichocki.co.uk', true);
  }
  await b.close();
  console.log(bad ? 'NIEPOWODZENIA: ' + bad : 'wszystko przeszlo');
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
