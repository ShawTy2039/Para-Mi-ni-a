# Fábrica de videos 🎬

Reels verticales (1080×1920) con personajes de bloques en 3D, subtítulos grandes y cortes de cámara.

## Hacer un video

```bash
cd video
npm install                                    # solo la primera vez
node render.js guiones/otra-noche.json         # -> salida/otra-noche.mp4 (~3 min)
node render.js guiones/otra-noche.json --vista # 8 capturas rápidas para revisar antes
node render.js guiones/otra-noche.json --musica audio.mp3   # con un audio tuyo
```

## Guiones incluidos

| Guion | Fondo | Tipo |
|---|---|---|
| `el-reloj` | cumple | drama con giro |
| `en-linea` | noche | humor de pareja |
| `los-domingos` | playa | drama con giro final (ella desaparece) |
| `otra-noche` | miami | inspirado en una canción |

## Videos basados en canciones

La letra de la canción **no va en los subtítulos**: tiene derechos de autor, y además IG te puede
bajar el video. Escribe diálogos originales con la misma vibra que la canción. Después, al subir
el Reel, agrega la canción desde la biblioteca de música de Instagram y elige el pedazo que más
pegue (el coro o el beat drop) para que coincida con el momento fuerte del video.

## Escribir un guion nuevo

Copia un guion de `guiones/` y cambia esto:

- `marca`: tu @ de Instagram (sale chiquito arriba). Déjalo en `""` para no mostrarlo.
- `fondo`: `cumple`, `noche`, `playa` o `miami`
- `personajes`: puedes ponerles cualquier nombre. Cada uno tiene `x` (posición), los colores
  de `piel`, `pelo`, `camisa`, `polera` y `pantalon`, más `peinado` (`corto` / `largo`).
  Accesorios: `gorro`, `lentes` y `cadena` (true/false).
- `escenas`: cada una tiene
  - `dur`: segundos
  - `plano`: `dos` (los dos personajes) o el nombre de un personaje (primer plano)
  - `habla`: quién mueve la boca (o `null`)
  - `texto`: el subtítulo
  - `caras`: `neutral`, `feliz`, `triste`, `sorpresa`, `sospecha`, `enojo`, `emocionada`, `enamorado`
  - `juntos: true`: se acercan y apoyan las cabezas
  - `corazones: true`: suben corazones
  - `ocultar: ["nombre"]`: ese personaje desaparece (sirve para finales tipo "era un recuerdo")

Para ver la escena en vivo mientras la editas, abre un servidor local (`npx serve .`) y entra a
`escena.html?guion=guiones/tu-guion.json`.

## Tips para Instagram

- Los primeros 2 segundos tienen que enganchar: parte con una pregunta o una pelea.
- Duración ideal: entre 15 y 30 segundos.
- El giro va al final, y conviene dejar 2 o 3 segundos sin texto para que pegue la música.
