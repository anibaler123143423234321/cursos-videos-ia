import {
  api,
  subirBinario,
  subirConProgreso,
  pedirJsonSiExiste,
  pedirBufferSiExiste,
} from './http.js';

/**
 * Endpoints AJAX relacionados con clases, archivos de clase, trabajos e Hyperframes.
 */
export const listarClases = () => api('/api/clases');

export const crearClase = cuerpo =>
  api('/api/clases', { method: 'POST', body: JSON.stringify(cuerpo) });

export async function crearClaseStream(cuerpo, handlers = {}) {
  const {
    onFase = () => {},
    onDelta = () => {},
    onEvento = () => {},
    signal,
  } = handlers;
  const r = await fetch('/api/clases?stream=1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(cuerpo),
    signal,
  });
  if (!r.ok) {
    const datos = await r.json().catch(() => ({}));
    throw new Error(datos.error || `Error ${r.status}`);
  }
  const ct = r.headers.get('content-type') || '';
  if (!/text\/event-stream/i.test(ct) || !r.body) {
    return r.json();
  }
  const lector = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let resultado = null;
  let errorSse = null;

  const despachar = bloque => {
    let ev = 'message';
    const datos = [];
    for (const linea of bloque.split(/\r?\n/)) {
      if (linea.startsWith('event:')) ev = linea.slice(6).trim();
      else if (linea.startsWith('data:')) datos.push(linea.slice(5).trim());
    }
    if (!datos.length) return;
    let payload;
    try { payload = JSON.parse(datos.join('\n')); } catch { return; }
    if (ev === 'fase') onFase(payload);
    else if (ev === 'delta') onDelta(payload);
    else if (ev === 'listo') resultado = payload;
    else if (ev === 'error') errorSse = new Error(payload.error || 'No se pudo crear la clase');
    onEvento(ev, payload);
  };

  while (true) {
    const { done, value } = await lector.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const bloques = buf.split(/\r?\n\r?\n/);
    buf = bloques.pop() || '';
    for (const b of bloques) if (b.trim()) despachar(b);
  }
  if (buf.trim()) despachar(buf);
  if (errorSse) throw errorSse;
  if (!resultado) throw new Error('Se cortó la conexión mientras la IA escribía la clase');
  return resultado;
}

export const obtenerClase = slug => api(`/api/clases/${slug}`);

export const guardarClase = (slug, clase) =>
  api(`/api/clases/${slug}`, { method: 'PUT', body: JSON.stringify({ clase }) });

export const eliminarClase = slug =>
  api(`/api/clases/${slug}`, { method: 'DELETE' });

export async function eliminarVariasClases(slugs, clasesActuales = []) {
  try {
    return await api('/api/clases/eliminar', {
      method: 'POST',
      body: JSON.stringify({ slugs }),
    });
  } catch (err) {
    if (err.message !== 'No existe esa clase' || clasesActuales.some(x => x.slug === 'eliminar')) throw err;
    const eliminadas = [];
    const errores = [];
    for (const slug of slugs) {
      try {
        await eliminarClase(slug);
        eliminadas.push(slug);
      } catch (e) {
        errores.push({ slug, error: e.message || 'No se pudo eliminar' });
      }
    }
    if (!eliminadas.length && errores.length) throw new Error(errores[0].error);
    return { ok: true, eliminadas, errores };
  }
}

export const rehacerClaseConIa = (slug, { modo, laminas }) =>
  api(`/api/clases/${slug}/ia`, {
    method: 'POST',
    body: JSON.stringify({ modo, laminas }),
  });

export const guardarImagenClase = (slug, destino, dataUrl) =>
  api(`/api/clases/${slug}/imagen`, {
    method: 'POST',
    body: JSON.stringify({ destino, dataUrl }),
  });

export const regenerarImagenBloque = (slug, { bloque, prompt, proveedor = 'auto', pasos = 6 }) =>
  api(`/api/clases/${slug}/imagen-bloque`, {
    method: 'POST',
    body: JSON.stringify({ bloque, prompt, proveedor, pasos }),
  });

export const subirArchivoClase = (slug, nombre, blob) =>
  subirBinario(`/api/clases/${slug}/archivo?nombre=${encodeURIComponent(nombre)}`, blob);

export const subirArchivoClaseConProgreso = (slug, nombre, archivo, alProgreso) =>
  subirConProgreso(`/api/clases/${slug}/archivo?nombre=${encodeURIComponent(nombre)}`, archivo, alProgreso);

export const borrarArchivoClase = (slug, nombre) =>
  api(`/api/clases/${slug}/archivo?nombre=${encodeURIComponent(nombre)}`, { method: 'DELETE' });

export const borrarArchivoClaseRaw = (slug, nombre) =>
  fetch(`/api/clases/${slug}/archivo?nombre=${encodeURIComponent(nombre)}`, { method: 'DELETE' });

export const lanzarTrabajoClase = (slug, modo) =>
  api(`/api/clases/${slug}/trabajo`, {
    method: 'POST',
    body: JSON.stringify({ modo }),
  });

export const listarTrabajos = () => api('/api/trabajos');

export const listarCapturasClase = slug => api(`/api/clases/${slug}/capturas`);

export const estadoHyperframes = slug => api(`/api/clases/${slug}/hyperframes`);

export const generarHyperframes = (slug, reconstruir = false) =>
  api(`/api/clases/${slug}/hyperframes`, {
    method: 'POST',
    body: JSON.stringify({ reconstruir }),
  });

export const obtenerTiemposVoz = async slug => {
  const base = `/clases/${slug}/salida`;
  const q = `?v=${Date.now()}`;
  const r = await fetch(`${base}/tiempos.json${q}`, { cache: 'no-store' });
  if (!r.ok) return null;
  const tiempos = await r.json();
  const [boca, mp3] = await Promise.all([
    pedirJsonSiExiste(`${base}/boca.json${q}`),
    pedirBufferSiExiste(`${base}/voz-completa.mp3${q}`),
  ]);
  return { tiempos, boca, mp3 };
};
