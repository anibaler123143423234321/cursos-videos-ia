// Tu voz clonada en esta PC, gratis y sin limite, con VoiceStudio (app de escritorio, AGPL-3.0,
// github.com/debpalash/VoiceStudio). El estudio NO copia su codigo: le habla por su API local
// (http://127.0.0.1:3900, compatible con la de OpenAI), igual que a cualquier otro proveedor de voz.
// Motor por defecto: MOSS-TTS-Nano (OpenMOSS, Apache-2.0, 20 idiomas con espanol, clona con un audio corto y corre en el
// procesador en tiempo real: Mac y Windows sin tarjeta grafica). VoxCPM2 se probo y se quito: en un Mac M4 tardaba unas
// 7 veces lo que dura la voz. El modelo por defecto de
// VoiceStudio (OmniVoice) no se usa: sus pesos son CC-BY-NC y prohiben el uso comercial.
// La voz de referencia es la misma de «Mi voz clonada» (voces/referencia.wav, 10 a 20 s).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { rutaReferencia, hayReferencia } from './voz-clonada.mjs';

export const VS_URL = 'http://127.0.0.1:3900';
export const VS_MOTOR = 'moss-tts-nano';
export const VS_PERFIL_NOMBRE = 'Mi voz (Estudio USS)';
// Todas las versiones: la 0.5.8 (la «latest» estable de dic. 2026) falla con MOSS-TTS-Nano; el arreglo esta en la 0.5.9 o mas nueva
export const VS_DESCARGAS = 'https://github.com/debpalash/VoiceStudio/releases';
// Modelo de cada motor (el que se descarga con «Instalar el motor»)
const REPO_MOTOR = { 'moss-tts-nano': 'OpenMOSS-Team/MOSS-TTS-Nano-100M', voxcpm2: 'openbmb/VoxCPM2', omnivoice: 'k2-fsa/OmniVoice', cosyvoice: 'FunAudioLLM/Fun-CosyVoice3-0.5B-2512' };

// Donde quedo instalada la app en esta PC ('' si no esta): asi la web muestra la guia de instalacion.
// Mac: /Applications. Windows: el instalador la deja en %LOCALAPPDATA%\Programs\VoiceStudio (o en VOICESTUDIO_APP).
export function appVS(env = process.env) {
  const casa = os.homedir();
  const rutas = [env.VOICESTUDIO_APP,
    ...(process.platform === 'darwin' ? ['/Applications/VoiceStudio.app', path.join(casa, 'Applications', 'VoiceStudio.app')] : []),
    ...(process.platform === 'win32' ? [path.join(env.LOCALAPPDATA || path.join(casa, 'AppData', 'Local'), 'Programs', 'VoiceStudio', 'VoiceStudio.exe'),
      path.join(env.ProgramFiles || 'C:\\Program Files', 'VoiceStudio', 'VoiceStudio.exe')] : [])];
  return rutas.find(r => r && fs.existsSync(r)) || '';
}

export const urlVS = (env = process.env) => String(env.VOICESTUDIO_URL || VS_URL).trim().replace(/\/+$/, '');
export const motorVS = (env = process.env) => String(env.VOICESTUDIO_MOTOR || VS_MOTOR).trim();
export const perfilVS = (env = process.env) => String(env.VOICESTUDIO_PERFIL || '').trim();
// Firma de la cache por bloque: cambia si cambias de motor, de perfil o de grabacion (el perfil conserva su id)
export function firmaVS(raiz, env = process.env) {
  const ref = hayReferencia(raiz) ? crypto.createHash('sha1').update(fs.readFileSync(rutaReferencia(raiz))).digest('hex') : '';
  return { motor: 'voicestudio', modelo: motorVS(env), perfil: perfilVS(env), ref };
}
// Lista para usarse en una clase: ya se creo tu voz en VoiceStudio (si la app esta cerrada, el estudio la abre)
export const vozVSLista = (env = process.env) => !!perfilVS(env);

