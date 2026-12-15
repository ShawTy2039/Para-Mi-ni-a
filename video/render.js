// Uso:
//   node render.js guiones/otra-noche-miami.json                 -> salida/otra-noche-miami.mp4 (con voces)
//   node render.js guiones/otra-noche-miami.json --musica c.mp3  -> además salida/otra-noche-miami-con-musica.mp4
//   node render.js guiones/x.json --musica c.mp3 --sin-render    -> reusa el video ya hecho y solo rehace el audio
//   node render.js guiones/x.json --vista [--tiempos 1,5.5,10]   -> capturas de prueba (rápido)
//   --quitar-voces-musica  -> le quita a la canción lo que suena al centro (voces), deja la música
//   Opciones: --fps 30  --ancho 1080  --volumen-musica 0.35  --musica-desde 12 (segundo donde parte la canción)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const guion = args.find(a => a.endsWith('.json')) || 'guiones/otra-noche-miami.json';
const FPS = +opt('fps', 30);
const ANCHO = +opt('ancho', 1080);
const ALTO = +opt('alto', Math.round(ANCHO * 16 / 9 / 2) * 2);
const musica = opt('musica', null);
let musicaActual = musica;
let volMusicaActual = +opt('volumen-musica', 0.35);
let musicaDesdeActual = +opt('musica-desde', 0);
const vista = args.includes('--vista');
const sinRender = args.includes('--sin-render');
const quitarVocesMusica = args.includes('--quitar-voces-musica'); // deja solo lo que no está al centro (sin voces)
const raiz = __dirname;
const nombre = path.basename(guion, '.json');
const SAL = path.join(raiz, 'salida'), TMP = path.join(SAL, '.tmp'), CACHE = path.join(SAL, '.voces');
for (const d of [SAL, TMP, CACHE]) fs.mkdirSync(d, { recursive: true });

// ---------------- voces ----------------
const VOZ_INICIO = 0.22;   // segundos después del corte en que empieza a hablar
const VOZ_COLA = 0.45;     // silencio después de la frase antes del siguiente corte
const RITMO = { triste: 1.12, lagrimas: 1.18, pensativo: 1.1, enojo: 0.93, feliz: 0.97, risa: 0.95, sorpresa: 0.95 };

