import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

import sys
STYLE = sys.argv[1] if len(sys.argv) > 1 else 'violet'
SRC = 'template.png'
rng = np.random.default_rng(7)
im = np.array(Image.open(SRC).convert('RGBA'))
rgb = im[:, :, :3].copy()
alpha = im[:, :, 3].copy()
H, W = rgb.shape[:2]
R, G, B = [rgb[:, :, i].astype(int) for i in range(3)]
blue = (B > R + 45) & (B > G + 20)
bright = (R > 170) & (G > 170) & (B > 170) & (np.abs(B - R) < 60)

mask = np.zeros((H, W), np.uint8)

def fit_edge(rows, x0, x1, side='first'):
    pts = []
    for y in rows:
        xs = np.where(blue[y, x0:x1])[0]
        if len(xs):
            pts.append((y, x0 + (xs[0] if side == 'first' else xs[-1])))
    ys, xs = np.array(pts).T
    a, b = np.polyfit(ys, xs, 1)
    return lambda y: a * y + b

# --- text masks ---
mask = np.zeros((H, W), np.uint8)
blue8 = blue.astype(np.uint8)
# tails: letters = non-blue blobs enclosed by blue; the tail edges are closed with a
# fitted line first, so letters touching the white corner / tail edge are enclosed too
for (x0, y0, x1, y1), scan in [((300, 20, 1000, 228), (200, 1000)), ((3100, 20, 3950, 228), (3000, 3950))]:
    rows = list(range(8, 45)) + list(range(205, 240))
    eL = fit_edge(rows, *scan, 'first'); eR = fit_edge(rows, *scan, 'last')
    bar = blue[y0:y1, x0:x1].astype(np.uint8)
    for y in range(y0, y1):
        for xx in (int(eL(y)) + 3, int(eR(y)) - (40 if x0 < 2000 else 3)):
            if x0 <= xx < x1: bar[y - y0, max(xx - x0 - 2, 0):xx - x0 + 2] = 1
    n, lab, st, _ = cv2.connectedComponentsWithStats((1 - bar).astype(np.uint8), connectivity=4)
    for i in range(1, n):
        x, y, w, h, a_ = st[i]
        touches = x == 0 or y == 0 or x + w >= x1 - x0 or y + h >= y1 - y0
        if not touches and a_ < 60000:
            mask[y0:y1, x0:x1][lab == i] = 1
    # the barrier pixels themselves (inside text rows) are repainted too
    sub = mask[y0:y1, x0:x1]
    sub[(bar == 1) & ~blue[y0:y1, x0:x1]] = 1

for yy in range(55, 210):     # left tail: the '0' that touches the tail edge
    for xx in range(745, 910):
        if ((xx - 828) / 82) ** 2 + ((yy - 133) / 76) ** 2 <= 1 and bright[yy, xx]: mask[yy, xx] = 1

def add(bbox, cond):
    x0, y0, x1, y1 = bbox
    sub = rgb[y0:y1, x0:x1].astype(int)
    mask[y0:y1, x0:x1] |= cond(sub).astype(np.uint8)

bluish = lambda s_: (s_[:, :, 2] > s_[:, :, 0] + 10) & (s_.sum(2) < 640)
add((700, 3005, 1600, 3135), bluish)
add((1290, 2912, 1735, 3048), lambda s_: (s_.sum(2) < 620) & (np.abs(s_[:, :, 2] - s_[:, :, 0]) < 20))
add((700, 3805, 1850, 3928), bluish)
# belly (inpaint)
add((1850, 2410, 3420, 2710), lambda s_: (s_[:, :, 2] > s_[:, :, 0] + 10) & (s_[:, :, 2] > s_[:, :, 1] + 6) & (s_.sum(2) < 420))
mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
bgr = cv2.inpaint(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask * 255, 9, cv2.INPAINT_TELEA)
rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)

# QR code (on unused grey) -> grey
qx0, qy0, qx1, qy1 = 1830, 1165, 2055, 1390
rgb[qy0:qy1, qx0:qx1] = np.median(rgb[qy0 - 20:qy0 - 5, qx0:qx1].reshape(-1, 3), 0)

