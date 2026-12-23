"""Nissan Primera P10 sedan (1990) - parametryczny model budowany w Blenderze (bpy).

Uklad: x = odleglosc od czubka przedniego zderzaka (0 .. 4.40 m), y = w bok (+y = prawa strona auta),
z = w gore, z = 0 to podloze. Przy eksporcie auto jest centrowane w x.

Wymiary z rysunku fabrycznego: 4400 x 1700 x 1390 mm, rozstaw osi 2550, rozstaw kol 1470/1460.
Uruchomienie: python3 build.py out/primera_raw.glb (wczesniej: python3 plate.py out)
"""
import math
import os
import sys

import bpy
import bmesh
import numpy as np
from scipy.interpolate import PchipInterpolator

HERE = os.path.dirname(os.path.abspath(__file__))
L = 4.40
AX_F, AX_R = 0.86, 3.41
TRACK_F, TRACK_R = 1.47, 1.46
R_TYRE = 0.292
ARCH_R = 0.338
ARCH_Z = 0.300


def pch(pts):
    xs, ys = zip(*pts)
    return PchipInterpolator(xs, ys, extrapolate=True)


def sstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- plan (widok z gory)
LCF, PF, LCR, PR = 0.50, 2.5, 0.42, 3.0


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


def xref_front(y, wh=0.833):
    u = (1 - min(y / wh, 1.0) ** PF) ** (1 / PF)
    return LCF * (1 - u)


def xref_rear(y, wh=0.832):
    u = (1 - min(y / wh, 1.0) ** PR) ** (1 / PR)
    return L - LCR * (1 - u)


# ---------------------------------------------------------------- profile (widok z boku)
A0, A1, C0, C1 = 1.33, 1.95, 3.20, 3.87  # slupek A: dol/gora, slupek C: gora/dol (x szyny dachu)

z_belt = pch([(0.07, .690), (0.30, .752), (0.70, .832), (1.00, .882), (1.33, .927), (2.00, .942),
              (3.00, .965), (3.87, .985), (4.10, .975), (4.33, .955)])
zc_hood = pch([(0.07, .695), (0.15, .725), (0.35, .790), (0.70, .868), (1.00, .918), (1.17, .940)])
zc_ws = pch([(1.17, .940), (1.50, 1.158), (1.80, 1.343), (1.87, 1.372)])
zc_roof = pch([(1.87, 1.372), (2.10, 1.386), (2.50, 1.390), (2.90, 1.381), (3.25, 1.350)])
zc_rw = pch([(3.25, 1.350), (3.40, 1.292), (3.70, 1.135), (3.95, 1.005)])
zc_deck = pch([(3.95, 1.005), (4.15, .990), (4.33, .965)])


def z_c(x):
    if x < 1.17:
        return float(zc_hood(max(x, 0.07)))
    if x < 1.87:
        return float(zc_ws(x))
    if x < 3.25:
        return float(zc_roof(x))
    if x < 3.95:
        return float(zc_rw(x))
    return float(zc_deck(min(x, 4.33)))


zr_A = pch([(A0, float(z_belt(A0))), (1.60, 1.115), (1.85, 1.290), (A1, 1.345)])
zr_roof = pch([(A1, 1.345), (2.50, 1.362), (3.00, 1.352), (C0, 1.332)])
zr_C = pch([(C0, 1.332), (3.35, 1.262), (3.60, 1.128), (C1, float(z_belt(C1)))])


def z_rail(x):
    if x <= A0 or x >= C1:
        return float(z_belt(x))
    if x < A1:
        return float(zr_A(x))
    if x < C0:
        return float(zr_roof(x))
    return float(zr_C(x))


wr_ratio = pch([(A0, 1.0), (1.45, .955), (1.65, .870), (1.85, .790), (A1, .762), (2.5, .758), (3.0, .752),
                (C0, .745), (3.40, .81), (3.65, .925), (C1, 1.0)])


def bow(xi):
    return float(np.interp(xi, [0.07, 0.6, A0, A1, 2.6, C0, C1, 4.33],
                           [0, -0.03, -0.16, -0.08, 0.0, 0.05, 0.08, 0.0]))


def Dsh(xr):
    return float(np.interp(xr, [3.08, 3.32, 3.36, 3.87], [0, 0.19, 0.19, 0.0]))


