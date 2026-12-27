"""Paints the eight folder icons and their ribbons. Needs numpy, scipy and Pillow.

    python3 scripts/make-prints.py [name ...]

Every print is a height field plus a colour field lit from the upper left, so leather has grain
and fur has direction. Nothing here is a photograph, so there is nothing to license.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'prints'
W, H = 960, 780          # drawn at twice the saved size
RW, RH = 1500, 375      # ribbon


def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def mix(a, b, t): return a + (b - a) * np.clip(t, 0, 1)[..., None]
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, h, w, s, sy=None):
    n = gaussian_filter(rng.standard_normal((h, w)), (sy or s, s), mode='wrap')
    return n / (n.std() + 1e-9)


def soft(rng, h, w, s):
    """Wide noise, made small and enlarged."""
    k = max(1, int(s / 4))
    n = gaussian_filter(rng.standard_normal((h // k + 6, w // k + 6)), s / k)
    n = zoom(n, k, order=1)[:h, :w]
    return n / (n.std() + 1e-9)


def fbm(rng, h, w, s, octaves=4):
    out = np.zeros((h, w))
    for i in range(octaves):
        out += soft(rng, h, w, max(1.5, s / 2 ** i)) * 0.5 ** i
    return out / out.std()


def sites(rng, h, w, r, jitter=0.0):
    """Evenly spread random points, a little beyond the edges."""
    pts, cell = [], r
    xs = np.arange(-2 * cell, w + 2 * cell, cell)
    ys = np.arange(-2 * cell, h + 2 * cell, cell * 0.87)
    for j, y in enumerate(ys):
        for x in xs:
            pts.append((x + (cell / 2 if j % 2 else 0), y))
    p = np.array(pts) + rng.normal(0, r * (0.17 + jitter), (len(pts), 2))
    return p


def near(p, x, y, k=2):
    d, i = cKDTree(p).query(np.stack([x.ravel(), y.ravel()], 1), k=k, workers=-1)
    return d.reshape(*x.shape, k), i.reshape(*x.shape, k)


def grid(h, w): return np.meshgrid(np.arange(w, dtype=float), np.arange(h, dtype=float))


def fur(rng, h, w, angle=0.35, length=13):
    """Fine hairs lying in one direction with a slow sway."""
    pad = 120
    n = gaussian_filter(rng.standard_normal((h + 2 * pad, w + 2 * pad)), (0.75, length))
    x, y = grid(h, w)
    a = angle + 0.12 * soft(rng, h, w, 130)
    cx, cy = x - w / 2, y - h / 2
    u = np.cos(a) * cx + np.sin(a) * cy
    v = -np.sin(a) * cx + np.cos(a) * cy
    out = map_coordinates(n, [np.clip(v + h / 2 + pad, 0, h + 2 * pad - 1), np.clip(u + w / 2 + pad, 0, w + 2 * pad - 1)], order=1)
    return out / out.std()


def light(col, height, depth, gloss=0.0, tight=24, warm='#FFF4E2'):
    gy, gx = np.gradient(height * depth)
    nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    nx, ny = -gx * nz, -gy * nz
    l = np.array([-0.42, -0.62, 0.66]); l /= np.linalg.norm(l)
    diff = np.clip(nx * l[0] + ny * l[1] + nz * l[2], 0, 1) / l[2]
    hv = l + np.array([0, 0, 1]); hv /= np.linalg.norm(hv)
    spec = np.clip(nx * hv[0] + ny * hv[1] + nz * hv[2], 0, 1) ** tight
    out = col * (0.34 + 0.66 * diff)[..., None] + rgb(warm) * (spec * gloss)[..., None]
    return np.clip(out, 0, 1)


# ---------- the prints ----------

def rosettes(rng, h, w, r, base, tan, dark, gap=0.35, thick=0.2, fill=0.8, edge=0.05, small=True):
    x, y = grid(h, w)
    wx = x + soft(rng, h, w, r * 0.16) * r * 0.035 + soft(rng, h, w, r * 0.5) * r * 0.05
    wy = y + soft(rng, h, w, r * 0.16) * r * 0.035 + soft(rng, h, w, r * 0.5) * r * 0.05
    p = sites(rng, h, w, r, 0.02)
    n = len(p)
    d, i = near(p, wx, wy, 3)
    own = i[..., 0]
    dx, dy = wx - p[own, 0], wy - p[own, 1]
    turn = rng.uniform(-0.5, 0.5, n)[own]
    stretch = rng.uniform(1.05, 1.32, n)[own]
    ex = (np.cos(turn) * dx + np.sin(turn) * dy) / stretch
    ey = (-np.sin(turn) * dx + np.cos(turn) * dy)
    size = rng.uniform(0.31, 0.39, n)[own] * r
    q = np.hypot(ex, ey) / size
    ang = np.arctan2(ey, ex)
    # Each ring is broken into two to four petals.
    k = rng.integers(2, 5, n)[own]
    ph = rng.uniform(0, 6.3, n)[own]
    petal = np.cos(k * ang + ph) + 0.45 * np.cos((k + 1) * ang + ph * 2.1) + 0.12 * soft(rng, h, w, r * 0.12)
    width = thick * (0.55 + 0.42 * np.clip(petal - gap + 0.7, 0, 1.6))
    ring = step(edge, -edge, np.abs(q - 0.85) - width) * step(gap - 1.05, gap - 0.75, petal)
    col = np.broadcast_to(base, (h, w, 3)).copy() if base.ndim == 1 else base.copy()
    col = mix(col, tan, step(1.0, 0.45, q) * fill)
    ink = ring
    if small:
        # Little solid marks fill the gaps between rosettes.
        q2 = sites(rng, h, w, r * 0.5, 0.02)
        d2, i2 = near(q2, wx, wy, 1)
        rad = rng.uniform(0.045, 0.085, len(q2))[i2[..., 0]] * r
        spot = step(1.5, -1.5, d2[..., 0] - rad) * step(1.3, 1.42, q)
        ink = np.maximum(ink, spot)
    return mix(col, dark, ink), ink


def furry(rng, col, ink, strength=0.034, depth=0.2, angle=0.35):
    h, w = ink.shape
    f = fur(rng, h, w, angle, 8)
    col = col * (1 + strength * f + 0.035 * fbm(rng, h, w, 150, 2))[..., None]
    return light(np.clip(col, 0, 1), f * 0.5 + 0.8 * gaussian_filter(ink, 3), depth)


def leopard(rng, h, w):
    base = mix(np.broadcast_to(rgb('#DDBB8C'), (h, w, 3)), rgb('#C99A62'), 0.5 + 0.35 * soft(rng, h, w, 170))
    col, ink = rosettes(rng, h, w, 118, base, rgb('#B27A42'), rgb('#231610'), gap=0.3, thick=0.25)
    return furry(rng, col, ink)


def snow(rng, h, w):
    base = mix(np.broadcast_to(rgb('#EFEAE2'), (h, w, 3)), rgb('#D8D0C5'), 0.45 + 0.35 * soft(rng, h, w, 150))
    col, ink = rosettes(rng, h, w, 138, base, rgb('#BDB3A8'), rgb('#37312E'), gap=0.35, thick=0.19, fill=0.7, edge=0.08)
    return furry(rng, col, ink, 0.028, 0.17, -0.3)


def cheetah(rng, h, w):
    base = mix(np.broadcast_to(rgb('#E9D6B4'), (h, w, 3)), rgb('#D3B586'), 0.45 + 0.35 * soft(rng, h, w, 160))
    x, y = grid(h, w)
    wx = x + soft(rng, h, w, 9) * 3.6
    wy = y + soft(rng, h, w, 9) * 3.6
    p = sites(rng, h, w, 47, 0.03)
    d, i = near(p, wx, wy, 1)
    r = rng.uniform(9, 16.5, len(p))[i[..., 0]]
    ink = step(2.2, -2.2, d[..., 0] - r)
    return furry(rng, mix(base, rgb('#3A2619'), ink * 0.94), ink, 0.03, 0.18, 0.2)


def zebra(rng, h, w):
    # Stripes grow by local attraction and wider repulsion, which is how they branch in life.
    k = 3
    hh, ww = h // k + 40, w // k + 40
    x, y = grid(hh, ww)
    phase = (x * 0.93 + 0.36 * y) / 15.5 + 0.62 * soft(rng, hh, ww, 42) + 0.2 * np.sin(y / 46)
    u = np.sin(phase) + 0.45 * noise(rng, hh, ww, 4)
    for _ in range(26):
        a = gaussian_filter(u, (5.4, 2.0)) - 1.0 * gaussian_filter(u, (8.4, 5.2))
        u = np.tanh(7 * a)
    u = zoom(gaussian_filter(u, 0.9), k, order=3)[20:20 + h, 20:20 + w]
    ink = step(-0.16, 0.16, u + 0.05 + 0.05 * noise(rng, h, w, 3))
    base = mix(np.broadcast_to(rgb('#F3ECE0'), (h, w, 3)), rgb('#E3D6C3'), 0.4 + 0.35 * soft(rng, h, w, 140))
    return furry(rng, mix(base, rgb('#231B18'), ink), ink, 0.026, 0.16, 0.12)


def tortoise(rng, h, w):
    a = fbm(rng, h, w, 44, 4) + 0.35 * soft(rng, h, w, 120)
    b = fbm(rng, h, w, 30, 3)
    fine = fbm(rng, h, w, 9, 2)
    col = mix(np.broadcast_to(rgb('#B9783A'), (h, w, 3)), rgb('#8E4C20'), 0.5 + 0.4 * b)
    col = mix(col, rgb('#D9A25C'), step(0.55, 1.5, -a + 0.2 * b) * 0.75)
    col = mix(col, rgb('#5C2B14'), step(-0.12, 0.22, a + 0.1 * fine))
    col = mix(col, rgb('#2A150D'), step(0.2, 0.5, a + 0.1 * fine))
    # Specks of dark pigment scattered through the amber.
    col = mix(col, rgb('#4A2211'), step(1.5, 2.1, b + 0.25 * fine) * 0.7)
    sheen = step(0.4, 2.2, soft(rng, h, w, 150))
    return np.clip(light(col, soft(rng, h, w, 70), 1.1, 0.07, 26) + 0.05 * sheen[..., None], 0, 1)


def scales(rng, h, w, cx, rows, gloss_col, col_a, col_b, depth, gloss):
    """Reptile plates: broad and squared down the middle, rounder toward the sides."""
    pts = []
    y = -80.0
    j = 0
    while y < h + 80:
        rowh = rows * rng.uniform(0.86, 1.14)
        for side in (-1, 1):
            xx = (rows * 0.62) if side > 0 else -(rows * 0.62)
            x0 = 0.0
            wid = rows * 1.45
            pos = side * wid * 0.5
            while abs(pos) < max(cx, w - cx) + 160:
                pts.append((cx + pos + rng.normal(0, 3.5) + (rows * 0.33 if j % 2 else -rows * 0.1), y + rng.normal(0, 3.5) + abs(pos) * 0.05))
                wid = max(rows * 0.72, wid * 0.93)
                pos += side * wid
        y += rowh * 0.92
        j += 1
    p = np.array(pts)
    X, Y = grid(h, w)
    wx = X + soft(rng, h, w, 14) * 3.2
    wy = Y + soft(rng, h, w, 14) * 3.2
    d, i = near(p * [1, 1.28], wx, wy * 1.28, 2)
    # Distance to the seam between two plates.
    a, b = p[i[..., 0]] * [1, 1.28], p[i[..., 1]] * [1, 1.28]
    seam = (d[..., 1] ** 2 - d[..., 0] ** 2) / (2 * np.linalg.norm(a - b, axis=-1) + 1e-6)
    dome = 1 - np.exp(-np.clip(seam, 0, None) / 7.5)
    wrinkles = noise(rng, h, w, 9, 1.8) * 0.05 + noise(rng, h, w, 2.0) * 0.025
    tone = rng.uniform(-1, 1, len(p))[i[..., 0]]
    col = mix(np.broadcast_to(col_a, (h, w, 3)), col_b, 0.42 + 0.2 * tone + 0.22 * soft(rng, h, w, 120))
    col = col * (0.42 + 0.58 * step(0, 9, seam))[..., None]
    return light(col, gaussian_filter(dome, 1.3) + wrinkles, depth, gloss, 20, gloss_col)


def croc(rng, h, w):
    return scales(rng, h, w, w * 0.5, 62, '#F2C9C2', rgb('#6B222D'), rgb('#43111A'), 9, 0.12)


def pebble(rng, h, w):
    p = sites(rng, h, w, 17.5, 0.07)
    x, y = grid(h, w)
    wx, wy = x + soft(rng, h, w, 6) * 1.6, y + soft(rng, h, w, 6) * 1.6
    d, i = near(p, wx, wy, 2)
    seam = d[..., 1] - d[..., 0]
    dome = 1 - np.exp(-seam / 4.2)
    lift = rng.uniform(0.7, 1.15, len(p))[i[..., 0]]
    col = mix(np.broadcast_to(rgb('#423D3A'), (h, w, 3)), rgb('#2A2624'), 0.5 + 0.3 * soft(rng, h, w, 150))
    col = col * (0.6 + 0.4 * step(0, 6, seam))[..., None]
    return light(col, gaussian_filter(dome * lift, 1.1), 4.6, 0.15, 16, '#F3E9DD')


def ostrich(rng, h, w):
    p = sites(rng, h, w, 66, 0.045)
    x, y = grid(h, w)
    d, i = near(p, x, y, 1)
    d = d[..., 0]
    r = rng.uniform(9.5, 13.5, len(p))[i[..., 0]]
    bump = np.exp(-(d / r) ** 2 * 1.1)
    pit = np.exp(-((d) / (r * 0.27)) ** 2)
    crease = -np.abs(fbm(rng, h, w, 15, 3)) * 0.0 + noise(rng, h, w, 2.4) * 0.035 + np.minimum(0, np.abs(fbm(rng, h, w, 22, 3)) - 0.28) * 0.32
    col = mix(np.broadcast_to(rgb('#D3A97F'), (h, w, 3)), rgb('#B98458'), 0.45 + 0.3 * soft(rng, h, w, 140))
    col = mix(col, rgb('#8F5C38'), np.clip(bump * 0.55, 0, 1))
    col = mix(col, rgb('#4E2D1A'), pit * 0.85)
    return light(col, bump * 1.0 - pit * 0.7 + crease, 6.5, 0.08, 18)


def giraffe(rng, h, w):
    """Russet patches with soft, uneven edges, on a net of cream."""
    x, y = grid(h, w)
    x, y = x + soft(rng, h, w, 20) * 5, y + soft(rng, h, w, 20) * 5
    p = sites(rng, h, w, 104, 0.05)
    d, i = near(p, x, y, 2)
    gap = (d[..., 1] - d[..., 0]) / 2 + noise(rng, h, w, 3) * 0.5
    shade_of = rng.uniform(0, 1, len(p))[i[..., 0]]
    inside = step(4.5, 9.5, gap)
    patch = mix(np.broadcast_to(rgb('#A9674A'), (h, w, 3)), rgb('#7E4231'), 0.25 + 0.5 * shade_of)
    patch = mix(patch, rgb('#5F2C22'), step(10, 42, gap) * 0.55 + 0.08 * fbm(rng, h, w, 16, 3))
    net = mix(np.broadcast_to(rgb('#EFE1CC'), (h, w, 3)), rgb('#DCC5A5'), 0.4 + 0.3 * soft(rng, h, w, 60))
    return furry(rng, net * (1 - inside[..., None]) + patch * inside[..., None], inside)


PRINTS = {'leopard': leopard, 'snow': snow, 'croc': croc, 'zebra': zebra, 'tortoise': tortoise, 'cheetah': cheetah, 'pebble': pebble, 'ostrich': ostrich, 'giraffe': giraffe}


# ---------- the folder ----------

def mask(draw):
    im = Image.new('L', (W * 2, H * 2), 0)
    draw(ImageDraw.Draw(im))
    return np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255


L, R, TOP, FRONT, BOT = 70, W - 70, 62, 168, H - 98


def back(d):
    s = 2
    d.rounded_rectangle([L * s, (TOP + 52) * s, R * s, (BOT - 20) * s], 34 * s, fill=255)
    # The tab: rounded shoulder on the left, one long eased slope on the right.
    t = np.linspace(0, 1, 60)
    e = t * t * t * (t * (6 * t - 15) + 10)
    x0, x1 = L + 292, L + 392
    pts = [(L, TOP + 120), (L, TOP + 34)]
    a = np.linspace(np.pi, 1.5 * np.pi, 24)
    pts += [(L + 34 + 34 * np.cos(q), TOP + 34 + 34 * np.sin(q)) for q in a]
    pts += [(x0 + (x1 - x0) * q, TOP + 53 * v) for q, v in zip(t, e)]
    pts += [(x1, TOP + 120)]
    d.polygon([(px * s, py * s) for px, py in pts], fill=255)


def front(d): d.rounded_rectangle([L * 2, FRONT * 2, R * 2, BOT * 2], 38 * 2, fill=255)
def paper(d): d.rounded_rectangle([(L + 26) * 2, (FRONT - 30) * 2, (R - 26) * 2, (BOT - 60) * 2], 16 * 2, fill=255)


def over(dst, col, a):
    """Lays colour with coverage a over a premultiplied canvas."""
    a = a[..., None]
    dst[..., :3] = col * a + dst[..., :3] * (1 - a)
    dst[..., 3:] = a + dst[..., 3:] * (1 - a)


def shade(m, y0, y1, top, bottom):
    y = np.linspace(0, 1, H)[:, None] * H
    t = np.clip((y - y0) / (y1 - y0), 0, 1)
    return np.broadcast_to(top + (bottom - top) * t, (H, W))


def edge_light(m, dy, blur):
    """Bright where the top lip catches light, dark where the lower lip turns away."""
    s = gaussian_filter(m, blur)
    lip = np.clip(m - np.roll(s, dy, 0), 0, 1) * m
    low = np.clip(m - np.roll(s, -dy, 0), 0, 1) * m
    return lip, low


def folder(tex, full=False):
    cv = np.zeros((H, W, 4))
    mb, mf, mp = mask(back), mask(front), mask(paper)
    whole = np.maximum(mb, mf)
    amb = gaussian_filter(np.roll(whole, 22, 0), 26) * 0.17 + gaussian_filter(np.roll(whole, 6, 0), 6) * 0.13
    over(cv, np.broadcast_to(rgb('#1E1916'), (H, W, 3)), np.clip(amb, 0, 1))
    lip, low = edge_light(mb, 3, 3)
    b = tex[::-1, ::-1] * shade(mb, TOP, FRONT, 0.92, 0.66)[..., None]
    b = np.clip(b + lip[..., None] * 0.22, 0, 1)
    over(cv, b, mb)
    pg = np.broadcast_to(rgb('#FBF7F0'), (H, W, 3)) * shade(mp, FRONT - 32, FRONT + 4, 1.0, 0.86)[..., None]
    over(cv, np.broadcast_to(rgb('#1E1916'), (H, W, 3)), gaussian_filter(mp, 5) * mb * 0.35 * (1 - mp))
    over(cv, pg, mp)
    cast = gaussian_filter(np.roll(mf, -5, 0), 7) * whole * 0.42
    over(cv, np.broadcast_to(rgb('#1E1916'), (H, W, 3)), cast * (1 - mf))
    lip, low = edge_light(mf, 3, 2.6)
    wide, lowwide = edge_light(mf, 10, 14)
    f = tex * shade(mf, FRONT, BOT, 1.05, 0.9)[..., None]
    f = f * (1 - 0.28 * lowwide - 0.22 * low)[..., None] + (0.26 * lip + 0.07 * wide)[..., None]
    over(cv, np.clip(f, 0, 1), mf)
    rgbv = np.where(cv[..., 3:] > 1e-4, cv[..., :3] / np.maximum(cv[..., 3:], 1e-4), 0)
    im = Image.fromarray((np.dstack([np.clip(rgbv, 0, 1), cv[..., 3]]) * 255 + 0.5).astype('uint8'), 'RGBA')
    if full:
        return im
    return im.convert('RGBa').resize((W // 2, H // 2), Image.LANCZOS).convert('RGBA')


def icons(im):
    """The leopard folder on ivory: app icon, Android layer, splash and favicon."""
    im = im.crop(im.getbbox())
    for name, size, share, ground in [('icon', 1024, 0.72, '#F7F3EE'), ('android-icon-foreground', 1024, 0.5, None), ('splash-icon', 1024, 0.96, None), ('favicon', 64, 0.94, None)]:
        w = int(size * share)
        h = w * im.height // im.width
        page = Image.new('RGBA', (size, size), ground or (0, 0, 0, 0))
        page.alpha_composite(im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA'), ((size - w) // 2, (size - h) // 2))
        (page.convert('RGB') if ground else page).save(OUT.parent / f'{name}.png')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for k, name in enumerate(PRINTS):
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        make = PRINTS[name]
        tex = make(np.random.default_rng(2027 + k), H, W)
        folder(tex).save(OUT / f'{name}.png')
        if name == 'leopard':
            icons(folder(tex, full=True))
        strip = make(np.random.default_rng(4000 + k), 700, RW)[160:160 + RH]
        Image.fromarray((strip * 255).astype('uint8')).resize((RW * 4 // 5, RH * 4 // 5), Image.LANCZOS).save(OUT / f'{name}-ribbon.jpg', quality=84)
        print(name)
