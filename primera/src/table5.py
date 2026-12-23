"""Etap 5: tabela polozen linii szyb, slupkow i drzwi - model (wierzcholki siatki) kontra rysunek (odczyt gen/probe.py)."""
import json
import sys

sys.argv = sys.argv[:1]
sys.path.insert(0, 'gen')
import numpy as np

import build as B
import probe as P

xs = np.array(B.build_stations())
V = np.array([B.station(x) for x in xs])
X0 = np.array([B.X0(x) for x in xs])
JB, JR = B.J_BT, B.J_RAIL
JGT = JB + 5                    # gorna krawedz szyby


def drawing(kind, c, expect, lo, hi):
    """Linia rysunku najblizsza oczekiwanej wartosci na prostej x=c ('v') albo z=c ('h')."""
    r = P.scan('side', kind, c, lo, hi)
    if not r:
        return None
    return min((p for p, w in r), key=lambda p: abs(p - expect))


def level_z(j, x):
    """Wysokosc linii poziomu j modelu w miejscu x (mm)."""
    return float(np.interp(x / 1000, V[:, j, 0], V[:, j, 2])) * 1000


def station_x(x0, z):
    """Polozenie x linii stacji (o podstawie x0 na linii szyb) na wysokosci z (mm)."""
    i = int(np.argmin(np.abs(X0 - x0)))
    col = V[i, B.J_SILL:JR + 1]
    return float(np.interp(z / 1000, col[:, 2], col[:, 0])) * 1000


rows = []


def add(name, d, m):
    if d is None:
        return
    rows.append((name, d, m, m - d))


for x in (1500, 1950, 2100, 2500, 2900, 3250):       # przy x=1700-1850 rysunek ma w tym miejscu kierownice
    add(f'dolna krawedz szyb, x={x}', drawing('v', x, level_z(JB, x), 800, 960), level_z(JB, x))
for x in (1700, 1900, 2200, 2500, 2800):
    add(f'gorna krawedz szyb, x={x}', drawing('v', x, level_z(JGT, x), 1050, 1420), level_z(JGT, x))
for x in (1500, 1700, 2000, 2500, 3000, 3300, 3500, 3650):
    add(f'slupek A / rynienka / slupek C, x={x}', drawing('v', x, level_z(JR, x), 950, 1420), level_z(JR, x))
for nm, x0 in (('slupek B - przednia krawedz', B.X_BP0), ('szczelina drzwi w slupku B', B.X_BGAP),
               ('slupek B - tylna krawedz', B.X_BP1), ('listwa dzielaca szybe', B.X_DIV),
               ('tylna krawedz malej szybki', B.X_QG), ('tylna krawedz tylnych drzwi', B.X_DOOR_R)):
    for z in (950, 1100, 1220):
        m = station_x(x0, z)
        if x0 == B.X_DIV:               # listwa ma dwie krawedzie; porownuje jej srodek
            m = 0.5 * (station_x(x0 - B.QG_SEAL, z) + station_x(x0 + B.QG_SEAL, z))
        add(f'{nm}, z={z}', drawing('h', z, m, m - 60, m + 60), m)
for z in (850, 700, 500, 380):
    m = station_x(B.X_DOOR_R, z)
    add(f'tylne drzwi pod linia szyb, z={z}', drawing('h', z, m, m - 60, m + 60), m)
for z in (800, 600, 400):
    m = station_x(B.X_BGAP, z)
    add(f'szczelina miedzy drzwiami, z={z}', drawing('h', z, m, m - 50, m + 50), m)
    m = station_x(B.X_DOOR_F, z)
    add(f'przednia krawedz przednich drzwi, z={z}', drawing('h', z, m, m - 50, m + 50), m)
for x in (1500, 2500, 3300):
    m = B.z_crease(x / 1000) * 1000
    add(f'przetloczenie pod klamkami, x={x}', drawing('v', x, m, m - 40, m + 40), m)
for x in (3600, 3900, 4200):
    add(f'bark tylnego blotnika, x={x}', drawing('v', x, level_z(JB, x), 860, 940), level_z(JB, x))

print(f"{'linia':46s} {'rysunek':>8s} {'model':>8s} {'roznica':>8s}")
worst = 0
for name, d, m, e in rows:
    worst = max(worst, abs(e))
    print(f'{name:46s} {d:8.0f} {m:8.0f} {e:+8.0f}' + ('   <-- ponad 15 mm' if abs(e) > 15 else ''))
err = np.array([abs(r[3]) for r in rows])
print(f'pozycji: {len(rows)}, srednio {err.mean():.1f} mm, najwiecej {err.max():.0f} mm, ponad 15 mm: {(err > 15).sum()}')
json.dump([dict(linia=r[0], rysunek=round(r[1]), model=round(r[2]), roznica=round(r[3])) for r in rows],
          open('shots/ov/tabela_etap5.json', 'w'), ensure_ascii=False, indent=1)
