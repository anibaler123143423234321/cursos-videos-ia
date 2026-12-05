// Publicar las clases en YouTube, Facebook, Instagram y TikTok: ahora o a una hora programada.
// - YouTube y Facebook guardan la fecha ellos mismos: el video se sube al programarlo y la red lo publica a la hora
//   (despues la PC puede estar apagada).
// - Instagram y TikTok no aceptan una fecha por su API: el estudio los publica a la hora, asi que la PC y la web
//   deben estar encendidas a esa hora (si estaban apagadas, avisa en vez de publicar tarde).
// Cola: publicaciones/cola.json. Permisos: youtube-token.json, tiktok-token.json y .env (META_*, TIKTOK_*).
// Ninguno se sube a GitHub (.gitignore). Cada persona crea sus propias apps de desarrollador en cada red.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COLA_F = path.join(RAIZ, 'publicaciones', 'cola.json');
const CLIENTE_GOOGLE_F = path.join(RAIZ, 'google-drive-cliente.json'); // el mismo cliente OAuth de Google Drive
const YT_TOKEN_F = path.join(RAIZ, 'youtube-token.json');
const TT_TOKEN_F = path.join(RAIZ, 'tiktok-token.json');
const YT_ALCANCE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
const TT_ALCANCE = 'user.info.basic,video.publish';
export const REDES = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
// estas dos publican a la hora por su cuenta; las otras dos las publica el estudio a la hora
const CON_FECHA_PROPIA = ['youtube', 'facebook'];
const MIN_ANTES_MS = 15 * 60e3;   // Facebook pide al menos 10 min de anticipacion: se exige 15
const MAX_TARDE_MS = 6 * 3600e3;  // Instagram o TikTok con mas de 6 h de atraso: no se publica solo
const texto = e => String((e && e.message) || e);
const leerJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const escribirJ = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };
const graph = env => `https://graph.facebook.com/${String(env.META_VERSION || 'v25.0').trim()}`;

// ---------------------------------------------------------------- estado de cada red (sin mostrar claves)
export function estadoRedes(env = process.env) {
  const yt = leerJ(YT_TOKEN_F, null);
  const tt = leerJ(TT_TOKEN_F, null);
  return {
    youtube: { cliente: fs.existsSync(CLIENTE_GOOGLE_F), conectado: !!(yt && yt.refresh_token), cuenta: (yt && yt.canal) || '' },
    facebook: { conectado: !!(env.META_PAGINA_ID && env.META_PAGINA_TOKEN), cuenta: env.META_PAGINA_NOMBRE || '', app: !!(env.META_APP_ID && env.META_APP_SECRET) },
    instagram: { conectado: !!(env.META_IG_ID && env.META_PAGINA_TOKEN), cuenta: env.META_IG_USUARIO ? `@${env.META_IG_USUARIO}` : '' },
    tiktok: { app: !!(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET), conectado: !!(tt && tt.refresh_token && tt.refresh_vence > Date.now()), cuenta: (tt && tt.usuario) || '' },
  };
}

