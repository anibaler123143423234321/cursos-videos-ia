// Generación y captura gratuita de imágenes reales para láminas y Hyperframes:
//   1. IA gratis: Cloudflare Workers AI (FLUX.1 schnell, 10,000 Neurons/día), Hugging Face Space (FLUX.1 schnell) o API OpenAI-compatible
//   2. Captura real de web (1920x1080) con Playwright usando perfil persistente (sirve para Gmail, Drive, webs)
//   3. Captura real de pantalla del equipo (Windows DPI-aware / macOS screencapture)
//   4. Búsqueda gratuita de fotos reales en Wikimedia Commons (sin API key)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { abrirPerfilNavegador } from '../motor/navegador.mjs';
import { elegirDiseno } from '../motor/diapos-auto.js';
import { pedirJsonIA } from './ia.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(WEB, '..');
const PERFIL_WEB = path.join(RAIZ, 'navegador-perfil');
const MAX_BYTES = 15 * 1024 * 1024;
const ESPERA_IA_MS = 120000;
const CF_MODELO_DEFECTO = '@cf/black-forest-labs/flux-1-schnell';
const HF_SPACE_DEFECTO = 'https://black-forest-labs-flux-1-schnell.hf.space';

let perfilEnUso = false;

export function estadoImagenes(env = process.env) {
  const cloudflare = !!(String(env.CLOUDFLARE_ACCOUNT_ID || '').trim() && String(env.CLOUDFLARE_API_TOKEN || '').trim());
  const openai = !!(String(env.IA_IMAGEN_URL || '').trim() && String(env.IA_IMAGEN_MODELO || '').trim());
  const huggingface = true; // Space público FLUX.1 schnell (HF_TOKEN opcional)
  return {
    cloudflare,
    openai,
    huggingface,
    iaLista: cloudflare || openai,
    wikimedia: true,
    capturaWeb: true,
    capturaPantalla: process.platform === 'win32' || process.platform === 'darwin',
    perfilAbierto: perfilEnUso,
    perfilExiste: fs.existsSync(PERFIL_WEB),
  };
}

export function detectarImagen(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf.slice(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export const aDataUrl = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;

export function normalizarUrlHttp(raw) {
  const s = String(raw || '').trim();
  if (!s) throw new Error('Escribe la dirección web (URL) que quieres capturar');
  if (/^(javascript|data|file|about|chrome):/i.test(s) || (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s))) {
    throw new Error('Solo se permiten direcciones http:// o https://');
  }
  const conProto = /^https?:\/\//i.test(s) ? s : `${/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(s) ? 'http' : 'https'}://${s}`;
  let u;
  try { u = new URL(conProto); } catch { throw new Error('Esa dirección web no es válida'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Solo se permiten direcciones http:// o https://');
  return u.href;
}

async function fetchConLimite(url, opciones = {}, ms = ESPERA_IA_MS, signal = null) {
  const timeout = AbortSignal.timeout(ms);
  const señal = signal ? AbortSignal.any([timeout, signal]) : timeout;
  const r = await fetch(url, { ...opciones, signal: señal });
  return r;
}

function verificarCancelacion(signal) {
  if (!signal || !signal.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  const error = new Error('Generación detenida por el usuario.');
  error.name = 'AbortError';
  throw error;
}

export async function descargarImagenSegura(urlRaw, signal = null) {
  const url = normalizarUrlHttp(urlRaw);
  const r = await fetchConLimite(url, { headers: { 'User-Agent': 'EstudioClasesUSS/1.0 (https://uss.edu.pe)' } }, 45000, signal);
  if (!r.ok) throw new Error(`No pude descargar la imagen (HTTP ${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('La imagen pesa más de 15 MB');
  const info = detectarImagen(buf);
  if (!info) throw new Error('El enlace no devolvió una imagen JPG, PNG o WebP válida');
  return { buffer: buf, ...info };
}

// ---- 1A. Cloudflare Workers AI (FLUX.1 schnell · gratis 10,000 Neurons/día)
async function generarCloudflare({ prompt, pasos = 6, env, timeoutMs = ESPERA_IA_MS, signal = null }) {
  const cuenta = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const token = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!cuenta || !token) throw new Error('Configura tu Account ID y API Token de Cloudflare en Ajustes');
  const modelo = String(env.CLOUDFLARE_IMAGEN_MODELO || CF_MODELO_DEFECTO).trim();
  const steps = Math.min(8, Math.max(1, Number(pasos) || 6));
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cuenta)}/ai/run/${modelo}`;
  const endpointPublico = `https://api.cloudflare.com/client/v4/accounts/${cuenta.slice(0, 6)}…/ai/run/${modelo}`;
  const t0 = Date.now();
  const r = await fetchConLimite(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: String(prompt).slice(0, 2000), steps }),
  }, timeoutMs, signal);
  const ct = String(r.headers.get('content-type') || '');
  if (!r.ok) {
    const cuerpo = await r.text().catch(() => '');
    let msg = cuerpo;
    try { const j = JSON.parse(cuerpo); msg = (j.errors && j.errors[0] && j.errors[0].message) || j.error || cuerpo; } catch {}
    const pista = r.status === 401 || r.status === 403
      ? ' (el token necesita permisos «Workers AI: Read» y «Workers AI: Edit»; usa «Create a Workers AI API Token» en Workers AI › Use REST API)'
      : r.status === 429 ? ' (llegaste al límite diario gratuito; vuelve mañana o usa otro proveedor)' : '';
    const err = new Error(`Cloudflare AI: HTTP ${r.status}${pista} · ${String(msg).slice(0, 200)}`);
    err.httpStatus = r.status;
    err.duracionMs = Date.now() - t0;
    throw err;
  }
  let buf;
  if (/^image\//.test(ct)) {
    buf = Buffer.from(await r.arrayBuffer());
  } else {
    const j = await r.json();
    const b64 = j && j.result && (j.result.image || j.result.b64_json);
    if (!b64) throw new Error('Cloudflare no devolvió datos de imagen');
    buf = Buffer.from(String(b64).replace(/^data:image\/[^;]+;base64,/, ''), 'base64');
  }
  const info = detectarImagen(buf);
  if (!info) throw new Error('Cloudflare devolvió un archivo de imagen inválido');
  return {
    buffer: buf,
    ...info,
    proveedor: 'Cloudflare FLUX.1 (gratis)',
    modelo,
    endpoint: endpointPublico,
    pasos: steps,
    httpStatus: r.status,
    duracionMs: Date.now() - t0,
    tamanoKB: Math.round(buf.length / 1024),
  };
}

// ---- 1B. Hugging Face Space público (FLUX.1 schnell vía Gradio SSE)
async function generarHuggingFace({ prompt, ancho = 1280, alto = 720, pasos = 4, env, timeoutMs = ESPERA_IA_MS, signal = null }) {
  const space = String(env.HF_IMAGEN_SPACE || HF_SPACE_DEFECTO).trim().replace(/\/+$/, '');
  const token = String(env.HF_TOKEN || '').trim();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const w = Math.max(512, Math.min(1536, Math.round(ancho / 8) * 8));
  const h = Math.max(512, Math.min(1536, Math.round(alto / 8) * 8));
  const steps = Math.min(8, Math.max(1, Number(pasos) || 4));
  const t0 = Date.now();
  const r = await fetchConLimite(`${space}/gradio_api/call/infer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ data: [String(prompt).slice(0, 1500), 0, true, w, h, steps] }),
  }, timeoutMs, signal);
  if (!r.ok) {
    const det = (await r.text().catch(() => '')).slice(0, 180);
    const err = new Error(`Hugging Face FLUX: HTTP ${r.status}${det ? ` · ${det}` : ''}`);
    err.httpStatus = r.status;
    err.duracionMs = Date.now() - t0;
    throw err;
  }
  const { event_id: id } = await r.json();
  if (!id) throw new Error('Hugging Face no devolvió event_id');
  const sse = await (await fetchConLimite(`${space}/gradio_api/call/infer/${id}`, { headers }, timeoutMs, signal)).text();
  const eventos = [...sse.matchAll(/event:\s*(\w+)\s*\ndata:\s*(.*)/g)];
  const ultimo = eventos[eventos.length - 1];
  if (!ultimo || ultimo[1] !== 'complete') {
    const errTxt = ultimo ? String(ultimo[2] || '').replace(/^"|"$/g, '') : sse.slice(0, 180);
    const pista = /quota/i.test(errTxt) ? ' (cuota diaria ZeroGPU agotada en Hugging Face; usa Cloudflare o captura real)' : '';
    throw new Error(`Hugging Face FLUX falló${pista}${errTxt && errTxt !== 'null' ? `: ${errTxt}` : ''}`);
  }
  const [archivo] = JSON.parse(ultimo[2]);
  const url = archivo && (archivo.url || `${space}/gradio_api/file=${archivo.path}`);
  if (!url) throw new Error('Hugging Face no devolvió la URL de la imagen');
  const img = await descargarImagenSegura(url, signal);
  return {
    ...img,
    proveedor: 'Hugging Face FLUX.1',
    modelo: 'FLUX.1-schnell (Gradio)',
    endpoint: `${space}/gradio_api/call/infer`,
    pasos: steps,
    httpStatus: 200,
    duracionMs: Date.now() - t0,
    tamanoKB: Math.round(img.buffer.length / 1024),
  };
}

// ---- 1C. Proveedor OpenAI Images compatible (Together, OpenAI, ComfyUI/A1111 bridge, etc.)
async function generarOpenAICompatible({ prompt, ancho = 1280, alto = 720, env, signal = null }) {
  const base = String(env.IA_IMAGEN_URL || '').trim().replace(/\/+$/, '');
  const key = String(env.IA_IMAGEN_KEY || '').trim();
  const modelo = String(env.IA_IMAGEN_MODELO || '').trim();
  if (!base || !modelo) throw new Error('Configura Dirección y Modelo en Ajustes › Generación de imágenes');
  const t0 = Date.now();
  const r = await fetchConLimite(`${base}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model: modelo, prompt: String(prompt).slice(0, 2000), n: 1, size: `${ancho}x${alto}`, response_format: 'b64_json' }),
  }, ESPERA_IA_MS, signal);
  if (!r.ok) {
    const det = (await r.text().catch(() => '')).slice(0, 200);
    const err = new Error(`API de imagen: HTTP ${r.status} · ${det}`);
    err.httpStatus = r.status;
    err.duracionMs = Date.now() - t0;
    throw err;
  }
  const j = await r.json();
  const item = j && Array.isArray(j.data) && j.data[0];
  if (!item) throw new Error('El proveedor de imagen no devolvió resultados');
  if (item.b64_json) {
    const buf = Buffer.from(item.b64_json, 'base64');
    const info = detectarImagen(buf);
    if (!info) throw new Error('El proveedor devolvió una imagen inválida');
    return {
      buffer: buf,
      ...info,
      proveedor: modelo,
      modelo,
      endpoint: `${base}/images/generations`,
      httpStatus: r.status,
      duracionMs: Date.now() - t0,
      tamanoKB: Math.round(buf.length / 1024),
    };
  }
  if (item.url) {
    const img = await descargarImagenSegura(item.url, signal);
    return {
      ...img,
      proveedor: modelo,
      modelo,
      endpoint: `${base}/images/generations`,
      httpStatus: r.status,
      duracionMs: Date.now() - t0,
      tamanoKB: Math.round(img.buffer.length / 1024),
    };
  }
  throw new Error('Formato de respuesta de imagen no soportado');
}

