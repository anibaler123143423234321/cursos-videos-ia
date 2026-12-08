import fs from 'node:fs';
import path from 'node:path';

export const texto = e => String((e && e.message) || e);

export const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8',
};

export function json(res, codigo, datos) {
  const cuerpo = JSON.stringify(datos);
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
}

export function leerJson(req, limite = 2 << 20) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', d => {
      tam += d.length;
      if (tam > limite) { reject(new Error('Petición demasiado grande')); req.destroy(); } else partes.push(d);
    });
    req.on('end', () => {
      try { resolve(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); }
      catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

export function enviarArchivo(req, res, f, { descarga } = {}) {
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  const tam = fs.statSync(f).size;
  const tipo = TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream';
  const cab = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (descarga) cab['Content-Disposition'] = `attachment; filename="${descarga}"`;
  const rango = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (rango) {
    const a = rango[1] ? parseInt(rango[1], 10) : 0;
    const z = rango[2] ? Math.min(parseInt(rango[2], 10), tam - 1) : tam - 1;
    res.writeHead(206, { ...cab, 'Content-Range': `bytes ${a}-${z}/${tam}`, 'Content-Length': z - a + 1 });
    fs.createReadStream(f, { start: a, end: z }).pipe(res);
  } else {
    res.writeHead(200, { ...cab, 'Content-Length': tam });
    fs.createReadStream(f).pipe(res);
  }
}
