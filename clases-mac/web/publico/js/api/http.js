/**
 * Cliente HTTP / AJAX centralizado.
 * Todas las llamadas de red JSON, binarias o con progreso pasan por aquí.
 */
let enNoAutorizado = () => {};

export function registrarManejador401(fn) {
  enNoAutorizado = typeof fn === 'function' ? fn : () => {};
}

export async function api(ruta, opciones = {}) {
  const tieneBody = opciones.body !== undefined && opciones.body !== null;
  const esFormData = typeof FormData !== 'undefined' && opciones.body instanceof FormData;
  const headers = {
    ...(tieneBody && !esFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(opciones.headers || {}),
  };
  const r = await fetch(ruta, { ...opciones, headers });
  if (r.status === 401 && ruta !== '/api/login') {
    enNoAutorizado();
    throw new Error('Inicia sesión');
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

export async function subirBinario(ruta, cuerpo, { metodo = 'PUT' } = {}) {
  const r = await fetch(ruta, { method: metodo, body: cuerpo });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

export function subirConProgreso(ruta, archivo, alProgreso = () => {}) {
  return new Promise((resolver, rechazar) => {
    const x = new XMLHttpRequest();
    x.open('PUT', ruta);
    x.upload.onprogress = e => {
      if (!e.lengthComputable) return;
      alProgreso(Math.round((e.loaded / e.total) * 100));
    };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) resolver();
      else rechazar(new Error(x.responseText || `Error ${x.status}`));
    };
    x.onerror = () => rechazar(new Error('Se cortó la subida'));
    x.send(archivo);
  });
}

export async function pedirBlobAudio(ruta, cuerpoJson) {
  const r = await fetch(ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpoJson),
  });
  if (!r.ok) {
    const datos = await r.json().catch(() => ({}));
    throw new Error(datos.error || `Error ${r.status}`);
  }
  return r.blob();
}

export async function pedirJsonSiExiste(ruta) {
  const r = await fetch(ruta, { cache: 'no-store' });
  if (!r.ok) return null;
  return r.json();
}

export async function pedirBufferSiExiste(ruta) {
  const r = await fetch(ruta, { cache: 'no-store' });
  if (!r.ok) return null;
  return r.arrayBuffer();
}