export async function generarImagenIA({ prompt, proveedor = 'auto', ancho = 1280, alto = 720, pasos = 6, env = process.env, signal = null }) {
  const texto = String(prompt || '').trim();
  if (!texto) throw new Error('Escribe una descripción (prompt) para generar la imagen');
  const p = String(proveedor || 'auto').toLowerCase();
  const mapa = {
    cloudflare: () => generarCloudflare({ prompt: texto, pasos, env, signal }),
    openai: () => generarOpenAICompatible({ prompt: texto, ancho, alto, env, signal }),
    huggingface: () => generarHuggingFace({ prompt: texto, ancho, alto, pasos, env, signal }),
  };
  if (p !== 'auto') {
    if (!mapa[p]) throw new Error(`Proveedor de imagen desconocido: ${proveedor}`);
    return mapa[p]();
  }
  const est = estadoImagenes(env);
  const orden = [
    ...(est.cloudflare ? ['cloudflare'] : []),
    ...(est.openai ? ['openai'] : []),
    'huggingface',
  ];
  let ultimoErr;
  for (const k of orden) {
    try { return await mapa[k](); } catch (e) {
      if (signal && signal.aborted) throw e;
      ultimoErr = e;
    }
  }
  throw ultimoErr || new Error('No se pudo generar la imagen');
}

