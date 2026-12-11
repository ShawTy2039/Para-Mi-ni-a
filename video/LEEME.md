# Fábrica de videos 🎬

Videos verticales (9:16, estilo TikTok) con personajes de bloques en 3D, subtítulos y cortes de cámara.

## Hacer un video

```bash
cd video
npm install                                   # solo la primera vez
node render.js guiones/once-once.json         # -> salida/once-once.mp4
node render.js guiones/once-once.json --vista # 8 capturas rápidas para revisar antes
node render.js guiones/once-once.json --musica cancion.mp3   # con música
```

## Escribir un guion nuevo

Copia `guiones/once-once.json` y cambia esto:

- `fondo`: `cumple`, `noche` o `playa`
- `personajes`: colores de piel, pelo, ropa; `peinado` (`corto` / `largo`); `gorro` (true/false)
- `escenas`: cada una tiene
  - `dur`: segundos
  - `plano`: `dos` (los dos personajes) o el nombre de un personaje (primer plano)
  - `habla`: quién mueve la boca (o `null`)
  - `texto`: el subtítulo
  - `caras`: `neutral`, `feliz`, `triste`, `sorpresa`, `sospecha`, `enojo`, `emocionada`, `enamorado`
  - `juntos: true`: se acercan y apoyan las cabezas · `corazones: true`: suben corazones

Para ver la escena en vivo mientras la editas, abre `escena.html` con un servidor local
(por ejemplo `npx serve .`) y entra a `escena.html?guion=guiones/tu-guion.json`.
