// Zrzuty podgladu w headless Chrome (SwiftShader). Uzycie: node gen/shot.cjs <port> <outdir> <view[:ortho]>... [--size=WxH]
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const args = process.argv.slice(2);
  const port = args.shift(), out = args.shift();
  let size = [1100, 620];
  const views = [];
  let model = 'primera.glb';
  for (const a of args) {
    if (a.startsWith('--size=')) size = a.slice(7).split('x').map(Number);
    else if (a.startsWith('--model=')) model = a.slice(8);
    else views.push(a);
  }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: size[0], height: size[1] } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  for (const v of views) {
    const [name, mode] = v.split(':');
    await p.goto(`http://localhost:${port}/index.html?dbg&view=${name}${mode === 'ortho' ? '&ortho' : ''}&model=${model}&t=${Date.now()}`);
    await p.waitForFunction('window.done', null, { timeout: 60000 });
    const d = await p.evaluate('window.done');
    if (d.err) { console.log('ERR', d.err); continue; }
    await p.screenshot({ path: `${out}/${name}${mode ? '_' + mode : ''}.jpg`, type: 'jpeg', quality: 86 });
    console.log(name, JSON.stringify(d));
  }
  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
