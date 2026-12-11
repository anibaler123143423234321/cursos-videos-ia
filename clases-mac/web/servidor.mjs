#!/usr/bin/env node
// Estudio de clases USS: servidor web modular. Uso: node web/servidor.mjs (o INICIAR-WEB).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { configVision } from './ia.mjs';
import * as drive from '../motor/drive.mjs';
import { vozVSLista } from '../motor/voz-voicestudio.mjs';
import { estadoRedes } from '../motor/redes.mjs';
import { hayReferencia, LIMITES as LIMITES_CLONADA, tokenValido, VOCES_SPACE, vozElegida, vozLista, cupoHoy, buscarFfmpeg } from '../motor/voz-clonada.mjs';
import { navegadorDisponible } from '../motor/navegador.mjs';
import { estadoImagenes } from './imagenes.mjs';
import { RAIZ, PUBLICO, AJUSTES, leerEnv, guardarEnv, enmascarar, inicializarConfigWeb } from './lib/env.mjs';
import { json, leerJson, enviarArchivo, texto } from './lib/http.mjs';
import { esLocal, sesionValida, iniciarSesion, cerrarSesion } from './lib/sesion.mjs';
import { slugValido } from './lib/clases.mjs';
import { manejarRutasClases } from './rutas/clases.mjs';
import { manejarRutasProyectos } from './rutas/proyectos.mjs';
import { manejarRutasImagenes } from './rutas/imagenes.mjs';
import { manejarRutasVoces } from './rutas/voces.mjs';
import { manejarRutasIntegraciones, driveConectando, iniciarColaRedes } from './rutas/integraciones.mjs';

let { env: ENV, puerto: PUERTO } = inicializarConfigWeb();
const ARRANQUE = Date.now().toString(36);
const actualizarEnv = () => { ENV = leerEnv(); };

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

async function rutaApi(req, res, url) {
  const p = url.pathname;
  if (p === '/api/login' && req.method === 'POST') return iniciarSesion(req, res, ENV.WEB_CLAVE);
  if (!sesionValida(req)) return json(res, 401, { error: 'Inicia sesión' });
  if (p === '/api/salir' && req.method === 'POST') return cerrarSesion(req, res);

  if (p === '/api/estado') {
    const env = leerEnv();
    const vision = configVision(env);
    const datos = {
      ia: {
        claude: !!env.ANTHROPIC_API_KEY, gratis: !!(env.IA_GRATIS_KEY || env.IA_GRATIS_KEYS_RESPALDO || /localhost|127\.0\.0\.1/.test(env.IA_GRATIS_URL || '')),
        vision: !!(vision.IA_GRATIS_KEY || /localhost|127\.0\.0\.1/.test(vision.IA_GRATIS_URL)), modeloVision: vision.IA_GRATIS_MODELO || '',
      },
      voz: {
        clonada: vozLista(RAIZ, env),
        clonadaVoz: vozElegida(env),
        cupoClonada: cupoHoy(RAIZ, env),
        clonadaPropia: hayReferencia(RAIZ),
        voicestudio: vozVSLista(env),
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
        conectando: driveConectando(), local: esLocal(req),
      },
      logo: fs.existsSync(path.join(RAIZ, 'marca', 'logo.png')) || fs.existsSync(path.join(RAIZ, 'marca', 'logo-transparente.png')),
      logoTransparente: fs.existsSync(path.join(RAIZ, 'marca', 'logo-transparente.png')),
      redes: estadoRedes(env),
      imagenes: estadoImagenes(env),
      streaming: true,
    };
    datos.requisitos = await requisitos(datos, esLocal(req), url.searchParams.has('revisar'));
    return json(res, 200, datos);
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
      const valor = k === 'IA_GRATIS_KEYS_RESPALDO'
        ? String(v == null ? '' : v).split(/[\r\n,;]+/).map(x => x.trim()).filter(Boolean).join(',')
        : String(v == null ? '' : v).replace(/[\r\n]/g, '').trim();
      if (AJUSTES[k].secreto && (valor === '' || valor.startsWith('••'))) continue;
      if (k === 'WEB_CLAVE' && valor.length < 6) return json(res, 400, { error: 'La clave de la web debe tener al menos 6 caracteres' });
      if (k === 'HF_TOKEN' && !tokenValido(valor)) return json(res, 400, { error: 'Eso no es un token de Hugging Face: empieza con hf_ y tiene unos 37 caracteres. En Hugging Face pulsa «Copy» junto al token (no copies su nombre).' });
      cambios[k] = valor;
    }
    guardarEnv(cambios);
    actualizarEnv();
    return json(res, 200, { ok: true });
  }

  const ctx = { puerto: PUERTO, actualizarEnv };
  for (const fn of [manejarRutasProyectos, manejarRutasClases, manejarRutasImagenes, manejarRutasVoces, manejarRutasIntegraciones]) {
    const r = await fn(req, res, url, ctx);
    if (r !== false) return r;
  }
  return json(res, 404, { error: 'No encontrado' });
}

function rutaEstatica(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const publico = path.join(PUBLICO, path.normalize(p));
  if (publico.startsWith(PUBLICO + path.sep) && fs.existsSync(publico) && fs.statSync(publico).isFile()) {
    if (p === '/index.html') {
      const html = fs.readFileSync(publico, 'utf8').replace('src="js/main.js"', `src="js/main.js?v=${ARRANQUE}"`);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    return enviarArchivo(req, res, publico);
  }
  const f = path.join(RAIZ, path.normalize(p));
  const rel = path.relative(RAIZ, f).split(path.sep);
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
servidor.requestTimeout = 15 * 60 * 1000;
iniciarColaRedes();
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
