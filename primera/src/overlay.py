"""Naklada linie rysunku wymiarowego (zielone) na rzuty ortogonalne modelu - kontrola proporcji."""
import sys
import numpy as np
from PIL import Image
BP = sys.argv[1]
bp = Image.open(BP).convert('L')
S = 211.54
def overlay(view, x0, y0, scale, tx, ty, crop, out):
    base = Image.open(f'shots/{view}_ortho.jpg').convert('RGB')
    k = S / scale
    c = bp.crop(crop)
    c = c.resize((int(c.width * k), int(c.height * k)), Image.LANCZOS)
    a = np.asarray(c, np.float32)
    mask = np.clip((150 - a) / 90, 0, 1)            # ciemne linie rysunku
    px = int(round((crop[0] - x0) * k + tx)); py = int(round((crop[1] - y0) * k + ty))
    b = np.asarray(base, np.float32).copy()
    h, w = mask.shape
    ys, xs = max(py, 0), max(px, 0)
    ye, xe = min(py + h, b.shape[0]), min(px + w, b.shape[1])
    m = mask[ys - py:ye - py, xs - px:xe - px][..., None]
    col = np.array([0, 255, 90], np.float32)
    b[ys:ye, xs:xe] = b[ys:ye, xs:xe] * (1 - m * 0.9) + col * m * 0.9
    Image.fromarray(b.astype(np.uint8)).save(out, quality=90)
overlay('side', 405, 362, 159.1, 84.6, 458, (398, 128, 1118, 372), 'shots/ov_side.jpg')
overlay('front', 237, 362, 160.6, 550, 458, (78, 128, 398, 372), 'shots/ov_front.jpg')
overlay('rear', 237, 628, 160.6, 550, 458, (78, 392, 398, 640), 'shots/ov_rear.jpg')
overlay('top', 412, 527, 159.1, 84.6, 310, (402, 372, 1118, 696), 'shots/ov_top.jpg')
print('ok')
