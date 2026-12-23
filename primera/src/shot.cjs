// Zrzuty podgladu w headless Chrome (SwiftShader).
// Uzycie: node gen/shot.cjs <port> <outdir> <spec>... [--size=WxH] [--model=plik.glb]
// spec: "fl" (widok perspektywiczny), "side:ortho", albo "nazwa@query" (np. "sil_side@sil&o=side")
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
  for (const v of views) {
    let name, query, ext = 'jpg';
    if (v.includes('@')) { [name, query] = v.split('@'); ext = 'png'; }
    else { const [n, mode] = v.split(':'); name = n + (mode ? '_' + mode : ''); query = `view=${n}${mode === 'ortho' ? '&ortho' : ''}`; }
    await p.goto(`http://localhost:${port}/index.html?dbg&${query.replace(/~.*/, '')}&model=${model}&t=${Date.now()}${(query.match(/~(.*)/) || ['', ''])[1] ? '#' + query.match(/~(.*)/)[1] : ''}`);
    await p.waitForFunction('window.done', null, { timeout: 90000 });
    const d = await p.evaluate('window.done');
    if (d.err) { console.log('ERR', d.err); continue; }
    await p.screenshot(ext === 'png' ? { path: `${out}/${name}.png` } : { path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 });
    console.log(name, JSON.stringify(d));
  }
  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
