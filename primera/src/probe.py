"""Odczyt linii rysunku fabrycznego w milimetrach (ta sama normalizacja co measure.py / overlay.py).

  python3 gen/probe.py side v 2000 [zmin zmax]   -> wysokosci z, na ktorych pionowa prosta x=2000 przecina linie rysunku
  python3 gen/probe.py side h 800 [xmin xmax]    -> polozenia x, w ktorych pozioma prosta z=800 przecina linie rysunku
  python3 gen/probe.py side ray 868 295 [n]      -> promienie od punktu (x,z): odleglosci kolejnych linii (nadkola, opony)
"""
import sys

import numpy as np
from scipy import ndimage as ndi

sys.argv, argv = sys.argv[:1], sys.argv[1:]
import overlay as O  # noqa: E402

TH = 150


def runs(vals, coords):
    """Srodki ciemnych odcinkow wzdluz probki."""
    dark = vals < TH
    out = []
    i = 0
    n = len(vals)
    while i < n:
        if dark[i]:
            j = i
            while j + 1 < n and dark[j + 1]:
                j += 1
            w = 255 - vals[i:j + 1]
            c = float((coords[i:j + 1] * w).sum() / w.sum())
            out.append((c, abs(coords[j] - coords[i]) + abs(coords[1] - coords[0])))
            i = j + 1
        else:
            i += 1
    return out


def sample(view, us, vs):
    a, fx, fy = O.mapping(view)
    return ndi.map_coordinates(a, [fy(np.asarray(vs, float)), fx(np.asarray(us, float))], order=1, mode='constant',
                               cval=255)


def scan(view, kind, c, lo, hi, step=1.0):
    t = np.arange(lo, hi + step, step)
    if kind == 'v':
        vals = sample(view, np.full_like(t, c), t)
    else:
        vals = sample(view, t, np.full_like(t, c))
    return runs(vals, t)


def ray(view, cx, cz, ang, rmax=480, step=1.0):
    t = np.arange(120, rmax, step)
    a = np.radians(ang)
    vals = sample(view, cx + t * np.cos(a), cz + t * np.sin(a))
    return runs(vals, t)


if __name__ == '__main__':
    view, kind = argv[0], argv[1]
    if kind in ('v', 'h'):
        c = float(argv[2])
        lo = float(argv[3]) if len(argv) > 3 else (0 if kind == 'v' else -100)
        hi = float(argv[4]) if len(argv) > 4 else (1450 if kind == 'v' else 4500)
        print(view, kind, c, ' '.join(f'{p:.0f}({w:.0f})' for p, w in scan(view, kind, c, lo, hi)))
    else:
        cx, cz = float(argv[2]), float(argv[3])
        for ang in range(0, 181, 15):
            print(f'{ang:4d}', ' '.join(f'{p:.0f}' for p, w in ray(view, cx, cz, ang)))
