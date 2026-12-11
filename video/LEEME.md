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

## Modo cine (el estilo nuevo) 🌴

`guiones/otra-noche-miami.json` usa `"motor": "cine"`: personajes low-poly, auto convertible
manejando por Miami de noche, piso mojado con reflejos, desenfoque de fondo, brillo neón,
corazón que brilla en el pecho, flashback con lluvia, tarjeta final con reproductor y cierre.

Campos propios del modo cine:
- `marca` (ej. "sígueme") y `usuario` (tu @)
- `cancion`: `titulo`, `artista`, `hora` (sale en la pantalla del auto y en el reproductor)
- `personajes`: `piel`, `pelo`, `peinado` (`rizado` / `largo` / `ondulado`), `ropa`, `interior`
  (camisa bajo el blazer), `volantes`, `corazon` (color), `pestanas`, `aretes`
- `autos`: cada auto tiene `tipo` (`convertible` / `viejo`), `color`, `lugar` (`miami` / `lluvia`),
  `conductor`, `copiloto` y `velocidad`
- escenas: `auto`, `plano` (`exterior`, `reloj`, `dos`, `conductor`, `copiloto`, `trasero`, `calle`),
  `caras` (además: `risa`, `pensativo`, `lagrimas`), `miradas` (`camino` / `otro` / `lejos`),
  `brillo` (0 a 1: qué tan fuerte late el corazón), `flashback` + `rotulo`,
  `transicion: "fundido"`, `tarjeta` (`linea1`, `linea2`, `linea3`) y `outro`

## Voces 🎙️

Si el guion tiene `voces`, cada frase se dice en voz alta (Piper, sin internet una vez descargadas),
la escena se alarga sola si la frase no cabe y la boca se mueve según el volumen real de la voz.

```json
"voces": {
  "el":   { "modelo": "es_MX-ald-medium",   "velocidad": 1.05 },
  "ella": { "modelo": "es_AR-daniela-high", "velocidad": 1.0 },
  "ex":   { "modelo": "es_MX-claude-high" }
}
```

- Voces disponibles: `es_MX-ald-medium` (hombre), `es_AR-daniela-high` (mujer), `es_MX-claude-high`
  (mujer), `es_ES-sharvard-medium` (con `"hablante": 0` hombre, `1` mujer). Descárgalas con
  `bash voces/descargar.sh`.
- `tono`: sube o baja la voz en semitonos (ej. `-2` más grave), sirve para que dos personajes con la
  misma voz suenen distintos.
- `velocidad`: más alto = habla más lento. Las caras tristes hablan un poco más lento solas.
- Con `--musica cancion.mp3` sale además `nombre-con-musica.mp4`: la canción baja sola cuando
  hablan. `--musica-desde 30` parte la canción en el segundo 30; `--volumen-musica 0.35`.
- `--sin-render` rehace solo el audio sin volver a renderizar el video (rápido).

## Guiones incluidos

| Guion | Fondo | Tipo |
|---|---|---|
| `el-reloj` | cumple | drama con giro |
| `en-linea` | noche | humor de pareja |
| `los-domingos` | playa | drama con giro final (ella desaparece) |
| `otra-noche` | miami | inspirado en una canción |
| `otra-noche-miami` | modo cine | inspirado en una canción, estilo cinematográfico |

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

## Historias fitness (`"motor": "cubo"`)

`guiones/david-laid.json` usa el estilo de monitos cuadrados para contar la historia
de una persona real del mundo fitness, con narrador, voces y subtítulos.

Campos de cada escena, además de los de siempre:

| Campo | Qué hace |
|---|---|
| `lugar` | `pieza`, `colegio`, `consulta`, `gym` o `escenario` |
| `plano` | `general`, `dos`, `<nombre>` (cara), `<nombre>:medio`, `<nombre>:cuerpo`, `pantalla`, `radiografia`, `espejo` |
| `poses` | `parado`, `caminar`, `sentado`, `computador`, `curl`, `biceps`, `triste`, `pensativo`, `senalar` |
| `musculo` | de `0` (flaco) a `1` (mamado) por personaje |
| `sinPolera` | lista de personajes sin polera |
| `cartel` | texto grande arriba, p. ej. `"ESTONIA\|1998"` |
| `pantalla` | video en el monitor: `titulo`, `vistas_desde`, `vistas_hasta` |
| `recuerdo` / `flash` | tono sepia / destello blanco |

Caras: neutral, feliz, sonrisa, triste, sorpresa, sospecha, burla, enojo,
determinado, esfuerzo, lagrimas, orgulloso.

Ojo: los datos de la historia deben ser reales; los diálogos son dramatizados.

## Voces de ElevenLabs

En `voces` del guion, pon `"eleven": "<voice_id>"` en vez de `"modelo"`. Opcionales:
`velocidad` (0.7–1.2), `estabilidad` y `estilo` (0–1). La clave se lee de
`ELEVENLABS_API_KEY` (o la pone el proxy del entorno en la nube). Nunca la subas al repo.

Voces que usamos: Brian `nPczCjzI2devNBz1zQrb` (narrador grave), Liam `TX3LPaxmHKxFdv7VOQHJ`,
Daniel `onwK4e9ZLuTAKqWW03F9`, Will `bIHbv24MWmeRgasZH58o`.

## Subtítulos y música original

- Con voces de ElevenLabs, los subtítulos salen en frases cortas y la palabra que se
  dice se marca en amarillo (usa los tiempos que entrega ElevenLabs).
- `"musica_original": true` en el guion genera música propia (piano, cuerdas y
  percusión, `musica/generar.py`), sin derechos de terceros. Marca en las escenas
  `"seccion"`: `intro`, `triste`, `lucha`, `subida`, `climax` o `final`, y la música
  cambia ahí. Salen dos archivos: `<nombre>.mp4` (con música) y `<nombre>-solo-voces.mp4`.
  `"volumen_musica"` ajusta el volumen (por defecto 0.32).
