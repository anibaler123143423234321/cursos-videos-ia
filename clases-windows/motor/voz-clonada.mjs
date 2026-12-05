// Voz gratis de Hugging Face: el texto va a un Space (Chatterbox Multilingual, espanol latino, licencia MIT)
// por su API publica de Gradio y vuelve un WAV. El calculo pesado lo hacen los servidores de Hugging Face, no esta PC.
// Que voz usa (VOZ_CLONADA_VOZ): "avatar" (por defecto: hombre si el avatar de la clase es un docente hombre, si no
// mujer), "mujer" (la que da el Space, Mexico), "hombre" (la otra del Space) o "propia" (tu voz clonada, voces/referencia.wav).
// Cupo: la cuota gratis rinde unos pocos bloques al dia, asi que el estudio cuenta los pedidos (voces/uso-hugging-face.json)
// y no empieza una clase que no puede terminar hoy (salvo que la clase avance por partes).
// Lo usan el motor (crear-video.mjs) y la web (Ajustes > Voz Hugging Face > Probar).
//
// Limites del Space: 300 caracteres por pedido (aqui se parte el texto por oraciones) y la cuota diaria
// de GPU de Hugging Face (ZeroGPU): 2 min sin cuenta, 5 min con HF_TOKEN de una cuenta gratis, 40 min con PRO.
// Cada pedido gasta unos segundos, pero solo arranca si quedan 90 s libres. La cuota vuelve 24 h despues del primer uso.
// Una sola cuenta: rotar cuentas o IPs para saltar la cuota va contra las reglas de Hugging Face.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const SPACE_DEFECTO = 'ResembleAI/Chatterbox-Multilingual-TTS-es-mx-latam';

// Limites del proveedor, leidos del codigo del Space (app.py y chatterbox/tts.py, diciembre de 2026).
// La web los muestra (Ajustes › Voz Hugging Face) y el servidor los aplica: un solo lugar para cambiarlos.
export const LIMITES = {
  caracteres: 300,          // por pedido: el Space corta el texto en silencio con text_input[:300]
  audioMaxSeg: 40,          // audio generado por pedido: 1000 tokens de voz a 25 por segundo
  referenciaUsaSeg: 10,     // de tu voz de referencia, el modelo usa los primeros 10 s (DEC_COND_LEN)
  referenciaMinSeg: 5,      // el estudio pide al menos 5 s de voz (sin contar silencios)…
  referenciaMaxSeg: 20,     // …y guarda como maximo 20 s
  gpuPorPedidoSeg: 90,      // cada pedido reserva 90 s de GPU: si quedan menos, no arranca
  cuotaDiaMin: { sinCuenta: 2, tokenGratis: 5, pro: 40 }, // ZeroGPU de Hugging Face, por dia
  bloquesDia: 6,            // medido con token gratis: unos 6 pedidos de ~200 caracteres al dia (VOZ_CLONADA_LIMITE lo cambia)
};
const MAX_TROZO = LIMITES.caracteres - 20; // se deja margen bajo los 300
const PAUSA_TROZOS = 0.12;      // segundos de silencio entre trozos de un mismo bloque
const ESPERA_MAX = 4 * 60e3;    // un pedido no deberia tardar mas (la cola del Space puede demorar)

export const rutaReferencia = raiz => path.join(raiz, 'voces', 'referencia.wav');
export const hayReferencia = raiz => fs.existsSync(rutaReferencia(raiz));

// Las voces que trae el Space (sus ejemplos publicos). "mujer" es la que muestra por defecto en su pagina.
export const VOCES_SPACE = {
  mujer: { nombre: 'Mujer · México', url: 'https://storage.googleapis.com/chatterbox-demo-samples/mtl-v3-single-language-prompts/es-latam/es_mx_f1.wav' },
  hombre: { nombre: 'Hombre · latino', url: 'https://storage.googleapis.com/chatterbox-demo-samples/mtl_prompts/es_m1.flac' },
};
export const VOZ_DEFECTO = 'avatar';

// Genero del avatar de una clase: "hombre", "mujer" o "" (robot, foto propia). Sin avatar_tipo, el motor usa el
// docente animado hombre (AVATAR_PREDETERMINADO de motor/robot.js).
export function generoAvatar(clase) {
  const t = String((clase && clase.avatar_tipo) || 'docente-anim-hombre');
  return /mujer/.test(t) ? 'mujer' : /hombre/.test(t) ? 'hombre' : '';
}