def low_shear(xr, z, zb):
    """Pochylenie tylnej krawedzi tylnych drzwi (w dol krawedz cofa sie do przodu)."""
    g = sstep(2.95, 3.36, xr) * (1 - sstep(3.36, 3.80, xr))
    return -0.40 * min(max(zb - z, 0.0), 0.47) * g


def fz(z):
    return float(np.interp(z, [0.19, 0.24, 0.30, 0.46, 0.505, 0.512, 0.53, 0.60, 0.655, 0.69],
                           [0.07, 0.015, 0, 0, 0.006, 0.040, 0.045, 0.050, 0.058, 0.07]))


def rz(z):
    return float(np.interp(z, [0.20, 0.25, 0.30, 0.48, 0.505, 0.512, 0.55, 0.75, 0.92, 0.955],
                           [0.09, 0.015, 0, 0, 0.006, 0.045, 0.050, 0.055, 0.065, 0.07]))


def bf(xr):
    return 1 - sstep(0.25, 0.75, xr)


def br(xr):
    return sstep(L - 0.70, L - 0.25, xr)


def zfloor(xr):
    return 0.20 + 0.04 * sstep(3.75, 4.2, xr)


BUMP_F, BUMP_R = 0.51, 3.81


def bzone(xr):
    return (1 - sstep(BUMP_F - 0.012, BUMP_F + 0.004, xr)) + sstep(BUMP_R - 0.004, BUMP_R + 0.012, xr)


def side_y(z, zb, wh):
    y = wh
    if z < 0.42:
        y -= 0.05 * ((0.42 - z) / 0.22) ** 2
    if z > 0.53:
        y -= 0.035 * ((z - 0.53) / max(zb - 0.53, 1e-3)) ** 1.6
    return y


# ---------------------------------------------------------------- poziomy przekroju
LOW = [('u', 0.0), ('u', 0.30), ('u', 0.62), ('u', 0.88), ('c1',), ('c2',), ('z', .25), ('z', .33), ('z', .40),
       ('z', .438), ('z', .445), ('z', .505), ('z', .512), ('z', .53), ('r', .35), ('r', .70), ('b', -.035),
       ('b', -.012), ('bt',)]
J_BT = 18
HS = [.06, .28, .50, .72, .93, 1.0]          # pas szyb bocznych: 19..24 (24 = szyna dachu)
J_RAIL = 24
FR = [.95, .905, .90, .895, .84, .78, .70, .62, .53, .44, .34, .25, .17, .10, .04, 0.0]   # pas gorny: 25..34
J_GAP = 27
M = len(LOW) + len(HS) + len(FR)


def crown(fr):
    return 1 - fr ** 2.2


def station(xr):
    """Punkty polprzekroju (+y) dla stacji xr. Zwraca tablice (M,3)."""
    x0 = xr + 0.07 * bf(xr) - 0.07 * br(xr)
    zb = float(z_belt(x0))
    p = P(xr)
    wh = Wh(xr)
    zf_ = zfloor(xr)
    bzn = bzone(xr)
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
                extra = max(extra, 0.010)
            low(z, side_y(z, zb, wh), extra)
        elif kind == 'r':
            z = 0.53 + lv[1] * (zb - 0.53)
            low(z, side_y(z, zb, wh))
        elif kind == 'b':
            z = zb + lv[1]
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
            y = ybt + (wrl - ybt) * h + 0.018 * 4 * h * (1 - h) * min(1.0, (zrl - zbt) / 0.3)
            out.append((x0 - D * h, y, zbt + (zrl - zbt) * h))
        else:
            out.append((xbt, ybt, zbt))
    zcc = z_c(xrail + bow(xrail))
    for fr in FR:
        x = xrail + bow(xrail) * (1 - fr * fr)
        out.append((x, fr * wrl, zrl + (zcc - zrl) * crown(fr)))
    return np.array(out, float)


# ---------------------------------------------------------------- lista stacji
GROOVE_X = [1.27, 2.435, 3.36]
GD = 0.003


