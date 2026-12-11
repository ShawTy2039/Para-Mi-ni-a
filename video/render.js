// Uso:
//   node render.js guiones/el-reloj.json            -> salida/el-reloj.mp4
//   node render.js guiones/el-reloj.json --musica cancion.mp3
//   node render.js guiones/el-reloj.json --vista     -> solo capturas de prueba (rápido)
//   node render.js guion.json --vista --tiempos 1,5.5,10  -> capturas en esos segundos
//   Opciones: --fps 30  --ancho 1080  (alto = ancho * 16/9)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const guion = args.find(a => a.endsWith('.json')) || 'guiones/el-reloj.json';
const FPS = +opt('fps', 30);
const ANCHO = +opt('ancho', 1080);
const ALTO = Math.round(ANCHO * 16 / 9 / 2) * 2;
const musica = opt('musica', null);
const vista = args.includes('--vista');
const raiz = __dirname;
const nombre = path.basename(guion, '.json');
fs.mkdirSync(path.join(raiz, 'salida'), { recursive: true });

const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(raiz, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const datos = JSON.parse(fs.readFileSync(path.join(raiz, guion), 'utf8'));
  const html = datos.motor === 'cine' ? 'escena-cine.html' : 'escena.html';
  const url = `http://127.0.0.1:${server.address().port}/${html}?render&guion=${encodeURIComponent(guion)}`;
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('Error en la escena:', e.message));
  await page.goto(url);
  await page.waitForFunction('window.LISTO === true', null, { timeout: 60000 });
  const dur = await page.evaluate('window.DURACION');

  if (vista) {
    const tiempos = opt('tiempos', null);
    const lista = tiempos ? tiempos.split(',').map(Number) : Array.from({ length: 8 }, (_, i) => (i + 0.5) * dur / 8);
    const n = lista.length;
    for (let i = 0; i < n; i++) {
      const t = lista[i];
      await page.evaluate(t => window.renderFrame(t), t);
      await page.screenshot({ path: path.join(raiz, 'salida', `${nombre}-vista-${i + 1}.png`) });
      console.log('t=' + t.toFixed(1));
    }
    console.log(`Listo: ${n} capturas en salida/`);
  } else {
    const salida = path.join(raiz, 'salida', `${nombre}.mp4`);
    const ff = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
    if (musica) ff.push('-i', musica);
    ff.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart');
    if (musica) ff.push('-c:a', 'aac', '-b:a', '192k', '-af', `afade=t=out:st=${Math.max(0, dur - 1.5)}:d=1.5`, '-shortest');
    ff.push(salida);
    const proc = spawn('ffmpeg', ff, { stdio: ['pipe', 'ignore', 'inherit'] });
    const total = Math.round(dur * FPS);
    for (let i = 0; i < total; i++) {
      await page.evaluate(t => window.renderFrame(t), i / FPS);
      const img = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!proc.stdin.write(img)) await new Promise(r => proc.stdin.once('drain', r));
      if (i % FPS === 0) process.stdout.write(`\r${Math.round(i / total * 100)}%`);
    }
    proc.stdin.end();
    await new Promise(r => proc.on('close', r));
    console.log(`\rListo: ${salida}`);
  }
  await browser.close();
  server.close();
})();
