"""Etap 8: kola, nadkola i detale boczne - model kontra rysunek (odczyt automatyczny)."""
import json
import math
import sys

sys.argv = sys.argv[:1]
sys.path.insert(0, 'gen')
import numpy as np

import build as B
import probe as P

rows = []


def add(name, d, m):
    if d is not None:
        rows.append((name, d, m, m - d))


def ray_lines(cx, cz, ang, lo=200, hi=430):
    t = np.arange(lo, hi, 1.0)
    a = math.radians(ang)
    vals = P.sample('side', cx + t * np.cos(a), cz + t * np.sin(a))
    return [p for p, w in P.runs(vals, t)]


def model_arch(cx, cz, ang, ax, ar, az, ah):
    """Odleglosc krawedzi nadkola modelu od punktu (cx, cz) wzdluz promienia."""
    a = math.radians(ang)
    for t in np.arange(200, 450, 0.25):
        x, z = cx + t * math.cos(a), cz + t * math.sin(a)
        if z >= az * 1000:
            inside = ((x - ax * 1000) / (ar * 1000)) ** 2 + ((z - az * 1000) / (ah * 1000)) ** 2 <= 1
        else:
            inside = abs(x - ax * 1000) <= ar * 1000
        if not inside:
            return t
    return None


for nm, (cx, cz), arch in (('przednie', (866, 270), B.ARCHES[0]), ('tylne', (3428, 268), B.ARCHES[1])):
    for ang in (25, 55, 90, 125, 155):
        r = ray_lines(cx, cz, ang)
        m = model_arch(cx, cz, ang, *arch)
        d = min((p for p in r if p > 330), key=lambda p: abs(p - m), default=None)
        add(f'nadkole {nm}: krawedz pod katem {ang} st. (promien)', d, m)
    r = ray_lines(cx, cz, 90, 200, 330)
    add(f'opona {nm}: gora (z)', cz + r[0] + 5 if r else None, (B.WHEEL_Z + B.R_TYRE) * 1000)

# os kol: srodek miedzy przednia i tylna krawedzia opony na wysokosci osi
for nm, ax, x0 in (('przednia', B.AX_F, 866), ('tylna', B.AX_R, 3428)):
    r = [p for p, w in P.scan('side', 'h', 290, x0 - 340, x0 + 340)]
    left = [p for p in r if p < x0 - 200]
    right = [p for p in r if p > x0 + 200]
    if left and right:              # krawedzie opony: linie najblizsze srodkowi kola po obu stronach
        add(f'os {nm} (x)', 0.5 * (max(left) + min(right)), ax * 1000)


def near(kind, c, expect, half=30):
    r = [p for p, w in P.scan('side', kind, c, expect - half, expect + half)]
    return min(r, key=lambda p: abs(p - expect)) if r else None


# detale boczne: wymiary nakladek sa wpisane w build_details(), tu porownanie z liniami rysunku
for nm, x, z, w, h in (('klamka przednia', 2294, 803, 152, 74), ('klamka tylna', 3212, 814, 152, 74),
                       ('klapka wlewu', 3670, 749, 190, 144), ('kierunkowskaz boczny', 1185, 640, 95, 38)):
    add(f'{nm}: przod (x)', near('h', z, x - w / 2), x - w / 2)
    add(f'{nm}: tyl (x)', near('h', z, x + w / 2), x + w / 2)
    add(f'{nm}: dol (z)', near('v', x, z - h / 2), z - h / 2)
    add(f'{nm}: gora (z)', near('v', x, z + h / 2), z + h / 2)
lv = B.LOW
for nm, j, x in (('listwa boczna: dol', B.J_M0, 2000), ('listwa boczna: gora', B.J_SHELF, 2000),
                 ('przetloczenie nad listwa', B.J_CR, 2000), ('dolna krawedz drzwi', B.J_SILL, 2000)):
    add(f'{nm} (z)', near('v', x, lv[j][1] * 1000, 20), lv[j][1] * 1000)

print(f"{'element':52s} {'rysunek':>8s} {'model':>8s} {'roznica':>8s}")
for name, d, m, e in rows:
    print(f'{name:52s} {d:8.0f} {m:8.0f} {e:+8.0f}' + ('   <-- ponad 15 mm' if abs(e) > 15 else ''))
err = np.array([abs(r[3]) for r in rows])
print(f'pozycji: {len(rows)}, srednio {err.mean():.1f} mm, najwiecej {err.max():.0f} mm, ponad 15 mm: {(err > 15).sum()}')
json.dump([dict(element=r[0], rysunek=round(r[1]), model=round(r[2]), roznica=round(r[3])) for r in rows],
          open('shots/ov/tabela_etap8.json', 'w'), ensure_ascii=False, indent=1)
