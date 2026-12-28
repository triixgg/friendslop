"""Bakes client/assets/tex from scanned materials. Needs numpy and Pillow.
Usage: python3 prepare-textures.py <scans> <packs> <out>
  scans: a folder with <name>-color/-orm/-normal.webp taken from the npm package fitout-assets (Poly Haven, CC0)
  packs: package/asset of the npm package aframe-enviropacks (Poly Haven and ambientCG, CC0)
Each material becomes two files: <kind>-c.webp, colour with roughness in the alpha channel, and <kind>-n.webp, the relief."""
import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
SC, PK, OUT = sys.argv[1:4]; rng = np.random.default_rng(5); N = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
def img(p, size, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((size, size), Image.LANCZOS), dtype=np.float32) / 255
def scan(name, size=512): return lin(img(f'{SC}/{name}-color.webp', size)), img(f'{SC}/{name}-orm.webp', size)[..., 1], img(f'{SC}/{name}-normal.webp', size) * 2 - 1
def pack(stem, col, nor, rough, size): return lin(img(f'{PK}/{stem}/{col}', size)), img(f'{PK}/{stem}/{rough}', size, 'L'), img(f'{PK}/{stem}/{nor}', size) * 2 - 1
def twice(a): return np.tile(a, (2, 2) + (1,) * (a.ndim - 2))
def grey(c): return c @ np.array([.2126, .7152, .0722], dtype=np.float32)
def soft(a, r):                                                  # blur that wraps round the edges
    n = a.shape[0]; f = np.fft.fftfreq(n) * n; k = np.exp(-2 * (np.pi * r / n) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(a) * k)).astype(np.float32)
def cloud(n, r): a = soft(rng.standard_normal((n, n)), r); a -= a.min(); return a / a.max()
def rel(c): g = grey(c); return g / g.mean()
def relief(h, k):                                                # height -> normal, y up
    dx, dy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0); return unit(np.stack([-dx * k, dy * k, np.ones_like(h)], -1))
