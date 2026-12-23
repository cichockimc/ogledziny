"""Nissan Primera P10 sedan (1990) - parametryczny model budowany w Blenderze (bpy).

Uklad: x = odleglosc od czubka przedniego zderzaka (0 .. 4.40 m), y = w bok (+y = prawa strona auta),
z = w gore, z = 0 to podloze. Przy eksporcie auto jest centrowane w x.

Proporcje zdjete z fabrycznego rysunku wymiarowego (bok, przod, tyl, gora):
4400 x 1700 x 1390 mm, rozstaw osi 2550, rozstaw kol 1470/1460.
Uruchomienie: python3 build.py out/primera_raw.glb (wczesniej: python3 plate.py out)
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from scipy.interpolate import PchipInterpolator

L = 4.40
AX_F, AX_R = 0.855, 3.405
TRACK_F, TRACK_R = 1.47, 1.46
R_TYRE = 0.290
ARCH_R = 0.330
ARCH_Z = 0.300


def pch(pts):
    xs, ys = zip(*pts)
    return PchipInterpolator(xs, ys, extrapolate=True)


def sstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- plan (widok z gory): plaski przod i tyl, ciasne narozniki
LCF, PF, LCR, PR = 0.36, 3.2, 0.30, 3.5


def Pf(xr):
    u = min(max(1 - xr / LCF, 0.0), 1.0)
    return (1 - u ** PF) ** (1 / PF)


def Pr(xr):
    u = min(max(1 - (L - xr) / LCR, 0.0), 1.0)
    return (1 - u ** PR) ** (1 / PR)


def P(xr):
    return Pf(xr) * Pr(xr)


def Wh(xr):
    return 0.84 - 0.012 * ((xr - 2.4) / 2.0) ** 2


WREF_F, WREF_R = 0.826, 0.826


def xref_front(y):
    u = (1 - min(y / WREF_F, 1.0) ** PF) ** (1 / PF)
    return LCF * (1 - u)


def xref_rear(y):
    u = (1 - min(y / WREF_R, 1.0) ** PR) ** (1 / PR)
    return L - LCR * (1 - u)


# ---------------------------------------------------------------- profile (widok z boku)
A0, A1, C0, C1 = 1.28, 1.87, 3.20, 3.74  # x szyny dachu: slupek A dol/gora, slupek C gora/dol

z_belt = pch([(0.07, .675), (0.30, .722), (0.70, .805), (1.00, .866), (1.28, .925), (2.42, .969), (3.40, 1.000),
              (3.74, .992), (4.10, .975), (4.33, .962)])
zc_hood = pch([(0.07, .680), (0.30, .742), (0.70, .830), (1.00, .893), (1.12, .918)])
zc_ws = pch([(1.12, .918), (1.45, 1.140), (1.74, 1.330), (1.81, 1.365)])
zc_roof = pch([(1.81, 1.365), (2.10, 1.388), (2.48, 1.396), (2.85, 1.385), (3.14, 1.348)])
zc_rw = pch([(3.14, 1.348), (3.35, 1.262), (3.70, 1.105), (3.92, 1.008)])
zc_deck = pch([(3.92, 1.008), (4.15, .990), (4.28, .985), (4.33, .980)])


def z_c(x):
    if x < 1.12:
        return float(zc_hood(max(x, 0.07)))
    if x < 1.81:
        return float(zc_ws(x))
    if x < 3.14:
        return float(zc_roof(x))
    if x < 3.92:
        return float(zc_rw(x))
    return float(zc_deck(min(x, 4.33)))


zr_A = pch([(A0, float(z_belt(A0))), (1.52, 1.100), (1.77, 1.275), (A1, 1.333)])
zr_roof = pch([(A1, 1.333), (2.48, 1.360), (3.00, 1.345), (C0, 1.318)])
zr_C = pch([(C0, 1.318), (3.38, 1.225), (3.58, 1.095), (C1, float(z_belt(C1)))])


def z_rail(x):
    if x <= A0 or x >= C1:
        return float(z_belt(x))
    if x < A1:
        return float(zr_A(x))
    if x < C0:
        return float(zr_roof(x))
    return float(zr_C(x))


wr_ratio = pch([(A0, 1.0), (1.40, .955), (1.60, .86), (1.78, .745), (A1, .695), (2.5, .69), (3.0, .685),
                (C0, .675), (3.38, .79), (3.58, .93), (C1, 1.0)])


def bow(xi):
    """Wygiecie linii poprzecznych w planie (szyba czolowa i tylna sa wypukle)."""
    return float(np.interp(xi, [0.07, 0.6, A0, A1, 2.6, C0, C1, 4.33],
                           [0, -0.03, -0.16, -0.06, 0.0, -0.06, 0.18, 0.0]))


def Dsh(xr):
    """Pochylenie krawedzi tylnych drzwi nad linia szyb (gora cofnieta do przodu)."""
    return float(np.interp(xr, [3.04, 3.29, 3.40, C1], [0, 0.16, 0.235, 0.0]))


def low_shear(xr, z, zb):
    """Pochylenie tylnej krawedzi tylnych drzwi pod linia szyb (dol cofa sie do przodu, nad nadkole)."""
    g = sstep(2.95, 3.40, xr) * (1 - sstep(3.40, 3.82, xr))
    return -0.52 * min(max(zb - z, 0.0), 0.50) * g


F_TOP, R_TOP = 0.075, 0.068


def fz(z):
    return float(np.interp(z, [0.19, 0.24, 0.30, 0.46, 0.505, 0.512, 0.53, 0.60, 0.665, 0.675],
                           [0.06, 0.012, 0, 0, 0.005, 0.034, 0.040, 0.048, 0.060, F_TOP]))


def rz(z):
    return float(np.interp(z, [0.20, 0.25, 0.30, 0.46, 0.505, 0.512, 0.53, 0.75, 0.92, 0.962],
                           [0.08, 0.012, 0, 0, 0.005, 0.040, 0.045, 0.052, 0.060, R_TOP]))


def bf(xr):
    return 1 - sstep(0.25, 0.75, xr)


def br(xr):
    return sstep(L - 0.70, L - 0.25, xr)


def zfloor(xr):
    return 0.20 + 0.03 * sstep(3.75, 4.2, xr)


BUMP_F = AX_F - ARCH_R - 0.02
BUMP_R = AX_R + ARCH_R + 0.02


def bzone(xr):
    return (1 - sstep(BUMP_F - 0.012, BUMP_F + 0.004, xr)) + sstep(BUMP_R - 0.004, BUMP_R + 0.012, xr)


SHOULDER = 0.10


def side_y(z, zb, wh):
    y = wh
    if z < 0.42:
        y -= 0.05 * ((0.42 - z) / 0.22) ** 2
    if z > 0.53:
        y -= 0.008 * (z - 0.53) / max(zb - 0.53, 1e-3)
    zsh = zb - SHOULDER
    if z > zsh:
        y -= 0.027 * ((z - zsh) / SHOULDER) ** 1.25      # przetloczenie pod linia szyb
    return y


# ---------------------------------------------------------------- poziomy przekroju
LOW = [('u', 0.0), ('u', 0.30), ('u', 0.62), ('u', 0.88), ('c1',), ('c2',), ('z', .26), ('z', .37), ('z', .41),
       ('z', .438), ('z', .445), ('z', .505), ('z', .512), ('z', .53), ('B', 0), ('B', 1), ('B', 2), ('B', 3),
       ('B', 4), ('bt',)]
J_BT = 19
BAND_F = [.550, .565, .625, .660, .669]       # przod: dol lampy, dol atrapy, gora atrapy, gora lampy, pod krawedzia maski
BAND_R = [.600, .670, .755, .840, .900]       # tyl: -, dol lampy, podzial lampy, gora lampy, pod krawedzia klapy
BAND_S = [.15, .35, .60, .85, .97]            # bok: ulamki wysokosci miedzy 0.53 a linia szyb
HS = [.06, .28, .50, .72, .93, 1.0]           # pas szyb bocznych: 20..25 (25 = szyna dachu)
J_RAIL = J_BT + len(HS)
FR_A = [.95, .905, .90, .895, .84, .78, .70]  # pas gorny od szyny do srodka
FR_B = [.34, .25, .17, .10, .04, 0.0]
J_TOP0 = J_RAIL + 1
J_GAP = J_TOP0 + 2
M = len(LOW) + len(HS) + len(FR_A) + 2 + len(FR_B)


def crown(fr, e=2.2):
    return 1 - fr ** e


def band_z(xr, zb):
    wf = 1 - sstep(0.34, 0.95, xr)
    wr = sstep(3.60, 4.22, xr)
    out = []
    for k in range(5):
        zs = 0.53 + BAND_S[k] * (zb - 0.53)
        if k == 3:
            zs = zb - SHOULDER
        if k == 4:
            zs = zb - 0.035
        out.append(wf * BAND_F[k] + wr * BAND_R[k] + (1 - wf - wr) * zs)
    return out


def station(xr):
    """Punkty polprzekroju (+y) dla stacji xr. Zwraca tablice (M,3)."""
    x0 = xr + F_TOP * bf(xr) - R_TOP * br(xr)
    zb = float(z_belt(x0))
    p = P(xr)
    wh = Wh(xr)
    zf_ = zfloor(xr)
    bzn = bzone(xr)
    bz = band_z(xr, zb)
    out = []

    def low(z, y, extra=0.0):
        x = xr + fz(z) * bf(xr) - rz(z) * br(xr) + low_shear(xr, z, zb)
        out.append((x, max(y + extra, 0.0) * p, z))

    for k, lv in enumerate(LOW):
        kind = lv[0]
        if kind == 'u':
            low(zf_, lv[1] * (wh - 0.085))
        elif kind == 'c1':
            low(zf_ + 0.004, wh - 0.085, 0.012 * bzn)
        elif kind == 'c2':
            low(zf_ + 0.035, side_y(zf_ + 0.035, zb, wh), 0.012 * bzn)
        elif kind == 'z':
            z = lv[1]
            extra = 0.0
            if k <= 11:
                extra = 0.012 * bzn
            if k in (10, 11):
                extra = max(0.010, 0.019 * bzn)
            low(z, side_y(z, zb, wh), extra)
        elif kind == 'B':
            z = bz[lv[1]]
            low(z, side_y(z, zb, wh))
        elif kind == 'bt':
            out.append((x0, (side_y(zb, zb, wh) - 0.010) * p, zb))
    xbt, ybt, zbt = out[-1]
    D = Dsh(xr)
    xrail = x0 - D
    in_gh = A0 < xrail < C1
    if in_gh:
        zrl = z_rail(xrail)
        wrl = float(wr_ratio(xrail)) * ybt
    else:
        zrl, wrl = zbt, ybt
    for h in HS:
        if in_gh:
            y = ybt + (wrl - ybt) * h + 0.016 * 4 * h * (1 - h) * min(1.0, (zrl - zbt) / 0.3)
            out.append((x0 - D * h, y, zbt + (zrl - zbt) * h))
        else:
            out.append((xbt, ybt, zbt))
    zcc = z_c(xrail + bow(xrail))
    hood = xrail <= A0
    fc = float(np.interp(x0, [0.10, A0], [0.40, 0.54])) if hood else 0.50
    hw = sstep(0.10, 0.24, x0) if hood else 0.0
    frs = FR_A + [fc + 0.04, fc] + FR_B
    cexp = 4.0 if not in_gh else (2.0 if (xrail < A1 or xrail > C0) else 2.6)
    for k, fr in enumerate(frs):
        x = xrail + bow(xrail) * (1 - fr * fr)
        z = zrl + (zcc - zrl) * crown(fr, cexp)
        if fr <= fc + 1e-9:
            z += 0.009 * hw          # podniesiony srodek maski (dwa przetloczenia)
        out.append((x, fr * wrl, z))
    return np.array(out, float)


# ---------------------------------------------------------------- lista stacji
GROOVE_X = [1.285, 2.42, 3.40]
GD = 0.003
REAR_LID_Y = 0.48
CAP_F_END = xref_front(0.815)
CAP_R_START = xref_rear(0.82)


def build_stations():
    xs = set()
    for y in [0.0, 0.035, 0.10, 0.18, 0.245, 0.275, 0.29, 0.36, 0.44, 0.52, 0.60, 0.65, 0.70, 0.75, 0.78, 0.80, 0.815]:
        xs.add(round(xref_front(y), 6))
    for y in [0.82, 0.80, 0.77, 0.73, 0.68, 0.62, 0.56, 0.50, REAR_LID_Y + 0.004, REAR_LID_Y, REAR_LID_Y - 0.004,
              0.42, 0.34, 0.325, 0.265, 0.18, 0.09, 0.0]:
        xs.add(round(xref_rear(y), 6))
    xs.update([0.24, 0.27, 0.30, 0.34, 0.39, 0.44, 0.475, BUMP_F - 0.012, BUMP_F + 0.004])
    xs.update(np.round(np.arange(AX_F - 0.32, AX_F + 0.33, 0.04), 4))
    xs.update([1.22, A0, 1.31, 1.35, 1.40, 1.47, 1.54, 1.62, 1.70, 1.77, 1.82, A1, 1.95, 2.05, 2.15, 2.26, 2.385,
               2.455, 2.55, 2.65, 2.75, 2.85, 2.95, 3.02, 3.04, 3.10, 3.17, 3.23, 3.29, 3.345, 3.4205, 3.46])
    xs.update(np.round(np.arange(3.50, 3.74, 0.04), 4))
    xs.update([C1, BUMP_R - 0.004, BUMP_R + 0.012, 3.80, 3.85, 3.90, 3.95, 4.00, 4.05, 4.10, 4.15, 4.19])
    for g in GROOVE_X:
        xs.update([g - GD, g, g + GD])
    return sorted(float(x) for x in xs)


# ---------------------------------------------------------------- materialy
def make_mat(name, color, metallic=0.0, rough=0.5, coat=0.0, coat_rough=0.03, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    m.use_backface_culling = True
    if coat > 0:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = coat_rough
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = alpha
        for attr, val in (('blend_method', 'BLEND'), ('surface_render_method', 'BLENDED')):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
    return m


MATS = {}


def init_materials():
    MATS['paint'] = make_mat('lakier', (0.120, 0.005, 0.018), metallic=0.45, rough=0.38, coat=1.0, coat_rough=0.03)
    MATS['plastic'] = make_mat('plastik_szary', (0.040, 0.042, 0.045), rough=0.66)
    MATS['trim'] = make_mat('listwa', (0.016, 0.016, 0.018), rough=0.55)
    MATS['gap'] = make_mat('szczelina', (0.004, 0.004, 0.004), rough=0.95)
    MATS['glass'] = make_mat('szyba', (0.010, 0.020, 0.017), rough=0.02, alpha=0.52)
    MATS['headlight'] = make_mat('reflektor', (0.80, 0.82, 0.84), metallic=1.0, rough=0.10, coat=1.0)
    MATS['amber'] = make_mat('kierunkowskaz', (0.80, 0.26, 0.01), rough=0.16, coat=1.0)
    MATS['red'] = make_mat('lampa_czerwona', (0.36, 0.003, 0.008), rough=0.14, coat=1.0)
    MATS['white'] = make_mat('lampa_biala', (0.62, 0.62, 0.60), rough=0.16, coat=1.0)
    MATS['under'] = make_mat('podwozie', (0.01, 0.01, 0.01), rough=1.0)
    MATS['grille'] = make_mat('atrapa', (0.010, 0.010, 0.012), rough=0.6)
    MATS['interior'] = make_mat('wnetrze', (0.045, 0.045, 0.05), rough=0.9)
    MATS['chrome'] = make_mat('chrom', (0.9, 0.9, 0.9), metallic=1.0, rough=0.08)
    MATS['tyre'] = make_mat('opona', (0.012, 0.012, 0.012), rough=0.88)
    MATS['hubcap'] = make_mat('kolpak', (0.60, 0.61, 0.62), metallic=0.85, rough=0.36)
    MATS['steel'] = make_mat('felga_stal', (0.015, 0.015, 0.016), metallic=0.3, rough=0.6)
    MATS['seat'] = make_mat('tapicerka', (0.10, 0.10, 0.11), rough=0.95)
    MATS['mirror'] = make_mat('lustro', (0.75, 0.78, 0.8), metallic=1.0, rough=0.03)


def face_material(xs, V, i, j):
    """Material czworokata miedzy stacjami i,i+1 i poziomami j,j+1 (polowa +y)."""
    xm = 0.5 * (xs[i] + xs[i + 1])
    ym = 0.5 * (V[i, 13, 1] + V[i + 1, 13, 1])      # y odniesienia stacji (ten sam dla calej kolumny)
    xrail = 0.5 * ((xs[i] - Dsh(xs[i])) + (xs[i + 1] - Dsh(xs[i + 1])))
    front_cap = xm < CAP_F_END + 1e-6
    rear_cap = xm > CAP_R_START - 1e-6
    bump = xm < BUMP_F or xm > BUMP_R
    for g in GROOVE_X:
        if abs(xm - g) < GD and 6 <= j <= J_RAIL - 2:
            return 'gap'
    if j <= 3:
        return 'under'
    if j <= 5:
        if bump:
            if j == 5 and front_cap and ym < 0.30:
                return 'grille'
            return 'plastic'
        return 'paint'
    if j <= 11:
        if bump:
            if j == 6 and front_cap and 0.49 < ym < 0.72:
                return 'grille'
            if j == 10:
                return 'trim'
            return 'plastic'
        if 9 <= j <= 11:
            return 'trim'
        return 'paint'
    if j == 12:
        return 'plastic' if bump else 'paint'
    if j <= 18:
        # --- przod: panel w kolorze nadwozia z wpuszczonymi lampami i waska atrapa
        if xm < 0.30:
            lamp_rows = j in (14, 15, 16)
            if lamp_rows and ((front_cap and ym >= 0.65) or not front_cap):
                return 'amber'
            if lamp_rows and front_cap and 0.29 <= ym < 0.65:
                return 'headlight'
            if j == 15 and front_cap and 0.035 <= ym < 0.275:
                return 'grille'
            return 'paint'
        # --- tyl: lampy dwuczesciowe, zachodzace na bok
        if xm > 4.27 or rear_cap:
            if rear_cap and abs(ym - REAR_LID_Y) < 0.004 and j >= 13:
                return 'gap'
            lamp = xm > 4.27 and not (rear_cap and ym < 0.325)
            if lamp and j == 15:
                return 'red'
            if lamp and j == 16:
                if rear_cap and 0.34 <= ym < 0.42:
                    return 'white'
                return 'amber'
        return 'paint'
    # --- pas szyb bocznych
    if j <= J_RAIL - 1:
        if not (A0 < xm < C1):
            return 'paint'
        if xm > 3.29:
            return 'paint'          # rama drzwi i slupek C
        if xm < 1.47 or 2.385 < xm < 2.455 or 3.02 < xm < 3.04:
            return 'trim'
        if j == J_BT or j == J_RAIL - 1:
            return 'trim'
        return 'glass'
    # --- pas gorny
    glass_zone = (A0 <= xrail < A1) or (C0 <= xrail < C1)
    k = j - J_RAIL
    if k == 0:
        return 'paint'
    if k == 1:
        return 'trim' if glass_zone else 'paint'
    if k in (2, 3):
        if glass_zone:
            return 'trim'
        if xrail < A0 or xrail >= C1:
            return 'gap'
        return 'paint'
    if glass_zone:
        return 'glass'
    if A0 - 0.065 < xm < A0:
        return 'trim'               # podszybie
    return 'paint'


# ---------------------------------------------------------------- siatka nadwozia
def grid_normals(V):
    di = np.zeros_like(V)
    dj = np.zeros_like(V)
    di[1:-1] = V[2:] - V[:-2]
    di[0] = V[1] - V[0]
    di[-1] = V[-1] - V[-2]
    dj[:, 1:-1] = V[:, 2:] - V[:, :-2]
    dj[:, 0] = V[:, 1] - V[:, 0]
    dj[:, -1] = V[:, -1] - V[:, -2]
    n = np.cross(dj, di)
    ln = np.linalg.norm(n, axis=2, keepdims=True)
    return n / np.maximum(ln, 1e-9)


def build_body():
    xs = build_stations()
    N = len(xs)
    V = np.array([station(x) for x in xs])
    n = grid_normals(V)
    imid = int(np.argmin(np.abs(np.array(xs) - 2.2)))
    if n[imid, 9, 1] < 0:
        n = -n
    Vg = V.copy()
    for g in GROOVE_X:
        ig = int(np.argmin(np.abs(np.array(xs) - g)))
        Vg[ig, 6:J_RAIL - 1] -= n[ig, 6:J_RAIL - 1] * 0.005
    for i, x in enumerate(xs):
        xrail = x - Dsh(x)
        if (0.03 < x and xrail < A0) or (xrail >= C1 and x < L - 0.02):
            Vg[i, J_GAP] -= n[i, J_GAP] * 0.004

    def add_shell(name, VV, flip, mat_fn, skip_fn=None):
        bm = bmesh.new()
        ring = list(range(M)) + list(range(M - 2, 0, -1))
        sign = [1] * M + [-1] * (M - 2)
        R = len(ring)
        verts = []
        for i in range(N):
            verts.append([bm.verts.new((VV[i, ring[k], 0], VV[i, ring[k], 1] * sign[k], VV[i, ring[k], 2]))
                          for k in range(R)])
        names = []
        idx = {}
        for i in range(N - 1):
            for k in range(R):
                k2 = (k + 1) % R
                j = min(ring[k], ring[k2])
                mat = mat_fn(i, j)
                if skip_fn and skip_fn(i, j, mat):
                    continue
                quad = [verts[i][k], verts[i][k2], verts[i + 1][k2], verts[i + 1][k]]
                if len(set(quad)) < 3:
                    continue
                try:
                    f = bm.faces.new(quad)
                except ValueError:
                    continue
                if mat not in idx:
                    idx[mat] = len(names)
                    names.append(mat)
                f.material_index = idx[mat]
                f.smooth = True
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if flip:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for nm in names:
            me.materials.append(MATS[nm])
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        return ob

    mats = {}

    def mfn(i, j):
        key = (i, j)
        if key not in mats:
            mats[key] = face_material(xs, V, i, j)
        return mats[key]

    body = add_shell('nadwozie', Vg, False, mfn)
    Vin = V - n * 0.022
    add_shell('wnetrze_skorupa', Vin, True, lambda i, j: 'interior',
              skip_fn=lambda i, j, m: mfn(i, j) == 'glass' or xs[i] < 0.95 or xs[i + 1] > 4.05)
    return body, xs, V


def cut_arches(body):
    under = MATS['under']
    if under.name not in [m.name for m in body.data.materials]:
        body.data.materials.append(under)
    for ax in (AX_F, AX_R):
        for s in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=56, radius=ARCH_R, depth=0.62,
                                                location=(ax, s * 0.71, ARCH_Z), rotation=(math.pi / 2, 0, 0))
            cut = bpy.context.object
            mod = body.modifiers.new('arch', 'BOOLEAN')
            mod.operation = 'DIFFERENCE'
            mod.object = cut
            mod.solver = 'EXACT'
            bpy.context.view_layer.objects.active = body
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cut, do_unlink=True)
    me = body.data
    ui = [k for k, m in enumerate(me.materials) if m == under][0]
    for poly in me.polygons:
        co = [me.vertices[v].co for v in poly.vertices]
        for ax in (AX_F, AX_R):
            d = [math.hypot(c.x - ax, c.z - ARCH_Z) for c in co]
            on_wall = all(abs(dd - ARCH_R) < 0.003 for dd in d)
            on_cap = all(abs(abs(c.y) - 0.40) < 0.002 for c in co) and max(d) < ARCH_R + 0.003
            if on_wall or on_cap:
                poly.material_index = ui


# ---------------------------------------------------------------- kola
def lathe(name, profile, seg, mat_fn, mats):
    """profile: lista (y, r). Obrot wokol osi Y."""
    bm = bmesh.new()
    rows = []
    for (y, r) in profile:
        rows.append([bm.verts.new((r * math.cos(2 * math.pi * s / seg), y, r * math.sin(2 * math.pi * s / seg)))
                     for s in range(seg)])
    for p in range(len(profile) - 1):
        for s in range(seg):
            s2 = (s + 1) % seg
            try:
                f = bm.faces.new([rows[p][s], rows[p][s2], rows[p + 1][s2], rows[p + 1][s]])
            except ValueError:
                continue
            f.material_index = mat_fn(p, s)
            f.smooth = True
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def build_wheel(name):
    tyre = [(-0.066, 0.170), (-0.084, 0.188), (-0.090, 0.230), (-0.086, 0.260), (-0.074, 0.281), (-0.058, 0.289),
            (0.0, 0.290), (0.058, 0.289), (0.074, 0.281), (0.086, 0.260), (0.090, 0.230), (0.084, 0.188),
            (0.066, 0.170)]
    t = lathe(name + '_opona', tyre, 48, lambda p, s: 0, [MATS['tyre']])
    # kolpak: 16 promieniowych, podluznych otworow i plaski srodek (jak w bazowych P10)
    cap = [(0.064, 0.174), (0.072, 0.172), (0.079, 0.164), (0.082, 0.156), (0.083, 0.140), (0.084, 0.120),
           (0.085, 0.098), (0.087, 0.086), (0.089, 0.056), (0.092, 0.046), (0.093, 0.0)]
    NS = 16

    def cap_mat(p, s):
        k = s % 6
        if p in (3, 4, 5) and k in (2, 3):
            return 1
        return 0

    c = lathe(name + '_kolpak', cap, NS * 6, cap_mat, [MATS['hubcap'], MATS['steel']])
    back = [(0.064, 0.174), (0.02, 0.16), (-0.02, 0.10), (-0.03, 0.0)]
    b = lathe(name + '_tarcza', back, 32, lambda p, s: 0, [MATS['steel']])
    rimin = [(-0.066, 0.170), (-0.03, 0.163), (0.02, 0.16)]
    r2 = lathe(name + '_obrecz', rimin, 32, lambda p, s: 0, [MATS['steel']])
    bpy.ops.object.select_all(action='DESELECT')
    for o in (t, c, b, r2):
        o.select_set(True)
    bpy.context.view_layer.objects.active = t
    bpy.ops.object.join()
    t.name = name
    return t


def place_wheels():
    base = build_wheel('kolo')
    for nm, ax, tr, s in (('kolo_PP', AX_F, TRACK_F, 1), ('kolo_LP', AX_F, TRACK_F, -1),
                          ('kolo_PT', AX_R, TRACK_R, 1), ('kolo_LT', AX_R, TRACK_R, -1)):
        o = base.copy()
        o.data = base.data
        o.name = nm
        bpy.context.collection.objects.link(o)
        o.location = (ax, s * tr / 2, R_TYRE)
        if s < 0:
            o.rotation_euler = (0, 0, math.pi)
    bpy.data.objects.remove(base, do_unlink=True)


# ---------------------------------------------------------------- drobne elementy
def box(name, loc, size, mat, bevel=0.0, rot=(0, 0, 0), seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(MATS[mat])
    if bevel > 0:
        m = o.modifiers.new('bev', 'BEVEL')
        m.width = bevel
        m.segments = seg
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def disc(name, loc, radius, depth, mat, rot):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(MATS[mat])
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def build_details():
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        box('lusterko_' + sd, (1.415, s * 0.895, 0.985), (0.080, 0.180, 0.110), 'trim', bevel=0.028,
            rot=(0, 0, s * math.radians(-12)), seg=4)
        box('lusterko_szklo_' + sd, (1.457, s * 0.902, 0.985), (0.004, 0.146, 0.082), 'mirror',
            rot=(0, 0, s * math.radians(-12)))
        box('lusterko_stopa_' + sd, (1.405, s * 0.805, 0.960), (0.075, 0.06, 0.05), 'trim', bevel=0.012)
        for nm, x in (('klamka_przod_', 2.30), ('klamka_tyl_', 3.215)):
            box(nm + sd, (x, s * 0.820, 0.832), (0.115, 0.014, 0.032), 'trim', bevel=0.005)
        # boczny kierunkowskaz na blotniku
        box('kierunkowskaz_bok_' + sd, (1.16, s * 0.829, 0.670), (0.046, 0.008, 0.022), 'amber', bevel=0.003)
    # klapka wlewu paliwa po lewej stronie (obrys)
    box('wlew_obrys', (3.655, -0.8215, 0.785), (0.172, 0.002, 0.140), 'gap')
    box('wlew_klapka', (3.655, -0.8225, 0.785), (0.164, 0.003, 0.132), 'paint', bevel=0.001)
    disc('wydech', (4.33, 0.30, 0.268), 0.022, 0.14, 'chrome', (0, math.pi / 2, 0))
    # znaczki bez logo
    disc('znaczek_przod', (0.045, 0.0, 0.595), 0.026, 0.008, 'chrome', (0, math.pi / 2, 0))
    disc('znaczek_tyl', (L - 0.058, 0.0, 0.868), 0.028, 0.008, 'chrome', (0, math.pi / 2, 0))
    for k, (yy, ang) in enumerate(((-0.30, 8), (0.22, 8))):
        box('wycieraczka_%d' % k, (1.235, yy, 0.962), (0.012, 0.44, 0.010), 'trim',
            rot=(0, math.radians(-4), math.radians(ang)))


def build_interior():
    box('deska', (1.50, 0, 0.80), (0.42, 1.38, 0.30), 'interior', bevel=0.06, seg=4)
    box('polka_tyl', (3.66, 0, 0.965), (0.40, 1.16, 0.03), 'interior', bevel=0.01)
    box('tunel', (2.4, 0, 0.30), (1.9, 0.18, 0.16), 'interior', bevel=0.03)
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        box('fotel_siedzisko_' + sd, (2.13, s * 0.36, 0.42), (0.50, 0.50, 0.14), 'seat', bevel=0.05, seg=4)
        box('fotel_oparcie_' + sd, (2.45, s * 0.36, 0.74), (0.13, 0.48, 0.60), 'seat', bevel=0.05,
            rot=(0, math.radians(-17), 0), seg=4)
        box('fotel_zaglowek_' + sd, (2.56, s * 0.36, 1.10), (0.09, 0.26, 0.17), 'seat', bevel=0.035,
            rot=(0, math.radians(-12), 0), seg=4)
        box('kanapa_zaglowek_' + sd, (3.50, s * 0.36, 1.05), (0.08, 0.25, 0.13), 'seat', bevel=0.03, seg=4)
    box('kanapa_siedzisko', (3.08, 0, 0.44), (0.50, 1.26, 0.15), 'seat', bevel=0.05, seg=4)
    box('kanapa_oparcie', (3.40, 0, 0.75), (0.13, 1.26, 0.56), 'seat', bevel=0.05, rot=(0, math.radians(-22), 0), seg=4)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.185, minor_radius=0.016, major_segments=36, minor_segments=8,
                                     location=(1.80, -0.36, 0.935), rotation=(0, math.radians(68), 0))
    o = bpy.context.object
    o.name = 'kierownica'
    o.data.materials.append(MATS['interior'])
    for p in o.data.polygons:
        p.use_smooth = True
    box('kierownica_srodek', (1.805, -0.36, 0.935), (0.05, 0.30, 0.05), 'interior', bevel=0.015,
        rot=(0, math.radians(-22), 0))


# ---------------------------------------------------------------- tablice
def build_plates(tex_dir):
    col = os.path.join(tex_dir, 'tablica_kolor.png')
    nrm = os.path.join(tex_dir, 'tablica_normal.png')
    m = bpy.data.materials.new('tablica')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.42
    b.inputs["Metallic"].default_value = 0.0
    m.use_backface_culling = True
    if os.path.exists(col):
        ti = nt.nodes.new('ShaderNodeTexImage')
        ti.image = bpy.data.images.load(col)
        nt.links.new(ti.outputs['Color'], b.inputs['Base Color'])
    if os.path.exists(nrm):
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = bpy.data.images.load(nrm)
        tn.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    W2, H2 = 0.26, 0.06
    for name, x, z, facing in (('tablica_przod', 0.0, 0.405, -1), ('tablica_tyl', L - rz(0.752), 0.752, 1)):
        bm = bmesh.new()
        vs = [bm.verts.new((0, -W2 * facing, -H2)), bm.verts.new((0, W2 * facing, -H2)),
              bm.verts.new((0, W2 * facing, H2)), bm.verts.new((0, -W2 * facing, H2))]
        f = bm.faces.new(vs)
        uv = bm.loops.layers.uv.new('UVMap')
        for lp, c in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            lp[uv].uv = c
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        o.location = (x + facing * 0.006, 0, z)
        box(name + '_blacha', (x + facing * 0.003, 0, z), (0.004, 0.52, 0.12), 'trim')


# ---------------------------------------------------------------- calosc
def main(out_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    init_materials()
    body, xs, V = build_body()
    cut_arches(body)
    for ob in list(bpy.data.objects):
        if ob.name in ('nadwozie', 'wnetrze_skorupa'):
            ob.data.set_sharp_from_angle(angle=math.radians(38))
    place_wheels()
    build_details()
    build_interior()
    build_plates(os.path.dirname(os.path.abspath(out_path)))
    tris = 0
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        o.location.x -= L / 2
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    bb = np.array([v.co for v in body.data.vertices])
    print('body bbox', bb.min(0).round(3), bb.max(0).round(3), 'stations', len(xs), 'levels', M, 'tris', tris)
    bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', export_apply=True, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_image_format='AUTO')
    print('saved', out_path, os.path.getsize(out_path))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'out/primera_raw.glb')
