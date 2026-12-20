"""Renderuje pojedyncze klatki gry w trybie ?dbg. Użycie: shot.py <url> <out_dir> <w> <h> '<json listy ujęć>'"""
import sys, json, base64
from playwright.sync_api import sync_playwright

url, out, w, h, shots = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), json.loads(sys.argv[5])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
    logs = []
    pg.on('console', lambda m: logs.append(m.type + ': ' + m.text))
    pg.on('pageerror', lambda e: logs.append('PAGEERROR: ' + str(e)))
    pg.goto(url)
    pg.wait_for_function('window.__g && window.__g.info && document.body.classList.contains("playing")', timeout=120000)
    for s in shots:
        if 'js' in s:
            r = pg.evaluate(s['js'])
            if r is not None:
                print(s.get('name', 'js'), json.dumps(r, ensure_ascii=False))
        if 'name' in s and not s.get('noshot'):
            if s.get('page'):
                pg.screenshot(path=f"{out}/{s['name']}.jpg", type='jpeg', quality=80)
            else:
                data = pg.evaluate("(()=>{window.__g.render();return document.getElementById('c').toDataURL('image/jpeg',0.82)})()")
                open(f"{out}/{s['name']}.jpg", 'wb').write(base64.b64decode(data.split(',')[1]))
    for l in logs[:40]:
        print('LOG', l)
    b.close()
