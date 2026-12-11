import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { generarClase, normalizar } from '../ia.mjs';
import { estadoHyperframes, generarProyecto } from '../hf-proyecto.mjs';
import { decodificarDataUrl, generarImagenIA, guardarImagenClase, ilustrarClaseAutomatico } from '../imagenes.mjs';
import { CLASES, RAIZ, leerEnv } from '../lib/env.mjs';
import { json, leerJson, enviarArchivo, texto } from '../lib/http.mjs';
import { slugValido, dirClase, slugDe, leerClase, guardarClase, eliminarClase, archivosDe, resumen, guardarLaminas, laminasDe } from '../lib/clases.mjs';
import { sincronizarProyectos, prepararFichaConProyecto, vincularClaseAProyecto } from '../lib/proyectos.mjs';
import { trabajos, MODOS, encolar } from '../lib/trabajos.mjs';

export async function manejarRutasClases(req, res, url) {
  const p = url.pathname;
  const m = patron => patron.exec(p);
  let r;

  if (p === '/api/clases' && req.method === 'GET') {
    sincronizarProyectos();
    const lista = fs.existsSync(CLASES) ? fs.readdirSync(CLASES).filter(slugValido).map(resumen).filter(Boolean) : [];
    lista.sort((a, b) => ((b.video && b.video.fecha) || 0) - ((a.video && a.video.fecha) || 0) || a.tema.localeCompare(b.tema));
    return json(res, 200, lista);
  }
  if (p === '/api/clases' && req.method === 'POST') {
    const conStream = url.searchParams.get('stream') === '1' || /text\/event-stream/i.test(req.headers.accept || '');
    const controlador = conStream ? new AbortController() : null;
    if (controlador) req.on('aborted', () => controlador.abort());
    const { ficha = {}, modo = 'manual', guion = '', laminas = [] } = await leerJson(req, 150 << 20);
    const esLaminas = Array.isArray(laminas) && laminas.length > 0;
    if (!esLaminas && !String(ficha.tema || '').trim()) return json(res, 400, { error: 'Escribe el tema de la clase' });

    const ejecutar = async (onEvento = null, signal = null) => {
      if (ficha.tipo === 'anuncio' && !ficha.proyecto_id && !String(ficha.proyecto_nombre || '').trim()) {
        ficha.proyecto_nombre = 'Anuncios · Próximos cursos';
      }
      const fichaPrep = prepararFichaConProyecto(ficha);
      if (esLaminas) {
        const tmp = path.join(CLASES, `.nueva-${crypto.randomBytes(4).toString('hex')}`);
        try {
          const rutas = guardarLaminas(tmp, laminas);
          const { clase, uso, aviso } = await generarClase({ ficha: fichaPrep, modo, guion, env: leerEnv(), laminas: rutas, dir: tmp, onEvento, signal });
          signal?.throwIfAborted();
          if (!clase.tema) clase.tema = 'Clase con láminas';
          const slug = slugDe(clase.tema);
          fs.renameSync(tmp, dirClase(slug));
          guardarClase(slug, clase);
          const { proyecto, creado: proyectoCreado, sesion } = vincularClaseAProyecto(slug, clase, fichaPrep);
          fs.writeFileSync(path.join(dirClase(slug), 'ficha.json'), JSON.stringify({ ...fichaPrep, modo, laminas: rutas.length, creada: new Date().toISOString() }, null, 2));
          if (onEvento) onEvento({ tipo: 'fase', paso: 3, mensaje: 'Clase lista para revisar' });
          return { slug, clase, proyecto, proyectoCreado, sesion, uso, aviso };
        } catch (e) {
          fs.rmSync(tmp, { recursive: true, force: true });
          throw e;
        }
      }
      const env = leerEnv();
      const { clase, uso, aviso } = await generarClase({ ficha: fichaPrep, modo, guion, env, onEvento, signal });
      signal?.throwIfAborted();
      const slug = slugDe(clase.tema);
      guardarClase(slug, clase);
      const { proyecto, creado: proyectoCreado, sesion } = vincularClaseAProyecto(slug, clase, fichaPrep);
      let imagenesAuto = 0;
      let avisoFinal = aviso || '';
      if (modo !== 'manual' && !ficha.sin_imagenes) {
        const resImg = await ilustrarClaseAutomatico({ clase, slug, raiz: RAIZ, env, onEvento, signal }).catch(e => {
          if (signal?.aborted) throw e;
          return { agregadas: 0, avisoCloudflare: '' };
        });
        imagenesAuto = resImg.agregadas || 0;
        if (imagenesAuto > 0) guardarClase(slug, clase);
        if (resImg.avisoCloudflare) {
          const notaCf = `Cloudflare FLUX.1 falló (${resImg.avisoCloudflare}): revisa Account ID y permisos Read+Edit en Ajustes.`;
          avisoFinal = avisoFinal ? `${avisoFinal} · ${notaCf}` : notaCf;
        }
      }
      fs.writeFileSync(path.join(dirClase(slug), 'ficha.json'), JSON.stringify({ ...fichaPrep, modo, imagenesAuto, creada: new Date().toISOString() }, null, 2));
      if (onEvento) onEvento({ tipo: 'fase', paso: 4, mensaje: 'Clase lista para revisar' });
      return { slug, clase, proyecto, proyectoCreado, sesion, uso, aviso: avisoFinal, imagenesAuto };
    };

    if (!conStream) return json(res, 200, await ejecutar());
    controlador.signal.throwIfAborted();

    req.socket?.setNoDelay?.(true);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write(': inicio\n\n');
    let abierto = true;
    res.on('close', () => {
      abierto = false;
      if (!res.writableEnded) controlador.abort();
    });
    const enviar = (ev, datos) => {
      if (!abierto || res.writableEnded) return;
      res.write(`event: ${ev}\ndata: ${JSON.stringify(datos)}\n\n`);
    };
    enviar('fase', { paso: 1, mensaje: esLaminas ? 'Preparando láminas…' : 'Conectando con el modelo de IA…' });
    try {
      const resultado = await ejecutar(ev => enviar(ev.tipo || 'info', ev), controlador.signal);
      enviar('listo', resultado);
    } catch (e) {
      if (!controlador.signal.aborted) enviar('error', { error: texto(e) });
    }
    if (!res.writableEnded && !res.destroyed) res.end();
    return;
  }
  if (p === '/api/clases/eliminar' && req.method === 'POST') {
    const { slugs } = await leerJson(req);
    if (!Array.isArray(slugs) || !slugs.length) return json(res, 400, { error: 'Elige al menos una clase para eliminar' });
    const unicos = [...new Set(slugs.map(s => String(s || '').trim()).filter(Boolean))];
    const eliminadas = [];
    const errores = [];
    for (const s of unicos) {
      const resDel = eliminarClase(s, trabajos);
      if (resDel.ok) eliminadas.push(s);
      else errores.push({ slug: s, error: resDel.error });
    }
    if (!eliminadas.length && errores.length) return json(res, 400, { error: errores[0].error, eliminadas, errores });
    return json(res, 200, { ok: true, eliminadas, errores });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)$/))) {
    const slug = r[1];
    const clase = leerClase(slug);
    if (!clase) return json(res, 404, { error: 'No existe esa clase' });
    if (req.method === 'GET') return json(res, 200, { clase, resumen: resumen(slug), archivos: archivosDe(slug), codigo: fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) });
    if (req.method === 'PUT') {
      const { clase: nueva } = await leerJson(req);
      const conCodigo = fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) && !(nueva.diapositivas || []).length;
      const limpia = normalizar({ ...nueva, pronunciacion: Object.entries(nueva.pronunciacion || {}).map(([escrito, dice]) => ({ escrito, dice })) }, nueva, nueva);
      if (conCodigo) delete limpia.diapositivas;
      guardarClase(slug, limpia);
      return json(res, 200, { ok: true, clase: limpia });
    }
    if (req.method === 'DELETE') {
      const resDel = eliminarClase(slug, trabajos);
      if (!resDel.ok) return json(res, resDel.status, { error: resDel.error });
      return json(res, 200, { ok: true });
    }
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/ia$/)) && req.method === 'POST') {
    const clase = leerClase(r[1]);
    if (!clase) return json(res, 404, { error: 'No existe esa clase' });
    const { modo = 'gratis', laminas = false } = await leerJson(req);
    const ficha = fs.existsSync(path.join(dirClase(r[1]), 'ficha.json')) ? JSON.parse(fs.readFileSync(path.join(dirClase(r[1]), 'ficha.json'), 'utf8')) : {};
    const rutas = laminas ? laminasDe(clase) : [];
    if (laminas && !rutas.length) return json(res, 400, { error: 'Esta clase no tiene láminas' });
    const env = leerEnv();
    const { clase: nueva, uso, aviso } = rutas.length
      ? await generarClase({ ficha: { ...ficha, ...clase }, modo, env, base: clase, laminas: rutas, dir: dirClase(r[1]) })
      : await generarClase({ ficha: { ...ficha, ...clase }, modo, guion: clase.bloques, env, base: clase });
    guardarClase(r[1], nueva);
    let imagenesAuto = 0;
    let avisoFinal = aviso || '';
    if (!rutas.length && modo !== 'manual') {
      const resImg = await ilustrarClaseAutomatico({ clase: nueva, slug: r[1], raiz: RAIZ, env }).catch(() => ({ agregadas: 0, avisoCloudflare: '' }));
      imagenesAuto = resImg.agregadas || 0;
      if (imagenesAuto > 0) guardarClase(r[1], nueva);
      if (resImg.avisoCloudflare) {
        const notaCf = `Cloudflare FLUX.1 falló (${resImg.avisoCloudflare}): revisa Account ID y permisos Read+Edit en Ajustes.`;
        avisoFinal = avisoFinal ? `${avisoFinal} · ${notaCf}` : notaCf;
      }
    }
    return json(res, 200, { ok: true, clase: nueva, uso, aviso: avisoFinal, imagenesAuto });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/archivo$/))) {
    const slug = r[1];
    if (!leerClase(slug)) return json(res, 404, { error: 'No existe esa clase' });
    const nombre = String(url.searchParams.get('nombre') || '');
    const lamina = /^laminas\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(nombre);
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
      const baseNom = path.basename(destino).replace(/\.[^.]+$/, '');
      for (const f of fs.readdirSync(path.dirname(destino))) if (f.replace(/\.[^.]+$/, '') === baseNom) fs.rmSync(path.join(path.dirname(destino), f), { force: true });
      const tmp = `${destino}.subiendo`;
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
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/imagen$/)) && req.method === 'POST') {
    const slug = r[1];
    if (!leerClase(slug)) return json(res, 404, { error: 'No existe esa clase' });
    const { destino, dataUrl } = await leerJson(req, 25 << 20);
    const { buffer } = decodificarDataUrl(dataUrl);
    const guardada = guardarImagenClase({ raiz: RAIZ, slug, destino, buffer });
    const hyperframes = guardada.ruta.startsWith('hyperframes/')
      ? await generarProyecto({ slug, env: leerEnv(), reconstruir: true })
      : null;
    return json(res, 200, { ok: true, ...guardada, hyperframes });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/imagen-bloque$/)) && req.method === 'POST') {
    const slug = r[1];
    const clase = leerClase(slug);
    if (!clase) return json(res, 404, { error: 'No existe esa clase' });
    const { bloque, prompt, proveedor = 'auto', pasos = 6 } = await leerJson(req);
    const bId = String(bloque || '').trim();
    const diapo = (clase.diapositivas || []).find(d => String(d.bloque) === bId);
    if (!diapo) return json(res, 404, { error: `No existe la diapositiva del bloque ${bId}` });
    try {
      const img = await generarImagenIA({ prompt, proveedor, pasos, env: leerEnv() });
      const baseId = bId.replace(/[^a-z0-9_-]/gi, '') || '01';
      const guardada = guardarImagenClase({ raiz: RAIZ, slug, destino: `laminas/auto_${baseId}.${img.ext}`, buffer: img.buffer });
      diapo.imagen = guardada.ruta;
      diapo.imagenPrompt = String(prompt || '').trim();
      diapo.imagenProveedor = img.proveedor || '';
      guardarClase(slug, clase);
      return json(res, 200, {
        ok: true,
        bloque: bId,
        ruta: guardada.ruta,
        url: `/clases/${slug}/${guardada.ruta}?v=${Date.now()}`,
        proveedor: img.proveedor || '',
        modelo: img.modelo || '',
        endpoint: img.endpoint || '',
        pasos: img.pasos || pasos,
        httpStatus: img.httpStatus || 200,
        duracionMs: img.duracionMs || 0,
        tamanoKB: img.tamanoKB || Math.round(img.buffer.length / 1024),
        prompt: String(prompt || '').trim(),
      });
    } catch (e) {
      return json(res, 502, { error: texto(e) });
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
    return enviarArchivo(req, res, path.join(RAIZ, 'salidas', `${r[1]}.html`), { descarga: `${r[1]}.html` });
  }
  if ((r = m(/^\/api\/clases\/([a-z0-9-]+)\/capturas$/))) {
    const d = path.join(dirClase(r[1]), 'salida', 'capturas');
    const lista = fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.jpg')).sort() : [];
    return json(res, 200, lista.map(f => `/clases/${r[1]}/salida/capturas/${f}?t=${fs.statSync(path.join(d, f)).mtimeMs}`));
  }
  return false;
}
