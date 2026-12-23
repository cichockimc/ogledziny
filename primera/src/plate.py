"""Tekstura czarnej tablicy rejestracyjnej wzor 1976 (520 x 120 mm): WSY 521A.

Znaki rysowane recznie jako kreski o stalej grubosci, na wzor zdjecia oryginalnej tablicy
(biale tloczone znaki, czarne tlo, tloczony czarny rant, grawerka legalizacyjna w odstepie).
Wynik: out/tablica_kolor.png i out/tablica_normal.png (mapa normalnych z wytloczenia).
"""
import math
import os
import sys

import cairocffi as cairo
import numpy as np
from PIL import Image, ImageFilter

S = 4.0                    # px na mm
W, H = 520, 120            # mm
GH = 80.0                  # wysokosc znaku
SW = 11.5                  # grubosc kreski
Y0 = (H - GH) / 2          # gora znaku
YB = Y0 + GH               # dol znaku


def glyph(ctx, ch, x, w):
    """Rysuje znak w polu [x, x+w] x [Y0, YB] (mm). Osie kresek cofniete o pol grubosci."""
    h = SW / 2
    l, r, t, b = x + h, x + w - h, Y0 + h, YB - h
    cx = (l + r) / 2
    ctx.set_line_width(SW)
    ctx.set_line_join(cairo.LINE_JOIN_MITER)
    ctx.set_miter_limit(3.0)
    ctx.set_line_cap(cairo.LINE_CAP_BUTT)
    if ch == 'W':
        q = (r - l) / 4
        ctx.move_to(l, t - h)
        ctx.line_to(l + q * 0.95, b)
        ctx.line_to(cx, t + (b - t) * 0.22)
        ctx.line_to(r - q * 0.95, b)
        ctx.line_to(r, t - h)
        ctx.stroke()
    elif ch == 'Y':
        my = t + (b - t) * 0.50
        ctx.move_to(l, t - h)
        ctx.line_to(cx, my)
        ctx.line_to(r, t - h)
        ctx.stroke()
        ctx.move_to(cx, my - 1)
        ctx.line_to(cx, b + h)
        ctx.stroke()
    elif ch == 'A':
        ctx.move_to(l, b + h)
        ctx.line_to(cx, t)
        ctx.line_to(r, b + h)
        ctx.stroke()
        yb = t + (b - t) * 0.68
        k = (yb - t) / (b + h - t)
        ctx.move_to(cx - (cx - l) * k, yb)
        ctx.line_to(cx + (r - cx) * k, yb)
        ctx.stroke()
    elif ch == '1':
        sx = x + w * 0.62
        ctx.move_to(sx - w * 0.46, t + (b - t) * 0.30)
        ctx.line_to(sx, t)
        ctx.line_to(sx, b + h)
        ctx.stroke()
    elif ch == '2':
        rr = (r - l) / 2
        ctx.new_sub_path()
        ctx.arc(cx, t + rr, rr, math.radians(180), math.radians(385))
        px = cx + rr * math.cos(math.radians(25))
        py = t + rr + rr * math.sin(math.radians(25))
        ctx.line_to(l, b)
        ctx.line_to(r + h, b)
        ctx.stroke()
    elif ch == '5':
        rr = (b - t) * 0.315
        cy = b - rr
        ctx.move_to(r + h * 0.4, t)
        ctx.line_to(l, t)
        ctx.line_to(l, cy - rr + 1.5)
        # brzusek
        ctx.line_to(r - rr, cy - rr + 1.5) if False else None
        ctx.stroke()
        ctx.new_sub_path()
        ctx.move_to(l, cy - rr * 0.92)
        ctx.curve_to(l + (r - l) * 0.25, cy - rr * 1.12, r - rr * 0.9, cy - rr * 1.08, r - rr * 0.35, cy - rr * 0.82)
        ctx.arc(r - rr, cy, rr, math.radians(-52), math.radians(90))
        ctx.line_to(l + (r - l) * 0.38, b)
        ctx.curve_to(l + (r - l) * 0.18, b, l + 2, b - rr * 0.30, l - 1, b - rr * 0.62)
        ctx.stroke()
    elif ch == 'S':
        rr = (b - t) / 4 + 0.6
        cyt, cyb = t + rr, b - rr
        ctx.new_sub_path()
        ctx.move_to(r, t + rr * 0.86)
        ctx.curve_to(r - 1.5, t + rr * 0.22, cx + rr * 0.7, t, cx, t)
        ctx.curve_to(l + (cx - l) * 0.28, t, l, t + rr * 0.42, l, cyt)
        ctx.curve_to(l, cyt + rr * 0.72, cx - rr * 0.55, (t + b) / 2 - 2.5, cx, (t + b) / 2)
        ctx.curve_to(cx + rr * 0.55, (t + b) / 2 + 2.5, r, cyb - rr * 0.72, r, cyb)
        ctx.curve_to(r, b - rr * 0.42, r - (r - cx) * 0.28, b, cx, b)
        ctx.curve_to(cx - rr * 0.7, b, l + 1.5, b - rr * 0.22, l, b - rr * 0.86)
        ctx.stroke()


