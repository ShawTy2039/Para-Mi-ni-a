"""Efecto de transición épica: subida (1.2 s) + golpe grave con cola.
Uso: python3 impacto.py salida.wav   (el golpe cae en el segundo 1.2)"""
import sys, wave
import numpy as np
SR = 44100; rng = np.random.default_rng(3)
SUB, COLA = 1.2, 2.8
N = int((SUB + COLA) * SR)
L = np.zeros(N); R = np.zeros(N)
# subida: ruido que se abre y sube de tono + tono que sube
t = np.arange(int(SUB * SR)) / SR; k = t / SUB
ruido = rng.standard_normal(len(t))
hp = np.diff(ruido, prepend=0)  # agudo
sub = (hp * (0.15 + 0.85 * k) + ruido * 0.3 * (1 - k)) * k ** 2.2 * 0.22
f = 180 + 900 * k ** 2
sub += np.sin(2 * np.pi * np.cumsum(f) / SR) * k ** 3 * 0.12
L[:len(t)] += sub; R[:len(t)] += sub * 0.9
# golpe
i0 = int(SUB * SR); t = np.arange(N - i0) / SR
fb = 38 + 110 * np.exp(-t * 18)
bombo = np.sin(2 * np.pi * np.cumsum(fb) / SR) * np.exp(-t * 2.2) * 0.9
ruido = rng.standard_normal(len(t)) * np.exp(-t * 9) * 0.25
plato = np.diff(np.diff(rng.standard_normal(len(t) + 2))) * np.exp(-t * 3.5) * 0.05
golpe = bombo + ruido + plato
L[i0:] += golpe; R[i0:] += golpe
# reverberación corta
def rev(x, s):
    r = np.random.default_rng(s); tt = np.arange(int(1.8 * SR)) / SR
    ir = r.standard_normal(len(tt)) * np.exp(-tt / 0.5); ir /= np.sqrt((ir ** 2).sum())
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]
L = L + 0.3 * rev(L, 1); R = R + 0.3 * rev(R, 2)
fade = np.ones(N); fade[-int(0.8 * SR):] = np.linspace(1, 0, int(0.8 * SR)); L *= fade; R *= fade
p = max(abs(L).max(), abs(R).max())
y = (np.stack([L, R], 1) / p * 0.95 * 32767).astype(np.int16)
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes()); w.close()
