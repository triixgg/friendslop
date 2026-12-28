"""Cuts a recording of someone walking on metal into single steps for client/assets/steps-metal.wav.
The file holds the steps back to back, each .32 s long, evened out in loudness.
Usage: python3 scripts/prepare-steps.py <recording> <out.wav>   (needs ffmpeg and numpy)"""
import sys, subprocess, wave, numpy as np
SR, LEN = 24000, .32
a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-af', 'highpass=f=70', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4')
w = SR // 200; e = np.sqrt((a[:len(a) // w * w].reshape(-1, w) ** 2).mean(1)); at = []
for i in np.argsort(-e):                                              # the loudest moments that are a stride apart
    if e[i] > e.max() * .4 and all(abs(i - j) > 50 for j in at): at.append(i)
n = int(SR * LEN); out = []
for i in sorted(at):
    j = i
    while j > 0 and e[j] > e[i] * .3 and i - j < 10: j -= 1           # back up to where the foot first touches
    s = a[max(0, j * w - 48):][:n].copy()
    if len(s) < n * .8: continue
    s = np.pad(s, (0, n - len(s))); s[:48] *= np.linspace(0, 1, 48); t = np.arange(n) / n; s *= np.clip((1 - t) / .55, 0, 1) ** 1.5; r = np.sqrt((s[:n // 3] ** 2).mean()); s = np.tanh(s / r * .16 * 1.3) / 1.3; out.append(s); print(f'{i / 200:.2f}s peak {abs(s).max():.2f}')
with wave.open(sys.argv[2], 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.concatenate(out) * 32000).astype('<i2').tobytes())
print(len(out), 'steps')
