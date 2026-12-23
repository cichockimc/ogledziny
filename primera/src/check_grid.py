"""Kontrola siatki przed budowa: kolejnosc poziomow w stacji i brak krzyzowania sie stacji."""
import sys
sys.path.insert(0, 'gen')
import numpy as np
import build as B

xs = B.build_stations()
V = np.array([B.station(x) for x in xs])
N, M, _ = V.shape
print('stacje', N, 'poziomy', M)
bad = 0
# 1) wysokosci poziomow 5..J_RAIL nie maleja
for i, x in enumerate(xs):
    z = V[i, 5:B.J_RAIL + 1, 2]
    d = np.diff(z)
    if d.min() < -1e-6:
        j = int(np.argmin(d)) + 5
        print(f'  z maleje: stacja {x:.3f} poziom {j}->{j+1}: {V[i, j, 2]:.4f} -> {V[i, j+1, 2]:.4f}')
        bad += 1
# 2) stacje nie krzyzuja sie (x rosnie wzdluz kazdego poziomu), poza czolem i tylem gdzie y -> 0
for j in range(4, M):
    dx = np.diff(V[:, j, 0])
    for i in np.where(dx < -1e-6)[0]:
        if 0.0 <= xs[i] < 4.41:
            print(f'  krzyzowanie: poziom {j} stacje {xs[i]:.3f}/{xs[i+1]:.3f} dx={dx[i]*1000:.1f} mm')
            bad += 1
print('bledy:', bad)
# 3) tabela kontrolna
for x in (1.0, 1.30, 1.40, 1.52, 1.74, 2.05, 2.428, 2.80, 3.078 - .012, 3.23, 3.285, 3.382, 3.50, 3.60, 3.71, 3.90, 4.10):
    i = int(np.argmin(np.abs(np.array(xs) - x)))
    bt = V[i, B.J_BT]
    gt = V[i, B.J_BT + 5]
    rl = V[i, B.J_RAIL]
    print(f'x0={xs[i]:.3f}  bt(x={bt[0]:.3f} y={bt[1]:.3f} z={bt[2]:.3f})  gora szyby(x={gt[0]:.3f} z={gt[2]:.3f})  '
          f'szyna(x={rl[0]:.3f} y={rl[1]:.3f} z={rl[2]:.3f})  srodek(x={V[i,-1,0]:.3f} z={V[i,-1,2]:.3f})')