function leerWav(f) {
  const b = fs.readFileSync(f);
  let o = 12, sr = 22050, datos = null;
  while (o < b.length - 8) {
    const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4);
    if (id === 'fmt ') sr = b.readUInt32LE(o + 12);
    if (id === 'data') { datos = new Int16Array(b.buffer.slice(b.byteOffset + o + 8, b.byteOffset + o + 8 + len)); break; }
    o += 8 + len;
  }
  return { sr, muestras: datos };
}
function envolvente({ sr, muestras }, fps) {
  const ventana = Math.round(sr / fps), rms = [];
  for (let i = 0; i < muestras.length; i += ventana) {
    let s = 0, n = 0; for (let k = i; k < Math.min(i + ventana, muestras.length); k++) { s += muestras[k] * muestras[k]; n++; }
    rms.push(Math.sqrt(s / Math.max(1, n)));
  }
  const ord = [...rms].sort((a, b) => a - b), p90 = ord[Math.floor(ord.length * 0.9)] || 1;
  const env = rms.map(v => Math.min(1, Math.sqrt(v / p90) * 0.95));
  return env.map((v, i) => +(((env[i - 1] ?? v) + 2 * v + (env[i + 1] ?? v)) / 4).toFixed(3)); // suavizado
}
// Voz de ElevenLabs: en el guion, "eleven": "<voice_id>". La clave la pone el proxy
// del entorno (o la variable ELEVENLABS_API_KEY si corres esto en tu computador).
function generarVozEleven(texto, cfg, ritmo) {
  const velocidad = Math.min(1.2, Math.max(0.7, (cfg.velocidad ?? 1) / ritmo)).toFixed(2);
  const ajustes = { stability: cfg.estabilidad ?? 0.5, similarity_boost: 0.75, style: cfg.estilo ?? 0.3, speed: +velocidad };
  const clave = crypto.createHash('md5').update(['eleven2', texto, cfg.eleven, JSON.stringify(ajustes)].join('|')).digest('hex').slice(0, 12);
  const wav = path.join(CACHE, clave + '.wav'), info = path.join(CACHE, clave + '.json');
  if (fs.existsSync(wav) && fs.existsSync(info)) return comprimirPausas(wav, info);
  const resp = path.join(CACHE, clave + '-resp.json');
  const cuerpo = JSON.stringify({ text: texto, model_id: cfg.modelo_eleven || 'eleven_multilingual_v2', voice_settings: ajustes });
  const r = spawnSync('curl', ['-sS', '-o', resp, '-w', '%{http_code}', '-X', 'POST',
    `https://api.elevenlabs.io/v1/text-to-speech/${cfg.eleven}/with-timestamps?output_format=mp3_44100_128`,
    '-H', 'xi-api-key: ' + (process.env.ELEVENLABS_API_KEY || 'proxy-injected'),
    '-H', 'Content-Type: application/json', '--data-binary', '@-'], { input: cuerpo, encoding: 'utf8' });
  const txt = fs.existsSync(resp) ? fs.readFileSync(resp, 'utf8') : '';
  if (r.stdout.trim() !== '200') throw new Error('ElevenLabs falló (' + r.stdout + '): ' + (txt.slice(0, 300) || r.stderr));
  const d = JSON.parse(txt); fs.unlinkSync(resp);
  const mp3 = wav.replace('.wav', '.mp3'); fs.writeFileSync(mp3, Buffer.from(d.audio_base64, 'base64'));
  // palabras con su tiempo, a partir de la alineación por letra
  const al = d.alignment, palabras = []; let cur = null;
  al.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { palabras.push(cur); cur = null; } return; }
    if (!cur) cur = { w: '', t0: al.character_start_times_seconds[i] };
    cur.w += ch; cur.t1 = al.character_end_times_seconds[i];
  });
  if (cur) palabras.push(cur);
  const ini = Math.max(0, palabras[0].t0 - 0.04), fin = palabras[palabras.length - 1].t1 + 0.18;
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', ini.toFixed(3), '-t', (fin - ini).toFixed(3), '-i', mp3, '-ac', '1', '-ar', '44100', wav]);
  fs.writeFileSync(info, JSON.stringify(palabras.map(p => [+(p.t0 - ini).toFixed(3), +(p.t1 - ini).toFixed(3), p.w])));
  return comprimirPausas(wav, info);
}
// ElevenLabs a veces deja silencios largos a mitad de frase: los acorta
// (0,3 s entre palabras; 0,55 s tras puntuación). Idempotente.
function comprimirPausas(wav, info) {
  const pal = JSON.parse(fs.readFileSync(info, 'utf8'));
  const tramos = []; let a = 0, corr = 0, cambio = false; const nuevas = [];
  pal.forEach((w, i) => {
    if (i > 0) {
      const prev = pal[i - 1], hueco = w[0] - prev[1];
      const max = /[.,;:…!?]$/.test(prev[2]) ? 0.55 : 0.3;
      if (hueco > max + 0.05) {
        const corte = prev[1] + max / 2;
        tramos.push([a, corte]); a = w[0] - max / 2; corr += hueco - max; cambio = true;
      }
    }
    nuevas.push([+(w[0] - corr).toFixed(3), +(w[1] - corr).toFixed(3), w[2]]);
  });
  if (!cambio) return wav;
  tramos.push([a, null]);
  const f = tramos.map(([x, y], i) => `[0:a]atrim=start=${x.toFixed(3)}${y != null ? ':end=' + y.toFixed(3) : ''},asetpts=PTS-STARTPTS[t${i}]`).join(';')
    + ';' + tramos.map((_, i) => `[t${i}]`).join('') + `concat=n=${tramos.length}:v=0:a=1[o]`;
  const tmp = wav.replace('.wav', '-p.wav');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-filter_complex', f, '-map', '[o]', tmp]);
  if (r.status !== 0) return wav;
  fs.renameSync(tmp, wav); fs.writeFileSync(info, JSON.stringify(nuevas));
  return wav;
}
function generarVoz(texto, cfg, ritmo) {
  if (cfg.eleven) return generarVozEleven(texto, cfg, ritmo);
  const modelo = path.join(raiz, 'voces', cfg.modelo + '.onnx');
  if (!fs.existsSync(modelo)) throw new Error(`No encuentro la voz ${modelo}`);
  const largo = ((cfg.velocidad ?? 1) * ritmo).toFixed(3);
  const clave = crypto.createHash('md5').update([texto, cfg.modelo, cfg.hablante ?? '', largo, cfg.tono ?? 0].join('|')).digest('hex').slice(0, 12);
  const wav = path.join(CACHE, clave + '.wav');
  if (!fs.existsSync(wav)) {
    const a = ['-m', 'piper', '-m', modelo, '-f', wav, '--length-scale', largo, '--sentence-silence', '0'];
    if (cfg.hablante != null) a.push('-s', String(cfg.hablante));
    const r = spawnSync('python3', a, { input: texto, encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(wav)) throw new Error('piper falló: ' + r.stderr);
    // recorta silencio al inicio y al final
    const rec = wav.replace('.wav', '-r.wav');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', (cfg.tono ? `rubberband=pitch=${Math.pow(2, cfg.tono / 12).toFixed(4)},` : '') + 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', rec]);
    fs.renameSync(rec, wav);
  }
  return wav;
}
function procesarVoces(datos) {
  if (!datos.voces) return { datos, clips: [] };
  const caras = {}, clips = [];
  let t = 0;
  for (const e of datos.escenas) {
    Object.assign(caras, e.caras || {});
    const cfg = e.habla && e.texto && datos.voces[e.habla];
    if (cfg) {
      const texto = e.texto.replace(/\.\.\./g, '…');
      const wav = generarVoz(texto, cfg, RITMO[caras[e.habla]] || 1);
      const w = leerWav(wav), dv = w.muestras.length / w.sr;
      e.dur = Math.max(e.dur, VOZ_INICIO + dv + VOZ_COLA);
      e.voz = { inicio: VOZ_INICIO, fps: FPS, env: envolvente(w, FPS) };
      const info = wav.replace('.wav', '.json');
      if (fs.existsSync(info)) e.voz.palabras = JSON.parse(fs.readFileSync(info, 'utf8'));
      clips.push({ wav, en: t + VOZ_INICIO });
    }
    if (e.golpe === true) e.golpeT = 0;
    else if (typeof e.golpe === 'string') {
      const lim = x => x.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
      const w = (e.voz && e.voz.palabras || []).find(p => lim(p[2]) === lim(e.golpe));
      e.golpeT = w ? +(e.voz.inicio + w[0]).toFixed(3) : 0;
    }
    if (e.cartel_en_golpe && e.golpeT != null) e.cartelT = e.golpeT;
    t += e.dur;
  }
  return { datos, clips, total: t };
}

