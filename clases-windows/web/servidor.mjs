#!/usr/bin/env node
// Estudio de clases USS: la web para que el equipo cree clases en video desde el navegador.
// Uso: node web/servidor.mjs   (o INICIAR-WEB). Se entra desde cualquier PC de la red con la clave de .env (WEB_CLAVE).

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generarClase, normalizar, rutaLamina, configVision } from './ia.mjs';
import * as drive from '../motor/drive.mjs';
import { estadoVS, crearPerfilVS, hablarVS, abrirVS, vozVSLista, instalarMotorVS, vocesVS, audioVozVS } from '../motor/voz-voicestudio.mjs';
import { sonidoWav } from '../motor/efectos-sonido.mjs';
import { estadoRedes, conectarYouTube, conectarTikTok, paginasMeta, leerCola, nuevaPublicacion, cambiarPublicacion, procesarCola, reanudarCola } from '../motor/redes.mjs';
import { estadoHyperframes, generarProyecto } from './hf-proyecto.mjs';
import { hayReferencia, rutaReferencia, guardarReferencia, sesionClonada, LIMITES as LIMITES_CLONADA, tokenValido, revisarToken,
  VOCES_SPACE, vozElegida, vozLista, vozDeClase, cupoHoy, planClonada, generoAvatar, buscarFfmpeg } from '../motor/voz-clonada.mjs';
import { navegadorDisponible } from '../motor/navegador.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(WEB, '..');
const PUBLICO = path.join(WEB, 'publico');
const CLASES = path.join(RAIZ, 'clases');
const ENV_F = path.join(RAIZ, '.env');
const texto = e => String((e && e.message) || e);

