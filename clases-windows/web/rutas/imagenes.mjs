import { estadoImagenes, generarImagenIA, buscarFotosGratis, descargarImagenSegura, capturarUrlWeb, abrirNavegadorSesion, capturarPantallaLocal, aDataUrl } from '../imagenes.mjs';
import { leerEnv } from '../lib/env.mjs';
import { json, leerJson, texto } from '../lib/http.mjs';
import { esLocal } from '../lib/sesion.mjs';

export async function manejarRutasImagenes(req, res, url, { puerto }) {
  const p = url.pathname;
  if (p === '/api/imagenes/estado' && req.method === 'GET') {
    return json(res, 200, estadoImagenes(leerEnv()));
  }
  if (p === '/api/imagenes/generar' && req.method === 'POST') {
    const { prompt, proveedor = 'auto', ancho, alto, pasos } = await leerJson(req);
    try {
      const img = await generarImagenIA({ prompt, proveedor, ancho, alto, pasos, env: leerEnv() });
      return json(res, 200, {
        dataUrl: aDataUrl(img.buffer, img.mime),
        mime: img.mime,
        ext: img.ext,
        proveedor: img.proveedor,
        modelo: img.modelo || '',
        endpoint: img.endpoint || '',
        pasos: img.pasos || null,
        httpStatus: img.httpStatus || 200,
        duracionMs: img.duracionMs || 0,
        tamanoKB: img.tamanoKB || Math.round(img.buffer.length / 1024),
      });
    } catch (e) {
      return json(res, 502, { error: texto(e) });
    }
  }
  if (p === '/api/imagenes/probar-cloudflare' && req.method === 'POST') {
    const { accountId, apiToken, modelo } = await leerJson(req);
    const base = leerEnv();
    const envPrueba = {
      ...base,
      ...(String(accountId || '').trim() ? { CLOUDFLARE_ACCOUNT_ID: String(accountId).trim() } : {}),
      ...(String(apiToken || '').trim() ? { CLOUDFLARE_API_TOKEN: String(apiToken).trim() } : {}),
      ...(String(modelo || '').trim() ? { CLOUDFLARE_IMAGEN_MODELO: String(modelo).trim() } : {}),
    };
    try {
      const img = await generarImagenIA({
        prompt: 'Photorealistic modern bright university desk with laptop and soft natural daylight, clean composition, no text, no watermark',
        proveedor: 'cloudflare',
        pasos: 2,
        env: envPrueba,
      });
      return json(res, 200, { ok: true, dataUrl: aDataUrl(img.buffer, img.mime), proveedor: img.proveedor });
    } catch (e) {
      return json(res, 502, { error: texto(e) });
    }
  }
  if (p === '/api/imagenes/buscar' && req.method === 'POST') {
    const { q } = await leerJson(req);
    try { return json(res, 200, { fotos: await buscarFotosGratis(q) }); }
    catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/imagenes/descargar' && req.method === 'POST') {
    const { url: imgUrl } = await leerJson(req);
    try {
      const img = await descargarImagenSegura(imgUrl);
      return json(res, 200, { dataUrl: aDataUrl(img.buffer, img.mime), mime: img.mime, ext: img.ext });
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/imagenes/capturar-url' && req.method === 'POST') {
    const { url: webUrl, esperarMs } = await leerJson(req);
    try {
      const img = await capturarUrlWeb({ url: webUrl, esperarMs });
      return json(res, 200, { dataUrl: aDataUrl(img.buffer, img.mime), mime: img.mime, ext: img.ext, urlFinal: img.urlFinal });
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/imagenes/abrir-sesion' && req.method === 'POST') {
    if (!esLocal(req)) return json(res, 403, { error: `Abre la sesión web desde la PC del estudio (http://localhost:${puerto}).` });
    const { url: webUrl } = await leerJson(req);
    try { return json(res, 200, await abrirNavegadorSesion(webUrl)); }
    catch (e) { return json(res, 409, { error: texto(e) }); }
  }
  if (p === '/api/imagenes/capturar-pantalla' && req.method === 'POST') {
    if (!esLocal(req)) return json(res, 403, { error: `La captura de escritorio solo funciona desde la PC del estudio (http://localhost:${puerto}).` });
    const { demoraMs } = await leerJson(req);
    try {
      const img = await capturarPantallaLocal({ demoraMs });
      return json(res, 200, { dataUrl: aDataUrl(img.buffer, img.mime), mime: img.mime, ext: img.ext });
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  return false;
}