def build_stations():
    xs = set()
    for y in [0.0, 0.04, 0.09, 0.15, 0.21, 0.26, 0.285, 0.305, 0.38, 0.47, 0.56, 0.64, 0.70, 0.74, 0.76, 0.79, 0.81]:
        xs.add(round(xref_front(y), 5))
    for y in [0.82, 0.80, 0.77, 0.73, 0.67, 0.60, 0.52, 0.44, 0.37, 0.35, 0.28, 0.20, 0.12, 0.05, 0.0]:
        xs.add(round(xref_rear(y), 5))
    xs.update([0.37, 0.41, 0.45, 0.485, 0.498, 0.514])
    xs.update(np.round(np.arange(0.545, 1.21, 0.04), 4))
    xs.update([1.235, 1.30, A0, 1.37, 1.41, 1.45, 1.50, 1.52, 1.58, 1.65, 1.72, 1.80, 1.87, 1.91, A1,
               2.02, 2.12, 2.22, 2.32, 2.40, 2.47, 2.56, 2.66, 2.76, 2.86, 2.95, 3.01, 3.06, 3.08, 3.14, 3.20,
               3.26, 3.32, 3.382, 3.41])
    xs.update(np.round(np.arange(3.45, 3.80, 0.045), 4))
    xs.update([3.798, 3.814, 3.84, C1, 3.91, 3.95, 3.99, 4.03, 4.07, 4.10])
    for g in GROOVE_X:
        xs.update([g - GD, g, g + GD])
    return sorted(xs)


# ---------------------------------------------------------------- materialy
def make_mat(name, color, metallic=0.0, rough=0.5, coat=0.0, coat_rough=0.03, alpha=1.0, emission=None):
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
    if emission:
        b.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
        b.inputs["Emission Strength"].default_value = emission[3]
    return m


MATS = {}
MAT_ORDER = ['paint', 'plastic', 'trim', 'gap', 'glass', 'headlight', 'amber', 'red', 'white', 'under', 'grille',
             'interior', 'chrome', 'tyre', 'hubcap', 'steel', 'seat', 'mirror']


def init_materials():
    MATS['paint'] = make_mat('lakier', (0.120, 0.005, 0.018), metallic=0.45, rough=0.38, coat=1.0, coat_rough=0.03)
    MATS['plastic'] = make_mat('plastik_szary', (0.038, 0.040, 0.043), rough=0.68)
    MATS['trim'] = make_mat('listwa', (0.016, 0.016, 0.018), rough=0.55)
    MATS['gap'] = make_mat('szczelina', (0.004, 0.004, 0.004), rough=0.95)
    MATS['glass'] = make_mat('szyba', (0.010, 0.020, 0.017), rough=0.02, alpha=0.52)
    MATS['headlight'] = make_mat('reflektor', (0.78, 0.80, 0.83), metallic=1.0, rough=0.07, coat=1.0)
    MATS['amber'] = make_mat('kierunkowskaz', (0.80, 0.26, 0.01), rough=0.16, coat=1.0)
    MATS['red'] = make_mat('lampa_czerwona', (0.36, 0.003, 0.008), rough=0.14, coat=1.0)
    MATS['white'] = make_mat('lampa_biala', (0.62, 0.62, 0.60), rough=0.16, coat=1.0)
    MATS['under'] = make_mat('podwozie', (0.01, 0.01, 0.01), rough=1.0)
    MATS['grille'] = make_mat('atrapa', (0.012, 0.012, 0.014), rough=0.55)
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
    ym = 0.5 * (V[i, 13, 1] + V[i + 1, 13, 1])   # y odniesienia stacji (ten sam dla calej kolumny)
    xrail = 0.5 * ((xs[i] - Dsh(xs[i])) + (xs[i + 1] - Dsh(xs[i + 1])))
    front_cap = xm < 0.335
    rear_cap = xm > xref_rear(0.82) - 0.001
    bump = xm < BUMP_F or xm > BUMP_R
    # szczeliny drzwi
    for g in GROOVE_X:
        if abs(xm - g) < GD and 6 <= j <= 23:
            return 'gap'
    if j <= 3:
        return 'under'
    if j <= 5:
        return 'plastic' if bump else 'paint'
    if j <= 11:
        if bump:
            if j == 6 and xm < 0.3 and (ym < 0.30 or 0.47 < ym < 0.64):
                return 'grille'
            return 'plastic'
        if 9 <= j <= 11:
            return 'trim'
        return 'paint'
    if j == 12:
        return 'plastic' if (front_cap or rear_cap) else 'paint'
    if 13 <= j <= 15 and xm < 0.40:
        # pas swiatel z przodu
        if ym < 0.285:
            return 'grille'
        if ym < 0.305:
            return 'paint'
        if ym < 0.79 and front_cap:
            return 'headlight'
        return 'amber'
    if j == 14 and xm > 4.09:
        if ym < 0.35:
            return 'paint'
        if ym < 0.46:
            return 'white'
        if ym < 0.60 and rear_cap:
            return 'amber'
        return 'red'
    if j <= 17:
        return 'paint'
    # --- pas szyb bocznych
    if j <= 23:
        if not (A0 < xm < C1):
            return 'paint'
        if xm > 3.32:
            return 'paint'          # rama drzwi i slupek C
        if xm < 1.52 or 2.40 < xm < 2.47 or 3.06 < xm < 3.08:
            return 'trim'
        if j == 18 or j == 23:
            return 'trim'
        return 'glass'
    # --- pas gorny
    glass_zone = (A0 <= xrail < A1) or (C0 <= xrail < C1)
    if j == 24:
        return 'paint'
    if j == 25:
        return 'trim' if glass_zone else 'paint'
    if j in (26, 27):
        if glass_zone:
            return 'trim'
        if xrail < A0 or xrail >= C1:
            return 'gap'
        return 'paint'
    if glass_zone:
        return 'glass'
    if 1.265 < xm < A0:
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
    n = n / np.maximum(ln, 1e-9)
    return n


