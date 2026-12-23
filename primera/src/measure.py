"""Pomiar: odchylka obrysu modelu od rysunku fabrycznego w 4 rzutach (mm).

Wejscie: ref/rysunek.jpg (4 rzuty), shots/sil/sil_{side,front,rear,top}.png (sylwetki modelu, 2200x1240, 2.6 m polowy).
Wyjscie: tabela w mm i obrazy roznic shots/sil/diff_*.png (szary = zgodne, niebieski = tylko model, czerwony = tylko rysunek).
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

G = 4.0                                   # mm na piksel wspolnej siatki
PXM = 2200 / 5200.0                       # px/mm w zrzutach modelu
CROPS = {'side': (382, 4, 1211, 279), 'front': (4, 4, 381, 279), 'rear': (4, 298, 386, 586), 'top': (386, 281, 1211, 656)}
DISK = ndi.generate_binary_structure(2, 1)


def level_ground(a):
    """Prostuje rzut tak, zeby linia podloza byla pozioma; zwraca (obraz, wiersz gornej krawedzi linii)."""
    dark = a < 140
    H, W = dark.shape
    f = dark.mean(1)
    pk = int(np.argmax(f[H // 2:]) + H // 2)
    xs, ys = [], []
    for x in range(3, W - 3):
        if dark[pk - 14:pk - 8, x].any():
            continue                                   # kolumna pod opona albo zderzakiem
        r = np.where(dark[pk - 7:pk + 4, x])[0]
        if len(r):
            xs.append(x)
            ys.append(pk - 7 + r.min())
    xs, ys = np.array(xs, float), np.array(ys, float)
    k, b = np.polyfit(xs, ys, 1)
    res = ys - (k * xs + b)
    keep = np.abs(res) < 1.5
    k, b = np.polyfit(xs[keep], ys[keep], 1)
    yy, xx = np.meshgrid(np.arange(H), np.arange(W), indexing='ij')
    out = ndi.map_coordinates(a.astype(np.float32), [yy + k * (xx - W / 2.0), xx], order=1, mode='nearest')
    return out, int(round(b + k * W / 2.0)), float(k)


def bp_silhouette(gray, view):
    x0, y0, x1, y1 = CROPS[view]
    a = gray[y0:y1, x0:x1].astype(np.float32)
    g = None
    if view != 'top':
        a, g, k = level_ground(a)
    dark = a < 140
    if g is not None:
        dark[g:, :] = False                              # linia podloza i wszystko pod nia
        dark[g, :] = True                                # zamkniecie od dolu (opony stoja na tej linii)
    closed = ndi.binary_dilation(dark, iterations=2)
    lab, n = ndi.label(~closed)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    outside = np.isin(lab, list(border - {0}))
    if g is not None:
        cols = np.where(dark[:g - 12].any(0))[0]
        xa, xb = cols.min(), cols.max()
        for fx in np.linspace(0.38, 0.62, 9):
            l = lab[g - 9, int(xa + fx * (xb - xa))]
            if l:
                outside |= lab == l
    sil = ~outside
    if g is not None:
        sil[g:, :] = False
    sil = ndi.binary_opening(sil, structure=np.ones((7, 7), bool))
    if g is not None:
        sil[g:g + 8, :] = sil[g - 1, :]                  # przedluzenie styku opon w dol, zeby erozja nie podniosla podloza
    sil = ndi.binary_erosion(sil, iterations=3)          # cofniecie pogrubienia (2 px) i polowy grubosci kreski (1 px)
    if g is not None:
        sil[g:, :] = False
    lab2, n2 = ndi.label(sil)
    if n2 > 1:
        sizes = ndi.sum(sil, lab2, range(1, n2 + 1))
        sil = lab2 == (1 + int(np.argmax(sizes)))
    return colfill(sil) if view != 'top' else sil


def colfill(m):
    """Wypelnia kolumny miedzy najwyzszym a najnizszym punktem (szczelina miedzy opona a nadkolem to nadal auto)."""
    out = m.copy()
    any_ = m.any(0)
    top = np.argmax(m, 0)
    bot = m.shape[0] - 1 - np.argmax(m[::-1], 0)
    rows = np.arange(m.shape[0])[:, None]
    out |= (rows >= top[None, :]) & (rows <= bot[None, :]) & any_[None, :]
    return out


def bbox(m):
    ys, xs = np.where(m)
    return xs.min(), xs.max(), ys.min(), ys.max()


def resample(mask, fx, fy, shape):
    """mask -> siatka (shape); fx(u), fy(v) daja wspolrzedne zrodla w px dla wspolrzednych siatki w mm."""
    H, W = shape
    jj, ii = np.meshgrid(np.arange(W), np.arange(H))
    out = ndi.map_coordinates(mask.astype(np.float32), [fy(ii), fx(jj)], order=1, mode='constant', cval=0.0)
    return out > 0.5


def contour(m):
    return m & ~ndi.binary_erosion(m, structure=DISK, border_value=0)


def stats(a, b):
    ca, cb = contour(a), contour(b)
    da = ndi.distance_transform_edt(~cb)[ca] * G
    db = ndi.distance_transform_edt(~ca)[cb] * G
    d = np.concatenate([da, db])
    return float(d.mean()), float(np.percentile(d, 95)), float(d.max())


def main():
    gray = np.asarray(Image.open('ref/rysunek.jpg').convert('L'))
    bp = {v: bp_silhouette(gray, v) for v in CROPS}
    res = {}
    out = {}
    LEN, WID, HGT = 4400.0, 1700.0, 1390.0     # wymiary katalogowe: kazdy rzut rysunku jest do nich normalizowany
    for view in ('side', 'top', 'front', 'rear'):
        m = np.asarray(Image.open(f'shots/sil/sil_{view}.png').convert('L')) < 128
        b = bp[view]
        bx0, bx1, by0, by1 = bbox(b)
        if view == 'side':
            sx, sy = (bx1 - bx0) / LEN, (by1 - by0) / HGT
            res['bok_px_na_m'] = [round(sx * 1000, 1), round(sy * 1000, 1)]
            U0, U1, V0, V1 = -200, 4600, -100, 1500
            mfx = lambda j: 1100 + ((U0 + j * G) - 2200) * PXM
            mfy = lambda i: 620 - ((V1 - i * G) - 700) * PXM
            bfx = lambda j, sx=sx, bx0=bx0: bx0 + (U0 + j * G) * sx
            bfy = lambda i, sy=sy, by1=by1: by1 - (V1 - i * G) * sy
        elif view == 'top':
            sx = (bx1 - bx0) / LEN
            wmax, mids = 0, []
            for fx in np.concatenate([np.linspace(0.10, 0.28, 12), np.linspace(0.45, 0.95, 30)]):   # bez lusterek
                ys = np.where(b[:, int(bx0 + fx * (bx1 - bx0))])[0]
                wmax = max(wmax, ys.max() - ys.min())
                mids.append(0.5 * (ys.min() + ys.max()))
            sy = wmax / WID                                # najwieksza szerokosc nadwozia = 1700 mm
            cy = float(np.median(mids))
            res['gora_px_na_m'] = [round(sx * 1000, 1), round(sy * 1000, 1)]
            U0, U1, V0, V1 = -200, 4600, -1100, 1100
            mfx = lambda j: 1100 + ((U0 + j * G) - 2200) * PXM
            mfy = lambda i: 620 + (V0 + i * G) * PXM
            bfx = lambda j, sx=sx, bx0=bx0: bx0 + (U0 + j * G) * sx
            bfy = lambda i, sy=sy, cy=cy: cy + (V0 + i * G) * sy
        else:
            sy = (by1 - by0) / HGT
            row = b[int(by1 - 500 * sy)]
            xs = np.where(row)[0]
            cx = 0.5 * (xs.min() + xs.max())
            sx = (xs.max() - xs.min()) / WID
            res[view + '_px_na_m'] = [round(sx * 1000, 1), round(sy * 1000, 1)]
            U0, U1, V0, V1 = -1100, 1100, -100, 1500
            mfx = lambda j: 1100 + (U0 + j * G) * PXM
            mfy = lambda i: 620 - ((V1 - i * G) - 700) * PXM
            bfx = lambda j, sx=sx, cx=cx: cx + (U0 + j * G) * sx
            bfy = lambda i, sy=sy, by1=by1: by1 - (V1 - i * G) * sy
        shape = (int((V1 - V0) / G), int((U1 - U0) / G))
        M = resample(m, mfx, mfy, shape)
        if view != 'top':
            M = colfill(M)
        B = resample(b, bfx, bfy, shape)
        if view != 'side':
            # rysunek odreczny nie jest symetryczny (lewa i prawa strona roznia sie o 6-9 mm srednio),
            # wiec porownuje z ksztaltem usrednionym z obu stron
            sd = lambda mm: ndi.distance_transform_edt(~mm) - ndi.distance_transform_edt(mm)
            a_ = sd(B)
            B = (a_ + np.flip(a_, axis=0 if view == 'top' else 1)) / 2 < 0
        if view in ('front', 'rear'):
            # spod auta miedzy oponami: rysunek pokazuje tam tylko dolna krawedz zderzaka, nie podwozie
            j0, j1 = int((-640 - U0) / G), int((640 - U0) / G)
            i0, i1 = int((V1 - 300) / G), int((V1 - 0) / G)
            M[i0:i1, j0:j1] = B[i0:i1, j0:j1]
        if view == 'side':
            # szczelina miedzy opona a krawedzia nadkola przy podlozu: na rysunku pusta, w modelu widac przez nia spod auta
            for ax in (868, 3418):
                for xa, xb in ((ax - 420, ax - 285), (ax + 285, ax + 420)):
                    j0, j1 = int((xa - U0) / G), int((xb - U0) / G)
                    i0, i1 = int((V1 - 290) / G), int((V1 - 0) / G)
                    M[i0:i1, j0:j1] = B[i0:i1, j0:j1]
        mean, p95, mx = stats(M, B)
        out[view] = dict(srednio=round(mean, 1), p95=round(p95, 1), max=round(mx, 1))
        img = np.full(shape + (3,), 255, np.uint8)
        img[M & B] = (205, 205, 205)
        img[M & ~B] = (40, 90, 230)
        img[~M & B] = (230, 60, 50)
        Image.fromarray(img).resize((shape[1] * 2, shape[0] * 2), Image.NEAREST).save(f'shots/sil/diff_{view}.png')
    print(json.dumps(res, ensure_ascii=False))
    names = {'side': 'bok', 'top': 'gora', 'front': 'przod', 'rear': 'tyl'}
    print('rzut    srednio   p95    max   [mm]')
    for v in ('side', 'top', 'front', 'rear'):
        o = out[v]
        print(f"{names[v]:6s} {o['srednio']:7.1f} {o['p95']:6.1f} {o['max']:6.1f}")
    json.dump(out, open('shots/sil/wynik.json', 'w'))


if __name__ == '__main__':
    main()