// la voz elegida en .env (avatar | mujer | hombre | propia); cualquier otro valor cuenta como la de defecto
export const vozElegida = (env = process.env) => {
  const v = String(env.VOZ_CLONADA_VOZ || '').trim().toLowerCase();
  return v === 'propia' || v === 'avatar' || v in VOCES_SPACE ? v : VOZ_DEFECTO;
};
// la voz que usa una clase: con "avatar", la del genero de su avatar (robot o foto: mujer)
export const vozDeClase = (env = process.env, clase = null) => {
  const v = vozElegida(env);
  return v !== 'avatar' ? v : generoAvatar(clase) === 'hombre' ? 'hombre' : 'mujer';
};
// lista para usar: las voces del Space siempre; la propia solo si ya grabaste tu referencia
export const vozLista = (raiz, env = process.env, clase = null) => vozDeClase(env, clase) !== 'propia' || hayReferencia(raiz);
export const nombreVoz = (env = process.env, clase = null) => {
  const v = vozDeClase(env, clase);
  return v === 'propia' ? 'tu voz clonada' : `voz «${VOCES_SPACE[v].nombre}» del Space`;
};

// La pronunciacion de la clase (siglas, palabras en ingles) aplicada al texto que se manda a la voz
export function textoParaVoz(clase, t) {
  let s = t;
  const dic = (clase && clase.pronunciacion) || {};
  for (const k of Object.keys(dic).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
    s = s.replace(re, dic[k]);
  }
  return s;
}

// "ResembleAI/Chatterbox-…", "https://huggingface.co/spaces/ResembleAI/…" o "https://…hf.space" -> URL del Space
export function urlSpace(space) {
  const s = String(space || '').trim() || SPACE_DEFECTO;
  const hf = /huggingface\.co\/spaces\/([\w.-]+)\/([\w.-]+)/.exec(s);
  const id = hf ? [hf[1], hf[2]] : (/^([\w.-]+)\/([\w.-]+)$/.exec(s) || []).slice(1);
  if (id.length === 2) return `https://${`${id[0]}-${id[1]}`.toLowerCase().replace(/[_.]/g, '-')}.hf.space`;
  if (/^https:\/\/[\w.-]+\.hf\.space\/?$/.test(s)) return s.replace(/\/+$/, '');
  throw new Error(`VOZ_CLONADA_SPACE "${s}" no es un Space de Hugging Face (ej.: ${SPACE_DEFECTO})`);
}

// Ajustes leidos de .env (los mismos para el motor y para el boton Probar)
export function ajustesClonada(env = process.env) {
  const n = (v, d, min, max) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d; };
  return {
    space: urlSpace(env.VOZ_CLONADA_SPACE),
    token: tokenValido(env.HF_TOKEN) ? String(env.HF_TOKEN).trim() : '',
    expresion: n(env.VOZ_CLONADA_EXPRESION, 0.5, 0.25, 2),  // "Exaggeration": 0,5 es neutro
    ritmo: n(env.VOZ_CLONADA_RITMO, 0.5, 0.2, 1),            // "CFG/Pace"
    temperatura: 0.8,
    semilla: Math.round(n(env.VOZ_CLONADA_SEMILLA, 1, 0, 2 ** 31)), // fija: el mismo texto suena igual
  };
}

// Huella de la configuracion: si cambia la voz (o tu grabacion) o un ajuste, el motor vuelve a generar la clase entera
export function firmaClonada(raiz, env = process.env, clase = null) {
  const a = ajustesClonada(env);
  const v = vozDeClase(env, clase);
  const ref = v !== 'propia' ? `space:${v}`
    : hayReferencia(raiz) ? crypto.createHash('sha1').update(fs.readFileSync(rutaReferencia(raiz))).digest('hex') : '';
  return { motor: 'chatterbox', space: a.space, ref, expresion: a.expresion, ritmo: a.ritmo, semilla: a.semilla };
}

