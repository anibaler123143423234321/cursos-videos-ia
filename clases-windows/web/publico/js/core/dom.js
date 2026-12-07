import { ico, marcaIco } from './iconos.js';

/**
 * Helpers DOM, formateadores y cargador de plantillas HTML.
 */
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export const esc = s =>
  String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const acento = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');

export const mmss = s => {
  const t = Math.max(0, Math.round(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export const dos = n => String(n).padStart(2, '0');
export const palabras = t => String(t || '').split(/\s+/).filter(Boolean).length;
export const MB = b => `${(b / 1048576).toFixed(1)} MB`;

const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
export function hace(ms) {
  const s = (ms - Date.now()) / 1000;
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(s) >= n) return relativo.format(Math.round(s / n), u);
  }
  return 'hace un momento';
}

export function titulo(pagina) {
  document.title = `${pagina} · Estudio de clases USS`;
}

export function crecer(t) {
  if (!t) return;
  t.style.height = 'auto';
  t.style.height = `${t.scrollHeight + 2}px`;
}

export function paginador(cont, total, porPagina, actual, ir) {
  const paginas = Math.ceil(total / porPagina);
  const boton = (n, texto, activo = false, apagado = false) =>
    `<button type="button" class="boton chico ${activo ? 'prim' : ''}" data-ir="${n}" ${activo ? 'aria-current="page"' : ''} ${apagado ? 'disabled' : ''}>${texto}</button>`;
  cont.innerHTML = paginas < 2 ? '' : `<nav class="paginas" aria-label="Páginas">
    ${boton(actual - 1, 'Anterior', false, actual === 1)}
    ${Array.from({ length: paginas }, (_, i) => boton(i + 1, i + 1, i + 1 === actual)).join('')}
    ${boton(actual + 1, 'Siguiente', false, actual === paginas)}
  </nav>`;
  cont.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ir(+b.dataset.ir); });
}

export const paginaValida = (pagina, total, porPagina) =>
  Math.min(Math.max(1, pagina), Math.max(1, Math.ceil(total / porPagina)));

const cacheHtml = new Map();

export async function obtenerPlantillaHtml(nombre) {
  if (!cacheHtml.has(nombre)) {
    const promesa = fetch(`/html/${nombre}.html`, { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error(`No se pudo cargar la plantilla html/${nombre}.html`);
      return r.text();
    });
    cacheHtml.set(nombre, promesa);
  }
  return cacheHtml.get(nombre);
}

export function hidratarIconos(raiz = document) {
  raiz.querySelectorAll('[data-ico]').forEach(el => {
    const nombre = el.dataset.ico;
    const tam = Number(el.dataset.t || 16);
    el.outerHTML = ico(nombre, tam);
  });
  raiz.querySelectorAll('[data-marca]').forEach(el => {
    el.outerHTML = marcaIco(el.dataset.marca, el.dataset.alt || '');
  });
}

export async function cargarHtml(nombre, destino) {
  const html = await obtenerPlantillaHtml(nombre);
  destino.innerHTML = html;
  hidratarIconos(destino);
  return destino;
}
