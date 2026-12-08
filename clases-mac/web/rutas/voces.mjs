import fs from 'node:fs';
import path from 'node:path';
import { estadoVS, crearPerfilVS, hablarVS, abrirVS, instalarMotorVS, vocesVS, audioVozVS } from '../../motor/voz-voicestudio.mjs';
import { sonidoWav } from '../../motor/efectos-sonido.mjs';
import { hayReferencia, rutaReferencia, guardarReferencia, sesionClonada, LIMITES as LIMITES_CLONADA, revisarToken, VOCES_SPACE, vozDeClase, planClonada, generoAvatar } from '../../motor/voz-clonada.mjs';
import { RAIZ, leerEnv, guardarEnv } from '../lib/env.mjs';
import { json, leerJson, enviarArchivo, texto } from '../lib/http.mjs';
import { dirClase } from '../lib/clases.mjs';

const SONIDOS = {};

export async function manejarRutasVoces(req, res, url, { actualizarEnv }) {
  const p = url.pathname;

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
    const voz = datos.voz in VOCES_SPACE || datos.voz === 'propia' ? datos.voz : vozDeClase({ ...env, VOZ_CLONADA_VOZ: datos.voz || env.VOZ_CLONADA_VOZ }, {});
    if (!frase) return json(res, 400, { error: 'Escribe una frase para probar' });
    if (frase.length > LIMITES_CLONADA.caracteres) return json(res, 400, { error: `El proveedor acepta como máximo ${LIMITES_CLONADA.caracteres} caracteres por pedido: tu frase tiene ${frase.length}` });
    if (voz === 'propia' && !hayReferencia(RAIZ)) return json(res, 400, { error: 'Primero sube o graba tu voz de referencia, o prueba una voz del Space' });
    let wav;
    try { wav = await (await sesionClonada(RAIZ, env, voz))(frase); } catch (e) { return json(res, 502, { error: texto(e) }); }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="voz-clonada-prueba.wav"' });
    return res.end(wav);
  }
  if (p === '/api/voicestudio/estado' && req.method === 'GET') return json(res, 200, await estadoVS(RAIZ, leerEnv()));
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
    actualizarEnv();
    return json(res, 200, { ok: true, perfil: id });
  }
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
      actualizarEnv();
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
  const mSonido = p.match(/^\/api\/sonido\/(deslizar|zoom|barrido|empuje|destello|circulo|glitch|giro)$/);
  if (mSonido && req.method === 'GET') {
    const wav = SONIDOS[mSonido[1]] || (SONIDOS[mSonido[1]] = sonidoWav(mSonido[1]));
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(wav);
  }
  return false;
}