// Parte el texto en trozos de hasta MAX_TROZO caracteres sin cortar oraciones.
// Si una oracion es mas larga, la corta en comas o punto y coma, y si aun asi no cabe, en palabras.
export function trozos(texto, max = MAX_TROZO) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return [];
  const partir = (s, sep) => s.split(sep).map(x => x.trim()).filter(Boolean);
  const piezas = [];
  for (const oracion of partir(limpio, /(?<=[.!?…])\s+/)) {
    if (oracion.length <= max) { piezas.push(oracion); continue; }
    for (const frase of partir(oracion, /(?<=[,;:])\s+/)) {
      if (frase.length <= max) { piezas.push(frase); continue; }
      let actual = '';
      for (const palabra of frase.split(' ')) {
        if (actual && (actual + ' ' + palabra).length > max) { piezas.push(actual); actual = ''; }
        actual = actual ? `${actual} ${palabra}` : palabra.slice(0, max);
      }
      if (actual) piezas.push(actual);
    }
  }
  // junta piezas cortas mientras quepan, para que la entonacion fluya y se gasten menos pedidos
  const salida = [];
  for (const p of piezas) {
    if (salida.length && (salida[salida.length - 1] + ' ' + p).length <= max) salida[salida.length - 1] += ' ' + p;
    else salida.push(p);
  }
  return salida;
}

// ---------------------------------------------------------------- API de Gradio del Space
// Igual que el cliente oficial (gradio_client): el token va en x-hf-authorization. Asi ZeroGPU cobra la cuota a
// tu cuenta (5 min al dia gratis) y no a tu IP (2 min). Con "Authorization" el Space lo ignora.
function cabeceras(a) { return a.token ? { 'x-hf-authorization': `Bearer ${a.token}` } : {}; }

// Un token de Hugging Face empieza con hf_ y tiene unos 37 caracteres (no es el nombre que le pusiste)
export const tokenValido = t => /^hf_[A-Za-z0-9]{30,}$/.test(String(t || '').trim());

// Para la web: de quien es el token (sin mostrarlo). Devuelve { ok, usuario, pro } o { ok: false, error }
export async function revisarToken(token) {
  const t = String(token || '').trim();
  if (!t) return { ok: false, error: 'sin token' };
  if (!tokenValido(t)) return { ok: false, error: 'eso no es un token: empieza con hf_ y tiene unos 37 caracteres (no pegues el nombre del token)' };
  try {
    const r = await fetch('https://huggingface.co/api/whoami-v2', { headers: { Authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(20e3) });
    if (r.status === 401) return { ok: false, error: 'Hugging Face no reconoce ese token: puede estar borrado o mal copiado' };
    if (!r.ok) return { ok: false, error: `Hugging Face respondio HTTP ${r.status}` };
    const j = await r.json();
    return { ok: true, usuario: j.name || '', pro: !!j.isPro };
  } catch (e) {
    return { ok: false, error: `no pude consultar a Hugging Face: ${String((e.cause && e.cause.message) || e.message || e)}` };
  }
}

async function llamar(url, opciones, que) {
  let r;
  try {
    r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA_MAX) });
  } catch (e) {
    const causa = e.name === 'TimeoutError' ? 'no respondio a tiempo (la cola del Space esta llena)' : String((e.cause && e.cause.message) || e.message || e);
    throw new Error(`Hugging Face ${que}: ${causa}. Revisa tu internet o prueba mas tarde.`);
  }
  if (!r.ok) {
    const detalle = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    const pista = r.status === 401 || r.status === 403 ? ' (HF_TOKEN invalido: crea uno de tipo «Read» en huggingface.co › Settings › Access Tokens)'
      : r.status === 404 ? ' (el Space no existe o cambio de nombre: revisa VOZ_CLONADA_SPACE)'
      : r.status === 429 ? ' (demasiados pedidos: espera un minuto)'
      : r.status >= 500 ? ' (el Space esta apagado, reiniciandose o con problemas: prueba en unos minutos)' : '';
    throw new Error(`Hugging Face ${que}: HTTP ${r.status}${pista}${detalle ? ` · ${detalle}` : ''}`);
  }
  return r;
}

// Sube un audio al Space y devuelve su ruta alla
async function subirAudio(a, datos, nombre, tipo) {
  const form = new FormData();
  form.append('files', new Blob([datos], { type: tipo }), nombre);
  const r = await llamar(`${a.space}/gradio_api/upload`, { method: 'POST', body: form, headers: cabeceras(a) }, 'al subir la voz');
  const [ruta] = await r.json();
  if (!ruta) throw new Error('Hugging Face no devolvio la ruta de la voz subida');
  return ruta;
}

