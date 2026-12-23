"""Nissan Primera P10 sedan (1992) - parametryczny model budowany w Blenderze (bpy).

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
AX_F, AX_R = 0.868, 3.418
TRACK_F, TRACK_R = 1.47, 1.46
R_TYRE = 0.295
WHEEL_Z = 0.277                  # os kola: opona ugieta pod ciezarem auta (promien swobodny 0.295)
ARCH_F = (0.357, 0.295)          # nadkole przednie: promien i wysokosc srodka luku
ARCH_R = (0.366, 0.270)          # nadkole tylne: polowa szerokosci i wysokosc srodka luku (luk splaszczony)
ARCH_R_H = 0.351                 # tylne nadkole: wysokosc luku nad srodkiem
ARCH_DX_R = 0.008                # tylny luk lekko cofniety wzgledem osi


def pch(pts):
    xs, ys = zip(*pts)
    return PchipInterpolator(xs, ys, extrapolate=True)


def sstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- plan (widok z gory): plaski przod i tyl, ciasne narozniki
LCF, LCR = 0.31, 0.22
# obrys przedniego zderzaka w rzucie z gory (odczyt z rysunku): polowa szerokosci dla odleglosci x od czola
_YPLAN_F = ([0.0, 0.002, 0.0075, 0.0115, 0.018, 0.024, 0.032, 0.0415, 0.056, 0.067, 0.0835, 0.104, 0.1325, 0.157,
             0.204, 0.250, 0.310],
            [0.0, 0.150, 0.200, 0.250, 0.300, 0.350, 0.400, 0.450, 0.500, 0.550, 0.600, 0.650, 0.700, 0.725,
             0.750, 0.767, 0.800])


def Pf(xr):
    if xr >= LCF:
        return 1.0
    return min(1.0, float(np.interp(xr, _YPLAN_F[0], _YPLAN_F[1])) / (float(_wh(xr)) + 0.016))


# obrys tylnego zderzaka w rzucie z gory (odczyt z rysunku): prawie plaski tyl i ciasne narozniki
_YPLAN_R = ([0.0, 0.0005, 0.007, 0.009, 0.015, 0.018, 0.022, 0.036, 0.052, 0.092, 0.150, 0.220],
            [0.0, 0.300, 0.400, 0.500, 0.550, 0.600, 0.650, 0.700, 0.725, 0.750, 0.766, 0.800])


def Pr(xr):
    d = L - xr
    if d >= LCR:
        return 1.0
    return min(1.0, float(np.interp(d, _YPLAN_R[0], _YPLAN_R[1])) / (float(_wh(xr)) + 0.016))


def P(xr):
    return Pf(xr) * Pr(xr)


_wh = pch([(0.0, .735), (0.3, .768), (0.6, .803), (0.9, .826), (1.3, .832), (2.0, .832), (2.9, .832), (3.4, .832),
           (3.8, .812), (4.1, .774), (4.4, .742)])


def flare(x):
    """Lekko poszerzone blotniki przy kolach (najszersze miejsce auta - nad kolami)."""
    return 0.012 * math.exp(-((x - AX_F) / 0.28) ** 2) + 0.016 * math.exp(-((x - AX_R) / 0.28) ** 2)


def Wh(xr):
    """Polowa szerokosci nadwozia (bez listew): auto zweza sie ku przodowi i ku tylowi."""
    return float(_wh(xr)) + flare(xr)


def _solve(f, lo, hi, y):
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if f(mid) < y:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def xref_front(y):
    """Stacja, na ktorej obrys z gory ma polowe szerokosci y (przedni naroznik)."""
    if y <= 0:
        return 0.0
    return _solve(lambda x: Wh(x) * Pf(x), 0.0, LCF, y)


def xref_rear(y):
    if y <= 0:
        return L
    return L - _solve(lambda d: Wh(L - d) * Pr(L - d), 0.0, LCR, y)


# ---------------------------------------------------------------- profile (widok z boku)
# Wszystkie linie odczytane z rysunku fabrycznego narzedziem gen/probe.py (mm -> m).
A0, A1 = 1.283, 1.93             # szyna: dolny i gorny naroznik szyby czolowej
C1 = 3.70                        # dolny naroznik szyby tylnej = koniec slupka C (gorny naroznik C0 lezy przy krawedzi drzwi)
X_COWL = A0 - 0.135              # tylna krawedz maski na szynie (podszybie z wycieraczkami)
X_DOOR_F, X_BGAP, X_DOOR_R = 1.283, 2.428, 3.382    # krawedzie drzwi na wysokosci linii szyb
X_SAIL = 1.52                    # tylna krawedz trojkata pod lusterkiem
X_BP0, X_BP1 = 2.365, 2.517      # slupek B na linii szyb
X_DIV = 3.078                    # listwa dzielaca szybe tylnych drzwi
X_QG = 3.285                     # tylna krawedz malej szybki w tylnych drzwiach

# linia "bt": z przodu gorna krawedz blotnika, w drzwiach dolna krawedz szyb, z tylu przetloczenie barku blotnika
_zbt_front = pch([(0.07, .692), (0.20, .696), (0.30, .702), (0.40, .730), (0.50, .753), (0.60, .776), (0.70, .793),
                  (0.80, .808), (0.90, .824), (1.00, .839), (1.10, .852), (1.20, .873), (1.25, .886), (1.283, .896)])
_zbt_door = pch([(1.30, .862), (1.50, .863), (1.70, .865), (1.90, .871), (2.00, .873), (2.20, .878), (2.42, .883),
                 (2.70, .888), (2.90, .893), (3.00, .899), (3.20, .900), (3.38, .901), (3.80, .902), (4.00, .905),
                 (4.20, .906), (4.33, .906)])


def z_belt(x):
    if x <= 1.283:
        return float(_zbt_front(max(x, 0.07)))
    if x >= 1.300:
        return float(_zbt_door(min(x, 4.33)))
    return .896 + (.862 - .896) * (x - 1.283) / 0.017     # uskok na przedniej krawedzi drzwi


def z_crease(x):
    """Przetloczenie biegnace od gornej krawedzi reflektora, tuz pod klamkami, do tylnej lampy."""
    return float(np.interp(x, [0.10, 0.30, 0.50, 0.70, 1.00, 1.30, 2.00, 2.60, 3.00, 3.60, 4.00, 4.40],
                           [.680, .683, .693, .700, .709, .717, .727, .739, .748, .755, .761, .765]))


# maska w osi auta (bez podniesienia srodka o 9 mm): zaokraglona krawedz przednia
zc_hood = pch([(0.110, .692), (0.125, .704), (0.16, .721), (0.20, .732), (0.30, .754), (0.40, .777), (0.50, .800),
               (0.60, .818), (0.70, .835), (0.80, .851), (0.90, .866), (1.00, .882), (1.06, .896)])
zc_ws = pch([(1.186, .930), (1.273, .995), (1.352, 1.045), (1.434, 1.096), (1.535, 1.158), (1.648, 1.222),
             (1.762, 1.277), (1.84, 1.308), (1.875, 1.320)])
zc_roof = pch([(1.875, 1.320), (2.00, 1.347), (2.15, 1.363), (2.55, 1.386), (2.85, 1.390), (3.18, 1.362)])
zc_rw = pch([(3.18, 1.362), (3.40, 1.277), (3.74, 1.104), (3.95, .996)])
zc_deck = pch([(3.95, .996), (4.20, .985), (4.27, .979), (4.30, .968), (4.332, .947)])     # zaokraglona krawedz klapy


def z_c(x):
    if x < 1.06:
        return float(zc_hood(max(x, 0.110)))
    if x < 1.186:
        return .896 + (.930 - .896) * (x - 1.06) / 0.126      # podszybie: od krawedzi maski do dolu szyby
    if x < 1.875:
        return float(zc_ws(x))
    if x < 3.18:
        return float(zc_roof(x))
    if x < 3.95:
        return float(zc_rw(x))
    return float(zc_deck(min(x, 4.332)))


# szyna: krawedz slupka A / rynienka dachu / boczna krawedz szyby tylnej / krawedz klapy bagaznika
_zrail = pch([(1.283, .896), (1.30, .913), (1.35, .949), (1.388, .975), (1.423, 1.000), (1.497, 1.050),
              (1.572, 1.100), (1.667, 1.160), (1.769, 1.220), (1.871, 1.275), (1.90, 1.291), (2.00, 1.317),
              (2.20, 1.341), (2.30, 1.349), (2.50, 1.352), (2.70, 1.352), (2.90, 1.347), (3.00, 1.332),
              (3.10, 1.316), (3.162, 1.300), (3.207, 1.275), (3.251, 1.250), (3.304, 1.220), (3.352, 1.190),
              (3.400, 1.160), (3.449, 1.130), (3.499, 1.100), (3.577, 1.050), (3.663, 1.000), (3.70, .984),
              (3.80, .963), (3.90, .952), (4.00, .949), (4.20, .947), (4.33, .945)])
_yrail = pch([(1.283, .764), (1.30, .708), (1.40, .695), (1.60, .655), (1.80, .615), (1.93, .585), (2.05, .565),
              (2.20, .552), (2.50, .548), (2.80, .552), (3.00, .563), (3.035, .558), (3.10, .550), (3.162, .552),
              (3.251, .575), (3.336, .600), (3.416, .615), (3.499, .633), (3.577, .645), (3.663, .662),
              (3.70, .672), (3.80, .700), (3.90, .696), (4.00, .690), (4.10, .680), (4.20, .666), (4.33, .650)])
# odstep w pionie miedzy szyna a gorna krawedzia szyb bocznych (rama drzwi)
_DV = ([1.30, 1.60, 1.70, 1.80, 1.90, 2.00, 2.20, 2.50, 2.90, 3.00], [.060, .060, .057, .047, .043, .038, .040,
                                                                    .037, .041, .049])
Z_APEX = 1.280                   # wierzcholek malej szybki tylnych drzwi


def z_rail(x):
    return float(_zrail(min(max(x, 1.283), 4.33)))


def y_rail(x):
    return float(_yrail(min(max(x, 1.283), 4.33)))


def z_glass_top(x):
    return z_rail(x) - float(np.interp(x, _DV[0], _DV[1]))


def bow(xi):
    """Wygiecie linii poprzecznych w planie (szyba czolowa i tylna sa wypukle)."""
    return float(np.interp(xi, [0.07, 0.6, A0, A1, 2.30, 2.90, 3.035, C1, 4.00, 4.20, 4.33],
                           [0, -0.02, -0.10, -0.055, 0.0, 0.0, 0.20, 0.225, 0.12, 0.04, 0.0]))


# --- prowadnice pasa szyb: przesuniecie do przodu (m) w funkcji wysokosci h (0 = linia szyb, 1 = szyna)
_HG = np.linspace(0.0, 1.0, 41)
_G_QG = np.interp(_HG, [0, .023, .116, .231, .347, .463, .532, .602, .671, .741, .810, .868, .880, 1.0],
                  [0, 0, -.015, -.030, -.031, -.005, .024, .060, .100, .145, .199, .261, .273, .279])
_G_DR = np.interp(_HG, [0, .068, .114, .231, .348, .418, .465, .535, .605, .675, .745, .815, .874, .909, .932, 1.0],
                  [0, 0, -.001, -.007, -.004, .007, .021, .047, .079, .117, .163, .215, .259, .290, .313, .356])
_GUIDES = [(1.95, 0 * _HG), (X_BP0, -.1205 * _HG), (X_BGAP, -.111 * _HG), (X_BP1, -.089 * _HG),
           (X_DIV, .082 * _HG), (X_QG, _G_QG), (X_DOOR_R, _G_DR), (C1, 0 * _HG)]


def band_shear(x0, h):
    """Slupek B pochyla sie do tylu, listwa dzielaca i rama tylnych drzwi - do przodu (krzywa z rysunku)."""
    if x0 <= _GUIDES[0][0] or x0 >= _GUIDES[-1][0]:
        return 0.0
    for (xa, ga), (xb, gb) in zip(_GUIDES[:-1], _GUIDES[1:]):
        if xa <= x0 <= xb:
            w = (x0 - xa) / (xb - xa)
            return float(np.interp(h, _HG, (1 - w) * ga + w * gb))
    return 0.0


def x_top(x0):
    """Polozenie stacji na szynie."""
    return x0 - band_shear(x0, 1.0)


def x0_at_rail(xt):
    """Stacja (na linii szyb), ktora trafia w szyne w punkcie xt (dla slupka C)."""
    return _solve(x_top, X_DOOR_R, C1, xt)


C0 = x_top(X_DOOR_R + 0.003)     # gorny naroznik szyby tylnej: tuz za krawedzia tylnych drzwi


# --- pochylenie krawedzi drzwi ponizej linii szyb: tylne drzwi obiegaja nadkole, szczelina przy slupku B lekko sie cofa
_LS_R = ([.33, .38, .43, .50, .60, .65, .70, .78, .80, .85, .901],
         [.331, .318, .308, .275, .176, .108, .074, .039, .026, .014, 0.0])
_LS_B = ([.33, .43, .50, .60, .70, .80, .85, .885], [.011, .020, .025, .028, .022, .012, .006, 0.0])


def low_shear(xr, z):
    gr = sstep(2.80, X_DOOR_R, xr) * (1 - sstep(X_DOOR_R, 3.82, xr))
    gb = sstep(2.20, X_BGAP, xr) * (1 - sstep(X_BGAP, 2.66, xr))
    return -(float(np.interp(z, _LS_R[0], _LS_R[1])) * gr + float(np.interp(z, _LS_B[0], _LS_B[1])) * gb)


F_TOP, R_TOP = 0.110, 0.068


def fz(z):
    """Cofniecie sciany czolowej wzgledem czola zderzaka (odczyt z rysunku): fartuch, zderzak, polka, lampy, maska."""
    return float(np.interp(z, [0.17, 0.215, 0.23, 0.25, 0.27, 0.30, 0.33, 0.36, 0.39, 0.405, 0.42, 0.45, 0.506, 0.512,
                               0.522, 0.536, 0.56, 0.58, 0.60, 0.62, 0.64, 0.66, 0.675, 0.692],
                           [0.10, 0.079, 0.066, 0.068, 0.082, 0.078, 0.056, 0.034, 0.020, 0.009, 0.006, 0.0, 0.0,
                            0.008, 0.052, 0.057, 0.056, 0.058, 0.065, 0.069, 0.075, 0.086, 0.096, F_TOP]))


def rz(z):
    """Cofniecie sciany tylnej wzgledem konca zderzaka (odczyt z rysunku): fartuch, zderzak, polka, sciana z lampami,
    wargowata krawedz klapy."""
    return float(np.interp(z, [0.20, 0.23, 0.26, 0.29, 0.32, 0.35, 0.38, 0.40, 0.43, 0.46, 0.535, 0.545, 0.556, 0.60,
                               0.70, 0.80, 0.82, 0.84, 0.88, 0.90, 0.906],
                           [0.10, 0.08, 0.059, 0.078, 0.054, 0.048, 0.028, 0.010, 0.006, 0.0, 0.0, 0.054, 0.071, 0.069,
                            0.066, 0.063, 0.060, 0.050, 0.050, 0.056, R_TOP]))


def bf(xr):
    return 1 - sstep(0.25, 0.75, xr)


def br(xr):
    return sstep(L - 0.70, L - 0.25, xr)


def X0(xr):
    """Polozenie stacji na linii bt (czolo i tyl auta sa pochylone)."""
    return xr + F_TOP * bf(xr) - R_TOP * br(xr)


def zfloor(xr):
    return (0.166 + 0.028 * (1 - sstep(0.40, 0.50, xr)) + 0.038 * sstep(3.70, 3.86, xr)
            + 0.012 * sstep(4.10, 4.36, xr) + 0.026 * sstep(4.28, 4.40, xr))     # fartuch tylnego zderzaka podcina sie ku tylowi


# zderzaki dochodza do nadkoli: granica zderzak / blotnik lezy w wycieciu nadkola, wiec jej nie widac
BUMP_F = AX_F - 0.25
BUMP_R = AX_R + 0.16


def bzone_f(xr):
    return 1 - sstep(BUMP_F - 0.012, BUMP_F + 0.004, xr)


def bzone_r(xr):
    return sstep(BUMP_R - 0.004, BUMP_R + 0.012, xr)


def bzone(xr):
    return bzone_f(xr) + bzone_r(xr)


def side_y(z, xr, wh):
    """Polowa szerokosci nadwozia na wysokosci z: podciecie progu, a nad przetloczeniem blacha pochyla sie do srodka."""
    y = wh
    if z < 0.42:
        y -= 0.05 * ((0.42 - z) / 0.22) ** 2
    zcr = z_crease(xr)
    if z > 0.548:
        y -= 0.004 * min((z - 0.548) / max(zcr - 0.548, 1e-3), 1.0)
    if z > zcr:
        y -= (0.607 + 0.093 * sstep(3.3, 3.6, xr)) * (z - zcr) ** 1.3
    return y


# ---------------------------------------------------------------- poziomy przekroju
# listwa boczna .472-.520 (ze sfazowaniami), gora przedniego zderzaka .528, przetloczenie nad listwa .548
# Poziomy 'z': wysokosc na boku, na czole przedniego zderzaka, na boku tylnego zderzaka i na jego scianie tylnej.
# bok: dolna krawedz drzwi .285, listwa .472-.520, przetloczenie .548
# przod: wloty .255/.276-.350, czolo zderzaka .400-.506 (pasek .468-.500), polka do .522, wyzej wal pod lampami
# tylny zderzak z boku: pasek .520-.540, gorna krawedz .548, przy blasze .573
# tylny zderzak z tylu: czolo .460-.538 (pasek .480-.522), polka do .548
LOW = [('u', 0.0), ('u', 0.30), ('u', 0.62), ('u', 0.88), ('c1',), ('c2',),
       ('z', .283, .255, .283, .283), ('z', .287, .276, .287, .287), ('z', .370, .350, .350, .350),
       ('z', .410, .400, .405, .405), ('z', .464, .462, .512, .470), ('z', .472, .468, .520, .480),
       ('z', .520, .500, .540, .522), ('z', .528, .506, .548, .538), ('z', .548, .522, .573, .548),
       ('B', 0), ('B', 1), ('B', 2), ('B', 3), ('B', 4), ('bt',)]
J_SILL = 6                       # czworokaty wg dolnego poziomu: 6 szczelina pod drzwiami, 7-9 dol drzwi / zderzak,
J_M0, J_M1, J_M2 = 10, 11, 12    # 10-12 listwa boczna (11 = pasek zderzaka), 13 gora przedniego zderzaka,
J_SHELF, J_CR = 13, 14           # 14 polka tylnego zderzaka, 15-18 pasy lamp / drzwi, 19 listwa pod szybami
J_B0 = 15
J_BELT = 19
J_BT = 20
BAND_F = [.555, .562, .617, .678, .686]       # przod: dol lampy, dol atrapy, gora atrapy, gora lampy (= przetloczenie), pod maska
BAND_R = [.558, .632, .733, .826, .894]       # tyl: nad polka zderzaka, dol lampy, podzial lampy, gora lampy, pod barkiem
LAMP_TIP, LAMP_FULL = 4.27, 4.375             # stacje: czubek tylnej lampy na boku i miejsce, gdzie ma pelna wysokosc
NH = 7                                        # pas szyb: uszczelka, 3 rzedy szyby, gora szyby, uszczelka, rama (szyna)
J_RAIL = J_BT + NH
FR_A = [.955, .932, .927, .922, .85, .78, .70]  # pas gorny od szyny do srodka (szczelina klapy bagaznika przy .927)
FR_HOOD = [.955, .905, .90, .895, .85, .78, .70]  # maska: szczelina przy blotniku blizej srodka (y ~ 0.70)
FR_B = [.34, .25, .17, .10, .04, 0.0]
J_TOP0 = J_RAIL + 1
J_GAP = J_TOP0 + 2
M = len(LOW) + NH + len(FR_A) + 2 + len(FR_B)


def crown(fr, e=2.2):
    return 1 - fr ** e


def rear_face(xr):
    """0 na boku tylnego zderzaka, 1 na scianie tylnej (przejscie na narozniku)."""
    return sstep(4.15, 4.30, xr)


def band_z(xr, zb):
    wf = 1 - sstep(0.34, 0.95, xr)
    wr = rear_face(xr)
    out = []
    zcr = min(z_crease(xr), zb - 0.05)
    side = [0.548 + 0.30 * (zcr - 0.548), 0.548 + 0.65 * (zcr - 0.548), zcr - 0.028, zcr, zb - 0.012]
    for k in range(5):
        out.append(wf * BAND_F[k] + wr * BAND_R[k] + (1 - wf - wr) * side[k])
    if xr > 4.05:
        # tylna lampa zachodzi na bok lukiem: jej dolna i gorna krawedz zbiegaja sie w czubku na wysokosci podzialu,
        # tam tez dochodzi przetloczenie boku
        zd = BAND_R[2]
        if xr < LAMP_TIP:
            w = sstep(4.05, LAMP_TIP, xr)
            for k, dz in ((1, -0.003), (2, 0.0), (3, 0.003)):
                out[k] = side[k] * (1 - w) + (zd + dz) * w
        else:
            t = min((xr - LAMP_TIP) / (LAMP_FULL - LAMP_TIP), 1.0) ** 0.5
            out[1] = zd - 0.003 - (zd - 0.003 - BAND_R[1]) * t
            out[2] = zd
            out[3] = zd + 0.003 + (BAND_R[3] - zd - 0.003) * t
    return out


def band_levels(x0, zb, zrl):
    """Ulamki wysokosci 7 poziomow pasa miedzy linia bt a szyna (ostatni = szyna)."""
    H = zrl - zb
    if H < 0.02 or not (A0 < x0 <= X_QG):
        hgt = 0.87                                # slupek C, bark blotnika: rowny podzial
        return [.05, .30 * hgt, .55 * hgt, .78 * hgt, hgt, hgt + .4 * (1 - hgt), 1.0]
    if x0 >= X_DIV:
        zgt = Z_APEX                              # mala szybka zbiega sie w wierzcholku
    else:
        zgt = z_glass_top(x0 - band_shear(x0, 0.9))
        if x0 > 3.0:
            t = (x0 - 3.0) / (X_DIV - 3.0)
            zgt = zgt * (1 - t) + Z_APEX * t
    hgt = min(max((zgt - zb) / H, 0.06), 0.95)
    hs = min(0.008 / H, 0.2 * hgt)                # uszczelka przy linii szyb
    hseal = min(0.010 / H, 0.4 * (1 - hgt))       # uszczelka pod rama drzwi
    return [hs, .30 * hgt, .55 * hgt, .78 * hgt, hgt, hgt + hseal, 1.0]


def station(xr):
    """Punkty polprzekroju (+y) dla stacji xr. Zwraca tablice (M,3)."""
    x0 = X0(xr)
    zb = z_belt(x0)
    p = P(xr)
    wh = Wh(xr)
    zf_ = zfloor(xr)
    bzn = bzone(xr)
    bz = band_z(xr, zb)
    out = []

    def low(z, y, extra=0.0):
        x = xr + fz(z) * bf(xr) - rz(z) * br(xr) + low_shear(xr, z)
        y += flare(x) - flare(xr)             # poszerzenie blotnika trzyma sie kola, nie pochylonej stacji
        out.append((x, max(y + extra, 0.0) * p, z))

    for k, lv in enumerate(LOW):
        kind = lv[0]
        if kind == 'u':
            # podloga miedzy progami lezy wyzej niz same progi
            gate = sstep(0.3, 0.7, xr) * (1 - sstep(3.9, 4.2, xr))
            low(zf_ + 0.045 * (1 - lv[1] ** 2) * gate, lv[1] * (wh - 0.085))
        elif kind == 'c1':
            low(zf_ + 0.004, wh - 0.085, 0.012 * bzn)
        elif kind == 'c2':
            low(zf_ + 0.035, side_y(zf_ + 0.035, xr, wh), 0.012 * bzn)
        elif kind == 'z':
            wf_, wr_ = 1 - sstep(0.10, 0.27, xr), bzone_r(xr)
            z = lv[1] + (lv[2] - lv[1]) * wf_ + ((lv[3] - lv[1]) * (1 - rear_face(xr)) + (lv[4] - lv[1]) * rear_face(xr)) * wr_
            extra = 0.0
            if k <= J_M2:
                extra = 0.012 * bzn
            if k in (J_SHELF, J_CR):
                extra = 0.012 * bzone_r(xr)
            if k in (J_M1, J_M2):
                extra = max(0.010, 0.019 * bzn)
            low(z, side_y(z, xr, wh), extra)
        elif kind == 'B':
            z = bz[lv[1]]
            low(z, side_y(z, xr, wh))
        elif kind == 'bt':
            # szyby boczne stoja glebiej niz blacha drzwi
            ledge = 0.021 * sstep(A0, A0 + 0.027, x0) * (1 - sstep(X_QG + 0.015, X_DOOR_R + 0.02, x0))
            out.append((x0, (side_y(zb, xr, wh) - ledge) * p, zb))
    xbt, ybt, zbt = out[-1]
    xrail = x_top(x0)
    band = xrail > A0
    if band:
        zrl = z_rail(xrail)
        wrl = min(y_rail(xrail) * p, ybt)
    else:
        zrl, wrl = zbt, ybt
    hl = band_levels(x0, zbt, zrl)
    rear_sh = sstep(3.60, 3.75, x0)
    for h in hl:
        if band:
            # szyby boczne sa wypukle (przekroj z widoku z przodu), bark tylnego blotnika zaokraglony
            bulge = (0.042 * min(1.0, (zrl - zbt) / 0.467) ** 2 * math.sin(math.pi * h ** 1.3)
                     + 0.010 * rear_sh * 4 * h * (1 - h))
            out.append((x0 - band_shear(x0, h), ybt + (wrl - ybt) * h + bulge * p, zbt + (zrl - zbt) * h))
        else:
            out.append((xbt, ybt, zbt))
    zcc = z_c(xrail + bow(xrail))          # na szybie tylnej srodek moze lezec nizej niz szyna (dolna krawedz szyby)
    hood = xrail <= A0
    in_gh = A0 < xrail < C1
    fc = float(np.interp(x0, [0.10, A0], [0.40, 0.50])) if hood else 0.50
    hw = sstep(0.10, 0.24, x0) * (1 - sstep(X_COWL - 0.05, X_COWL, x0)) if hood else 0.0
    frs = (FR_HOOD if hood else FR_A) + [fc + 0.04, fc] + FR_B
    cexp = 4.0 if not in_gh else (2.0 if (xrail < A1 or xrail > C0) else 3.2)
    for k, fr in enumerate(frs):
        x = xrail + bow(xrail) * (1 - fr * fr)
        z = zrl + (zcc - zrl) * crown(fr, cexp)
        if fr <= fc + 1e-9:
            z += 0.009 * hw          # podniesiony srodek maski (dwa przetloczenia)
        out.append((x, fr * wrl, z))
    return np.array(out, float)



# ---------------------------------------------------------------- lista stacji
GROOVE_X = [X_DOOR_F, X_BGAP, X_DOOR_R]
GD = 0.003
CAP_F_END = xref_front(0.775)
CAP_R_START = xref_rear(0.775)
QG_SEAL = 0.012                  # szerokosc uszczelki / listwy przy malej szybce


def build_stations():
    xs = set()
    for y in [0.0, 0.03, 0.10, 0.18, 0.25, 0.287, 0.31, 0.326, 0.40, 0.485, 0.54, 0.60, 0.65, 0.69, 0.71, 0.735,
              0.757, 0.775]:
        xs.add(round(xref_front(y), 6))
    for y in [0.775, 0.768, 0.762, 0.755, 0.745, 0.73, 0.71, 0.68, 0.64, 0.58, 0.52, 0.45, 0.39, 0.33, 0.275, 0.18,
              0.09, 0.0]:
        xs.add(round(xref_rear(y), 6))
    xs.update([0.31, 0.34, 0.39, 0.44, 0.475, BUMP_F - 0.012, BUMP_F + 0.004])
    xs.update(np.round(np.arange(AX_F - 0.34, AX_F + 0.35, 0.04), 4))
    xs.update([X_COWL, 1.22, 1.25, 1.30, 1.32, 1.35, 1.40, 1.46, X_SAIL, 1.58, 1.66, 1.74, 1.82, A1 - 0.03, A1, 1.99,
               2.07, 2.16, 2.26,
               X_BP0, X_BP1, 2.60, 2.70, 2.80, 2.90, 2.98, 3.04, X_DIV - QG_SEAL, X_DIV + QG_SEAL, 3.13, 3.18, 3.23,
               X_QG, X_QG + QG_SEAL, 3.33])
    xs.update(np.round(np.arange(3.42, 3.68, 0.02), 4))
    xs.update([round(x0_at_rail(C0 + 0.03), 5), round(x0_at_rail(C1 - 0.04), 5), C1, 3.74, BUMP_R - 0.004, BUMP_R + 0.012, 3.82, 3.86, 3.90, 3.95, 4.00, 4.05, 4.10, 4.14])
    for g in GROOVE_X:
        xs.update([g - GD, g, g + GD])
    return sorted(float(x) for x in xs)


# ---------------------------------------------------------------- materialy
def make_mat(name, color, metallic=0.0, rough=0.5, coat=0.0, coat_rough=0.03, alpha=1.0, spec=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    m.use_backface_culling = True
    if spec is not None:
        b.inputs["Specular IOR Level"].default_value = spec      # slabszy polysk czarnych tworzyw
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
# wneki: glebokosc, material dna, scianek, klosza i srodka dna
BUCKETS = {'r_red': (0.030, 'refl_red', 'trim', 'lens_red', None),
           'r_amb': (0.030, 'refl_amber', 'trim', 'lens_amber', None),
           'f_head': (0.060, 'reflector', 'trim', 'lens', None),
           'f_ind': (0.045, 'reflector', 'trim', 'lens', 'refl_amber'),
           'f_grille': (0.035, 'grille', 'grille', None, None),
           'f_vent': (0.030, 'grille', 'plastic', None, None)}


def init_materials():
    MATS['paint'] = make_mat('lakier', (0.105, 0.004, 0.019), metallic=0.70, rough=0.32, coat=1.0, coat_rough=0.04)
    MATS['plastic'] = make_mat('plastik_szary', (0.032, 0.033, 0.036), rough=0.70, spec=0.22)
    MATS['trim'] = make_mat('listwa', (0.012, 0.012, 0.013), rough=0.58, spec=0.18)
    MATS['gap'] = make_mat('szczelina', (0.004, 0.004, 0.004), rough=0.95, spec=0.05)
    MATS['glass'] = make_mat('szyba', (0.010, 0.020, 0.017), rough=0.02, alpha=0.52)
    MATS['headlight'] = make_mat('reflektor', (0.80, 0.82, 0.84), metallic=1.0, rough=0.10, coat=1.0)
    MATS['amber'] = make_mat('kierunkowskaz', (0.80, 0.26, 0.01), rough=0.16, coat=1.0)
    MATS['red'] = make_mat('lampa_czerwona', (0.36, 0.003, 0.008), rough=0.14, coat=1.0)
    MATS['white'] = make_mat('lampa_biala', (0.62, 0.62, 0.60), rough=0.16, coat=1.0)
    MATS['under'] = make_mat('podwozie', (0.01, 0.01, 0.01), rough=1.0, spec=0.05)
    MATS['grille'] = make_mat('atrapa', (0.008, 0.008, 0.009), rough=0.7, spec=0.12)
    MATS['interior'] = make_mat('wnetrze', (0.040, 0.040, 0.044), rough=0.92, spec=0.2)
    MATS['headliner'] = make_mat('podsufitka', (0.30, 0.30, 0.31), rough=0.95, spec=0.1)
    MATS['dash'] = make_mat('deska', (0.036, 0.036, 0.038), rough=0.80, spec=0.22)
    MATS['dash2'] = make_mat('deska_dol', (0.058, 0.058, 0.061), rough=0.88, spec=0.18)
    MATS['door'] = make_mat('boczek', (0.078, 0.078, 0.082), rough=0.94, spec=0.15)
    MATS['chrome'] = make_mat('chrom', (0.9, 0.9, 0.9), metallic=1.0, rough=0.08)
    MATS['tyre'] = make_mat('opona', (0.014, 0.014, 0.014), rough=0.86, spec=0.25)
    MATS['hubcap'] = make_mat('kolpak', (0.60, 0.61, 0.62), metallic=0.85, rough=0.36)
    MATS['steel'] = make_mat('felga_stal', (0.015, 0.015, 0.016), metallic=0.3, rough=0.6)
    MATS['seat'] = make_mat('tapicerka', (0.075, 0.075, 0.082), rough=0.96, spec=0.15)
    MATS['mirror'] = make_mat('lustro', (0.75, 0.78, 0.8), metallic=1.0, rough=0.03)
    MATS['reflector'] = make_mat('odblysnik', (0.72, 0.73, 0.75), metallic=1.0, rough=0.20)
    MATS['refl_amber'] = make_mat('odblysnik_pomaranczowy', (0.80, 0.30, 0.03), metallic=1.0, rough=0.28)
    MATS['refl_red'] = make_mat('odblysnik_czerwony', (0.55, 0.02, 0.02), metallic=1.0, rough=0.30)
    MATS['lens_red'] = make_mat('klosz_czerwony', (0.55, 0.01, 0.015), rough=0.07, alpha=0.72)
    MATS['lens'] = make_mat('klosz', (0.80, 0.86, 0.90), rough=0.04, alpha=0.16)
    MATS['lens_amber'] = make_mat('klosz_pomaranczowy', (0.92, 0.22, 0.0), rough=0.08, alpha=0.74)
    for tag in BUCKETS:                 # sciany nadwozia w miejscu wnek: usuwane po wycieciu nadkoli
        MATS[tag] = make_mat('tmp_' + tag, (1, 0, 1))


def face_material(xs, V, i, j):
    """Material czworokata miedzy stacjami i,i+1 i poziomami j,j+1 (polowa +y)."""
    xm = 0.5 * (xs[i] + xs[i + 1])
    ym = 0.5 * (V[i, J_CR, 1] + V[i + 1, J_CR, 1])  # y odniesienia stacji (ten sam dla calej kolumny)
    x0m = 0.5 * (X0(xs[i]) + X0(xs[i + 1]))          # polozenie na linii szyb
    xrail = 0.5 * (x_top(X0(xs[i])) + x_top(X0(xs[i + 1])))
    front_cap = xm < CAP_F_END + 1e-6
    rear_cap = xm > CAP_R_START - 1e-6
    bump = xm < BUMP_F or xm > BUMP_R
    doors = X_DOOR_F < x0m < X_DOOR_R
    for g in GROOVE_X:
        if abs(xm - g) < GD and J_SILL <= j <= J_RAIL - 1:
            return 'gap'
    if j <= 3:
        return 'under'
    if j <= 5:
        return 'plastic' if bump else 'paint'
    if j <= J_M2:
        if bump:
            if front_cap and ((j == 7 and ym < 0.326) or (j in (6, 7) and 0.485 <= ym < 0.71)):
                return 'f_vent'         # wlot pod tablica i wyzsze wloty w naroznikach zderzaka
            if j == J_M1:
                return 'trim'
            return 'plastic'
        if j == J_SILL and doors:
            return 'gap'                # dolna krawedz drzwi
        if J_M0 <= j <= J_M2:
            return 'trim'
        return 'paint'
    if j == J_SHELF:
        return 'plastic' if (front_cap or xm > BUMP_R) else 'paint'     # polka zderzaka; na boku blacha
    if j == J_CR and (front_cap or rear_face(xm) > 0.9):
        return 'plastic'                # wal zderzaka pod lampami / polka tylnego zderzaka
    if j <= J_BELT:
        r = j - J_B0                    # -1 nad listwa, 0..3 pasy lamp, 4 pod linia szyb
        # --- przod: panel w kolorze nadwozia z wpuszczonymi lampami i waska atrapa
        if front_cap:
            if r in (0, 1, 2):
                if 0.65 <= ym < 0.757:
                    return 'f_ind'      # kierunkowskaz zachodzacy na bok (do x ~ 0.295)
                if 0.31 <= ym < 0.65:
                    return 'f_head'
                if r == 1 and 0.03 <= ym < 0.287:
                    return 'f_grille'
            return 'paint'
        # --- tyl: lampy zachodzace na bok (gora pomaranczowa, dol czerwony)
        if xm > LAMP_TIP and ym >= 0.33:
            if r == 1:
                return 'r_red'
            if r == 2:
                return 'r_amb'
        if j == J_BELT and doors and x0m < X_QG + QG_SEAL:
            return 'trim'               # listwa przy dolnej krawedzi szyb
        return 'paint'
    # --- pas szyb bocznych / slupek C / bark tylnego blotnika
    if j <= J_RAIL - 1:
        k = j - J_BT                    # 0 uszczelka, 1-4 szyba, 5 uszczelka, 6 rama drzwi
        if not doors or k == 6:
            return 'paint'
        if x0m > X_QG + QG_SEAL:
            return 'paint'              # rama tylnych drzwi
        if x0m > X_QG:
            return 'trim'               # uszczelka przy tylnej krawedzi malej szybki
        if k in (0, 5):
            return 'trim'
        if x0m < X_SAIL or X_BP0 < x0m < X_BP1 or abs(x0m - X_DIV) < QG_SEAL:
            return 'trim'               # trojkat pod lusterkiem, slupek B, listwa dzielaca
        return 'glass'
    # --- pas gorny
    glass_zone = (A0 <= xrail < A1) or (C0 <= xrail < C1)
    # czarna opaska u gory szyby czolowej oraz u gory i u dolu szyby tylnej
    edge = (A1 - 0.03 < xrail < A1) or (C0 <= xrail < C0 + 0.03) or (C1 - 0.04 < xrail < C1)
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
        return 'trim' if edge else 'glass'
    if X_COWL < xm < A0:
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
    if n[imid, J_M1, 1] < 0:
        n = -n
    Vg = V.copy()
    for g in GROOVE_X:
        ig = int(np.argmin(np.abs(np.array(xs) - g)))
        Vg[ig, J_SILL:J_RAIL + 1] -= n[ig, J_SILL:J_RAIL + 1] * 0.005
    for i, x in enumerate(xs):
        xrail = x_top(X0(x))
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
    add_shell('wnetrze_skorupa', Vin, True, lambda i, j: 'headliner' if j >= J_BT else 'interior',
              skip_fn=lambda i, j, m: mfn(i, j) == 'glass' or xs[i] < 0.95 or xs[i + 1] > 4.05)
    return body, xs, V, n, mfn


def _oriented(co, d):
    """Kolejnosc wierzcholkow czworokata tak, by normalna wskazywala kierunek d."""
    nrm = np.cross(co[2] - co[0], co[3] - co[1])
    return (0, 1, 2, 3) if float(np.dot(nrm, d)) >= 0 else (3, 2, 1, 0)


def build_buckets(xs, V, n, mfn):
    """Lampy i wloty z glebia: klosz w miejscu sciany nadwozia, dno cofniete w glab, scianki dookola."""
    N = len(xs)
    for tag, (depth, back, wall, lens, core) in BUCKETS.items():
        cells = {(i, j) for i in range(N - 1) for j in range(J_SILL, J_BT) if mfn(i, j) == tag}
        if not cells:
            continue
        names = [back, wall] + ([lens] if lens else []) + ([core] if core else [])
        # lampy: dno wklesle - przy krawedzi wneki plytsze, w srodku pelna glebokosc
        dep = {}
        if lens:
            corners = {c for (i, j) in cells for c in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))}
            for (a, b) in corners:
                inner = all(c in cells for c in ((a - 1, b - 1), (a - 1, b), (a, b - 1), (a, b)))
                dep[(a, b)] = depth if inner else depth * 0.40
        for sgn in (1.0, -1.0):
            flip = np.array([1.0, sgn, 1.0])
            bm = bmesh.new()
            cs, cb = {}, {}

            def vs(i, j):
                if (i, j) not in cs:
                    cs[(i, j)] = bm.verts.new(tuple(V[i, j] * flip))
                return cs[(i, j)]

            def vb(i, j):
                if (i, j) not in cb:
                    cb[(i, j)] = bm.verts.new(tuple((V[i, j] - n[i, j] * dep.get((i, j), depth)) * flip))
                return cb[(i, j)]

            def face(vfun, idx, d, mat):
                co = [np.array(vfun(*q).co) for q in idx]
                order = _oriented(co, d)
                try:
                    f = bm.faces.new([vfun(*idx[k]) for k in order])
                except ValueError:
                    return
                f.material_index = names.index(mat)
                f.smooth = True

            for (i, j) in cells:
                idx = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                out = sum(n[a, b] for a, b in idx) * flip
                deep = sum(1 for q in idx if dep.get(q, 0) >= depth)
                face(vb, idx, out, core if (core and deep >= 2) else back)
                if lens:
                    face(vs, idx, out, lens)
                cen = sum(V[a, b] for a, b in idx) / 4 * flip
                for (a, b), nb in ((((i, j), (i, j + 1)), (i - 1, j)), (((i + 1, j), (i + 1, j + 1)), (i + 1, j)),
                                   (((i, j), (i + 1, j)), (i, j - 1)), (((i, j + 1), (i + 1, j + 1)), (i, j + 1))):
                    if nb in cells:
                        continue
                    if abs(V[a][1]) < 1e-6 and abs(V[b][1]) < 1e-6:
                        continue            # plaszczyzna symetrii: wnek z obu stron nie dzieli scianka
                    q = [vs(*a), vs(*b), vb(*b), vb(*a)]
                    co = [np.array(v.co) for v in q]
                    mid = sum(co) / 4
                    order = _oriented(co, cen - out / np.linalg.norm(out) * depth * 0.5 - mid)
                    try:
                        f = bm.faces.new([q[k] for k in order])
                    except ValueError:
                        continue
                    f.material_index = names.index(wall)
            me = bpy.data.meshes.new('wneka_%s_%s' % (tag, 'P' if sgn > 0 else 'L'))
            bm.to_mesh(me)
            bm.free()
            for nm in names:
                me.materials.append(MATS[nm])
            ob = bpy.data.objects.new(me.name, me)
            bpy.context.collection.objects.link(ob)


def open_buckets(body):
    """Usuwa sciany nadwozia w miejscach wnek (po wycieciu nadkoli, zeby boolean pracowal na zamknietej bryle)."""
    me = body.data
    tmp = {k for k, m in enumerate(me.materials) if m is not None and m.name.startswith('tmp_')}
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in tmp], context='FACES')
    bm.to_mesh(me)
    bm.free()


# os, polowa szerokosci, wysokosc srodka, wysokosc luku nad srodkiem
ARCHES = ((AX_F, ARCH_F[0], ARCH_F[1], ARCH_F[0]), (AX_R + ARCH_DX_R, ARCH_R[0], ARCH_R[1], ARCH_R_H))


def arch_cutter(ax, ar, az, ah, y0, y1, seg=48):
    """Bryla wycinajaca nadkole: luk (elipsa) nad srodkiem i pionowe sciany ponizej - jedna bryla, bez stycznych scian."""
    pts = [(ax - ar, -0.12)]
    for k in range(seg + 1):
        th = math.pi * (1 - k / seg)
        pts.append((ax + ar * math.cos(th), az + ah * math.sin(th)))
    pts.append((ax + ar, -0.12))
    bm = bmesh.new()
    ra = [bm.verts.new((x, y0, z)) for x, z in pts]
    rb = [bm.verts.new((x, y1, z)) for x, z in pts]
    m = len(pts)
    for k in range(m):
        k2 = (k + 1) % m
        bm.faces.new([ra[k], ra[k2], rb[k2], rb[k]])
    bm.faces.new(ra[::-1])
    bm.faces.new(rb)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('wykroj_nadkola')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('wykroj_nadkola', me)
    bpy.context.collection.objects.link(ob)
    return ob


def cut_arches(body):
    under = MATS['under']
    if under.name not in [m.name for m in body.data.materials]:
        body.data.materials.append(under)
    nfaces = len(body.data.polygons)
    for ax, ar, az, ah in ARCHES:
        for s in (1, -1):
            cut = arch_cutter(ax, ar, az, ah, s * 0.40, s * 1.02)
            mod = body.modifiers.new('arch', 'BOOLEAN')
            mod.operation = 'DIFFERENCE'
            mod.object = cut
            mod.solver = 'EXACT'
            bpy.context.view_layer.objects.active = body
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cut, do_unlink=True)
            if len(body.data.polygons) < 0.8 * nfaces:
                raise RuntimeError('wyciecie nadkola zniszczylo nadwozie (%d scian z %d)'
                                   % (len(body.data.polygons), nfaces))
    me = body.data
    ui = [k for k, m in enumerate(me.materials) if m == under][0]
    for poly in me.polygons:
        co = [me.vertices[v].co for v in poly.vertices]
        for ax, ar, az, ah in ARCHES:
            d = [math.hypot(c.x - ax, (c.z - az) * ar / ah) for c in co]
            on_wall = all(abs(dd - ar) < 0.004 and c.z >= az - 0.003 for dd, c in zip(d, co)) or (
                all(abs(abs(c.x - ax) - ar) < 0.002 and c.z < az + 0.003 for c in co))
            on_cap = all(abs(abs(c.y) - 0.40) < 0.002 for c in co) and max(d) < ar + 0.004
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
    R = R_TYRE
    half = [(0.066, 0.172), (0.078, 0.186), (0.0845, R - 0.070), (0.0835, R - 0.036), (0.079, R - 0.016),
            (0.071, R - 0.005), (0.060, R - 0.0005), (0.030, R)]
    tyre = [(-y, r) for y, r in half] + [(0.0, R)] + [(y, r) for y, r in half[::-1]]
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
    for v in t.data.vertices:
        if v.co.z < -WHEEL_Z:
            v.co.z = -WHEEL_Z             # slad opony na ziemi
    t.data.set_sharp_from_angle(angle=math.radians(26))     # wyrazna krawedz barku opony
    return t


def place_wheels():
    base = build_wheel('kolo')
    for nm, ax, tr, s in (('kolo_PP', AX_F, TRACK_F, 1), ('kolo_LP', AX_F, TRACK_F, -1),
                          ('kolo_PT', AX_R, TRACK_R, 1), ('kolo_LT', AX_R, TRACK_R, -1)):
        o = base.copy()
        o.data = base.data
        o.name = nm
        bpy.context.collection.objects.link(o)
        o.location = (ax, s * tr / 2, WHEEL_Z)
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


def surface_patch(name, cx, cz, w, h, mat, off, side, rad=0.012):
    """Zaokraglony prostokat lezacy na boku nadwozia (klapka wlewu, wneka klamki): powtarza pochylenie blachy."""
    hw, hh = w / 2, h / 2
    r = min(rad, hw, hh)
    ts = [-hh + r * (1 - math.cos(math.radians(a))) for a in (0, 30, 60, 90)]
    ts += list(np.linspace(-hh + r, hh - r, 7)[1:-1])
    ts += [hh - r * (1 - math.cos(math.radians(a))) for a in (90, 60, 30, 0)]
    bm = bmesh.new()
    rows = []
    for t in ts:
        d = abs(t) - (hh - r)
        half = hw if d <= 0 else hw - r + math.sqrt(max(r * r - d * d, 0.0))
        z = cz + t
        row = []
        for u in (-1.0, -0.5, 0.0, 0.5, 1.0):
            x = cx + u * half
            row.append(bm.verts.new((x, side * (side_y(z, x, Wh(x)) + off), z)))
        rows.append(row)
    for k in range(len(rows) - 1):
        for c in range(4):
            q = [rows[k][c], rows[k][c + 1], rows[k + 1][c + 1], rows[k + 1][c]]
            f = bm.faces.new(q if side < 0 else q[::-1])
            f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def rear_x(y, z):
    """Polozenie sciany tylnej (x) dla danej polowy szerokosci y i wysokosci z - po cieciwach siatki nadwozia,
    zeby nakladki nie chowaly sie pod kloszami."""
    y = abs(y)
    lo, hi = L - LCR, L
    for _ in range(50):
        mid = 0.5 * (lo + hi)
        if side_y(z, mid, Wh(mid)) * Pr(mid) > y:
            lo = mid
        else:
            hi = mid
    xr = 0.5 * (lo + hi)
    zb = z_belt(X0(xr))
    lv = [LOW[J_CR][4]] + band_z(xr, zb) + [zb]
    for za, zc in zip(lv[:-1], lv[1:]):
        if za <= z <= zc and zc > za:
            t = (z - za) / (zc - za)
            return xr - (rz(za) * (1 - t) + rz(zc) * t) * br(xr)
    return xr - rz(z) * br(xr)


def rear_strip(name, pts, half, mat, off=0.0012, horizontal=False):
    """Waski pasek lezacy na scianie tylnej wzdluz lamanej pts = [(y, z), ...] (szczeliny klapy bagaznika)."""
    bm = bmesh.new()
    rows = []
    for (y, z) in pts:
        a, b = ((y, z - half), (y, z + half)) if horizontal else ((y - half, z), (y + half, z))
        rows.append([bm.verts.new((rear_x(q[0], q[1]) + off, q[0], q[1])) for q in (a, b)])
    for k in range(len(rows) - 1):
        q = [rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]]
        co = [np.array(v.co) for v in q]
        order = _oriented(co, np.array([1.0, 0.0, 0.0]))
        bm.faces.new([q[i] for i in order])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def rear_patch(name, y0, y1, z0, z1, mat, off, rad=0.012, ny=8):
    """Zaokraglony prostokat lezacy na scianie tylnej (lampa cofania, obrys wneki tablicy)."""
    cy, cz, hw, hh = 0.5 * (y0 + y1), 0.5 * (z0 + z1), 0.5 * abs(y1 - y0), 0.5 * (z1 - z0)
    r = min(rad, hw, hh)
    ts = [-hh + r * (1 - math.cos(math.radians(a))) for a in (0, 30, 60, 90)]
    ts += list(np.linspace(-hh + r, hh - r, 5)[1:-1])
    ts += [hh - r * (1 - math.cos(math.radians(a))) for a in (90, 60, 30, 0)]
    bm = bmesh.new()
    rows = []
    for t in ts:
        d = abs(t) - (hh - r)
        half = hw if d <= 0 else hw - r + math.sqrt(max(r * r - d * d, 0.0))
        row = []
        for u in np.linspace(-1, 1, ny + 1):
            y = cy + u * half
            row.append(bm.verts.new((rear_x(y, cz + t) + off, y, cz + t)))
        rows.append(row)
    for k in range(len(rows) - 1):
        for c in range(ny):
            q = [rows[k][c], rows[k][c + 1], rows[k + 1][c + 1], rows[k + 1][c]]
            co = [np.array(v.co) for v in q]
            order = _oriented(co, np.array([1.0, 0.0, 0.0]))
            f = bm.faces.new([q[i] for i in order])
            f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


# krawedz boczna klapy bagaznika na scianie tylnej (odczyt z widoku z tylu): skosna, nizej wezsza
LID_EDGE = [(0.562, 0.518), (0.60, 0.534), (0.64, 0.550), (0.68, 0.566), (0.72, 0.581), (0.76, 0.593), (0.80, 0.603),
            (0.84, 0.612), (0.87, 0.615), (0.90, 0.615)]


def build_rear_details():
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        rear_strip('klapa_szczelina_' + sd, [(s * y, z) for z, y in LID_EDGE], 0.0022, 'gap')
        # lampa cofania wstawiona w pomaranczowy pas, na klapie
        rear_patch('lampa_cofania_' + sd, s * 0.372, s * 0.516, 0.752, 0.807, 'white', 0.0015, rad=0.016)
    y0 = LID_EDGE[0][1]
    rear_strip('klapa_szczelina_dol', [(y, LID_EDGE[0][0]) for y in np.linspace(-y0, y0, 25)], 0.0022, 'gap',
               horizontal=True)
    # wneka tablicy: obrys i pole w kolorze nadwozia
    rear_patch('tablica_wneka_obrys', -0.275, 0.275, 0.669, 0.804, 'gap', 0.0008, rad=0.022, ny=12)
    rear_patch('tablica_wneka', -0.270, 0.270, 0.674, 0.799, 'paint', 0.0016, rad=0.018, ny=12)


def lean_angle(z, x):
    """Kat pochylenia blachy boku wzgledem pionu (rad)."""
    return math.atan((side_y(z - 0.01, x, Wh(x)) - side_y(z + 0.01, x, Wh(x))) / 0.02)


def build_details():
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        box('lusterko_' + sd, (1.605, s * 0.868, 0.953), (0.085, 0.165, 0.110), 'trim', bevel=0.028,
            rot=(0, 0, s * math.radians(-27)), seg=4)
        box('lusterko_szklo_' + sd, (1.646, s * 0.887, 0.953), (0.004, 0.132, 0.082), 'mirror',
            rot=(0, 0, s * math.radians(-27)))
        box('lusterko_stopa_' + sd, (1.535, s * 0.775, 0.935), (0.12, 0.09, 0.07), 'trim', bevel=0.014,
            rot=(0, 0, s * math.radians(-24)))
        # klamki: ciemna wneka i uchylna klapka (srodki i wymiary z rysunku)
        for nm, x, z in (('klamka_przod_', 2.294, 0.803), ('klamka_tyl_', 3.212, 0.814)):
            surface_patch(nm + 'wneka_' + sd, x, z, 0.152, 0.074, 'gap', 0.0008, s, rad=0.014)
            zh = z + 0.011
            box(nm + sd, (x - 0.004, s * (side_y(zh, x, Wh(x)) + 0.002), zh), (0.118, 0.012, 0.034), 'trim',
                bevel=0.004, rot=(s * lean_angle(zh, x), 0, 0))
        # boczny kierunkowskaz na blotniku
        ys = side_y(0.640, 1.185, Wh(1.185))
        box('kierunkowskaz_bok_' + sd, (1.185, s * (ys - 0.001), 0.640), (0.095, 0.010, 0.038), 'amber', bevel=0.004)
    # klapka wlewu paliwa po lewej stronie: szczelina dookola i klapka w kolorze nadwozia
    surface_patch('wlew_obrys', 3.670, 0.749, 0.190, 0.144, 'gap', 0.0006, -1, rad=0.018)
    surface_patch('wlew_klapka', 3.670, 0.749, 0.182, 0.136, 'paint', 0.0016, -1, rad=0.014)
    disc('wydech', (4.285, 0.30, 0.268), 0.022, 0.14, 'chrome', (0, math.pi / 2, 0))
    # znaczki bez logo
    disc('znaczek_przod', (0.062, 0.0, 0.590), 0.024, 0.008, 'chrome', (0, math.pi / 2, 0))
    for s in (1, -1):               # poprzeczka dzielaca wlot atrapy na dwa otwory
        box('atrapa_poprzeczka_' + ('P' if s > 0 else 'L'), (0.086, s * 0.1585, 0.5895), (0.012, 0.262, 0.009),
            'trim', rot=(0, 0, s * math.radians(-3.1)))
    disc('znaczek_tyl', (L - rz(0.862) + 0.003, 0.0, 0.862), 0.026, 0.008, 'chrome', (0, math.pi / 2, 0))
    for k, (yy, ang) in enumerate(((-0.30, 8), (0.22, 8))):
        box('wycieraczka_%d' % k, (1.235, yy, 0.944), (0.012, 0.44, 0.010), 'trim',
            rot=(0, math.radians(-4), math.radians(ang)))


def grid_mesh(name, rows, mat, toward):
    """Powierzchnia z siatki punktow rows[i][k]; normalne w strone punktu toward."""
    bm = bmesh.new()
    vs = [[bm.verts.new(tuple(map(float, q))) for q in r] for r in rows]
    t = np.array(toward, float)
    for i in range(len(vs) - 1):
        for k in range(len(vs[0]) - 1):
            q = [vs[i][k], vs[i][k + 1], vs[i + 1][k + 1], vs[i + 1][k]]
            co = [np.array(v.co) for v in q]
            f = bm.faces.new([q[m] for m in _oriented(co, t - sum(co) / 4)])
            f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    me.set_sharp_from_angle(angle=math.radians(42))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def tex_quad(name, cen, right, up, w, h, path):
    """Prostokat z tekstura (zegary, radio). Normalna = right x up."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    bs.inputs["Roughness"].default_value = 0.6
    bs.inputs["Specular IOR Level"].default_value = 0.15
    ti = nt.nodes.new('ShaderNodeTexImage')
    ti.image = bpy.data.images.load(os.path.abspath(path))
    nt.links.new(ti.outputs['Color'], bs.inputs['Base Color'])
    m.use_backface_culling = True
    cen, right, up = (np.array(q, float) for q in (cen, right, up))
    right /= np.linalg.norm(right)
    up /= np.linalg.norm(up)
    bm = bmesh.new()
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    f = bm.faces.new([bm.verts.new(tuple(cen + right * w * (u - .5) + up * h * (v - .5))) for u, v in uvs])
    uv = bm.loops.layers.uv.new('UVMap')
    for lp, c in zip(f.loops, uvs):
        lp[uv].uv = c
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)


