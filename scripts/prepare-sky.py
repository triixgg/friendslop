"""Bakes client/assets/tex/clouds.webp: fair-weather clouds, lit by a sun in the middle of the picture, 48 degrees up.
Across is the way round (360 degrees), up is height above the horizon, squeezed so the horizon gets more pixels.
Red: sunlight that reaches the cloud. Green: light from the sky. Blue: unused. Alpha: how solid the cloud is.
Usage: python3 scripts/prepare-sky.py <out folder>   (needs numpy, scipy and pillow; takes a minute or two)"""
import sys, numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates, zoom
from scipy.spatial import cKDTree
from PIL import Image
rng = np.random.default_rng(11)
NX, NY, SIZE, BASE, THICK = 512, 88, 12000., 1250., 2100.            # the cloud layer, in metres; it repeats every SIZE

def worley(cells, cy, nx=NX, ny=NY):
    p = (np.stack(np.meshgrid(np.arange(cells), np.arange(cy), np.arange(cells), indexing='ij'), -1).reshape(-1, 3) + rng.random((cells * cells * cy, 3))) / [cells, cells, cells]
    t = cKDTree(np.mod(p, [1, 9, 1]), boxsize=[1, 9, 1]); g = np.stack(np.meshgrid(np.arange(nx) / nx, np.arange(ny) / ny * cy / cells, np.arange(nx) / nx, indexing='ij'), -1).reshape(-1, 3)
    return 1 - np.clip(t.query(g, workers=-1)[0].reshape(nx, ny, nx) * cells / .9, 0, 1).astype(np.float32)
def smooth2(n, falloff, seed):                                        # tiling noise with a chosen roughness
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)); k[0, 0] = 1e9
    v = np.fft.ifft2(f * np.where(k < 3, .35, 1) / k ** falloff).real; return ((v - v.mean()) / v.std()).astype(np.float32)
ratio = THICK / SIZE
def layer(cells, div): cy = max(1, round(cells * ratio)); w = worley(cells, cy, NX // div, NY // div); return zoom(w, div, order=1, mode='grid-wrap', grid_mode=True) if div > 1 else w
puff = layer(18, 4) * .52 + layer(40, 2) * .3 + layer(92, 1) * .18
cover = np.clip((smooth2(NX, 2.05, 5) - .5) / 1.5, 0, 1) ** .55       # where clouds stand, and how tall they grow
h = (np.arange(NY) / NY)[None, :, None]
top = cover[:, None, :] * .95; shape = np.clip(1 - (h / np.maximum(top, 1e-3)) ** 2.2, 0, 1) * np.clip(h / .045, 0, 1) * np.clip((cover[:, None, :] - .3) / .15, 0, 1)
dens = np.clip((shape * 1.3 + puff * 2.6 - 1.95) * 2.2, 0, 1).astype(np.float32) * np.clip(shape * 5, 0, 1).astype(np.float32); print('density', dens.mean(), (dens > .05).mean())
cell = SIZE / NX; cy = THICK / NY; el = np.radians(48); SIG = .012
# Sunlight inside the layer: add up what lies between each point and the sun
lit = np.zeros_like(dens); acc = np.zeros((NX, NX), np.float32); shift = cy / np.tan(el) / cell
def roll(a, s): i = int(np.floor(s)); f = s - i; return np.roll(a, i, 1) * (1 - f) + np.roll(a, i + 1, 1) * f
for j in range(NY - 1, -1, -1): acc = roll(acc, -shift); lit[:, j] = acc; acc = acc + dens[:, j] * cy / np.sin(el) * SIG
sun = np.exp(-lit) * .5 + np.exp(-lit * .25) * .33 + np.exp(-lit * .06) * .22
up = np.zeros_like(dens); a = np.zeros((NX, NX), np.float32)
for j in range(NY - 1, -1, -1): up[:, j] = a; a = a + dens[:, j] * cy * SIG
amb = .35 + .65 * np.exp(-up * .12)
W, H, STEPS = (3072, 768, 120) if len(sys.argv) < 3 else (1024, 256, 60)  # any second word: a quick draft
def row(j):
    e = ((H - j - .5) / H) ** 1.5 * np.pi / 2; az = (np.arange(W) + .5) / W * 2 * np.pi - np.pi
    d = np.stack([np.sin(az) * np.cos(e), np.full(W, np.sin(e)), np.cos(az) * np.cos(e)]); R = 90000.                 # a curved earth keeps far clouds above the horizon
    def reach(alt): b = R * d[1]; return -b + np.sqrt(b * b + 2 * R * alt + alt * alt)
    t0, t1 = reach(BASE), reach(BASE + THICK); t1 = np.minimum(t1, t0 + 9000); dt = (t1 - t0) / STEPS; T = np.ones(W); S = np.zeros(W); A = np.zeros(W); phase = .75 + .9 * np.clip(d[2] * np.cos(el) + d[1] * np.sin(el), 0, 1) ** 8
    o = np.random.default_rng(j).random(W)
    for i in range(STEPS):
        t = t0 + (i + o) * dt; p = d * t; alt = np.sqrt(p[0] ** 2 + p[2] ** 2 + (p[1] + R) ** 2) - R
        c = np.stack([(p[0] / cell + 130) % NX, (alt - BASE) / cy, (p[2] / cell + 60) % NX]); q = map_coordinates(dens, c, order=1, mode='grid-wrap') * ((alt > BASE) & (alt < BASE + THICK))
        on = q > .004
        if not on.any(): continue
        k = 1 - np.exp(-q[on] * SIG * 2.4 * dt[on]); cc = c[:, on]; w = T[on] * k; S[on] += w * map_coordinates(sun, cc, order=1, mode='grid-wrap') * phase[on]; A[on] += w * map_coordinates(amb, cc, order=1, mode='grid-wrap'); T[on] *= 1 - k
    al = 1 - T; haze = np.exp(-t0 / 26000); m = np.maximum(al, 1e-4); return np.stack([S / m, A / m, np.zeros(W), al * np.clip(haze * 1.35, 0, 1)], -1)
with ThreadPoolExecutor() as ex: img = np.stack(list(ex.map(row, range(H))))
# Fill the colour of empty pixels from the average, so edges do not darken
solid = img[..., 3:] > .02; img[..., :2] = np.where(solid, img[..., :2], .8); print('light', np.percentile(img[..., 0][solid[..., 0]], [5, 50, 95]), 'cover', img[..., 3].mean())
out = np.clip(np.stack([img[..., 0] / 1.6, img[..., 1], img[..., 2], img[..., 3]], -1), 0, 1)
Image.fromarray((out * 255 + .5).astype(np.uint8), 'RGBA').save(sys.argv[1] + '/clouds.webp', quality=88, method=6, exact=True)