// ---- 2A. Búsqueda gratuita de fotos reales en Openverse (Creative Commons, sin API key)
export async function buscarFotosOpenverse(consulta, signal = null) {
  const q = String(consulta || '').trim();
  if (!q) throw new Error('Escribe qué foto quieres buscar');
  const params = new URLSearchParams({
    q,
    category: 'photograph',
    aspect_ratio: 'wide',
    mature: 'false',
    page_size: '15',
  });
  const r = await fetchConLimite(`https://api.openverse.org/v1/images/?${params}`, {
    headers: { 'User-Agent': 'EstudioClasesUSS/1.0 (https://uss.edu.pe)', Accept: 'application/json' },
  }, 15000, signal);
  if (!r.ok) throw new Error(`Openverse respondió HTTP ${r.status}`);
  const j = await r.json();
  return (Array.isArray(j && j.results) ? j.results : [])
    .filter(x => x && x.url && /^https?:\/\//i.test(x.url) && (x.width || 0) >= 700 && (x.height || 0) >= 400)
    .map(x => ({
      titulo: String(x.title || '').trim(),
      thumb: x.thumbnail || x.url,
      url: x.url,
      ancho: Number(x.width) || 1280,
      alto: Number(x.height) || 720,
      fuente: 'Openverse',
    }));
}

// ---- 2B. Búsqueda gratuita de fotos reales en Wikimedia Commons (sin API key)
export async function buscarFotosGratis(consulta, signal = null) {
  const q = String(consulta || '').trim();
  if (!q) throw new Error('Escribe qué foto quieres buscar');
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${q} filetype:bitmap`,
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|mime|size',
    iiurlwidth: '1280',
    format: 'json',
    origin: '*',
  });
  const r = await fetchConLimite(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { 'User-Agent': 'EstudioClasesUSS/1.0 (https://uss.edu.pe)' },
  }, 20000, signal);
  if (!r.ok) throw new Error(`Wikimedia Commons respondió HTTP ${r.status}`);
  const j = await r.json();
  const pags = Object.values((j && j.query && j.query.pages) || {});
  return pags.map(p => {
    const info = p.imageinfo && p.imageinfo[0];
    if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime || '')) return null;
    if ((info.width || 0) < 500 || (info.height || 0) < 300) return null;
    return {
      titulo: String(p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
      thumb: info.thumburl || info.url,
      url: info.thumburl || info.url,
      ancho: info.width,
      alto: info.height,
    };
  }).filter(Boolean).slice(0, 9);
}

// ---- 3. Captura real de web con Playwright (1920x1080) usando perfil persistente
export async function capturarUrlWeb({ url, esperarMs = 1200, ancho = 1920, alto = 1080 }) {
  const destino = normalizarUrlHttp(url);
  if (perfilEnUso) throw new Error('Cierra primero la ventana del navegador de inicio de sesión para capturar.');
  fs.mkdirSync(PERFIL_WEB, { recursive: true });
  perfilEnUso = true;
  let ctx;
  try {
    ctx = await abrirPerfilNavegador(PERFIL_WEB, {
      headless: true,
      viewport: { width: ancho, height: alto },
      locale: 'es-PE',
    });
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto(destino, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    if (esperarMs > 0) await new Promise(r => setTimeout(r, Math.min(8000, esperarMs)));
    const buf = Buffer.from(await page.screenshot({ type: 'png' }));
    return { buffer: buf, ext: 'png', mime: 'image/png', urlFinal: page.url() };
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    perfilEnUso = false;
  }
}

// Abre el navegador visible una vez para que el docente inicie sesión (p. ej. Gmail o Aula Virtual)
export async function abrirNavegadorSesion(url = 'https://mail.google.com') {
  const destino = normalizarUrlHttp(url);
  if (perfilEnUso) throw new Error('Ya hay una ventana del navegador abierta para iniciar sesión.');
  fs.mkdirSync(PERFIL_WEB, { recursive: true });
  perfilEnUso = true;
  const ctx = await abrirPerfilNavegador(PERFIL_WEB, {
    headless: false,
    viewport: { width: 1280, height: 800 },
    locale: 'es-PE',
  });
  ctx.on('close', () => { perfilEnUso = false; });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.goto(destino, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  return { ok: true };
}

// ---- 4. Captura real de pantalla del equipo (Windows DPI-aware / macOS)
export async function capturarPantallaLocal({ demoraMs = 0 } = {}) {
  const espera = Math.max(0, Math.min(10000, Number(demoraMs) || 0));
  if (espera > 0) await new Promise(r => setTimeout(r, espera));
  const tmp = path.join(os.tmpdir(), `estudio-cap-${crypto.randomBytes(6).toString('hex')}.png`);
  try {
    if (process.platform === 'win32') {
      const rutaEsc = tmp.replace(/'/g, "''");
      const ps = [
        'Add-Type -AssemblyName System.Windows.Forms',
        'Add-Type -AssemblyName System.Drawing',
        "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class DpiWin { [DllImport(\"user32.dll\")] public static extern bool SetProcessDPIAware(); }'",
        '[void][DpiWin]::SetProcessDPIAware()',
        '$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds',
        '$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height',
        '$g = [System.Drawing.Graphics]::FromImage($bmp)',
        '$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)',
        `$bmp.Save('${rutaEsc}', [System.Drawing.Imaging.ImageFormat]::Png)`,
        '$g.Dispose(); $bmp.Dispose()',
      ].join('; ');
      const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      if (r.status !== 0 || !fs.existsSync(tmp)) throw new Error((r.stderr || r.stdout || 'No se pudo capturar la pantalla').trim().slice(0, 200));
    } else if (process.platform === 'darwin') {
      const r = spawnSync('screencapture', ['-x', '-t', 'png', tmp], { encoding: 'utf8', timeout: 15000 });
      if (r.status !== 0 || !fs.existsSync(tmp)) throw new Error((r.stderr || 'No se pudo capturar la pantalla (revisa permiso Grabación de pantalla)').trim().slice(0, 200));
    } else {
      throw new Error('La captura automática de escritorio solo funciona en Windows o Mac');
    }
    const buf = fs.readFileSync(tmp);
    const info = detectarImagen(buf);
    if (!info) throw new Error('La captura no generó una imagen válida');
    return { buffer: buf, ...info };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// ---- 5. Guardado seguro en la clase (laminas/ o hyperframes/assets/)
export function guardarImagenClase({ raiz = RAIZ, slug, destino, buffer }) {
  const info = detectarImagen(buffer);
  if (!info) throw new Error('Imagen inválida: debe ser JPG, PNG o WebP');
  if (buffer.length > MAX_BYTES) throw new Error('La imagen pesa más de 15 MB');
  const limpio = String(destino || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const esHf = /^hyperframes\/assets\/(l\d{2})\.(jpg|jpeg|png|webp)$/i.exec(limpio);
  const esLam = /^laminas\/([a-z0-9_-]+)\.(jpg|jpeg|png|webp)$/i.exec(limpio);
  if (!esHf && !esLam) throw new Error('Ruta de destino no permitida para la imagen');

  const baseDir = esHf ? path.join(raiz, 'clases', slug, 'hyperframes', 'assets') : path.join(raiz, 'clases', slug, 'laminas');
  const baseNombre = esHf ? esHf[1] : esLam[1];
  const relFinal = esHf ? `hyperframes/assets/${baseNombre}.${info.ext}` : `laminas/${baseNombre}.${info.ext}`;
  const absFinal = path.join(raiz, 'clases', slug, ...relFinal.split('/'));

  fs.mkdirSync(baseDir, { recursive: true });
  for (const f of fs.readdirSync(baseDir)) {
    if (f.replace(/\.[^.]+$/, '') === baseNombre) fs.rmSync(path.join(baseDir, f), { force: true });
  }
  const tmp = `${absFinal}.tmp-${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, absFinal);
  return { ruta: relFinal, ...info };
}

export function decodificarDataUrl(dataUrl) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!m) throw new Error('Formato de imagen inválido (usa JPG, PNG o WebP)');
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  const info = detectarImagen(buf);
  if (!info) throw new Error('La imagen está dañada o no es JPG, PNG o WebP');
  if (buf.length > MAX_BYTES) throw new Error('La imagen pesa más de 15 MB');
  return { buffer: buf, ...info };
}