// ---------------------------------------------------------------- permiso con el navegador de esta PC (OAuth con PKCE)
// Abre un servidor de un solo uso en 127.0.0.1 y devuelve la direccion para abrir en el navegador.
// listo se cumple cuando la persona acepta (o falla a los 5 min).
function permisoLocal({ nombre, ruta = '/', autorizar, canjear }) {
  const verificador = crypto.randomBytes(48).toString('base64url');
  const estado = crypto.randomBytes(16).toString('hex');
  let fin;
  const listo = new Promise((ok, mal) => { fin = { ok, mal }; });
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname !== ruta) { res.writeHead(404); return res.end(); }
    const pagina = (t, m) => `<!doctype html><meta charset="utf-8"><title>${t}</title><body style="font:18px system-ui;max-width:560px;margin:80px auto;color:#222"><h1>${t}</h1><p>${m}</p></body>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (u.searchParams.get('state') !== estado) return res.end(pagina('Algo no cuadra', 'Vuelve a pulsar «Conectar» en el estudio.'));
    if (u.searchParams.get('error') || !u.searchParams.get('code')) {
      res.end(pagina('No se dio el permiso', 'Puedes cerrar esta pestaña y volver a intentarlo desde el estudio.'));
      return fin.mal(new Error(`${nombre} respondio: ${u.searchParams.get('error_description') || u.searchParams.get('error') || 'sin permiso'}`));
    }
    try {
      await canjear(u.searchParams.get('code'), redireccion, verificador);
      res.end(pagina(`Listo: ${nombre} conectado`, 'Ya puedes cerrar esta pestaña y volver al estudio.'));
      fin.ok();
    } catch (e) {
      res.end(pagina('No se pudo conectar', texto(e)));
      fin.mal(e);
    }
  });
  let redireccion = '';
  const abierto = new Promise(r => srv.listen(0, '127.0.0.1', r)).then(() => {
    redireccion = `http://127.0.0.1:${srv.address().port}${ruta}`;
    return autorizar(redireccion, estado, verificador);
  });
  const reloj = setTimeout(() => fin.mal(new Error('Pasaron 5 minutos sin respuesta: vuelve a pulsar «Conectar».')), 5 * 60e3);
  listo.catch(() => {}).finally(() => { clearTimeout(reloj); srv.close(); });
  return abierto.then(url => ({ url, listo }));
}

// ---------------------------------------------------------------- YouTube (Data API v3, mismo cliente OAuth que Drive)
function clienteGoogle() {
  if (!fs.existsSync(CLIENTE_GOOGLE_F)) throw new Error('Falta el cliente OAuth de Google: crealo primero en Ajustes › Google Drive (es el mismo).');
  const j = JSON.parse(fs.readFileSync(CLIENTE_GOOGLE_F, 'utf8'));
  const c = j.installed || j.web || j;
  return { id: c.client_id, secreto: c.client_secret, tokenUri: c.token_uri || 'https://oauth2.googleapis.com/token' };
}
async function tokenGoogle(campos) {
  const c = clienteGoogle();
  const r = await fetch(c.tokenUri, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secreto, ...campos }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant') throw new Error('El permiso de YouTube vencio o fue retirado: vuelve a conectar YouTube en Ajustes › Redes sociales.');
    throw new Error(`Google respondio ${r.status}: ${j.error_description || j.error || ''}`);
  }
  return j;
}
export function conectarYouTube() {
  return permisoLocal({
    nombre: 'YouTube',
    autorizar: (redireccion, estado, verificador) => {
      const c = clienteGoogle();
      return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: c.id, redirect_uri: redireccion, response_type: 'code', scope: YT_ALCANCE, access_type: 'offline', prompt: 'consent',
        state: estado, code_challenge: crypto.createHash('sha256').update(verificador).digest('base64url'), code_challenge_method: 'S256' });
    },
    canjear: async (code, redireccion, verificador) => {
      const t = await tokenGoogle({ grant_type: 'authorization_code', code, redirect_uri: redireccion, code_verifier: verificador });
      if (!t.refresh_token) throw new Error('Google no dio un permiso duradero: quita el acceso en myaccount.google.com/permissions y vuelve a conectar.');
      const g = { access_token: t.access_token, vence: Date.now() + (t.expires_in || 3600) * 1000, refresh_token: t.refresh_token };
      const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${g.access_token}` } });
      const canal = r.ok && ((await r.json()).items || [])[0];
      if (!canal) throw new Error('Esa cuenta de Google no tiene un canal de YouTube: crealo en youtube.com y vuelve a conectar.');
      g.canal = canal.snippet.title;
      escribirJ(YT_TOKEN_F, g);
    },
  });
}
async function accesoYouTube() {
  const g = leerJ(YT_TOKEN_F, null);
  if (!g || !g.refresh_token) throw new Error('YouTube no esta conectado (Ajustes › Redes sociales)');
  if (g.access_token && g.vence > Date.now() + 60e3) return g.access_token;
  const t = await tokenGoogle({ grant_type: 'refresh_token', refresh_token: g.refresh_token });
  escribirJ(YT_TOKEN_F, { ...g, access_token: t.access_token, vence: Date.now() + (t.expires_in || 3600) * 1000 });
  return t.access_token;
}
// Sube el video. Con fecha: queda privado y YouTube lo publica solo a esa hora (status.publishAt).
async function subirYouTube(env, p, video) {
  const datos = fs.readFileSync(video);
  const futuro = p.cuando && p.cuando > Date.now();
  const meta = {
    snippet: { title: p.titulo.replace(/[<>]/g, '').slice(0, 100), description: [p.texto, p.etiquetas].filter(Boolean).join('\n\n').replace(/[<>]/g, '').slice(0, 5000),
      tags: etiquetasLista(p.etiquetas).slice(0, 15), categoryId: '27', defaultLanguage: 'es', defaultAudioLanguage: 'es' }, // 27 = Educacion
    status: { privacyStatus: futuro ? 'private' : (env.YOUTUBE_PRIVACIDAD || 'public'), selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true, // el avatar y la voz se hacen con IA: YouTube pide declararlo
      ...(futuro ? { publishAt: new Date(p.cuando).toISOString() } : {}) },
  };
  const inicio = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accesoYouTube()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(datos.length) },
    body: JSON.stringify(meta),
  });
  if (!inicio.ok) throw new Error(`YouTube no acepto el video: ${inicio.status} ${await motivo(inicio)}`);
  const r = await fetch(inicio.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(datos.length) }, body: datos });
  if (!r.ok) throw new Error(`se corto la subida a YouTube: ${r.status} ${await motivo(r)}`);
  const v = await r.json();
  return { enlace: `https://youtu.be/${v.id}`, programada: futuro,
    nota: v.status && v.status.uploadStatus === 'rejected' ? `YouTube lo rechazo: ${v.status.rejectionReason || ''}` : '' };
}