LAYOUT = [('W', 27, 68), ('S', 107, 55), ('Y', 173, 62), ('5', 281, 52), ('2', 344, 52), ('1', 402, 34), ('A', 444, 60)]


def draw(kind):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, int(W * S), int(H * S))
    ctx = cairo.Context(surf)
    ctx.scale(S, S)
    if kind == 'color':
        ctx.set_source_rgb(0.035, 0.036, 0.038)
        ctx.paint()
        ctx.set_source_rgb(0.90, 0.90, 0.88)
    else:
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        ctx.set_source_rgb(1, 1, 1)
    for ch, x, w in LAYOUT:
        glyph(ctx, ch, x, w)
    if kind == 'height':
        # tloczony rant
        ctx.set_line_width(3.2)
        ctx.set_source_rgb(0.8, 0.8, 0.8)
        rad, m = 6.0, 3.2
        ctx.new_sub_path()
        ctx.arc(W - m - rad, m + rad, rad, -math.pi / 2, 0)
        ctx.arc(W - m - rad, H - m - rad, rad, 0, math.pi / 2)
        ctx.arc(m + rad, H - m - rad, rad, math.pi / 2, math.pi)
        ctx.arc(m + rad, m + rad, rad, math.pi, 1.5 * math.pi)
        ctx.close_path()
        ctx.stroke()
        # grawerka legalizacyjna (dwa male znaki w odstepie)
        ctx.set_source_rgb(0.35, 0.35, 0.35)
        ctx.set_line_width(0.5)
        for cy in (46, 78):
            ctx.arc(257, cy, 4.2, 0, 2 * math.pi)
            ctx.stroke()
    else:
        ctx.set_source_rgba(1, 1, 1, 0.10)
        ctx.set_line_width(0.45)
        for cy in (46, 78):
            ctx.arc(257, cy, 4.2, 0, 2 * math.pi)
            ctx.stroke()
        # glowki nitow
        for (px, py) in ((130, 14), (390, 14), (130, 106), (390, 106)):
            ctx.set_source_rgb(0.16, 0.15, 0.14)
            ctx.arc(px, py, 3.6, 0, 2 * math.pi)
            ctx.fill()
    buf = np.frombuffer(surf.get_data(), np.uint8).reshape(int(H * S), int(W * S), 4)
    return buf[:, :, [2, 1, 0]].copy()


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    col = Image.fromarray(draw('color'))
    hgt = Image.fromarray(draw('height')).convert('L').filter(ImageFilter.GaussianBlur(2.2 * S / 4))
    h = np.asarray(hgt, np.float32) / 255.0
    gy, gx = np.gradient(h)
    k = 6.0 * S / 4
    nx, ny, nz = -gx * k, gy * k, np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([(nx / ln * 0.5 + 0.5), (ny / ln * 0.5 + 0.5), (nz / ln * 0.5 + 0.5)], -1)
    # lekkie rozjasnienie krawedzi znakow w kolorze nie jest potrzebne: robi to mapa normalnych
    size = (1040, 240)
    col.resize(size, Image.LANCZOS).save(os.path.join(out_dir, 'tablica_kolor.png'))
    Image.fromarray((nrm * 255).astype(np.uint8)).resize(size, Image.LANCZOS).save(os.path.join(out_dir, 'tablica_normal.png'))
    col.resize((1560, 360), Image.LANCZOS).save(os.path.join(out_dir, 'tablica_podglad.png'))
    print('plate ok')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'out'))
