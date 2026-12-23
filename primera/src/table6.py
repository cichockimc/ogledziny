"""Etap 6: przod - polozenia lamp, atrapy i zderzaka: model (siatka) kontra rysunek (odczyt automatyczny)."""
import json
import sys

sys.argv = sys.argv[:1]
sys.path.insert(0, 'gen')
import numpy as np

import build as B
import probe as P

xs = np.array(B.build_stations())
V = np.array([B.station(x) for x in xs])
mats = {}


def mat(i, j):
    if (i, j) not in mats:
        mats[(i, j)] = B.face_material(list(xs), V, i, j)
    return mats[(i, j)]


def region(tag, cap=True):
    """Zakres y i z scian o danym materiale na czole auta (widok z przodu)."""
    pts = []
    for i in range(len(xs) - 1):
        if cap and xs[i] > B.CAP_F_END:
            continue
        for j in range(B.J_SILL, B.J_BT):
            if mat(i, j) == tag:
                pts += [V[i, j], V[i, j + 1], V[i + 1, j], V[i + 1, j + 1]]
    return np.array(pts) * 1000


def near(view, kind, c, expect, half=40):
    r = [p for p, w in P.scan(view, kind, c, expect - half, expect + half)]
    return min(r, key=lambda p: abs(p - expect)) if r else None


rows = []


def add(name, d, m):
    if d is not None:
        rows.append((name, d, m, m - d))


head = region('f_head')
ind = region('f_ind')
gr = region('f_grille')
vent = region('f_vent')
zmid = 0.5 * (head[:, 2].min() + head[:, 2].max())
add('reflektor: krawedz wewnetrzna (y)', near('front', 'h', zmid, -head[:, 1].min()) and abs(near('front', 'h', zmid, -head[:, 1].min())), head[:, 1].min())
add('reflektor / kierunkowskaz: podzial (y)', abs(near('front', 'h', zmid, -head[:, 1].max())), head[:, 1].max())
add('kierunkowskaz: krawedz zewnetrzna (y)', abs(near('front', 'h', zmid, -ind[:, 1].max())), ind[:, 1].max())
add('lampy: dolna krawedz (z)', near('front', 'v', -500, head[:, 2].min()), head[:, 2].min())
add('lampy: gorna krawedz (z)', near('front', 'v', -500, head[:, 2].max()), head[:, 2].max())
gz = 0.5 * (gr[:, 2].min() + gr[:, 2].max())
add('atrapa: krawedz zewnetrzna (y)', abs(near('front', 'h', gz, -gr[:, 1].max())), gr[:, 1].max())
add('atrapa: dolna krawedz (z)', near('front', 'v', -160, gr[:, 2].min(), 25), gr[:, 2].min())
add('atrapa: gorna krawedz (z)', near('front', 'v', -160, gr[:, 2].max(), 25), gr[:, 2].max())
side_v = vent[vent[:, 1] > 400]
mid_v = vent[vent[:, 1] < 400]


def blob(view, kind, c, lo, hi, inside):
    """Poczatek i koniec ciemnego (wypelnionego) odcinka zawierajacego punkt inside."""
    t = np.arange(lo, hi, 1.0)
    vals = P.sample(view, np.full_like(t, c), t) if kind == 'v' else P.sample(view, t, np.full_like(t, c))
    dark = vals < P.TH
    k = int(np.argmin(np.abs(t - inside)))
    if not dark[k]:
        return None, None
    a = b = k
    while a > 0 and dark[a - 1]:
        a -= 1
    while b + 1 < len(t) and dark[b + 1]:
        b += 1
    return t[a], t[b]


y0, y1 = blob('front', 'h', 345, -800, -400, -600)     # powyzej bialej szczeliny wewnatrz wlotu
z0, z1 = blob('front', 'v', -600, 200, 420, 300)
add('wlot narozny: krawedz wewnetrzna (y)', -y1 if y1 else None, side_v[:, 1].min())
add('wlot narozny: krawedz zewnetrzna (y)', -y0 if y0 else None, side_v[:, 1].max())
add('wlot narozny: dol (z)', z0, side_v[:, 2].min())
add('wlot narozny: gora (z)', z1, side_v[:, 2].max())
add('wlot srodkowy: krawedz boczna (y)', abs(near('front', 'h', 300, -mid_v[:, 1].max())), mid_v[:, 1].max())
add('wlot srodkowy: dol (z)', near('front', 'v', -150, mid_v[:, 2].min(), 25), mid_v[:, 2].min())
add('wlot srodkowy: gora (z)', near('front', 'v', -150, mid_v[:, 2].max(), 25), mid_v[:, 2].max())
i0 = 0
for nm, z in (('zderzak: gorna krawedz czola', 506), ('zderzak: dolna krawedz czola', 400)):
    j = int(np.argmin(np.abs(V[i0, :B.J_BT, 2] * 1000 - z)))
    add(nm + ' (z)', near('side', 'v', 30, z, 25), V[i0, j, 2] * 1000)


def first_edge(view, z):
    """Zewnetrzna krawedz obrysu czola na wysokosci z (jak w pomiarze sylwetek: krawedz linii + 6 mm)."""
    t = np.arange(-40, 500, 1.0)
    vals = P.sample(view, t, np.full_like(t, z))
    idx = np.where(vals < P.TH)[0]
    return t[idx[0]] + 6 if len(idx) else None


col = V[i0, B.J_SILL - 1:B.J_BT + 1]
top = V[:60, -1]
for z in (230, 330, 360, 450, 540, 580, 620, 660, 700, 730):
    if z < 692:
        m = float(np.interp(z / 1000, col[:, 2], col[:, 0])) * 1000
    else:               # nad krawedzia maski: obrys maski w osi auta
        m = float(np.interp(z / 1000, top[:, 2], top[:, 0])) * 1000
    add(f'profil czola w osi auta, z={z} (x)', first_edge('side', z), m)
# obrys zderzaka z gory: x dla polowy szerokosci y (srednia z lewej i prawej strony rysunku)
for y in (300, 450, 600, 700, 750):
    r = []
    for sgn in (-1, 1):
        q = [p for p, w in P.scan('top', 'h', sgn * y, -40, 500)]
        if q:
            r.append(q[0])
    jm = B.J_M1
    m = float(np.interp(y / 1000, V[:40, jm, 1], V[:40, jm, 0])) * 1000
    add(f'obrys zderzaka z gory, y={y} (x)', float(np.mean(r)) if r else None, m)
side_ind = region('f_ind', cap=False)
add('kierunkowskaz: koniec na boku (x)', near('side', 'h', 620, side_ind[:, 0].max(), 50), side_ind[:, 0].max())

print(f"{'element':44s} {'rysunek':>8s} {'model':>8s} {'roznica':>8s}")
for name, d, m, e in rows:
    print(f'{name:44s} {d:8.0f} {m:8.0f} {e:+8.0f}' + ('   <-- ponad 15 mm' if abs(e) > 15 else ''))
err = np.array([abs(r[3]) for r in rows])
print(f'pozycji: {len(rows)}, srednio {err.mean():.1f} mm, najwiecej {err.max():.0f} mm, ponad 15 mm: {(err > 15).sum()}')
json.dump([dict(element=r[0], rysunek=round(r[1]), model=round(r[2]), roznica=round(r[3])) for r in rows],
          open('shots/ov/tabela_etap6.json', 'w'), ensure_ascii=False, indent=1)
