// Vista del video dentro del editor: el mismo marco, robot, agenda y diapositivas que el video final
// (motor/plantilla.html y motor/plantilla.js), pero se vuelve a armar con cada cambio sin guardar.
// En pausa (con edición en pantalla activa) permite editar textos, íconos, agenda, marco y efectos de láminas directo sobre el video.
// El editor la maneja desde afuera: __armar(datos), __ir(segundo), __reproducir(si/no), __modoEdicion(si/no), __confirmarEdicion(), __cancelarEdicion(), __envolverAcento(), __seleccionarEfecto(idx).
import { crearUtil } from '/motor/util.js';
import { crearRobot, resolverAvatar } from '/motor/robot.js';
import { construirAuto, partesCierre } from '/motor/diapos-auto.js';

const $ = s => document.querySelector(s);
const mmss = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let tl = null;
let datos = null;
let robot = null;
let avatarClave = null;
let agenda = [];
let lis = [];
let video = null;
let actual = 0;
let ultimo = Promise.resolve();

// Estado de edición directa sobre la vista previa
let modoEdicion = true;
let reproduciendo = false;
let escalaActual = 1;
let mapaEd = new WeakMap();
let diaposMeta = [];
let hoverEl = null;
let selMeta = null;
let selEl = null;
let selEfectoIdx = -1;
let edActiva = null; // { meta, el, valorOriginal, multilinea }
let overlay = null;
let hoverBox = null;
let hoverTag = null;
let selBox = null;
let inputWrap = null;
let inputEl = null;
let cajasWrap = null;

const edActivo = () => !!(modoEdicion && !reproduciendo && datos);

// el marco se copia de la plantilla del video para que siempre sea el mismo
const listo = fetch('/motor/plantilla.html', { cache: 'no-store' })
  .then(r => r.text())
  .then(html => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    document.body.prepend(document.importNode(doc.getElementById('lienzo'), true));
    video = $('#avatar-video');
    const lienzo = $('#lienzo');

    overlay = document.createElement('div');
    overlay.id = 'ed-overlay';
    overlay.innerHTML = `
      <div id="ed-cajas" hidden></div>
      <div id="ed-hover" hidden><span id="ed-hover-tag"></span></div>
      <div id="ed-sel" hidden></div>
      <div id="ed-input-wrap" hidden><textarea id="ed-input" rows="1" spellcheck="true"></textarea></div>`;
    lienzo.appendChild(overlay);
    hoverBox = $('#ed-hover');
    hoverTag = $('#ed-hover-tag');
    selBox = $('#ed-sel');
    inputWrap = $('#ed-input-wrap');
    inputEl = $('#ed-input');
    cajasWrap = $('#ed-cajas');
    enlazarEditorInput();

    const ajustar = () => {
      escalaActual = Math.min(innerWidth / 1920, innerHeight / 1080) || 1;
      lienzo.style.transform = `translate(-50%, -50%) scale(${escalaActual})`;
      lienzo.style.setProperty('--inv-k', String(1 / escalaActual));
      if (edActivo()) {
        pintarCajasLamina();
        if (selEl && selMeta) {
          posicionarCaja(selBox, cajaEnLienzo(selEl), 6);
          if (edActiva) posicionarInput(selEl);
          notificarSeleccion(selMeta, selEl);
        }
      }
    };
    ajustar();
    addEventListener('resize', ajustar);
    actualizarClaseModo();
  });

function actualizarClaseModo() {
  const on = edActivo();
  document.body.classList.toggle('ed-activo', on);
  if (overlay) overlay.hidden = !on;
  if (!on) {
    if (hoverBox) hoverBox.hidden = true;
    if (selBox) selBox.hidden = true;
    if (cajasWrap) cajasWrap.hidden = true;
  }
}

function fallo(msg) {
  $('#fallo-txt').textContent = msg || '';
  $('#fallo').hidden = !msg;
}