async function pedir(env, ruta, opciones = {}, ms = 15000) {
  const ctl = new AbortController();
  const reloj = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${urlVS(env)}${ruta}`, { ...opciones, signal: ctl.signal });
    if (!r.ok) {
      const cuerpo = await r.text().catch(() => '');
      let detalle = cuerpo;
      try { const j = JSON.parse(cuerpo); detalle = j.detail ? (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)) : cuerpo; } catch { /* texto plano */ }
      throw new Error(`VoiceStudio respondio ${r.status}: ${String(detalle).slice(0, 300)}`);
    }
    return r;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`VoiceStudio no respondio en ${Math.round(ms / 1000)} s`);
    if (/fetch failed|ECONNREFUSED/i.test(String(e.message) + String(e.cause && e.cause.code))) {
      throw Object.assign(new Error('VoiceStudio no esta abierta en esta PC'), { cerrada: true });
    }
    throw e;
  } finally {
    clearTimeout(reloj);
  }
}

// ¿Esta abierta y lista? null si no responde.
export async function saludVS(env = process.env) {
  try { return await (await pedir(env, '/health', {}, 4000)).json(); } catch { return null; }
}

// Abre la app si esta cerrada y espera a que su servidor local responda (la primera carga tarda un poco).
export async function abrirVS(env = process.env, esperaMs = 120000) {
  const s = await saludVS(env);
  if (s && s.status === 'ok') return s;
  if (!s) {
    const app = appVS(env);
    if (!app) throw new Error('VoiceStudio no esta instalada en esta PC: sigue la guia de Ajustes › Tu voz en esta PC');
    if (process.platform === 'darwin') spawn('open', ['-g', '-a', app], { detached: true, stdio: 'ignore' }).unref();
    else spawn(app, [], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
  const fin = Date.now() + esperaMs;
  while (Date.now() < fin) {
    await new Promise(r => setTimeout(r, 2500));
    const h = await saludVS(env);
    if (h && h.status === 'ok') return h;
  }
  throw new Error('VoiceStudio no termino de abrir en 2 minutos: abrela a mano y vuelve a intentar');
}

// Estado para la web: app abierta, motor listo, modelo bajado, tu voz creada.
export async function estadoVS(raiz, env = process.env) {
  const salud = await saludVS(env);
  const r = { abierta: !!salud && salud.status === 'ok', iniciando: !!salud && salud.status !== 'ok', version: salud && salud.version, motor: motorVS(env),
    motorListo: false, modeloListo: false, perfil: perfilVS(env), perfilExiste: false, referencia: hayReferencia(raiz),
    sistema: process.platform, arquitectura: process.arch, descargas: VS_DESCARGAS };
  r.instalada = r.abierta || r.iniciando || !!appVS(env);
  if (!r.abierta) return r;
  try {
    const motores = await (await pedir(env, '/engines/tts')).json();
    const m = (motores.backends || []).find(b => b.id === r.motor);
    r.motorListo = !!(m && m.available);
    r.motorNombre = m ? m.display_name : r.motor;
    r.dispositivo = m && m.effective_device;
  } catch { /* sin datos del motor */ }
  try {
    const d = await (await pedir(env, '/models')).json();
    const lista = d.models || d;
    const repo = REPO_MOTOR[r.motor];
    const mod = Array.isArray(lista) && lista.find(x => x.repo_id === repo);
    r.modeloGb = mod && mod.size_gb;
    // «installed» sale true apenas baja el primer archivo: la descarga sigue mientras haya un trabajo en /models/install/status
    const js = ((await (await pedir(env, '/models/install/status')).json()).jobs || []).filter(j => j.repo_id === repo);
    const j = js.find(x => !/done|complete|success/i.test(String(x.state)));
    if (j) r.descarga = { estado: j.state, gb: Math.round((j.bytes_done || 0) / 1e8) / 10, de: Math.round((j.total_bytes || 0) / 1e8) / 10, faltaSeg: Math.round(j.eta_seconds || 0) };
    r.modeloListo = !!(mod && mod.installed) && !j;
  } catch { /* sin datos del modelo */ }
  if (r.perfil) {
    try {
      const p = await (await pedir(env, `/profiles/${encodeURIComponent(r.perfil)}`)).json();
      r.perfilExiste = true;
      r.perfilNombre = p.name || r.perfil;
      r.perfilDemo = !!p.is_demo;
      r.perfilPropio = esPropio(p);
    } catch { r.perfilExiste = false; }
  }
  return r;
}

// La voz creada por el estudio con tu grabacion (no la de prueba de VoiceStudio ni otras que hiciste en la app)
const esPropio = p => !!p && !p.is_demo && p.name === VS_PERFIL_NOMBRE;

// Las voces guardadas en VoiceStudio, para elegir cual se clona en las clases
export async function vocesVS(env = process.env) {
  const d = await (await pedir(env, '/profiles')).json();
  const lista = Array.isArray(d) ? d : d.profiles || [];
  return lista.filter(p => p.kind !== 'design' || p.ref_audio_path).map(p => ({
    id: p.id, nombre: p.name || p.id, idioma: p.language || '', demo: !!p.is_demo, propia: esPropio(p),
  }));
}
// Audio original de una voz (para escucharla antes de elegirla)
export async function audioVozVS(env, id) {
  const r = await pedir(env, `/profiles/${encodeURIComponent(id)}/audio`);
  return { tipo: r.headers.get('content-type') || 'audio/wav', datos: Buffer.from(await r.arrayBuffer()) };
}

// Instala el motor elegido dentro de VoiceStudio: su paquete y su modelo (MOSS-TTS-Nano: 0,4 GB, Apache-2.0).
// Lo pide el boton «Instalar el motor» de la web; el avance se ve en estadoVS (descarga).
export async function instalarMotorVS(env = process.env) {
  await abrirVS(env);
  const motor = motorVS(env);
  const repo = REPO_MOTOR[motor];
  if (!repo) throw new Error(`no se instalar el motor ${motor} desde el estudio: instalalo en VoiceStudio (Ajustes › Modelos)`);
  const motores = await (await pedir(env, '/engines/tts')).json();
  const m = (motores.backends || []).find(b => b.id === motor);
  if (m && !m.available) await pedir(env, `/engines/sidecar/${encodeURIComponent(motor)}/install`, { method: 'POST' }, 60000);
  await pedir(env, '/models/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repo_id: repo }) }, 60000);
  return { motor, repo };
}

// Crea (o reemplaza) tu voz en VoiceStudio con la grabacion de referencia del estudio. Devuelve el id del perfil.
export async function crearPerfilVS(raiz, env = process.env) {
  if (!hayReferencia(raiz)) throw new Error('primero graba o sube tu voz (10 a 20 s) en «Tu grabación»');
  await abrirVS(env);
  const audio = new Blob([fs.readFileSync(rutaReferencia(raiz))], { type: 'audio/wav' });
  // se actualiza solo la voz que creo el estudio; si la elegida es otra (la de prueba), se busca o se crea la propia
  let actual = perfilVS(env);
  const elegida = actual ? await pedir(env, `/profiles/${encodeURIComponent(actual)}`).then(r => r.json()).catch(() => null) : null;
  if (!esPropio(elegida)) actual = ((await vocesVS(env)).find(v => v.propia) || {}).id || '';
  if (actual) {
    try {
      const f = new FormData();
      f.append('ref_audio', audio, 'referencia.wav');
      f.append('language', 'Spanish');
      await pedir(env, `/profiles/${encodeURIComponent(actual)}/audio`, { method: 'PUT', body: f }, 60000);
      return actual;
    } catch (e) {
      if (!/404/.test(e.message)) throw e; // el perfil ya no existe: se crea otro
    }
  }
  const f = new FormData();
  f.append('name', VS_PERFIL_NOMBRE);
  f.append('ref_audio', audio, 'referencia.wav');
  f.append('language', 'Spanish');
  f.append('engine', motorVS(env));
  f.append('kind', 'clone');
  const p = await (await pedir(env, '/profiles', { method: 'POST', body: f }, 60000)).json();
  const id = p.id || (p.profile && p.profile.id);
  if (!id) throw new Error('VoiceStudio no devolvio el id de tu voz');
  return id;
}

// Habla con tu voz: devuelve el WAV. Bloques de hasta 4096 caracteres (los del estudio son mucho mas cortos).
// La primera vez despues de abrir la app, VoiceStudio carga el modelo en memoria, por eso la espera es larga
// (con un motor grande como VoxCPM2 eran unos 2 min 20 s en un M4); los bloques siguientes ya no lo cargan.
export async function hablarVS(env, texto, { perfil = perfilVS(env), ms = 600000 } = {}) {
  if (!perfil) throw new Error('aun no creas tu voz en VoiceStudio (Ajustes › Tu voz en esta PC)');
  await abrirVS(env);
  const r = await pedir(env, '/v1/audio/speech', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: motorVS(env), input: String(texto).slice(0, 4096), voice: perfil, response_format: 'wav', language: 'es' }),
  }, ms).catch(e => {
    if (/no respondio/.test(e.message)) throw new Error(`VoiceStudio no termino la voz en ${Math.round(ms / 60000)} min: revisa que la app siga abierta (la primera vez carga el modelo y tarda unos minutos)`);
    if (e.cerrada) throw new Error('VoiceStudio se cerro mientras hacia la voz: abrela de nuevo y vuelve a intentar');
    if (/'set' and 'list'/.test(e.message)) throw new Error('Tu VoiceStudio tiene un error conocido con MOSS-TTS-Nano (version 0.5.8): instala la 0.5.9 o mas nueva desde github.com/debpalash/VoiceStudio/releases');
    throw e;
  });
  const wav = Buffer.from(await r.arrayBuffer());
  if (wav.length < 2000) throw new Error('VoiceStudio devolvio un audio vacio');
  return wav;
}