def build_body():
    xs = build_stations()
    N = len(xs)
    V = np.array([station(x) for x in xs])
    n = grid_normals(V)
    # normalne na zewnatrz: na boku srodka auta skladowa y > 0
    imid = int(np.argmin(np.abs(np.array(xs) - 2.2)))
    if n[imid, 9, 1] < 0:
        n = -n
    # szczeliny: wcisniecie srodkowej linii
    Vg = V.copy()
    for g in GROOVE_X:
        ig = int(np.argmin(np.abs(np.array(xs) - g)))
        Vg[ig, 6:24] -= n[ig, 6:24] * 0.005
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
            row = []
            for k in range(R):
                x, y, z = VV[i, ring[k]]
                row.append(bm.verts.new((x, y * sign[k], z)))
            verts.append(row)
        names = []
        idx = {}
        for i in range(N - 1):
            for k in range(R):
                k2 = (k + 1) % R
                if k < M - 1:
                    j = k
                else:
                    j = ring[k2] if ring[k2] < ring[k] else ring[k]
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
    # skorupa wewnetrzna (ciemne wnetrze widoczne przez szyby)
    Vin = V - n * 0.022
    inner = add_shell('wnetrze_skorupa', Vin, True, lambda i, j: 'interior',
                      skip_fn=lambda i, j, m: mfn(i, j) == 'glass' or xs[i] < 0.95 or xs[i + 1] > 4.05)
    return body, inner, xs, V