// ---------------- servidor local ----------------
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(raiz, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

function volumenMedio(wav) {
  const r = spawnSync('ffmpeg', ['-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr); return m ? +m[1] : -20;
}
function ffmpeg(a) { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status !== 0) throw new Error('ffmpeg falló'); }

function mezclar(video, clips, dur, conMusica, salida) {
  const ent = ['-i', video], fil = [];
  clips.forEach(c => ent.push('-i', c.wav));
  clips.forEach((c, i) => { const ms = Math.round(c.en * 1000), g = (-17 - volumenMedio(c.wav)).toFixed(1); // todas las voces al mismo volumen
    fil.push(`[${i + 1}:a]volume=${g}dB,aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`); });
  let voces = null;
  if (clips.length) { fil.push(`${clips.map((_, i) => `[v${i}]`).join('')}amix=inputs=${clips.length}:normalize=0,apad=whole_dur=${dur.toFixed(2)}[voces]`); voces = '[voces]'; }
  let final;
  if (conMusica) {
    const m = clips.length + 1;
    ent.push('-ss', String(musicaDesdeActual), '-i', musicaActual);
    const sinVoz = quitarVocesMusica ? 'pan=stereo|c0=c0-c1|c1=c1-c0,volume=9dB,' : '';
    fil.push(`[${m}:a]aresample=44100,aformat=channel_layouts=stereo,${sinVoz}volume=${volMusicaActual},afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, dur - 2.5).toFixed(2)}:d=2.5,apad=whole_dur=${dur.toFixed(2)}[mus]`);
    if (voces) {
      fil.push(`[voces]asplit=2[vz1][vz2]`, `[mus][vz1]sidechaincompress=threshold=0.05:ratio=3:attack=20:release=250[musb]`, `[musb][vz2]amix=inputs=2:normalize=0,alimiter=limit=0.95[out]`);
    } else fil.push(`[mus]anull[out]`);
    final = '[out]';
  } else if (voces) { fil.push(`[voces]alimiter=limit=0.95[out]`); final = '[out]'; }
  if (!final) { fs.copyFileSync(video, salida); return; }
  ffmpeg([...ent, '-filter_complex', fil.join(';'), '-map', '0:v', '-map', final, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', dur.toFixed(2), '-movflags', '+faststart', salida]);
}


// Epílogo: un clip real (p. ej. un edit con su canción) que entra en una frase del narrador.
// La voz sigue sobre el clip; transición con zoom, destello blanco, subida y golpe.
function esc(t) { return t.replace(/[\\:']/g, m => '\\' + m).replace(/%/g, '\\%'); }
function textoDraw(txt, { tam, color = 'white', y, ini, fin, borde = 0.009, espacio = 0 }) {
  const fs_ = Math.round(ANCHO * tam), a = `if(lt(t,${ini}),0,if(lt(t,${ini + 0.25}),(t-${ini})/0.25,if(lt(t,${fin - 0.3}),1,max(0,(${fin}-t)/0.3))))`;
  const yy = `${y}+${Math.round(ALTO * 0.012)}*max(0,1-(t-${ini})/0.25)`;
  return `drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${esc(txt)}':fontcolor=${color}:fontsize=${fs_}:borderw=${Math.round(ANCHO * borde)}:bordercolor=black@0.85:shadowcolor=black@0.6:shadowx=0:shadowy=${Math.round(ANCHO * 0.006)}:x=(w-tw)/2:y='${yy}':enable='between(t,${ini},${fin})':alpha='${a}'` + (espacio ? `` : '');
}
function dosLineas(texto) {
  const pal = texto.split(' '); if (pal.length < 3) return [texto];
  let mejor = 1, dif = 1e9;
  for (let i = 1; i < pal.length; i++) { const d = Math.abs(pal.slice(0, i).join(' ').length - pal.slice(i).join(' ').length); if (d < dif) { dif = d; mejor = i; } }
  return [pal.slice(0, mejor).join(' '), pal.slice(mejor).join(' ')];
}
function finalConEpilogo(videoMudo, clips, datos, conMusica, salida) {
  const ep = datos.epilogo, clip = path.resolve(raiz, ep.archivo);
  const dc = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip], { encoding: 'utf8' }).stdout;
  const desde = ep.desde ?? 0, dClip = Math.min(dc - desde, ep.duracion ?? dc);
  // dónde entra: en la primera palabra de la escena indicada (por defecto la última con voz)
  let ini = 0, esc_ = null;
  datos.escenas.forEach((e, i) => { if (e.voz && e.voz.palabras && (ep.escena == null || ep.escena === i)) esc_ = { e, ini }; ini += e.dur; });
  if (!esc_) esc_ = { e: datos.escenas[datos.escenas.length - 1], ini: ini - datos.escenas[datos.escenas.length - 1].dur };
  const pals = esc_.e.voz ? esc_.e.voz.palabras : [];
  const tPal = i => esc_.ini + esc_.e.voz.inicio + pals[i][0];
  const C = pals.length ? tPal(0) - 0.04 : esc_.ini;           // momento del golpe
  const X = 0.5, V0 = C - X / 2;                                  // el clip empieza a verse en V0
  const tFinVoz = pals.length ? esc_.ini + esc_.e.voz.inicio + pals[pals.length - 1][1] : C;
  const total = V0 + dClip;
  // títulos que aparecen cuando el narrador dice cierta palabra
  let titulos = '';
  (ep.titulos || []).forEach((ti, k) => {
    const i = pals.findIndex(p => p[2].toLowerCase().replace(/[^a-záéíóúñ]/g, '').startsWith(ti.palabra.toLowerCase()));
    const tIn = (i >= 0 ? tPal(i) : C + 0.3 * k) - V0, tOut = tFinVoz - V0 + (ti.queda ?? 1.6);
    titulos += ',' + textoDraw(ti.texto, { tam: ti.tam ?? 0.1, color: ti.color || 'white', y: `h*${ti.y ?? 0.14}`, ini: +tIn.toFixed(2), fin: +tOut.toFixed(2) });
  });
  let finalTxt = '';
  if (ep.texto_final) {
    const t0 = +(dClip - (ep.texto_segundos ?? 3.5)).toFixed(2), fs_ = 0.07;
    dosLineas(ep.texto_final).forEach((l, i) => { finalTxt += ',' + textoDraw(l, { tam: fs_, y: `h*0.78+${i * Math.round(ANCHO * fs_ * 1.25)}`, ini: t0, fin: +(dClip + 1).toFixed(2) }); });
  }
  const zIn = 0.5, zOut = 0.9;
  const v = [
    // video animado: corta en C y hace un zoom rápido justo antes
    `[0:v]trim=end=${(V0 + X).toFixed(3)},setpts=PTS-STARTPTS,fps=${FPS},zoompan=z='1+0.14*pow(max(0,(in_time-${(C - zIn).toFixed(3)})/${zIn}),2)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${ANCHO}x${ALTO}:fps=${FPS},setsar=1,format=yuv420p[mv]`,
    // clip real: fondo desenfocado, entra con zoom que se abre
    `[1:v]split[c1][c2];[c1]scale=${ANCHO}:${ALTO}:force_original_aspect_ratio=increase,crop=${ANCHO}:${ALTO},gblur=sigma=40,eq=brightness=-0.14[fondo];` +
    `[c2]scale=${ANCHO}:-2[fr];[fondo][fr]overlay=0:(H-h)/2,fps=${FPS},zoompan=z='1+0.18*pow(max(0,1-in_time/${zOut}),2)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${ANCHO}x${ALTO}:fps=${FPS},setsar=1,format=yuv420p` +
    `${titulos}${finalTxt},fade=t=out:st=${(dClip - 0.6).toFixed(2)}:d=0.6[cv]`,
    `[mv][cv]xfade=transition=fadewhite:duration=${X}:offset=${V0.toFixed(3)}[ov]`,
  ];
  // audio: voces + música (se apaga antes del golpe) + subida/golpe + canción del clip
  const ent = ['-i', videoMudo, '-ss', String(desde), '-t', dClip.toFixed(2), '-i', clip];
  const a = []; let n = 2; const mezcla = [];
  clips.forEach((c, i) => {
    ent.push('-i', c.wav); const ms = Math.round(c.en * 1000), g = (-17 - volumenMedio(c.wav)).toFixed(1);
    a.push(`[${n}:a]volume=${g}dB,aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`); mezcla.push(`[v${i}]`); n++;
  });
  if (conMusica && musicaActual) {
    ent.push('-i', musicaActual);
    a.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${volMusicaActual},afade=t=in:st=0:d=1,afade=t=out:st=${(C - 1.2).toFixed(2)}:d=1.15[mus]`);
    mezcla.push('[mus]'); n++;
  }
  const imp = path.join(TMP, 'impacto.wav');
  if (!fs.existsSync(imp)) spawnSync('python3', ['-I', path.join(raiz, 'musica', 'impacto.py'), imp]);
  ent.push('-i', imp); const msI = Math.round((C - 1.2) * 1000);
  a.push(`[${n}:a]aresample=44100,volume=${ep.volumen_golpe ?? 0.55},adelay=${msI}|${msI}[imp]`); mezcla.push('[imp]'); n++;
  const msC = Math.round(V0 * 1000), bajo = ep.volumen_bajo ?? 0.32, tSube = Math.max(0, tFinVoz - V0 + 0.15);
  a.push(`[1:a]aresample=44100,aformat=channel_layouts=stereo,volume='if(lt(t,${tSube.toFixed(2)}),${bajo},min(1,${bajo}+(t-${tSube.toFixed(2)})/0.7*(1-${bajo})))':eval=frame,` +
    `afade=t=in:st=0:d=0.2,afade=t=out:st=${(dClip - 1.2).toFixed(2)}:d=1.2,adelay=${msC}|${msC}[can]`); mezcla.push('[can]');
  a.push(`${mezcla.join('')}amix=inputs=${mezcla.length}:normalize=0,apad=whole_dur=${total.toFixed(2)},alimiter=limit=0.95[oa]`);
  ffmpeg([...ent, '-filter_complex', [...v, ...a].join(';'), '-map', '[ov]', '-map', '[oa]', '-t', total.toFixed(2),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', salida]);
}
(async () => {
  const original = JSON.parse(fs.readFileSync(path.join(raiz, guion), 'utf8'));
  const { datos, clips } = procesarVoces(JSON.parse(JSON.stringify(original)));
  const procesado = path.join(TMP, nombre + '.json');
  fs.writeFileSync(procesado, JSON.stringify(datos));
  const rel = path.relative(raiz, procesado).split(path.sep).join('/');
  if (clips.length) console.log(`Voces: ${clips.length} frases generadas`);

  const videoMudo = path.join(TMP, nombre + '-mudo.mp4');
  let dur;
  if (sinRender && fs.existsSync(videoMudo) && !vista) {
    dur = datos.escenas.reduce((a, e) => a + e.dur, 0);
  } else {
    await new Promise(r => server.listen(0, r));
    const html = { cine: 'escena-cine.html', cubo: 'escena-cubo.html' }[datos.motor] || 'escena.html';
    const url = `http://127.0.0.1:${server.address().port}/${html}?render&guion=${encodeURIComponent(rel)}`;
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error('Error en la escena:', e.message));
    await page.goto(url);
    await page.waitForFunction('window.LISTO === true', null, { timeout: 60000 });
    dur = await page.evaluate('window.DURACION');

    if (vista) {
      const tiempos = opt('tiempos', null);
      const lista = tiempos ? tiempos.split(',').map(Number) : Array.from({ length: 8 }, (_, i) => (i + 0.5) * dur / 8);
      for (let i = 0; i < lista.length; i++) {
        await page.evaluate(t => window.renderFrame(t), lista[i]);
        await page.screenshot({ path: path.join(SAL, `${nombre}-vista-${i + 1}.png`) });
      }
      console.log(`Listo: ${lista.length} capturas en salida/ (duración ${dur.toFixed(1)} s)`);
      await browser.close(); server.close(); return;
    }
    const proc = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', videoMudo], { stdio: ['pipe', 'ignore', 'inherit'] });
    const total = Math.round(dur * FPS);
    for (let i = 0; i < total; i++) {
      await page.evaluate(t => window.renderFrame(t), i / FPS);
      const img = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!proc.stdin.write(img)) await new Promise(r => proc.stdin.once('drain', r));
      if (i % FPS === 0) process.stdout.write(`\r${Math.round(i / total * 100)}%`);
    }
    proc.stdin.end();
    await new Promise(r => proc.on('close', r));
    await browser.close(); server.close();
  }

  const salida = path.join(SAL, `${nombre}.mp4`);
  if (datos.musica_original && !musica) {
    // música propia generada por código, por secciones del guion (sin derechos de terceros)
    let t = 0; const secciones = [];
    for (const e of datos.escenas) { if (e.seccion) secciones.push([e.seccion, +t.toFixed(2)]); t += e.dur; }
    const plan = path.join(TMP, nombre + '-musica.json'), wavM = path.join(TMP, nombre + '-musica.wav');
    const golpes = [], cortes = []; let tt = 0;
    for (const e of datos.escenas) { if (e.golpeT != null) golpes.push(+(tt + e.golpeT).toFixed(3)); if (tt > 0) cortes.push(+tt.toFixed(3)); tt += e.dur; }
    fs.writeFileSync(plan, JSON.stringify({ dur, secciones: secciones.length ? secciones : [['intro', 0]], estilo: datos.epico ? 'epico' : undefined, golpes, cortes }));
    const r = spawnSync('python3', ['-I', path.join(raiz, 'musica', 'generar.py'), plan, wavM], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('No se pudo generar la música');
    musicaActual = wavM; volMusicaActual = datos.volumen_musica ?? 0.32; musicaDesdeActual = 0;
    const can = datos.cancion;
    if (can && can.archivo) {
      // una canción entra en una sección (p. ej. el clímax) y reemplaza la música generada
      const tIn = (secciones.find(x => x[0] === (can.entra_en || 'climax')) || [0, 0])[1];
      const wavC = path.join(TMP, nombre + '-musica-cancion.wav'), ms = Math.round(tIn * 1000);
      const g = ((can.volumen ?? 0.45) / volMusicaActual).toFixed(3);
      ffmpeg(['-i', wavM, '-ss', String(can.desde ?? 0), '-i', path.resolve(raiz, can.archivo), '-filter_complex',
        `[0:a]afade=t=out:st=${Math.max(0, tIn - 0.4).toFixed(2)}:d=1.2[a];` +
        `[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${g},afade=t=in:st=0:d=0.3,adelay=${ms}|${ms}[b];` +
        `[a][b]amix=inputs=2:normalize=0:duration=first,apad=whole_dur=${dur.toFixed(2)}[o]`, '-map', '[o]', '-t', dur.toFixed(2), wavC]);
      musicaActual = wavC;
    }
    mezclar(videoMudo, clips, dur, false, path.join(SAL, `${nombre}-solo-voces.mp4`));
    mezclar(videoMudo, clips, dur, true, salida);
  } else {
    mezclar(videoMudo, clips, dur, false, salida);
  }
  if (datos.epilogo) {
    finalConEpilogo(videoMudo, clips, datos, !!musicaActual, salida);
    if (fs.existsSync(path.join(SAL, `${nombre}-solo-voces.mp4`))) finalConEpilogo(videoMudo, clips, datos, false, path.join(SAL, `${nombre}-solo-voces.mp4`));
  }
  console.log(`\rListo: ${salida}`);
  if (musica) {
    const conM = path.join(SAL, `${nombre}-con-musica.mp4`);
    mezclar(videoMudo, clips, dur, true, conM);
    console.log(`Listo: ${conM}`);
  }
})();
