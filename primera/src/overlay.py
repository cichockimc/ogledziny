"""Naklada linie rysunku fabrycznego (zielone) na rzut modelu, w tej samej normalizacji co pomiar (measure.py).

Wejscie: shots/ov/model_{side,front,rear,top}.jpg (2200x1240, rzut prostokatny), ref/rysunek.jpg.
Wyjscie: shots/ov/ov_{view}.jpg oraz wycinki z siatka co 100 mm (shots/ov/kratka_*.jpg).
"""
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

import measure as M

PXM = M.PXM
gray = np.asarray(Image.open('ref/rysunek.jpg').convert('L'))


def mapping(view):
    x0, y0, x1, y1 = M.CROPS[view]
    a = gray[y0:y1, x0:x1].astype(np.float32)
    if view != 'top':
        a, g, k = M.level_ground(a)
    b = M.bp_silhouette(gray, view)
    bx0, bx1, by0, by1 = M.bbox(b)
    if view == 'side':
        sx, sy = (bx1 - bx0) / 4400.0, (by1 - by0) / 1390.0
        fx = lambda u: bx0 + u * sx
        fy = lambda v: by1 - v * sy
    elif view == 'top':
        sx = (bx1 - bx0) / 4400.0
        wmax, mids = 0, []
        for f in np.concatenate([np.linspace(0.10, 0.28, 12), np.linspace(0.45, 0.95, 30)]):
            ys = np.where(b[:, int(bx0 + f * (bx1 - bx0))])[0]
            wmax = max(wmax, ys.max() - ys.min())
            mids.append(0.5 * (ys.min() + ys.max()))
        sy = wmax / 1700.0
        cy = float(np.median(mids))
        fx = lambda u: bx0 + u * sx
        fy = lambda v: cy + v * sy            # v = poprzecznie [mm], dodatnie = lewa strona auta (dol obrazu)
    else:
        sy = (by1 - by0) / 1390.0
        row = b[int(by1 - 500 * sy)]
        xs = np.where(row)[0]
        cx = 0.5 * (xs.min() + xs.max())
        sx = (xs.max() - xs.min()) / 1700.0
        fx = lambda u: cx + u * sx
        fy = lambda v: by1 - v * sy
    return a, fx, fy


def run(view):
    base = np.asarray(Image.open(f'shots/ov/model_{view}.jpg').convert('RGB')).astype(np.float32)
    H, W = base.shape[:2]
    a, fx, fy = mapping(view)
    Y, X = np.meshgrid(np.arange(H), np.arange(W), indexing='ij')
    if view == 'side':
        u = (X - 1100) / PXM + 2200
        v = (620 - Y) / PXM + 700
    elif view == 'top':
        u = (X - 1100) / PXM + 2200
        v = (Y - 620) / PXM
    else:
        u = (X - 1100) / PXM
        v = (620 - Y) / PXM + 700
    g = ndi.map_coordinates(a, [fy(v), fx(u)], order=1, mode='constant', cval=255)
    m = np.clip((170 - g) / 110, 0, 1)[..., None]
    out = base * (1 - 0.92 * m) + np.array([0, 255, 80], np.float32) * 0.92 * m
    im = Image.fromarray(out.astype(np.uint8))
    im.save(f'shots/ov/ov_{view}.jpg', quality=90)
    return im


def grid_crop(im, view, u0, u1, v0, v1, name, step=100):
    """Wycinek z siatka co 100 mm i opisem co 200 mm (wspolrzedne auta w mm)."""
    if view == 'side':
        X0, X1 = 1100 + (u0 - 2200) * PXM, 1100 + (u1 - 2200) * PXM
        Y0, Y1 = 620 - (v1 - 700) * PXM, 620 - (v0 - 700) * PXM
    else:
        X0, X1 = 1100 + u0 * PXM, 1100 + u1 * PXM
        Y0, Y1 = 620 - (v1 - 700) * PXM, 620 - (v0 - 700) * PXM
    c = im.crop((int(X0), int(Y0), int(X1), int(Y1)))
    k = 1100 / c.width
    c = c.resize((1100, int(c.height * k)), Image.LANCZOS)
    d = ImageDraw.Draw(c)
    s = PXM * k
    for u in range(int(np.ceil(u0 / step) * step), int(u1) + 1, step):
        x = (u - u0) * s
        d.line([(x, 0), (x, c.height)], fill=(255, 255, 255) if u % 500 else (255, 230, 0), width=1)
        if u % 200 == 0:
            d.text((x + 2, 2), str(u), fill=(255, 255, 0))
    for v in range(int(np.ceil(v0 / step) * step), int(v1) + 1, step):
        y = (v1 - v) * s
        d.line([(0, y), (c.width, y)], fill=(255, 255, 255) if v % 500 else (255, 230, 0), width=1)
        if v % 200 == 0:
            d.text((2, y + 2), str(v), fill=(255, 255, 0))
    c.save(f'shots/ov/{name}.jpg', quality=90)


if __name__ == '__main__':
    for view in ('side', 'front', 'rear', 'top'):
        im = run(view)
        if view == 'side':
            grid_crop(im, 'side', 900, 2600, 300, 1450, 'kratka_bok_przod')
            grid_crop(im, 'side', 2300, 4000, 300, 1450, 'kratka_bok_tyl')
            grid_crop(im, 'side', -50, 1100, 100, 900, 'kratka_bok_nos')
            grid_crop(im, 'side', 3500, 4450, 100, 1100, 'kratka_bok_ogon')
        if view in ('front', 'rear'):
            grid_crop(im, view, -1000, 1000, 100, 1150, f'kratka_{"przod" if view == "front" else "tyl"}')
    print('ok')
