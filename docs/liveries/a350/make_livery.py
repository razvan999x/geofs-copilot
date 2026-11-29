import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

SRC = 'template.png'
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
paint = cv2.morphologyEx(paint.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8)) > 0
blk = np.stack([v + spec, v + spec + 1, v * 1.12 + spec + 3], 2)
rgb = np.where(paint[:, :, None], np.clip(blk, 0, 255), rgb).astype(np.uint8)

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

place(text_layer('GeoFS Copilot', 860, 100), 720, 3022, 'v')        # side 1
place(text_layer('GeoFS Copilot', 860, 100), 720 + 140, 3818, 'h')  # side 2 (mirrored)
place(text_layer('GeoFS Copilot', 1450, 210), 1900, 2455, 'v')      # belly
place(text_layer('GeoFS', 380, 110, False, (255, 255, 255)), 430, 80)          # left tail
place(text_layer('GeoFS', 400, 115, False, (255, 255, 255)), 3260, 80, 'r')    # right tail

img.convert('RGB').save('geofs-copilot-a320.jpg', quality=92)
img.save('preview_full.png')
img.convert('RGB').resize((1024, 1024)).save('preview.png')
Image.fromarray(mask*255).resize((1024, 1024)).save('mask.png')