// ---- 6. Ilustración automática de clases HTML con imágenes reales (cero clics del docente)
const TIPOS_CON_FOTO_AUTO = new Set(['portada', 'idea', 'definicion', 'pregunta', 'lista', 'ruta']);
const PRIORIDAD_FOTO_AUTO = { portada: 100, idea: 80, definicion: 75, pregunta: 70, ruta: 65, lista: 55 };
const STOP_ES = new Set([
  'para', 'como', 'sobre', 'desde', 'hasta', 'entre', 'hacia', 'segun', 'donde', 'cuando', 'porque',
  'este', 'esta', 'estos', 'estas', 'unos', 'unas', 'todo', 'toda', 'todos', 'todas', 'cada', 'pero',
  'mas', 'menos', 'muy', 'bien', 'aqui', 'ahora', 'hoy', 'clase', 'sesion', 'tema', 'paso', 'pasos',
  'guia', 'curso', 'modulo', 'bloque', 'diapositiva', 'aprende', 'aprendiste', 'veremos', 'vamos',
  'usar', 'usando', 'hacer', 'hacerlo', 'clave', 'claves', 'idea', 'ideas', 'ejemplo', 'ejemplos',
  'basico', 'intermedio', 'avanzado', 'introduccion', 'practica', 'resumen', 'cierre', 'inicio',
]);
const MAPA_VISUAL_ES = [
  [/\b(html5?|css3?|javascript|flexbox|grid|frontend|pagina\s+web|sitio\s+web|dise[ñn]o\s+web|navegador|github|copilot|visual\s+studio|vs\s*code)/i,
    ['coding laptop screen', 'software developer desk', 'computer programming monitor', 'web design workspace', 'developer typing keyboard']],
  [/\b(inteligencia\s+artificial|ia\b|chatgpt|gemini|claude|prompt|machine\s+learning|llm)/i,
    ['artificial intelligence technology', 'laptop workspace modern', 'futuristic computer screen', 'data technology office', 'digital innovation desk']],
  [/\b(programaci[oó]n|c[oó]digo|python|java|php|algoritmo|software|desarrollo|api)/i,
    ['computer programming code', 'developer laptop desk', 'software engineering monitor', 'coding keyboard office', 'programmer workspace']],
  [/\b(gmail|correo|email|bandeja|mensaje|firma\s+electr[oó]nica)/i,
    ['typing email laptop', 'modern office laptop desk', 'person working computer', 'clean desk notebook laptop', 'digital communication office']],
  [/\b(excel|hoja\s+de\s+c[aá]lculo|sheets|tablas\s+din[aá]micas|f[oó]rmulas|estad[ií]stica|gr[aá]ficos|datos)/i,
    ['data analytics laptop', 'spreadsheet computer screen', 'business charts desk', 'office computer analytics', 'laptop workspace desk']],
  [/\b(word|docs|documento|redacci[oó]n|informe|tesis|escritura|texto)/i,
    ['writing laptop desk', 'notebook laptop office', 'typing keyboard document', 'study desk computer', 'modern office writing']],
  [/\b(powerpoint|slides|presentaci[oó]n|diapositiva|exponer)/i,
    ['business presentation screen', 'meeting room laptop', 'office presentation desk', 'conference laptop screen', 'modern classroom projector']],
  [/\b(google\s+drive|onedrive|nube|cloud|carpetas|archivos|compartir)/i,
    ['cloud computing server', 'laptop desk workspace', 'digital files computer', 'modern office team laptop', 'technology network server']],
  [/\b(canva|figma|photoshop|ilustraci[oó]n|dise[ñn]o\s+gr[aá]fico|ux|ui|interfaz)/i,
    ['graphic design workspace', 'creative studio monitor', 'designer laptop desk', 'ui design computer', 'modern creative office']],
  [/\b(windows|sistema\s+operativo|escritorio|computadora|pc|hardware|teclado)/i,
    ['desktop computer workspace', 'modern monitor desk', 'computer keyboard office', 'clean pc workstation', 'office desk computer']],
  [/\b(ciberseguridad|seguridad|contrase[ñn]a|phishing|privacidad|virus|antivirus)/i,
    ['cybersecurity laptop', 'server room technology', 'computer security screen', 'network cables server', 'digital privacy laptop']],
  [/\b(base\s+de\s+datos|sql|mysql|postgres|servidor|redes|internet|dns|wifi)/i,
    ['server room rack', 'data center technology', 'network cables computer', 'database programmer laptop', 'fiber optics network']],
  [/\b(emprendimiento|emprendedor|innovaci[oó]n|startup|modelo\s+de\s+negocio|propuesta\s+de\s+valor|validaci[oó]n|prototipo|canvas|oportunidad\s+de\s+negocio)/i,
    ['startup founders sketching business model on glass whiteboard', 'entrepreneur reviewing product prototype at wooden studio table', 'business team analyzing customer feedback with sticky notes', 'founder presenting startup growth metrics on tablet', 'modern coworking workshop brainstorming session']],
  [/\b(marketing|redes\s+sociales|ventas|negocio|empresa|gesti[oó]n|liderazgo)/i,
    ['office team meeting laptop', 'business strategy desk', 'modern office collaboration', 'digital marketing laptop', 'coworking space desk']],
  [/\b(contabilidad|finanzas|presupuesto|econom[ií]a|impuestos|costos)/i,
    ['financial analysis laptop', 'accounting calculator desk', 'business office desk', 'finance charts computer', 'modern office finance']],
  [/\b(medicina|salud|enfermer[ií]a|anatom[ií]a|cl[ií]nica|biolog[ií]a|laboratorio|paciente)/i,
    ['medical laboratory microscope', 'healthcare clinic modern', 'science laboratory desk', 'hospital stethoscope desk', 'medical research lab']],
  [/\b(derecho|ley|leyes|justicia|normativa|constituci[oó]n|contrato)/i,
    ['law library books', 'legal office desk', 'bookshelf university library', 'courthouse architecture', 'signing contract desk']],
  [/\b(arquitectura|ingenier[ií]a|construcci[oó]n|planos|autocad|obra)/i,
    ['architecture blueprint desk', 'engineering workspace', 'modern building architecture', 'architect drafting table', 'civil engineering desk']],
  [/\b(educaci[oó]n|docente|estudiante|universidad|aula|pedagog[ií]a|aprendizaje)/i,
    ['university students laptop', 'modern classroom learning', 'student studying library', 'college computer lab', 'teacher laptop classroom']],
];
const APPS_URL_AUTO = [
  [/\bgmail\b|correo/i, 'https://mail.google.com'],
  [/\bgoogle\s+drive\b|\bdrive\b/i, 'https://drive.google.com'],
  [/\bgoogle\s+docs\b|\bdocumentos\s+de\s+google\b/i, 'https://docs.google.com'],
  [/\bgoogle\s+sheets\b|\bhojas\s+de\s+c[aá]lculo\b/i, 'https://sheets.google.com'],
  [/\bgoogle\s+slides\b|\bpresentaciones\s+de\s+google\b/i, 'https://slides.google.com'],
  [/\bcanva\b/i, 'https://www.canva.com'],
  [/\bgemini\b/i, 'https://gemini.google.com'],
];
const EXCLUIR_FOTOS = /\b(logo|icon|flag|coat[\s_-]+of[\s_-]+arms|seal|map|diagram|chart|graph|signature|stamp|badge|emblem|banner|wiki|wikimedia|portrait|monument|grave|bust|statue|scan|page\s+\d|church|cathedral|basilica|chapel|festival|feszt|parade|umbrella|street|protest|graffiti|concert|stage|stadium|wedding|selfie)\b/i;

