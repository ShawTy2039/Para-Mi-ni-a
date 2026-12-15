"""Música original de fondo (piano + cuerdas + percusión) generada por código.
Uso: python3 generar.py plan.json salida.wav
plan.json = {"dur": 90.0, "secciones": [["intro", 0], ["triste", 6.2], ...]}
Secciones: intro, triste, lucha, subida, climax, final. Sin derechos de autor de terceros."""
import json, sys, wave
import numpy as np

SR = 44100
BPM = 76
BEAT = 60 / BPM
BAR = BEAT * 4
rng = np.random.default_rng(7)

plan = json.load(open(sys.argv[1]))
DUR = float(plan['dur'])
secs = sorted(plan['secciones'], key=lambda s: s[1])
EPICO = plan.get('estilo') == 'epico'
GOLPES = plan.get('golpes', [])   # segundos: impacto grave + braam
CORTES = plan.get('cortes', [])   # segundos: whoosh suave antes del corte
N = int((DUR + 4) * SR)
L = np.zeros(N); R = np.zeros(N)

def seccion(t):
    nom = secs[0][0]
    for n, t0 in secs:
        if t >= t0 - 0.05: nom = n
    return nom

def hz(m): return 440 * 2 ** ((m - 69) / 12)

def poner(sig, t, pan=0.0, g=1.0):
    i = int(t * SR)
    if i >= N: return
    sig = sig[:N - i] * g
    L[i:i + len(sig)] += sig * (1 - pan) ** 0.5
    R[i:i + len(sig)] += sig * (1 + pan) ** 0.5

def piano(m, largo=2.4, vel=1.0):
    t = np.arange(int(largo * SR)) / SR
    f = hz(m); s = np.zeros_like(t)
    for k in range(1, 8):
        fk = f * k * (1 + 0.0004 * k * k)
        if fk > 12000: break
        s += np.sin(2 * np.pi * fk * t) / k ** 1.6 * np.exp(-t * (1.1 + 0.9 * k))
    s *= np.minimum(1, t / 0.004)
    return s * 0.22 * vel

def pad(notas, largo):
    t = np.arange(int((largo + 1.2) * SR)) / SR
    s = np.zeros_like(t)
    for m in notas:
        for det in (-0.0018, 0.0018):
            f = hz(m) * (1 + det)
            vib = 1 + 0.002 * np.sin(2 * np.pi * 5 * t)
            for k in range(1, 7):
                s += np.sin(2 * np.pi * f * k * vib * t + rng.random() * 6) / k
    env = np.minimum(1, t / 0.9) * np.clip((largo + 1.2 - t) / 1.2, 0, 1)
    return s * env * 0.012

def bajo(m, largo):
    t = np.arange(int(largo * SR)) / SR
    f = hz(m)
    s = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 1.2) * np.minimum(1, t / 0.01)
    return s * 0.28

def bombo():
    t = np.arange(int(0.45 * SR)) / SR
    f = 45 + 80 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * 0.55

def caja():
    t = np.arange(int(0.3 * SR)) / SR
    n = np.diff(rng.standard_normal(len(t) + 1))
    return (n * 0.18 * np.exp(-t * 18) + np.sin(2 * np.pi * 185 * t) * 0.25 * np.exp(-t * 25)) * 0.6

def platillo():
    t = np.arange(int(0.06 * SR)) / SR
    n = np.diff(np.diff(rng.standard_normal(len(t) + 2)))
    return n * 0.035 * np.exp(-t * 70)

def subida(largo):
    t = np.arange(int(largo * SR)) / SR
    n = np.diff(rng.standard_normal(len(t) + 1))
    return n * (t / largo) ** 2.5 * 0.12

def taiko(g=1.0):
    t = np.arange(int(0.9 * SR)) / SR
    f = 52 + 60 * np.exp(-t * 22)
    cuerpo = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5)
    n = np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t * 40) * 0.25
    return (cuerpo + n) * 0.6 * g

def braam(m, largo=2.6):
    t = np.arange(int(largo * SR)) / SR
    s = np.zeros_like(t)
    for det in (-0.004, 0, 0.004):
        f = hz(m) * (1 + det)
        for k in range(1, 14):
            s += np.sin(2 * np.pi * f * k * t + rng.random() * 6) / k * (1 / (1 + (k / (3 + 6 * np.exp(-t * 1.5))) ** 2))
    env = np.minimum(1, t / 0.05) * np.exp(-t * 1.1)
    return s * env * 0.09

def cuerda(m, largo):  # nota corta de cuerdas (ostinato)
    t = np.arange(int(largo * SR)) / SR
    s = np.zeros_like(t)
    for k in range(1, 9):
        s += np.sin(2 * np.pi * hz(m) * k * t) / k ** 1.3
    return s * np.minimum(1, t / 0.008) * np.exp(-t * 7) * 0.05