# --- recolor blues to GeoFS Copilot violet -> blue ---
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV_FULL).astype(float)  # H 0..255
h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
hdeg = h * 360 / 256
tailz = np.zeros((H, W), bool); tailz[0:820, 0:1000] = True; tailz[0:820, 3100:] = True
sel = (hdeg > 212) & (hdeg < 258) & ((s > 115) | (tailz & (s > 30)))
sel[2790:3000, 1900:2950] = False   # cockpit glass
sel[960:1230, 2770:3410] = False    # cabin interior
sel[2300:, :] = False               # fuselage: windows stay as they are
t = np.clip((v - 90) / 150, 0, 1)            # dark -> violet, light -> blue
newdeg = 268 - t * 50
hsv[:, :, 0] = np.where(sel, newdeg * 256 / 360, h)
hsv[:, :, 1] = np.where(sel, np.clip(s * 1.1, 0, 255), s)
hsv[:, :, 2] = np.where(sel, np.clip(v * 1.12 + 8, 0, 255), v)
rgb = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB_FULL)
if STYLE == 'gold':   # nothing of the original design: all coloured paint becomes the same gloss black
    sel2 = cv2.morphologyEx(sel.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
    sel2[960:1230, 2770:3410] = False; sel2[2300:, :] = False
    hs = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV_FULL).astype(int); hd = hs[:, :, 0] * 360 / 256
    for (x0, y0, x1, y1) in [(1450, 1150, 2500, 1600), (1400, 0, 2790, 460), (600, 250, 900, 520)]:
        z = np.zeros((H, W), bool); z[y0:y1, x0:x1] = True
        sel2 |= z & (((hd > 185) & (hd < 262) & (hs[:, :, 1] > 18)) | ((hs[:, :, 2] > 70) & (hs[:, :, 1] < 70) & (rgb[:, :, 2].astype(int) > rgb[:, :, 0].astype(int) + 4)))
    sel2[0:230, 2560:2720] = False   # small detail picture at the top
    nz = rng.normal(0, 1.2, sel2.sum())
    rgb[sel2] = np.clip(np.stack([20 + nz, 21 + nz, 25 + nz], 1), 0, 255).astype(np.uint8)

# --- glossy black paint: every white/grey painted surface -> black, keep shading ---
hsv2 = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV_FULL).astype(int)
lum = rgb.astype(int).mean(2)
paint = (hsv2[:, :, 1] < 40) & (lum > 90)
for (x0, y0, x1, y1) in [(2790, 975, 3380, 1640), (3960, 140, 4096, 560),
                         (400, 2740, 1880, 2895), (80, 3988, 2600, 4096), (3700, 2740, 4096, 2900),
                         (2580, 0, 2700, 230), (3950, 0, 4096, 140)]:
    paint[y0:y1, x0:x1] = False
v = np.clip(5 + (lum - 90) * 0.11, 4, 26)
spec = np.clip((lum - 228) * 1.6, 0, 28)          # keep a bit of the original highlights = gloss
if STYLE != 'gold': paint = cv2.morphologyEx(paint.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8)) > 0
blk = np.stack([v + spec, v + spec + 1, v * 1.12 + spec + 3], 2)
rgb = np.where(paint[:, :, None], np.clip(blk, 0, 255), rgb).astype(np.uint8)

if STYLE == 'gold':   # small leftovers of the original design (nose logos, registrations)
    mk = np.zeros((H, W), np.uint8)
    for (x0, y0, x1, y1) in [(215, 3040, 345, 3085), (215, 3852, 345, 3895)]:
        sub = rgb[y0:y1, x0:x1].astype(int)
        mk[y0:y1, x0:x1] = (sub[:, :, 2] > sub[:, :, 0] + 12).astype(np.uint8)
    mk = cv2.dilate(mk, np.ones((5, 5), np.uint8)) * 255
    rgb = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mk, 5, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)
    for (x0, y0, x1, y1) in [(1410, 1392, 1565, 1438), (1410, 2127, 1565, 2168)]:
        for y in range(y0, y1):
            row = rgb[y, x0 - 60:x1 + 60].astype(int); med = np.median(row, 0)
            seg = rgb[y, x0:x1].astype(int); bad = np.abs(seg - med).sum(1) > 12
            seg[bad] = med; rgb[y, x0:x1] = seg.astype(np.uint8)

