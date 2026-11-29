"""GeoFS Copilot livery for the Boeing 737-700 (GeoFS aircraft id 4, texture "texture_").
Lime fuselage, white pinstripe, dark-green belly / tail / winglets, nothing of the original design."""
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

S = 4096 / 1932                     # coordinates below noted on the 1932-px preview
sc = lambda *v: [int(round(x * S)) for x in v]
rng = np.random.default_rng(3)
img = np.array(Image.open('template.png').convert('RGB')).astype(np.float32)
H, W = img.shape[:2]
R, G, B = img[:, :, 0], img[:, :, 1], img[:, :, 2]
lum = img.mean(2)
mx = img.max(2)
out = img.copy()

LIME = np.array([124, 203, 26], np.float32)
DG = np.array([15, 61, 36], np.float32)
WHITE = np.array([238, 240, 234], np.float32)
klm_blue = (B > R + 60) & (B > 150)

# ---------------- fuselage band (rows 0..1177) ----------------
C = 588                                   # crown centre (symmetric band)
y = np.arange(H)[:, None].repeat(W, 1)
d = np.abs(y - C)
band = y < 1178
col = np.zeros_like(img)
col[(d < 329)] = LIME
col[(d >= 329) & (d < 352)] = WHITE          # where the dark stripe was
col[(d >= 352)] = DG
noise = rng.normal(0, 1.4, (H, W, 1)).astype(np.float32)
fill = np.clip(col + noise, 0, 255)
keep = band & (mx < 92) & ~((d >= 326) & (d < 355))   # windows, cockpit-window marks, sensors
paintm = band & ~keep
out[paintm] = fill[paintm]
# doors: keep their outlines (luminance relative to the surrounding paint)
for (x0, y0, x1, y1) in [(225, 360, 270, 452), (765, 365, 800, 437), (1373, 362, 1412, 445),
                         (225, 100, 270, 195), (765, 118, 800, 190), (1373, 108, 1412, 192)]:
    X0, Y0, X1, Y1 = sc(x0, y0, x1, y1)
    sub = img[Y0:Y1, X0:X1]; l = sub.mean(2)
    around = np.concatenate([img[Y0:Y1, X0 - 160:X0 - 5], img[Y0:Y1, X1 + 5:X1 + 160]], 1)
    al = np.where(around.max(2) >= 92, around.mean(2), np.nan)
    ref = np.nanmedian(al, 1)[:, None]                                       # paint colour of the same rows
    ratio = np.clip(l / np.maximum(ref, 1), 0.4, 2.5)[:, :, None]
    ratio = np.clip(1 - np.abs(ratio - 1) * 0.55, 0.55, 1.0)            # outlines -> darker lines
    o = np.clip(fill[Y0:Y1, X0:X1] * ratio, 0, 255)
    k = keep[Y0:Y1, X0:X1]
    out[Y0:Y1, X0:X1] = np.where(k[:, :, None], img[Y0:Y1, X0:X1], o)

# ---------------- pieces repainted dark green, shading kept ----------------
def repaint(box, color, paint_cond):
    X0, Y0, X1, Y1 = sc(*box)
    sub = img[Y0:Y1, X0:X1]; l = sub.mean(2)
    pm = paint_cond(sub, l)
    logo = klm_blue[Y0:Y1, X0:X1] | ((sub[:, :, 0] > 150) & (sub[:, :, 1] < 90))      # KLM blue, red lines
    logo = cv2.dilate(logo.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    med = np.median(l[pm & ~logo]) if (pm & ~logo).any() else 200
    l2 = np.where(logo, med, l)
    ratio = np.clip(l2 / med, 0.5, 1.25)[:, :, None]
    o = np.clip(color * ratio + rng.normal(0, 1.2, ratio.shape), 0, 255)
    m = (pm | logo)[:, :, None]
    out[Y0:Y1, X0:X1] = np.where(m, o, out[Y0:Y1, X0:X1])

white_paint = lambda sub, l: (l > 120) & ((sub.max(2) - sub.min(2)) < 45)
repaint((0, 1425, 395, 1932), DG, white_paint)          # vertical tail (both sides)
repaint((1015, 875, 1345, 1062), DG, white_paint)       # winglets
repaint((0, 1105, 482, 1370), DG, white_paint)          # belly panel
repaint((1212, 557, 1905, 748), DG, white_paint)        # tail cone

# ---------------- titles ----------------
pim = Image.fromarray(out.astype(np.uint8), 'RGB').convert('RGBA')
FONT = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'

def text_img(txt, w, h, color):
    f = ImageFont.truetype(FONT, 400); bb = f.getbbox(txt)
    k = min(w / (bb[2] - bb[0]), h / (bb[3] - bb[1]))
    f = ImageFont.truetype(FONT, max(8, int(400 * k))); bb = f.getbbox(txt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).text(((w - tw) / 2 - bb[0], (h - th) / 2 - bb[1]), txt, font=f, fill=255)
    lay = Image.new('RGBA', (w, h), tuple(int(c) for c in color) + (255,)); lay.putalpha(m)
    return lay

TR = {'id': lambda i: i, 'v': lambda i: i.transpose(Image.FLIP_TOP_BOTTOM),
      'r180': lambda i: i.transpose(Image.ROTATE_180),
      'r90': lambda i: i.transpose(Image.ROTATE_90), 'r90h': lambda i: i.transpose(Image.ROTATE_90).transpose(Image.FLIP_LEFT_RIGHT)}

def place(txt, cx, cy, w, h, color, tr):
    lay = TR[tr](text_img(txt, w, h, color))
    pim.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

# fuselage: lower half reads normally, upper half is the same text turned 180° (checked in the sim)
fx, fy = 2330, 735
place('GeoFS Copilot', fx, fy, 1000, 110, DG, 'id')
place('GeoFS Copilot', fx, 2 * C - fy, 1000, 110, DG, 'r180')
# tail (same transforms as the original logos there)
place('GeoFS', 524, 3356, 420, 150, LIME, 'r90')
place('GeoFS', 311, 3770, 420, 150, LIME, 'r90h')
# winglets
place('GeoFS', 2355, 2027, 190, 70, LIME, 'id')
place('GeoFS', 2631, 2050, 190, 70, LIME, 'v')

pim = pim.convert('RGB')
pim.save('livery-737-lime.jpg', quality=92)
pim.resize((1024, 1024)).save('preview.png')