// ---------------------------------------------------------------- .env
function leerEnv() {
  const env = {};
  if (!fs.existsSync(ENV_F)) return env;
  for (const linea of fs.readFileSync(ENV_F, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !/^\s*#/.test(linea)) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}
function guardarEnv(cambios) {
  const lineas = fs.existsSync(ENV_F) ? fs.readFileSync(ENV_F, 'utf8').replace(/^﻿/, '').split(/\r?\n/) : [];
  const pendientes = { ...cambios };
  const nuevas = lineas.map(l => {
    const m = l.match(/^\s*([A-Za-z0-9_]+)\s*=/);
    if (m && !/^\s*#/.test(l) && m[1] in pendientes) {
      const v = pendientes[m[1]];
      delete pendientes[m[1]];
      return `${m[1]}=${v}`;
    }
    return l;
  });
  for (const [k, v] of Object.entries(pendientes)) nuevas.push(`${k}=${v}`);
  fs.writeFileSync(ENV_F, nuevas.join(os.EOL).replace(/(\r?\n)*$/, os.EOL));
}
let ENV = leerEnv();
if (!ENV.WEB_CLAVE) {
  ENV.WEB_CLAVE = crypto.randomBytes(5).toString('hex');
  guardarEnv({ WEB_CLAVE: ENV.WEB_CLAVE });
  console.log(`[i] Se creo una clave para la web y se guardo en .env (WEB_CLAVE): ${ENV.WEB_CLAVE}`);
}
const PUERTO = parseInt(process.env.WEB_PUERTO || ENV.WEB_PUERTO || '8080', 10);

// ---------------------------------------------------------------- sesiones (clave compartida)
// token -> vence (ms). Se guardan en .sesiones.json (no se sube a GitHub): al reiniciar la web nadie tiene que volver a entrar.
const SESIONES_F = path.join(RAIZ, '.sesiones.json');
const sesiones = new Map((() => {
  try { return Object.entries(JSON.parse(fs.readFileSync(SESIONES_F, 'utf8'))).filter(([t, v]) => /^[a-f0-9]{48}$/.test(t) && v > Date.now()); } catch { return []; }
})());
function guardarSesiones() {
  try { fs.writeFileSync(SESIONES_F, JSON.stringify(Object.fromEntries(sesiones))); } catch { /* sin permiso de escritura: solo duran hasta reiniciar */ }
}
const intentos = new Map(); // ip -> [ms...]
function sesionValida(req) {
  const m = /(?:^|;\s*)sesion=([a-f0-9]{48})/.exec(req.headers.cookie || '');
  if (!m) return false;
  const vence = sesiones.get(m[1]);
  if (!vence || vence < Date.now()) { sesiones.delete(m[1]); return false; }
  return true;
}
function claveCorrecta(c) {
  const a = Buffer.from(String(c || ''));
  const b = Buffer.from(ENV.WEB_CLAVE);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- utilidades HTTP
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8',
};
function json(res, codigo, datos) {
  const cuerpo = JSON.stringify(datos);
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
}
function leerJson(req, limite = 2 << 20) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', d => { tam += d.length; if (tam > limite) { reject(new Error('Petición demasiado grande')); req.destroy(); } else partes.push(d); });
    req.on('end', () => { try { resolve(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { reject(new Error('JSON inválido')); } });
    req.on('error', reject);
  });
}
function enviarArchivo(req, res, f, { descarga } = {}) {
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
const slugValido = s => /^[a-z0-9][a-z0-9-]{0,60}$/.test(String(s || ''));
const dirClase = s => path.join(CLASES, s);
function slugDe(tema) {
  const base = String(tema || 'clase').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').concat('-').slice(0, 41).replace(/-[^-]*$/, '') || 'clase';
  let s = base;
  for (let i = 2; fs.existsSync(dirClase(s)); i++) s = `${base}-${i}`;
  return s;
}
function leerClase(slug) {
  const f = path.join(dirClase(slug), 'clase.json');
  if (!slugValido(slug) || !fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
}
function guardarClase(slug, clase) {
  fs.mkdirSync(dirClase(slug), { recursive: true });
  clase.slug = slug;
  fs.writeFileSync(path.join(dirClase(slug), 'clase.json'), JSON.stringify(clase, null, 2));
}
const EXT_AUDIO = ['m4a', 'mp3', 'wav', 'ogg', 'opus', 'aac', 'flac', 'webm', 'mp4', 'mov', 'aiff'];
const EXT_VIDEO = ['mp4', 'mov', 'webm', 'm4v'];
const EXT_IMG = ['jpg', 'jpeg', 'png', 'webp'];
function archivosDe(slug) {
  const d = dirClase(slug);
  const lista = [];
  const agregar = (rel) => { const f = path.join(d, rel); if (fs.existsSync(f)) lista.push({ nombre: rel.replace(/\\/g, '/'), tam: fs.statSync(f).size }); };
  for (const e of EXT_VIDEO) { agregar(`camara.${e}`); agregar(`avatar.${e}`); }
  for (const e of EXT_IMG) agregar(`avatar-foto.${e}`);
  const voz = path.join(d, 'voz');
  if (fs.existsSync(voz)) for (const f of fs.readdirSync(voz)) if (EXT_AUDIO.includes(path.extname(f).slice(1).toLowerCase())) agregar(path.join('voz', f));
  return lista;
}
function resumen(slug) {
  const c = leerClase(slug);
  if (!c) return null;
  const tiempos = path.join(dirClase(slug), 'salida', 'tiempos.json');
  const video = path.join(RAIZ, 'salidas', `${slug}.mp4`);
  const enDrive = path.join(dirClase(slug), 'drive.json');
  const html = path.join(RAIZ, 'salidas', `${slug}.html`);
  const portada = Array.isArray(c.diapositivas) && c.diapositivas[0];
  return {
    slug, tema: c.tema || slug, curso: c.curso || '', modulo: c.modulo || '', avatar: c.avatar || '', nivel: c.nivel || '', banda: c.banda || c.curso || '',
    portada: portada ? { kicker: portada.kicker || '', titulo: portada.titulo || '', imagen: portada.imagen || '' } : null,
    laminas: (c.diapositivas || []).some(d => d.tipo === 'imagen'),
    drive: fs.existsSync(enDrive) ? JSON.parse(fs.readFileSync(enDrive, 'utf8')) : null,
    html: fs.existsSync(html) ? { tam: fs.statSync(html).size } : null,
    editada: fs.statSync(path.join(dirClase(slug), 'clase.json')).mtimeMs,
    bloques: (c.bloques || []).length,
    palabras: (c.bloques || []).reduce((n, b) => n + String(b.texto || '').split(/\s+/).filter(Boolean).length, 0),
    duracion: fs.existsSync(tiempos) ? JSON.parse(fs.readFileSync(tiempos, 'utf8')).total : null,
    video: fs.existsSync(video) ? { tam: fs.statSync(video).size, fecha: fs.statSync(video).mtimeMs } : null,
    diapositivas: Array.isArray(c.diapositivas) && c.diapositivas.length ? 'plantillas' : fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) ? 'codigo' : 'ninguna',
  };
}

// Laminas que llegan del navegador como data URL (el navegador ya las paso a JPG o PNG, y un PDF a una imagen por pagina)
function guardarLaminas(dir, lista) {
  if (!Array.isArray(lista) || !lista.length) return [];
  if (lista.length > 40) throw new Error('Máximo 40 láminas por clase');
  fs.mkdirSync(path.join(dir, 'laminas'), { recursive: true });
  return lista.map((u, i) => {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(u || ''));
    if (!m) throw new Error(`La lámina ${i + 1} no es una imagen JPG, PNG o WEBP`);
    const datos = Buffer.from(m[2], 'base64');
    const ok = { jpeg: [0xff, 0xd8], png: [0x89, 0x50], webp: [0x52, 0x49] }[m[1]].every((b, k) => datos[k] === b);
    if (!ok || datos.length > 15 * 1024 ** 2) throw new Error(`La lámina ${i + 1} está dañada o pesa más de 15 MB`);
    const rel = `laminas/${String(i + 1).padStart(2, '0')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    fs.writeFileSync(path.join(dir, ...rel.split('/')), datos);
    return rel;
  });
}
const laminasDe = clase => (clase.diapositivas || []).filter(d => d.tipo === 'imagen' && rutaLamina(d.imagen)).map(d => d.imagen);

// ---------------------------------------------------------------- trabajos (videos, uno a la vez)
const trabajos = [];
let ocupado = false;
const MODOS = { video: [], borrador: ['--rapido'], voz: ['--solo-voz'], capturas: ['--capturas'], drive: null, hyperframes: [] };
function encolar(slug, modo) {
  const ya = trabajos.find(t => t.slug === slug && t.modo === modo && (t.estado === 'en-cola' || t.estado === 'trabajando'));
  if (ya) return ya;
  const t = { id: crypto.randomBytes(4).toString('hex'), slug, modo, estado: 'en-cola', progreso: 0, mensaje: 'En cola', log: [], inicio: Date.now(), fin: null };
  trabajos.unshift(t);
  trabajos.splice(40);
  siguiente();
  return t;
}
function siguiente() {
  if (ocupado) return;
  const t = [...trabajos].reverse().find(x => x.estado === 'en-cola');
  if (!t) return;
  ocupado = true;
  t.estado = 'trabajando';
  t.mensaje = { drive: 'Subiendo a Google Drive...', hyperframes: 'Revisando las láminas...' }[t.modo] || 'Preparando la voz...';
  const env = { ...process.env, ...leerEnv() };
  const orden = t.modo === 'drive' ? ['drive.mjs', 'subir', t.slug] : ['crear-video.mjs', t.slug, ...MODOS[t.modo]];
  // Hyperframes valida las láminas con --strict y luego crea el MP4 en la carpeta renders del proyecto.
  const enWindows = process.platform === 'win32';
  const hijo = t.modo === 'hyperframes'
    ? spawn(enWindows ? 'npx.cmd' : 'npx', ['-y', 'hyperframes@0.9.19', 'render', '--strict', '--output', `renders/${t.slug}.mp4`], { cwd: path.join(dirClase(t.slug), 'hyperframes'), env, windowsHide: true, shell: enWindows })
    : spawn(process.execPath, [path.join(RAIZ, 'motor', orden[0]), ...orden.slice(1)], { cwd: RAIZ, env, windowsHide: true });
  let resto = '';
  const leer = d => {
    resto += d.toString();
    const partes = resto.split(/[\r\n]+/);
    resto = partes.pop();
    for (const l of partes.map(x => x.trimEnd()).filter(Boolean)) {
      const m = /cuadro (\d+)\/(\d+)/.exec(l);
      if (m) { t.progreso = Math.round(15 + (85 * +m[1]) / +m[2]); t.mensaje = `Dibujando el video: ${m[1]}/${m[2]} cuadros`; continue; }
      if (t.modo === 'hyperframes') {
        const hf = /^@hf-progress .*"pct":(\d+)/.exec(l);
        if (hf) { t.progreso = +hf[1]; t.mensaje = 'Creando el video'; }
        if (/^@hf-|^\[INFO\]|^\s*[█░]/.test(l)) continue;
      }
      t.log.push(l);
      t.log.splice(0, Math.max(0, t.log.length - 60));
      const nb = /^== Clase: .*\((\d+) bloques\)/.exec(l);
      if (nb) t.total = +nb[1];
      const vb = /^\s*voz (\d+): (?:generando con (.+?)\.\.\.|reutilizada)/.exec(l);
      if (vb) {
        if (vb[2]) t.voz = vb[2];
        const n = +vb[1];
        t.mensaje = `Bloque ${n}${t.total ? ` de ${t.total}` : ''}${t.voz ? ` · ${t.voz}` : ''}`;
        // solo voz: el avance es la voz; en un video, la voz es el primer 15 %
        const tope = t.modo === 'voz' ? 95 : 15;
        if (t.total) t.progreso = Math.max(5, Math.round((tope * n) / t.total));
        else t.progreso = Math.max(t.progreso, 5);
      }
      const otra = /^\s*Uso (.+) para TODA la clase/.exec(l);
      if (otra) { t.voz = otra[1]; t.progreso = 5; t.mensaje = `Cambio de voz: ${otra[1]} para toda la clase`; }
      if (/\[OK\] Voz:/.test(l)) { t.progreso = Math.max(t.progreso, 15); t.mensaje = l.replace(/^\[OK\]\s*/, ''); }
      if (/^\s*drive: /.test(l)) t.mensaje = `Subiendo a Google Drive: ${l.replace(/^\s*drive:\s*|\.\.\..*$/g, '')}`;
      if (/\[X\]/.test(l)) t.mensaje = l.replace(/^\[X\]\s*/, '');
    }
  };
  hijo.stdout.on('data', leer);
  hijo.stderr.on('data', leer);
  hijo.on('close', codigo => {
    if (resto.trim()) leer('\n');
    t.fin = Date.now();
    t.estado = codigo === 0 ? 'listo' : 'error';
    t.progreso = codigo === 0 ? 100 : t.progreso;
    if (codigo === 0) t.mensaje = { video: 'Video listo', borrador: 'Borrador listo', voz: 'Voz lista: ya puedes ver la vista previa', capturas: 'Capturas listas', drive: 'Subido a Google Drive', hyperframes: 'Video animado listo' }[t.modo];
    else if (t.modo === 'hyperframes' || !/\w/.test(t.mensaje) || t.mensaje === 'Preparando la voz...') t.mensaje = 'Falló: revisa el detalle';
    ocupado = false;
    siguiente();
  });
  hijo.on('error', e => { t.estado = 'error'; t.mensaje = texto(e); ocupado = false; siguiente(); });
}

// ---------------------------------------------------------------- ajustes permitidos desde la web
const AJUSTES = {
  ELEVENLABS_API_KEY: { secreto: true }, ELEVENLABS_VOICE_ID: {}, ANTHROPIC_API_KEY: { secreto: true }, CLAUDE_MODELO: {},
  IA_GRATIS_URL: {}, IA_GRATIS_KEY: { secreto: true }, IA_GRATIS_MODELO: {}, VOZ: {}, VOZ_SISTEMA: {}, WEB_CLAVE: { secreto: true },
  IA_VISION_URL: {}, IA_VISION_KEY: { secreto: true }, IA_VISION_MODELO: {},
  AZURE_SPEECH_KEY: { secreto: true }, AZURE_SPEECH_REGION: {}, AZURE_VOZ: {},
  PIPER_VOZ: {}, VOZ_LOCAL_URL: {}, VOZ_LOCAL_VOZ: {},
  VOICESTUDIO_PERFIL: {}, VOICESTUDIO_MOTOR: {}, VOICESTUDIO_URL: {},
  HF_TOKEN: { secreto: true }, VOZ_CLONADA_VOZ: {}, VOZ_CLONADA_LIMITE: {}, VOZ_CLONADA_SPACE: {}, VOZ_CLONADA_EXPRESION: {},
  DRIVE_CARPETA_ID: {}, DRIVE_CARPETA: {}, DRIVE_RUTA_LOCAL: {},
  META_APP_ID: {}, META_APP_SECRET: { secreto: true }, META_VERSION: {}, TIKTOK_CLIENT_KEY: {}, TIKTOK_CLIENT_SECRET: { secreto: true },
  TIKTOK_PRIVACIDAD: {}, YOUTUBE_PRIVACIDAD: {},
};
// ---------------------------------------------------------------- lo necesario para crear videos
// La web muestra un aviso con estos pasos mientras falte algo obligatorio (en Mac y en Windows, con sus lanzadores).
// ffmpeg y el navegador se revisan cada minuto (buscarlos abre programas); la IA y la voz, en cada pedido.
let programasRevisados = null;
async function requisitos(estado, local, forzar = false) {
  if (forzar || !programasRevisados || programasRevisados.hasta < Date.now()) {
    programasRevisados = { ffmpeg: !!buscarFfmpeg(leerEnv()), navegador: await navegadorDisponible(), hasta: Date.now() + 60000 };
  }
  const win = process.platform === 'win32';
  const ext = win ? '.bat' : '.command';
  const carpeta = path.basename(RAIZ);
  const v = estado.voz;
  const faltan = [];
  if (!programasRevisados.ffmpeg) {
    faltan.push({
      id: 'ffmpeg', icono: 'video', titulo: 'Instala ffmpeg, el programa que arma el video',
      porque: 'Sin ffmpeg no se puede crear la voz ni el MP4.',
      pasos: [win ? 'Cierra la ventana negra de la web.' : 'Cierra la ventana de Terminal de la web.',
        `En la carpeta ${carpeta}, abre INSTALAR-TODO${ext} con doble clic. Instala solo lo que falta (10 a 30 min).`,
        `Cuando diga LISTO, abre INICIAR-WEB${ext} y vuelve a entrar.`],
    });
  }
  if (!programasRevisados.navegador) {
    faltan.push({
      id: 'navegador', icono: 'playwright', titulo: 'Instala un navegador para dibujar el video',
      porque: 'El estudio dibuja cada cuadro con Chrome, Edge o el navegador de Playwright, y no encontró ninguno.',
      pasos: [`En la carpeta ${carpeta}, abre INSTALAR-TODO${ext}: descarga el navegador interno.`,
        'O instala Google Chrome desde google.com/chrome.', 'Vuelve aquí y pulsa «Revisar otra vez».'],
      enlace: { texto: 'Descargar Google Chrome', url: 'https://www.google.com/chrome/' },
    });
  }
  if (!estado.ia.gratis && !estado.ia.claude) {
    faltan.push({
      id: 'ia', icono: 'groq', titulo: 'Conecta la IA que escribe las clases',
      porque: 'Nueva clase › IA gratis usa Groq para escribir el guion y las diapositivas. La cuenta es gratis.',
      pasos: ['Entra a console.groq.com e inicia sesión con tu cuenta de Google.',
        'En API Keys, pulsa Create API Key y copia la clave (empieza con gsk_).',
        'Aquí, en Ajustes › Groq, pégala en «API Key de Groq» y pulsa Guardar.'],
      enlace: { texto: 'Abrir console.groq.com', url: 'https://console.groq.com/keys' },
      ajuste: { id: 'groq', texto: 'Pegar la clave' },
    });
  }
  // La voz de Hugging Face no basta sola: alcanza para unos 6 bloques al día y, si la clase no entra, sale con la
  // voz local; sin la voz local, con la del sistema.
  if (!v.local && !v.voicestudio && !v.azure && !v.elevenlabs) {
    faltan.push({
      id: 'voz', icono: 'audio', titulo: 'Instala la voz local gratis',
      porque: v.clonada
        ? 'La voz de Hugging Face alcanza para unos 6 bloques al día. Una clase de 2 a 3 min necesita la voz local; sin ella sale la voz del sistema, que suena robótica.'
        : 'Sin una voz instalada, la clase sale con la voz del sistema, que suena robótica.',
      pasos: [`En la carpeta ${carpeta}, abre INSTALAR-VOZ-LOCAL${ext}: instala la voz local gratis (unos 150 MB, sin cuenta).`,
        'Cuando termine, pulsa «Revisar otra vez».',
        'Si prefieres tu propia voz, hazla después en Ajustes › Tu voz en esta PC.'],
      ajuste: { id: 'piper', texto: 'Ver la voz local' },
    });
  }
  const opcionales = [];
  if (!estado.drive.conectado) opcionales.push({ id: 'drive', titulo: 'Google Drive', texto: 'cada video se guarda solo en la carpeta del equipo' });
  if (!estado.ia.vision) opcionales.push({ id: 'gemini', titulo: 'IA que lee láminas', texto: 'solo para clases hechas con tus láminas' });
  return { faltan, opcionales, local, sistema: win ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux', carpeta };
}

const esLocal = req => /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');
const SONIDOS = {}; // sonidos de transicion ya sintetizados
let metaPaginas = null; // paginas de Facebook leidas con el token pegado, para elegir una (10 min)
const avisoRedes = m => console.log(`[redes] ${m}`);
const revisarCola = () => procesarCola(leerEnv(), avisoRedes).catch(e => console.log(`[redes] ${texto(e)}`));
let conectando = null; // proceso de "drive.mjs conectar" en marcha
const enmascarar = v => (v ? `${'•'.repeat(6)}${String(v).slice(-4)}` : '');

// ---------------------------------------------------------------- rutas
async function rutaApi(req, res, url) {
  const p = url.pathname;
  const m = (patron) => patron.exec(p);
  let r;

  if (p === '/api/login' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || '';
    const recientes = (intentos.get(ip) || []).filter(x => x > Date.now() - 60000);
    if (recientes.length >= 8) return json(res, 429, { error: 'Demasiados intentos. Espera un minuto.' });
    const { clave } = await leerJson(req);
    if (!claveCorrecta(clave)) { recientes.push(Date.now()); intentos.set(ip, recientes); return json(res, 401, { error: 'Clave incorrecta' }); }
    const token = crypto.randomBytes(24).toString('hex');
    sesiones.set(token, Date.now() + 12 * 3600e3);
    guardarSesiones();
    res.setHeader('Set-Cookie', `sesion=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
    return json(res, 200, { ok: true });
  }
  if (!sesionValida(req)) return json(res, 401, { error: 'Inicia sesión' });

  if (p === '/api/salir' && req.method === 'POST') {
    const t = /(?:^|;\s*)sesion=([a-f0-9]{48})/.exec(req.headers.cookie || '');
    if (t) { sesiones.delete(t[1]); guardarSesiones(); }
    res.setHeader('Set-Cookie', 'sesion=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return json(res, 200, { ok: true });
  }
  if (p === '/api/estado') {
    const env = leerEnv();
    const vision = configVision(env);
    const datos = {
      ia: {
        claude: !!env.ANTHROPIC_API_KEY, gratis: !!(env.IA_GRATIS_KEY || /localhost|127\.0\.0\.1/.test(env.IA_GRATIS_URL || '')),
        vision: !!(vision.IA_GRATIS_KEY || /localhost|127\.0\.0\.1/.test(vision.IA_GRATIS_URL)), modeloVision: vision.IA_GRATIS_MODELO || '',
      },
      voz: {
        clonada: vozLista(RAIZ, env),          // la voz elegida de Hugging Face esta lista para usarse
        clonadaVoz: vozElegida(env),           // avatar | mujer | hombre | propia
        cupoClonada: cupoHoy(RAIZ, env),       // bloques de Hugging Face usados y libres hoy (contados por el estudio)
        clonadaPropia: hayReferencia(RAIZ),    // ya grabaste tu voz de referencia
        voicestudio: vozVSLista(env),          // tu voz ya esta creada en VoiceStudio (en esta PC)
        vocesSpace: Object.fromEntries(Object.entries(VOCES_SPACE).map(([k, v]) => [k, v.nombre])),
        limitesClonada: LIMITES_CLONADA,
        elevenlabs: !!(env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID),
        azure: !!(env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION),
        local: !!env.VOZ_LOCAL_URL || fs.existsSync(path.join(RAIZ, 'voces', `${env.PIPER_VOZ || 'es_MX-claude-high'}.onnx`)),
      },
      drive: {
        modo: env.DRIVE_RUTA_LOCAL ? 'local' : 'api',
        cliente: drive.tieneCliente(),
        conectado: env.DRIVE_RUTA_LOCAL ? fs.existsSync(env.DRIVE_RUTA_LOCAL) : drive.conectado(),
        carpeta: !!drive.idCarpeta(env.DRIVE_CARPETA_ID) || !!env.DRIVE_RUTA_LOCAL,
        conectando: !!conectando, local: esLocal(req),
      },
      logo: fs.existsSync(path.join(RAIZ, 'marca', 'logo.png')),
      redes: estadoRedes(env),
    };
    datos.requisitos = await requisitos(datos, esLocal(req), url.searchParams.has('revisar'));
    return json(res, 200, datos);
  }
  if (p === '/api/drive/cliente' && req.method === 'POST') {
    let j;
    try { j = JSON.parse(String((await leerJson(req)).json || '')); } catch { return json(res, 400, { error: 'Eso no es un JSON válido: pega el contenido completo del archivo descargado de Google Cloud.' }); }
    if (!j || !j.installed || !j.installed.client_id || !j.installed.client_secret) {
      return json(res, 400, { error: j && j.web ? 'Ese cliente es de tipo «Aplicación web». Crea uno de tipo «App de escritorio».' : 'Ese JSON no es un cliente OAuth de tipo «App de escritorio».' });
    }
    fs.writeFileSync(path.join(RAIZ, 'google-drive-cliente.json'), JSON.stringify(j, null, 2));
    return json(res, 200, { ok: true });
  }
  if (p === '/api/drive/conectar' && req.method === 'POST') {
    // el permiso se da en el navegador de la PC del estudio (Google vuelve a 127.0.0.1)
    if (!esLocal(req)) return json(res, 403, { error: `Conecta Drive desde la PC del estudio (http://localhost:${PUERTO}) o con CONECTAR-DRIVE.` });
    if (!drive.tieneCliente()) return json(res, 400, { error: 'Primero guarda el cliente OAuth (JSON) de Google Cloud.' });
    if (!conectando) {
      conectando = spawn(process.execPath, [path.join(RAIZ, 'motor', 'drive.mjs'), 'conectar'], { cwd: RAIZ, env: { ...process.env, ...leerEnv() }, windowsHide: true });
      conectando.on('close', () => { conectando = null; });
      conectando.on('error', () => { conectando = null; });
    }
    return json(res, 200, { ok: true });
  }
  if (p === '/api/clases' && req.method === 'GET') {
    const lista = fs.existsSync(CLASES) ? fs.readdirSync(CLASES).filter(slugValido).map(resumen).filter(Boolean) : [];
    lista.sort((a, b) => ((b.video && b.video.fecha) || 0) - ((a.video && a.video.fecha) || 0) || a.tema.localeCompare(b.tema));
    return json(res, 200, lista);
  }
  if (p === '/api/clases' && req.method === 'POST') {
    const { ficha = {}, modo = 'manual', guion = '', laminas = [] } = await leerJson(req, 150 << 20);
    if (Array.isArray(laminas) && laminas.length) {
      // las laminas se guardan aparte mientras la IA escribe; despues la carpeta toma el nombre del tema
      const tmp = path.join(CLASES, `.nueva-${crypto.randomBytes(4).toString('hex')}`);
      try {
        const rutas = guardarLaminas(tmp, laminas);
        const { clase, uso, aviso } = await generarClase({ ficha, modo, guion, env: leerEnv(), laminas: rutas, dir: tmp });
        if (!clase.tema) clase.tema = 'Clase con láminas';
        const slug = slugDe(clase.tema);
        fs.renameSync(tmp, dirClase(slug));
        guardarClase(slug, clase);
        fs.writeFileSync(path.join(dirClase(slug), 'ficha.json'), JSON.stringify({ ...ficha, modo, laminas: rutas.length, creada: new Date().toISOString() }, null, 2));
        return json(res, 200, { slug, uso, aviso });
      } catch (e) {
        fs.rmSync(tmp, { recursive: true, force: true });
        throw e;
      }
    }
    if (!String(ficha.tema || '').trim()) return json(res, 400, { error: 'Escribe el tema de la clase' });
    const { clase, uso, aviso } = await generarClase({ ficha, modo, guion, env: leerEnv() });
    const slug = slugDe(clase.tema);
    guardarClase(slug, clase);
    fs.writeFileSync(path.join(dirClase(slug), 'ficha.json'), JSON.stringify({ ...ficha, modo, creada: new Date().toISOString() }, null, 2));
    return json(res, 200, { slug, uso, aviso });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)$/))) {
    const slug = r[1];
    const clase = leerClase(slug);
    if (!clase) return json(res, 404, { error: 'No existe esa clase' });
    if (req.method === 'GET') return json(res, 200, { clase, resumen: resumen(slug), archivos: archivosDe(slug), codigo: fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) });
    if (req.method === 'PUT') {
      const { clase: nueva } = await leerJson(req);
      const conCodigo = fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) && !(nueva.diapositivas || []).length;
      // revalida estructura (ids, tipos, largos) sin cambiar los textos que escribio el docente
      const limpia = normalizar({ ...nueva, pronunciacion: Object.entries(nueva.pronunciacion || {}).map(([escrito, dice]) => ({ escrito, dice })) }, nueva, nueva);
      if (conCodigo) delete limpia.diapositivas;
      guardarClase(slug, limpia);
      return json(res, 200, { ok: true, clase: limpia });
    }
    if (req.method === 'DELETE') {
      fs.rmSync(dirClase(slug), { recursive: true, force: true });
      fs.rmSync(path.join(RAIZ, 'salidas', `${slug}.mp4`), { force: true });
      fs.rmSync(path.join(RAIZ, 'salidas', `${slug}.html`), { force: true });
      return json(res, 200, { ok: true });
    }
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/ia$/)) && req.method === 'POST') {
    const clase = leerClase(r[1]);
    if (!clase) return json(res, 404, { error: 'No existe esa clase' });
    const { modo = 'gratis', laminas = false } = await leerJson(req);
    const ficha = fs.existsSync(path.join(dirClase(r[1]), 'ficha.json')) ? JSON.parse(fs.readFileSync(path.join(dirClase(r[1]), 'ficha.json'), 'utf8')) : {};
    // con laminas, la IA las vuelve a mirar y reescribe lo que dice la voz; sin laminas, rehace las diapositivas
    const rutas = laminas ? laminasDe(clase) : [];
    if (laminas && !rutas.length) return json(res, 400, { error: 'Esta clase no tiene láminas' });
    const { clase: nueva, uso, aviso } = rutas.length
      ? await generarClase({ ficha: { ...ficha, ...clase }, modo, env: leerEnv(), base: clase, laminas: rutas, dir: dirClase(r[1]) })
      : await generarClase({ ficha: { ...ficha, ...clase }, modo, guion: clase.bloques, env: leerEnv(), base: clase });
    guardarClase(r[1], nueva);
    return json(res, 200, { ok: true, clase: nueva, uso, aviso });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/archivo$/))) {
    const slug = r[1];
    if (!leerClase(slug)) return json(res, 404, { error: 'No existe esa clase' });
    const nombre = String(url.searchParams.get('nombre') || '');
    const lamina = /^laminas\/\d{2}\.jpg$/.test(nombre); // reemplazar una lamina (el navegador la manda en JPG)
    const valido = lamina || /^hyperframes\/assets\/l\d{2}\.(jpg|jpeg|png|webp)$/i.test(nombre) || /^hyperframes\/assets\/(avatar|l\d{2}-avatar)\.(mp4|webm)$/.test(nombre) || /^(voz\/(completa|\d{2})\.(m4a|mp3|wav|ogg|opus|aac|flac|webm|mp4|mov|aiff)|(camara|avatar)\.(mp4|mov|webm|m4v)|avatar-foto\.(jpg|jpeg|png|webp))$/i.test(nombre);
    if (!valido) return json(res, 400, { error: 'Nombre de archivo no permitido' });
    const destino = path.join(dirClase(slug), ...nombre.split('/'));
    if (req.method === 'DELETE') {
      if (lamina) return json(res, 400, { error: 'Las láminas se reemplazan, no se borran' });
      fs.rmSync(destino, { force: true });
      return json(res, 200, { ok: true });
    }
    if (req.method === 'PUT') {
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      // un solo archivo por tipo: borra las otras extensiones del mismo nombre
      const baseNom = path.basename(destino).replace(/\.[^.]+$/, '');
      for (const f of fs.readdirSync(path.dirname(destino))) if (f.replace(/\.[^.]+$/, '') === baseNom) fs.rmSync(path.join(path.dirname(destino), f), { force: true });
      const tmp = destino + '.subiendo';
      const salida = fs.createWriteStream(tmp);
      let tam = 0;
      await new Promise((resolve, reject) => {
        req.on('data', d => { tam += d.length; if (tam > 2 * 1024 ** 3) { req.destroy(); reject(new Error('Archivo de más de 2 GB')); } });
        req.pipe(salida);
        salida.on('finish', resolve);
        req.on('error', reject);
        salida.on('error', reject);
      });
      fs.renameSync(tmp, destino);
      return json(res, 200, { ok: true, archivos: archivosDe(slug) });
    }
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/hyperframes$/))) {
    if (!leerClase(r[1])) return json(res, 404, { error: 'No existe esa clase' });
    if (req.method === 'GET') return json(res, 200, estadoHyperframes(r[1]));
    if (req.method === 'POST') {
      const { reconstruir = false } = await leerJson(req);
      return json(res, 200, await generarProyecto({ slug: r[1], env: leerEnv(), reconstruir: !!reconstruir }));
    }
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/hyperframes\/imagen\/(l\d{2})$/))) {
    const imagen = estadoHyperframes(r[1]).imagenes.find(i => i.id === r[2]);
    if (!imagen || !imagen.archivo) return json(res, 404, { error: 'Esa imagen aún no existe' });
    return enviarArchivo(req, res, path.join(dirClase(r[1]), 'hyperframes', ...imagen.archivo.split('/')), { descarga: null });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/hyperframes\/video$/))) {
    return enviarArchivo(req, res, path.join(dirClase(r[1]), 'hyperframes', 'renders', `${r[1]}.mp4`), { descarga: url.searchParams.has('descargar') ? `${r[1]}.mp4` : null });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/trabajo$/)) && req.method === 'POST') {
    if (!leerClase(r[1])) return json(res, 404, { error: 'No existe esa clase' });
    const { modo } = await leerJson(req);
    if (!Object.hasOwn(MODOS, modo)) return json(res, 400, { error: 'Modo inválido' });
    if (modo === 'hyperframes') {
      const hf = estadoHyperframes(r[1]);
      if (!hf.existe) return json(res, 400, { error: 'Primero genera las láminas' });
      if (hf.imagenes.some(i => !i.archivo)) return json(res, 400, { error: 'Faltan imágenes por subir' });
    }
    return json(res, 200, encolar(r[1], modo));
  }
  if (p === '/api/trabajos') return json(res, 200, trabajos);
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/video$/))) {
    const borrador = url.searchParams.get('borrador') === '1';
    const f = path.join(RAIZ, 'salidas', `${r[1]}${borrador ? '-borrador' : ''}.mp4`);
    return enviarArchivo(req, res, f, { descarga: url.searchParams.get('ver') === '1' ? null : path.basename(f) });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/html$/))) {
    // la clase en un solo archivo HTML (se descarga: abrirlo aqui no tiene sentido)
    return enviarArchivo(req, res, path.join(RAIZ, 'salidas', `${r[1]}.html`), { descarga: `${r[1]}.html` });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/capturas$/))) {
    const d = path.join(dirClase(r[1]), 'salida', 'capturas');
    const lista = fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.jpg')).sort() : [];
    return json(res, 200, lista.map(f => `/clases/${r[1]}/salida/capturas/${f}?t=${fs.statSync(path.join(d, f)).mtimeMs}`));
  }
  // ---- voz clonada (Hugging Face): la grabacion de referencia y el boton Probar
  if (p === '/api/voz-clonada/referencia') {
    if (req.method === 'GET') return enviarArchivo(req, res, rutaReferencia(RAIZ));
    if (req.method === 'DELETE') { fs.rmSync(rutaReferencia(RAIZ), { force: true }); return json(res, 200, { ok: true }); }
    if (req.method === 'PUT') {
      const ext = String(url.searchParams.get('ext') || 'webm').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'webm';
      const tmp = path.join(RAIZ, 'voces', `referencia.subida.${ext}`);
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      const partes = [];
      let tam = 0;
      await new Promise((resolve, reject) => {
        req.on('data', d => { tam += d.length; if (tam > 60 << 20) { req.destroy(); reject(new Error('La grabación pesa más de 60 MB: sube solo 10 a 20 segundos')); } else partes.push(d); });
        req.on('end', resolve);
        req.on('error', reject);
      });
      fs.writeFileSync(tmp, Buffer.concat(partes));
      try {
        return json(res, 200, { ok: true, segundos: guardarReferencia(RAIZ, tmp, leerEnv()) });
      } catch (e) {
        return json(res, 400, { error: texto(e) });
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    }
  }
  if (p === '/api/voz-clonada/token' && req.method === 'GET') return json(res, 200, await revisarToken(leerEnv().HF_TOKEN));
  // lo que le falta a una clase con la voz de Hugging Face y si entra en el cupo de hoy (para recomendar la voz)
  if (p === '/api/voz-clonada/plan' && req.method === 'GET') {
    const slug = String(url.searchParams.get('clase') || '');
    const f = path.join(dirClase(slug), 'clase.json');
    if (!/^[\w-]+$/.test(slug) || !fs.existsSync(f)) return json(res, 404, { error: 'No existe esa clase' });
    const clase = JSON.parse(fs.readFileSync(f, 'utf8'));
    const plan = planClonada(RAIZ, clase, path.join(dirClase(slug), 'salida', 'voz'), leerEnv());
    return json(res, 200, { ...plan, genero: generoAvatar(clase), nombreVoz: VOCES_SPACE[plan.voz] ? VOCES_SPACE[plan.voz].nombre : 'Tu voz clonada' });
  }
  if (p === '/api/voz-clonada/probar' && req.method === 'POST') {
    const datos = await leerJson(req);
    const frase = String(datos.texto || '').replace(/\s+/g, ' ').trim();
    const env = leerEnv();
    // probar sin guardar; "avatar" se prueba con el avatar predeterminado (docente hombre)
    const voz = datos.voz in VOCES_SPACE || datos.voz === 'propia' ? datos.voz : vozDeClase({ ...env, VOZ_CLONADA_VOZ: datos.voz || env.VOZ_CLONADA_VOZ }, {});
    if (!frase) return json(res, 400, { error: 'Escribe una frase para probar' });
    if (frase.length > LIMITES_CLONADA.caracteres) return json(res, 400, { error: `El proveedor acepta como máximo ${LIMITES_CLONADA.caracteres} caracteres por pedido: tu frase tiene ${frase.length}` });
    if (voz === 'propia' && !hayReferencia(RAIZ)) return json(res, 400, { error: 'Primero sube o graba tu voz de referencia, o prueba una voz del Space' });
    let wav;
    try {
      wav = await (await sesionClonada(RAIZ, env, voz))(frase);
    } catch (e) {
      return json(res, 502, { error: texto(e) });
    }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="voz-clonada-prueba.wav"' });
    return res.end(wav);
  }
  // ---- tu voz en esta PC (VoiceStudio): estado, abrir la app, crear tu voz con la grabacion de referencia y Probar
  if (p === '/api/voicestudio/estado' && req.method === 'GET') {
    return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  }
  if (p === '/api/voicestudio/abrir' && req.method === 'POST') {
    try { await abrirVS(leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  }
  if (p === '/api/voicestudio/instalar-motor' && req.method === 'POST') {
    try { await instalarMotorVS(leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  }
  if (p === '/api/voicestudio/perfil' && req.method === 'POST') {
    let id;
    try { id = await crearPerfilVS(RAIZ, leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    guardarEnv({ VOICESTUDIO_PERFIL: id });
    ENV = leerEnv();
    return json(res, 200, { ok: true, perfil: id });
  }
  // sonido de una transicion (el editor lo hace sonar al elegirla); se sintetiza una vez y queda en memoria
  const mSonido = p.match(/^\/api\/sonido\/(deslizar|zoom|barrido|empuje|destello|circulo|glitch|giro)$/);
  if (mSonido && req.method === 'GET') {
    const wav = SONIDOS[mSonido[1]] || (SONIDOS[mSonido[1]] = sonidoWav(mSonido[1]));
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(wav);
  }
  // ---------- redes sociales: conectar y publicar (motor/redes.mjs)
  if (p === '/api/redes/estado' && req.method === 'GET') return json(res, 200, estadoRedes(leerEnv()));
  if ((p === '/api/redes/youtube/conectar' || p === '/api/redes/tiktok/conectar') && req.method === 'POST') {
    if (!esLocal(req)) return json(res, 403, { error: `Conecta las redes desde la PC del estudio (http://localhost:${PUERTO}): el permiso vuelve a esa PC.` });
    try {
      const { url: dir, listo } = await (p.includes('youtube') ? conectarYouTube() : conectarTikTok(leerEnv()));
      listo.then(() => avisoRedes('cuenta conectada')).catch(e => avisoRedes(texto(e)));
      return json(res, 200, { url: dir });
    } catch (e) { return json(res, 400, { error: texto(e) }); }
  }
  if (p === '/api/redes/meta/paginas' && req.method === 'POST') {
    const { token } = await leerJson(req);
    if (!String(token || '').trim()) return json(res, 400, { error: 'Pega el token de usuario del Explorador de la API Graph' });
    try {
      const paginas = await paginasMeta(leerEnv(), String(token).trim());
      metaPaginas = { paginas, vence: Date.now() + 10 * 60e3 };
      return json(res, 200, { paginas: paginas.map(({ token: _t, ...x }) => x) });
    } catch (e) { return json(res, 400, { error: texto(e) }); }
  }
  if (p === '/api/redes/meta/pagina' && req.method === 'POST') {
    const { id } = await leerJson(req);
    const pg = metaPaginas && metaPaginas.vence > Date.now() && metaPaginas.paginas.find(x => x.id === String(id));
    if (!pg) return json(res, 400, { error: 'Pasaron más de 10 minutos: vuelve a pegar el token' });
    const limpio = v => String(v || '').replace(/[\r\n]+/g, ' ').trim();
    guardarEnv({ META_PAGINA_ID: pg.id, META_PAGINA_TOKEN: pg.token, META_PAGINA_NOMBRE: limpio(pg.nombre), META_IG_ID: pg.igId, META_IG_USUARIO: limpio(pg.igUsuario) });
    ENV = leerEnv();
    metaPaginas = null;
    return json(res, 200, estadoRedes(ENV));
  }
  if (p === '/api/publicaciones' && req.method === 'GET') {
    const slug = url.searchParams.get('slug') || '';
    const lista = leerCola().publicaciones.filter(x => !slug || x.slug === slug).sort((a, b) => b.creada - a.creada).slice(0, 30);
    const video = /^[\w-]+$/.test(slug) && fs.existsSync(path.join(RAIZ, 'salidas', `${slug}.mp4`));
    return json(res, 200, { video, redes: estadoRedes(leerEnv()), lista });
  }
  if (p === '/api/publicaciones' && req.method === 'POST') {
    try {
      const pub = nuevaPublicacion(await leerJson(req), leerEnv());
      revisarCola();
      return json(res, 200, pub);
    } catch (e) { return json(res, 400, { error: texto(e) }); }
  }
  const mPub = p.match(/^\/api\/publicaciones\/([a-f0-9]+)\/(cancelar|reintentar)$/);
  if (mPub && req.method === 'POST') {
    const { red } = await leerJson(req);
    try {
      const pub = cambiarPublicacion(mPub[1], String(red || ''), mPub[2]);
      if (mPub[2] === 'reintentar') revisarCola();
      return json(res, 200, pub);
    } catch (e) { return json(res, 400, { error: texto(e) }); }
  }
  // voces guardadas en VoiceStudio: elegir cual se clona en las clases (VOICESTUDIO_PERFIL)
  if (p === '/api/voicestudio/voces' && req.method === 'GET') {
    try { return json(res, 200, { voces: await vocesVS(leerEnv()), actual: leerEnv().VOICESTUDIO_PERFIL || '' }); }
    catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  const mVozVS = p.match(/^\/api\/voicestudio\/voces\/([\w-]+)\/audio$/);
  if (mVozVS && req.method === 'GET') {
    try {
      const a = await audioVozVS(leerEnv(), mVozVS[1]);
      res.writeHead(200, { 'Content-Type': a.tipo, 'Content-Length': a.datos.length, 'Cache-Control': 'no-store' });
      return res.end(a.datos);
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/voicestudio/usar' && req.method === 'POST') {
    const { id } = await leerJson(req);
    try {
      const v = (await vocesVS(leerEnv())).find(x => x.id === String(id || ''));
      if (!v) return json(res, 400, { error: 'Esa voz ya no está en VoiceStudio' });
      guardarEnv({ VOICESTUDIO_PERFIL: v.id });
      ENV = leerEnv();
      return json(res, 200, { ok: true, voz: v });
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/voicestudio/probar' && req.method === 'POST') {
    const frase = String((await leerJson(req)).texto || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!frase) return json(res, 400, { error: 'Escribe una frase para probar' });
    let wav;
    try { wav = await hablarVS(leerEnv(), frase); } catch (e) { return json(res, 502, { error: texto(e) }); }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="mi-voz-prueba.wav"' });
    return res.end(wav);
  }
  if (p === '/api/ajustes' && req.method === 'GET') {
    const env = leerEnv();
    return json(res, 200, Object.fromEntries(Object.entries(AJUSTES).map(([k, o]) => [k, o.secreto ? enmascarar(env[k]) : env[k] || ''])));
  }
  if (p === '/api/ajustes' && req.method === 'POST') {
    const datos = await leerJson(req);
    const cambios = {};
    for (const [k, v] of Object.entries(datos)) {
      if (!(k in AJUSTES)) continue;
      const valor = String(v == null ? '' : v).replace(/[\r\n]/g, '').trim();
      if (AJUSTES[k].secreto && (valor === '' || valor.startsWith('••'))) continue; // sin cambios
      if (k === 'WEB_CLAVE' && valor.length < 6) return json(res, 400, { error: 'La clave de la web debe tener al menos 6 caracteres' });
      if (k === 'HF_TOKEN' && !tokenValido(valor)) return json(res, 400, { error: 'Eso no es un token de Hugging Face: empieza con hf_ y tiene unos 37 caracteres. En Hugging Face pulsa «Copy» junto al token (no copies su nombre).' });
      cambios[k] = valor;
    }
    guardarEnv(cambios);
    ENV = leerEnv();
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'No encontrado' });
}

// archivos estaticos que usa la plantilla del video (vista previa) y la web
function rutaEstatica(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const publico = path.join(PUBLICO, path.normalize(p));
  if (publico.startsWith(PUBLICO + path.sep) && fs.existsSync(publico) && fs.statSync(publico).isFile()) return enviarArchivo(req, res, publico);
  const f = path.join(RAIZ, path.normalize(p));
  const rel = path.relative(RAIZ, f).split(path.sep);
  // las fuentes se usan tambien en la pantalla de entrada (sin sesion): son archivos publicos
  const fuente = rel[0] === 'node_modules' && rel[1] === '@fontsource' && /\.woff2?$/.test(f);
  if (!fuente && !sesionValida(req)) { res.writeHead(401); return res.end(); }
  const permitido = rel[0] === 'motor' || rel[0] === 'marca' || (rel[0] === 'clases' && slugValido(rel[1])) ||
    (rel[0] === 'node_modules' && (rel[1] === 'gsap' || rel[1] === '@fontsource' || rel[1] === 'pdfjs-dist'));
  if (!permitido || rel.some(x => x.startsWith('.') || x === '..')) { res.writeHead(403); return res.end(); }
  return enviarArchivo(req, res, f);
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) await rutaApi(req, res, url);
    else rutaEstatica(req, res, url);
  } catch (e) {
    console.error('[!]', texto(e));
    if (!res.headersSent) json(res, 500, { error: texto(e) });
    else res.end();
  }
});
servidor.requestTimeout = 15 * 60 * 1000; // generar con IA o subir videos grandes puede tardar
// publicaciones programadas: lo que quedo a medias vuelve a la cola, y se revisa cada minuto
reanudarCola();
setTimeout(revisarCola, 5000);
setInterval(revisarCola, 60e3);
servidor.listen(PUERTO, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n==================================================');
  console.log('  ESTUDIO DE CLASES USS - la web esta encendida');
  console.log('==================================================');
  console.log(`  En esta PC:        http://localhost:${PUERTO}`);
  for (const ip of ips) console.log(`  Desde otra PC:     http://${ip}:${PUERTO}`);
  console.log('  Clave:             la de WEB_CLAVE en el archivo .env');
  console.log('  Deja esta ventana abierta mientras tu equipo la use (Ctrl+C para apagar).\n');
});