def cut_arches(body):
    under = MATS['under']
    for ax, tr in ((AX_F, TRACK_F), (AX_R, TRACK_R)):
        for s in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=56, radius=ARCH_R, depth=0.62,
                                                location=(ax, s * 0.71, ARCH_Z), rotation=(math.pi / 2, 0, 0))
            cut = bpy.context.object
            cut.data.materials.append(under)
            mod = body.modifiers.new('arch', 'BOOLEAN')
            mod.operation = 'DIFFERENCE'
            mod.object = cut
            mod.solver = 'EXACT'
            try:
                mod.material_mode = 'TRANSFER'
            except Exception:
                pass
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
def lathe(name, profile, seg, mat_fn, mats, axis_y=True):
    """profile: lista (y, r). Obrot wokol osi Y."""
    bm = bmesh.new()
    rows = []
    for (y, r) in profile:
        row = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            row.append(bm.verts.new((r * math.cos(a), y, r * math.sin(a))))
        rows.append(row)
    for p in range(len(profile) - 1):
        for s in range(seg):
            s2 = (s + 1) % seg
            quad = [rows[p][s], rows[p][s2], rows[p + 1][s2], rows[p + 1][s]]
            try:
                f = bm.faces.new(quad)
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
    R = R_TYRE
    tyre = [(-0.068, 0.172), (-0.086, 0.190), (-0.092, 0.232), (-0.088, 0.262), (-0.076, 0.283), (-0.060, 0.291),
            (0.0, 0.292), (0.060, 0.291), (0.076, 0.283), (0.088, 0.262), (0.092, 0.232), (0.086, 0.190),
            (0.068, 0.172)]
    t = lathe(name + '_opona', tyre, 48, lambda p, s: 0, [MATS['tyre']])
    # kolpak: 14 podluznych otworow przy obwodzie, plaski srodek
    cap = [(0.066, 0.176), (0.074, 0.174), (0.080, 0.166), (0.083, 0.156), (0.0835, 0.120), (0.086, 0.108),
           (0.089, 0.060), (0.092, 0.050), (0.093, 0.0)]
    NS = 14
    seg = NS * 6

    def cap_mat(p, s):
        if p == 3 and (s % 6) in (1, 2, 3):
            # zaokraglone konce otworu: skrajne segmenty tylko w srodkowej czesci pierscienia
            return 1
        return 0

    c = lathe(name + '_kolpak', cap, seg, cap_mat, [MATS['hubcap'], MATS['steel']])
    # tyl kola (ciemna tarcza)
    back = [(0.066, 0.176), (0.02, 0.16), (-0.02, 0.10), (-0.03, 0.0)]
    b = lathe(name + '_tarcza', back, 32, lambda p, s: 0, [MATS['steel']])
    rimin = [(-0.068, 0.172), (-0.03, 0.165), (0.02, 0.16)]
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
    out = []
    for nm, ax, tr, s in (('kolo_PP', AX_F, TRACK_F, 1), ('kolo_LP', AX_F, TRACK_F, -1),
                          ('kolo_PT', AX_R, TRACK_R, 1), ('kolo_LT', AX_R, TRACK_R, -1)):
        o = base.copy()
        o.data = base.data
        o.name = nm
        bpy.context.collection.objects.link(o)
        o.location = (ax, s * tr / 2, R_TYRE)
        if s < 0:
            o.rotation_euler = (0, 0, math.pi)
        out.append(o)
    bpy.data.objects.remove(base, do_unlink=True)
    return out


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
    objs = []
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        # lusterko: obudowa z szarego plastiku + szklo
        m = box('lusterko_' + sd, (1.445, s * 0.905, 0.990), (0.085, 0.185, 0.115), 'plastic', bevel=0.028,
                rot=(0, 0, s * math.radians(-12)), seg=4)
        objs.append(m)
        g = box('lusterko_szklo_' + sd, (1.490, s * 0.912, 0.990), (0.004, 0.150, 0.085), 'mirror', bevel=0.0,
                rot=(0, 0, s * math.radians(-12)))
        objs.append(g)
        objs.append(box('lusterko_stopa_' + sd, (1.435, s * 0.815, 0.965), (0.075, 0.06, 0.05), 'plastic', bevel=0.012))
        # klamki
        for nm, x in (('klamka_przod_', 2.30), ('klamka_tyl_', 3.035)):
            objs.append(box(nm + sd, (x, s * 0.829, 0.800), (0.115, 0.014, 0.030), 'trim', bevel=0.005))
    # wydech
    objs.append(disc('wydech', (4.335, 0.40, 0.225), 0.024, 0.14, 'chrome', (0, math.pi / 2, 0)))
    # znaczki bez logo
    objs.append(disc('znaczek_przod', (0.043, 0.0, 0.592), 0.034, 0.008, 'chrome', (0, math.pi / 2, 0)))
    objs.append(disc('znaczek_tyl', (L - 0.060, 0.0, 0.872), 0.030, 0.008, 'chrome', (0, math.pi / 2, 0)))
    # wycieraczki
    for k, (yy, ang) in enumerate(((-0.30, 8), (0.22, 8))):
        objs.append(box('wycieraczka_%d' % k, (1.335, yy, 0.975), (0.012, 0.44, 0.010), 'trim',
                        rot=(0, math.radians(-4), math.radians(ang))))
    return objs