def impacto():
    t = np.arange(int(3.0 * SR)) / SR
    f = 30 + 90 * np.exp(-t * 12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    n = np.diff(rng.standard_normal(len(t) + 1)); n = np.convolve(n, np.ones(30) / 30, 'same')
    return (sub * 0.9 + n * np.exp(-t * 3.5) * 0.9) * 0.75

def whoosh(largo=0.45):
    t = np.arange(int(largo * SR)) / SR
    n = rng.standard_normal(len(t)); n = np.convolve(n, np.ones(12) / 12, 'same')
    return n * np.sin(np.pi * t / largo) ** 2 * 0.09

ACORDES = {  # i - VI - III - VII en La menor, y cierre esperanzador
    'Am': ([57, 60, 64], 45), 'F': ([53, 57, 60], 41), 'C': ([55, 60, 64], 48), 'G': ([55, 59, 62], 43)}
PROG = ['Am', 'F', 'C', 'G']
PROG_FINAL = ['F', 'G', 'C', 'C']

nbar = int(np.ceil(DUR / BAR)) + 1
climax_t = next((t0 for n, t0 in secs if n == 'climax'), None)
for b in range(nbar):
    t0 = b * BAR
    if t0 > DUR + 0.5: break
    sec = seccion(t0 + 0.01)
    ac = (PROG_FINAL if sec == 'final' else PROG)[b % 4]
    notas, raiz = ACORDES[ac]
    arp = [notas[0], notas[1], notas[2], notas[0] + 12, notas[2], notas[1], notas[2], notas[1]]
    if sec == 'triste':
        for i, m in enumerate([notas[0], notas[2], notas[1] + 12, notas[2]]):
            poner(piano(m + 12 * (i == 2), 3.0, 0.8), t0 + i * BEAT, pan=-0.2 + 0.15 * i)
        poner(piano(raiz + 12, 3.0, 0.6), t0)
    else:
        vel = {'intro': 0.75, 'lucha': 0.8, 'subida': 0.9, 'climax': 1.0, 'final': 0.65}[sec]
        for i, m in enumerate(arp):
            poner(piano(m + 12, 1.8, vel * (1.0 if i % 2 == 0 else 0.8)), t0 + i * BEAT / 2, pan=-0.3 + 0.6 * (i / 7))
        poner(piano(raiz + 12, 3.2, vel * 0.8), t0)
        if sec == 'climax':
            for i in (0, 4):
                poner(piano(notas[2] + 24, 1.6, 0.55), t0 + i * BEAT / 2, pan=0.3)
    if sec in ('intro', 'lucha', 'subida', 'climax', 'final'):
        g = {'intro': 0.8, 'lucha': 0.7, 'subida': 1.0, 'climax': 1.4, 'final': 0.9}[sec]
        poner(pad(notas + [notas[0] + 12], BAR), t0, g=g)
    if sec in ('lucha', 'subida', 'climax'):
        poner(bajo(raiz, BAR if sec == 'lucha' else BEAT * 2), t0)
        if sec != 'lucha': poner(bajo(raiz, BEAT * 2), t0 + BEAT * 2)
    if sec in ('subida', 'climax'):
        for i in range(4):
            poner(bombo(), t0 + i * BEAT, g=0.8 if sec == 'subida' else 1.0)
            poner(platillo(), t0 + i * BEAT + BEAT / 2, pan=0.4)
            if sec == 'climax' and i in (1, 3): poner(caja(), t0 + i * BEAT, pan=-0.1)
    if sec == 'lucha':
        poner(bombo(), t0, g=0.55); poner(bombo(), t0 + BEAT * 2, g=0.35)
    if EPICO:
        if sec in ('lucha', 'subida', 'climax', 'final'):
            pat = {'lucha': [0, 2.5], 'subida': [0, 1.5, 2, 3, 3.5], 'climax': [0, 0.75, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75], 'final': [0, 2]}[sec]
            gt = {'lucha': 0.6, 'subida': 0.8, 'climax': 1.0, 'final': 0.75}[sec]
            for k, bt in enumerate(pat): poner(taiko(gt * (1.0 if bt in (0, 2) else 0.7)), t0 + bt * BEAT, pan=0.25 * np.sin(k))
        if sec in ('subida', 'climax'):
            for i in range(16):
                m = raiz + 12 + (7 if i % 4 == 2 else 0) + (12 if i % 8 == 7 else 0)
                poner(cuerda(m, BEAT / 3), t0 + i * BEAT / 4, pan=-0.35 if i % 2 else 0.35, g=0.8 if sec == 'subida' else 1.1)
        if sec in ('climax', 'final') and b % 2 == 0:
            poner(braam(raiz - 12, BAR * 1.6), t0, g=0.8 if sec == 'climax' else 0.55)
if climax_t:
    poner(subida(2.5), climax_t - 2.5, g=1.0)
    poner(bombo(), climax_t, g=1.3)
for tg in GOLPES:
    poner(impacto(), tg, g=1.0)
    raizg = ACORDES[(PROG_FINAL if seccion(tg) == 'final' else PROG)[int(tg // BAR) % 4]][1]
    poner(braam(raizg - 12, 3.0), tg, g=0.9)
    poner(subida(1.2), max(0, tg - 1.2), g=0.6)
for tc in CORTES:
    if all(abs(tc - tg) > 0.3 for tg in GOLPES): poner(whoosh(), max(0, tc - 0.3), pan=0.2)

# reverberación
def reverb(x, seed):
    r = np.random.default_rng(seed)
    t = np.arange(int(2.2 * SR)) / SR
    ir = r.standard_normal(len(t)) * np.exp(-t / 0.45); ir /= np.sqrt((ir ** 2).sum())
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]
L = L + 0.35 * reverb(L, 1); R = R + 0.35 * reverb(R, 2)
fin = int(DUR * SR)
fade = np.ones(N); fl = int(3.0 * SR)
fade[fin - fl:fin] = np.linspace(1, 0, fl) ** 1.5; fade[fin:] = 0
L *= fade; R *= fade
pico = max(np.abs(L).max(), np.abs(R).max()) or 1
est = (np.stack([L[:fin], R[:fin]], 1) / pico * 0.89 * 32767).astype(np.int16)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(est.tobytes()); w.close()
print(f'música: {DUR:.1f} s, {len(secs)} secciones')