function marco(clase, tiempos, logo) {
  const esAnuncio = clase.tipo === 'anuncio';
  document.body.classList.toggle('modo-anuncio', esAnuncio);
  let hud = $('#an-hud');
  if (esAnuncio) {
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'an-hud';
      hud.innerHTML = `<div class="an-top">
        <div class="an-marca-pill"><img class="an-marca-logo" src="/marca/logo-transparente.png" alt="USS" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><b hidden>USS</b><span id="an-marca-txt"></span></div>
        <div class="an-live-pill"><i></i><span>Video anuncio</span></div>
      </div>
      <div id="an-sub-wrap"><div id="an-sub"></div></div>
      <div id="an-progreso"><i id="an-progreso-fill"></i></div>`;
      $('#pantalla').appendChild(hud);
    }
    const mt = $('#an-marca-txt');
    if (mt) mt.textContent = clase.banda || clase.curso || 'Centros Empresariales USS';
  }
  const enCamara = !!(tiempos.camara && clase.docente);
  document.querySelectorAll('.nombre-avatar').forEach(n => { n.textContent = enCamara ? clase.docente : (clase.avatar || 'Avatar'); });
  $('#rol').textContent = enCamara ? 'Docente' : (clase.rol_avatar || '');
  $('#banda-der').textContent = clase.banda || clase.curso || '';
  $('#pie-inst').textContent = clase.institucion || 'Universidad Señor de Sipán';
  $('#pie-der').textContent = tiempos.camara ? 'Diapositivas generadas con IA'
    : clase.docente ? `Clase generada con IA · Revisó: ${clase.docente}` : 'Clase generada con IA';
  const img = $('#logo');
  if (logo && img.getAttribute('src') !== logo) img.src = logo;
  img.hidden = !logo;
  $('.logo-texto').style.display = logo ? 'none' : '';

  agenda = (clase.agenda || []).map(a => ({ ...a, t: tiempos.bloques[a.desde] ? tiempos.bloques[a.desde].inicio : Infinity }));
  const ol = $('#ag-lista');
  ol.innerHTML = '';
  lis = agenda.map((a, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<i>${i + 1}</i><span></span>`;
    li.querySelector('span').textContent = a.titulo;
    ol.appendChild(li);
    return li;
  });
  $('#agenda').style.visibility = agenda.length ? '' : 'hidden';
}

// ---------------------------------------------------------------- anotación de elementos editables
function marcar(el, meta) {
  if (!el) return;
  el.dataset.editable = '1';
  el.dataset.edTipo = meta.tipoEd || 'texto';
  if (meta.tipoEd === 'icono' || meta.tipoEd === 'camara' || meta.tipoEd === 'foto') {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', meta.etiqueta);
  }
  mapaEd.set(el, meta);
}

function anotarEditables() {
  mapaEd = new WeakMap();
  diaposMeta = [];
  if (!datos) return;
  const { clase, tiempos } = datos;
  const enCamara = !!(tiempos.camara && clase.docente);

  // 1. Marco del video (siempre editable en todas las clases)
  marcar($('#camara'), { ambito: 'camara', campo: 'camara', idx: -1, etiqueta: 'Avatar · clic para cambiar', acento: false, tipoEd: 'camara' });
  marcar($('#banda-der'), { ambito: 'marco', campo: 'banda', idx: -1, etiqueta: 'Franja verde', acento: false, tipoEd: 'texto' });
  marcar($('#etiqueta .nombre-avatar'), { ambito: 'marco', campo: enCamara ? 'docente' : 'avatar', idx: -1, etiqueta: enCamara ? 'Docente' : 'Nombre del avatar', acento: false, tipoEd: 'texto' });
  if (!enCamara) {
    const rol = $('#rol');
    marcar(rol, { ambito: 'marco', campo: 'rol_avatar', idx: -1, etiqueta: 'Rol del avatar', acento: false, tipoEd: 'texto' });
  }
  marcar($('#pie-inst'), { ambito: 'marco', campo: 'institucion', idx: -1, etiqueta: 'Institución', acento: false, tipoEd: 'texto' });
  if (!tiempos.camara) {
    marcar($('#pie-der'), { ambito: 'marco', campo: 'docente', idx: -1, etiqueta: 'Docente que revisó', acento: false, tipoEd: 'texto' });
  }
  lis.forEach((li, i) => {
    marcar(li, { ambito: 'agenda', campo: 'agenda', idx: i, etiqueta: `Agenda · ${i + 1}`, acento: false, tipoEd: 'texto' });
  });

  // 2. Diapositivas generadas por plantillas (motor/diapos-auto.js)
  const lista = clase.diapositivas || [];
  if (!lista.length) return;
  const ids = (clase.bloques || []).map(x => x.id);
  const bloqueDe = (di, k) => (ids.includes(di.bloque) ? di.bloque : ids[Math.min(k, ids.length - 1)]);
  const secs = Array.from($('#diapos').children);

  lista.forEach((d, k) => {
    const sec = secs[k];
    if (!sec) return;
    const bloqueId = bloqueDe(d, k);
    const inicio = k === 0 ? 0 : (tiempos.bloques[bloqueId] ? tiempos.bloques[bloqueId].inicio : Infinity);
    diaposMeta.push({ sec, diapo: d, bloqueId, inicio, indice: k });

    const base = { ambito: 'diapo', bloqueId, tipoDiapo: d.tipo, idx: -1, acento: false, tipoEd: 'texto' };
    const q = sel => sec.querySelector(sel);
    const qq = sel => Array.from(sec.querySelectorAll(sel));

    if (d.tipo === 'imagen') {
      marcar(sec, { ...base, ambito: 'lamina', campo: 'lamina', etiqueta: 'Lámina (imagen)', tipoEd: 'lamina' });
      return;
    }

    if (d.tipo === 'logo') {
      marcar(q('.a-final-desp'), { ...base, campo: 'titulo', etiqueta: 'Despedida', acento: true });
      marcar(q('.a-final-firma'), { ...base, campo: 'sub', etiqueta: 'Firma' });
      marcar(q(':scope > .nota'), { ...base, campo: 'nota', etiqueta: 'Nota al pie' });
      return;
    }

    // Campos comunes
    marcar(q('.kicker'), { ...base, campo: 'kicker', etiqueta: 'Etiqueta superior' });
    marcar(q('.titulo'), { ...base, campo: 'titulo', etiqueta: 'Título', acento: true });
    marcar(q('.sub, .a-def-texto'), { ...base, campo: 'sub', etiqueta: d.tipo === 'definicion' ? 'Definición' : 'Subtítulo', acento: true });
    marcar(q(':scope > .nota'), { ...base, campo: 'nota', etiqueta: 'Nota al pie' });
    marcar(q('.a-foto-card'), { ...base, campo: 'foto', etiqueta: 'Imagen · clic para cambiar', tipoEd: 'foto' });

    // Campos específicos de cada plantilla
    switch (d.tipo) {
      case 'portada':
        marcar(q('.a-disco, .a-panel-ico, .a-tipo-cab .a-tile'), { ...base, campo: 'icono', etiqueta: 'Ícono de portada', tipoEd: 'icono' });
        qq('.chip, .a-panel-lista > span').forEach((el, i) => marcar(el, { ...base, campo: 'item', idx: i, etiqueta: `Etiqueta ${i + 1}` }));
        break;
      case 'idea':
        marcar(q('.a-disco, .a-banda-idea .a-tile'), { ...base, campo: 'icono', etiqueta: 'Ícono de idea', tipoEd: 'icono' });
        break;
      case 'definicion':
        marcar(q('.a-def > .a-tile, .a-dicc .a-tile'), { ...base, campo: 'icono', etiqueta: 'Ícono', tipoEd: 'icono' });
        qq('.chip').forEach((el, i) => marcar(el, { ...base, campo: 'item', idx: i, etiqueta: `Etiqueta ${i + 1}` }));
        break;
      case 'temario':
        qq('.a-tema').forEach((fila, i) => {
          marcar(fila.querySelector('.a-tile'), { ...base, campo: 'item-icono', idx: i, etiqueta: `Ícono · tema ${i + 1}`, tipoEd: 'icono' });
          marcar(fila.querySelector(':scope > span:last-child'), { ...base, campo: 'item', idx: i, etiqueta: `Tema ${i + 1}`, acento: true });
        });
        break;
      case 'lista':
        qq('.a-fila').forEach((fila, i) => {
          marcar(fila.querySelector('.a-tile, .a-punto'), { ...base, campo: 'item-icono', idx: i, etiqueta: `Ícono · punto ${i + 1}`, tipoEd: 'icono' });
          marcar(fila.querySelector(':scope > span:last-child'), { ...base, campo: 'item', idx: i, etiqueta: `Punto ${i + 1}`, acento: true });
        });
        break;
      case 'pasos':
        qq('.a-paso > p').forEach((el, i) => marcar(el, { ...base, campo: 'item', idx: i, etiqueta: `Paso ${i + 1}`, acento: true }));
        break;
      case 'ruta':
        marcar(q('.a-app .a-barra > span'), { ...base, campo: 'app', etiqueta: 'Aplicación' });
        qq('.a-op > span').forEach((el, i) => marcar(el, { ...base, campo: 'item', idx: i, etiqueta: `Opción ${i + 1}` }));
        break;
      case 'flujo':
        qq('.a-nodo').forEach((nodo, i) => {
          marcar(nodo.querySelector('.a-tile'), { ...base, campo: 'tarjeta-icono', idx: i, etiqueta: `Ícono · etapa ${i + 1}`, tipoEd: 'icono' });
          marcar(nodo.querySelector('h3'), { ...base, campo: 'tarjeta-titulo', idx: i, etiqueta: `Etapa ${i + 1} · título`, acento: true });
          marcar(nodo.querySelector('p'), { ...base, campo: 'tarjeta-texto', idx: i, etiqueta: `Etapa ${i + 1} · texto`, acento: true });
        });
        break;
      case 'tarjetas':
        qq('.a-tarjetas > .tarjeta').forEach((t, i) => {
          marcar(t.querySelector('.a-tile'), { ...base, campo: 'tarjeta-icono', idx: i, etiqueta: `Ícono · tarjeta ${i + 1}`, tipoEd: 'icono' });
          marcar(t.querySelector('h3'), { ...base, campo: 'tarjeta-titulo', idx: i, etiqueta: `Tarjeta ${i + 1} · título`, acento: true });
          marcar(t.querySelector('p'), { ...base, campo: 'tarjeta-texto', idx: i, etiqueta: `Tarjeta ${i + 1} · texto`, acento: true });
        });
        break;
      case 'comparacion': {
        const lados = qq('.a-comp > .tarjeta');
        [['izq', 'Izquierda'], ['der', 'Derecha']].forEach(([lado, nom], i) => {
          const t = lados[i];
          if (!t) return;
          marcar(t.querySelector('.num'), { ...base, campo: `${lado}-etiqueta`, etiqueta: `${nom} · etiqueta` });
          marcar(t.querySelector('.a-tile'), { ...base, campo: `${lado}-icono`, etiqueta: `${nom} · ícono`, tipoEd: 'icono' });
          marcar(t.querySelector('h3'), { ...base, campo: `${lado}-titulo`, etiqueta: `${nom} · título`, acento: true });
          marcar(t.querySelector('p'), { ...base, campo: `${lado}-texto`, etiqueta: `${nom} · texto`, acento: true });
        });
        break;
      }
      case 'codigo':
        marcar(q('.a-ventana .a-barra > span'), { ...base, campo: 'archivo', etiqueta: 'Nombre de ventana' });
        marcar(q('.codigo'), { ...base, campo: 'codigo', etiqueta: 'Código', multilinea: true });
        break;
      case 'dato':
        marcar(q('.auto-dato'), { ...base, campo: 'dato', etiqueta: 'Dato grande', acento: true });
        break;
      case 'cierre': {
        const { items: visibles, reto } = partesCierre(d);
        const crudos = (d.items || []).filter(x => x && x.texto);
        const esLegacyReto = !d.reto && !!reto;
        const indicesReales = visibles.map(v => crudos.indexOf(v));
        qq('.a-check > span').forEach((el, i) => {
          const idxReal = indicesReales[i] >= 0 ? indicesReales[i] : i;
          marcar(el, { ...base, campo: 'item', idx: idxReal, etiqueta: `Resumen · ${i + 1}`, acento: true });
        });
        marcar(q('.a-reto p'), { ...base, campo: 'reto', etiqueta: 'Tu reto', acento: true, esLegacyReto });
        marcar(q('.auto-despedida'), { ...base, campo: 'despedida', etiqueta: 'Despedida' });
        if (!reto) marcar(q('.a-disco'), { ...base, campo: 'icono', etiqueta: 'Ícono de cierre', tipoEd: 'icono' });
        break;
      }
      default:
        break;
    }
  });
}

function diapoActiva() {
  if (!diaposMeta.length) return null;
  let act = diaposMeta[0];
  for (const m of diaposMeta) {
    if (actual + 0.05 >= m.inicio) act = m;
  }
  return act;
}

function tieneElementosOcultos(sec) {
  if (!sec) return false;
  for (const n of sec.querySelectorAll('[data-editable="1"]')) {
    const cs = getComputedStyle(n);
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.22) return true;
  }
  return false;
}

function obtenerDiapo(bloqueId) {
  if (!datos || !datos.clase || !Array.isArray(datos.clase.diapositivas)) return null;
  return datos.clase.diapositivas.find(d => d.bloque === bloqueId) || null;
}

function valorActualDe(meta) {
  if (!datos || !meta) return '';
  const c = datos.clase;
  if (meta.ambito === 'marco') {
    if (meta.campo === 'banda') return c.banda || c.curso || '';
    return c[meta.campo] || '';
  }
  if (meta.ambito === 'agenda') {
    const a = (c.agenda || [])[meta.idx];
    return a ? a.titulo || '' : '';
  }
  const d = obtenerDiapo(meta.bloqueId);
  if (!d) return '';
  const items = (d.items || []).filter(x => x && x.texto);
  const lleno = x => x && String(x.titulo || x.texto || '').trim();
  const tarjetas = (d.tarjetas || []).filter(lleno);
  switch (meta.campo) {
    case 'kicker': return d.kicker || '';
    case 'titulo': return d.titulo || (d.tipo === 'logo' ? (d.despedida || '¡Nos vemos en la *próxima sesión*!') : '');
    case 'sub': return d.sub || '';
    case 'nota': return d.nota || '';
    case 'icono': return d.icono || '';
    case 'dato': return d.dato || '';
    case 'app': return d.app || '';
    case 'archivo': return d.archivo || '';
    case 'codigo': return d.codigo || '';
    case 'despedida': return d.despedida || '';
    case 'reto': return d.reto || (meta.esLegacyReto ? partesCierre(d).reto : '');
    case 'item': return (items[meta.idx] && items[meta.idx].texto) || '';
    case 'item-icono': return (items[meta.idx] && items[meta.idx].icono) || '';
    case 'tarjeta-titulo': return (tarjetas[meta.idx] && tarjetas[meta.idx].titulo) || '';
    case 'tarjeta-texto': return (tarjetas[meta.idx] && tarjetas[meta.idx].texto) || '';
    case 'tarjeta-icono': return (tarjetas[meta.idx] && tarjetas[meta.idx].icono) || '';
    case 'izq-etiqueta': return (d.izq && d.izq.etiqueta) || '';
    case 'izq-titulo': return (d.izq && d.izq.titulo) || '';
    case 'izq-texto': return (d.izq && d.izq.texto) || '';
    case 'izq-icono': return (d.izq && d.izq.icono) || '';
    case 'der-etiqueta': return (d.der && d.der.etiqueta) || '';
    case 'der-titulo': return (d.der && d.der.titulo) || '';
    case 'der-texto': return (d.der && d.der.texto) || '';
    case 'der-icono': return (d.der && d.der.icono) || '';
    default: return '';
  }
}

// ---------------------------------------------------------------- geometría y helpers visuales
function cajaEnLienzo(el) {
  const l = $('#lienzo').getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const k = l.width / 1920 || 1;
  return {
    x: (r.left - l.left) / k,
    y: (r.top - l.top) / k,
    w: r.width / k,
    h: r.height / k,
    iframe: { x: r.left, y: r.top, w: r.width, h: r.height },
  };
}

function posicionarCaja(box, geom, pad = 4) {
  if (!box || !geom) return;
  const p = pad / (escalaActual || 1);
  box.style.left = `${geom.x - p}px`;
  box.style.top = `${geom.y - p}px`;
  box.style.width = `${Math.max(16, geom.w + p * 2)}px`;
  box.style.height = `${Math.max(16, geom.h + p * 2)}px`;
  box.hidden = false;
}

function esFondoOscuro(el, rgb) {
  if (el && el.closest('#lateral, #pie, #camara, #banda, .diapo.oscura, .diapo.e-noche, .tarjeta.oscura, .a-nodo.fin, .a-reto, .a-ventana, .a-panel')) return true;
  const m = String(rgb || '').match(/\d+/g);
  if (!m || m.length < 3) return false;
  const [r, g, b] = m.map(Number);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 130;
}

function posicionarInput(el) {
  if (!inputWrap || !inputEl || !el) return;
  const g = cajaEnLienzo(el);
  const cs = getComputedStyle(el);
  const padX = Math.max(10, 8 / (escalaActual || 1));
  const padY = Math.max(6, 5 / (escalaActual || 1));
  const minW = Math.max(g.w + padX * 2, 220);
  const maxW = Math.min(1840 - Math.max(20, g.x - padX), 1400);
  const w = Math.min(Math.max(minW, g.w + padX * 2), Math.max(minW, maxW));
  const x = Math.max(12, Math.min(1908 - w, g.x - padX));
  const y = Math.max(12, g.y - padY);

  inputWrap.style.left = `${x}px`;
  inputWrap.style.top = `${y}px`;
  inputWrap.style.width = `${w}px`;
  inputWrap.style.minHeight = `${Math.max(g.h + padY * 2, 46)}px`;
  inputWrap.hidden = false;

  inputEl.style.fontFamily = cs.fontFamily;
  inputEl.style.fontSize = cs.fontSize;
  inputEl.style.fontWeight = cs.fontWeight;
  inputEl.style.fontStyle = cs.fontStyle;
  inputEl.style.lineHeight = cs.lineHeight === 'normal' ? '1.25' : cs.lineHeight;
  inputEl.style.letterSpacing = cs.letterSpacing;
  inputEl.style.textTransform = cs.textTransform;
  inputEl.style.textAlign = cs.textAlign;

  const textoClaro = esFondoOscuro(el, cs.color);
  inputEl.className = textoClaro ? 'oscuro' : 'claro';
  inputEl.style.color = textoClaro ? '#f8fafc' : '#141517';
  ajustarAltoInput();
}

function ajustarAltoInput() {
  if (!inputEl || !inputWrap || inputWrap.hidden) return;
  inputEl.style.height = 'auto';
  const h = Math.max(inputEl.scrollHeight + 4, parseFloat(inputWrap.style.minHeight) || 46);
  inputEl.style.height = `${h}px`;
  inputWrap.style.height = `${h}px`;
}

function notificarSeleccion(meta, el) {
  if (!meta) {
    parent.postMessage({ escena: 'seleccion', info: null }, location.origin);
    return;
  }
  const act = diapoActiva();
  const rect = el ? cajaEnLienzo(el).iframe : { x: innerWidth / 2 - 100, y: 80, w: 200, h: 40 };
  parent.postMessage({
    escena: 'seleccion',
    info: {
      ...meta,
      valorActual: meta.tipoEd === 'efecto' ? '' : valorActualDe(meta),
      rect,
      hayOcultos: !!(act && tieneElementosOcultos(act.sec)),
    },
  }, location.origin);
}

// ---------------------------------------------------------------- edición inline de texto
function iniciarEdicionTexto(meta, el) {
  if (edActiva) confirmarEdicion(false);
  const val = valorActualDe(meta);
  selMeta = meta;
  selEl = el;
  selEfectoIdx = -1;
  edActiva = { meta, el, valorOriginal: val, multilinea: !!meta.multilinea };

  hoverBox.hidden = true;
  selBox.hidden = true;
  el.dataset.edOculto = '1';

  inputEl.value = val;
  inputEl.spellcheck = meta.campo !== 'codigo';
  posicionarInput(el);
  inputEl.focus();
  // Coloca el cursor al final (o selecciona todo si es corto de 1-2 palabras)
  if (val.length <= 24) inputEl.select();
  else inputEl.setSelectionRange(val.length, val.length);
  notificarSeleccion(meta, el);
}

function confirmarEdicion(notificarCierre = true) {
  if (!edActiva) return null;
  const { meta, el, valorOriginal } = edActiva;
  const val = meta.campo === 'codigo' ? inputEl.value : inputEl.value.replace(/\r?\n+/g, ' ').trim();
  delete el.dataset.edOculto;
  inputWrap.hidden = true;
  edActiva = null;
  selMeta = null;
  selEl = null;
  selBox.hidden = true;
  if (val !== valorOriginal) {
    parent.postMessage({ escena: 'editar', info: meta, valor: val, confirmar: true }, location.origin);
  }
  if (notificarCierre) parent.postMessage({ escena: 'seleccion', info: null }, location.origin);
  return { meta, valor: val };
}

function cancelarEdicion() {
  if (edActiva) {
    const { meta, el, valorOriginal } = edActiva;
    delete el.dataset.edOculto;
    inputWrap.hidden = true;
    edActiva = null;
    parent.postMessage({ escena: 'cancelar', info: meta, valorOriginal }, location.origin);
  }
  selMeta = null;
  selEl = null;
  selEfectoIdx = -1;
  if (selBox) selBox.hidden = true;
  pintarCajasLamina();
  parent.postMessage({ escena: 'seleccion', info: null }, location.origin);
}

function enlazarEditorInput() {
  inputEl.addEventListener('input', () => {
    ajustarAltoInput();
    if (!edActiva) return;
    const val = edActiva.meta.campo === 'codigo' ? inputEl.value : inputEl.value.replace(/\r?\n+/g, ' ');
    parent.postMessage({ escena: 'editar', info: edActiva.meta, valor: val, confirmar: false }, location.origin);
  });
  inputEl.addEventListener('keydown', e => {
    if (!edActiva) return;
    e.stopPropagation();
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelarEdicion();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 's') {
      e.preventDefault();
      confirmarEdicion(true);
      parent.postMessage({ escena: 'tecla', code: e.code, key: e.key, shift: e.shiftKey, ctrl: true }, location.origin);
      return;
    }
    if (e.key === 'Enter' && (ctrl || (!edActiva.multilinea && !e.shiftKey))) {
      e.preventDefault();
      confirmarEdicion(true);
      return;
    }
    if (e.key === 'Tab' && edActiva.meta.campo === 'codigo') {
      e.preventDefault();
      const s = inputEl.selectionStart;
      const f = inputEl.selectionEnd;
      inputEl.value = `${inputEl.value.slice(0, s)}  ${inputEl.value.slice(f)}`;
      inputEl.setSelectionRange(s + 2, s + 2);
      inputEl.dispatchEvent(new Event('input'));
    }
  });
}

function envolverAcento() {
  if (!edActiva || !inputEl) return;
  let s = inputEl.selectionStart;
  let f = inputEl.selectionEnd;
  const v = inputEl.value;
  if (s === f) {
    // Expandir a la palabra bajo el cursor
    while (s > 0 && /[^\s]/.test(v[s - 1])) s--;
    while (f < v.length && /[^\s]/.test(v[f])) f++;
  }
  const trozo = v.slice(s, f);
  if (!trozo.trim()) { inputEl.focus(); return; }
  let nuevo;
  if (trozo.startsWith('*') && trozo.endsWith('*') && trozo.length > 2) {
    nuevo = trozo.slice(1, -1);
  } else if (v[s - 1] === '*' && v[f] === '*') {
    s -= 1;
    f += 1;
    nuevo = trozo;
  } else {
    nuevo = `*${trozo.replace(/\*/g, '')}*`;
  }
  inputEl.value = v.slice(0, s) + nuevo + v.slice(f);
  inputEl.focus();
  inputEl.setSelectionRange(s, s + nuevo.length);
  inputEl.dispatchEvent(new Event('input'));
}

// ---------------------------------------------------------------- cajas arrastrables de efectos sobre láminas (imagen)
const NOMBRES_EF = { foco: 'Foco', numero: 'Número', resaltar: 'Resaltar', zoom: 'Zoom' };

function pintarCajasLamina() {
  if (!cajasWrap) return;
  cajasWrap.innerHTML = '';
  const act = diapoActiva();
  if (!edActivo() || !act || act.diapo.tipo !== 'imagen') {
    cajasWrap.hidden = true;
    return;
  }
  const zona = act.sec.querySelector('.lamina-zoom');
  const efs = (act.diapo.efectos || []).filter(e => e && Array.isArray(e.caja) && e.caja.length === 4);
  if (!zona || !efs.length) {
    cajasWrap.hidden = true;
    return;
  }
  const gZona = cajaEnLienzo(zona);
  if (gZona.w < 20 || gZona.h < 20) {
    cajasWrap.hidden = true;
    return;
  }
  cajasWrap.hidden = false;
  let nNum = 0;
  efs.forEach((ef, idx) => {
    const [x, y, w, h] = ef.caja;
    if (ef.tipo === 'numero') nNum++;
    const el = document.createElement('div');
    el.className = `ed-caja${idx === selEfectoIdx ? ' sel' : ''}`;
    el.dataset.idx = String(idx);
    el.style.left = `${gZona.x + (x / 100) * gZona.w}px`;
    el.style.top = `${gZona.y + (y / 100) * gZona.h}px`;
    el.style.width = `${(w / 100) * gZona.w}px`;
    el.style.height = `${(h / 100) * gZona.h}px`;
    const eti = ef.tipo === 'numero' ? `${nNum} · Número` : (NOMBRES_EF[ef.tipo] || ef.tipo);
    el.innerHTML = `<span class="ed-caja-tag">${eti}${ef.cuando ? ` · «${ef.cuando}»` : ''}</span>
      <span class="ed-asa nw" data-asa="nw"></span><span class="ed-asa ne" data-asa="ne"></span>
      <span class="ed-asa sw" data-asa="sw"></span><span class="ed-asa se" data-asa="se"></span>`;
    el.addEventListener('pointerdown', ev => iniciarArrastreCaja(ev, act, zona, idx, ef, el));
    cajasWrap.appendChild(el);
  });
}

function iniciarArrastreCaja(ev, act, zona, idx, ef, cajaEl) {
  if (!edActivo()) return;
  ev.preventDefault();
  ev.stopPropagation();
  if (edActiva) confirmarEdicion(false);

  const asa = ev.target.dataset.asa || '';
  const orig = [...ef.caja];
  const rZona = zona.getBoundingClientRect();
  const x0 = ev.clientX;
  const y0 = ev.clientY;
  let movio = false;
  let actualCaja = [...orig];

  selEfectoIdx = idx;
  selEl = cajaEl;
  selMeta = {
    ambito: 'lamina', bloqueId: act.bloqueId, tipoDiapo: 'imagen', campo: 'efecto',
    idx, etiqueta: `${NOMBRES_EF[ef.tipo] || ef.tipo} ${idx + 1}`, acento: false,
    tipoEd: 'efecto', efecto: { ...ef, caja: actualCaja },
  };
  cajasWrap.querySelectorAll('.ed-caja').forEach(c => c.classList.toggle('sel', +c.dataset.idx === idx));
  hoverBox.hidden = true;
  selBox.hidden = true;

  const target = ev.target;
  try { target.setPointerCapture(ev.pointerId); } catch { /* ok */ }

  const mover = m => {
    const dxPx = m.clientX - x0;
    const dyPx = m.clientY - y0;
    if (!movio && Math.hypot(dxPx, dyPx) < 3) return;
    movio = true;
    const dx = (dxPx / Math.max(1, rZona.width)) * 100;
    const dy = (dyPx / Math.max(1, rZona.height)) * 100;
    let [x, y, w, h] = orig;
    if (!asa) {
      x = Math.max(0, Math.min(100 - w, x + dx));
      y = Math.max(0, Math.min(100 - h, y + dy));
    } else {
      if (asa.includes('w')) {
        const nx = Math.max(0, Math.min(x + w - 6, x + dx));
        w = (x + w) - nx;
        x = nx;
      }
      if (asa.includes('e')) w = Math.max(6, Math.min(100 - x, w + dx));
      if (asa.includes('n')) {
        const ny = Math.max(0, Math.min(y + h - 6, y + dy));
        h = (y + h) - ny;
        y = ny;
      }
      if (asa.includes('s')) h = Math.max(6, Math.min(100 - y, h + dy));
    }
    actualCaja = [x, y, w, h].map(n => Math.round(n * 10) / 10);
    const gZona = cajaEnLienzo(zona);
    cajaEl.style.left = `${gZona.x + (actualCaja[0] / 100) * gZona.w}px`;
    cajaEl.style.top = `${gZona.y + (actualCaja[1] / 100) * gZona.h}px`;
    cajaEl.style.width = `${(actualCaja[2] / 100) * gZona.w}px`;
    cajaEl.style.height = `${(actualCaja[3] / 100) * gZona.h}px`;
    ef.caja = actualCaja;
    selMeta.efecto = { ...ef, caja: actualCaja };
    parent.postMessage({ escena: 'efecto-caja', bloqueId: act.bloqueId, idx, caja: actualCaja, confirmar: false }, location.origin);
  };

  const soltar = () => {
    target.removeEventListener('pointermove', mover);
    target.removeEventListener('pointerup', soltar);
    target.removeEventListener('pointercancel', soltar);
    if (movio) {
      parent.postMessage({ escena: 'efecto-caja', bloqueId: act.bloqueId, idx, caja: actualCaja, confirmar: true }, location.origin);
    }
    notificarSeleccion(selMeta, cajaEl);
  };

  target.addEventListener('pointermove', mover);
  target.addEventListener('pointerup', soltar);
  target.addEventListener('pointercancel', soltar);
}

// ---------------------------------------------------------------- detección de hover y clics
function esVisible(el) {
  if (!el || !el.isConnected) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.08) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
}

function encontrarEditable(target) {
  if (!target || !target.closest) return null;
  if (target.closest('#ed-overlay')) return null;
  const act = diapoActiva();
  let el = target.closest('[data-editable="1"]');
  while (el) {
    const meta = mapaEd.get(el);
    if (meta) {
      // Si es de una diapositiva, asegurar que pertenece a la diapositiva activa
      if (meta.ambito === 'diapo' || meta.ambito === 'lamina') {
        if (!act || !act.sec.contains(el)) {
          el = el.parentElement && el.parentElement.closest('[data-editable="1"]');
          continue;
        }
      }
      if (esVisible(el)) return { el, meta };
    }
    el = el.parentElement && el.parentElement.closest('[data-editable="1"]');
  }
  return null;
}

document.addEventListener('pointermove', e => {
  if (!edActivo() || edActiva) return;
  const hit = encontrarEditable(e.target);
  if (!hit || hit.meta.tipoEd === 'lamina') {
    hoverEl = null;
    if (hoverBox) hoverBox.hidden = true;
    return;
  }
  if (hit.el === selEl && selMeta) {
    if (hoverBox) hoverBox.hidden = true;
    return;
  }
  hoverEl = hit.el;
  const g = cajaEnLienzo(hit.el);
  posicionarCaja(hoverBox, g, 4);
  hoverTag.textContent = hit.meta.etiqueta;
  hoverBox.classList.toggle('tag-abajo', g.y < 52);
});

document.addEventListener('pointerleave', () => {
  hoverEl = null;
  if (hoverBox) hoverBox.hidden = true;
});

document.addEventListener('click', e => {
  if (!edActivo()) {
    parent.postMessage({ escena: 'clic' }, location.origin);
    return;
  }
  // Si hace clic dentro del editor inline o sobre una caja de lámina, no cerrar
  if (e.target.closest('#ed-input-wrap') || e.target.closest('.ed-caja')) return;

  const hit = encontrarEditable(e.target);
  if (edActiva) {
    const mismo = hit && hit.el === edActiva.el;
    confirmarEdicion(!hit);
    if (mismo) return;
  }

  if (hit) {
    e.preventDefault();
    e.stopPropagation();
    if (hit.meta.tipoEd === 'texto') {
      iniciarEdicionTexto(hit.meta, hit.el);
      return;
    }
    selMeta = hit.meta;
    selEl = hit.el;
    selEfectoIdx = -1;
    hoverBox.hidden = true;
    if (hit.meta.tipoEd === 'icono' || hit.meta.tipoEd === 'camara' || hit.meta.tipoEd === 'foto') {
      posicionarCaja(selBox, cajaEnLienzo(hit.el), 5);
    } else {
      selBox.hidden = true;
    }
    pintarCajasLamina();
    notificarSeleccion(hit.meta, hit.el);
    return;
  }

  // Clic sobre la pantalla de diapositiva (fondo vacío) → opciones rápidas de la diapositiva
  const act = diapoActiva();
  if (act && e.target.closest('#diapos')) {
    selMeta = {
      ambito: 'fondo', bloqueId: act.bloqueId, tipoDiapo: act.diapo.tipo,
      campo: 'diapo', idx: -1, etiqueta: 'Diapositiva', acento: false, tipoEd: 'fondo',
    };
    selEl = $('#pantalla');
    selEfectoIdx = -1;
    selBox.hidden = true;
    hoverBox.hidden = true;
    pintarCajasLamina();
    notificarSeleccion(selMeta, $('#pantalla'));
    return;
  }

  // Clic sobre la etiqueta de cámara (cuando #rol está vacío y quiere editar avatar/rol)
  if (e.target.closest('#etiqueta')) {
    const nom = $('#etiqueta .nombre-avatar');
    const meta = nom && mapaEd.get(nom);
    if (meta) { iniciarEdicionTexto(meta, nom); return; }
  }

  // Clic en fondo exterior → limpiar selección
  selMeta = null;
  selEl = null;
  selEfectoIdx = -1;
  if (selBox) selBox.hidden = true;
  if (hoverBox) hoverBox.hidden = true;
  pintarCajasLamina();
  parent.postMessage({ escena: 'seleccion', info: null }, location.origin);
});

document.addEventListener('keydown', e => {
  if (edActiva && document.activeElement === inputEl) return;
  if (edActivo() && (e.key === 'Enter' || e.key === ' ')) {
    const activo = document.activeElement;
    if (activo && activo.dataset && activo.dataset.editable === '1' && (activo.dataset.edTipo === 'icono' || activo.dataset.edTipo === 'camara')) {
      const meta = mapaEd.get(activo);
      if (meta) {
        e.preventDefault();
        selMeta = meta;
        selEl = activo;
        selEfectoIdx = -1;
        hoverBox.hidden = true;
        posicionarCaja(selBox, cajaEnLienzo(activo), 5);
        notificarSeleccion(meta, activo);
        return;
      }
    }
  }
  parent.postMessage({ escena: 'tecla', code: e.code, key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }, location.origin);
});

// ---------------------------------------------------------------- armado y reproducción
async function construir(d) {
  await listo;
  if (edActiva) {
    delete edActiva.el.dataset.edOculto;
    inputWrap.hidden = true;
    edActiva = null;
  }
  if (tl) tl.kill();
  // el CSS que agregan las diapositivas se vuelve a poner en cada armado
  document.querySelectorAll('head style:not([data-fijo])').forEach(s => s.remove());
  const escena = $('#diapos');
  escena.innerHTML = '';
  const { clase, tiempos } = d;
  tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
  const b = (id, frac = 0) => {
    const x = tiempos.bloques[id];
    if (!x) throw new Error(`El bloque ${id} todavía no tiene tiempo.`);
    return x.inicio + (x.fin - x.inicio) * frac;
  };
  const fin = id => b(id, 1);
  const textos = Object.fromEntries(clase.bloques.map(x => [x.id, x.texto]));
  const p = (id, palabra, extra = 0) => {
    const t = textos[id] || '';
    const i = t.toLowerCase().indexOf(String(palabra).toLowerCase());
    return i < 0 ? b(id) + extra : b(id, i / t.length) + extra;
  };
  const archivo = rel => `${d.base}/${String(rel).split('/').map(encodeURIComponent).join('/')}?v=${d.version}`;
  const u = crearUtil({ tl, gsap, escena });
  if (Array.isArray(clase.diapositivas) && clase.diapositivas.length) {
    construirAuto({ tl, gsap, escena, b, fin, p, u, clase, tiempos, archivo, logo: d.logo });
  } else if (d.codigo) {
    const mod = await import(`${d.base}/diapositivas.js?v=${d.version}`);
    await mod.default({ tl, gsap, escena, b, fin, p, u, clase, tiempos });
  }
  tl.set({}, {}, tiempos.total);
  marco(clase, tiempos, d.logo);
  const av = resolverAvatar(clase, { base: d.base, marca: '/marca', version: d.version });
  const nuevaClave = d.avatar ? '__video__' : `${av.tipo}:${av.url}`;
  if (!robot || nuevaClave !== avatarClave) {
    avatarClave = nuevaClave;
    robot = crearRobot($('#robot'), { tipo: av.tipo, foto: d.avatar ? '' : av.url });
    if (robot.listo) await robot.listo;
  }
  if (d.avatar) {
    if (video.dataset.src !== d.avatar) { video.dataset.src = d.avatar; video.src = d.avatar; }
    video.hidden = false;
    document.body.classList.add('con-avatar');
  } else {
    video.hidden = true;
    video.removeAttribute('src');
    delete video.dataset.src;
    document.body.classList.remove('con-avatar');
  }
  datos = d;
  if (typeof d.editarEnPantalla === 'boolean') modoEdicion = d.editarEnPantalla;
  anotarEditables();
  actualizarClaseModo();
  fallo('');
  ir(actual);
}

function subtituloAnuncio(clase, tiempos, t) {
  for (const bl of clase.bloques || []) {
    const tb = tiempos.bloques && tiempos.bloques[bl.id];
    if (!tb || t < tb.inicio || t > tb.fin) continue;
    const pals = String(bl.texto || '').trim().split(/\s+/).filter(Boolean);
    if (!pals.length) return '';
    const trozos = [];
    for (let i = 0; i < pals.length; i += 10) trozos.push(pals.slice(i, i + 10).join(' '));
    const frac = Math.min(0.999, Math.max(0, (t - tb.inicio) / Math.max(0.2, tb.fin - tb.inicio)));
    return trozos[Math.floor(frac * trozos.length)] || '';
  }
  return '';
}

function ir(t) {
  actual = t;
  if (!tl || !datos) return;
  const { clase, tiempos, boca } = datos;
  tl.seek(t, false);
  if (clase && clase.tipo === 'anuncio') {
    const fill = $('#an-progreso-fill');
    const sub = $('#an-sub');
    if (fill) fill.style.width = `${Math.min(100, Math.max(0, (t / (tiempos.total || 1)) * 100))}%`;
    if (sub) sub.textContent = subtituloAnuncio(clase, tiempos, t);
    if (edActivo() && !edActiva) pintarCajasLamina();
    return;
  }
  const vals = boca.valores || [];
  const i = Math.min(vals.length - 1, Math.max(0, Math.floor(t * boca.fps)));
  let hablando = false;
  for (let k = i - 8; k <= i + 8; k++) if ((vals[k] || 0) > 0.12) { hablando = true; break; }
  robot.actualizar(t, vals[i] || 0, hablando);
  $('#camara').classList.toggle('hablando', hablando);
  let enCurso = -1;
  agenda.forEach((a, k) => { if (t + 0.05 >= a.t) enCurso = k; });
  lis.forEach((li, k) => {
    li.classList.toggle('actual', k === enCurso);
    li.classList.toggle('hecho', k < enCurso);
    li.querySelector('i').textContent = k < enCurso ? '✓' : String(k + 1);
  });
  $('#ag-tiempo').textContent = `${mmss(t)} / ${mmss(tiempos.total)}`;
  $('#ag-fill').style.width = `${Math.min(100, (t / tiempos.total) * 100)}%`;
  if (datos.avatar && video.readyState >= 1 && Math.abs(video.currentTime - t) > (video.paused ? 0.04 : 0.3)) video.currentTime = t;
  if (edActivo() && !edActiva) pintarCajasLamina();
}

// cada armado espera al anterior: asi nunca se mezclan dos lineas de tiempo
window.__armar = d => {
  ultimo = ultimo.then(() => construir(d)).catch(e => { console.error(e); fallo(String((e && e.message) || e)); });
  return ultimo;
};
window.__ir = ir;
window.__reproducir = si => {
  reproduciendo = !!si;
  if (reproduciendo) {
    if (edActiva) confirmarEdicion(true);
    else if (selMeta) {
      selMeta = null; selEl = null; selEfectoIdx = -1;
      parent.postMessage({ escena: 'seleccion', info: null }, location.origin);
    }
  }
  actualizarClaseModo();
  if (!reproduciendo && edActivo()) pintarCajasLamina();
  if (!video || !datos || !datos.avatar) return;
  if (si) video.play().catch(() => { }); else video.pause();
};
window.__modoEdicion = si => {
  modoEdicion = !!si;
  if (!modoEdicion) {
    if (edActiva) confirmarEdicion(true);
    else if (selMeta) cancelarEdicion();
  }
  actualizarClaseModo();
  if (edActivo()) pintarCajasLamina();
};
window.__confirmarEdicion = () => confirmarEdicion(true);
window.__cancelarEdicion = () => cancelarEdicion();
window.__envolverAcento = () => envolverAcento();
window.__seleccionarEfecto = idx => {
  selEfectoIdx = idx;
  pintarCajasLamina();
  const act = diapoActiva();
  if (!act || act.diapo.tipo !== 'imagen') return;
  const ef = (act.diapo.efectos || [])[idx];
  const cajaEl = cajasWrap && cajasWrap.querySelector(`.ed-caja[data-idx="${idx}"]`);
  if (!ef || !cajaEl) return;
  selEl = cajaEl;
  selMeta = {
    ambito: 'lamina', bloqueId: act.bloqueId, tipoDiapo: 'imagen', campo: 'efecto',
    idx, etiqueta: `${NOMBRES_EF[ef.tipo] || ef.tipo} ${idx + 1}`, acento: false,
    tipoEd: 'efecto', efecto: ef,
  };
  notificarSeleccion(selMeta, cajaEl);
};
window.__abrirEditable = (ambito, bloqueId, campo, idx = -1) => {
  if (!edActivo()) return false;
  const candidatos = Array.from(document.querySelectorAll('[data-editable="1"]'));
  for (const el of candidatos) {
    const m = mapaEd.get(el);
    if (!m) continue;
    if (m.ambito !== ambito || m.campo !== campo) continue;
    if (bloqueId && m.bloqueId !== bloqueId) continue;
    if (idx >= 0 && m.idx !== idx) continue;
    if (!esVisible(el)) continue;
    if (m.tipoEd === 'texto') iniciarEdicionTexto(m, el);
    else {
      selMeta = m; selEl = el; selEfectoIdx = -1;
      if (m.tipoEd === 'icono') posicionarCaja(selBox, cajaEnLienzo(el), 5);
      notificarSeleccion(m, el);
    }
    return true;
  }
  return false;
};