// Sube tu voz de referencia al Space (una vez por corrida) y devuelve su ruta alla
export async function subirReferencia(raiz, a) {
  const f = rutaReferencia(raiz);
  if (!fs.existsSync(f)) throw new Error('falta tu voz de referencia: subela o grabala en Ajustes › Voz Hugging Face, o elige una voz del Space');
  return subirAudio(a, fs.readFileSync(f), 'referencia.wav', 'audio/wav');
}

// Sube la voz a usar y devuelve su ruta en el Space. Las del Space tambien se suben: si el pedido va sin voz, el
// Space intenta abrir su ejemplo por URL y falla (FileNotFoundError, probado el 5 de diciembre de 2026).
async function prepararVoz(raiz, a, v) {
  if (v === 'propia') return subirReferencia(raiz, a);
  const { url } = VOCES_SPACE[v];
  const muestra = await llamar(url, {}, 'al bajar la voz del Space');
  return subirAudio(a, Buffer.from(await muestra.arrayBuffer()), path.basename(url), muestra.headers.get('content-type') || 'audio/flac');
}

// Un pedido: hasta 300 caracteres -> WAV (Buffer)
async function pedirTrozo(a, rutaRef, texto) {
  const datos = [texto, { path: rutaRef, meta: { _type: 'gradio.FileData' } }, a.expresion, a.temperatura, a.semilla, a.ritmo];
  const r = await llamar(`${a.space}/gradio_api/call/generate_tts_audio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras(a) }, body: JSON.stringify({ data: datos }),
  }, 'al pedir la voz');
  const { event_id: id } = await r.json();
  if (!id) throw new Error('Hugging Face no acepto el pedido (sin event_id)');
  // la respuesta llega como Server-Sent Events: "event: complete" + "data: [archivo]" o "event: error"
  const sse = await (await llamar(`${a.space}/gradio_api/call/generate_tts_audio/${id}`, { headers: cabeceras(a) }, 'al esperar la voz')).text();
  const eventos = [...sse.matchAll(/event:\s*(\w+)\s*\ndata:\s*(.*)/g)];
  const ultimo = eventos[eventos.length - 1];
  if (!ultimo || ultimo[1] !== 'complete') {
    let msg = ultimo ? String(ultimo[2] || '').replace(/^"|"$/g, '') : sse.slice(0, 200);
    if (!msg || msg === 'null') msg = await motivoDelSpace(a); // esta API no dice el motivo: se lo pregunto a la cola
    const e = new Error(mensajeError(msg, a));
    e.cuota = /quota/i.test(msg);
    throw e;
  }
  const [archivo] = JSON.parse(ultimo[2]);
  const url = archivo && (archivo.url || `${a.space}/gradio_api/file=${archivo.path}`);
  if (!url) throw new Error('Hugging Face no devolvio el audio');
  const wav = Buffer.from(await (await llamar(url, { headers: cabeceras(a) }, 'al descargar el audio')).arrayBuffer());
  if (wav.length < 1000) throw new Error('Hugging Face devolvio un audio vacio');
  return wav;
}

// La API /call de Gradio responde "event: error / data: null" sin decir por que. La cola (/queue/join)
// si da el motivo (p. ej. "You have exceeded your ZeroGPU quota… Try again in 3:20:00").
// Si la cuota esta agotada, este pedido falla al instante y no gasta GPU.
async function motivoDelSpace(a) {
  try {
    const opc = { headers: cabeceras(a), signal: AbortSignal.timeout(60e3) };
    const cfg = await (await fetch(`${a.space}/config`, opc)).json();
    const i = cfg.dependencies.findIndex(dep => dep.api_name === 'generate_tts_audio');
    if (i < 0) return '';
    const sesion = crypto.randomBytes(6).toString('hex');
    await fetch(`${a.space}/gradio_api/queue/join`, {
      ...opc, method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras(a) },
      body: JSON.stringify({ data: ['Hola.', null, a.expresion, a.temperatura, a.semilla, a.ritmo], fn_index: cfg.dependencies[i].id ?? i, session_hash: sesion, event_data: null, trigger_id: null }),
    });
    const t = await (await fetch(`${a.space}/gradio_api/queue/data?session_hash=${sesion}`, opc)).text();
    const fin = t.split('\n').filter(l => l.startsWith('data:')).map(l => { try { return JSON.parse(l.slice(5)); } catch { return null; } })
      .find(m => m && m.msg === 'process_completed');
    return fin && !fin.success ? String((fin.output && fin.output.error) || fin.title || '') : '';
  } catch {
    return '';
  }
}

function mensajeError(msg, a) {
  if (/quota/i.test(msg)) {
    const m = /Try again in (?:(\d+) days?, )?(\d+):(\d+):(\d+)/i.exec(msg);
    // con "Try again in 0:00:00" Hugging Face no dice cuanto falta: la cuota del dia vuelve dentro de 24 h
    const espera = !m || !(+(m[1] || 0) || +m[2] || +m[3]) ? 'unas horas (la cuota del dia vuelve dentro de 24 h)'
      : +(m[1] || 0) ? `${+m[1]} dia(s)` : +m[2] ? `${+m[2]} h ${+m[3]} min` : `${+m[3]} min`;
    // a quien le cobra Hugging Face: sin cuenta va por IP ("Unlogged", "Authenticate…"); con token, a la cuenta.
    // "Subscribe to Hugging Face PRO" es publicidad para cuentas gratis: no significa que la cuenta sea PRO.
    const quien = /unlogged|not logged|anonymous|IP-based|ip address|sign ?up|log ?in|authenticate with a hugging face token/i.test(msg) ? 'por tu IP (Hugging Face no reconocio tu cuenta)'
      : /subscribe to hugging face pro/i.test(msg) ? `de tu cuenta gratis (${LIMITES.cuotaDiaMin.tokenGratis} min al dia)`
      : a.token ? 'de tu cuenta' : 'sin cuenta (por IP)';
    return `se acabo la cuota gratis de GPU de Hugging Face ${quien}. Vuelve a intentar en ${espera}` +
      `${a.token ? '' : ', o pon tu HF_TOKEN gratis en Ajustes › Voz Hugging Face'}. Hugging Face dice: «${msg.slice(0, 220)}»`;
  }
  return `el Space no pudo generar la voz (${msg || 'sin detalle: puede ser la cola llena o el Space reiniciandose; prueba en unos minutos'})`;
}

// ---------------------------------------------------------------- WAV
// Lee un WAV PCM: formato y muestras
function leerWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('el audio de Hugging Face no es WAV');
  let fmt = null;
  let datos = null;
  for (let i = 12; i + 8 <= buf.length;) {
    const id = buf.toString('ascii', i, i + 4);
    let tam = buf.readUInt32LE(i + 4);
    if (id === 'data' && (tam === 0 || tam === 0xffffffff || i + 8 + tam > buf.length)) tam = buf.length - i - 8; // WAV de flujo
    if (id === 'fmt ') fmt = { formato: buf.readUInt16LE(i + 8), canales: buf.readUInt16LE(i + 10), tasa: buf.readUInt32LE(i + 12), bits: buf.readUInt16LE(i + 22) };
    if (id === 'data') { datos = buf.subarray(i + 8, i + 8 + tam); break; }
    i += 8 + tam + (tam % 2);
  }
  if (!fmt || !datos) throw new Error('WAV incompleto');
  if (fmt.formato !== 1) throw new Error(`WAV con formato ${fmt.formato} (se esperaba PCM)`);
  return { ...fmt, datos };
}

// Une varios WAV del mismo formato con un silencio corto entre ellos
export function unirWav(lista, pausa = PAUSA_TROZOS) {
  if (lista.length === 1) return lista[0];
  const wavs = lista.map(leerWav);
  const { canales, tasa, bits } = wavs[0];
  if (wavs.some(w => w.canales !== canales || w.tasa !== tasa || w.bits !== bits)) throw new Error('los trozos de audio vienen en formatos distintos');
  const porMuestra = canales * (bits / 8);
  const silencio = Buffer.alloc(Math.round(pausa * tasa) * porMuestra);
  const partes = [];
  wavs.forEach((w, i) => { if (i) partes.push(silencio); partes.push(w.datos); });
  const datos = Buffer.concat(partes);
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0); cab.writeUInt32LE(36 + datos.length, 4); cab.write('WAVE', 8);
  cab.write('fmt ', 12); cab.writeUInt32LE(16, 16); cab.writeUInt16LE(1, 20); cab.writeUInt16LE(canales, 22);
  cab.writeUInt32LE(tasa, 24); cab.writeUInt32LE(tasa * porMuestra, 28); cab.writeUInt16LE(porMuestra, 32); cab.writeUInt16LE(bits, 34);
  cab.write('data', 36); cab.writeUInt32LE(datos.length, 40);
  return Buffer.concat([cab, datos]);
}

// ---------------------------------------------------------------- uso principal
// Prepara una sesion (sube la voz una sola vez) y devuelve hablar(texto) -> WAV (Buffer).
// voz: "mujer" | "hombre" | "propia"; sin ella, la de VOZ_CLONADA_VOZ.
export async function sesionClonada(raiz, env = process.env, voz = vozDeClase(env)) {
  const a = ajustesClonada(env);
  const sinCupo = () => {
    const c = cupoHoy(raiz, env);
    if (c.quedan > 0) return;
    const e = new Error(`llegaste al limite de hoy de Hugging Face (${c.limite} bloques al dia)${c.vuelve ? `: vuelve hacia las ${horaLocal(c.vuelve)}` : ''}`);
    e.cuota = true;
    throw e;
  };
  sinCupo();
  const rutaRef = await prepararVoz(raiz, a, voz in VOCES_SPACE || voz === 'propia' ? voz : vozDeClase(env));
  return async texto => {
    const partes = trozos(texto);
    if (!partes.length) throw new Error('no hay texto para la voz');
    const audios = [];
    for (const t of partes) {
      sinCupo();
      try {
        audios.push(await pedirTrozo(a, rutaRef, t));
      } catch (e) {
        if (e.cuota) registrarUso(raiz, 'agotado');
        throw e;
      }
      registrarUso(raiz, 'pedido');
    }
    return unirWav(audios);
  };
}

// ---------------------------------------------------------------- cupo diario (contado por el estudio)
// Hugging Face no dice cuanta cuota queda, asi que el estudio cuenta los pedidos de las ultimas 24 h en
// voces/uso-hugging-face.json. Si Hugging Face avisa que se acabo, el cupo queda en 0 hasta 24 h despues
// del primer pedido de esa ventana.
const DIA = 24 * 3600e3;
const rutaUso = raiz => path.join(raiz, 'voces', 'uso-hugging-face.json');
// «10:57 a. m.» si es hoy; «10:57 a. m. de mañana» si el cupo vuelve al día siguiente
const horaLocal = ms => {
  const d = new Date(ms);
  const h = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? h : `${h} de mañana`;
};
function leerUso(raiz) {
  try {
    const u = JSON.parse(fs.readFileSync(rutaUso(raiz), 'utf8'));
    return { pedidos: Array.isArray(u.pedidos) ? u.pedidos.filter(Number.isFinite) : [], agotado: Number.isFinite(u.agotado) ? u.agotado : null };
  } catch {
    return { pedidos: [], agotado: null };
  }
}
function registrarUso(raiz, que) {
  const ahora = Date.now();
  const u = leerUso(raiz);
  u.pedidos = u.pedidos.filter(t => ahora - t < DIA);
  if (que === 'pedido') u.pedidos.push(ahora);
  if (que === 'agotado') u.agotado = ahora;
  fs.mkdirSync(path.dirname(rutaUso(raiz)), { recursive: true });
  fs.writeFileSync(rutaUso(raiz), JSON.stringify(u));
}
export const limiteDia = (env = process.env) => {
  const n = parseInt(env.VOZ_CLONADA_LIMITE, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 500) : LIMITES.bloquesDia;
};
// { limite, usados, quedan, vuelve (ms o null), agotado }
export function cupoHoy(raiz, env = process.env) {
  const ahora = Date.now();
  const limite = limiteDia(env);
  const { pedidos, agotado } = leerUso(raiz);
  const ventana = pedidos.filter(t => ahora - t < DIA).sort((x, y) => x - y);
  const primero = ventana.length ? ventana[0] : null;
  const sinCuota = agotado && ahora - agotado < DIA && (primero === null || agotado >= primero);
  const usados = ventana.length;
  const quedan = sinCuota ? 0 : Math.max(0, limite - usados);
  const vuelve = sinCuota ? (primero ?? agotado) + DIA : quedan < limite && primero ? primero + DIA : null;
  return { limite, usados, quedan, vuelve, agotado: !!sinCuota };
}

// Que le falta a una clase con la voz de Hugging Face: los bloques sin audio guardado (misma huella que la cache del
// motor), cuantos pedidos son y si entran en el cupo de hoy.
export function planClonada(raiz, clase, dirVoz, env = process.env, bloques = (clase && clase.bloques) || []) {
  const firma = firmaClonada(raiz, env, clase);
  const firmasF = path.join(dirVoz, 'firmas-clonada.json');
  let firmas = {};
  try { firmas = JSON.parse(fs.readFileSync(firmasF, 'utf8')); } catch { /* sin cache */ }
  const pedidosPorBloque = {};
  const pendientes = [];
  for (const b of bloques) {
    const t = textoParaVoz(clase, b.texto);
    const huella = crypto.createHash('sha1').update(JSON.stringify({ ...firma, t })).digest('hex');
    if (firmas[b.id] === huella && fs.existsSync(path.join(dirVoz, `${b.id}.clonada.wav`))) continue;
    pendientes.push(b.id);
    pedidosPorBloque[b.id] = Math.max(1, trozos(t).length);
  }
  const pedidos = Object.values(pedidosPorBloque).reduce((x, y) => x + y, 0);
  const cupo = cupoHoy(raiz, env);
  return { voz: vozDeClase(env, clase), total: bloques.length, pendientes, pedidosPorBloque, pedidos, cupo, alcanza: pedidos <= cupo.quedan, horaVuelve: cupo.vuelve ? horaLocal(cupo.vuelve) : '' };
}

// ---------------------------------------------------------------- voz de referencia
// ffmpeg para convertir la grabacion subida (m4a, mp3, webm del navegador…) a WAV
export function buscarFfmpeg(env = process.env) {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const candidatos = [env.FFMPEG_PATH, 'ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', path.join('C:\\ffmpeg', 'bin', exe)].filter(Boolean);
  for (const c of candidatos) {
    if (path.isAbsolute(c) && !fs.existsSync(c)) continue;
    const r = spawnSync(c, ['-version'], { encoding: 'utf8', windowsHide: true });
    if (!r.error && r.status === 0) return c;
  }
  return null;
}

// Convierte una grabacion a la voz de referencia: WAV mono 24 kHz, sin ruido ni silencio inicial, maximo LIMITES.referenciaMaxSeg.
// Devuelve los segundos que quedaron.
export function guardarReferencia(raiz, origen, env = process.env) {
  const ffmpeg = buscarFfmpeg(env);
  if (!ffmpeg) throw new Error('falta ffmpeg en la PC del estudio para convertir tu grabacion (Mac: brew install ffmpeg)');
  const destino = rutaReferencia(raiz);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const tmp = destino.replace(/\.wav$/, '.nueva.wav');
  const filtros = 'silenceremove=start_periods=1:start_threshold=-45dB,highpass=f=70,afftdn=nr=10:nf=-45,loudnorm=I=-18:TP=-2:LRA=11';
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', origen, '-vn', '-af', filtros, '-ac', '1', '-ar', '24000', '-t', String(LIMITES.referenciaMaxSeg), '-c:a', 'pcm_s16le', tmp],
    { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0 || !fs.existsSync(tmp)) {
    fs.rmSync(tmp, { force: true });
    throw new Error(`no pude leer esa grabacion: ${(r.stderr || String(r.error || '')).trim().split('\n').slice(-2).join(' ') || 'formato desconocido'}`);
  }
  const { tasa, canales, bits, datos } = leerWav(fs.readFileSync(tmp));
  const segundos = datos.length / (tasa * canales * (bits / 8));
  if (segundos < LIMITES.referenciaMinSeg) {
    fs.rmSync(tmp, { force: true });
    throw new Error(`la grabacion dura ${segundos.toFixed(1)} s sin contar el silencio: el minimo es ${LIMITES.referenciaMinSeg} s; graba de 10 a ${LIMITES.referenciaMaxSeg} s hablando`);
  }
  fs.renameSync(tmp, destino);
  return Math.round(segundos * 10) / 10;
}
