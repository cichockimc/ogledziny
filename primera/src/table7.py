"""Etap 7: tyl - polozenia lamp, klapy i zderzaka: model (siatka i nakladki) kontra rysunek (odczyt automatyczny)."""
import json
import sys

sys.argv = sys.argv[:1]
sys.path.insert(0, 'gen')
import numpy as np

import build as B
import probe as P

xs = np.array(B.build_stations())
V = np.array([B.station(x) for x in xs])
N = len(xs)
mats = {}


def mat(i, j):
    if (i, j) not in mats:
        mats[(i, j)] = B.face_material(list(xs), V, i, j)
    return mats[(i, j)]


def region(tags):
    pts = []
    for i in range(N - 1):
        for j in range(B.J_SILL, B.J_BT):
            if mat(i, j) in tags:
                pts += [V[i, j], V[i, j + 1], V[i + 1, j], V[i + 1, j + 1]]
    return np.array(pts) * 1000


def near(view, kind, c, expect, half=40):
    r = [p for p, w in P.scan(view, kind, c, expect - half, expect + half)]
    return min(r, key=lambda p: abs(p - expect)) if r else None


def both(fn):
    """Srednia z lewej i prawej strony rysunku (rysunek nie jest symetryczny)."""
    v = [fn(s) for s in (-1, 1)]
    v = [abs(q) for q in v if q is not None]
    return float(np.mean(v)) if v else None


rows = []


def add(name, d, m):
    if d is not None:
        rows.append((name, d, m, m - d))


lamp = region(('r_red', 'r_amb'))
red = region(('r_red',))
cap = lamp[lamp[:, 0] > 4300]
add('lampa: krawedz wewnetrzna (y)', both(lambda s: near('rear', 'h', 700, s * cap[:, 1].min())), cap[:, 1].min())
add('lampa: krawedz zewnetrzna w widoku z tylu (y)', both(lambda s: near('rear', 'h', 690, s * 758)), 758.0)
add('lampa: dol (z)', both(lambda s: near('rear', 'v', s * 450, lamp[:, 2].min())), lamp[:, 2].min())
add('lampa: podzial czerwone / pomaranczowe (z)', both(lambda s: near('rear', 'v', s * 450, red[:, 2].max())), red[:, 2].max())
add('lampa: gora (z)', both(lambda s: near('rear', 'v', s * 450, lamp[:, 2].max())), lamp[:, 2].max())
side = lamp[lamp[:, 1] > 700]
tip = side[np.argmin(side[:, 0])]
# czubek lampy na boku: pierwsza linia rysunku na wysokosci podzialu, patrzac od przodu
r = [p for p, w in P.scan('side', 'h', 735, 4100, 4300)]
add('lampa: czubek na boku (x)', r[0] if r else None, tip[0])
add('lampa cofania: krawedz wewnetrzna (y)', both(lambda s: near('rear', 'h', 780, s * 372, 25)), 372.0)
add('lampa cofania: krawedz zewnetrzna (y)', both(lambda s: near('rear', 'h', 780, s * 516, 25)), 516.0)
for z, y in B.LID_EDGE[::2]:
    add(f'krawedz klapy, z={z * 1000:.0f} (y)', both(lambda s: near('rear', 'h', z * 1000, s * y * 1000, 30)), y * 1000)
add('wneka tablicy: krawedz boczna (y)', both(lambda s: near('rear', 'h', 740, s * 275)), 275.0)
i0 = N - 1
col = V[i0, B.J_SILL:B.J_BT + 1]
for nm, j in (('zderzak: gorna krawedz czola (z)', B.J_SHELF), ('zderzak: polka przy scianie (z)', B.J_CR)):
    add(nm, both(lambda s: near('rear', 'v', s * 300, V[i0, j, 2] * 1000, 20)), V[i0, j, 2] * 1000)


def last_edge(z):
    t = np.arange(3900, 4440, 1.0)
    vals = P.sample('side', t, np.full_like(t, z))
    idx = np.where(vals < P.TH)[0]
    return t[idx[-1]] - 6 if len(idx) else None


top = V[-40:, -1]
for z in (300, 380, 500, 560, 640, 760, 860, 900, 940, 975):
    if z < 906:
        m = float(np.interp(z / 1000, col[:, 2], col[:, 0])) * 1000
    elif z < 947:
        m = (B.L - B.R_TOP) * 1000
    else:
        m = float(np.interp(-z / 1000, -top[::-1, 2][::-1], top[:, 0])) * 1000
    add(f'profil tylu w osi auta, z={z} (x)', last_edge(z), m)
jm = B.J_M1
for y in (300, 500, 650, 725, 750):
    def edge(s):
        t = np.arange(3700, 4440, 1.0)
        vals = P.sample('top', t, np.full_like(t, s * y))
        idx = np.where(vals < P.TH)[0]
        return t[idx[-1]] - 6 if len(idx) else None
    yy = V[-45:, jm, 1][::-1]
    xx = V[-45:, jm, 0][::-1]
    add(f'obrys zderzaka z gory, y={y} (x)', both(edge), float(np.interp(y / 1000, yy, xx)) * 1000)

print(f"{'element':48s} {'rysunek':>8s} {'model':>8s} {'roznica':>8s}")
for name, d, m, e in rows:
    print(f'{name:48s} {d:8.0f} {m:8.0f} {e:+8.0f}' + ('   <-- ponad 15 mm' if abs(e) > 15 else ''))
err = np.array([abs(r[3]) for r in rows])
print(f'pozycji: {len(rows)}, srednio {err.mean():.1f} mm, najwiecej {err.max():.0f} mm, ponad 15 mm: {(err > 15).sum()}')
json.dump([dict(element=r[0], rysunek=round(r[1]), model=round(r[2]), roznica=round(r[3])) for r in rows],
          open('shots/ov/tabela_etap7.json', 'w'), ensure_ascii=False, indent=1)