def vent(name, x, y, z, w, h, yaw=0.0):
    """Kratka nawiewu: ciemna wneka i poziome lamelki."""
    r = (0, 0, math.radians(yaw))
    box(name + '_rama', (x - 0.004, y, z), (0.020, w + 0.016, h + 0.016), 'dash2', bevel=0.005, rot=r)
    box(name + '_dno', (x + 0.0075, y, z), (0.002, w, h), 'gap', rot=r)
    n = 5
    for k in range(n):
        box('%s_%d' % (name, k), (x + 0.011, y, z - h / 2 + h * (k + .5) / n), (0.012, w, 0.0035), 'dash2',
            rot=(0, math.radians(18), math.radians(yaw)))


def build_interior(tex_dir):
    """Wnetrze pogladowe: uklad wg zdjec deski P10, wymiary nie sa mierzone z rysunku."""
    DY = -0.36                                          # os kierowcy (kierownica po lewej)
    # --- deska: przekroj ciagniety w poprzek auta, przednia krawedz wzdluz szyby
    rows = []
    for y in np.linspace(-0.735, 0.735, 43):
        xf = 1.187 + 0.105 * (abs(y) / 0.735) ** 2
        hood = 1 - sstep(0.19, 0.27, abs(y - DY))       # daszek nad zegarami
        end = 0.035 * sstep(0.62, 0.735, abs(y))
        rows.append([(xf, y, 0.922 - end), (1.46, y, 0.925 - end + 0.022 * hood), (1.60, y, 0.922 - end + 0.066 * hood),
                     (1.665 + 0.012 * hood, y, 0.908 - end + 0.080 * hood), (1.690 + 0.004 * hood, y, 0.888 - end + 0.092 * hood),
                     (1.692 - 0.055 * hood, y, 0.868 - end + 0.102 * hood), (1.690 - 0.075 * hood, y, 0.80),
                     (1.688 - 0.03 * hood, y, 0.752), (1.676, y, 0.70), (1.640, y, 0.60), (1.560, y, 0.535), (1.40, y, 0.52)])
    grid_mesh('deska', [r[:8] for r in rows], 'dash', (2.6, 0, 1.6))
    grid_mesh('deska_dol', [r[7:] for r in rows], 'dash2', (2.6, 0, 0.55))
    # zegary pod daszkiem
    tilt = math.radians(14)
    tex_quad('zegary', (1.640, DY, 0.884), (0, 1, 0), (-math.sin(tilt), 0, math.cos(tilt)), 0.345, 0.115,
             os.path.join(tex_dir, 'zegary.png'))
    # schowek pasazera i kratki
    box('schowek', (1.672, 0.43, 0.665), (0.022, 0.40, 0.125), 'dash2', bevel=0.008, rot=(0, math.radians(14), 0))
    box('schowek_klamka', (1.688, 0.43, 0.708), (0.012, 0.07, 0.018), 'dash', bevel=0.004)
    vent('kratka_L', 1.694, -0.655, 0.815, 0.085, 0.070)
    vent('kratka_P', 1.694, 0.655, 0.815, 0.085, 0.070)
    box('przelaczniki_L', (1.690, -0.655, 0.735), (0.012, 0.085, 0.045), 'dash', bevel=0.004)
    # konsola srodkowa obrocona ku kierowcy
    yaw = -9.0
    ca, sa = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    CX, CY = 1.713, 0.015

    def con(d, y):                                      # punkt na plycie konsoli: d w strone kabiny, y w poprzek
        return CX + d * ca - y * sa, CY + d * sa + y * ca

    x, y = con(-0.035, 0)
    box('konsola', (x, y, 0.725), (0.100, 0.275, 0.345), 'dash', bevel=0.014, rot=(0, 0, math.radians(yaw)))
    for k, yy in enumerate((-0.064, 0.064)):
        x, y = con(0.012, yy)
        vent('kratka_S%d' % k, x, y, 0.852, 0.108, 0.058, yaw)
    x, y = con(0.0165, 0)
    tex_quad('radio', (x, y, 0.704), (-sa, ca, 0), (0, 0, 1), 0.240, 0.200, os.path.join(tex_dir, 'konsola.png'))
    # tunel, mieszek, dzwignia zmiany biegow, reczny
    box('tunel', (2.35, 0, 0.31), (1.85, 0.20, 0.20), 'dash2', bevel=0.03)
    box('tunel_przod', (1.80, 0, 0.43), (0.42, 0.21, 0.20), 'dash2', bevel=0.03, rot=(0, math.radians(9), 0))
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.062, radius2=0.016, depth=0.085, location=(1.905, 0, 0.555))
    o = bpy.context.object
    o.name = 'mieszek'
    o.data.materials.append(MATS['trim'])
    for q in o.data.polygons:
        q.use_smooth = True
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0065, depth=0.13, location=(1.915, 0, 0.635),
                                        rotation=(0, math.radians(8), 0))
    bpy.context.object.name = 'dzwignia'
    bpy.context.object.data.materials.append(MATS['trim'])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.025, location=(1.925, 0, 0.705))
    o = bpy.context.object
    o.name = 'galka'
    o.scale = (1, 1, 1.25)
    o.data.materials.append(MATS['dash'])
    for q in o.data.polygons:
        q.use_smooth = True
    box('reczny', (2.27, 0.02, 0.455), (0.24, 0.028, 0.030), 'trim', bevel=0.010, rot=(0, math.radians(8), 0))
    # sciana grodziowa i pedaly
    box('grodz', (1.30, 0, 0.52), (0.03, 1.40, 0.76), 'interior')
    for nm, yy, w in (('sprzeglo', -0.47, 0.055), ('hamulec', -0.35, 0.065), ('gaz', -0.235, 0.045)):
        box('pedal_' + nm, (1.47, yy, 0.36), (0.012, w, 0.060 if nm != 'gaz' else 0.13), 'trim', bevel=0.004,
            rot=(0, math.radians(-28), 0))
    # boczki drzwi: panel, podlokietnik, klamka, korbka
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        for nm, x0, x1 in (('przod', 1.60, 2.39), ('tyl', 2.47, 3.02)):
            xm, ln = 0.5 * (x0 + x1), x1 - x0
            box('boczek_%s_%s' % (nm, sd), (xm, s * 0.728, 0.590), (ln, 0.030, 0.545), 'door', bevel=0.010)
            box('boczek_gora_%s_%s' % (nm, sd), (xm, s * 0.722, 0.850), (ln, 0.050, 0.050), 'dash', bevel=0.014)
            box('podlokietnik_%s_%s' % (nm, sd), (xm + 0.05, s * 0.690, 0.625), (ln * 0.55, 0.060, 0.050), 'dash', bevel=0.016)
            box('klamka_wew_%s_%s' % (nm, sd), (x0 + 0.10, s * 0.708, 0.745), (0.095, 0.016, 0.045), 'trim', bevel=0.006)
            disc('korbka_os_%s_%s' % (nm, sd), (x0 + 0.17, s * 0.704, 0.540), 0.022, 0.030, 'trim', (math.pi / 2, 0, 0))
            box('korbka_%s_%s' % (nm, sd), (x0 + 0.215, s * 0.690, 0.545), (0.110, 0.010, 0.018), 'trim', bevel=0.004)
    # lusterko wewnetrzne i oslony przeciwsloneczne
    box('lusterko_wew', (1.800, 0, 1.232), (0.030, 0.235, 0.062), 'trim', bevel=0.012, rot=(0, math.radians(6), 0))
    box('lusterko_wew_szklo', (1.8165, 0, 1.230), (0.002, 0.218, 0.048), 'mirror', rot=(0, math.radians(6), 0))
    box('lusterko_wew_noga', (1.785, 0, 1.268), (0.016, 0.022, 0.05), 'trim')
    for s in (1, -1):
        box('oslona_' + ('P' if s > 0 else 'L'), (1.935, s * 0.31, 1.292), (0.15, 0.36, 0.014), 'headliner', bevel=0.006,
            rot=(0, math.radians(-13), 0))
    box('polka_tyl', (3.66, 0, 0.965), (0.40, 1.16, 0.03), 'interior', bevel=0.01)
    for s in (1, -1):
        sd = 'P' if s > 0 else 'L'
        box('fotel_siedzisko_' + sd, (2.13, s * 0.36, 0.42), (0.50, 0.50, 0.14), 'seat', bevel=0.05, seg=4)
        box('fotel_oparcie_' + sd, (2.45, s * 0.36, 0.74), (0.13, 0.48, 0.60), 'seat', bevel=0.05,
            rot=(0, math.radians(17), 0), seg=4)
        box('fotel_zaglowek_' + sd, (2.56, s * 0.36, 1.10), (0.09, 0.26, 0.17), 'seat', bevel=0.035,
            rot=(0, math.radians(12), 0), seg=4)
        box('kanapa_zaglowek_' + sd, (3.50, s * 0.36, 1.05), (0.08, 0.25, 0.13), 'seat', bevel=0.03, seg=4)
    box('kanapa_siedzisko', (3.08, 0, 0.44), (0.50, 1.26, 0.15), 'seat', bevel=0.05, seg=4)
    box('kanapa_oparcie', (3.40, 0, 0.75), (0.13, 1.26, 0.56), 'seat', bevel=0.05, rot=(0, math.radians(22), 0), seg=4)
    # --- kierownica: wieniec, trapezowa poduszka, dwa ramiona opadajace ku dolowi, manetki
    WC = np.array([1.835, DY, 0.862])
    n = np.array([math.sin(math.radians(68)), 0, math.cos(math.radians(68))])   # os kolumny, w strone kierowcy
    up = np.array([-n[2], 0, n[0]])
    rt = np.array([0.0, 1.0, 0.0])

    def W(a, b, c=0.0):
        return WC + rt * a + up * b + n * c

    bpy.ops.mesh.primitive_torus_add(major_radius=0.187, minor_radius=0.0145, major_segments=64, minor_segments=14,
                                     location=tuple(WC), rotation=(0, math.radians(68), 0))
    o = bpy.context.object
    o.name = 'kierownica'
    o.data.materials.append(MATS['trim'])
    for q in o.data.polygons:
        q.use_smooth = True
    # obrys poduszki z ramionami (polowa prawa), od gory do dolu
    prof = [(0.046, 0.055, 0.053), (0.024, 0.075, 0.120), (0.000, 0.090, 0.184), (-0.028, 0.100, 0.184),
            (-0.052, 0.104, 0.172), (-0.072, 0.100, 0.115), (-0.088, 0.070, 0.070)]
    rows = []
    for b, a_pad, a_arm in prof:
        r = []
        for a in (-a_arm, -a_pad, -0.6 * a_pad, 0, 0.6 * a_pad, a_pad, a_arm):
            r.append(W(a, b, (-0.004 if abs(a) > a_pad * 1.001 else 0.016 if abs(a) > 0.9 * a_pad else 0.030) - 0.020))
        rows.append(r)
    grid_mesh('kierownica_poduszka', rows, 'dash', WC + n * 1.0)
    disc('kierownica_znak', tuple(W(0, -0.008, 0.0105)), 0.016, 0.003, 'steel', (0, math.radians(68), 0))
    box('kolumna', tuple(WC - n * 0.13), (0.075, 0.085, 0.20), 'dash', bevel=0.018, rot=(0, math.radians(68), 0))
    for s in (1, -1):
        box('manetka_' + ('P' if s > 0 else 'L'), tuple(W(s * 0.125, 0.020, -0.052)), (0.016, 0.150, 0.018), 'trim',
            bevel=0.006, rot=(s * math.radians(9), 0, 0))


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
    for name, x, z, facing in (('tablica_przod', 0.0, 0.405, -1), ('tablica_tyl', L - rz(0.737) + 0.002, 0.737, 1)):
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
    body, xs, V, n, mfn = build_body()
    cut_arches(body)
    open_buckets(body)
    build_buckets(xs, V, n, mfn)
    for ob in list(bpy.data.objects):
        if ob.name in ('nadwozie', 'wnetrze_skorupa'):
            ob.data.set_sharp_from_angle(angle=math.radians(38))
    place_wheels()
    build_details()
    build_rear_details()
    build_interior(os.path.dirname(os.path.abspath(out_path)))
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