def build_interior():
    objs = []
    objs.append(box('deska', (1.56, 0, 0.80), (0.42, 1.42, 0.30), 'interior', bevel=0.06, seg=4))
    objs.append(box('polka_tyl', (3.72, 0, 0.955), (0.36, 1.20, 0.03), 'interior', bevel=0.01))
    objs.append(box('tunel', (2.5, 0, 0.30), (1.9, 0.18, 0.16), 'interior', bevel=0.03))
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        objs.append(box('fotel_siedzisko_' + sd, (2.20, s * 0.36, 0.42), (0.50, 0.50, 0.14), 'seat', bevel=0.05, seg=4))
        objs.append(box('fotel_oparcie_' + sd, (2.52, s * 0.36, 0.74), (0.13, 0.48, 0.60), 'seat', bevel=0.05,
                        rot=(0, math.radians(-17), 0), seg=4))
        objs.append(box('fotel_zaglowek_' + sd, (2.63, s * 0.36, 1.10), (0.09, 0.26, 0.17), 'seat', bevel=0.035,
                        rot=(0, math.radians(-12), 0), seg=4))
        objs.append(box('kanapa_zaglowek_' + sd, (3.60, s * 0.37, 1.03), (0.08, 0.25, 0.13), 'seat', bevel=0.03, seg=4))
    objs.append(box('kanapa_siedzisko', (3.18, 0, 0.44), (0.50, 1.28, 0.15), 'seat', bevel=0.05, seg=4))
    objs.append(box('kanapa_oparcie', (3.50, 0, 0.74), (0.13, 1.28, 0.56), 'seat', bevel=0.05,
                    rot=(0, math.radians(-22), 0), seg=4))
    # kierownica po lewej stronie (y < 0)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.185, minor_radius=0.016, major_segments=36, minor_segments=8,
                                     location=(1.86, -0.36, 0.935), rotation=(0, math.radians(68), 0))
    o = bpy.context.object
    o.name = 'kierownica'
    o.data.materials.append(MATS['interior'])
    for p in o.data.polygons:
        p.use_smooth = True
    objs.append(o)
    objs.append(box('kierownica_srodek', (1.865, -0.36, 0.935), (0.05, 0.30, 0.05), 'interior', bevel=0.015,
                    rot=(0, math.radians(-22), 0)))
    return objs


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
        nm.inputs['Strength'].default_value = 1.0
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    objs = []
    W2, H2 = 0.26, 0.06
    for name, x, z, facing, tilt in (('tablica_przod', 0.0, 0.385, -1, 0.0), ('tablica_tyl', L - 0.0551, 0.752, 1, 0.0)):
        bm = bmesh.new()
        # tyl i boki
        vs = [bm.verts.new((0, -W2 * facing, -H2)), bm.verts.new((0, W2 * facing, -H2)),
              bm.verts.new((0, W2 * facing, H2)), bm.verts.new((0, -W2 * facing, H2))]
        f = bm.faces.new(vs)
        uv = bm.loops.layers.uv.new('UVMap')
        # patrzac na tablice z zewnatrz: lewa krawedz tekstury po lewej rece patrzacego
        coords = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for lp, c in zip(f.loops, coords):
            lp[uv].uv = c
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        o.location = (x + facing * 0.006, 0, z)
        objs.append(o)
        # podkladka (grubosc blachy)
        objs.append(box(name + '_blacha', (x + facing * 0.003, 0, z), (0.004, 0.52, 0.12), 'trim'))
    return objs


# ---------------------------------------------------------------- calosc
def main(out_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    init_materials()
    body, inner, xs, V = build_body()
    cut_arches(body)
    for ob in (body, inner):
        ob.data.set_sharp_from_angle(angle=math.radians(38))
    place_wheels()
    build_details()
    build_interior()
    build_plates(os.path.dirname(os.path.abspath(out_path)))
    # centrowanie w x i statystyki
    tris = 0
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        o.location.x -= L / 2
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    bb = np.array([body.matrix_world @ v.co for v in body.data.vertices])
    print('body bbox', bb.min(0).round(3), bb.max(0).round(3), 'stations', len(xs), 'levels', M, 'tris', tris)
    bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', export_apply=True, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_image_format='AUTO')
    print('saved', out_path, os.path.getsize(out_path))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'out', 'primera_raw.glb'))