// ---------------------------------------------------------------- Facebook e Instagram (API Graph de Meta)
// Conectar: con la app de Meta y un token de usuario (Explorador de la API Graph) se obtiene el token largo de la pagina,
// que no vence mientras no cambies la clave ni quites el permiso.
export async function paginasMeta(env, tokenCorto) {
  if (!env.META_APP_ID || !env.META_APP_SECRET) throw new Error('Primero guarda el ID y la clave secreta de tu app de Meta');
  const largo = await pedirMeta(env, 'GET', '/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: tokenCorto });
  const d = await pedirMeta(env, 'GET', '/me/accounts', { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '50', access_token: largo.access_token });
  const paginas = (d.data || []).map(x => ({ id: x.id, nombre: x.name, token: x.access_token,
    igId: x.instagram_business_account ? x.instagram_business_account.id : '', igUsuario: x.instagram_business_account ? x.instagram_business_account.username || '' : '' }));
  if (!paginas.length) throw new Error('Ese token no ve ninguna pagina de Facebook: al crearlo marca tu pagina y los permisos pages_show_list y pages_manage_posts');
  return paginas;
}
async function pedirMeta(env, metodo, ruta, campos = {}, cuerpo) {
  const url = new URL(ruta.startsWith('http') ? ruta : `${graph(env)}${ruta}`);
  if (metodo === 'GET') Object.entries(campos).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, metodo === 'GET' ? {} : { method: metodo, body: cuerpo || new URLSearchParams(campos) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    const pista = e.code === 190 ? ' (el permiso vencio: vuelve a conectar Facebook en Ajustes › Redes sociales)' : e.code === 10 || e.code === 200 ? ' (falta un permiso en tu app de Meta: revisa la guia)' : '';
    throw new Error(`Meta respondio: ${e.error_user_msg || e.message || r.status}${pista}`);
  }
  return j;
}
// Facebook: video de la pagina. Con fecha queda sin publicar y Facebook lo publica solo (10 min a 6 meses despues).
async function subirFacebook(env, p, video) {
  const futuro = p.cuando && p.cuando > Date.now();
  const f = new FormData();
  f.append('access_token', env.META_PAGINA_TOKEN);
  f.append('title', p.titulo.slice(0, 255));
  f.append('description', [p.texto, p.etiquetas].filter(Boolean).join('\n\n'));
  if (futuro) { f.append('published', 'false'); f.append('scheduled_publish_time', String(Math.floor(p.cuando / 1000))); }
  f.append('source', new Blob([fs.readFileSync(video)], { type: 'video/mp4' }), path.basename(video));
  const v = await pedirMeta(env, 'POST', `/${env.META_PAGINA_ID}/videos`, {}, f);
  return { enlace: `https://www.facebook.com/${env.META_PAGINA_ID}/videos/${v.id}`, programada: futuro };
}
// Instagram: Reel con subida directa (sin poner el video en internet): contenedor › subir › esperar › publicar.
async function subirInstagram(env, p, video) {
  const datos = fs.readFileSync(video);
  const leyenda = [p.texto, p.etiquetas].filter(Boolean).join('\n\n').slice(0, 2200);
  const c = await pedirMeta(env, 'POST', `/${env.META_IG_ID}/media`, { media_type: 'REELS', upload_type: 'resumable', caption: leyenda, share_to_feed: 'true', access_token: env.META_PAGINA_TOKEN });
  const destino = c.uri || `https://rupload.facebook.com/ig-api-upload/${String(env.META_VERSION || 'v25.0').trim()}/${c.id}`;
  const r = await fetch(destino, { method: 'POST', headers: { Authorization: `OAuth ${env.META_PAGINA_TOKEN}`, offset: '0', file_size: String(datos.length) }, body: datos });
  if (!r.ok) throw new Error(`Instagram no recibio el video: ${r.status} ${await motivo(r)}`);
  const fin = Date.now() + 15 * 60e3;
  for (;;) {
    await espera(6000);
    const s = await pedirMeta(env, 'GET', `/${c.id}`, { fields: 'status_code,status', access_token: env.META_PAGINA_TOKEN });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram no pudo procesar el video: ${s.status || s.status_code}`);
    if (Date.now() > fin) throw new Error('Instagram sigue procesando el video despues de 15 min: pulsa Reintentar mas tarde');
  }
  const m = await pedirMeta(env, 'POST', `/${env.META_IG_ID}/media_publish`, { creation_id: c.id, access_token: env.META_PAGINA_TOKEN });
  const e = await pedirMeta(env, 'GET', `/${m.id}`, { fields: 'permalink', access_token: env.META_PAGINA_TOKEN }).catch(() => ({}));
  return { enlace: e.permalink || 'https://www.instagram.com/', programada: false };
}

// ---------------------------------------------------------------- TikTok (Content Posting API, publicacion directa)
// App de tipo escritorio: TikTok acepta como redireccion http://127.0.0.1:*/callback/ y pide el reto PKCE en hexadecimal.
async function tokenTikTok(env, campos) {
  const r = await fetch('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, ...campos }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || !j.access_token) throw new Error(`TikTok respondio: ${j.error_description || j.error || r.status}`);
  return { access_token: j.access_token, vence: Date.now() + (j.expires_in || 86400) * 1000, refresh_token: j.refresh_token,
    refresh_vence: Date.now() + (j.refresh_expires_in || 31536000) * 1000, open_id: j.open_id };
}
export function conectarTikTok(env) {
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) throw new Error('Primero guarda el Client key y el Client secret de tu app de TikTok');
  return permisoLocal({
    nombre: 'TikTok', ruta: '/callback/',
    autorizar: (redireccion, estado, verificador) => 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
      client_key: env.TIKTOK_CLIENT_KEY, scope: TT_ALCANCE, response_type: 'code', redirect_uri: redireccion, state: estado,
      code_challenge: crypto.createHash('sha256').update(verificador).digest('hex'), code_challenge_method: 'S256' }),
    canjear: async (code, redireccion, verificador) => {
      const t = await tokenTikTok(env, { code, grant_type: 'authorization_code', redirect_uri: redireccion, code_verifier: verificador });
      const info = await pedirTikTok(t.access_token, 'GET', 'https://open.tiktokapis.com/v2/user/info/?fields=display_name').catch(() => null);
      escribirJ(TT_TOKEN_F, { ...t, usuario: info && info.user ? info.user.display_name : '' });
    },
  });
}
async function accesoTikTok(env) {
  const t = leerJ(TT_TOKEN_F, null);
  if (!t || !t.refresh_token) throw new Error('TikTok no esta conectado (Ajustes › Redes sociales)');
  if (t.vence > Date.now() + 60e3) return t.access_token;
  if (t.refresh_vence < Date.now()) throw new Error('El permiso de TikTok vencio (dura un año): vuelve a conectar TikTok');
  const n = await tokenTikTok(env, { grant_type: 'refresh_token', refresh_token: t.refresh_token });
  escribirJ(TT_TOKEN_F, { ...t, ...n });
  return n.access_token;
}
async function pedirTikTok(token, metodo, url, cuerpo) {
  const r = await fetch(url, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(cuerpo ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.error && j.error.code && j.error.code !== 'ok')) {
    const c = j.error && j.error.code;
    const pista = c === 'unaudited_client_can_only_post_to_private_accounts' ? ' Tu app de TikTok aun no pasa la revision: pon tu cuenta en privado o pide la revision (guia en Ajustes › Redes sociales).'
      : c === 'spam_risk_too_many_posts' ? ' TikTok limita las publicaciones por dia: prueba mañana.' : '';
    throw new Error(`TikTok respondio: ${(j.error && j.error.message) || c || r.status}.${pista}`);
  }
  return j.data || {};
}
async function subirTikTok(env, p, video) {
  const token = await accesoTikTok(env);
  const info = await pedirTikTok(token, 'POST', 'https://open.tiktokapis.com/v2/post/publish/creator_info/query/', {});
  const opciones = info.privacy_level_options || ['SELF_ONLY'];
  const quiero = String(env.TIKTOK_PRIVACIDAD || 'PUBLIC_TO_EVERYONE').trim();
  const privacidad = opciones.includes(quiero) ? quiero : opciones.includes('SELF_ONLY') ? 'SELF_ONLY' : opciones[0];
  const duracion = duracionSeg(video);
  if (info.max_video_post_duration_sec && duracion > info.max_video_post_duration_sec) {
    throw new Error(`TikTok acepta hasta ${Math.floor(info.max_video_post_duration_sec / 60)} min en esta cuenta y el video dura ${Math.ceil(duracion / 60)} min`);
  }
  const tam = fs.statSync(video).size;
  // trozos: uno solo si pesa hasta 64 MB; si no, de 10 MB y el ultimo se lleva el resto (TikTok: 5 a 64 MB, el ultimo hasta 128 MB)
  const trozo = tam <= 64e6 ? tam : 10e6;
  const n = Math.floor(tam / trozo);
  const ini = await pedirTikTok(token, 'POST', 'https://open.tiktokapis.com/v2/post/publish/video/init/', {
    post_info: { title: [p.texto || p.titulo, p.etiquetas].filter(Boolean).join(' ').slice(0, 2200), privacy_level: privacidad,
      disable_comment: !!info.comment_disabled, disable_duet: !!info.duet_disabled, disable_stitch: !!info.stitch_disabled,
      video_cover_timestamp_ms: 1500, is_aigc: true },
    source_info: { source: 'FILE_UPLOAD', video_size: tam, chunk_size: trozo, total_chunk_count: n },
  });
  const fd = fs.openSync(video, 'r');
  try {
    for (let k = 0; k < n; k++) {
      const desde = k * trozo;
      const hasta = k === n - 1 ? tam : desde + trozo;
      const buf = Buffer.alloc(hasta - desde);
      fs.readSync(fd, buf, 0, buf.length, desde);
      const r = await fetch(ini.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buf.length), 'Content-Range': `bytes ${desde}-${hasta - 1}/${tam}` }, body: buf });
      if (!r.ok && r.status !== 206) throw new Error(`se corto la subida a TikTok (parte ${k + 1} de ${n}): ${r.status}`);
    }
  } finally { fs.closeSync(fd); }
  const fin = Date.now() + 5 * 60e3;
  while (Date.now() < fin) {
    await espera(5000);
    const s = await pedirTikTok(token, 'POST', 'https://open.tiktokapis.com/v2/post/publish/status/fetch/', { publish_id: ini.publish_id });
    if (s.status === 'FAILED') throw new Error(`TikTok no publico el video: ${s.fail_reason || 'sin motivo'}`);
    if (s.status === 'PUBLISH_COMPLETE') break;
  }
  return { enlace: 'https://www.tiktok.com/', programada: false, nota: privacidad === 'SELF_ONLY' ? 'Publicado como «Solo yo»: tu app de TikTok aun no pasa la revision.' : '' };
}

// ---------------------------------------------------------------- video vertical (9:16) para TikTok e Instagram
function ffmpeg(env) {
  const rutas = [env.FFMPEG_PATH, '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg'].filter(Boolean);
  return rutas.find(r => r === 'ffmpeg' || fs.existsSync(r));
}
function duracionSeg(video) {
  const r = spawnSync(ffmpeg(process.env), ['-hide_banner', '-i', video], { encoding: 'utf8', windowsHide: true });
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr || '');
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0;
}
// La clase (16:9) al centro, sobre la misma imagen ampliada y desenfocada. Se rehace solo si el video cambio.
export async function versionVertical(slug, env = process.env) {
  const orig = path.join(RAIZ, 'salidas', `${slug}.mp4`);
  const dest = path.join(RAIZ, 'salidas', `${slug}-vertical.mp4`);
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(orig).mtimeMs) return dest;
  await new Promise((ok, mal) => {
    const h = spawn(ffmpeg(env), ['-y', '-v', 'error', '-i', orig, '-filter_complex',
      '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=40,eq=brightness=-0.12[fondo];[0:v]scale=1080:-2[clase];[fondo][clase]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', `${dest}.tmp.mp4`], { windowsHide: true });
    let err = '';
    h.stderr.on('data', d => { err += d; });
    h.on('error', mal);
    h.on('close', c => (c === 0 ? ok() : mal(new Error(`no se pudo hacer el video vertical: ${err.slice(-300)}`))));
  });
  fs.renameSync(`${dest}.tmp.mp4`, dest);
  return dest;
}

// ---------------------------------------------------------------- cola de publicaciones
export const leerCola = () => leerJ(COLA_F, { publicaciones: [] });
const guardarCola = c => escribirJ(COLA_F, c);
export function etiquetasLista(s) {
  return String(s || '').split(/[\s,]+/).map(x => x.replace(/^#+/, '').trim()).filter(Boolean);
}
const etiquetasTexto = s => etiquetasLista(s).map(x => `#${x}`).join(' ');

export function nuevaPublicacion({ slug, titulo, texto: cuerpo, etiquetas, cuando, redes, vertical = true }, env = process.env) {
  if (!/^[\w-]+$/.test(String(slug || '')) || !fs.existsSync(path.join(RAIZ, 'salidas', `${slug}.mp4`))) throw new Error('Primero crea el video final de la clase');
  const lista = [...new Set((redes || []).filter(r => REDES[r]))];
  if (!lista.length) throw new Error('Elige al menos una red');
  const est = estadoRedes(env);
  const sin = lista.filter(r => !est[r].conectado);
  if (sin.length) throw new Error(`Falta conectar ${sin.map(r => REDES[r]).join(', ')} en Ajustes › Redes sociales`);
  if (!String(titulo || '').trim()) throw new Error('Escribe un título');
  const t = cuando ? new Date(cuando).getTime() : null;
  if (cuando && !Number.isFinite(t)) throw new Error('La fecha no es válida');
  if (t && t < Date.now() + MIN_ANTES_MS) throw new Error('Programa al menos 15 minutos después de ahora, o elige «Publicar ahora»');
  if (t && t > Date.now() + 180 * 864e5) throw new Error('Facebook y YouTube aceptan hasta unos 6 meses de anticipación');
  const p = { id: crypto.randomBytes(5).toString('hex'), slug, titulo: String(titulo).trim(), texto: String(cuerpo || '').trim(), etiquetas: etiquetasTexto(etiquetas),
    cuando: t, vertical: !!vertical, creada: Date.now(), redes: Object.fromEntries(lista.map(r => [r, { estado: 'pendiente' }])) };
  const c = leerCola();
  c.publicaciones.push(p);
  guardarCola(c);
  return p;
}
export function cambiarPublicacion(id, red, accion) {
  const c = leerCola();
  const p = c.publicaciones.find(x => x.id === id);
  if (!p || !p.redes[red]) throw new Error('No existe esa publicación');
  const r = p.redes[red];
  if (accion === 'cancelar') {
    if (r.estado !== 'pendiente' && r.estado !== 'error') throw new Error(r.estado === 'programada' ? `Ya está programada en ${REDES[red]}: cancélala allí (${r.enlace})` : 'Ya no se puede cancelar');
    Object.assign(p.redes[red], { estado: 'cancelada', mensaje: 'Cancelada' });
  } else if (accion === 'reintentar') {
    if (r.estado !== 'error') throw new Error('Solo se reintenta lo que falló');
    p.redes[red] = { estado: 'pendiente', ahora: true };
  }
  guardarCola(c);
  return p;
}

let trabajando = false;
// Revisa la cola: sube lo pendiente de YouTube y Facebook, y publica Instagram y TikTok cuando llega la hora.
// El servidor de la web la llama cada minuto y al crear una publicacion.
export async function procesarCola(env = process.env, aviso = () => {}) {
  if (trabajando) return;
  trabajando = true;
  try {
    for (;;) {
      const c = leerCola();
      const ahora = Date.now();
      let tarea = null;
      for (const p of c.publicaciones) {
        for (const [red, r] of Object.entries(p.redes)) {
          if (r.estado !== 'pendiente') continue;
          const toca = CON_FECHA_PROPIA.includes(red) || r.ahora || !p.cuando || p.cuando <= ahora;
          if (!toca) continue;
          if (!CON_FECHA_PROPIA.includes(red) && !r.ahora && p.cuando && ahora - p.cuando > MAX_TARDE_MS) {
            Object.assign(r, { estado: 'error', mensaje: `La PC o la web estaban apagadas a la hora programada (${new Date(p.cuando).toLocaleString('es-PE')}). Pulsa Reintentar para publicarla ahora.` });
            guardarCola(c);
            continue;
          }
          tarea = { p, red };
          break;
        }
        if (tarea) break;
      }
      if (!tarea) return;
      const { p, red } = tarea;
      const r = p.redes[red];
      Object.assign(r, { estado: 'subiendo', mensaje: `Subiendo a ${REDES[red]}…`, desde: Date.now() });
      guardarCola(c);
      try {
        const vertical = p.vertical && (red === 'tiktok' || red === 'instagram');
        const video = vertical ? await versionVertical(p.slug, env) : path.join(RAIZ, 'salidas', `${p.slug}.mp4`);
        if (!fs.existsSync(video)) throw new Error('No se encontró el video final de la clase');
        const subir = { youtube: subirYouTube, facebook: subirFacebook, instagram: subirInstagram, tiktok: subirTikTok }[red];
        const res = await subir(env, p, video);
        Object.assign(r, { estado: res.programada ? 'programada' : 'publicada', enlace: res.enlace, mensaje: res.nota || '', hecho: Date.now() });
        aviso(`${REDES[red]}: ${p.titulo} ${res.programada ? 'programada' : 'publicada'}`);
      } catch (e) {
        Object.assign(r, { estado: 'error', mensaje: texto(e) });
        aviso(`${REDES[red]}: ${texto(e)}`);
      }
      delete r.ahora;
      // se vuelve a leer la cola: mientras subia, la web pudo cancelar o agregar otras
      const c2 = leerCola();
      const p2 = c2.publicaciones.find(x => x.id === p.id);
      if (p2 && p2.redes[red]) p2.redes[red] = r;
      guardarCola(c2);
    }
  } finally {
    trabajando = false;
  }
}
// Si la web se cerro mientras subia, lo que quedo «subiendo» vuelve a pendiente al arrancar
export function reanudarCola() {
  const c = leerCola();
  let cambio = false;
  c.publicaciones.forEach(p => Object.values(p.redes).forEach(r => {
    if (r.estado === 'subiendo') { Object.assign(r, { estado: 'pendiente', mensaje: '' }); cambio = true; }
  }));
  if (cambio) guardarCola(c);
}

const espera = ms => new Promise(r => setTimeout(r, ms));
async function motivo(r) {
  const t = await r.text().catch(() => '');
  try { const j = JSON.parse(t); return (j.error && (j.error.message || j.error)) || t.slice(0, 200); } catch { return t.slice(0, 200); }
}