def unit(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def mix(a, b, k=1): return unit(np.stack([a[..., 0] + b[..., 0] * k, a[..., 1] + b[..., 1] * k, a[..., 2]], -1))
means = {}
def save(kind, c, r, n, metres, q=80):
    c = np.clip(c / max(1, np.percentile(c, 99.7)), 0, 1); means[kind] = [metres] + [round(float(v), 4) for v in c.reshape(-1, 3).mean(0)]
    a = np.dstack([srgb(c), np.clip(r, .04, 1)]); Image.fromarray((a * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/{kind}-c.webp', quality=q, alpha_quality=70, method=6, exact=True)
    Image.fromarray(((unit(n) * .5 + .5) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{kind}-n.webp', quality=q, method=6)

sand = pack('sandstone_cracks_2k_jpg', 'sandstone_cracks_diff_2k.jpg', 'sandstone_cracks_nor_2k.jpg', 'sandstone_cracks_rough_2k.jpg', N)
rock = pack('rock_05_2k_jpg', 'rock_05_diff_2k.jpg', 'rock_05_nor_2k.jpg', 'rock_05_rough_2k.jpg', N)
metal = pack('Metal009_2K-JPG', 'Metal009_2K_Color.jpg', 'Metal009_2K_Normal.jpg', 'Metal009_2K_Roughness.jpg', N)
stain = .82 + .36 * cloud(N, 60) * cloud(N, 14)[::-1]; S3 = lambda a: a[..., None]

c, r, n = scan('wall.brick-red'); save('brick', c, r, n, 1.3, 84)
c, r, n = scan('wall.plaster-white'); save('plaster', twice(c) * S3((.55 + .45 * rel(sand[0])) * stain), twice(r), mix(twice(n), sand[2], .7), 2.8)
c, r, n = scan('wall.concrete'); save('concrete', twice(c) * S3((.7 + .3 * rel(rock[0])) * stain), twice(r), mix(twice(n), rock[2], .35), 4.4)
c, r, n = scan('wall.plaster-white'); save('cement', twice(c) * S3((.6 + .4 * rel(rock[0])) * stain), twice(r) * .95, mix(twice(n), rock[2], .6), 3.4)
c, r, n = scan('wall.stone'); save('paving', twice(c) * S3((.72 + .28 * rel(rock[0])) * stain), twice(r), mix(mix(twice(n), twice(n), .8), sand[2], .45), 4.2)
c, r, n = scan('floor.stone'); save('cobble', twice(c) * S3((.75 + .25 * rel(sand[0])) * stain), twice(r), twice(n), 4.4)
wood = scan('floor.walnut'); c, r, n = wood; save('wood', c ** .82, r, n, 1.7, 84)
c, r, n = scan('fabric.linen'); band = np.where(np.arange(512) // 64 % 2, 1., .42)[None, :, None]; save('fabric', grey(c)[..., None] / grey(c).max() * band * np.ones(3), np.full((512, 512), .95), n, 1.6)
c, r, n = pack('forrest_ground_03_2k_jpg', 'forrest_ground_03_diff_2k.jpg', 'forrest_ground_03_nor_2k.jpg', 'forrest_ground_03_rough_2k.jpg', 512); save('soil', c, r, n, 2)

yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
def paint(base, rust, h, k, wear=.5):                            # painted steel: scratches and rust where the paint has gone
    f = cloud(N, 5) * .5 + cloud(N, 26) * .7 + rust; m = np.clip((f - .92) * 9, 0, 1) * wear; col = base[..., None] * np.ones(3) * (1 - S3(m)) + S3(m * (.55 + .5 * cloud(N, 2))) * np.array([.33, .13, .055]); return col * S3(stain), np.clip(.42 + .2 * cloud(N, 9) + m * .5, 0, 1), mix(relief(h - m * .12, k), metal[2], .25)
u = (xx / 128) % 1; ridge = np.clip((np.abs(u - .5) - .16) / .13, 0, 1); ridge = ridge * ridge * (3 - 2 * ridge); drip = soft(np.repeat(rng.random((1, N)) ** 5, N, 0).astype(np.float32), 1.5) * (yy / N) * .5
save('container', *paint(.86 - .1 * ridge + .05 * cloud(N, 3), drip + .04 * ridge, -ridge, 14), 2.4)
P = Image.new('L', (N, N), 150); d = ImageDraw.Draw(P); H = N // 2
for i in range(2):
    for j in range(2):
        d.rectangle([i * H + 3, j * H + 3, i * H + H - 4, j * H + H - 4], fill=190)
        for k in range(8):
            for x, y in [(32 + k * 64, 24), (32 + k * 64, H - 24), (24, 32 + k * 64), (H - 24, 32 + k * 64)]: d.ellipse([i * H + x - 7, j * H + y - 7, i * H + x + 7, j * H + y + 7], fill=235)
h = soft(np.asarray(P, dtype=np.float32) / 255, 1.2); seam = np.clip((.7 - h) * 6, 0, 1); save('plate', *paint(.85 - .25 * seam + .06 * cloud(N, 4), .16 * seam, h, 9, .55), 2)

# Roof: rows of barrel tiles, each its own shade, in fired clay
cols, rows = 10, 7; cx, cy = xx / N * cols, yy / N * rows; col, row = np.floor(cx).astype(int), np.floor(cy).astype(int); fx, fy = cx % 1, cy % 1; dome = np.sqrt(np.clip(1 - (np.abs(fx - .5) / .47) ** 2, 0, 1)); h = dome * .75 + fy * .3; shade = rng.uniform(.62, 1.1, (rows, cols))[row, col]; hue = rng.uniform(.86, 1.1, (rows, cols))[row, col]; dark = np.clip(dome * 1.8, .22, 1) * np.clip(fy * 6 + .45, 0, 1)
clay = np.array([.46, .17, .09]); clayc = np.stack([clay[0] * shade, clay[1] * shade * hue, clay[2] * shade * hue], -1) * S3(dark * (.65 + .35 * rel(sand[0])) * stain); save('roof', clayc, np.full((N, N), .86), mix(relief(soft(h, 1), 26), rock[2], .3), 2.6)

# Crate: scanned boards cut and nailed into a frame
wc, wr, wn = wood; wc = wc ** .8; wc = wc / grey(wc).mean() * .4
def board(w, t, along):
    k = int(rng.integers(0, 8)) * 64; x = int(rng.integers(0, 400)); src = np.tile(wc[k + 4:k + 60], (1, 4, 1)); L, B = (w, t) if along else (t, w); q = Image.fromarray((np.clip(srgb(src[:, x:x + max(260, int(L * 56 / B))]), 0, 1) * 255).astype(np.uint8)).resize((L, B), Image.LANCZOS); return q if along else q.transpose(Image.ROTATE_90)
C, Hh = Image.new('RGB', (N, N), (40, 28, 18)), Image.new('L', (N, N), 20)
def nail(img, hh, x, y, w, t, along, top, rot=0):
    b = board(w, t, along); m = Image.new('L', (w, t), 0); ImageDraw.Draw(m).rounded_rectangle([2, 2, w - 3, t - 3], 5, fill=255); lum = float(rng.uniform(.82, 1.12)); b = b.point(lambda v: min(255, int(v * lum))); z = Image.new('L', (w, t), top)
    if rot: b, m, z = [q.rotate(rot, expand=True, resample=Image.BICUBIC) for q in (b, m, z)]; x, y = 512 - b.width // 2, 512 - b.height // 2
    sh = m.filter(ImageFilter.GaussianBlur(9)).point(lambda v: v * 6 // 10); img.paste((14, 9, 6), (x + 5, y + 8), sh); img.paste(b, (x, y), m); hh.paste(z, (x, y), m)
for i in range(6): nail(C, Hh, 100 + i * 138, 80, 134, 864, False, 95)
nail(C, Hh, 0, 0, 1240, 118, True, 160, 45)
nail(C, Hh, 0, 116, 116, 792, False, 215); nail(C, Hh, 908, 116, 116, 792, False, 215); nail(C, Hh, 0, 0, N, 116, True, 225); nail(C, Hh, 0, 908, N, 116, True, 225)
for x in (30, 86, 938, 994):
    for y in (30, 86, 938, 994): ImageDraw.Draw(C).ellipse([x - 6, y - 6, x + 6, y + 6], fill=(46, 42, 40)); ImageDraw.Draw(Hh).ellipse([x - 6, y - 6, x + 6, y + 6], fill=245)
c = lin(np.asarray(C, dtype=np.float32) / 255); save('crate', c * S3(stain), np.full((N, N), .8), mix(relief(soft(np.asarray(Hh, dtype=np.float32) / 255, 1.4) + rel(c) * .012, 12), twice(wn), .25), 1)
json.dump(means, open(f'{OUT}/kinds.json', 'w')); print(json.dumps(means))
