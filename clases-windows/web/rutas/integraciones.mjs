import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as drive from '../../motor/drive.mjs';
import { estadoRedes, conectarYouTube, conectarTikTok, paginasMeta, leerCola, nuevaPublicacion, cambiarPublicacion, procesarCola, reanudarCola } from '../../motor/redes.mjs';
import { RAIZ, leerEnv, guardarEnv } from '../lib/env.mjs';
import { json, leerJson, texto } from '../lib/http.mjs';
import { esLocal } from '../lib/sesion.mjs';

let metaPaginas = null;
let conectando = null;
const avisoRedes = m => console.log(`[redes] ${m}`);
const revisarCola = () => procesarCola(leerEnv(), avisoRedes).catch(e => console.log(`[redes] ${texto(e)}`));

export const driveConectando = () => !!conectando;

export function iniciarColaRedes() {
  reanudarCola();
  setTimeout(revisarCola, 5000);
  setInterval(revisarCola, 60e3);
}

export async function manejarRutasIntegraciones(req, res, url, { puerto, actualizarEnv }) {
  const p = url.pathname;

  if (p === '/api/drive/cliente' && req.method === 'POST') {
    let j;
    try { j = JSON.parse(String((await leerJson(req)).json || '')); }
    catch { return json(res, 400, { error: 'Eso no es un JSON válido: pega el contenido completo del archivo descargado de Google Cloud.' }); }
    if (!j || !j.installed || !j.installed.client_id || !j.installed.client_secret) {
      return json(res, 400, { error: j && j.web ? 'Ese cliente es de tipo «Aplicación web». Crea uno de tipo «App de escritorio».' : 'Ese JSON no es un cliente OAuth de tipo «App de escritorio».' });
    }
    fs.writeFileSync(path.join(RAIZ, 'google-drive-cliente.json'), JSON.stringify(j, null, 2));
    return json(res, 200, { ok: true });
  }
  if (p === '/api/drive/conectar' && req.method === 'POST') {
    if (!esLocal(req)) return json(res, 403, { error: `Conecta Drive desde la PC del estudio (http://localhost:${puerto}) o con CONECTAR-DRIVE.` });
    if (!drive.tieneCliente()) return json(res, 400, { error: 'Primero guarda el cliente OAuth (JSON) de Google Cloud.' });
    if (!conectando) {
      conectando = spawn(process.execPath, [path.join(RAIZ, 'motor', 'drive.mjs'), 'conectar'], { cwd: RAIZ, env: { ...process.env, ...leerEnv() }, windowsHide: true });
      conectando.on('close', () => { conectando = null; });
      conectando.on('error', () => { conectando = null; });
    }
    return json(res, 200, { ok: true });
  }
  if (p === '/api/redes/estado' && req.method === 'GET') return json(res, 200, estadoRedes(leerEnv()));
  if ((p === '/api/redes/youtube/conectar' || p === '/api/redes/tiktok/conectar') && req.method === 'POST') {
    if (!esLocal(req)) return json(res, 403, { error: `Conecta las redes desde la PC del estudio (http://localhost:${puerto}): el permiso vuelve a esa PC.` });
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
    actualizarEnv();
    metaPaginas = null;
    return json(res, 200, estadoRedes(leerEnv()));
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
  return false;
}
