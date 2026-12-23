"""Tekstury deski rozdzielczej: out/zegary.png (zestaw wskaznikow) i out/konsola.png (radio, nawiew). Uklad pogladowy wg zdjec P10."""
import math
import os
import sys

import cairocffi as cairo

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)


def surf(w, h, bg):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, w, h)
    c = cairo.Context(s)
    c.set_source_rgb(*bg)
    c.paint()
    return s, c


def text(c, x, y, t, size, col=(.92, .93, .9), bold=False):
    c.select_font_face('DejaVu Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)
    xb, yb, w, h, _, _ = c.text_extents(t)
    c.set_source_rgb(*col)
    c.move_to(x - w / 2 - xb, y - h / 2 - yb)
    c.show_text(t)


def dial(c, cx, cy, r, vals, a0, a1, minor, fs, value, red_from=None):
    """Tarcza: opisy rozlozone rowno od kata a0 do a1 (stopnie, zgodnie z zegarem, 0 = prawo)."""
    n = len(vals) - 1
    c.set_source_rgb(.012, .012, .014)
    c.arc(cx, cy, r * 1.08, 0, 2 * math.pi)
    c.fill()
    for k in range(n * minor + 1):
        f = k / (n * minor)
        a = math.radians(a0 + (a1 - a0) * f)
        major = k % minor == 0
        red = red_from is not None and f >= red_from - 1e-6
        c.set_source_rgb(*((.85, .10, .06) if red else (.92, .93, .9)))
        c.set_line_width(r * (.026 if major else .013))
        r0 = r * (.85 if major else .91)
        c.move_to(cx + r0 * math.cos(a), cy + r0 * math.sin(a))
        c.line_to(cx + r * math.cos(a), cy + r * math.sin(a))
        c.stroke()
        if major and vals[k // minor] != '':
            text(c, cx + r * .69 * math.cos(a), cy + r * .69 * math.sin(a), vals[k // minor], fs)
    a = math.radians(a0 + (a1 - a0) * value)
    c.set_source_rgb(.93, .30, .06)
    c.set_line_width(r * .035)
    c.move_to(cx - r * .14 * math.cos(a), cy - r * .14 * math.sin(a))
    c.line_to(cx + r * .82 * math.cos(a), cy + r * .82 * math.sin(a))
    c.stroke()
    c.set_source_rgb(.05, .05, .055)
    c.arc(cx, cy, r * .11, 0, 2 * math.pi)
    c.fill()


s, c = surf(1536, 512, (.02, .02, .023))
dial(c, 490, 270, 205, [str(v) for v in range(0, 7)], 135, 405, 4, 34, 0.0, red_from=5 / 6)
text(c, 490, 355, 'x1000 r/min', 19)
dial(c, 985, 270, 205, [str(v) for v in range(0, 221, 20)], 135, 405, 2, 26, 0.0)
text(c, 985, 205, 'km/h', 21)
c.set_source_rgb(.10, .10, .11)
c.rectangle(905, 335, 160, 34)
c.fill()
text(c, 985, 352, '1 4 8 2 0 6', 23)
dial(c, 165, 285, 105, ['C', '', 'H'], 200, 340, 2, 26, 0.0)
text(c, 165, 335, 'TEMP', 17)
dial(c, 1330, 285, 105, ['E', '', 'F'], 200, 340, 2, 26, 0.55)
text(c, 1330, 335, 'FUEL', 17)
s.write_to_png(os.path.join(OUT, 'zegary.png'))

# konsola: rzad przyciskow, radio, panel nawiewu (kratki sa geometria)
s, c = surf(768, 640, (.055, .055, .06))


def rr(x, y, w, h, r, col):
    c.new_sub_path()
    for (ax, ay, a) in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        c.arc(ax, ay, r, math.radians(a), math.radians(a + 90))
    c.close_path()
    c.set_source_rgb(*col)
    c.fill()


for k in range(5):
    red = k == 2
    rr(44 + k * 138, 22, 126, 70, 8, (.55, .03, .03) if red else (.025, .025, .028))
c.set_source_rgb(.95, .95, .95)
c.set_line_width(5)
c.move_to(383, 36); c.line_to(411, 80); c.line_to(355, 80); c.close_path(); c.stroke()
rr(40, 122, 688, 196, 8, (.016, .016, .018))
rr(170, 142, 430, 62, 4, (.03, .05, .04))
text(c, 385, 173, 'FM  98.8', 36, (.45, .85, .55))
rr(170, 226, 430, 26, 3, (.0, .0, .0))
for k in range(6):
    rr(172 + k * 73, 268, 62, 32, 4, (.09, .09, .10))
for x in (104, 664):
    c.set_source_rgb(.10, .10, .11); c.arc(x, 200, 42, 0, 7); c.fill()
    c.set_source_rgb(.03, .03, .035); c.arc(x, 200, 30, 0, 7); c.fill()
    c.set_source_rgb(.8, .8, .8); c.set_line_width(4); c.move_to(x, 172); c.line_to(x, 188); c.stroke()
rr(40, 352, 688, 250, 8, (.022, .022, .025))
for k, (y, col) in enumerate(((410, None), (490, 'temp'))):
    c.set_source_rgb(0, 0, 0); c.rectangle(90, y - 7, 430, 14); c.fill()
    if col:
        c.set_source_rgb(.10, .25, .75); c.rectangle(90, y + 16, 215, 6); c.fill()
        c.set_source_rgb(.75, .08, .06); c.rectangle(305, y + 16, 215, 6); c.fill()
    rr((180, 250)[k], y - 22, 26, 44, 4, (.16, .16, .17))
c.set_source_rgb(.10, .10, .11); c.arc(630, 450, 58, 0, 7); c.fill()
c.set_source_rgb(.8, .8, .8); c.set_line_width(6); c.move_to(630, 400); c.line_to(630, 432); c.stroke()
for k in range(5):
    a = math.radians(-150 + 30 * k)
    text(c, 630 + 82 * math.cos(a), 450 + 82 * math.sin(a), str(k), 22)
for k in range(4):
    rr(100 + k * 106, 540, 92, 42, 5, (.07, .07, .08))
s.write_to_png(os.path.join(OUT, 'konsola.png'))
print('ok')