const planoAuto = s => String(s || '').replace(/\*/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

function palabrasClaveAuto(texto, max = 3) {
  const limpias = planoAuto(texto).toLowerCase().match(/[a-z0-9]{4,}/g) || [];
  const res = [];
  for (const w of limpias) {
    if (STOP_ES.has(w) || /^\d+$/.test(w) || res.includes(w)) continue;
    res.push(w);
    if (res.length >= max) break;
  }
  return res;
}

function temasVisualesIngles(texto) {
  const grupos = [];
  for (const [re, lista] of MAPA_VISUAL_ES) {
    if (re.test(texto)) grupos.push(lista);
    if (grupos.length >= 2) break;
  }
  return grupos;
}

function sugerirUrlAppAuto(texto) {
  for (const [re, url] of APPS_URL_AUTO) if (re.test(String(texto || ''))) return url;
  return '';
}

export function seleccionarDiaposParaFoto(diapositivas = []) {
  if (!Array.isArray(diapositivas) || !diapositivas.length) return [];
  const meta = Math.min(4, Math.max(3, Math.round(diapositivas.length * 0.4)));
  const elegidas = [];
  const usadasIdx = new Set();

  const puedeUsar = (d) => {
    if (!d || d.imagen || !TIPOS_CON_FOTO_AUTO.has(d.tipo)) return false;
    if (d.tipo === 'lista' && (d.items || []).length > 4) return false;
    return true;
  };

  // 1. Portada siempre tiene prioridad
  const idxPortada = diapositivas.findIndex(d => d && d.tipo === 'portada' && !d.imagen);
  if (idxPortada >= 0) {
    elegidas.push({ idx: idxPortada, diapo: diapositivas[idxPortada] });
    usadasIdx.add(idxPortada);
  }

  // 2. Resto de candidatas ordenadas por impacto visual, evitando dos seguidas cuando sea posible
  const candidatas = diapositivas
    .map((diapo, idx) => ({ idx, diapo, peso: PRIORIDAD_FOTO_AUTO[diapo && diapo.tipo] || 0 }))
    .filter(x => !usadasIdx.has(x.idx) && puedeUsar(x.diapo));

  const elegirMejor = (evitarContiguas) => {
    const disponibles = candidatas.filter(c => !usadasIdx.has(c.idx) && (!evitarContiguas || (!usadasIdx.has(c.idx - 1) && !usadasIdx.has(c.idx + 1))));
    if (!disponibles.length) return null;
    disponibles.sort((a, b) => b.peso - a.peso || a.idx - b.idx);
    return disponibles[0];
  };

  while (elegidas.length < meta) {
    const siguiente = elegirMejor(true) || elegirMejor(false);
    if (!siguiente) break;
    elegidas.push({ idx: siguiente.idx, diapo: siguiente.diapo });
    usadasIdx.add(siguiente.idx);
  }

  return elegidas.sort((a, b) => a.idx - b.idx);
}

function construirPromptYConsultas(clase, diapo, bloqueTexto, orden, estilo = 'vibrante') {
  const titulo = planoAuto(diapo.titulo || clase.tema || '');
  const sub = planoAuto(diapo.sub || '');
  const contexto = [clase.tema, clase.curso, diapo.app, titulo, sub, String(bloqueTexto || '').slice(0, 200)].filter(Boolean).join(' ');
  const grupos = temasVisualesIngles(contexto);
  const grupoSlide = temasVisualesIngles(`${diapo.app || ''} ${titulo} ${sub}`);
  const listaPrincipal = (grupoSlide[0] || grupos[0] || [
    'focused professional working with notebook and laptop in modern studio',
    'collaborative university workshop table with sketches and tablet',
    'close-up of hands mapping structured ideas on desk',
    'specialist reviewing real project materials in sunlit workspace',
  ]);
  const listaSecundaria = (grupos[1] || [
    'modern university studio workspace',
    'team discussion around bright table',
    'organized desk with notebook and pen',
    'modern classroom presentation setting',
  ]);
  const temaOrden = listaPrincipal[orden % listaPrincipal.length];
  const temaAlt = listaSecundaria[orden % listaSecundaria.length];
  const esTech = /\b(copilot|github|c[oó]digo|programaci[oó]n|software|python|javascript|sql|html|css|ciber|servidor|algoritmo|inteligencia\s+artificial)\b/i.test(contexto);
  const esOscuro = estilo === 'noche' || diapo.tipo === 'pregunta';

  const direcciones = esOscuro
    ? [
        'Cinematic dark studio close-up photograph, deep navy-slate ambient shadows with subtle warm key light and crisp depth of field, 85mm lens',
        'Editorial moody photography, dramatic side lighting on real-world work subject, natural textures, crisp macro focus',
        'Focused specialist in a modern low-key studio, warm key light and subtle cool rim accent, 50mm documentary lens',
        'Clean high-contrast editorial composition on a dark slate studio backdrop, authentic materials and sharp focus',
      ]
    : [
        'Sharp editorial close-up photography focused tightly on the active work subject, rich depth of field, crisp natural studio lighting, 85mm lens',
        'Dynamic over-the-shoulder documentary shot of hands actively working with real materials or tools, natural contrast, 50mm lens',
        'Authentic candid scene in a modern sunlit workspace or studio, natural colors and shallow depth of field, 35mm editorial lens',
        'Candid close-up of a focused university specialist working actively with real tools in a modern studio, shallow depth of field',
      ];

  const prompt = `${direcciones[orden % direcciones.length]}, tightly framed subject: ${temaOrden}. Authentic real-world details, no abstract glowing neon rings, no empty white rooms, no empty chairs, zero readable text, zero letters, zero words, zero numbers, zero typography, zero watermarks.`;

  const kwSlide = palabrasClaveAuto(`${diapo.app || ''} ${titulo}`, 2);
  const consultas = [
    temaOrden,
    temaAlt,
    listaPrincipal[(orden + 1) % listaPrincipal.length],
    kwSlide.length >= 2 ? kwSlide.join(' ') : '',
    esTech ? 'software developer dark screen code' : 'modern university workshop collaboration',
  ].map(s => s.trim()).filter((s, i, a) => s && a.indexOf(s) === i);

  return {
    escenaEs: `Composición visual sobre «${titulo || clase.tema}» (${temaOrden})`,
    prompt,
    consultas,
    urlApp: sugerirUrlAppAuto(`${diapo.app || ''} ${titulo} ${clase.tema || ''}`),
  };
}

// Director de arte por IA: analiza el tema real de la clase, su disciplina y cada diapositiva elegida para redactar
// prompts concretos, variados y relevantes para FLUX.1.
async function planificarPromptsConIA({ clase, objetivos, estilo, textoBloque, env, onEvento, signal = null }) {
  const esOscuro = estilo === 'noche';
  const sistema = [
    'Eres un director de arte y director de fotografía especializado en clases universitarias de cualquier disciplina (emprendimiento, negocios, ingeniería, derecho, salud, educación, diseño, software e IA).',
    'Tu trabajo es redactar prompts fotográficos o editoriales EN INGLÉS, ultra-concretos, realistas y distintos entre sí, para generar las imágenes de cada diapositiva con FLUX.1-schnell.',
    '',
    'REGLAS ESTRICTAS DE CALIDAD VISUAL:',
    '- PRIMERO identifica la disciplina y el tema real de la clase (ej. Emprendimiento, Contabilidad, Derecho, Medicina, Software, etc.). TODAS las imágenes deben pertenecer al mundo real de ese tema.',
    '- Cada imagen DEBE ilustrar visualmente el concepto ESPECÍFICO de esa diapositiva (su título, subtítulo, puntos y lo que dice la voz), no una metáfora genérica.',
    '- PROHIBIDO generar renders 3D abstractos genéricos con anillos infinitos neón, esferas brillantes moradas/azules o nodos futuristas de ciencia ficción, a menos que la clase trate literalmente de redes o gráficos 3D.',
    '- PROHIBIDO generar oficinas blancas vacías, paredes beige lisas, sillas vacías, escritorios vacíos con una laptop cerrada o macetas de plantas genéricas.',
    '- Ejemplos según disciplina: si es Emprendimiento/Negocios → emprendedores trazando un modelo en pizarra de vidrio, prototipando un producto en mesa de trabajo, analizando métricas reales en tablet o entrevistando clientes; si es Salud → laboratorio clínico o consulta real; si es Derecho → biblioteca jurídica o análisis de expediente; si es Software/IA → planos cerrados de código/arquitectura o desarrollador depurando.',
    esOscuro
      ? '- El diseño de la clase es OSCURO (fondo azul-noche profundo #101325 con acentos verde lima): usa iluminación cinematográfica oscura o de alto contraste para integrar bien cada escena real con la diapositiva.'
      : `- El estilo visual de la clase es «${estilo}»: armoniza la paleta e iluminación de cada imagen con ese estilo.`,
    '- NUNCA incluyas texto legible, letras, palabras, títulos, números ni marcas de agua (FLUX.1 deforma texto). Termina cada prompt_en con: "no readable text, no letters, no words, no numbers, no watermarks".',
    '- Varía el encuadre entre láminas: p. ej. macro close-up, over-the-shoulder documentary, wide environmental portrait, dramatic side-lit action shot.',
    '',
    'Responde SOLO con un objeto JSON válido:',
    '{"imagenes": [{"bloque": "01", "escena_es": "descripción corta en español de qué mostrará la imagen y por qué encaja con el tema", "prompt_en": "detailed English FLUX.1 prompt (45-85 words)", "busqueda_stock": "3-5 English keywords"}]}',
  ].join('\n');

  const resumenSlides = objetivos.map(({ diapo }, idx) => ({
    orden: idx + 1,
    bloque: diapo.bloque,
    tipo: diapo.tipo,
    kicker: planoAuto(diapo.kicker || ''),
    titulo: planoAuto(diapo.titulo || ''),
    sub: planoAuto(diapo.sub || ''),
    puntos: Array.isArray(diapo.items)
      ? diapo.items.slice(0, 4).map(x => planoAuto(x && x.texto)).filter(Boolean)
      : Array.isArray(diapo.tarjetas)
        ? diapo.tarjetas.slice(0, 4).map(x => planoAuto(x && (x.titulo || x.texto))).filter(Boolean)
        : [],
    voz: String(textoBloque(diapo.bloque) || '').slice(0, 350),
  }));

  const usuario = [
    `CLASE: ${clase.tema || ''}`,
    `CURSO / NIVEL: ${[clase.curso, clase.nivel].filter(Boolean).join(' · ') || 'Universitario'}`,
    clase.objetivo ? `OBJETIVO: ${planoAuto(clase.objetivo)}` : '',
    `ESTILO VISUAL DE LA CLASE: ${estilo}${esOscuro ? ' (fondo oscuro con acento verde lima)' : ''}`,
    '',
    'DIAPOSITIVAS QUE LLEVAN IMAGEN (genera 1 prompt distinto, realista y específico del tema para cada una):',
    JSON.stringify(resumenSlides, null, 2),
  ].filter(Boolean).join('\n');

  try {
    const { datos } = await pedirJsonIA({
      sistema,
      usuario,
      env,
      onEvento,
      signal,
      etapa: `Director de arte · Prompts para ${objetivos.length} imágenes IA`,
    });
    const lista = Array.isArray(datos && datos.imagenes) ? datos.imagenes : [];
    const mapa = new Map();
    for (const it of lista) {
      if (!it || !it.prompt_en) continue;
      const b = String(it.bloque || '').padStart(2, '0');
      let promptEn = String(it.prompt_en).replace(/\s+/g, ' ').trim();
      if (!/no readable text|zero text/i.test(promptEn)) {
        promptEn += ', no readable text, no letters, no words, no watermarks';
      }
      mapa.set(b, {
        escenaEs: String(it.escena_es || '').trim(),
        prompt: promptEn.slice(0, 1200),
        busquedaStock: String(it.busqueda_stock || '').trim(),
      });
    }
    return mapa;
  } catch (e) {
    if (signal && signal.aborted) throw e;
    console.warn('[auto-img] Director de arte IA no disponible, usando generador local:', (e && e.message) || e);
    return new Map();
  }
}

function errorSinRed(e) {
  const msg = String((e && (e.cause && e.cause.code || e.code || e.message)) || e || '');
  return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|fetch failed/i.test(msg);
}

function reservarCandidata(foto, usadas) {
  const claveUrl = String(foto.url || '').trim();
  const claveTit = planoAuto(foto.titulo || '').toLowerCase().slice(0, 60);
  if (!claveUrl || usadas.has(claveUrl) || (claveTit && usadas.has(`t:${claveTit}`))) return false;
  usadas.add(claveUrl);
  if (claveTit) usadas.add(`t:${claveTit}`);
  return true;
}

async function buscarYDescargarStock(consultas, usadas, signal = null) {
  // 1. Openverse (fotos Creative Commons filtradas por photograph + landscape, sin API key)
  for (const q of consultas.slice(0, 3)) {
    verificarCancelacion(signal);
    let lista = [];
    try {
      lista = await buscarFotosOpenverse(q, signal);
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (errorSinRed(e)) throw e;
      continue;
    }
    const ordenadas = lista
      .filter(f => f && f.url && !EXCLUIR_FOTOS.test(f.titulo || '') && f.ancho >= f.alto * 1.08)
      .sort((a, b) => (b.ancho * b.alto) - (a.ancho * a.alto));
    for (const foto of ordenadas.slice(0, 4)) {
      if (!reservarCandidata(foto, usadas)) continue;
      try {
        const img = await descargarImagenSegura(foto.url, signal);
        return { ...img, proveedor: 'Openverse' };
      } catch (e) {
        if (signal && signal.aborted) throw e;
        if (errorSinRed(e)) throw e;
      }
    }
  }

  // 2. Respaldo estricto en Wikimedia Commons (solo si el título del archivo coincide con las palabras buscadas)
  for (const q of consultas.slice(0, 3)) {
    verificarCancelacion(signal);
    const kws = planoAuto(q).toLowerCase().split(/\s+/).filter(w => w.length >= 4);
    const qEstricto = kws.length ? `intitle:${kws[0]} ${kws.slice(1, 3).join(' ')}`.trim() : q;
    let lista = [];
    try {
      lista = await buscarFotosGratis(qEstricto, signal);
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (errorSinRed(e)) throw e;
      continue;
    }
    const ordenadas = lista
      .filter(f => {
        if (!f || !f.url || EXCLUIR_FOTOS.test(f.titulo || '')) return false;
        const tit = planoAuto(f.titulo || '').toLowerCase();
        return kws.length === 0 || kws.some(k => tit.includes(k));
      })
      .sort((a, b) => {
        const landA = a.ancho >= a.alto * 1.08 ? 1 : 0;
        const landB = b.ancho >= b.alto * 1.08 ? 1 : 0;
        return landB - landA || (b.ancho * b.alto) - (a.ancho * a.alto);
      });
    for (const foto of ordenadas.slice(0, 3)) {
      if (!reservarCandidata(foto, usadas)) continue;
      try {
        const img = await descargarImagenSegura(foto.url, signal);
        return { ...img, proveedor: 'Wikimedia Commons' };
      } catch (e) {
        if (signal && signal.aborted) throw e;
        if (errorSinRed(e)) throw e;
      }
    }
  }
  return null;
}

export async function obtenerImagenRealAuto({
  prompt,
  consultas = [],
  urlApp = '',
  usarCapturaWeb = false,
  env = process.env,
  estadoBatch = {},
  onPasoImagen = null,
  signal = null,
}) {
  verificarCancelacion(signal);
  const est = estadoImagenes(env);
  const notificar = (ev) => { if (onPasoImagen) onPasoImagen(ev); };

  if (usarCapturaWeb && urlApp && est.perfilExiste && !perfilEnUso) {
    const t0 = Date.now();
    notificar({ fase: 'enviando', proveedor: 'Captura web (Playwright)', endpoint: urlApp, modelo: 'Chromium 1280×800', prompt: `Captura real de ${urlApp}` });
    try {
      const cap = await capturarUrlWeb({ url: urlApp, esperarMs: 1200, ancho: 1280, alto: 800 });
      return { ...cap, proveedor: 'Captura web', modelo: 'Chromium 1280×800', endpoint: urlApp, httpStatus: 200, duracionMs: Date.now() - t0, tamanoKB: Math.round(cap.buffer.length / 1024) };
    } catch (e) {
      if (signal && signal.aborted) throw e;
      notificar({ fase: 'fallo_proveedor', proveedor: 'Captura web', error: String((e && e.message) || e), duracionMs: Date.now() - t0 });
    }
  }
  if (est.cloudflare && !estadoBatch.cfError) {
    const cuenta = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const modelo = String(env.CLOUDFLARE_IMAGEN_MODELO || CF_MODELO_DEFECTO).trim();
    const pasos = Math.min(8, Math.max(1, Number(env.CLOUDFLARE_IMAGEN_PASOS) || 6));
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${cuenta.slice(0, 6)}…/ai/run/${modelo}`;
    notificar({ fase: 'enviando', proveedor: 'Cloudflare Workers AI', endpoint, modelo, pasos, prompt });
    try {
      return await generarCloudflare({ prompt, pasos, env, timeoutMs: 32000, signal });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      const msg = String((e && e.message) || e);
      console.warn('[auto-img] Cloudflare FLUX.1 falló:', msg);
      notificar({ fase: 'fallo_proveedor', proveedor: 'Cloudflare Workers AI', endpoint, modelo, httpStatus: e.httpStatus || 0, duracionMs: e.duracionMs || 0, error: msg });
      if (/401|403|400|404|429|permiso|token|quota/i.test(msg) || errorSinRed(e)) {
        estadoBatch.cfError = msg;
      }
    }
  }
  if (est.openai && !estadoBatch.openaiError) {
    const base = String(env.IA_IMAGEN_URL || '').trim().replace(/\/+$/, '');
    const modelo = String(env.IA_IMAGEN_MODELO || '').trim();
    const endpoint = `${base}/images/generations`;
    notificar({ fase: 'enviando', proveedor: modelo || 'API Imagen OpenAI', endpoint, modelo, prompt });
    try {
      return await generarOpenAICompatible({ prompt, ancho: 1024, alto: 768, env, signal });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      const msg = String((e && e.message) || e);
      console.warn('[auto-img] API imagen falló:', msg);
      notificar({ fase: 'fallo_proveedor', proveedor: modelo || 'API Imagen', endpoint, modelo, httpStatus: e.httpStatus || 0, duracionMs: e.duracionMs || 0, error: msg });
      if (/401|403|404|429/i.test(msg) || errorSinRed(e)) estadoBatch.openaiError = msg;
    }
  }
  if (!est.openai && !estadoBatch.hfAgotado && !estadoBatch.sinRed && String(env.AUTO_IMAGENES_HF || '1') !== '0' && (!est.cloudflare || estadoBatch.cfError)) {
    const space = String(env.HF_IMAGEN_SPACE || HF_SPACE_DEFECTO).trim().replace(/\/+$/, '');
    notificar({ fase: 'enviando', proveedor: 'Hugging Face FLUX.1', endpoint: `${space}/gradio_api/call/infer`, modelo: 'FLUX.1-schnell', pasos: 4, prompt });
    try {
      return await generarHuggingFace({ prompt, ancho: 960, alto: 640, pasos: 4, env, timeoutMs: 24000, signal });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      const msg = String((e && e.message) || e);
      notificar({ fase: 'fallo_proveedor', proveedor: 'Hugging Face FLUX.1', endpoint: `${space}/gradio_api/call/infer`, error: msg });
      if (/quota|429|timeout|aborted|401|403/i.test(msg) || errorSinRed(e)) {
        estadoBatch.hfAgotado = true;
      }
    }
  }
  if (!estadoBatch.sinRed && consultas.length && String(env.AUTO_IMAGENES_STOCK || '1') !== '0') {
    const t0 = Date.now();
    notificar({ fase: 'enviando', proveedor: 'Openverse / Wikimedia (stock)', endpoint: 'https://api.openverse.org/v1/images/', modelo: 'Búsqueda CC', prompt: consultas.slice(0, 3).join(' · ') });
    try {
      const img = await buscarYDescargarStock(consultas, estadoBatch.usadas || new Set(), signal);
      if (img) return { ...img, httpStatus: 200, duracionMs: Date.now() - t0, tamanoKB: Math.round(img.buffer.length / 1024), endpoint: img.proveedor === 'Openverse' ? 'https://api.openverse.org/v1/images/' : 'https://commons.wikimedia.org/w/api.php' };
    } catch (e) {
      if (signal && signal.aborted) throw e;
      notificar({ fase: 'fallo_proveedor', proveedor: 'Stock libre', error: String((e && e.message) || e), duracionMs: Date.now() - t0 });
      if (errorSinRed(e)) estadoBatch.sinRed = true;
    }
  }
  return null;
}

export async function ilustrarClaseAutomatico({ clase, slug, raiz = RAIZ, env = process.env, onEvento = null, signal = null }) {
  verificarCancelacion(signal);
  if (!clase || !slug || String(env.AUTO_IMAGENES || '1').trim() === '0') {
    return { agregadas: 0, total: 0, proveedores: [], avisoCloudflare: '' };
  }
  const objetivos = seleccionarDiaposParaFoto(clase.diapositivas);
  if (!objetivos.length) return { agregadas: 0, total: 0, proveedores: [], avisoCloudflare: '' };

  const limiteMs = Math.max(15000, Number(env.AUTO_IMAGENES_TIMEOUT_MS) || 95000);
  const inicio = Date.now();
  const est = estadoImagenes(env);
  const diseno = elegirDiseno(clase);
  const estilo = diseno.estilo || 'vibrante';
  const estadoBatch = { cfError: '', openaiError: '', hfAgotado: false, sinRed: false, usadas: new Set() };
  const textoBloque = id => ((clase.bloques || []).find(b => b.id === id) || {}).texto || '';
  const proveedores = [];
  let agregadas = 0;
  let procesadas = 0;

  const avisar = (msg) => {
    if (onEvento) onEvento({ tipo: 'fase', paso: 3, mensaje: msg });
  };

  // Paso 3A: Director de arte IA redacta prompts específicos y relevantes para cada diapositiva elegida
  avisar(`Diseñando prompts específicos para ${objetivos.length} imágenes (estilo ${estilo})…`);
  const mapaIA = String(env.AUTO_IMAGENES_IA_PROMPTS || '1') !== '0'
    ? await planificarPromptsConIA({ clase, objetivos, estilo, textoBloque, env, onEvento, signal })
    : new Map();

  const planes = objetivos.map((item, orden) => {
    const { diapo } = item;
    const base = construirPromptYConsultas(clase, diapo, textoBloque(diapo.bloque), orden, estilo);
    const deIa = mapaIA.get(String(diapo.bloque || '').padStart(2, '0'));
    const consultas = deIa && deIa.busquedaStock
      ? [deIa.busquedaStock, ...base.consultas.filter(c => c !== deIa.busquedaStock)]
      : base.consultas;
    return {
      item,
      orden,
      id: `img_${diapo.bloque || orden + 1}`,
      bloque: diapo.bloque,
      tipoDiapo: diapo.tipo,
      tituloDiapo: planoAuto(diapo.titulo || clase.tema || ''),
      escenaEs: (deIa && deIa.escenaEs) || base.escenaEs,
      prompt: (deIa && deIa.prompt) || base.prompt,
      origenPrompt: deIa ? 'Director de arte IA' : 'Reglas locales',
      consultas,
      urlApp: base.urlApp,
    };
  });

  if (onEvento) {
    onEvento({
      tipo: 'imagen_plan',
      estilo,
      total: planes.length,
      conDirectorIA: mapaIA.size > 0,
      proveedorPrincipal: est.cloudflare ? 'Cloudflare Workers AI (FLUX.1)' : est.openai ? (env.IA_IMAGEN_MODELO || 'API Imagen') : 'Hugging Face / Stock',
      items: planes.map(p => ({
        id: p.id,
        bloque: p.bloque,
        orden: p.orden,
        tipoDiapo: p.tipoDiapo,
        tituloDiapo: p.tituloDiapo,
        escenaEs: p.escenaEs,
        prompt: p.prompt,
        origenPrompt: p.origenPrompt,
        consultas: p.consultas.slice(0, 3),
      })),
    });
  }

  avisar(`Enviando imagen 1 de ${planes.length}${est.cloudflare ? ' a Cloudflare Workers AI (FLUX.1)' : ''}…`);

  const procesarUno = async (plan) => {
    verificarCancelacion(signal);
    if (Date.now() - inicio > limiteMs || estadoBatch.sinRed) return;
    const { item, orden, id, bloque, tipoDiapo, tituloDiapo, escenaEs, prompt, consultas, urlApp } = plan;
    const { diapo } = item;
    const intentosFallidos = [];
    const tSlide = Date.now();
    try {
      const img = await obtenerImagenRealAuto({
        prompt,
        consultas,
        urlApp,
        usarCapturaWeb: diapo.tipo === 'ruta',
        env,
        estadoBatch,
        signal,
        onPasoImagen: (ev) => {
          if (!onEvento) return;
          if (ev.fase === 'enviando') {
            onEvento({
              tipo: 'imagen_peticion',
              id,
              bloque,
              orden,
              total: planes.length,
              tipoDiapo,
              tituloDiapo,
              escenaEs,
              proveedor: ev.proveedor,
              endpoint: ev.endpoint || '',
              modelo: ev.modelo || '',
              pasos: ev.pasos || null,
              prompt: ev.prompt || prompt,
              consultas: consultas.slice(0, 3),
              estado: 'generando',
            });
          } else if (ev.fase === 'fallo_proveedor') {
            intentosFallidos.push({ proveedor: ev.proveedor, httpStatus: ev.httpStatus || 0, error: ev.error || '' });
            onEvento({
              tipo: 'imagen_resultado',
              id,
              bloque,
              orden,
              ok: false,
              parcial: true,
              proveedor: ev.proveedor,
              endpoint: ev.endpoint || '',
              modelo: ev.modelo || '',
              httpStatus: ev.httpStatus || 0,
              duracionMs: ev.duracionMs || 0,
              error: ev.error || 'Error del proveedor, probando respaldo…',
              prompt,
              escenaEs,
            });
          }
        },
      });
      verificarCancelacion(signal);
      if (img && img.buffer) {
        const baseId = String(diapo.bloque || String(orden + 1).padStart(2, '0')).replace(/[^a-z0-9_-]/gi, '') || String(orden + 1).padStart(2, '0');
        const guardado = guardarImagenClase({ raiz, slug, destino: `laminas/auto_${baseId}.${img.ext}`, buffer: img.buffer });
        diapo.imagen = guardado.ruta;
        diapo.imagenPrompt = prompt;
        diapo.imagenEscena = escenaEs;
        diapo.imagenProveedor = img.proveedor || '';
        agregadas++;
        if (img.proveedor && !proveedores.includes(img.proveedor)) proveedores.push(img.proveedor);
        if (onEvento) {
          onEvento({
            tipo: 'imagen_resultado',
            id,
            bloque,
            orden,
            ok: true,
            proveedor: img.proveedor || 'IA',
            endpoint: img.endpoint || '',
            modelo: img.modelo || '',
            pasos: img.pasos || null,
            httpStatus: img.httpStatus || 200,
            duracionMs: img.duracionMs || (Date.now() - tSlide),
            tamanoKB: img.tamanoKB || Math.round(img.buffer.length / 1024),
            ruta: guardado.ruta,
            url: `/clases/${slug}/${guardado.ruta}?v=${Date.now()}`,
            prompt,
            escenaEs,
            intentosFallidos,
          });
        }
      } else if (onEvento) {
        onEvento({
          tipo: 'imagen_resultado',
          id,
          bloque,
          orden,
          ok: false,
          proveedor: intentosFallidos[0]?.proveedor || 'Sin proveedor',
          duracionMs: Date.now() - tSlide,
          error: intentosFallidos.map(x => `${x.proveedor}: ${x.error}`).join(' · ') || 'No se pudo obtener imagen',
          prompt,
          escenaEs,
          intentosFallidos,
        });
      }
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (onEvento) {
        onEvento({
          tipo: 'imagen_resultado',
          id,
          bloque,
          orden,
          ok: false,
          duracionMs: Date.now() - tSlide,
          error: String((e && e.message) || e),
          prompt,
          escenaEs,
        });
      }
    } finally {
      procesadas++;
      const provTxt = proveedores[0] ? ` (${proveedores[0]})` : '';
      avisar(`Imágenes listas: ${agregadas} de ${planes.length}${provTxt}…`);
    }
  };

  // Siempre probamos la portada primero: detecta error de Cloudflare/HF o modo sin red en 1 llamada antes de abrir en paralelo
  await procesarUno(planes[0]);
  const pendientes = planes.slice(1);
  const rapida = (est.cloudflare && !estadoBatch.cfError) || (est.openai && !estadoBatch.openaiError);
  const concurrencia = rapida ? 3 : estadoBatch.hfAgotado ? 2 : 1;
  let cursor = 0;
  const obreros = Array.from({ length: Math.min(concurrencia, pendientes.length) }, async () => {
    while (cursor < pendientes.length && Date.now() - inicio <= limiteMs && !estadoBatch.sinRed && !(signal && signal.aborted)) {
      const plan = pendientes[cursor++];
      await procesarUno(plan);
    }
  });
  await Promise.all(obreros);
  return { agregadas, total: planes.length, proveedores, avisoCloudflare: estadoBatch.cfError || '' };
}