# --- text ---
img = Image.fromarray(np.dstack([rgb, alpha]), 'RGBA')
FONT = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
C1, C2 = (150, 100, 255), (70, 140, 255)

def text_layer(txt, w, h, grad=True, color=None, plane=None):
    f = ImageFont.truetype(FONT, 400)
    bb = f.getbbox(txt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    scale = min(w / tw, h / th)
    f = ImageFont.truetype(FONT, int(400 * scale))
    bb = f.getbbox(txt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).text(((w - tw) / 2 - bb[0], (h - th) / 2 - bb[1]), txt, font=f, fill=255)
    if grad == 'gold':
        yy = np.linspace(0, 1, h)[:, None]
        stops = [(0, (120, 86, 22)), (0.22, (246, 222, 128)), (0.42, (255, 246, 196)), (0.55, (196, 150, 52)),
                 (0.78, (150, 108, 30)), (0.92, (232, 196, 96)), (1, (126, 90, 24))]
        col = np.zeros((h, 1, 3))
        for (a, ca), (b, cb) in zip(stops, stops[1:]):
            k = ((yy >= a) & (yy <= b))[:, :, None]
            t = ((yy - a) / (b - a))[:, :, None]
            col = np.where(k, np.array(ca) * (1 - t) + np.array(cb) * t, col)
        sheen = (np.sin(np.linspace(0, 3.2, w)) * 18)[None, :, None]
        col = np.clip(col + sheen, 0, 255).repeat(1, 1) * np.ones((1, w, 1))
        fill = Image.fromarray(col.astype(np.uint8), 'RGB')
        # thin dark edge for a stamped-metal look
        edge = m.filter(ImageFilter.MaxFilter(5))
        lay = Image.new('RGBA', (w, h), (60, 42, 10, 0)); lay.putalpha(edge.point(lambda v: int(v * 0.9)))
        top = fill.convert('RGBA'); top.putalpha(m)
        lay.alpha_composite(top)
        return lay
    if grad:
        g = np.linspace(0, 1, w)[None, :, None]
        col = (np.array(C1) * (1 - g) + np.array(C2) * g).repeat(h, 0).astype(np.uint8)
        fill = Image.fromarray(col, 'RGB')
    else:
        fill = Image.new('RGB', (w, h), color)
    lay = fill.convert('RGBA'); lay.putalpha(m)
    return lay

def place(lay, x, y, flip=None):
    if flip == 'v': lay = lay.transpose(Image.FLIP_TOP_BOTTOM)
    if flip == 'h': lay = lay.transpose(Image.FLIP_LEFT_RIGHT)
    if flip == 'r': lay = lay.transpose(Image.ROTATE_180)
    img.alpha_composite(lay, (x, y))

G = 'gold' if STYLE == 'gold' else True
TC = None if STYLE == 'gold' else (255, 255, 255)
place(text_layer('GeoFS Copilot', 860, 100, G), 720, 3022, 'v')        # side 1
place(text_layer('GeoFS Copilot', 860, 100, G), 720 + 140, 3818, 'h')  # side 2 (mirrored)
place(text_layer('GeoFS Copilot', 1450, 210, G), 1900, 2455, 'v')      # belly
place(text_layer('GeoFS', 380, 110, G if STYLE == 'gold' else False, TC), 430, 80)          # left tail
place(text_layer('GeoFS', 400, 115, G if STYLE == 'gold' else False, TC), 3260, 80, 'r')    # right tail
img.convert('RGB').save(f'livery-{STYLE}.jpg', quality=92)
img.save('preview_full.png')
img.convert('RGB').resize((1024, 1024)).save('preview.png')
Image.fromarray(mask*255).resize((1024, 1024)).save('mask.png')
