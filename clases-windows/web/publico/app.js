// Estudio de clases USS: interfaz web (sin frameworks).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const acento = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>'); // *palabra* -> palabra destacada
const mmss = s => { const t = Math.max(0, Math.round(s || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const dos = n => String(n).padStart(2, '0');
const palabras = t => String(t || '').split(/\s+/).filter(Boolean).length;
const MB = b => `${(b / 1048576).toFixed(1)} MB`;
const NOMBRE_RED = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
const marcaIco = (id, alt = '') => `<img src="assets/icons/${id}.svg" alt="${esc(alt)}" width="20" height="20" loading="lazy">`;
let app = $('#app');
let estado = null;   // lo que esta configurado (IA, voz, logo)
let editor = null;   // clase abierta
let avisoRequisitos = false; // el aviso de lo necesario ya salio en esta carga de la pagina
let ajustePendiente = null;  // ajuste que se abre al llegar a Ajustes (desde el aviso)
let sondeo = null;
let workspaceMontado = false;


const TIPOS = [['', '— Sigue la diapositiva anterior —'], ['portada', 'Portada'], ['pregunta', 'Pregunta (fondo oscuro)'], ['idea', 'Idea clave'],
['definicion', 'Definición o logro'], ['temario', 'Temario'], ['lista', 'Lista'], ['pasos', 'Pasos en línea'], ['ruta', 'Clics en una app'],
['flujo', 'Flujo con flechas'], ['codigo', 'Código o texto modelo'], ['comparacion', 'Comparación'], ['tarjetas', 'Tarjetas'], ['dato', 'Dato grande'],
['cierre', 'Cierre y reto'], ['logo', 'Despedida con logo'], ['imagen', 'Lámina (imagen)']];
const TRABAJOS = {
  voz: { nombre: 'Vista previa con voz', icono: 'volumen', desc: 'Escucha la clase en el navegador', dura: '≈ 1 min' },
  capturas: { nombre: 'Revisar diapositivas', icono: 'imagen', desc: 'Fotos de cada diapositiva', dura: '≈ 1 min' },
  borrador: { nombre: 'Borrador rápido', icono: 'ojo', desc: 'Video liviano para ver el ritmo', dura: '2–3 min' },
  video: { nombre: 'Video final', icono: 'pelicula', desc: 'MP4 en alta calidad, 1920 × 1080', dura: '5–8 min' },
  drive: { nombre: 'Subir a Google Drive', icono: 'subir', desc: 'Video y código a la carpeta compartida', dura: '≈ 1 min' },
  hyperframes: { nombre: 'Video animado', icono: 'pelicula', desc: 'Láminas animadas en MP4', dura: '≈ 1 min por minuto' },
};
// Limites del proveedor de la voz clonada (Hugging Face · Chatterbox): los manda el servidor desde motor/voz-clonada.mjs
const limitesClonada = () => (estado && estado.voz && estado.voz.limitesClonada) || {
  caracteres: 300, audioMaxSeg: 40, referenciaUsaSeg: 10, referenciaMinSeg: 5, referenciaMaxSeg: 20, gpuPorPedidoSeg: 90,
  cuotaDiaMin: { sinCuenta: 2, tokenGratis: 5, pro: 40 },
};
const VOCES = { auto: 'Automática', voicestudio: 'Tu voz (esta PC)', clonada: 'Voz Hugging Face', local: 'Voz local gratis', azure: 'Azure', elevenlabs: 'ElevenLabs', grabacion: 'Tu grabación', sistema: 'Del sistema' };
const ESTADO_TRABAJO = { 'en-cola': 'En cola', trabajando: 'En curso', listo: 'Listo', error: 'Error' };
const OBJETIVO_PALABRAS = { '2:00': 270, '2:30': 345, '3:00': 420 };

// ---------------------------------------------------------------- iconos (trazos de 24 px)
const ICONOS = {
  clases: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  ajustes: '<path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h11M21 18h-1"/><circle cx="16" cy="6" r="2.5"/><circle cx="10" cy="12" r="2.5"/><circle cx="18" cy="18" r="2.5"/>',
  salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  play: '<path fill="currentColor" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
  descargar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  subir: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  chispas: '<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15v4M17 17h4"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>',
  camara: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
  imagen: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  basura: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  arriba: '<path d="m18 15-6-6-6 6"/>',
  abajo: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alerta: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  texto: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  guardar: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  der: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  capas: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bot: '<rect x="3" y="8" width="18" height="12" rx="3"/><path d="M12 8V4M9 4h6M9 13v2M15 13v2"/>',
  pelicula: '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M7 3v18M17 3v18M2 8h5M2 16h5M17 8h5M17 16h5M2 12h20"/>',
  candado: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  volumen: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  ondas: '<path d="M3 12h1M7 8v8M11 5v14M15 8v8M19 10v4"/>',
  lapiz: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  rayo: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  izq: '<path d="m15 18-6-6 6-6"/>',
  menos: '<path d="M5 12h14"/>',
  tijera: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  duplicar: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  deshacer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  rehacer: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  externo: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  recargar: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  pausa: '<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
  atras5: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M13.5 9.5h-3l-.3 2.6a2 2 0 1 1-.2 2.6"/>',
  adelante5: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M13.5 9.5h-3l-.3 2.6a2 2 0 1 1-.2 2.6"/>',
  previo: '<path d="M19 20 9 12l10-8z" fill="currentColor"/><path d="M5 19V5"/>',
  siguiente: '<path d="m5 4 10 8-10 8z" fill="currentColor"/><path d="M19 5v14"/>',
  ampliar: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  reducir: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  silencio: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  paleta: '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4.5 4H16a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 22z"/><circle cx="7.5" cy="10.5" r="1.3" fill="currentColor"/><circle cx="12" cy="7" r="1.3" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1.3" fill="currentColor"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};
const ico = (n, t = 16) => `<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[n] || ''}</svg>`;

// ---------------------------------------------------------------- utilidades
async function api(ruta, opciones = {}) {
  const r = await fetch(ruta, { ...opciones, headers: opciones.body ? { 'Content-Type': 'application/json' } : {} });
  if (r.status === 401 && ruta !== '/api/login') { mostrarLogin(); throw new Error('Inicia sesión'); }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

function aviso(msg, error = false) {
  const cont = $('#avisos');
  if (!cont) {
    const st = $('#login-estado');
    if (st) { st.textContent = msg; st.classList.toggle('is-error', !!error); }
    return;
  }
  const t = document.createElement('div');
  t.className = `toast ${error ? 'error' : 'ok'}`;
  t.setAttribute('role', error ? 'alert' : 'status');
  t.innerHTML = `${ico(error ? 'alerta' : 'check', 18)}<span>${esc(msg)}</span><button class="toast-x" type="button" aria-label="Cerrar">${ico('x', 14)}</button>`;
  cont.append(t);
  const quitar = () => { t.classList.add('sale'); setTimeout(() => t.remove(), 200); };
  $('.toast-x', t).onclick = quitar;
  setTimeout(quitar, error ? 9000 : 3500);
}

function confirmar({ titulo, texto = '', boton = 'Confirmar', peligro = false }) {
  return new Promise(listo => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `<form method="dialog"><h3>${esc(titulo)}</h3>${texto ? `<p>${esc(texto)}</p>` : ''}
      <div class="modal-pie"><button class="boton" value="no">Cancelar</button><button class="boton ${peligro ? 'peligro-lleno' : 'prim'}" value="si">${esc(boton)}</button></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => { listo(d.returnValue === 'si'); d.remove(); });
    d.showModal();
    $('button[value=si]', d).focus();
  });
}

function abrirGaleria(imgs) {
  const d = document.createElement('dialog');
  d.className = 'modal galeria-modal';
  const leyenda = u => { const m = /(\d{2})-([ab])\.jpg/.exec(u); return m ? `Bloque ${m[1]} · ${m[2] === 'a' ? 'a la mitad' : 'al final'}` : 'Final'; };
  d.innerHTML = `<div class="galeria-cab"><h3>Diapositivas (${imgs.length} capturas)</h3><button class="icono-boton" aria-label="Cerrar">${ico('x', 18)}</button></div>
    <div class="galeria">${imgs.map(u => `<figure><a href="${u}" target="_blank" rel="noopener"><img src="${u}" loading="lazy" alt="${leyenda(u)}"></a><figcaption>${leyenda(u)}</figcaption></figure>`).join('')}</div>`;
  document.body.append(d);
  $('.galeria-cab button', d).onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
}

const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function hace(ms) {
  const s = (ms - Date.now()) / 1000;
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= n) return relativo.format(Math.round(s / n), u);
  return 'hace un momento';
}

// ---------------------------------------------------------------- laminas (imagenes o PDF -> JPG de hasta 1920 x 1080)
const MAX_W = 1920, MAX_H = 1080;
function lienzo(w, h) {
  const k = Math.min(1, MAX_W / w, MAX_H / h);
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; // un PNG transparente queda sobre blanco, como en la presentacion
  g.fillRect(0, 0, c.width, c.height);
  return { c, g };
}
async function imagenAJpg(archivo) {
  const bmp = await createImageBitmap(archivo);
  const { c, g } = lienzo(bmp.width, bmp.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}
async function pdfAJpgs(archivo, avance) {
  const pdfjs = await import('/node_modules/pdfjs-dist/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({
    data: await archivo.arrayBuffer(), cMapUrl: '/node_modules/pdfjs-dist/cmaps/', cMapPacked: true,
    standardFontDataUrl: '/node_modules/pdfjs-dist/standard_fonts/'
  }).promise;
  const res = [];
  for (let i = 1; i <= doc.numPages; i++) {
    avance(`${archivo.name}: página ${i} de ${doc.numPages}`);
    const pag = await doc.getPage(i);
    const v0 = pag.getViewport({ scale: 1 });
    const v = pag.getViewport({ scale: Math.min(MAX_W / v0.width, MAX_H / v0.height) }); // las paginas de PowerPoint miden 960 x 540: se amplian
    const { c, g } = lienzo(v.width, v.height);
    await pag.render({ canvasContext: g, viewport: v }).promise;
    res.push({ nombre: `${archivo.name} · pág. ${i}`, url: c.toDataURL('image/jpeg', 0.9) });
  }
  return res;
}
// varias imagenes (en orden de nombre: 1.png, 2.png ... 10.png) y/o PDF -> laminas
async function aLaminas(archivos, avance = () => { }) {
  const lista = [...archivos].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  const res = [];
  for (const f of lista) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) res.push(...await pdfAJpgs(f, avance));
    else if (/^image\//.test(f.type)) { avance(f.name); res.push({ nombre: f.name, url: await imagenAJpg(f) }); }
  }
  return res;
}
const blobDe = url => fetch(url).then(r => r.blob());

// Cuadro del video en miniatura (para la lista de clases y la entrada)
function miniatura({ titulo, kicker = '', banda = '', avatar = 'SIPANCITOBOT' }) {
  return `<div class="mini-frame" aria-hidden="true"><div class="mf-in">
    <div class="mf-top"><b>USS</b><span>Aula virtual</span><i></i></div>
    <div class="mf-cuerpo">
      <div class="mf-diapo"><div class="mf-contenido">${kicker ? `<span class="mf-kicker">${esc(kicker)}</span>` : ''}<strong>${acento(titulo)}</strong></div>
        <div class="mf-banda"><b>USS</b><span>${esc(banda)}</span></div></div>
      <div class="mf-lado"><div class="mf-cam"><span class="robot"><i></i></span><span class="mf-nombre">${esc(avatar)}</span></div><div class="mf-agenda"><i></i><i></i><i></i></div></div>
    </div></div></div>`;
}

// ---------------------------------------------------------------- navegacion y montaje
function montarWorkspace() {
  if (workspaceMontado) return;
  const tpl = $('#tpl-workspace');
  if (tpl) document.body.append(tpl.content.cloneNode(true));
  app = $('#app');
  const salirBtn = $('#salir');
  if (salirBtn) salirBtn.onclick = async () => { await api('/api/salir', { method: 'POST' }).catch(() => { }); mostrarLogin(true); };
  workspaceMontado = true;
}

function desmontarWorkspace() {
  if (!workspaceMontado) return;
  ['#barra', '#app', '#avisos', 'body > .saltar'].forEach(sel => { const el = $(sel); if (el) el.remove(); });
  app = null;
  workspaceMontado = false;
}

function enlazarLogin() {
  const form = $('#f-login');
  if (!form || form.dataset.enlazado) return;
  form.dataset.enlazado = '1';
  const input = $('#clave');
  const errEl = $('#clave-err');
  const estadoEl = $('#login-estado');
  const boton = $('#b-entrar') || $('button[type="submit"]', form);
  if (input) {
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') === 'true' && input.value.trim()) {
        input.removeAttribute('aria-invalid');
        if (errEl) errEl.hidden = true;
      }
    });
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const val = (input && input.value) || '';
    if (!val.trim()) {
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
      if (errEl) { errEl.textContent = 'Escribe la clave del equipo.'; errEl.hidden = false; }
      if (estadoEl) { estadoEl.textContent = 'Revisa el campo señalado.'; estadoEl.classList.add('is-error'); }
      return;
    }
    if (input) input.removeAttribute('aria-invalid');
    if (errEl) errEl.hidden = true;
    if (boton) boton.disabled = true;
    if (estadoEl) { estadoEl.textContent = 'Verificando acceso…'; estadoEl.classList.remove('is-error'); }
    try {
      await api('/api/login', { method: 'POST', body: JSON.stringify({ clave: val }) });
      if (estadoEl) estadoEl.textContent = '';
      if (input) input.value = '';
      location.hash = '#/';
      await ir();
    } catch (err) {
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); input.select(); }
      if (errEl) { errEl.textContent = err.message || 'No se pudo iniciar sesión.'; errEl.hidden = false; }
      if (estadoEl) { estadoEl.textContent = err.message || 'No se pudo iniciar sesión.'; estadoEl.classList.add('is-error'); }
    } finally {
      if (boton) boton.disabled = false;
    }
  };
}

async function ir() {
  if (editor && editor.reproduciendo) pausar();
  if (editor && editor.sucio) { try { await guardar(true); } catch { /* se avisa al guardar */ } }
  clearTimeout(sondeo);
  const rawHash = location.hash.replace(/^#/, '');
  const h = rawHash.startsWith('/') ? rawHash : '/';
  try {
    const r = await fetch('/api/estado');
    if (!r.ok) { mostrarLogin(false); return; }
    estado = await r.json();
  } catch {
    mostrarLogin(false);
    return;
  }
  montarWorkspace();
  pintarLateral(h);
  if (!avisoRequisitos && faltanRequisitos().length) { avisoRequisitos = true; abrirRequisitos(); }
  document.body.classList.toggle('en-editor', h.startsWith('/clase/'));
  window.scrollTo(0, 0);
  try {
    titulo(h === '/nueva' ? 'Nueva clase' : h === '/ajustes' ? 'Ajustes' : h === '/' ? 'Clases' : 'Editor');
    if (h === '/') return await vistaLista();
    if (h === '/nueva') return vistaNueva();
    if (h === '/ajustes') return await vistaAjustes();
    const m = /^\/clase\/([a-z0-9-]+)$/.exec(h);
    if (m) return await vistaEditor(m[1]);
    location.hash = '#/';
  } catch (e) { aviso(e.message, true); }
}
window.addEventListener('hashchange', () => {
  if (document.body.classList.contains('con-sesion') || location.hash.startsWith('#/')) ir();
});
window.addEventListener('beforeunload', e => { if (editor && editor.sucio) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && editor && $('#b-guardar')) {
    e.preventDefault();
    guardar().catch(err => aviso(err.message, true));
  }
});

function pintarLateral(h) {
  document.body.classList.add('con-sesion');
  if ($('#barra')) $('#barra').hidden = false;
  const actual = h.startsWith('/clase/') ? '/' : h;
  $('#menu').innerHTML = [['/', 'clases', 'Clases'], ['/nueva', 'mas', 'Nueva clase'], ['/ajustes', 'ajustes', 'Ajustes']]
    .map(([r, i, n]) => `<a class="menu-item ${r === actual ? 'activo' : ''}" href="#${r}" ${r === actual ? 'aria-current="page"' : ''}>${ico(i, 18)}<span>${n}</span></a>`).join('');
  $('#servicios').innerHTML = [['IA gratis', estado.ia.gratis], ['IA que lee láminas', estado.ia.vision], ['Claude', estado.ia.claude],
  ['Tu voz en esta PC', estado.voz.voicestudio], ['Voz Hugging Face', estado.voz.clonada], ['Voz local gratis', estado.voz.local], ['Azure', estado.voz.azure], ['ElevenLabs', estado.voz.elevenlabs], ['Google Drive', estado.drive.conectado]]
    .map(([n, ok]) => `<li><a href="#/ajustes"><i class="punto ${ok ? 'on' : ''}"></i>${n}<span>${ok ? 'Configurado' : 'Sin configurar'}</span></a></li>`).join('');
  $('#salir').innerHTML = `${ico('salir', 18)}<span>Salir</span>`;
  const faltan = faltanRequisitos();
  const bReq = $('#requisitos');
  if (bReq) {
    bReq.hidden = !faltan.length;
    bReq.innerHTML = `${ico('alerta', 18)}<span>${faltan.length === 1 ? 'Falta 1 paso obligatorio' : `Faltan ${faltan.length} pasos obligatorios`}</span>`;
    bReq.title = 'Ver lo que falta para crear videos';
    bReq.onclick = abrirRequisitos;
  }
}

// ---------------------------------------------------------------- lo necesario para crear videos
// Mientras falte algo obligatorio (ffmpeg, navegador, IA o voz), la web lo avisa al entrar con los pasos exactos
// para esta PC (Windows: .bat, Mac: .command). Los pasos vienen del servidor (/api/estado › requisitos).
const faltanRequisitos = () => (estado && estado.requisitos && estado.requisitos.faltan) || [];

function abrirRequisitos() {
  const viejo = $('dialog.modal-req');
  if (viejo) viejo.remove();
  const d = document.createElement('dialog');
  d.className = 'modal modal-req';
  d.setAttribute('aria-labelledby', 'req-titulo');
  document.body.append(d);

  const pintar = () => {
    const R = estado.requisitos || { faltan: [], opcionales: [] };
    const faltan = R.faltan;
    if (!faltan.length) {
      d.innerHTML = `<div class="req-cab">
          <div class="req-icono ok" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-17"/></svg></div>
          <h3 id="req-titulo">Todo listo para crear videos</h3>
          <p>Esta PC ya tiene lo necesario: ${esc(R.sistema === 'windows' ? 'Windows' : R.sistema === 'mac' ? 'Mac' : 'el equipo')} con ffmpeg, navegador, IA y voz.</p></div>
        <div class="req-pie"><button class="boton prim" type="button" data-cerrar>Empezar</button></div>`;
      $('[data-cerrar]', d).onclick = () => d.close();
      $('[data-cerrar]', d).focus();
      return;
    }
    const titulo = faltan.length === 1 ? 'Falta 1 paso para crear videos' : `Faltan ${faltan.length} pasos para crear videos`;
    const sub = R.local
      ? 'Hazlos una sola vez en esta PC. Sin ellos, la clase no se crea o sale incompleta.'
      : 'Estos pasos se hacen en la PC del estudio: avísale a quien la maneja. Sin ellos, la clase no se crea o sale incompleta.';
    d.innerHTML = `<div class="req-cab">
        <div class="req-icono" aria-hidden="true"><span>!</span></div>
        <h3 id="req-titulo">${esc(titulo)}</h3>
        <p>${esc(sub)}</p></div>
      <ol class="req-lista">${faltan.map((f, i) => `<li class="req-item">
          <span class="req-marca">${marcaIco(f.icono)}<i>${i + 1}</i></span>
          <div class="req-texto"><b>${esc(f.titulo)}</b><small>${esc(f.porque)}</small>
            <ol class="req-pasos">${f.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
            ${f.enlace || f.ajuste ? `<div class="req-acciones">
              ${f.enlace ? `<a class="boton chico" href="${esc(f.enlace.url)}" target="_blank" rel="noopener">${esc(f.enlace.texto)}${ico('externo', 14)}</a>` : ''}
              ${f.ajuste ? `<button class="boton chico lima" type="button" data-ajuste-req="${esc(f.ajuste.id)}">${esc(f.ajuste.texto)}</button>` : ''}
            </div>` : ''}
          </div></li>`).join('')}</ol>
      ${R.opcionales && R.opcionales.length ? `<p class="req-opc"><b>Opcional, cuando quieras:</b> ${R.opcionales.map(o => `<a href="#/ajustes" data-ajuste-req="${esc(o.id)}">${esc(o.titulo)}</a> (${esc(o.texto)})`).join(' · ')}.</p>` : ''}
      <div class="req-pie">
        <button class="boton" type="button" data-cerrar>Lo hago después</button>
        <button class="boton prim" type="button" data-revisar>${ico('recargar', 16)}Revisar otra vez</button>
      </div>`;
    $('[data-cerrar]', d).onclick = () => d.close();
    const bRev = $('[data-revisar]', d);
    bRev.onclick = async () => {
      bRev.disabled = true;
      bRev.innerHTML = '<span class="anillo-carga"></span>Revisando…';
      try {
        estado = await api('/api/estado?revisar=1');
        pintarLateral(location.hash.replace(/^#/, '') || '/');
        pintar();
        if (faltanRequisitos().length) aviso('Todavía falta algo: sigue los pasos de la lista.', true);
      } catch (e) {
        aviso(e.message, true);
        bRev.disabled = false;
        bRev.innerHTML = `${ico('recargar', 16)}Revisar otra vez`;
      }
    };
    d.querySelectorAll('[data-ajuste-req]').forEach(b => {
      b.onclick = e => {
        e.preventDefault();
        d.close();
        ajustePendiente = b.dataset.ajusteReq;
        if (location.hash === '#/ajustes') ir(); else location.hash = '#/ajustes';
      };
    });
    bRev.focus();
  };

  pintar();
  d.addEventListener('close', () => d.remove());
  d.showModal();
}

function mostrarLogin(irAlAcceso = false) {
  editor = null;
  clearTimeout(sondeo);
  document.body.classList.remove('con-sesion');
  desmontarWorkspace();
  document.title = 'Estudio de clases USS: clases en video con IA para docentes';
  enlazarLogin();
  if (irAlAcceso) {
    const acc = $('#acceso');
    if (acc) acc.scrollIntoView({ behavior: 'auto', block: 'start' });
    const clave = $('#clave');
    if (clave) clave.focus();
  }
}

// El título de la pestaña del navegador dice en qué página estás.
function titulo(pagina) { document.title = `${pagina} · Estudio de clases USS`; }

// ---------------------------------------------------------------- paginador común
// No pinta nada si todo cabe en una página. ir(n) recibe la página elegida.
function paginador(cont, total, porPagina, actual, ir) {
  const paginas = Math.ceil(total / porPagina);
  const boton = (n, texto, activo = false, apagado = false) => `<button type="button" class="boton chico ${activo ? 'prim' : ''}" data-ir="${n}" ${activo ? 'aria-current="page"' : ''} ${apagado ? 'disabled' : ''}>${texto}</button>`;
  cont.innerHTML = paginas < 2 ? '' : `<nav class="paginas" aria-label="Páginas">
    ${boton(actual - 1, 'Anterior', false, actual === 1)}
    ${Array.from({ length: paginas }, (_, i) => boton(i + 1, i + 1, i + 1 === actual)).join('')}
    ${boton(actual + 1, 'Siguiente', false, actual === paginas)}
  </nav>`;
  cont.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ir(+b.dataset.ir); });
}
const paginaValida = (pagina, total, porPagina) => Math.min(Math.max(1, pagina), Math.max(1, Math.ceil(total / porPagina)));

// ---------------------------------------------------------------- lista de clases
async function vistaLista() {
  editor = null;
  app.innerHTML = `<div class="vista">
    <header class="cabecera">
      <div><h1>Clases</h1><p class="muted">Videos de 2 a 3 minutos con avatar, voz y diapositivas animadas.</p></div>
      <div class="acciones">
        <label class="buscar"><span class="sr">Buscar clase</span>${ico('buscar')}<input type="search" id="buscar" placeholder="Buscar por tema o curso…"></label>
        <a class="boton prim" href="#/nueva">${ico('mas')}Nueva clase</a>
      </div>
    </header>
    <div class="cifras" id="cifras"></div>
    <div class="rejilla" id="lista">${'<div class="esqueleto"></div>'.repeat(3)}</div>
    <div id="paginas-lista"></div></div>`;
  let clases = (await api('/api/clases')).sort((a, b) => (b.editada || 0) - (a.editada || 0));
  const pintarCifras = () => {
    const minutos = clases.reduce((t, c) => t + (c.duracion || c.palabras / 2.4), 0);
    $('#cifras').innerHTML = [
      ['clases', clases.length, clases.length === 1 ? 'clase creada' : 'clases creadas'],
      ['pelicula', clases.filter(c => c.video).length, 'con video final'],
      ['reloj', mmss(minutos), 'minutos de contenido'],
    ].map(([i, n, t]) => `<div class="cifra"><span class="ico-caja">${ico(i, 20)}</span><div><b>${n}</b><span>${t}</span></div></div>`).join('');
  };
  pintarCifras();
  const POR_PAGINA = 6;
  const pintar = (filtro, pagina = 1) => {
    const f = filtro.trim().toLowerCase();
    const vis = clases.filter(c => !f || `${c.tema} ${c.curso}`.toLowerCase().includes(f));
    const actual = paginaValida(pagina, vis.length, POR_PAGINA);
    paginador($('#paginas-lista'), vis.length, POR_PAGINA, actual, n => { pintar(filtro, n); window.scrollTo(0, 0); });
    if (!clases.length) {
      $('#lista').innerHTML = `<div class="vacio" style="grid-column:1/-1"><span class="icono-grande">${ico('pelicula', 26)}</span>
        <h3>Aún no hay clases</h3><p>Escribe un tema y la IA prepara el guion y las diapositivas. Después lo revisas y creas el video.</p>
        <a class="boton prim" href="#/nueva">${ico('mas')}Crear la primera clase</a></div>`;
      return;
    }
    $('#lista').innerHTML = vis.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA).map(c => {
      const dur = c.duracion ? mmss(c.duracion) : `≈ ${mmss(c.palabras / 2.4)}`;
      return `<article class="clase-card">
        <a class="cc-enlace" href="#/clase/${c.slug}" aria-label="Abrir ${esc(c.tema)}"></a>
        ${miniatura({ titulo: c.portada && c.portada.titulo ? c.portada.titulo : c.tema, kicker: c.portada ? c.portada.kicker : c.curso, banda: c.banda, avatar: c.avatar })}
        <div class="cc-acciones">
          ${c.video ? `<a class="cc-descargar" href="/api/clases/${c.slug}/video" title="Descargar MP4" aria-label="Descargar MP4">${ico('descargar')}</a>` : ''}
          <button type="button" class="cc-borrar" data-borrar-clase="${c.slug}" title="Eliminar clase del disco" aria-label="Eliminar ${esc(c.tema)}">${ico('basura', 15)}</button>
        </div>
        <div class="cc-cuerpo">
          <div class="cc-fila"><span class="estado ${c.video ? 'ok' : ''}"><i></i>${c.video ? 'Video listo' : 'En preparación'}</span>
            <span class="cc-curso">· ${esc(c.curso || 'Sin curso')}${c.nivel ? ` · ${esc(c.nivel)}` : ''}</span></div>
          <h3>${esc(c.tema)}</h3>
          <div class="cc-datos"><span>${ico('reloj', 14)}${dur}</span><span>${ico('capas', 14)}${c.bloques} bloques</span>${c.editada ? `<span>${ico('lapiz', 14)}${hace(c.editada)}</span>` : ''}</div>
        </div></article>`;
    }).join('') || `<p class="nada">Ninguna clase coincide con «${esc(filtro)}».</p>`;
    $$('[data-borrar-clase]', $('#lista')).forEach(btn => {
      btn.onclick = async e => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.borrarClase;
        const c = clases.find(x => x.slug === slug);
        if (!c) return;
        const ok = await confirmar({
          titulo: `¿Eliminar «${c.tema}» del disco?`,
          texto: 'Se borrarán permanentemente la carpeta de la clase y sus videos generados. Esta acción no se puede deshacer.',
          boton: 'Eliminar del disco',
          peligro: true,
        });
        if (!ok) return;
        try {
          await api(`/api/clases/${slug}`, { method: 'DELETE' });
          clases = clases.filter(x => x.slug !== slug);
          pintarCifras();
          pintar($('#buscar').value, actual);
          aviso('Clase eliminada del disco');
        } catch (err) {
          aviso(err.message || 'No se pudo eliminar la clase', true);
        }
      };
    });
  };
  pintar('');
  $('#buscar').oninput = e => pintar(e.target.value);
}

// ---------------------------------------------------------------- nueva clase
function vistaNueva() {
  editor = null;
  let laminas = []; // [{ nombre, url }] ya convertidas a JPG en el navegador
  const seg = (nombre, valores, def) => `<div class="segmentado" role="radiogroup">${valores.map(v => `<label><input type="radio" name="${nombre}" value="${v}" ${v === def ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>`;
  const tipoLamina = (v, icono, opcion, titulo, detalle) => `<label class="modo"><input type="radio" name="laminas" value="${v}" ${v === 'html' ? 'checked' : ''}>
    <span class="modo-cab"><span class="modo-ico">${ico(icono, 18)}</span><span class="pildora">${opcion}</span></span>
    <span><b>${titulo}</b><small>${detalle}</small></span></label>`;
  app.innerHTML = `<div class="vista">
  <header class="cabecera"><div><nav class="migas"><a href="#/">Clases</a>${ico('der', 14)}<span>Nueva clase</span></nav>
    <h1>Nueva clase</h1><p class="muted">Completa lo esencial. Podrás corregir todo antes de crear el video.</p></div></header>
  <form id="f-nueva" class="nueva" novalidate>
    <fieldset id="fs-nueva">
      <ol class="pasos-nueva" id="pasos-nueva"></ol>
      <section class="panel" data-paso="1">
        <div class="panel-cab"><span class="paso">1</span><div><h2>¿Cómo son tus láminas?</h2><p class="muted">Se elige antes de crear la voz.</p></div></div>
        <div class="modos dos">
          ${tipoLamina('imagen', 'imagen', 'Opción 1', 'Mis láminas (imágenes)', 'Subes PNG, JPG o un PDF de PowerPoint o Canva. La IA las lee y escribe lo que dice la voz.')}
          ${tipoLamina('html', 'capas', 'Opción 2', 'Láminas HTML animadas', 'La IA crea diapositivas con animaciones a partir del tema. Se editan en la web.')}
        </div>
        <div id="zona-laminas" class="oculto">
          <label class="soltar" id="soltar-laminas" style="margin-top:14px"><input type="file" id="up-laminas" multiple accept="image/png,image/jpeg,image/webp,application/pdf,.pdf">
            <span class="modo-ico">${ico('subir', 17)}</span><span><b>Subir láminas</b><small>Arrastra aquí o elige · PNG, JPG o PDF · se ordenan por nombre (1, 2, 3…)</small></span></label>
          <div class="laminas-cab"><span id="laminas-estado" class="ayuda"></span><button type="button" class="boton chico oculto" id="b-quitar-laminas">${ico('basura', 14)}Quitar todas</button></div>
          <div class="laminas-rejilla" id="laminas-rejilla"></div>
        </div>
      </section>
      <section class="panel" data-paso="2">
        <div class="panel-cab"><span class="paso">2</span><div><h2>¿Quién escribe el guion?</h2><p class="muted">Siempre podrás editarlo después.</p></div></div>
        <div class="modos" id="modos"></div>
      </section>
      <section class="panel" data-paso="3">
        <div class="panel-cab"><span class="paso">3</span><div><h2>La clase</h2><p class="muted" id="d-clase">Con IA basta con el tema.</p></div></div>
        <label for="n-tema">Tema <span class="req" id="req-tema">obligatorio</span></label>
        <input type="text" id="n-tema" name="tema" class="grande" required placeholder="Ej.: Flexbox: alinear y distribuir elementos" autocomplete="off">
        <div class="campos2" style="margin-top:4px">
          <div><span class="etiqueta">Nivel</span>${seg('nivel', ['Básico', 'Intermedio', 'Avanzado'], 'Básico')}</div>
          <div id="c-duracion"><span class="etiqueta">Duración</span>${seg('duracion', ['2:00', '2:30', '3:00'], '2:30')}</div>
        </div>
        <details class="plegable" id="guiar-ia">
          <summary>${ico('chispas')}Guiar a la IA <span class="muted">· opcional</span>${ico('abajo')}</summary>
          <div>
            <p class="ayuda" id="ayuda-ia" style="margin:4px 0 4px">Si lo dejas vacío, la IA decide el objetivo, las ideas clave, el ejemplo y el reto.</p>
            <label for="n-obj">Objetivo de aprendizaje</label><input type="text" id="n-obj" name="objetivo" placeholder="Al terminar, el estudiante podrá…">
            <label for="n-pun">Puntos que debe cubrir</label><textarea id="n-pun" name="puntos" rows="3" placeholder="Uno por línea"></textarea>
            <div class="campos2"><div><label for="n-eje">Ejemplo o código a mostrar</label><input type="text" id="n-eje" name="ejemplo"></div>
              <div><label for="n-ret">Reto o tarea final</label><input type="text" id="n-ret" name="reto"></div></div>
          </div>
        </details>
        <details class="plegable">
          <summary>${ico('bot')}Curso, módulo y avatar <span class="muted" id="resumen-avatar"></span>${ico('abajo')}</summary>
          <div>
            <div class="campos2">
              <div><label for="n-cur">Curso</label><input type="text" id="n-cur" name="curso" placeholder="Ej. Herramientas Digitales"></div>
              <div><label for="n-mod">Módulo <span class="ayuda">carpeta en Google Drive</span></label><input type="text" id="n-mod" name="modulo" placeholder="Ej.: Módulo 1 · HTML"></div>
              <div><label for="n-ava">Nombre del avatar</label><input type="text" id="n-ava" name="avatar" value="Docente USS"></div>
              <div><label for="n-rol">Rol del avatar</label><input type="text" id="n-rol" name="rol_avatar" value="Centro de Informática USS"></div>
              <div><label for="n-doc">Docente que revisa</label><input type="text" id="n-doc" name="docente" placeholder="Opcional"></div>
            </div>
          </div>
        </details>
      </section>
      <section class="panel" id="p-guion" data-paso="4">
        <div class="panel-cab"><span class="paso">4</span><div><h2 id="t-guion">Guion</h2><p class="muted" id="d-guion"></p></div></div>
        <textarea name="guion" rows="8" aria-labelledby="t-guion" placeholder="¡Hola! Bienvenido a esta clase del Centro de Informática de la USS…&#10;&#10;Segundo bloque…&#10;&#10;Tercer bloque…"></textarea>
        <div class="medidor"><div class="medidor-barra"><i id="medidor"></i></div><span id="cuenta-guion"></span></div>
      </section>
      <div class="nav-pasos">
        <button type="button" class="boton" id="paso-atras">Atrás</button>
        <button type="button" class="boton prim" id="paso-sigue">Siguiente</button>
      </div>
    </fieldset>
    <aside class="nueva-lado"><div class="panel" id="lado-nueva"></div></aside>
  </form></div>`;
  const f = $('#f-nueva');
  const conImagenes = () => f.laminas.value === 'imagen';
  const parrafos = t => String(t || '').split(/\n\s*\n/).filter(x => x.trim()).length;

  // Un paso a la vez: el paso 4 solo existe cuando hay guion que escribir.
  const NOMBRES_PASO = { 1: 'Láminas', 2: 'Guion', 3: 'La clase', 4: 'Texto' };
  let paso = 1;
  const visibles = () => [1, 2, 3, ...($('#p-guion').classList.contains('oculto') ? [] : [4])];
  const irPaso = n => {
    const lista = visibles();
    paso = lista.includes(n) ? n : lista[lista.length - 1];
    f.querySelectorAll('[data-paso]').forEach(x => x.classList.toggle('fuera-de-paso', +x.dataset.paso !== paso));
    $('#pasos-nueva').innerHTML = lista.map(k => `<li><button type="button" class="${k === paso ? 'activo' : ''}" data-paso-ir="${k}" ${k === paso ? 'aria-current="step"' : ''}><b>${k}</b>${NOMBRES_PASO[k]}</button></li>`).join('');
    $('#pasos-nueva').querySelectorAll('[data-paso-ir]').forEach(b => { b.onclick = () => { if (+b.dataset.pasoIr < paso || pasoListo()) irPaso(+b.dataset.pasoIr); }; });
    $('#paso-atras').classList.toggle('oculto', paso === lista[0]);
    $('#paso-sigue').classList.toggle('oculto', paso === lista[lista.length - 1]);
  };
  const pasoListo = () => {
    const img = conImagenes();
    if (paso === 1 && img && !laminas.length) { aviso('Sube tus láminas (PNG, JPG o PDF)', true); return false; }
    if (paso === 3 && (!img || f.modo.value === 'manual') && !f.tema.value.trim()) { aviso('Escribe el tema de la clase', true); $('#n-tema').focus(); return false; }
    return true;
  };
  $('#paso-sigue').onclick = () => { if (pasoListo()) irPaso(paso + 1); };
  $('#paso-atras').onclick = () => irPaso(paso - 1);
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('#paso-sigue').click(); }
  });

  // quien escribe: cambia segun el tipo de lamina (con imagenes la IA tiene que poder leerlas)
  const pintarModos = () => {
    const img = conImagenes();
    const antes = f.modo ? f.modo.value : '';
    const lista = img ? [
      ['manual', 'texto', 'Escribo la voz', 'Un párrafo por lámina, en el mismo orden.', 'Gratis', true],
      ['gratis', 'chispas', 'IA gratis lee las láminas', estado.ia.vision ? `Mira cada lámina y escribe la voz (${estado.ia.modeloVision}).` : 'Configura «IA que lee láminas» en Ajustes.', 'Gratis', estado.ia.vision],
      ['claude', 'rayo', 'Claude lee las láminas', estado.ia.claude ? 'La mejor redacción. Unos centavos por clase.' : 'Necesita una API key de Claude.', 'De pago', estado.ia.claude],
    ] : [
      ['manual', 'texto', 'Pego mi guion', 'Escribes o pegas el texto y eliges las diapositivas.', 'Gratis', true],
      ['gratis', 'chispas', 'IA gratis', estado.ia.gratis ? 'Un modelo abierto escribe guion y diapositivas.' : 'Necesita una API key gratuita.', 'Gratis', estado.ia.gratis],
      ['claude', 'rayo', 'Claude', estado.ia.claude ? 'La mejor calidad de redacción y exactitud.' : 'Necesita una API key de Claude.', 'De pago', estado.ia.claude],
    ];
    const disponible = v => (lista.find(x => x[0] === v) || [])[5];
    const elegido = disponible(antes) ? antes : disponible('gratis') ? 'gratis' : 'manual';
    $('#modos').innerHTML = lista.map(([v, i, t, d, insignia, ok]) => `
      <label class="modo ${ok ? '' : 'apagado'}">
        <input type="radio" name="modo" value="${v}" ${v === elegido ? 'checked' : ''} ${ok ? '' : 'disabled'}>
        <span class="modo-cab"><span class="modo-ico">${ico(i, 18)}</span><span class="pildora ${insignia === 'Gratis' ? 'lima' : ''}">${insignia}</span></span>
        <span><b>${t}</b><small>${d}</small></span>
        ${ok ? '' : '<a href="#/ajustes">Configurar en Ajustes →</a>'}
      </label>`).join('');
  };

  const pintarLaminas = () => {
    $('#laminas-rejilla').innerHTML = laminas.map((l, i) => `<figure><img src="${l.url}" alt=""><figcaption><b>${dos(i + 1)}</b>${esc(l.nombre)}</figcaption></figure>`).join('');
    $('#laminas-estado').textContent = laminas.length ? `${laminas.length} lámina${laminas.length === 1 ? '' : 's'} · cada una será un bloque del video` : 'Aún no subes láminas.';
    $('#b-quitar-laminas').classList.toggle('oculto', !laminas.length);
    actualizar();
  };
  const agregarLaminas = async archivos => {
    if (!archivos || !archivos.length) return;
    const caja = $('#laminas-estado');
    try {
      const nuevas = await aLaminas(archivos, txt => { caja.textContent = `Preparando ${txt}…`; });
      if (!nuevas.length) { aviso('Sube imágenes PNG o JPG, o un PDF', true); return pintarLaminas(); }
      laminas = [...laminas, ...nuevas].slice(0, 40);
      if (laminas.length === 40) aviso('Máximo 40 láminas por clase');
    } catch (e) { aviso(`No pude leer el archivo: ${e.message}`, true); }
    pintarLaminas();
  };
  $('#up-laminas').onchange = e => { agregarLaminas(e.target.files); e.target.value = ''; };
  const zona = $('#soltar-laminas');
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('encima'); };
  zona.ondragleave = () => zona.classList.remove('encima');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('encima'); agregarLaminas(e.dataTransfer.files); };
  $('#b-quitar-laminas').onclick = () => { laminas = []; pintarLaminas(); };

  // el resumen se dibuja una sola vez y luego solo cambian sus textos (si se redibujara el boton,
  // el clic en «Crear» se perderia al salir del guion, porque el cambio redibuja antes del clic)
  const lado = () => {
    $('#lado-nueva').innerHTML = `<h3>Resumen</h3>
      <dl class="resumen-lista">
        <div><dt>Láminas</dt><dd id="r-laminas"></dd></div>
        <div><dt>Guion</dt><dd id="r-modo"></dd></div>
        <div><dt id="r-dur-t">Duración</dt><dd id="r-dur"></dd></div>
        <div><dt>Tiempo de creación</dt><dd id="r-tiempo"></dd></div>
      </dl>
      <button class="boton prim ancho grande" id="b-crear"></button>
      <div class="nota-lima">${ico('info')}<span id="r-nota"></span></div>`;
  };
  const resumen = () => {
    const modo = f.modo.value;
    const img = conImagenes();
    const manual = modo === 'manual';
    const n = laminas.length;
    $('#r-laminas').textContent = img ? `${n} imagen${n === 1 ? '' : 'es'}` : 'HTML animadas';
    $('#r-modo').textContent = manual ? 'Tu texto' : modo === 'gratis' ? 'IA gratis' : 'Claude';
    $('#r-dur-t').textContent = img ? 'Duración' : 'Duración · palabras';
    $('#r-dur').textContent = img ? (n ? `≈ ${mmss(n * 17)} (≈ 17 s por lámina)` : '—') : `${f.duracion.value} min · ≈ ${OBJETIVO_PALABRAS[f.duracion.value]}`;
    $('#r-tiempo').textContent = manual ? 'Al instante' : img ? `≈ ${Math.max(1, Math.ceil(n * 0.5))}–${Math.max(2, n)} min` : '1 a 3 min';
    const etiqueta = manual ? 'Crear clase' : img ? 'Crear clase: la IA lee las láminas' : 'Crear clase con IA';
    if ($('#b-crear').dataset.etiqueta !== etiqueta) {
      $('#b-crear').dataset.etiqueta = etiqueta;
      $('#b-crear').innerHTML = `${ico(manual ? 'check' : 'chispas')}${etiqueta}`;
    }
    $('#r-nota').textContent = img
      ? (manual ? 'Escribe un párrafo por lámina. Cada lámina se ve mientras la voz dice su párrafo.'
        : 'La IA mira cada lámina y escribe lo que dice la voz. Después lo revisas antes de crear el video.')
      : manual ? 'Separa los bloques con una línea en blanco. Luego eliges una diapositiva para cada bloque.'
        : 'La IA escribe el guion y las diapositivas. Después revisas el texto antes de crear el video.';
  };
  const actualizar = () => {
    const modo = f.modo.value;
    const img = conImagenes();
    const manual = modo === 'manual';
    const obj = OBJETIVO_PALABRAS[f.duracion.value];
    $('#zona-laminas').classList.toggle('oculto', !img);
    $('#c-duracion').classList.toggle('oculto', img);
    $('#guiar-ia').classList.toggle('oculto', manual || img);
    $('#p-guion').classList.toggle('oculto', img && !manual);
    if ($('#pasos-nueva').childElementCount !== visibles().length) irPaso(paso);
    $('#req-tema').textContent = img && !manual ? 'opcional: la IA lo lee de la primera lámina' : 'obligatorio';
    $('#d-clase').textContent = img ? 'El tema es el título de la clase.' : 'Con IA basta con el tema.';
    $('#t-guion').textContent = img ? 'Lo que dice la voz' : manual ? 'Guion' : 'Guion · opcional';
    $('#d-guion').textContent = img ? 'Un párrafo por lámina, en el mismo orden, separados por una línea en blanco.'
      : manual ? 'Un párrafo por bloque, separados por una línea en blanco.' : 'Si ya tienes tu guion, pégalo: la IA solo hará las diapositivas.';
    $('#resumen-avatar').textContent = `· ${f.curso.value || 'Sin curso'}${f.modulo.value ? ` · ${f.modulo.value}` : ''} · ${f.avatar.value || 'SIPANCITOBOT'}`;
    const m = $('#medidor');
    if (img) {
      const p = parrafos(f.guion.value);
      m.style.width = `${laminas.length ? Math.min(100, (p / laminas.length) * 100) : 0}%`;
      m.className = laminas.length && p === laminas.length ? 'bien' : p > laminas.length ? 'largo' : '';
      $('#cuenta-guion').textContent = `${p} párrafo${p === 1 ? '' : 's'} / ${laminas.length} lámina${laminas.length === 1 ? '' : 's'}`;
    } else {
      const n = palabras(f.guion.value);
      m.style.width = `${Math.min(100, (n / obj) * 100)}%`;
      m.className = n > obj * 1.15 ? 'largo' : n >= obj * 0.85 ? 'bien' : '';
      $('#cuenta-guion').textContent = n ? `${n} / ${obj} palabras · ≈ ${mmss(n / 2.4)}` : `Sugerido: ≈ ${obj} palabras`;
    }
    resumen();
  };
  f.addEventListener('input', actualizar);
  f.addEventListener('change', e => { if (e.target.name === 'laminas') pintarModos(); actualizar(); });
  pintarModos();
  lado();
  pintarLaminas();
  irPaso(1);
  f.onsubmit = async e => {
    e.preventDefault();
    const ficha = Object.fromEntries(new FormData(f));
    const { modo, guion } = ficha;
    const img = ficha.laminas === 'imagen';
    delete ficha.modo; delete ficha.guion; delete ficha.laminas;
    if (img && !laminas.length) { aviso('Sube tus láminas (PNG, JPG o PDF)', true); irPaso(1); return; }
    if ((!img || modo === 'manual') && !String(ficha.tema || '').trim()) { aviso('Escribe el tema de la clase', true); irPaso(3); $('#n-tema').focus(); return; }
    if (img && modo === 'manual' && parrafos(guion) !== laminas.length) { aviso(`Escribe un párrafo por lámina: tienes ${parrafos(guion)} párrafos y ${laminas.length} láminas`, true); irPaso(4); f.guion.focus(); return; }
    if (!img && modo === 'manual' && !palabras(guion)) { aviso('Pega el guion: un párrafo por bloque', true); irPaso(4); f.guion.focus(); return; }
    $('#fs-nueva').disabled = true;
    const inicio = Date.now();
    $('#lado-nueva').innerHTML = modo === 'manual' ? '<div class="generando"><div class="orbita"></div><h3>Creando la clase…</h3></div>'
      : img ? `<div class="generando"><div class="orbita"></div><h3>La IA está mirando tus láminas</h3>
        <p>Lee una lámina a la vez y escribe lo que dice la voz. Con la IA gratis, unos 20 a 40 segundos por lámina.</p>
        <div class="cronometro" id="crono">0:00</div>
        <ol class="pasos-ia"><li><b>1</b>Lo que dice la voz en cada lámina</li><li><b>2</b>Agenda y pronunciación</li><li><b>3</b>Se abre el editor para que revises</li></ol>
        <p class="ayuda" style="margin-top:14px">No cierres esta pestaña.</p></div>`
        : `<div class="generando"><div class="orbita"></div><h3>La IA está escribiendo tu clase</h3>
        <p>Trabaja por partes y completa lo que falte. Suele tardar de 1 a 3 minutos.</p>
        <div class="cronometro" id="crono">0:00</div>
        <ol class="pasos-ia"><li><b>1</b>Guion, agenda y pronunciación</li><li><b>2</b>Una diapositiva por bloque</li><li><b>3</b>Se abre el editor para que revises</li></ol>
        <p class="ayuda" style="margin-top:14px">No cierres esta pestaña.</p></div>`;
    const reloj = setInterval(() => { const c = $('#crono'); if (c) c.textContent = mmss((Date.now() - inicio) / 1000); else clearInterval(reloj); }, 500);
    try {
      const cuerpo = { ficha, modo, guion };
      if (img) cuerpo.laminas = laminas.map(l => l.url);
      const r = await api('/api/clases', { method: 'POST', body: JSON.stringify(cuerpo) });
      clearInterval(reloj);
      location.hash = `#/clase/${r.slug}`;
      setTimeout(() => aviso(r.aviso || 'Clase creada: revisa el guion y las diapositivas', !!r.aviso), 600);
    } catch (err) {
      clearInterval(reloj);
      aviso(err.message, true);
      $('#fs-nueva').disabled = false;
      lado();
      resumen();
    }
  };
}

// ---------------------------------------------------------------- editor de video
// Se trabaja como en un editor de video: el reproductor muestra el video real (el marco, el avatar, la agenda y las
// diapositivas animadas de motor/, dentro de escena.html), la línea de tiempo tiene una pista por capa
// (diapositivas, voz, agenda y avatar) y a la derecha van las propiedades del bloque elegido.
// Un bloque es lo que dice la voz más su diapositiva; el que no tiene diapositiva deja la anterior en pantalla.
const PALABRAS_POR_SEG = 2.4;
const PAUSA_BLOQUE = 0.45;
const INICIO_VOZ = 0.8;
const PANELES = [
  ['plantillas', 'capas', 'Plantillas', 'Plantillas de diapositiva'],
  ['diseno', 'paleta', 'Diseño', 'Diseño de la clase'],
  ['guion', 'texto', 'Guion', 'Guion completo'],
  ['voz', 'mic', 'Voz', 'Voz y audio'],
  ['avatar', 'usuario', 'Avatar', 'Avatar y cámara'],
  ['imagenes', 'imagen', 'Medios', 'Imágenes y avatar animado'],
  ['agenda', 'lista', 'Agenda', 'Agenda y pronunciación'],
  ['datos', 'lapiz', 'Datos', 'Datos de la clase'],
];
const PANEL_EXPORTAR = ['exportar', 'pelicula', 'Exportar', 'Exportar el video'];

async function vistaEditor(slug) {
  const d = await api(`/api/clases/${slug}`);
  const antes = editor && editor.slug === slug ? editor : null;
  if (antes && antes.reproduciendo) pausar();
  editor = {
    slug, ...d, sucio: false, esperoVista: false,
    pestana: antes ? antes.pestana : innerWidth >= 1280 ? 'plantillas' : '',
    sel: antes ? antes.sel : 0, t: antes ? antes.t : 0, zoom: antes ? antes.zoom : 1, silencio: antes ? antes.silencio : false,
    editarEnPantalla: antes ? antes.editarEnPantalla : true, ctxEscena: null, abrirTrasArmar: null,
    voz: null, real: false, reproduciendo: false, deshacer: [], rehacer: [],
  };
  titulo(d.clase.tema || 'Editor');
  prepararItems();
  await cargarMotor().catch(() => { });
  if (!editor || editor.slug !== slug) return;
  fotoGuardada();
  recalcular();
  pintarEditor();
  // al abrir, la portada ya se ve (en el segundo 0 la primera diapositiva todavía está entrando)
  if (!antes && editor.items.length) irAlInicio(0);
  cargarVoz();
  actualizarTrabajos();
}

function prepararItems() {
  const c = editor.clase;
  const diapos = c.diapositivas || [];
  editor.plantillas = diapos.length > 0 || !editor.codigo;
  editor.laminas = diapos.some(d => d.tipo === 'imagen');
  editor.version = editor.version || Date.now(); // cambia al reemplazar una lamina (para no ver la imagen vieja)
  editor.items = (c.bloques || []).map(b => ({ id: b.id, texto: b.texto, diapo: diapos.find(x => x.bloque === b.id) || null }));
  editor.agenda = (c.agenda || []).map(a => ({ ...a }));
  editor.pron = Object.entries(c.pronunciacion || {}).map(([escrito, dice]) => ({ escrito, dice }));
  editor.sel = Math.max(0, Math.min(editor.sel || 0, editor.items.length - 1));
}

// ----- historial: cada cambio guarda cómo estaba la clase antes (las teclas seguidas cuentan como un solo cambio)
// (la clase entera: así también se deshacen los datos, el diseño y la voz elegida)
function foto() {
  return JSON.stringify({ items: editor.items, agenda: editor.agenda, pron: editor.pron, clase: editor.clase });
}
// marca lo guardado: si deshaces hasta ahí, vuelve a decir «Guardado»
function fotoGuardada() { editor.estadoActual = editor.guardada = foto(); }
function registrarHistoria(corte) {
  const ahora = foto();
  if (ahora === editor.estadoActual) return;
  const t = Date.now();
  if (corte || !editor.ultimaFoto || t - editor.ultimaFoto > 1200) {
    editor.deshacer.push(editor.estadoActual);
    if (editor.deshacer.length > 80) editor.deshacer.shift();
    editor.rehacer = [];
  }
  editor.ultimaFoto = corte ? 0 : t;
  editor.estadoActual = ahora;
  editor.sucio = ahora !== editor.guardada;
  pintarHistoria();
}
function restaurar(s) {
  const o = JSON.parse(s);
  editor.items = o.items;
  editor.agenda = o.agenda;
  editor.pron = o.pron;
  editor.clase = o.clase;
  editor.sel = Math.max(0, Math.min(editor.sel, editor.items.length - 1));
  editor.estadoActual = s;
  editor.ultimaFoto = 0;
  editor.sucio = s !== editor.guardada;
  pintarTodo();
}
function deshacer() {
  if (!editor.deshacer.length) return;
  editor.rehacer.push(editor.estadoActual);
  restaurar(editor.deshacer.pop());
  aviso('Cambio deshecho');
}
function rehacer() {
  if (!editor.rehacer.length) return;
  editor.deshacer.push(editor.estadoActual);
  restaurar(editor.rehacer.pop());
  aviso('Cambio rehecho');
}
function pintarHistoria() {
  if ($('#b-deshacer')) $('#b-deshacer').disabled = !editor.deshacer.length;
  if ($('#b-rehacer')) $('#b-rehacer').disabled = !editor.rehacer.length;
}

// Cualquier cambio pasa por aquí: historial, tiempos, línea de tiempo y vista del video.
function sucio({ corte = false } = {}) {
  editor.sucio = true;
  registrarHistoria(corte);
  fichaVoz();
  recalcular();
  estimar();
  posicionar();
  pintarReloj();
  pintarPistaAgenda();
  pintarEstadoVoz();
  programarEscena();
}
function estimar() {
  const n = editor.items.reduce((t, it) => t + palabras(it.texto), 0);
  const seg = editor.tiempos ? editor.tiempos.total : n / PALABRAS_POR_SEG;
  const obj = editor.clase.duracion_objetivo || 150;
  const e = $('#estimado');
  if (e) {
    // con laminas propias la duracion la marcan las laminas: no hay objetivo que cumplir
    const fuera = !editor.laminas && Math.abs(seg - obj) / obj > 0.2;
    e.innerHTML = `<span>${ico('capas', 13)}${editor.items.length} bloques</span><span>${ico('texto', 13)}${n} palabras</span>
      <span class="${fuera ? 'fuera' : ''}" title="${editor.laminas ? '' : `Objetivo: ${mmss(obj)}`}">${ico('reloj', 13)}${editor.real ? '' : '≈ '}${mmss(seg)}</span>`;
  }
  const g = $('#guardado');
  if (g) g.innerHTML = editor.sucio ? '<i class="punto ambar"></i>Sin guardar' : `${ico('check', 14)}Guardado`;
}

// ----- tiempos: los de la voz real si está al día con el texto; si no, se estiman (2,4 palabras por segundo)
function vozAlDia() {
  const v = editor.voz;
  if (!v) return false;
  const b = v.tiempos.bloques;
  if (Object.keys(b).length !== editor.items.length) return false;
  return editor.items.every((it, i) => b[it.id] && v.textos[it.id] === it.texto && (i === 0 || b[it.id].inicio > b[editor.items[i - 1].id].inicio));
}
function recalcular() {
  const real = vozAlDia();
  let tiempos;
  if (real) tiempos = editor.voz.tiempos;
  else {
    let t = INICIO_VOZ;
    const bloques = {};
    for (const it of editor.items) {
      const dura = Math.max(1.5, palabras(it.texto) / PALABRAS_POR_SEG);
      bloques[it.id] = { inicio: t, fin: t + dura };
      t += dura + PAUSA_BLOQUE;
    }
    tiempos = { total: Math.max(3, t - PAUSA_BLOQUE + 2), bloques };
  }
  editor.real = real;
  editor.tiempos = tiempos;
  editor.ts = editor.items.map(it => [tiempos.bloques[it.id].inicio, tiempos.bloques[it.id].fin]);
  if (editor.t > tiempos.total) editor.t = tiempos.total;
}
// bloque que está en pantalla en el segundo t (desde que empieza hasta que empieza el siguiente)
function bloqueEn(t) {
  let k = 0;
  editor.ts.forEach(([a], i) => { if (t + 0.001 >= a) k = i; });
  return k;
}
// movimiento de la boca del robot cuando no hay voz real: habla durante cada bloque
function bocaActual() {
  if (editor.real && editor.voz.boca) return editor.voz.boca;
  const fps = 30;
  const n = Math.ceil(editor.tiempos.total * fps) + 1;
  const valores = new Array(n).fill(0);
  editor.ts.forEach(([a, z]) => {
    for (let k = Math.floor(a * fps); k < Math.min(n, z * fps); k++) valores[k] = 0.3 + 0.45 * Math.abs(Math.sin(k * 0.55)) * Math.abs(Math.sin(k * 0.13 + 1));
  });
  return { fps, valores };
}

// La voz de la última vista previa (salida/): tiempos, boca y audio. Su onda se dibuja en la pista de voz.
async function cargarVoz() {
  const slug = editor.slug;
  const base = `/clases/${slug}/salida`;
  let voz = null;
  try {
    const r = await fetch(`${base}/tiempos.json`, { cache: 'no-store' });
    if (r.ok) {
      const tiempos = await r.json();
      const [boca, audioBuf] = await Promise.all([
        fetch(`${base}/boca.json`, { cache: 'no-store' }).then(x => (x.ok ? x.json() : null)).catch(() => null),
        fetch(`${base}/voz-completa.mp3`, { cache: 'no-store' }).then(x => (x.ok ? x.arrayBuffer() : null)).catch(() => null),
      ]);
      if (audioBuf) {
        // los textos con que se hizo la voz: los guarda el motor; las voces de antes usan el texto guardado de la clase
        const textos = tiempos.textos || Object.fromEntries((editor.clase.bloques || []).map(b => [b.id, b.texto]));
        const audio = new Audio(URL.createObjectURL(new Blob([audioBuf], { type: 'audio/mpeg' })));
        audio.preload = 'auto';
        voz = { tiempos: { total: tiempos.total, bloques: tiempos.bloques, camara: tiempos.camara }, boca, textos, audio, proveedor: tiempos.proveedor || '', picos: null, buf: audioBuf };
      }
    }
  } catch { /* sin voz todavia */ }
  if (!editor || editor.slug !== slug) return;
  if (editor.reproduciendo) pausar();
  if (editor.voz && editor.voz.audio) { editor.voz.audio.pause(); URL.revokeObjectURL(editor.voz.audio.src); }
  editor.voz = voz;
  if (voz) voz.audio.muted = editor.silencio;
  recalcular();
  estimar();
  posicionar();
  pintarEstadoVoz();
  actualizarClip(editor.sel);
  irA(editor.t);
  if (editor.pestana === 'voz') pintarPestana();
  programarEscena(0);
  if (voz) calcularOnda(voz);
}
async function calcularOnda(voz) {
  try {
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const audio = await ctx.decodeAudioData(voz.buf.slice(0));
    const datos = audio.getChannelData(0);
    const porSeg = 100;
    const paso = Math.max(1, Math.floor(audio.sampleRate / porSeg));
    const picos = new Float32Array(Math.ceil(datos.length / paso));
    let max = 0;
    for (let i = 0; i < picos.length; i++) {
      let m = 0;
      for (let j = i * paso, z = Math.min(datos.length, j + paso); j < z; j++) { const v = datos[j] < 0 ? -datos[j] : datos[j]; if (v > m) m = v; }
      picos[i] = m;
      if (m > max) max = m;
    }
    if (max) for (let i = 0; i < picos.length; i++) picos[i] /= max;
    voz.picos = picos;
    voz.porSeg = porSeg;
    voz.buf = null;
    if (editor && editor.voz === voz) dibujarOndas();
  } catch { /* sin onda: la pista igual funciona */ }
}

// ----- la clase como quedaría si se guardara ahora (para la vista del video)
function claseActual() {
  const c = editor.clase;
  return {
    ...c,
    bloques: editor.items.map(it => ({ id: it.id, texto: it.texto })),
    diapositivas: editor.plantillas ? editor.items.map(it => (it.diapo && it.diapo.tipo ? { ...it.diapo, bloque: it.id } : null)).filter(Boolean) : [],
    agenda: editor.agenda.filter(a => a.titulo.trim()).map(a => ({ titulo: a.titulo.trim(), desde: a.desde })),
  };
}
function urlCamara() {
  const arch = editor.archivos || [];
  const cam = arch.find(a => /^camara\./.test(a.nombre)) || arch.find(a => /^avatar\./.test(a.nombre));
  return cam ? `/clases/${editor.slug}/${encodeURIComponent(cam.nombre)}` : '';
}
function escenaWin() {
  const f = $('#escena');
  return f && f.contentWindow && f.contentWindow.__armar ? f.contentWindow : null;
}
let temporizadorEscena = null;
function programarEscena(ms = 260) {
  clearTimeout(temporizadorEscena);
  temporizadorEscena = setTimeout(armarEscena, ms);
}
async function armarEscena() {
  const w = escenaWin();
  if (!editor || !w) return;
  await w.__armar({
    clase: claseActual(), tiempos: editor.tiempos, boca: bocaActual(), logo: estado.logo ? '/marca/logo.png' : '',
    base: `/clases/${editor.slug}`, version: editor.version, avatar: urlCamara(), codigo: !editor.plantillas,
    editarEnPantalla: !!editor.editarEnPantalla,
  });
  if (!editor || escenaWin() !== w) return;
  w.__ir(editor.t);
  const carga = $('#escena-carga');
  if (carga) carga.remove();
  if (editor.abrirTrasArmar) {
    const ped = editor.abrirTrasArmar;
    editor.abrirTrasArmar = null;
    requestAnimationFrame(() => {
      const wn = escenaWin();
      if (!wn) return;
      if (ped.efecto != null && wn.__seleccionarEfecto) wn.__seleccionarEfecto(ped.efecto);
      else if (ped.campo && wn.__abrirEditable) wn.__abrirEditable(ped.ambito, ped.bloqueId, ped.campo, ped.idx ?? -1);
    });
  }
}

// ----- la pantalla del editor
function pintarEditor() {
  const c = editor.clase;
  const boton = ([id, icono, nombre]) => `<button class="riel-boton" data-panel="${id}" aria-controls="ed-panel">${ico(icono, 20)}<span>${nombre}</span></button>`;
  app.innerHTML = `
  <div class="ed2">
    <header class="ed2-barra">
      <a class="icono-boton ed2-volver" href="#/" aria-label="Volver a Clases" title="Volver a Clases" data-tip="Volver a Clases" data-tip-pos="abajo-izq">${ico('izq', 20)}</a>
      <div class="ed2-titulo">
        <h1 title="${esc(c.tema)}">${esc(c.tema)}</h1>
        <div class="ed-meta" id="estimado"></div>
      </div>
      <div class="ed2-acciones">
        <span class="ed2-trabajo" id="trabajo-mini" hidden></span>
        <span class="guardado" id="guardado"></span>
        <div class="ed2-grupo">
          <button class="icono-boton" id="b-deshacer" aria-label="Deshacer (Ctrl+Z)" title="Deshacer (Ctrl+Z)" data-tip="Deshacer · Ctrl+Z" data-tip-pos="abajo">${ico('deshacer', 18)}</button>
          <button class="icono-boton" id="b-rehacer" aria-label="Rehacer (Ctrl+Shift+Z)" title="Rehacer (Ctrl+Shift+Z)" data-tip="Rehacer · Ctrl+Shift+Z" data-tip-pos="abajo">${ico('rehacer', 18)}</button>
        </div>
        <button class="boton" id="b-guardar" aria-label="Guardar (Ctrl+S)" title="Guardar (Ctrl+S)" data-tip="Guardar · Ctrl+S" data-tip-pos="abajo">${ico('guardar')}<span class="ed2-txt-btn">Guardar</span></button>
        <button class="boton prim" id="b-exportar">${ico('subir')}Exportar</button>
      </div>
    </header>
    <div class="ed2-velo" id="ed-velo" aria-hidden="true"></div>
    <nav class="ed2-riel" aria-label="Herramientas del editor">
      ${PANELES.map(boton).join('')}
      <span class="riel-espacio"></span>
      ${boton(PANEL_EXPORTAR)}
    </nav>
    <aside class="ed2-panel" id="ed-panel" aria-labelledby="panel-titulo" hidden>
      <header class="ed2-panel-cab"><h2 id="panel-titulo"></h2>
        <button class="icono-boton" id="panel-cerrar" aria-label="Cerrar panel (Esc)" title="Cerrar (Esc)" data-tip="Cerrar · Esc" data-tip-pos="abajo-der">${ico('x', 18)}</button></header>
      <div class="ed2-panel-cuerpo" id="contenido"></div>
    </aside>
    <section class="ed2-escenario" aria-label="Vista previa del video">
      <div class="ed2-marco" id="marco">
        <div class="ed2-pantalla">
          <iframe id="escena" src="escena.html" title="Vista previa del video"></iframe>
          <div class="ed2-carga" id="escena-carga" role="status"><span class="ed2-carga-pill"><span class="anillo-carga"></span>Preparando la vista del video…</span></div>
          <div class="ed2-voz-carga" id="voz-carga" role="status" aria-live="polite" hidden></div>
        </div>
      </div>
      <div class="ed-ctx" id="ed-ctx" role="toolbar" aria-label="Edición en pantalla" hidden></div>
      <div class="ed-ico-pop" id="ed-ico-pop" role="dialog" aria-label="Elegir ícono" hidden></div>
      <input type="file" id="ed-lamina-file" accept="image/png,image/jpeg,image/webp" hidden>
      <p class="ed2-subtitulo" id="subtitulo"></p>
      <div class="ed2-controles">
        <div class="ed2-voz" id="voz-estado"></div>
        <div class="ed2-transporte">
          <button class="tr-boton" id="b-ant" aria-label="Bloque anterior (↑)" title="Bloque anterior (↑)" data-tip="Bloque anterior · ↑">${ico('previo', 18)}</button>
          <button class="tr-boton" id="b-atras" aria-label="Retroceder 5 segundos (Shift+←)" title="Retroceder 5 s (Shift+←)" data-tip="Retroceder 5 s · Shift+←">${ico('atras5', 18)}</button>
          <button class="tr-boton tr-play" id="b-play" aria-label="Reproducir (Espacio)" title="Reproducir (Espacio)" data-tip="Reproducir · Espacio">${ico('play', 20)}</button>
          <button class="tr-boton" id="b-adelante" aria-label="Adelantar 5 segundos (Shift+→)" title="Adelantar 5 s (Shift+→)" data-tip="Adelantar 5 s · Shift+→">${ico('adelante5', 18)}</button>
          <button class="tr-boton" id="b-sig" aria-label="Bloque siguiente (↓)" title="Bloque siguiente (↓)" data-tip="Bloque siguiente · ↓">${ico('siguiente', 18)}</button>
        </div>
        <div class="ed2-ver">
          <span class="ed2-reloj" id="reloj"></span>
          <button class="tr-boton tr-modo" id="b-editar-vivo" aria-label="Editar en pantalla (E)" title="Editar en pantalla (E)" data-tip="Editar en pantalla · E" aria-pressed="${editor.editarEnPantalla}">${ico('lapiz', 15)}<span>Editar</span></button>
          <button class="tr-boton" id="b-silencio" aria-label="${editor.silencio ? 'Activar la voz' : 'Silenciar la voz'}" title="${editor.silencio ? 'Activar la voz' : 'Silenciar la voz'}" data-tip="${editor.silencio ? 'Activar la voz' : 'Silenciar la voz'}" aria-pressed="${editor.silencio}">${ico(editor.silencio ? 'silencio' : 'volumen', 18)}</button>
          <button class="tr-boton" id="b-pantalla" aria-label="Ver en pantalla completa" title="Pantalla completa" data-tip="Pantalla completa" data-tip-pos="arriba-der">${ico('ampliar', 18)}</button>
        </div>
      </div>
    </section>
    <aside class="ed2-props" id="props" aria-label="Propiedades del bloque"></aside>
    <section class="ed2-tl" id="tl" aria-label="Línea de tiempo"></section>
  </div>`;

  $$('.riel-boton').forEach(b => { b.onclick = () => abrirPanel(editor.pestana === b.dataset.panel ? '' : b.dataset.panel); });
  $('#panel-cerrar').onclick = () => abrirPanel('');
  $('#ed-velo').onclick = () => { if (editor.pestana) abrirPanel(''); abrirPropsMovil(false); };
  $('#b-exportar').onclick = () => abrirPanel('exportar');
  $('#b-guardar').onclick = () => guardar().catch(e => aviso(e.message, true));
  $('#b-deshacer').onclick = deshacer;
  $('#b-rehacer').onclick = rehacer;
  $('#b-play').onclick = alternar;
  $('#b-atras').onclick = () => buscar(editor.t - 5);
  $('#b-adelante').onclick = () => buscar(editor.t + 5);
  $('#b-ant').onclick = () => saltarBloque(-1);
  $('#b-sig').onclick = () => saltarBloque(1);
  $('#b-silencio').onclick = () => {
    editor.silencio = !editor.silencio;
    if (editor.voz) editor.voz.audio.muted = editor.silencio;
    const b = $('#b-silencio');
    b.innerHTML = ico(editor.silencio ? 'silencio' : 'volumen', 18);
    b.setAttribute('aria-pressed', editor.silencio);
    const txtSil = editor.silencio ? 'Activar la voz' : 'Silenciar la voz';
    b.setAttribute('aria-label', txtSil);
    b.title = txtSil;
    b.dataset.tip = txtSil;
  };
  $('#b-editar-vivo').onclick = alternarEditarEnPantalla;
  $('#ed-lamina-file').onchange = e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    const idx = +(e.target.dataset.bloqueIdx ?? editor.sel);
    if (f) reemplazarLamina(idx, f);
  };
  $('#b-pantalla').onclick = alternarPantallaCompleta;
  $('#escena').onload = () => programarEscena(0);

  pintarModoEdicion();
  pintarPestana();
  pintarProps();
  pintarLineaTiempo();
  pintarEstadoVoz();
  pintarHistoria();
  estimar();
  irA(editor.t);
}

// ----- paneles de la izquierda (uno a la vez) y hoja de propiedades en tablet/móvil
function abrirPropsMovil(abierto) {
  const ed = $('.ed2');
  if (!ed) return;
  if (abierto && editor.pestana) abrirPanel('');
  ed.classList.toggle('con-props', !!abierto);
  const bt = $('#tl-editar');
  if (bt) bt.setAttribute('aria-expanded', String(!!abierto));
}
function abrirPanel(id) {
  editor.pestana = id;
  pintarPestana();
  if (id) {
    const cuerpo = $('#contenido');
    if (cuerpo) cuerpo.scrollTop = 0;
  }
}
function pintarPestana() {
  const panel = $('#ed-panel');
  if (!panel) return;
  const info = [...PANELES, PANEL_EXPORTAR].find(p => p[0] === editor.pestana);
  $$('.riel-boton').forEach(b => {
    const a = b.dataset.panel === editor.pestana;
    b.classList.toggle('activo', a);
    b.setAttribute('aria-expanded', a);
  });
  panel.hidden = !info;
  $('.ed2').classList.toggle('con-panel', !!info);
  if (info) abrirPropsMovil(false);
  if (!info) return;
  $('#panel-titulo').textContent = info[3];
  const c = $('#contenido');
  if (editor.pestana === 'plantillas') return pintarPlantillas(c);
  if (editor.pestana === 'diseno') return pintarDiseno(c);
  if (editor.pestana === 'guion') return pintarGuion(c);
  if (editor.pestana === 'voz') return pintarVoz(c);
  if (editor.pestana === 'avatar') return pintarAvatar(c);
  if (editor.pestana === 'imagenes') return pintarImagenes(c);
  if (editor.pestana === 'agenda') return pintarAgendaPron(c);
  if (editor.pestana === 'datos') return pintarDatos(c);
  if (editor.pestana === 'exportar') return pintarExportar(c);
}
function pintarTodo() {
  editor.sel = Math.max(0, Math.min(editor.sel, editor.items.length - 1));
  recalcular();
  estimar();
  pintarPestana();
  pintarProps();
  pintarPistas();
  pintarEstadoVoz();
  pintarHistoria();
  programarEscena(0);
  irA(editor.t);
}

// ----- publicar la clase en redes sociales (motor/redes.mjs): ahora o a una hora programada
const ESTADO_PUB = { pendiente: 'En cola', subiendo: 'Subiendo…', programada: 'Programada', publicada: 'Publicada', error: 'Falló', cancelada: 'Cancelada' };
function abrirPublicar() {
  const c = editor.clase;
  const slug = editor.slug;
  const d = document.createElement('dialog');
  d.className = 'modal modal-ajustes';
  const manana = new Date(Date.now() + 864e5);
  manana.setHours(9, 0, 0, 0);
  const local = t => new Date(t - new Date(t).getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  const palabra = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('');
  const etiquetas = ['USS', palabra(c.curso)].filter(Boolean).map(x => `#${x}`).join(' ');
  d.innerHTML = `
    <div class="modal-cab"><h3>${marcaIco('youtube')} Publicar en redes</h3><button type="button" class="icono-boton modal-cerrar-x" aria-label="Cerrar">${ico('x', 18)}</button></div>
    <form id="f-publicar">
      <div class="modal-desc-box"><b>YouTube y Facebook</b> guardan la hora: el video se sube ya y la red lo publica a esa hora. <b>Instagram y TikTok</b> los publica el estudio a la hora, así que deja esta PC y la web encendidas.</div>
      <div id="pub-aviso"></div>
      <label>Dónde</label>
      <div id="pub-redes" class="pub-redes"><span class="ayuda"><span class="anillo-carga"></span> Revisando tus cuentas…</span></div>
      <label for="pub-titulo">Título</label>
      <input type="text" id="pub-titulo" maxlength="100" value="${esc(c.tema || '')}">
      <label for="pub-texto">Descripción</label>
      <textarea id="pub-texto" rows="3">${esc(`${c.tema || ''}. Clase de ${c.curso || 'la USS'} · ${c.institucion || 'Universidad Señor de Sipán'}.`)}</textarea>
      <label for="pub-etiquetas">Hashtags</label>
      <input type="text" id="pub-etiquetas" value="${esc(etiquetas)}">
      <label>Cuándo</label>
      <div class="pub-cuando">
        <label class="ed2-check"><input type="radio" name="modo" value="ahora"> Publicar ahora</label>
        <label class="ed2-check"><input type="radio" name="modo" value="programar" checked> Programar</label>
        <input type="datetime-local" id="pub-fecha" value="${local(manana.getTime())}" min="${local(Date.now() + 16 * 60e3)}" aria-label="Fecha y hora">
      </div>
      <label class="ed2-check"><input type="checkbox" id="pub-vertical" checked> Versión vertical 9:16 para TikTok e Instagram (la clase al centro, con el fondo desenfocado)</label>
      <div class="modal-pie">
        <button type="button" class="boton modal-cancelar">Cerrar</button>
        <button type="submit" class="boton prim" id="pub-enviar">${ico('reloj', 14)} Programar</button>
      </div>
      <h4 style="margin:18px 0 6px">Publicaciones de esta clase</h4>
      <div id="pub-lista"><span class="ayuda"><span class="anillo-carga"></span> Cargando…</span></div>
    </form>`;
  document.body.append(d);
  let vivo = true;
  d.addEventListener('close', () => { vivo = false; d.remove(); });
  $('.modal-cerrar-x', d).onclick = () => d.close();
  $('.modal-cancelar', d).onclick = () => d.close();
  const modo = () => $('[name="modo"]:checked', d).value;
  const pintarModo = () => {
    const prog = modo() === 'programar';
    $('#pub-fecha', d).disabled = !prog;
    $('#pub-enviar', d).innerHTML = prog ? `${ico('reloj', 14)} Programar` : `${ico('subir', 14)} Publicar ahora`;
  };
  $$('[name="modo"]', d).forEach(r => { r.onchange = pintarModo; });
  pintarModo();
  const fecha = t => new Date(t).toLocaleString('es-PE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let primera = true;
  let reloj = null;
  const cargar = async () => {
    clearTimeout(reloj);
    let s;
    try { s = await api(`/api/publicaciones?slug=${encodeURIComponent(slug)}`); } catch (err) { $('#pub-lista', d).innerHTML = `<p class="ayuda">${esc(err.message)}</p>`; return; }
    if (!vivo) return;
    if (primera) {
      primera = false;
      $('#pub-redes', d).innerHTML = Object.keys(NOMBRE_RED).map(r => {
        const e = s.redes[r] || {};
        return `<label class="pub-red ${e.conectado ? '' : 'apagada'}"><input type="checkbox" name="red" value="${r}" ${e.conectado ? 'checked' : 'disabled'}>${marcaIco(r, NOMBRE_RED[r])}
          <span><b>${NOMBRE_RED[r]}</b><small>${e.conectado ? esc(e.cuenta || 'Conectada') : 'Conéctala en Ajustes › Redes sociales'}</small></span></label>`;
      }).join('');
      const aviso1 = !s.video ? 'Primero crea el video final de la clase (botón «Crear video final»). Después vuelve aquí.'
        : !Object.values(s.redes).some(e => e.conectado) ? 'Aún no conectas ninguna red. Hazlo en <b>Ajustes › Redes sociales</b>: hay una guía paso a paso para cada una.' : '';
      if (aviso1) {
        $('#pub-aviso', d).innerHTML = `<div class="aviso-caja" style="margin:12px 0 0">${ico('alerta')}<span>${aviso1}</span></div>`;
        $('#pub-enviar', d).disabled = true;
      }
    }
    $('#pub-lista', d).innerHTML = s.lista.length ? s.lista.map(p => `<div class="pub-item">
        <div class="pub-item-cab"><b>${esc(p.titulo)}</b><span class="ayuda">${p.cuando ? fecha(p.cuando) : 'Al momento'}${p.vertical ? ' · vertical en TikTok e Instagram' : ''}</span></div>
        ${Object.entries(p.redes).map(([r, e]) => `<div class="pub-fila">${marcaIco(r, NOMBRE_RED[r])}
          <span class="pildora ${e.estado === 'publicada' || e.estado === 'programada' ? 'ok' : ''}">${e.estado === 'subiendo' ? '<span class="anillo-carga"></span> ' : ''}${ESTADO_PUB[e.estado] || esc(e.estado)}</span>
          ${e.enlace ? `<a href="${esc(e.enlace)}" target="_blank" rel="noopener" class="ayuda">Abrir</a>` : ''}
          ${e.estado === 'pendiente' || e.estado === 'error' ? `<button type="button" class="boton chico" data-pub="${esc(p.id)}" data-red="${r}" data-acc="cancelar">Cancelar</button>` : ''}
          ${e.estado === 'error' ? `<button type="button" class="boton chico" data-pub="${esc(p.id)}" data-red="${r}" data-acc="reintentar">Reintentar</button>` : ''}
          ${e.mensaje && e.estado !== 'subiendo' ? `<small class="pub-msg">${esc(e.mensaje)}</small>` : ''}</div>`).join('')}
      </div>`).join('') : '<p class="ayuda">Todavía no publicas esta clase.</p>';
    $$('[data-acc]', d).forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try { await api(`/api/publicaciones/${b.dataset.pub}/${b.dataset.acc}`, { method: 'POST', body: JSON.stringify({ red: b.dataset.red }) }); } catch (err) { aviso(err.message, true); }
        cargar();
      };
    });
    // mientras algo esta en cola o subiendo, se actualiza solo
    if (s.lista.some(p => Object.values(p.redes).some(e => e.estado === 'subiendo' || e.estado === 'pendiente'))) reloj = setTimeout(() => { if (vivo) cargar(); }, 5000);
  };
  $('#f-publicar', d).onsubmit = async e => {
    e.preventDefault();
    const prog = modo() === 'programar';
    const cuando = $('#pub-fecha', d).value;
    if (prog && !cuando) return aviso('Elige la fecha y la hora', true);
    const b = $('#pub-enviar', d);
    b.disabled = true;
    try {
      await api('/api/publicaciones', { method: 'POST', body: JSON.stringify({ slug, redes: $$('[name="red"]:checked', d).map(x => x.value),
        titulo: $('#pub-titulo', d).value, texto: $('#pub-texto', d).value, etiquetas: $('#pub-etiquetas', d).value,
        cuando: prog ? new Date(cuando).toISOString() : null, vertical: $('#pub-vertical', d).checked }) });
      aviso(prog ? `Programada para el ${fecha(new Date(cuando).getTime())}` : 'Publicando: el avance se ve abajo');
      cargar();
    } catch (err) { aviso(err.message, true); }
    b.disabled = false;
  };
  cargar();
  d.showModal();
}

// ----- panel Exportar: los trabajos que se hacen en la PC del estudio
function pintarExportar(cont) {
  const c = editor.clase;
  const fila = m => `<button class="prod-accion" id="b-${m === 'voz' ? 'vista' : m}">
    <span class="modo-ico">${ico(TRABAJOS[m].icono, 17)}</span><span><b>${TRABAJOS[m].nombre}</b><small>${TRABAJOS[m].desc}</small></span><span class="pildora">${TRABAJOS[m].dura}</span></button>`;
  cont.innerHTML = `
    <section class="ed2-sec">
      <button class="boton prim grande ancho" id="b-video">${ico('pelicula')}Crear video final · 1080p</button>
      <p class="ed2-ayuda">MP4 de 1920 × 1080 y la clase en un HTML que funciona sin internet. Los videos se crean en la PC del estudio, de uno en uno.</p>
    </section>
    <section class="ed2-sec">
      <h3>Antes del video final</h3>
      <div class="prod-acciones">${['voz', 'capturas', 'borrador', ...(estado.drive.conectado ? ['drive'] : [])].map(fila).join('')}</div>
      <div class="trabajos" id="trabajos"></div>
      <div class="resultado" id="resultado"></div>
    </section>
    <section class="ed2-sec">
      <h3>Publicar en redes</h3>
      <p class="ed2-ayuda">YouTube, Facebook, Instagram y TikTok: ahora o a una hora programada.</p>
      <button class="boton ancho b-publicar" id="b-publicar"><span class="redes-mini">${Object.keys(NOMBRE_RED).map(r => marcaIco(r, NOMBRE_RED[r])).join('')}</span>Publicar o programar</button>
    </section>
    <section class="ed2-sec ficha-lado">
      <h3>Ficha</h3>
      <dl>
        <div><dt>Curso</dt><dd>${esc(c.curso || '—')}</dd></div>
        <div><dt>Módulo</dt><dd>${esc(c.modulo || '—')}</dd></div>
        <div><dt>Láminas</dt><dd>${editor.laminas ? 'Imágenes' : editor.plantillas ? 'HTML animadas' : 'Código'}</dd></div>
        <div><dt>Nivel</dt><dd>${esc(c.nivel || '—')}</dd></div>
        <div><dt>Avatar</dt><dd>${esc(c.avatar || '—')}</dd></div>
        <div><dt>Voz</dt><dd id="ficha-voz"></dd></div>
        <div><dt>Google Drive</dt><dd id="ficha-drive"></dd></div>
      </dl>
    </section>`;
  $('#b-vista').onclick = () => lanzar('voz');
  $('#b-capturas').onclick = () => lanzar('capturas');
  $('#b-borrador').onclick = () => lanzar('borrador');
  if ($('#b-drive')) $('#b-drive').onclick = () => lanzar('drive');
  $('#b-video').onclick = () => lanzar('video');
  $('#b-publicar').onclick = () => abrirPublicar();
  fichaVoz();
  fichaDrive();
  pintarResultado();
  actualizarTrabajos();
}

function fichaVoz() {
  const p = (editor.clase.voz && editor.clase.voz.proveedor) || 'auto';
  const el = $('#ficha-voz');
  if (el) el.textContent = VOCES[p] || p;
}
function fichaDrive() {
  const el = $('#ficha-drive');
  const d = editor.resumen && editor.resumen.drive;
  if (!el) return;
  if (d) el.innerHTML = d.enlace ? `<a href="${esc(d.enlace)}" target="_blank" rel="noopener" title="${esc(d.ruta)}">Abrir carpeta</a>` : `<span title="${esc(d.local || d.ruta)}">Copiado</span>`;
  else el.textContent = estado.drive.conectado ? 'Se sube con el video final' : 'Sin conectar';
}

// ----- pestaña: imágenes y avatar de las láminas de Hyperframes
// Íconos y logos los pone el programa. Lo que ninguna IA de texto dibuja se pide aquí: cada hueco trae su prompt.
// El avatar llega de afuera (Google Vids, HeyGen, cámara): un clip por lámina o un video completo.
let errorHf = '';
const IMAGENES_POR_PAGINA = 3;
const CLIPS_POR_PAGINA = 5;
async function pintarImagenes(cont) {
  const url = `/api/clases/${editor.slug}/hyperframes`;
  cont.innerHTML = '<section class="panel"><p class="muted">Cargando…</p></section>';
  let estado;
  try {
    estado = await api(url);
  } catch (err) {
    cont.innerHTML = `<section class="panel"><div class="panel-cab"><div><h2>Video animado (Hyperframes)</h2><p class="muted">${esc(err.message || 'Hyperframes no está habilitado en este servidor.')}</p></div></div></section>`;
    return;
  }
  if (editor.pestana !== 'imagenes') return;
  const vista = editor.vistaHf || 'imagenes';
  const faltan = estado.imagenes.filter(i => !i.archivo).length;
  const subir = async (archivo, nombre) => {
    aviso('Subiendo…');
    const r = await fetch(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(nombre)}`, { method: 'PUT', body: archivo });
    if (!r.ok) return aviso('No se pudo subir el archivo', true);
    await api(url, { method: 'POST', body: JSON.stringify({ reconstruir: true }) });
    aviso('Archivo agregado a las láminas');
    pintarImagenes(cont);
  };
  const quitar = async nombre => {
    await fetch(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(nombre)}`, { method: 'DELETE' });
    await api(url, { method: 'POST', body: JSON.stringify({ reconstruir: true }) });
    aviso('Avatar quitado');
    pintarImagenes(cont);
  };

  const tarjeta = i => `<article class="hueco ${i.archivo ? 'listo' : ''}">
    <div class="hueco-vista">${i.archivo ? `<img src="${url}/imagen/${i.id}?v=${Date.now()}" alt="${esc(i.titulo)}">` : `${ico('imagen', 28)}<b>Inserta aquí la imagen</b>`}</div>
    <div class="hueco-datos">
      <h3>Lámina ${esc(i.lamina)}</h3>
      <p>${esc(i.titulo)}</p>
      <details><summary>Ver el prompt</summary><p class="muted">${esc(i.prompt)}</p></details>
      <div class="hueco-acciones">
        <button class="boton" data-copiar="${esc(i.id)}">Copiar prompt</button>
        <label class="boton ${i.archivo ? '' : 'prim'}">${i.archivo ? 'Cambiar imagen' : 'Subir imagen'}<input type="file" accept="image/jpeg,image/png,image/webp" data-subir="${esc(i.id)}" hidden></label>
      </div>
    </div>
  </article>`;
  const fila = l => {
    const tiene = estado.avatar.clips.includes(l.id);
    return `<article class="clip-fila">
      <div><b>Lámina ${esc(l.id)}</b><span class="muted">${esc(l.parte)} · ${mmss(l.duracion)}</span></div>
      <div class="hueco-acciones">
        <button class="boton chico" data-guion="${esc(l.id)}">Copiar guion</button>
        <label class="boton chico ${tiene ? '' : 'prim'}">${tiene ? 'Cambiar clip' : 'Subir clip'}<input type="file" accept="video/mp4,video/webm" data-clip="${esc(l.id)}" hidden></label>
        ${tiene ? `<button class="boton chico" data-quitar="hyperframes/assets/l${esc(l.id)}-avatar.${estado.avatar.extension[l.id]}">Quitar</button>` : ''}
      </div>
    </article>`;
  };
  const conClip = estado.avatar ? estado.avatar.clips.length : 0;

  cont.innerHTML = `<section class="panel">
    <div class="panel-cab"><div><h2>Video animado</h2>
      <p class="muted">${estado.existe ? (faltan ? `Faltan ${faltan} de ${estado.imagenes.length} imágenes. Copia el prompt, crea la imagen en Google Vids o Gemini y súbela aquí.` : 'Todas las imágenes están listas.') : 'Primero genera las láminas. Los íconos y los logos salen solos.'}</p></div>
      <button class="boton ${estado.existe ? '' : 'prim'}" id="hf-generar">${estado.existe ? 'Volver a armar' : 'Generar láminas'}</button></div>
    ${errorHf ? `<p class="hf-error">${esc(errorHf)}</p>` : ''}
    ${estado.existe && !faltan ? `<div class="hf-video">
      <div class="hueco-acciones">
        <button class="boton prim" id="hf-crear">${estado.video ? 'Crear el video otra vez' : 'Crear video'}</button>
        ${estado.video ? `<a class="boton" href="${url}/video?descargar=1">Descargar video</a>` : ''}
        <span class="muted" id="hf-avance"></span>
      </div>
      ${estado.video ? `<video class="reproductor" controls preload="metadata" src="${url}/video?v=${estado.video}"></video>` : ''}
    </div>` : ''}
    ${estado.existe ? `<div class="segmentado hf-vistas" role="radiogroup" aria-label="Qué quieres revisar">
      <label><input type="radio" name="hf-vista" value="imagenes" ${vista === 'imagenes' ? 'checked' : ''}><span>Imágenes (${estado.imagenes.length})</span></label>
      <label><input type="radio" name="hf-vista" value="avatar" ${vista === 'avatar' ? 'checked' : ''}><span>Avatar que habla</span></label>
    </div>` : ''}
    <div id="hf-lista"></div><div id="hf-paginas"></div>
  </section>`;

  const enlazar = () => {
    cont.querySelectorAll('[data-copiar]').forEach(b => {
      b.onclick = async () => {
        await navigator.clipboard.writeText(estado.imagenes.find(i => i.id === b.dataset.copiar).prompt);
        aviso('Prompt copiado');
      };
    });
    cont.querySelectorAll('[data-guion]').forEach(b => {
      b.onclick = async () => {
        await navigator.clipboard.writeText(estado.lista.find(l => l.id === b.dataset.guion).guion);
        aviso('Guion copiado');
      };
    });
    cont.querySelectorAll('[data-subir]').forEach(entrada => {
      entrada.onchange = () => {
        const archivo = entrada.files[0];
        if (!archivo) return;
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[archivo.type];
        if (!ext) return aviso('Usa una imagen JPG, PNG o WebP', true);
        subir(archivo, `hyperframes/assets/${entrada.dataset.subir}.${ext}`);
      };
    });
    cont.querySelectorAll('[data-clip], #hf-completo').forEach(entrada => {
      entrada.onchange = () => {
        const archivo = entrada.files[0];
        if (!archivo) return;
        const ext = { 'video/mp4': 'mp4', 'video/webm': 'webm' }[archivo.type];
        if (!ext) return aviso('Usa un video MP4 o WebM', true);
        subir(archivo, `hyperframes/assets/${entrada.dataset.clip ? `l${entrada.dataset.clip}-avatar` : 'avatar'}.${ext}`);
      };
    });
    cont.querySelectorAll('[data-quitar]').forEach(b => { b.onclick = () => quitar(b.dataset.quitar); });
  };
  const pintarLista = (pagina = 1) => {
    const lista = $('#hf-lista');
    if (vista === 'avatar' && estado.existe) {
      const actual = paginaValida(pagina, estado.lista.length, CLIPS_POR_PAGINA);
      const completo = estado.avatar.completo;
      lista.innerHTML = `<div class="avatar-completo">
          <div><b>Un solo video con toda la clase</b><p class="muted">${completo ? 'Listo: las láminas siguen el tiempo de este video y los clips de abajo no se usan.' : 'Por ejemplo, de HeyGen, de tu cámara o de Google Vids con todas sus escenas.'}</p></div>
          <div class="hueco-acciones">
            <label class="boton chico ${completo ? '' : 'prim'}">${completo ? 'Cambiar video' : 'Subir video'}<input type="file" accept="video/mp4,video/webm" id="hf-completo" hidden></label>
            ${completo ? `<button class="boton chico" data-quitar="hyperframes/${esc(completo)}">Quitar</button>` : ''}
          </div>
        </div>
        <h3 class="clips-titulo">O un clip por lámina <span class="muted">· ${conClip} de ${estado.lista.length}</span></h3>
        <p class="muted">Copia el guion, crea el avatar y sube su video. Cada lámina dura lo que dure su clip.</p>
        <div class="clips">${estado.lista.length ? "" : "<p class=\"muted\">Pulsa Volver a armar para ver las láminas.</p>"}${estado.lista.slice((actual - 1) * CLIPS_POR_PAGINA, actual * CLIPS_POR_PAGINA).map(fila).join('')}</div>`;
      paginador($('#hf-paginas'), estado.lista.length, CLIPS_POR_PAGINA, actual, pintarLista);
    } else {
      const actual = paginaValida(pagina, estado.imagenes.length, IMAGENES_POR_PAGINA);
      lista.innerHTML = `<div class="huecos">${estado.imagenes.slice((actual - 1) * IMAGENES_POR_PAGINA, actual * IMAGENES_POR_PAGINA).map(tarjeta).join('')}</div>`;
      paginador($('#hf-paginas'), estado.imagenes.length, IMAGENES_POR_PAGINA, actual, pintarLista);
    }
    enlazar();
  };
  pintarLista();

  cont.querySelectorAll('[name="hf-vista"]').forEach(r => { r.onchange = () => { editor.vistaHf = r.value; pintarImagenes(cont); }; });
  if ($('#hf-crear')) $('#hf-crear').onclick = () => lanzar('hyperframes');
  $('#hf-generar').onclick = async e => {
    e.target.disabled = true;
    e.target.textContent = estado.existe ? 'Trabajando…' : 'Generando: puede tardar varios minutos…';
    errorHf = '';
    try {
      await api(url, { method: 'POST', body: JSON.stringify({ reconstruir: estado.existe }) });
      aviso('Láminas listas');
    } catch (err) { errorHf = err.message; aviso('No se terminaron las láminas', true); }
    pintarImagenes(cont);
  };
}

// ----- reproductor: con voz real manda el audio; sin voz, un reloj con los tiempos estimados
let relojBase = 0;
let relojInicio = 0;
const reloj = s => `${mmss(Math.floor(s))}.${Math.floor((s % 1) * 10)}`;
function alternar() { if (editor.reproduciendo) pausar(); else reproducir(); }
function reproducir() {
  if (!editor || editor.reproduciendo) return;
  if (editor.t >= editor.tiempos.total - 0.05) editor.t = 0;
  // al elegir un bloque se muestra su diapositiva ya armada; al reproducir se vuelve a su primera palabra
  if (editor.inicioSel != null && editor.t - editor.inicioSel < 1.2) editor.t = editor.inicioSel;
  editor.inicioSel = null;
  editor.reproduciendo = true;
  editor.audioActivo = editor.real ? editor.voz.audio : null;
  if (editor.audioActivo) {
    editor.audioActivo.currentTime = editor.t;
    editor.audioActivo.play().catch(() => aviso('El navegador no dejó reproducir la voz', true));
  }
  relojBase = editor.t;
  relojInicio = performance.now();
  cerrarCtxEscena();
  const w = escenaWin();
  if (w) w.__reproducir(true);
  pintarPlay();
  requestAnimationFrame(bucle);
}
function pausar() {
  if (!editor) return;
  editor.reproduciendo = false;
  if (editor.audioActivo) editor.audioActivo.pause();
  editor.audioActivo = null;
  const w = escenaWin();
  if (w) w.__reproducir(false);
  pintarPlay();
}
function bucle() {
  if (!editor || !editor.reproduciendo) return;
  // si el texto cambia mientras suena, la voz ya no coincide: sigue sin sonido con los tiempos estimados
  if (editor.audioActivo && !editor.real) {
    relojBase = editor.t;
    relojInicio = performance.now();
    editor.audioActivo.pause();
    editor.audioActivo = null;
  }
  const t = editor.audioActivo ? editor.audioActivo.currentTime : relojBase + (performance.now() - relojInicio) / 1000;
  if (t >= editor.tiempos.total || (editor.audioActivo && editor.audioActivo.ended)) {
    irA(editor.tiempos.total, true);
    pausar();
    return;
  }
  irA(t, true);
  requestAnimationFrame(bucle);
}
function buscar(t) {
  editor.inicioSel = null;
  t = Math.max(0, Math.min(t, editor.tiempos.total));
  if (editor.reproduciendo) {
    if (editor.audioActivo) editor.audioActivo.currentTime = t;
    relojBase = t;
    relojInicio = performance.now();
  }
  irA(t);
}
function irA(t, seguir = false) {
  editor.t = Math.max(0, Math.min(t, editor.tiempos.total));
  const w = escenaWin();
  if (w && w.__ir) w.__ir(editor.t);
  moverCabezal(seguir);
  pintarReloj();
  pintarSubtitulo();
  marcarActivo();
}
function pintarReloj() {
  const r = $('#reloj');
  if (r) r.innerHTML = `<b>${reloj(editor.t)}</b> / ${reloj(editor.tiempos.total)}`;
}
function saltarBloque(paso) {
  const k = bloqueEn(editor.t);
  // «anterior» desde la mitad de un bloque vuelve a su inicio
  const j = paso < 0 && editor.t - editor.ts[k][0] > 1.3 ? k : k + paso;
  seleccionar(Math.max(0, Math.min(j, editor.items.length - 1)));
  irAlInicio(editor.sel);
}
// Detenido, el cabezal queda un instante después del inicio del bloque (la diapositiva ya entró);
// sonando, va justo al inicio.
function irAlInicio(i) {
  const [a, z] = editor.ts[i];
  if (editor.reproduciendo) return buscar(a);
  buscar(a + Math.min(1, (z - a) * 0.3));
  editor.inicioSel = a;
}
function pintarPlay() {
  const b = $('#b-play');
  if (!b) return;
  const txt = editor.reproduciendo ? 'Pausar' : 'Reproducir';
  b.innerHTML = ico(editor.reproduciendo ? 'pausa' : 'play', 20);
  b.setAttribute('aria-label', `${txt} (Espacio)`);
  b.title = `${txt} (Espacio)`;
  b.dataset.tip = `${txt} · Espacio`;
}
// lo que dice la voz en este momento, con la palabra actual marcada (proporcional dentro del bloque)
function pintarSubtitulo() {
  const el = $('#subtitulo');
  if (!el) return;
  const k = bloqueEn(editor.t);
  const it = editor.items[k];
  const pal = it ? it.texto.split(/\s+/).filter(Boolean) : [];
  if (!pal.length) { el.textContent = ''; el.dataset.k = ''; return; }
  const [a, z] = editor.ts[k];
  const actual = editor.t < a ? -1 : editor.t > z ? pal.length : Math.min(pal.length - 1, Math.floor(((editor.t - a) / Math.max(0.1, z - a)) * pal.length));
  const clave = `${k}:${actual}:${it.texto.length}`;
  if (el.dataset.k === clave) return;
  el.dataset.k = clave;
  const desde = Math.max(0, Math.min(actual - 5, pal.length - 15));
  const hasta = Math.min(pal.length, desde + 15);
  el.innerHTML = `<b>${dos(k + 1)}</b>${desde ? '… ' : ''}${pal.slice(desde, hasta).map((p, i) => `<span class="${desde + i < actual ? 'dicho' : desde + i === actual ? 'ahora' : ''}">${esc(p)}</span>`).join(' ')}${hasta < pal.length ? ' …' : ''}`;
}
// Mientras se genera la voz: un aviso grande sobre la vista previa (bloque, voz, barra y tiempo), el chip de abajo
// y el botón del panel Voz en espera. Aparece al pulsar, antes de la primera respuesta del servidor.
function pintarCargaVoz() {
  const job = editor.trabajoVoz;
  const capa = $('#voz-carga');
  const boton = $('#b-generar-voz');
  const texto = job ? (job.estado === 'en-cola' && job.id ? 'En cola: espera su turno' : job.mensaje && !/^Preparando/.test(job.mensaje) ? job.mensaje : 'Preparando la voz…') : '';
  const seg = job ? Math.max(0, Math.round((Date.now() - (job.inicio || Date.now())) / 1000)) : 0;
  if (capa) {
    capa.hidden = !job;
    if (job) capa.innerHTML = `<div class="ed2-voz-carga-caja"><span class="anillo-carga"></span><b>Generando la voz…</b>
      <span class="ed2-voz-carga-txt">${esc(texto)}</span>
      <div class="ed2-voz-carga-barra"><i style="width:${Math.max(4, job.progreso || 0)}%"></i></div>
      <small>${mmss(seg)}${job.progreso ? ` · ${job.progreso}%` : ''} · no cierres esta pestaña</small></div>`;
  }
  if (boton) {
    boton.disabled = !!job;
    boton.classList.toggle('cargando', !!job);
    boton.innerHTML = job ? `<span class="anillo-carga"></span>Generando la voz… ${esc(texto)}` : `${ico('ondas')}${editor.voz ? 'Generar la voz otra vez' : 'Generar la voz'} · ≈ 1 min`;
  }
  return texto;
}
function pintarEstadoVoz() {
  const el = $('#voz-estado');
  if (!el) return;
  const job = editor.trabajoVoz;
  const texto = pintarCargaVoz();
  const clave = job ? `j${job.progreso}|${texto}` : editor.real ? 'real' : editor.voz ? 'vieja' : 'sin';
  if (el.dataset.k === clave) return;
  el.dataset.k = clave;
  if (job) {
    el.innerHTML = `<span class="voz-chip voz-chip--gen"><span class="anillo-carga"></span>Generando la voz · ${esc(texto)}${job.progreso ? ` · ${job.progreso}%` : ''}</span>`;
  } else if (editor.real) {
    const prov = (editor.voz.proveedor || '').split(' (')[0];
    el.innerHTML = `<span class="voz-chip voz-chip--real"><i class="punto on"></i>Voz real${prov ? ` · ${esc(prov)}` : ''}</span>`;
  } else {
    el.innerHTML = `<span class="voz-chip ${editor.voz ? 'voz-chip--aviso' : 'voz-chip--sin'}"><i class="punto ${editor.voz ? 'ambar' : ''}"></i>${editor.voz ? 'La voz ya no coincide · tiempos estimados' : 'Clase sin voz · tiempos estimados'}</span>
      <button class="boton chico lima" id="b-voz-gen" title="Crea la voz de esta clase en la PC del estudio (≈ 1 min)">${ico('ondas', 14)}Generar voz</button>`;
    $('#b-voz-gen').onclick = () => lanzar('voz');
  }
}

// ----- línea de tiempo
const observaTl = new ResizeObserver(() => { if (editor && $('#tl-lienzo')) posicionar(); });
function pintarLineaTiempo() {
  const fijo = !editor.plantillas;
  $('#tl').innerHTML = `
    <div class="tl-barra">
      <div class="tl-herr">
        <button class="boton chico" id="tl-mas" ${fijo ? 'disabled' : ''} title="Agregar bloque nuevo">${ico('mas', 14)}Bloque</button>
        <button class="boton chico lima ed2-solo-movil" id="tl-editar" aria-label="Editar propiedades del bloque" aria-controls="props" aria-expanded="false">${ico('ajustes', 14)}<span>Editar <b id="tl-editar-num">${dos(editor.sel + 1)}</b></span></button>
        <span class="tl-sep"></span>
        <button class="icono-boton" id="tl-dividir" ${fijo ? 'disabled' : ''} aria-label="Dividir el bloque en el cabezal (S)" title="Dividir en el cabezal (S)" data-tip="Dividir · S">${ico('tijera', 17)}</button>
        <button class="icono-boton" id="tl-duplicar" ${fijo ? 'disabled' : ''} aria-label="Duplicar el bloque (Ctrl+D)" title="Duplicar (Ctrl+D)" data-tip="Duplicar · Ctrl+D">${ico('duplicar', 17)}</button>
        <button class="icono-boton" id="tl-izq" ${fijo ? 'disabled' : ''} aria-label="Mover el bloque a la izquierda" title="Mover a la izquierda" data-tip="Mover a la izquierda">${ico('izq', 17)}</button>
        <button class="icono-boton" id="tl-der" ${fijo ? 'disabled' : ''} aria-label="Mover el bloque a la derecha" title="Mover a la derecha" data-tip="Mover a la derecha">${ico('der', 17)}</button>
        <button class="icono-boton peligro" id="tl-quitar" ${fijo ? 'disabled' : ''} aria-label="Quitar el bloque (Suprimir)" title="Quitar (Suprimir)" data-tip="Quitar · Suprimir">${ico('basura', 17)}</button>
      </div>
      <span class="tl-info">${fijo ? 'Diapositivas programadas: solo se edita el texto' : 'Arrastra un bloque para cambiarlo de lugar'}</span>
      <div class="tl-zoom">
        <button class="icono-boton" id="tl-alejar" aria-label="Alejar la línea de tiempo (−)" title="Alejar (−)" data-tip="Alejar · −">${ico('menos', 17)}</button>
        <input type="range" id="tl-zoom" min="1" max="16" step="0.25" value="${editor.zoom}" aria-label="Zoom de la línea de tiempo">
        <button class="icono-boton" id="tl-acercar" aria-label="Acercar la línea de tiempo (+)" title="Acercar (+)" data-tip="Acercar · +">${ico('mas', 17)}</button>
        <button class="boton chico" id="tl-ajustar" title="Ver toda la clase" data-tip="Ver toda la clase" data-tip-pos="arriba-der">Ajustar</button>
      </div>
    </div>
    <div class="tl-cuerpo">
      <div class="tl-nombres" aria-hidden="true">
        <div class="tl-nombre-regla"></div>
        <div class="tl-nombre n-diapos">${ico('capas', 14)}<span>Diapositivas</span></div>
        <div class="tl-nombre n-voz">${ico('ondas', 14)}<span>Voz</span></div>
        <div class="tl-nombre n-agenda">${ico('lista', 14)}<span>Agenda</span></div>
        <div class="tl-nombre n-avatar">${ico('bot', 14)}<span>Cámara</span></div>
      </div>
      <div class="tl-scroll" id="tl-scroll">
        <div class="tl-lienzo" id="tl-lienzo">
          <div class="tl-regla" id="tl-regla"></div>
          <div class="tl-pista p-diapos" id="p-diapos"></div>
          <div class="tl-pista p-voz" id="p-voz"></div>
          <div class="tl-pista p-agenda" id="p-agenda"></div>
          <div class="tl-pista p-avatar" id="p-avatar"></div>
          <div class="tl-cabezal" id="tl-cabezal"><i></i></div>
        </div>
      </div>
    </div>`;
  $('#tl-mas').onclick = () => agregarBloque('');
  $('#tl-editar').onclick = () => abrirPropsMovil(!$('.ed2').classList.contains('con-props'));
  $('#tl-dividir').onclick = dividirBloque;
  $('#tl-duplicar').onclick = () => duplicarBloque();
  $('#tl-izq').onclick = () => { if (editor.sel > 0) moverBloque(editor.sel, editor.sel - 1); };
  $('#tl-der').onclick = () => { if (editor.sel < editor.items.length - 1) moverBloque(editor.sel, editor.sel + 1); };
  $('#tl-quitar').onclick = () => quitarBloque();
  $('#tl-zoom').oninput = e => zoom(+e.target.value);
  $('#tl-alejar').onclick = () => zoom(editor.zoom / 1.3);
  $('#tl-acercar').onclick = () => zoom(editor.zoom * 1.3);
  $('#tl-ajustar').onclick = () => { zoom(1); $('#tl-scroll').scrollLeft = 0; };
  enlazarLineaTiempo();
  observaTl.disconnect();
  observaTl.observe($('#tl-scroll'));
  pintarPistas();
}

const sinAsteriscos = s => String(s || '').replace(/\*/g, '');
function etiquetaDiapo(it) {
  const d = it && it.diapo;
  if (!editor.plantillas) return 'Diapositiva programada';
  if (!d || !d.tipo) return 'Sigue la anterior';
  if (d.tipo === 'imagen') return `Lámina ${String(d.imagen || '').split('/').pop()}`;
  return sinAsteriscos(d.titulo) || nombreTipo(d);
}
function pintarPistas() {
  if (!$('#p-diapos')) return;
  const sigue = it => editor.plantillas && !(it.diapo && it.diapo.tipo);
  $('#p-diapos').innerHTML = editor.items.map((it, i) => `<div class="clip clip-diapo ${sigue(it) ? 'sigue' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Bloque ${dos(i + 1)}: ${esc(etiquetaDiapo(it))}">
      <span class="clip-mini" data-mini></span><span class="clip-txt"><b>${dos(i + 1)}</b><span data-etq>${esc(etiquetaDiapo(it))}</span></span></div>`).join('');
  const cargandoOnda = !!(editor.real && editor.voz && !editor.voz.picos);
  $('#p-voz').innerHTML = editor.items.map((it, i) => `<div class="clip clip-voz ${cargandoOnda ? 'cargando-onda' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Voz del bloque ${dos(i + 1)}"><canvas aria-hidden="true"></canvas>
      <span class="clip-txt" data-txt>${esc(it.texto) || 'Sin texto'}</span></div>`).join('');
  const arch = editor.archivos || [];
  const cam = arch.some(a => /^camara\./.test(a.nombre));
  const av = arch.some(a => /^avatar\./.test(a.nombre));
  const tipoAv = editor.clase.avatar_tipo || 'docente-anim-hombre';
  const descAv = cam ? 'Tu video de cámara'
    : av ? 'Avatar en video (HeyGen o Hedra)'
    : tipoAv === 'robot' ? `${esc(editor.clase.avatar || 'SIPANCITOBOT')} · robot animado`
    : tipoAv === 'foto' ? `${esc(editor.clase.avatar || 'Docente USS')} · tu foto de avatar`
    : tipoAv === 'docente-anim-mujer' ? `${esc(editor.clase.avatar || 'Docente USS')} · Docente USS Mujer (boca, ojos y polo USS)`
    : tipoAv === 'docente-anim-hombre' ? `${esc(editor.clase.avatar || 'Docente USS')} · Docente USS (boca, ojos y polo USS)`
    : tipoAv === 'docente-mujer' ? `${esc(editor.clase.avatar || 'Docente USS')} · Foto Docente USS (Mujer)`
    : `${esc(editor.clase.avatar || 'Docente USS')} · Foto Docente USS (Hombre)`;
  $('#p-avatar').innerHTML = `<div class="clip clip-avatar" data-panel="avatar" role="button" tabindex="0" aria-label="Cambiar el recuadro de cámara o avatar" title="Cambiar el avatar o video de cámara">${ico(cam ? 'camara' : av ? 'pelicula' : tipoAv === 'robot' ? 'bot' : 'usuario', 14)}
    <span class="clip-txt">${descAv}</span></div>`;
  editor.activo = -1;
  pintarPistaAgenda();
  posicionar();
  pintarMiniaturas();
  marcarSeleccion();
  marcarActivo();
}
function pintarPistaAgenda() {
  const p = $('#p-agenda');
  if (!p) return;
  const lista = editor.agenda.filter(a => a.titulo.trim())
    .map(a => ({ ...a, i: editor.items.findIndex(it => it.id === a.desde) })).filter(a => a.i >= 0).sort((a, z) => a.i - z.i);
  const clave = JSON.stringify(lista.map(a => [a.i, a.titulo]));
  if (p.dataset.k !== clave) {
    p.dataset.k = clave;
    p.innerHTML = lista.length ? lista.map((a, k) => `<div class="clip clip-agenda" data-panel="agenda" data-desde="${a.i}" data-hasta="${k + 1 < lista.length ? lista[k + 1].i : -1}" role="button" tabindex="0" aria-label="Agenda ${k + 1}: ${esc(a.titulo)}" title="Agenda: ${esc(a.titulo)}">
        <b>${k + 1}</b><span class="clip-txt">${esc(a.titulo)}</span></div>`).join('')
      : `<button class="tl-vacia" data-panel="agenda">${ico('mas', 13)}Agregar la agenda de la clase</button>`;
  }
  posicionarAgenda();
}
function pps() {
  const sc = $('#tl-scroll');
  const ancho = sc ? Math.max(200, sc.clientWidth - 28) : 800;
  return (ancho / editor.tiempos.total) * (editor.zoom || 1);
}
function poner(el, a, z) {
  el.style.left = `${a * editor.pps}px`;
  el.style.width = `${Math.max(6, (z - a) * editor.pps - 3)}px`;
}
function posicionar() {
  const lienzo = $('#tl-lienzo');
  if (!lienzo || !editor.ts) return;
  if ($$('#p-voz .clip').length !== editor.items.length) return pintarPistas();
  editor.pps = pps();
  const total = editor.tiempos.total;
  lienzo.style.width = `${Math.ceil(total * editor.pps) + 28}px`;
  $$('#p-diapos .clip').forEach((el, i) => poner(el, i ? editor.ts[i][0] : 0, i + 1 < editor.ts.length ? editor.ts[i + 1][0] : total));
  $$('#p-voz .clip').forEach((el, i) => poner(el, editor.ts[i][0], editor.ts[i][1]));
  const av = $('#p-avatar .clip');
  if (av) poner(av, 0, total);
  posicionarAgenda();
  pintarRegla();
  moverCabezal();
  clearTimeout(editor.tOnda);
  editor.tOnda = setTimeout(dibujarOndas, 90);
}
function posicionarAgenda() {
  if (!editor.pps) return;
  $$('#p-agenda .clip').forEach(el => {
    const a = +el.dataset.desde;
    const z = +el.dataset.hasta;
    if (!editor.ts[a]) return;
    poner(el, a ? editor.ts[a][0] : 0, z >= 0 && editor.ts[z] ? editor.ts[z][0] : editor.tiempos.total);
  });
}
function pintarRegla() {
  const r = $('#tl-regla');
  if (!r) return;
  const k = editor.pps;
  const paso = [1, 2, 5, 10, 15, 30, 60, 120].find(s => s * k >= 70) || 120;
  const div = paso % 5 === 0 ? 5 : paso % 2 === 0 ? 2 : 4;
  const sub = paso / div;
  let html = '';
  for (let n = 0; n * sub <= editor.tiempos.total; n++) {
    const s = n * sub;
    const mayor = n % div === 0;
    html += `<i class="${mayor ? 'mayor' : ''}" style="left:${(s * k).toFixed(1)}px">${mayor ? `<span>${mmss(s)}</span>` : ''}</i>`;
  }
  r.innerHTML = html;
}
function moverCabezal(seguir = false) {
  const c = $('#tl-cabezal');
  if (!c || !editor.pps) return;
  const x = editor.t * editor.pps;
  c.style.transform = `translateX(${x.toFixed(1)}px)`;
  if (seguir) {
    const sc = $('#tl-scroll');
    if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = x - sc.clientWidth * 0.15;
  }
}
function marcarActivo() {
  if (!editor.ts) return;
  const k = bloqueEn(editor.t);
  if (editor.activo === k) return;
  editor.activo = k;
  $$('#tl .clip.activo').forEach(c => c.classList.remove('activo'));
  $$(`#tl .clip[data-i="${k}"]`).forEach(c => c.classList.add('activo'));
}
function marcarSeleccion() {
  $$('#tl .clip.sel').forEach(c => c.classList.remove('sel'));
  $$(`#tl .clip[data-i="${editor.sel}"]`).forEach(c => c.classList.add('sel'));
  $$('.guion-fila').forEach(f => f.classList.toggle('sel', +f.dataset.i === editor.sel));
}
function disenoClase() {
  const lista = editor.items.map(it => it.diapo).filter(d => d && d.tipo);
  return motor ? motor.elegirDiseno({ estilo: editor.clase.estilo, semilla: editor.clase.semilla, transicion: editor.clase.transicion, diapositivas: lista }) : null;
}
// miniaturas de las diapositivas (el mismo dibujo del video): el bloque que sigue muestra la diapositiva anterior
function pintarMiniaturas() {
  clearTimeout(editor.tMini);
  editor.tMini = setTimeout(() => {
    if (!editor || !editor.plantillas) return;
    const diseno = disenoClase();
    let j = -1;
    let previa = null;
    let op = {};
    $$('#p-diapos .clip').forEach((el, i) => {
      const d = editor.items[i] && editor.items[i].diapo;
      if (d && d.tipo) {
        j++;
        previa = d;
        op = diseno ? { estilo: diseno.estilo, variante: diseno.variantes[j], indice: j, tinte: diseno.tinte } : {};
      }
      const mini = $('[data-mini]', el);
      if (previa) pintarVista(mini, previa, op); else mini.innerHTML = '';
    });
  }, 60);
}
function dibujarOndas() {
  const v = editor && editor.voz;
  $$('#p-voz .clip').forEach((el, i) => {
    el.classList.toggle('estimada', !editor.real);
    el.classList.toggle('cargando-onda', !!(editor.real && v && !v.picos));
    const cv = $('canvas', el);
    if (!editor.real || !v || !v.picos || !editor.ts[i]) { cv.width = 0; return; }
    const w = el.clientWidth;
    const h = el.clientHeight;
    const dpr = devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = 'rgba(17, 89, 52, .5)';
    const [a, z] = editor.ts[i];
    for (let x = 0; x < w; x += 3) {
      const s0 = Math.floor((a + (x / w) * (z - a)) * v.porSeg);
      const s1 = Math.floor((a + ((x + 2) / w) * (z - a)) * v.porSeg);
      let m = 0;
      for (let s = s0; s <= s1; s++) if (v.picos[s] > m) m = v.picos[s];
      const alto = Math.max(1.5, m * (h - 10));
      g.fillRect(x, (h - alto) / 2, 2, alto);
    }
  });
}
function zoom(z, clientX) {
  const sc = $('#tl-scroll');
  if (!sc) return;
  const ancla = clientX != null ? clientX - sc.getBoundingClientRect().left : sc.clientWidth / 2;
  const tAncla = (sc.scrollLeft + ancla) / editor.pps;
  editor.zoom = Math.max(1, Math.min(16, z));
  posicionar();
  sc.scrollLeft = tAncla * editor.pps - ancla;
  $('#tl-zoom').value = editor.zoom;
}
// las pistas empiezan 12 px a la derecha del borde del lienzo (su margen)
const tiempoDe = x => (x - $('#tl-lienzo').getBoundingClientRect().left - 12) / editor.pps;
function enlazarLineaTiempo() {
  const lienzo = $('#tl-lienzo');
  lienzo.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const clip = e.target.closest('.clip, .tl-vacia');
    if (clip && clip.dataset.panel) { buscar(tiempoDe(e.clientX)); abrirPanel(clip.dataset.panel); return; }
    if (clip && clip.dataset.i != null) { arrastrarClip(e, clip); return; }
    arrastrarCabezal(e);
  });
  lienzo.addEventListener('keydown', e => {
    const clip = e.target.closest('.clip[data-i]');
    if (clip && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); seleccionar(+clip.dataset.i, true); }
  });
  $('#tl-scroll').addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoom(editor.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX);
  }, { passive: false });
}
function arrastrarCabezal(e) {
  const lienzo = $('#tl-lienzo');
  lienzo.setPointerCapture(e.pointerId);
  const mover = ev => buscar(tiempoDe(ev.clientX));
  const fin = () => { lienzo.removeEventListener('pointermove', mover); lienzo.removeEventListener('pointerup', fin); lienzo.removeEventListener('pointercancel', fin); };
  mover(e);
  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerup', fin);
  lienzo.addEventListener('pointercancel', fin);
}
// Un clic elige el bloque; arrastrarlo lo cambia de lugar (las dos pistas se mueven juntas)
function arrastrarClip(e, clip) {
  const i = +clip.dataset.i;
  const x0 = e.clientX;
  const lienzo = $('#tl-lienzo');
  let arrastrando = false;
  let destino = i;
  const marca = document.createElement('div');
  marca.className = 'tl-insercion';
  const clips = () => $$(`.clip[data-i="${i}"]`, lienzo);
  lienzo.setPointerCapture(e.pointerId);
  const mover = ev => {
    const dx = ev.clientX - x0;
    if (!arrastrando) {
      if (Math.abs(dx) < 6 || !editor.plantillas || editor.items.length < 2) return;
      arrastrando = true;
      if (editor.reproduciendo) pausar();
      clips().forEach(c => c.classList.add('arrastrando'));
      lienzo.appendChild(marca);
    }
    clips().forEach(c => { c.style.transform = `translateX(${dx}px)`; });
    const t = tiempoDe(ev.clientX);
    const otros = editor.items.map((_, k) => k).filter(k => k !== i);
    destino = otros.filter(k => (editor.ts[k][0] + editor.ts[k][1]) / 2 < t).length;
    const x = destino === 0 ? 0 : destino >= otros.length ? editor.ts[otros[otros.length - 1]][1] + 0.15
      : (editor.ts[otros[destino - 1]][1] + editor.ts[otros[destino]][0]) / 2;
    marca.style.left = `${x * editor.pps}px`;
    const sc = $('#tl-scroll');
    const r = sc.getBoundingClientRect();
    if (ev.clientX > r.right - 30) sc.scrollLeft += 12;
    if (ev.clientX < r.left + 30) sc.scrollLeft -= 12;
  };
  const soltar = () => {
    lienzo.removeEventListener('pointermove', mover);
    lienzo.removeEventListener('pointerup', soltar);
    lienzo.removeEventListener('pointercancel', soltar);
    marca.remove();
    if (!arrastrando) return seleccionar(i, true);
    clips().forEach(c => { c.classList.remove('arrastrando'); c.style.transform = ''; });
    if (destino !== i) moverBloque(i, destino);
  };
  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
}

// ----- elegir y cambiar bloques
function seleccionar(i, irAlBloque = false) {
  cerrarCtxEscena();
  editor.sel = Math.max(0, Math.min(i, editor.items.length - 1));
  marcarSeleccion();
  pintarProps();
  if (editor.pestana === 'plantillas' || editor.pestana === 'diseno') pintarPestana();
  if (irAlBloque && bloqueEn(editor.t) !== editor.sel) irAlInicio(editor.sel);
  const clip = $(`#p-voz .clip[data-i="${editor.sel}"]`);
  const sc = $('#tl-scroll');
  if (clip && sc && (clip.offsetLeft < sc.scrollLeft || clip.offsetLeft > sc.scrollLeft + sc.clientWidth - 60)) sc.scrollLeft = clip.offsetLeft - 40;
}
function trasCambioDeBloques() {
  sucio({ corte: true });
  pintarPistas();
  pintarProps();
  if (['guion', 'agenda', 'plantillas', 'diseno'].includes(editor.pestana)) pintarPestana();
}
const nuevoId = () => `n${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
function agregarBloque(tipo = '') {
  if (!editor.plantillas) return;
  const j = Math.min(editor.sel + 1, editor.items.length);
  const diapo = tipo ? JSON.parse(JSON.stringify({ ...EJEMPLOS[tipo], tipo })) : { tipo: 'idea', kicker: '', titulo: '', sub: '' };
  editor.items.splice(j, 0, { id: nuevoId(), texto: '', diapo });
  editor.sel = j;
  trasCambioDeBloques();
  irAlInicio(j);
  const tx = $('#props-texto');
  if (tx) tx.focus();
  aviso(`Bloque ${dos(j + 1)} agregado: escribe lo que dice la voz`);
}
function duplicarBloque(i = editor.sel) {
  if (!editor.plantillas || !editor.items[i]) return;
  editor.items.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(editor.items[i])), id: nuevoId() });
  editor.sel = i + 1;
  trasCambioDeBloques();
  aviso(`Bloque ${dos(i + 1)} duplicado`);
}
function moverBloque(i, j) {
  if (!editor.plantillas) return;
  const [it] = editor.items.splice(i, 1);
  editor.items.splice(j, 0, it);
  editor.sel = j;
  trasCambioDeBloques();
  irAlInicio(j);
}
async function quitarBloque(i = editor.sel) {
  if (!editor.plantillas) return aviso('Esta clase usa diapositivas programadas: no se pueden quitar bloques', true);
  if (editor.items.length < 2) return aviso('La clase necesita al menos un bloque', true);
  if (!await confirmar({ titulo: `¿Quitar el bloque ${dos(i + 1)}?`, texto: 'Se quitan su texto y su diapositiva. Puedes deshacerlo con Ctrl+Z.', boton: 'Quitar bloque', peligro: true })) return;
  const [fuera] = editor.items.splice(i, 1);
  // la agenda que empezaba en ese bloque pasa al siguiente
  const otro = editor.items[Math.min(i, editor.items.length - 1)];
  editor.agenda.forEach(a => { if (a.desde === fuera.id) a.desde = otro.id; });
  editor.sel = Math.min(i, editor.items.length - 1);
  trasCambioDeBloques();
}
// Divide el bloque donde está el cabezal: la segunda parte sigue con la misma diapositiva
function dividirBloque() {
  if (!editor.plantillas) return aviso('Esta clase usa diapositivas programadas: no se pueden dividir bloques', true);
  const k = bloqueEn(editor.t);
  const it = editor.items[k];
  const [a, z] = editor.ts[k];
  const pal = it.texto.split(/\s+/).filter(Boolean);
  const corte = Math.round(((editor.t - a) / Math.max(0.1, z - a)) * pal.length);
  if (pal.length < 2 || corte < 1 || corte >= pal.length) return aviso('Pon el cabezal sobre la voz del bloque, entre dos palabras, y vuelve a dividir', true);
  it.texto = pal.slice(0, corte).join(' ');
  editor.items.splice(k + 1, 0, { id: nuevoId(), texto: pal.slice(corte).join(' '), diapo: null });
  editor.sel = k + 1;
  trasCambioDeBloques();
  aviso(`Bloque ${dos(k + 1)} dividido en dos`);
}
// Cambia la plantilla del bloque elegido: conserva sus textos y completa lo que falte con el ejemplo
function usarPlantilla(tipo) {
  const it = editor.items[editor.sel];
  if (!it || !editor.plantillas) return;
  const d = it.diapo || {};
  const ej = JSON.parse(JSON.stringify(EJEMPLOS[tipo] || {}));
  const nueva = { ...ej, tipo };
  for (const k of ['kicker', 'titulo', 'sub', 'nota', 'icono']) if (d[k]) nueva[k] = d[k];
  const conItems = x => Array.isArray(x) && x.some(y => y && y.texto);
  const conTarjetas = x => Array.isArray(x) && x.some(y => y && y.titulo);
  if (conItems(d.items) && ej.items) nueva.items = d.items;
  if (conTarjetas(d.tarjetas) && ej.tarjetas) nueva.tarjetas = d.tarjetas;
  if (d.tipo === tipo && d.variante) nueva.variante = d.variante;
  it.diapo = nueva;
  trasCambioDeBloques();
  aviso(`Bloque ${dos(editor.sel + 1)}: ${nombreTipo(nueva)}`);
}

// ----- propiedades del bloque elegido (derecha)
function pintarProps() {
  const p = $('#props');
  if (!p) return;
  const i = editor.sel;
  const it = editor.items[i];
  if (!it) { p.innerHTML = '<p class="props-vacio">Esta clase no tiene bloques.</p>'; return; }
  const fijo = !editor.plantillas;
  const [a, z] = editor.ts[i];
  p.innerHTML = `
    <header class="props-cab">
      <div class="props-tit">
        <span class="props-num">Bloque ${dos(i + 1)} de ${editor.items.length} · <span id="props-tiempo">${mmss(a)} – ${mmss(z)}</span></span>
        <h2 id="props-tipo">${esc(fijo ? 'Diapositiva programada' : it.diapo && it.diapo.tipo ? nombreTipo(it.diapo) : 'Sigue la diapositiva anterior')}</h2>
      </div>
      <div class="props-nav">
        <button class="icono-boton" id="pr-ant" aria-label="Bloque anterior (↑)" title="Bloque anterior (↑)" data-tip="Bloque anterior · ↑" data-tip-pos="abajo" ${i ? '' : 'disabled'}>${ico('izq', 18)}</button>
        <button class="icono-boton" id="pr-sig" aria-label="Bloque siguiente (↓)" title="Bloque siguiente (↓)" data-tip="Bloque siguiente · ↓" data-tip-pos="abajo-der" ${i < editor.items.length - 1 ? '' : 'disabled'}>${ico('der', 18)}</button>
        <button class="icono-boton ed2-solo-movil" id="props-cerrar" aria-label="Cerrar propiedades" title="Cerrar">${ico('x', 18)}</button>
      </div>
    </header>
    <div class="props-cuerpo">
      <section class="props-sec">
        <div class="props-sec-cab"><label for="props-texto">${ico('mic', 14)}Lo que dice la voz</label><span class="pildora contador" id="props-cuenta"></span></div>
        <textarea id="props-texto" rows="4" placeholder="Escribe lo que dirá el avatar en este bloque">${esc(it.texto)}</textarea>
        <p class="ayuda props-voz" id="props-voz"></p>
      </section>
      ${fijo ? `<div class="aviso-caja">${ico('info')}<span>Esta clase usa <b>diapositivas programadas</b> (código). Puedes corregir lo que dice la voz, pero no cambiar las diapositivas.</span></div>` : `
      <section class="props-sec">
        <div class="props-sec-cab"><span class="props-sec-tit">${ico('capas', 14)}${editor.laminas ? 'Lámina o diapositiva' : 'Diapositiva'}</span>
          <button class="boton chico fantasma" id="pr-plantillas">${ico('capas', 14)}Plantillas</button></div>
        ${edDiapo(it.diapo, i)}
      </section>
      <section class="props-sec props-acciones">
        <button class="boton chico" id="pr-dividir" title="Dividir en el cabezal (S)" data-tip="Dividir · S">${ico('tijera', 14)}Dividir</button>
        <button class="boton chico" id="pr-duplicar" title="Duplicar bloque (Ctrl+D)" data-tip="Duplicar · Ctrl+D">${ico('duplicar', 14)}Duplicar</button>
        <button class="boton chico peligro" id="pr-quitar" title="Quitar bloque (Suprimir)" data-tip="Quitar · Suprimir" data-tip-pos="arriba-der">${ico('basura', 14)}Quitar</button>
      </section>`}
    </div>`;
  $('#pr-ant').onclick = () => { seleccionar(i - 1, true); };
  $('#pr-sig').onclick = () => { seleccionar(i + 1, true); };
  const cerrarProps = $('#props-cerrar');
  if (cerrarProps) cerrarProps.onclick = () => abrirPropsMovil(false);
  const numEdit = $('#tl-editar-num');
  if (numEdit) numEdit.textContent = dos(i + 1);
  const tx = $('#props-texto');
  const contar = () => {
    const n = palabras(it.texto);
    const c = $('#props-cuenta');
    c.textContent = n ? `${n} palabras · ${Math.round(n / PALABRAS_POR_SEG)} s${n > 60 ? ' · muy largo' : ''}` : 'Vacío';
    c.className = `pildora contador ${n > 60 || n === 0 ? 'mal' : n < 15 ? 'aviso' : ''}`;
    c.title = n > 60 ? 'Divide este bloque en dos' : '';
    const v = $('#props-voz');
    v.textContent = !editor.voz ? '' : editor.voz.textos[it.id] === it.texto ? 'La voz de este bloque está al día.' : 'Este texto cambió: genera la voz otra vez para oírlo.';
  };
  contar();
  requestAnimationFrame(() => crecer(tx));
  tx.oninput = () => {
    it.texto = tx.value;
    crecer(tx);
    contar();
    actualizarClip(i);
    const g = $(`.guion-fila[data-i="${i}"] textarea`);
    if (g) { g.value = tx.value; crecer(g); }
    sucio();
  };
  if (fijo) return;
  $('#pr-plantillas').onclick = () => abrirPanel('plantillas');
  $('#pr-dividir').onclick = dividirBloque;
  $('#pr-duplicar').onclick = () => duplicarBloque(i);
  $('#pr-quitar').onclick = () => quitarBloque(i);
  const ed = $('.diapo-ed', p);
  visibles(ed);
  requestAnimationFrame(() => $$('textarea', ed).forEach(crecer));
  const cambiarLamina = $('[data-lamina]', ed);
  if (cambiarLamina) cambiarLamina.onchange = e => reemplazarLamina(i, e.target.files[0]);
  const quitarEfectos = $('[data-quitar-efectos]', ed);
  if (quitarEfectos) {
    quitarEfectos.onclick = () => {
      if (it.diapo) delete it.diapo.efectos;
      sucio({ corte: true });
      pintarProps();
    };
  }
  ed.oninput = ed.onchange = () => {
    if (!ed.isConnected) return; // evento de un campo que se acaba de redibujar
    const antes = it.diapo && it.diapo.tipo;
    it.diapo = leerDiapo(ed);
    visibles(ed);
    $$('textarea', ed).forEach(crecer);
    const tipo = it.diapo && it.diapo.tipo;
    $('#props-tipo').textContent = tipo ? nombreTipo(it.diapo) : 'Sigue la diapositiva anterior';
    sucio();
    if (antes !== tipo) { pintarPistas(); if (editor.pestana === 'plantillas' || editor.pestana === 'diseno') pintarPestana(); } else { actualizarClip(i); pintarMiniaturas(); }
  };
}
function actualizarClip(i) {
  const it = editor.items[i];
  const etq = $(`#p-diapos .clip[data-i="${i}"] [data-etq]`);
  if (etq) etq.textContent = etiquetaDiapo(it);
  const txt = $(`#p-voz .clip[data-i="${i}"] [data-txt]`);
  if (txt) txt.textContent = it.texto || 'Sin texto';
  const t = $('#props-tiempo');
  if (t && editor.sel === i) t.textContent = `${mmss(editor.ts[i][0])} – ${mmss(editor.ts[i][1])}`;
}

// ----- panel Guion: todo el texto de corrido, un cuadro por bloque
function pintarGuion(cont) {
  const fijo = !editor.plantillas;
  cont.innerHTML = `
    ${fijo ? '' : editor.laminas ? `
    <div class="barra-ia">
      <span class="ico-caja">${ico('imagen', 18)}</span>
      <div><b>Voz con IA leyendo tus láminas</b><span>La IA vuelve a mirar cada lámina y reescribe lo que dice la voz, la agenda y la pronunciación.</span></div>
      <div class="acciones"><button class="boton chico" id="ia-gratis" ${estado.ia.vision ? '' : 'disabled'}>IA gratis</button>
      <button class="boton chico" id="ia-claude" ${estado.ia.claude ? '' : 'disabled'}>Claude</button></div>
    </div>` : `
    <div class="barra-ia">
      <span class="ico-caja">${ico('chispas', 18)}</span>
      <div><b>Diapositivas con IA</b><span>Respeta tu guion y propone diapositivas, agenda y pronunciación.</span></div>
      <div class="acciones"><button class="boton chico" id="ia-gratis" ${estado.ia.gratis ? '' : 'disabled'}>IA gratis</button>
      <button class="boton chico" id="ia-claude" ${estado.ia.claude ? '' : 'disabled'}>Claude</button></div>
    </div>`}
    <div class="guion-lista">${editor.items.map((it, i) => `<div class="guion-fila ${i === editor.sel ? 'sel' : ''}" data-i="${i}">
      <button class="guion-num" data-ir="${i}" aria-label="Ir al bloque ${dos(i + 1)}"><b>${dos(i + 1)}</b><small>${mmss(editor.ts[i][0])}</small></button>
      <textarea data-i="${i}" rows="2" aria-label="Lo que dice la voz en el bloque ${dos(i + 1)}" placeholder="Escribe lo que dice la voz">${esc(it.texto)}</textarea></div>`).join('')}</div>
    <div class="guion-pie">
      ${fijo ? '' : `<button class="boton chico" id="g-mas">${ico('mas', 14)}Bloque nuevo</button>`}
      <button class="boton chico" id="g-descargar">${ico('descargar', 14)}Guion para grabar</button>
    </div>`;
  requestAnimationFrame(() => $$('.guion-lista textarea', cont).forEach(crecer));
  $$('.guion-num', cont).forEach(b => { b.onclick = () => seleccionar(+b.dataset.ir, true); });
  $$('.guion-lista textarea', cont).forEach(tx => {
    const i = +tx.dataset.i;
    tx.onfocus = tx.onclick = () => { if (editor.sel !== i) seleccionar(i, true); };
    tx.oninput = () => {
      editor.items[i].texto = tx.value;
      crecer(tx);
      actualizarClip(i);
      const p = $('#props-texto');
      if (p && editor.sel === i) { p.value = tx.value; crecer(p); }
      sucio();
    };
  });
  $('#g-descargar').onclick = descargarGuion;
  if (fijo) return;
  $('#g-mas').onclick = () => { editor.sel = editor.items.length - 1; agregarBloque(''); };
  $('#ia-gratis').onclick = () => rehacerConIa('gratis');
  $('#ia-claude').onclick = () => rehacerConIa('claude');
}

// ----- panel Plantillas: todos los tipos de diapositiva, dibujados con el estilo de la clase
const EJEMPLOS = {
  portada: { kicker: 'Sesión 1', titulo: 'Tu tema *aquí*', items: [{ texto: 'Idea 1' }, { texto: 'Idea 2' }] },
  pregunta: { kicker: 'Piensa un momento', titulo: '¿Por qué *importa* esto?', sub: 'El problema que resuelve la clase.' },
  idea: { kicker: 'Idea clave', titulo: 'Una idea *por diapositiva*', sub: 'Una frase corta que la explica.' },
  definicion: { kicker: 'Concepto', titulo: 'Término', sub: 'Qué significa, en una oración.', items: [{ texto: 'Ejemplo' }, { texto: 'Uso' }] },
  temario: { kicker: 'Hoy veremos', titulo: 'Temario', items: [{ texto: 'Primer tema' }, { texto: 'Segundo tema' }, { texto: 'Tercer tema' }, { texto: 'Práctica' }] },
  lista: { kicker: 'Antes de empezar', titulo: 'Tres *puntos*', items: [{ texto: 'Primer punto' }, { texto: 'Segundo punto' }, { texto: 'Tercer punto' }] },
  pasos: { kicker: 'Paso a paso', titulo: 'Cómo *hacerlo*', items: [{ texto: 'Abre' }, { texto: 'Configura' }, { texto: 'Guarda' }] },
  ruta: { kicker: 'Dónde está', titulo: 'Ve a *Configuración*', app: 'Aplicación', items: [{ texto: 'Menú' }, { texto: 'Configuración' }, { texto: 'Guardar' }] },
  flujo: { kicker: 'Proceso', titulo: 'De la *entrada* al resultado', tarjetas: [{ titulo: 'Entrada', texto: 'Lo que llega' }, { titulo: 'Proceso', texto: 'Lo que se hace' }, { titulo: 'Resultado', texto: 'Lo que sale' }] },
  codigo: { kicker: 'Ejemplo', titulo: 'Así se *escribe*', archivo: 'ejemplo.html', codigo: '<h1>Hola</h1>\n<p>Mi primera página</p>' },
  comparacion: { kicker: 'Compara', titulo: '*Antes* y después', izq: { etiqueta: 'ANTES', titulo: 'Sin orden', texto: 'Todo mezclado' }, der: { etiqueta: 'DESPUÉS', titulo: 'Con orden', texto: 'Cada cosa en su lugar' } },
  tarjetas: { kicker: 'Tres claves', titulo: 'Lo *esencial*', tarjetas: [{ titulo: 'Clave 1', texto: 'Breve' }, { titulo: 'Clave 2', texto: 'Clara' }, { titulo: 'Clave 3', texto: 'Útil' }] },
  dato: { kicker: 'Un número', dato: '3', titulo: 'pasos para *empezar*', sub: 'El dato que la voz explica.' },
  cierre: { kicker: 'Resumen', titulo: 'Lo que *aprendiste*', items: [{ texto: 'Primera idea' }, { texto: 'Segunda idea' }], reto: 'Tu reto para practicar', despedida: '¡Hasta la próxima!' },
  logo: { titulo: '¡Nos vemos en la *próxima clase*!', sub: 'Asistente docente' },
};
function pintarPlantillas(cont) {
  if (!editor.plantillas) {
    cont.innerHTML = `<div class="aviso-caja">${ico('info')}<span>Esta clase usa <b>diapositivas programadas</b> (código): no tiene plantillas.</span></div>`;
    return;
  }
  const it = editor.items[editor.sel];
  const actual = it && it.diapo && it.diapo.tipo;
  const tipos = TIPOS.filter(([v]) => v && v !== 'imagen');
  cont.innerHTML = `
    <p class="ed2-ayuda">Toca una plantilla para usarla en el <b>bloque ${dos(editor.sel + 1)}</b>. Con <b>+</b> agregas un bloque nuevo después.</p>
    <div class="plantillas">${tipos.map(([v, n]) => `<div class="plantilla ${actual === v ? 'activa' : ''}">
      <button class="plantilla-usar" data-tipo="${v}" aria-label="Usar ${esc(n)} en el bloque ${dos(editor.sel + 1)}" ${actual === v ? 'aria-current="true"' : ''}>
        <span class="plantilla-mini" data-ej="${v}"></span><span class="plantilla-nombre">${esc(n.replace(/\s*\(.*\)/, ''))}</span></button>
      <button class="plantilla-mas" data-nuevo="${v}" aria-label="Agregar un bloque nuevo con ${esc(n)}" title="Bloque nuevo con esta plantilla">${ico('mas', 15)}</button>
    </div>`).join('')}</div>`;
  const diseno = disenoClase();
  const op = diseno ? { estilo: diseno.estilo, tinte: diseno.tinte, indice: 0 } : {};
  $$('[data-ej]', cont).forEach(el => {
    const v = el.dataset.ej;
    pintarVista(el, actual === v ? it.diapo : { ...EJEMPLOS[v], tipo: v, ...(v === 'logo' ? { sub: `${editor.clase.avatar || 'Avatar'} · ${editor.clase.rol_avatar || 'Asistente docente'}` } : {}) }, op);
  });
  $$('[data-tipo]', cont).forEach(b => { b.onclick = () => usarPlantilla(b.dataset.tipo); });
  $$('[data-nuevo]', cont).forEach(b => { b.onclick = () => agregarBloque(b.dataset.nuevo); });
}

// ----- panel Diseño: estilo de toda la clase y variante de la diapositiva elegida
function pintarDiseno(cont) {
  if (!editor.plantillas || !motor) {
    cont.innerHTML = `<div class="aviso-caja">${ico('info')}<span>${editor.plantillas ? 'Cargando los diseños…' : 'Esta clase usa <b>diapositivas programadas</b> (código): su diseño está en el código.'}</span></div>`;
    return;
  }
  const c = editor.clase;
  const diseno = disenoClase();
  const conDiapo = editor.items.map(x => x.diapo).filter(d => d && d.tipo);
  const muestra = conDiapo.find(d => d.tipo !== 'imagen') || { ...EJEMPLOS.portada, tipo: 'portada' };
  const it = editor.items[editor.sel];
  const d = it && it.diapo && it.diapo.tipo ? it.diapo : null;
  const j = d ? conDiapo.indexOf(d) : -1;
  const vs = d && motor.VARIANTES[d.tipo];
  const chipTrans = (attr, v, nombre, activo) => `<button type="button" class="trans" ${attr}="${v}" aria-pressed="${activo}">${esc(nombre)}</button>`;
  const tarjeta = (attr, v, nombre, activo) => `<button class="estilo ${activo ? 'activo' : ''}" ${attr}="${v}" aria-pressed="${activo}"><span class="estilo-mini" data-m="${v}"></span><span class="estilo-nombre">${nombre}</span></button>`;
  cont.innerHTML = `
    <section class="ed2-sec">
      <h3>Estilo de toda la clase</h3>
      <p class="ed2-ayuda">Colores y letras de todas las diapositivas.</p>
      <div class="estilos" id="estilos">${[['', `Automático · ${motor.ESTILOS[diseno.estilo]}`], ...Object.entries(motor.ESTILOS)].map(([v, n]) => tarjeta('data-estilo', v, n, (c.estilo || '') === v)).join('')}</div>
      <button class="boton ancho" id="otro-diseno">${ico('chispas')}Otro diseño al azar</button>
    </section>
    <section class="ed2-sec">
      <h3>Variante del bloque ${dos(editor.sel + 1)}</h3>
      ${vs ? `<p class="ed2-ayuda">${esc(nombreTipo(d))}: la misma información con otro acomodo.</p>
      <div class="estilos" id="variantes">${[['', 'Automática'], ...Object.entries(vs)].map(([v, n]) => tarjeta('data-variante', v, n, (d.variante || '') === v)).join('')}</div>`
      : `<p class="ed2-ayuda">${d ? `«${esc(nombreTipo(d))}» tiene un solo acomodo.` : 'Este bloque sigue con la diapositiva anterior.'}</p>`}
    </section>
    <section class="ed2-sec">
      <h3>Transición entre diapositivas</h3>
      <p class="ed2-ayuda">Cómo pasa de una diapositiva a la siguiente, como en CapCut. Al elegir una, escuchas su sonido.</p>
      <div class="transiciones" id="trans-clase">${[['', `Automática · ${motor.TRANSICIONES[motor.elegirDiseno({ semilla: c.semilla, diapositivas: [] }).transicion]}`], ...Object.entries(motor.TRANSICIONES)].map(([v, n]) => chipTrans('data-trans', v, n, (c.transicion || '') === v)).join('')}</div>
      <label class="ed2-check"><input type="checkbox" id="trans-sonidos" ${c.sonidos === false ? '' : 'checked'}> Sonido en cada cambio de diapositiva</label>
    </section>
    <section class="ed2-sec">
      <h3>Transición del bloque ${dos(editor.sel + 1)}</h3>
      ${d && j > 0 ? `<p class="ed2-ayuda">Solo para esta diapositiva.</p>
      <div class="transiciones" id="trans-diapo">${[['', 'Igual que la clase'], ...Object.entries(motor.TRANSICIONES)].map(([v, n]) => chipTrans('data-trans-d', v, n, (d.transicion || '') === v)).join('')}</div>`
      : `<p class="ed2-ayuda">${d ? 'La primera diapositiva aparece sin transición.' : 'Este bloque sigue con la diapositiva anterior.'}</p>`}
    </section>`;
  $$('#estilos [data-m]', cont).forEach(el => pintarVista(el, muestra, { estilo: el.dataset.m || diseno.estilo, tinte: diseno.tinte, indice: 0, variante: diseno.variantes[conDiapo.indexOf(muestra)] }));
  if (vs) $$('#variantes [data-m]', cont).forEach(el => pintarVista(el, d, { estilo: diseno.estilo, tinte: diseno.tinte, indice: j, variante: el.dataset.m || diseno.variantes[j] }));
  $$('[data-estilo]', cont).forEach(b => {
    b.onclick = () => { c.estilo = b.dataset.estilo; sucio({ corte: true }); pintarMiniaturas(); pintarDiseno(cont); };
  });
  $$('[data-variante]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.variante) d.variante = b.dataset.variante; else delete d.variante;
      sucio({ corte: true });
      pintarMiniaturas();
      pintarProps();
      pintarDiseno(cont);
    };
  });
  // transiciones: la de toda la clase, la de esta diapositiva y el sonido (se escucha al elegir)
  const oir = tipo => { if (c.sonidos !== false && tipo) new Audio(`/api/sonido/${tipo}`).play().catch(() => {}); };
  $$('[data-trans]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.trans) c.transicion = b.dataset.trans; else delete c.transicion;
      sucio({ corte: true });
      oir(disenoClase().transicion);
      pintarDiseno(cont);
    };
  });
  $$('[data-trans-d]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.transD) d.transicion = b.dataset.transD; else delete d.transicion;
      sucio({ corte: true });
      oir(disenoClase().transiciones[j]);
      pintarDiseno(cont);
    };
  });
  $('#trans-sonidos', cont).onchange = e => {
    if (e.target.checked) delete c.sonidos; else c.sonidos = false;
    sucio();
    oir(e.target.checked && diseno.transicion);
  };
  // nueva semilla: otro estilo (si esta en automatico) y otra variante en cada diapositiva que no tenga una fija
  $('#otro-diseno').onclick = () => {
    c.semilla = Math.floor(Math.random() * 1e6);
    sucio({ corte: true });
    pintarMiniaturas();
    pintarDiseno(cont);
    aviso(`Diseño nuevo: ${motor.ESTILOS[disenoClase().estilo]}. Guarda si te gusta.`);
  };
}

// ----- atajos de teclado del editor (también llegan desde el video, que está en un iframe)
function teclaEditor(e) {
  if (!editor || !$('.ed2') || document.querySelector('dialog[open]')) return;
  const k = e.key;
  const ctrl = e.ctrlKey || e.metaKey;
  const campo = e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
  if (ctrl && !campo && k.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) rehacer(); else deshacer(); return; }
  if (ctrl && !campo && k.toLowerCase() === 'y') { e.preventDefault(); rehacer(); return; }
  if (campo) { if (k === 'Escape') e.target.blur(); return; }
  if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); duplicarBloque(); return; }
  if (ctrl || e.altKey) return;
  // la barra espaciadora sobre un botón lo pulsa (no hay que reproducir dos veces)
  if (k === ' ' && e.target.closest && e.target.closest('button, a, [role=button]')) return;
  const acciones = {
    ' ': alternar,
    ArrowLeft: () => buscar(editor.t - (e.shiftKey ? 5 : 1)),
    ArrowRight: () => buscar(editor.t + (e.shiftKey ? 5 : 1)),
    ArrowUp: () => saltarBloque(-1),
    ArrowDown: () => saltarBloque(1),
    Home: () => buscar(0),
    End: () => buscar(editor.tiempos.total),
    Delete: () => quitarBloque(),
    Backspace: () => quitarBloque(),
    s: dividirBloque,
    S: dividirBloque,
    e: alternarEditarEnPantalla,
    E: alternarEditarEnPantalla,
    '+': () => zoom(editor.zoom * 1.3),
    '=': () => zoom(editor.zoom * 1.3),
    '-': () => zoom(editor.zoom / 1.3),
    Escape: () => {
      const icoPop = $('#ed-ico-pop');
      const ctx = $('#ed-ctx');
      if ((icoPop && !icoPop.hidden) || (ctx && !ctx.hidden)) {
        const w = escenaWin();
        if (w && w.__cancelarEdicion) w.__cancelarEdicion();
        cerrarCtxEscena();
        return;
      }
      if (editor.pestana) abrirPanel('');
    },
  };
  if (!acciones[k]) return;
  e.preventDefault();
  acciones[k]();
}
document.addEventListener('keydown', teclaEditor);

// Pantalla completa del reproductor: amplía el escenario entero (video, subtítulo y controles).
// Si el navegador no la permite (algunos navegadores integrados la bloquean sin avisar),
// el escenario ocupa toda la ventana y se sale con Esc o con el mismo botón.
function pantallaCompletaActiva() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.querySelector('.ed2-escenario.en-ventana'));
}
function pintarBotonPantalla() {
  const b = $('#b-pantalla');
  if (!b) return;
  const activa = pantallaCompletaActiva();
  const txt = activa ? 'Salir de pantalla completa · Esc' : 'Pantalla completa';
  b.innerHTML = ico(activa ? 'reducir' : 'ampliar', 18);
  b.setAttribute('aria-label', activa ? 'Salir de pantalla completa' : 'Ver en pantalla completa');
  b.setAttribute('aria-pressed', String(activa));
  b.title = txt;
  b.dataset.tip = txt;
}
function salirPantallaCompleta() {
  const esc = $('.ed2-escenario');
  if (esc) esc.classList.remove('en-ventana');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
  pintarBotonPantalla();
}
function alternarPantallaCompleta() {
  const esc = $('.ed2-escenario');
  if (!esc) return;
  if (pantallaCompletaActiva()) return salirPantallaCompleta();
  const enVentana = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    esc.classList.add('en-ventana');
    pintarBotonPantalla();
  };
  const pedir = esc.requestFullscreen || esc.webkitRequestFullscreen;
  if (!pedir) return enVentana();
  try {
    const p = pedir.call(esc);
    if (p && p.catch) p.catch(enVentana);
  } catch { enVentana(); }
  setTimeout(enVentana, 400); // si el navegador ni la abre ni avisa
}
const cambioPantallaCompleta = () => { const esc = $('.ed2-escenario'); if (esc) esc.classList.remove('en-ventana'); pintarBotonPantalla(); };
document.addEventListener('fullscreenchange', cambioPantallaCompleta);
document.addEventListener('webkitfullscreenchange', cambioPantallaCompleta);
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !document.querySelector('.ed2-escenario.en-ventana')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  salirPantallaCompleta();
}, true);
document.addEventListener('pointerdown', e => {
  if (!editor || !$('.ed2')) return;
  if (e.target.closest && (e.target.closest('#ed-ctx') || e.target.closest('#ed-ico-pop') || e.target.closest('#b-editar-vivo'))) return;
  const ctx = $('#ed-ctx');
  const icoPop = $('#ed-ico-pop');
  if ((ctx && !ctx.hidden) || (icoPop && !icoPop.hidden)) {
    const w = escenaWin();
    if (w && w.__confirmarEdicion) w.__confirmarEdicion();
    cerrarCtxEscena();
  }
});
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || !e.data.escena || !editor || !$('.ed2')) return;
  if (e.data.escena === 'clic') alternar();
  if (e.data.escena === 'seleccion') pintarCtxEscena(e.data.info);
  if (e.data.escena === 'editar') aplicarEdicionEscena(e.data.info, e.data.valor, !!e.data.confirmar, false);
  if (e.data.escena === 'cancelar') aplicarEdicionEscena(e.data.info, e.data.valorOriginal, false, true);
  if (e.data.escena === 'efecto-caja') aplicarCajaEfecto(e.data.bloqueId, e.data.idx, e.data.caja, !!e.data.confirmar);
  if (e.data.escena === 'tecla') {
    if (e.data.ctrl && e.data.key.toLowerCase() === 's') { guardar().catch(err => aviso(err.message, true)); return; }
    teclaEditor({ key: e.data.key, shiftKey: e.data.shift, ctrlKey: e.data.ctrl, metaKey: false, altKey: false, target: document.body, preventDefault() { } });
  }
});

// ----- edición directa sobre la vista previa del video (Fase 1: textos, íconos, agenda, marco y cajas en láminas)
function pintarModoEdicion() {
  const b = $('#b-editar-vivo');
  if (!b || !editor) return;
  const on = !!editor.editarEnPantalla;
  b.setAttribute('aria-pressed', String(on));
  const txt = on ? 'Editar en pantalla (activo) · E' : 'Vista limpia (clic reproduce) · E';
  b.setAttribute('aria-label', txt);
  b.title = txt;
  b.dataset.tip = on ? 'Editar en pantalla · E' : 'Vista limpia · E';
  b.innerHTML = `${ico(on ? 'lapiz' : 'ojo', 15)}<span>${on ? 'Editar' : 'Vista limpia'}</span>`;
}
function alternarEditarEnPantalla() {
  if (!editor) return;
  editor.editarEnPantalla = !editor.editarEnPantalla;
  pintarModoEdicion();
  if (!editor.editarEnPantalla) cerrarCtxEscena();
  const w = escenaWin();
  if (w && w.__modoEdicion) w.__modoEdicion(editor.editarEnPantalla);
  aviso(editor.editarEnPantalla ? 'Edición en pantalla activa: haz clic en cualquier elemento del video' : 'Vista limpia: haz clic en el video para reproducir o pausar');
}
function cerrarCtxEscena() {
  if (editor) editor.ctxEscena = null;
  const ctx = $('#ed-ctx');
  const pop = $('#ed-ico-pop');
  if (ctx) { ctx.hidden = true; ctx.innerHTML = ''; }
  if (pop) { pop.hidden = true; pop.innerHTML = ''; }
}

const RETO_RE = /^\s*(tu\s+)?(reto|desaf[ií]o|tarea)\s*[:·.-]\s*/i;
function bloqueIdxDe(bloqueId) {
  if (!editor || !bloqueId) return editor ? editor.sel : -1;
  const i = editor.items.findIndex(x => x.id === bloqueId);
  return i >= 0 ? i : editor.sel;
}
function mutarDiapoCampo(d, info, valor, confirmar = true) {
  if (!d) return;
  const itemsActivos = () => (d.items || []).filter(x => x != null);
  const llenoT = x => x != null;
  const tarjetasActivas = () => (d.tarjetas || []).filter(llenoT);
  switch (info.campo) {
    case 'kicker': d.kicker = valor; break;
    case 'titulo': d.titulo = valor; break;
    case 'sub': d.sub = valor; break;
    case 'nota': d.nota = valor; break;
    case 'icono': d.icono = valor; break;
    case 'dato': d.dato = valor; break;
    case 'app': d.app = valor; break;
    case 'archivo': d.archivo = valor; break;
    case 'codigo': d.codigo = valor; break;
    case 'despedida': d.despedida = valor; break;
    case 'reto':
      d.reto = valor;
      if (confirmar && info.esLegacyReto && Array.isArray(d.items)) {
        const k = d.items.findIndex(x => x && x.texto && RETO_RE.test(x.texto));
        if (k >= 0) d.items.splice(k, 1);
      }
      break;
    case 'item': {
      const lista = itemsActivos();
      if (lista[info.idx]) lista[info.idx].texto = valor;
      d.items = confirmar ? lista.filter(x => x.texto && x.texto.trim()) : lista;
      break;
    }
    case 'item-icono': {
      const lista = itemsActivos();
      if (lista[info.idx]) {
        if (valor) lista[info.idx].icono = valor;
        else delete lista[info.idx].icono;
      }
      d.items = lista;
      break;
    }
    case 'tarjeta-titulo': {
      const lista = tarjetasActivas();
      if (lista[info.idx]) lista[info.idx].titulo = valor;
      d.tarjetas = confirmar ? lista.filter(x => String(x.titulo || x.texto || '').trim()) : lista;
      break;
    }
    case 'tarjeta-texto': {
      const lista = tarjetasActivas();
      if (lista[info.idx]) lista[info.idx].texto = valor;
      d.tarjetas = confirmar ? lista.filter(x => String(x.titulo || x.texto || '').trim()) : lista;
      break;
    }
    case 'tarjeta-icono': {
      const lista = tarjetasActivas();
      if (lista[info.idx]) {
        if (valor) lista[info.idx].icono = valor;
        else delete lista[info.idx].icono;
      }
      d.tarjetas = lista;
      break;
    }
    case 'izq-etiqueta': d.izq = { ...(d.izq || {}), etiqueta: valor }; break;
    case 'izq-titulo': d.izq = { ...(d.izq || {}), titulo: valor }; break;
    case 'izq-texto': d.izq = { ...(d.izq || {}), texto: valor }; break;
    case 'izq-icono':
      d.izq = { ...(d.izq || {}) };
      if (valor) d.izq.icono = valor; else delete d.izq.icono;
      break;
    case 'der-etiqueta': d.der = { ...(d.der || {}), etiqueta: valor }; break;
    case 'der-titulo': d.der = { ...(d.der || {}), titulo: valor }; break;
    case 'der-texto': d.der = { ...(d.der || {}), texto: valor }; break;
    case 'der-icono':
      d.der = { ...(d.der || {}) };
      if (valor) d.der.icono = valor; else delete d.der.icono;
      break;
    default: break;
  }
}

function aplicarEdicionEscena(info, valor, confirmar, cancelar) {
  if (!editor || !info) return;
  let idxBloque = -1;
  if (info.ambito === 'marco') {
    editor.clase[info.campo] = valor;
    if (editor.pestana === 'datos') {
      const inp = $(`#d-${info.campo}`);
      if (inp) inp.value = valor;
    }
  } else if (info.ambito === 'agenda') {
    if (editor.agenda[info.idx]) editor.agenda[info.idx].titulo = valor;
    if (editor.pestana === 'agenda') {
      const inp = $(`#agenda .fila[data-i="${info.idx}"] [data-k="titulo"]`);
      if (inp) inp.value = valor;
    }
  } else if (info.ambito === 'diapo') {
    idxBloque = bloqueIdxDe(info.bloqueId);
    const it = editor.items[idxBloque];
    if (!it || !it.diapo) return;
    mutarDiapoCampo(it.diapo, info, valor, confirmar);
  }

  if (cancelar) {
    if (idxBloque === editor.sel) pintarProps();
    return;
  }
  if (!confirmar) {
    // Mientras el usuario escribe: sincroniza campos simples sin rearmar el iframe
    if (info.ambito === 'diapo' && idxBloque === editor.sel) {
      const kDirecto = { kicker: 'kicker', titulo: 'titulo', sub: 'sub', nota: 'nota', dato: 'dato', app: 'app', archivo: 'archivo', codigo: 'codigo', reto: 'reto', despedida: 'despedida', 'izq-etiqueta': 'izq_etiqueta', 'izq-titulo': 'izq_titulo', 'izq-texto': 'izq_texto', 'der-etiqueta': 'der_etiqueta', 'der-titulo': 'der_titulo', 'der-texto': 'der_texto' }[info.campo];
      if (kDirecto) {
        const el = $(`#props [data-k="${kDirecto}"]`);
        if (el) el.value = valor;
      }
    }
    return;
  }
  sucio({ corte: true });
  programarEscena(0);
  if (idxBloque >= 0) {
    actualizarClip(idxBloque);
    pintarMiniaturas();
    if (idxBloque === editor.sel) pintarProps();
    if (editor.pestana === 'plantillas' || editor.pestana === 'diseno') pintarPestana();
  }
  if (info.ambito === 'agenda' && editor.pestana === 'agenda') pintarAgenda();
  if (info.ambito === 'marco') {
    pintarMiniaturas();
    if (editor.pestana === 'datos') pintarPestana();
  }
}

function aplicarCajaEfecto(bloqueId, idx, caja, confirmar) {
  if (!editor) return;
  const i = bloqueIdxDe(bloqueId);
  const it = editor.items[i];
  if (!it || !it.diapo || !Array.isArray(it.diapo.efectos) || !it.diapo.efectos[idx]) return;
  it.diapo.efectos[idx].caja = caja;
  if (!confirmar) return;
  sucio({ corte: true });
  programarEscena(0);
  if (i === editor.sel) pintarProps();
}

function posicionarFlotante(el, rectIframe, prefAbajo = false) {
  const escEl = $('.ed2-escenario');
  const frame = $('#escena');
  if (!el || !escEl || !frame) return;
  const rEsc = escEl.getBoundingClientRect();
  const rFr = frame.getBoundingClientRect();
  const objX = (rFr.left - rEsc.left) + (rectIframe ? rectIframe.x : rFr.width / 2);
  const objY = (rFr.top - rEsc.top) + (rectIframe ? rectIframe.y : 20);
  const objW = rectIframe ? rectIframe.w : 0;
  const objH = rectIframe ? rectIframe.h : 0;

  el.hidden = false;
  const w = el.offsetWidth || 280;
  const h = el.offsetHeight || 40;
  const margen = 12;
  let left = objX + (objW - w) / 2;
  left = Math.max(margen, Math.min(rEsc.width - w - margen, left));

  let top = prefAbajo ? (objY + objH + 10) : (objY - h - 10);
  if (!prefAbajo && top < 8) top = objY + objH + 10;
  if (top + h > rEsc.height - 64) top = Math.max(8, objY - h - 10);
  if (top + h > rEsc.height - 64) top = 10;

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function abrirSelectorIconos(info) {
  const pop = $('#ed-ico-pop');
  if (!pop || !motor || !motor.ICONOS) return;
  const actual = info.valorActual || '';
  const nombres = motor.NOMBRES_ICONOS || Object.keys(motor.ICONOS);
  const svgIco = n => `<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${motor.ICONOS[n] || ''}</svg>`;

  pop.innerHTML = `
    <div class="ed-ico-cab">
      <input type="search" id="ed-ico-q" placeholder="Buscar ícono…" aria-label="Buscar ícono" autocomplete="off">
      <button type="button" class="ed-ctx-btn ${!actual ? 'on' : ''}" id="ed-ico-auto" title="Elegir automáticamente según el texto">Auto</button>
      <button type="button" class="ed-ctx-x" id="ed-ico-cerrar" aria-label="Cerrar selector de íconos">${ico('x', 14)}</button>
    </div>
    <div class="ed-ico-grid" id="ed-ico-grid"></div>`;

  const elegir = nombre => {
    aplicarEdicionEscena(info, nombre, true, false);
    const w = escenaWin();
    if (w && w.__cancelarEdicion) w.__cancelarEdicion();
    cerrarCtxEscena();
  };

  const pintar = q => {
    const f = String(q || '').trim().toLowerCase();
    const lista = f ? nombres.filter(n => n.includes(f)) : nombres;
    $('#ed-ico-grid', pop).innerHTML = lista.map(n =>
      `<button type="button" class="ed-ico-item ${actual === n ? 'activo' : ''}" data-ico="${n}" title="${esc(n)}" aria-label="${esc(n)}">${svgIco(n)}<span>${esc(n)}</span></button>`
    ).join('') || '<p class="ed-ico-vacio">Sin coincidencias</p>';
    $$('.ed-ico-item', pop).forEach(b => { b.onclick = () => elegir(b.dataset.ico); });
  };
  pintar('');
  $('#ed-ico-auto', pop).onclick = () => elegir('');
  $('#ed-ico-cerrar', pop).onclick = () => { const w = escenaWin(); if (w && w.__cancelarEdicion) w.__cancelarEdicion(); cerrarCtxEscena(); };
  const qEl = $('#ed-ico-q', pop);
  qEl.oninput = () => pintar(qEl.value);
  qEl.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarCtxEscena(); } };

  posicionarFlotante(pop, info.rect, true);
  requestAnimationFrame(() => qEl.focus());
}

function pintarCtxEscena(info) {
  const ctx = $('#ed-ctx');
  const pop = $('#ed-ico-pop');
  if (!ctx || !editor || !editor.editarEnPantalla || editor.reproduciendo || !info) {
    cerrarCtxEscena();
    return;
  }
  editor.ctxEscena = info;
  if (pop) { pop.hidden = true; pop.innerHTML = ''; }

  if (info.tipoEd === 'icono') {
    ctx.hidden = true;
    abrirSelectorIconos(info);
    return;
  }

  const idxBloque = bloqueIdxDe(info.bloqueId);
  const it = idxBloque >= 0 ? editor.items[idxBloque] : null;
  const d = it && it.diapo;
  const partes = [`<span class="ed-ctx-etq">${esc(info.etiqueta)}</span>`];

  const confirmarAntes = () => { const w = escenaWin(); if (w && w.__confirmarEdicion) w.__confirmarEdicion(); };

  if (info.tipoEd === 'texto') {
    if (info.acento) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-acento" title="Resaltar la palabra elegida con *asteriscos*">${ico('chispas', 13)}Destacar</button>`);
    }
    if (info.ambito === 'diapo' && info.campo === 'item' && d) {
      const max = { pasos: 5, ruta: 5, temario: 8 }[d.tipo] || 8;
      const tot = (d.items || []).filter(x => x && x.texto).length;
      if (tot < max) partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-item" title="Agregar otro elemento después">${ico('mas', 13)}Otro</button>`);
      if (tot > 1) partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-del-item" aria-label="Quitar este elemento" title="Quitar este elemento">${ico('basura', 13)}</button>`);
    }
    if (info.ambito === 'diapo' && (info.campo === 'tarjeta-titulo' || info.campo === 'tarjeta-texto') && d) {
      const max = d.tipo === 'flujo' ? 5 : 4;
      const llenoT = x => x && String(x.titulo || x.texto || '').trim();
      const tot = (d.tarjetas || []).filter(llenoT).length;
      if (tot < max) partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-tarj" title="Agregar otra tarjeta">${ico('mas', 13)}${d.tipo === 'flujo' ? 'Etapa' : 'Tarjeta'}</button>`);
      if (tot > 1) partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-del-tarj" aria-label="Quitar esta tarjeta" title="Quitar">${ico('basura', 13)}</button>`);
    }
    if (info.ambito === 'agenda') {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-ag" title="Agregar punto a la agenda">${ico('mas', 13)}Punto</button>`);
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-ver-ag" title="Cambiar bloque de inicio en Agenda">${ico('lista', 13)}Inicio</button>`);
      if (editor.agenda.length > 0) partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-del-ag" aria-label="Quitar punto de agenda" title="Quitar punto">${ico('basura', 13)}</button>`);
    }
    if (info.ambito === 'marco' && info.campo === 'avatar' && !editor.clase.rol_avatar) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-rol" title="Agregar subtítulo de rol bajo el nombre">${ico('mas', 13)}Rol</button>`);
    }
    partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-listo" title="Confirmar texto (Enter)">${ico('check', 13)}Listo</button>`);
  } else if (info.tipoEd === 'camara') {
    partes[0] = '<span class="ed-ctx-etq">Avatar en cámara</span>';
    partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-cambiar-av">${ico('usuario', 13)}Cambiar avatar</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-nom-av">${ico('lapiz', 13)}Editar nombre</button>`);
  } else if (info.tipoEd === 'lamina' && d) {
    partes.push(`<button type="button" class="ed-ctx-btn" data-add-ef="foco" title="Enmarca una zona y oscurece el resto">+ Foco</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" data-add-ef="numero" title="Enumera y enmarca un punto">+ Número</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" data-add-ef="resaltar" title="Resalta una línea como plumón">+ Resaltar</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" data-add-ef="zoom" title="Acerca una zona de la lámina">+ Zoom</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-reemp-lam" title="Subir otra imagen para esta lámina">${ico('imagen', 13)}Reemplazar</button>`);
  } else if (info.tipoEd === 'efecto' && d && d.efectos && d.efectos[info.idx]) {
    const ef = d.efectos[info.idx];
    partes.push(`<select class="ed-ctx-sel" id="ctx-ef-tipo" aria-label="Tipo de efecto">
      ${[['foco', 'Foco'], ['numero', 'Número'], ['resaltar', 'Resaltar'], ['zoom', 'Zoom']].map(([v, n]) => `<option value="${v}" ${ef.tipo === v ? 'selected' : ''}>${n}</option>`).join('')}
    </select>`);
    partes.push(`<input type="text" class="ed-ctx-inp" id="ctx-ef-cuando" value="${esc(ef.cuando || '')}" placeholder="Cuando dice…" aria-label="Palabra que activa este efecto">`);
    partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-ef-del" aria-label="Quitar este efecto" title="Quitar efecto">${ico('basura', 13)}</button>`);
  } else if (info.tipoEd === 'fondo' && d) {
    partes[0] = `<span class="ed-ctx-etq">${esc(nombreTipo(d) || 'Diapositiva')}</span>`;
    const vs = motor && motor.VARIANTES && motor.VARIANTES[d.tipo];
    if (vs) {
      partes.push(`<select class="ed-ctx-sel" id="ctx-var" aria-label="Variante visual">
        <option value="" ${!d.variante ? 'selected' : ''}>Variante: auto</option>
        ${Object.entries(vs).map(([v, n]) => `<option value="${v}" ${d.variante === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}
      </select>`);
    }
    if (!d.sub && d.tipo !== 'imagen') partes.push(`<button type="button" class="ed-ctx-btn" data-add-campo="sub">${ico('mas', 13)}${d.tipo === 'logo' ? 'Firma' : 'Subtítulo'}</button>`);
    if (!d.nota && d.tipo !== 'portada' && d.tipo !== 'imagen') partes.push(`<button type="button" class="ed-ctx-btn" data-add-campo="nota">${ico('mas', 13)}Nota</button>`);
    if (d.tipo === 'cierre' && !d.reto && !(motor && motor.partesCierre(d).reto)) partes.push(`<button type="button" class="ed-ctx-btn" data-add-campo="reto">${ico('mas', 13)}Reto</button>`);
    if (['lista', 'pasos', 'temario', 'ruta', 'portada', 'definicion', 'cierre'].includes(d.tipo)) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-item">${ico('mas', 13)}${['portada', 'definicion'].includes(d.tipo) ? 'Etiqueta' : 'Punto'}</button>`);
    }
    if (['tarjetas', 'flujo'].includes(d.tipo)) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-tarj">${ico('mas', 13)}${d.tipo === 'flujo' ? 'Etapa' : 'Tarjeta'}</button>`);
    }
    if (info.hayOcultos) {
      partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-ver-todo" title="Avanza al instante donde ya aparecieron todos los elementos">${ico('ojo', 13)}Ver completa</button>`);
    }
    partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-plantillas">${ico('capas', 13)}Plantillas</button>`);
  }

  partes.push(`<button type="button" class="ed-ctx-x" id="ctx-cerrar" aria-label="Cerrar barra">${ico('x', 13)}</button>`);
  ctx.innerHTML = partes.join('');
  posicionarFlotante(ctx, info.rect, info.tipoEd === 'fondo' || info.tipoEd === 'lamina');

  // Enlaces de botones
  const bCerrar = $('#ctx-cerrar', ctx);
  if (bCerrar) bCerrar.onclick = () => { const w = escenaWin(); if (w && w.__cancelarEdicion) w.__cancelarEdicion(); cerrarCtxEscena(); };

  const bCambiarAv = $('#ctx-cambiar-av', ctx);
  if (bCambiarAv) bCambiarAv.onclick = () => { const w = escenaWin(); if (w && w.__cancelarEdicion) w.__cancelarEdicion(); cerrarCtxEscena(); abrirPanel('avatar'); };
  const bNomAv = $('#ctx-nom-av', ctx);
  if (bNomAv) bNomAv.onclick = () => {
    const w = escenaWin();
    const campo = (editor.tiempos && editor.tiempos.camara && editor.clase.docente) ? 'docente' : 'avatar';
    if (w && w.__abrirEditable) w.__abrirEditable('marco', null, campo, -1);
  };

  const bAcento = $('#ctx-acento', ctx);
  if (bAcento) {
    bAcento.onmousedown = e => e.preventDefault();
    bAcento.onclick = () => { const w = escenaWin(); if (w && w.__envolverAcento) w.__envolverAcento(); };
  }
  const bListo = $('#ctx-listo', ctx);
  if (bListo) {
    bListo.onmousedown = e => e.preventDefault();
    bListo.onclick = () => { confirmarAntes(); cerrarCtxEscena(); };
  }

  const bMasItem = $('#ctx-mas-item', ctx);
  if (bMasItem && d) {
    bMasItem.onclick = () => {
      confirmarAntes();
      const lista = (d.items || []).filter(x => x && x.texto);
      const pos = info.campo === 'item' && info.idx >= 0 ? info.idx + 1 : lista.length;
      lista.splice(pos, 0, { texto: 'Nuevo punto', cuando: '' });
      d.items = lista;
      editor.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: 'item', idx: pos };
      if (idxBloque >= 0 && editor.ts[idxBloque]) buscar(Math.max(editor.t, editor.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  }
  const bDelItem = $('#ctx-del-item', ctx);
  if (bDelItem && d) {
    bDelItem.onclick = () => {
      confirmarAntes();
      const lista = (d.items || []).filter(x => x && x.texto);
      if (lista.length <= 1) return;
      lista.splice(info.idx, 1);
      d.items = lista;
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
      cerrarCtxEscena();
    };
  }
  const bMasTarj = $('#ctx-mas-tarj', ctx);
  if (bMasTarj && d) {
    bMasTarj.onclick = () => {
      confirmarAntes();
      const llenoT = x => x && String(x.titulo || x.texto || '').trim();
      const lista = (d.tarjetas || []).filter(llenoT);
      const pos = info.idx >= 0 ? info.idx + 1 : lista.length;
      lista.splice(pos, 0, { titulo: 'Nueva idea', texto: 'Descripción breve', cuando: '' });
      d.tarjetas = lista;
      editor.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: 'tarjeta-titulo', idx: pos };
      if (idxBloque >= 0 && editor.ts[idxBloque]) buscar(Math.max(editor.t, editor.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  }
  const bDelTarj = $('#ctx-del-tarj', ctx);
  if (bDelTarj && d) {
    bDelTarj.onclick = () => {
      confirmarAntes();
      const llenoT = x => x && String(x.titulo || x.texto || '').trim();
      const lista = (d.tarjetas || []).filter(llenoT);
      if (lista.length <= 1) return;
      lista.splice(info.idx, 1);
      d.tarjetas = lista;
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
      cerrarCtxEscena();
    };
  }
  const bMasAg = $('#ctx-mas-ag', ctx);
  if (bMasAg) {
    bMasAg.onclick = () => {
      confirmarAntes();
      const pos = info.idx + 1;
      const desde = (editor.items[editor.sel] && editor.items[editor.sel].id) || (editor.items[0] && editor.items[0].id);
      editor.agenda.splice(pos, 0, { titulo: 'Nuevo tema', desde });
      editor.abrirTrasArmar = { ambito: 'agenda', bloqueId: null, campo: 'agenda', idx: pos };
      sucio({ corte: true });
      programarEscena(0);
      if (editor.pestana === 'agenda') pintarAgenda();
    };
  }
  const bVerAg = $('#ctx-ver-ag', ctx);
  if (bVerAg) bVerAg.onclick = () => { confirmarAntes(); cerrarCtxEscena(); abrirPanel('agenda'); };
  const bDelAg = $('#ctx-del-ag', ctx);
  if (bDelAg) {
    bDelAg.onclick = () => {
      confirmarAntes();
      editor.agenda.splice(info.idx, 1);
      sucio({ corte: true });
      programarEscena(0);
      if (editor.pestana === 'agenda') pintarAgenda();
      cerrarCtxEscena();
    };
  }
  const bMasRol = $('#ctx-mas-rol', ctx);
  if (bMasRol) {
    bMasRol.onclick = () => {
      confirmarAntes();
      editor.clase.rol_avatar = 'Asistente docente';
      editor.abrirTrasArmar = { ambito: 'marco', bloqueId: null, campo: 'rol_avatar', idx: -1 };
      sucio({ corte: true });
      programarEscena(0);
    };
  }
  $$('[data-add-campo]', ctx).forEach(b => {
    b.onclick = () => {
      if (!d) return;
      const c = b.dataset.addCampo;
      const ejemplos = { sub: 'Subtítulo de apoyo', nota: 'Nota aclaratoria', reto: 'Tu reto para practicar' };
      d[c] = ejemplos[c] || 'Texto';
      editor.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: c, idx: -1 };
      if (idxBloque >= 0 && editor.ts[idxBloque]) buscar(Math.max(editor.t, editor.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  });
  const selVar = $('#ctx-var', ctx);
  if (selVar && d) {
    selVar.onchange = () => {
      if (selVar.value) d.variante = selVar.value; else delete d.variante;
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
      if (editor.pestana === 'diseno') pintarPestana();
    };
  }
  const bVerTodo = $('#ctx-ver-todo', ctx);
  if (bVerTodo && idxBloque >= 0 && editor.ts[idxBloque]) {
    bVerTodo.onclick = () => {
      const [a, z] = editor.ts[idxBloque];
      buscar(Math.max(a + 0.2, z - 0.12));
      cerrarCtxEscena();
    };
  }
  const bPlant = $('#ctx-plantillas', ctx);
  if (bPlant) bPlant.onclick = () => { cerrarCtxEscena(); abrirPanel('plantillas'); };

  // Acciones de lámina (imagen) y efectos visuales
  $$('[data-add-ef]', ctx).forEach(b => {
    b.onclick = () => {
      if (!d) return;
      d.efectos = Array.isArray(d.efectos) ? d.efectos : [];
      const off = (d.efectos.length % 4) * 5;
      const tipo = b.dataset.addEf;
      const caja = tipo === 'resaltar' ? [18 + off, 36 + off, 46, 8] : [22 + off, 20 + off, 44, 30];
      d.efectos.push({ tipo, caja, cuando: '' });
      const nuevoIdx = d.efectos.length - 1;
      editor.abrirTrasArmar = { efecto: nuevoIdx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === editor.sel) pintarProps();
    };
  });
  const bReempLam = $('#ctx-reemp-lam', ctx);
  if (bReempLam) {
    bReempLam.onclick = () => {
      const inp = $('#ed-lamina-file');
      if (!inp) return;
      inp.dataset.bloqueIdx = String(idxBloque);
      inp.click();
    };
  }
  const selEfTipo = $('#ctx-ef-tipo', ctx);
  if (selEfTipo && d && d.efectos && d.efectos[info.idx]) {
    selEfTipo.onchange = () => {
      d.efectos[info.idx].tipo = selEfTipo.value;
      editor.abrirTrasArmar = { efecto: info.idx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === editor.sel) pintarProps();
    };
  }
  const inpEfCuando = $('#ctx-ef-cuando', ctx);
  if (inpEfCuando && d && d.efectos && d.efectos[info.idx]) {
    inpEfCuando.onchange = () => {
      d.efectos[info.idx].cuando = inpEfCuando.value.trim();
      editor.abrirTrasArmar = { efecto: info.idx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === editor.sel) pintarProps();
    };
    inpEfCuando.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); inpEfCuando.blur(); }
      if (e.key === 'Escape') { e.stopPropagation(); cerrarCtxEscena(); }
    };
  }
  const bEfDel = $('#ctx-ef-del', ctx);
  if (bEfDel && d && d.efectos) {
    bEfDel.onclick = () => {
      d.efectos.splice(info.idx, 1);
      if (!d.efectos.length) delete d.efectos;
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === editor.sel) pintarProps();
      cerrarCtxEscena();
    };
  }
}

// las cajas de texto del editor crecen con su contenido (sin barras de desplazamiento)
function crecer(t) { if (!t) return; t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }

const nombreTipo = d => (TIPOS.find(([v]) => v === ((d && d.tipo) || '')) || ['', ''])[1].replace(/—/g, '').trim();

// Vista «Así se verá»: el mismo HTML y CSS que dibujan el video (motor/diapos-auto.js y motor/plantilla.css), a escala
// y con todo visible (sin animar). Va en un shadow DOM para que los estilos del video y los de la web no se mezclen.
let motor = null;   // { htmlDiapo, NOMBRES_ICONOS, hoja } cuando ya cargo
let cargandoMotor = null;
function cargarMotor() {
  cargandoMotor = cargandoMotor || Promise.all([import('/motor/diapos-auto.js'), fetch('/motor/plantilla.css').then(r => r.text()), import('/motor/robot.js')])
    .then(([m, css, rb]) => {
      const hoja = new CSSStyleSheet();
      hoja.replaceSync(css.replace(/:root\b/g, ':host') + m.ESTILO_AUTO + `
        :host { display: block; position: relative; }
        .escena { position: absolute; left: 0; top: 0; width: 1440px; height: 810px; transform-origin: 0 0; transform: scale(var(--k, .3));
          background: var(--papel); overflow: hidden; font-family: var(--sans); color: var(--tinta); }
        .sin-titulo .titulo { opacity: .3; }`);
      motor = { ...m, crearRobot: rb.crearRobot, hoja };
      return motor;
    })
    .catch(e => { cargandoMotor = null; throw e; });
  return cargandoMotor;
}
const escalas = new ResizeObserver(lista => lista.forEach(e => e.target.style.setProperty('--k', e.contentRect.width / 1440)));
const urlLamina = rel => `/clases/${editor.slug}/${rel}?v=${editor.version}`;

function pintarVista(cont, d, diseno = {}) {
  if (!d || !d.tipo) { cont.innerHTML = `<div class="md md-vacia"><span>${ico('capas')}Continúa ${editor.laminas ? 'la lámina' : 'la diapositiva'} anterior</span></div>`; return; }
  const banda = esc(editor.clase.banda || editor.clase.curso || '');
  if (d.tipo === 'imagen') {
    cont.innerHTML = `<div class="md md-imagen"><div class="md-area">${d.imagen ? `<img src="${esc(urlLamina(d.imagen))}" alt="" loading="lazy">` : ''}</div>
      <div class="md-banda"><b>USS</b><span>${banda}</span></div></div>`;
    return;
  }
  if (!motor) { cont.innerHTML = '<div class="md md-vacia"><span>Preparando la vista…</span></div>'; return; }
  let host = cont.querySelector('.md-vivo');
  if (!host) {
    cont.innerHTML = '<div class="md md-vivo"></div>';
    host = cont.firstChild;
    host.attachShadow({ mode: 'open' }).adoptedStyleSheets = [motor.hoja];
    escalas.observe(host);
  }
  const logo = estado.logo ? '/marca/logo.png' : '';
  const sinTitulo = !d.titulo && d.tipo !== 'logo';
  const r = motor.htmlDiapo(sinTitulo ? { ...d, titulo: 'Título de la diapositiva' } : d, { logo, institucion: editor.clase.institucion, ...diseno });
  host.shadowRoot.innerHTML = `<div class="escena${sinTitulo ? ' sin-titulo' : ''}"><div id="diapos"><section class="diapo ${r.clase}">${r.html}</section></div>
    <div id="banda"><div class="banda-logo">${logo ? `<img id="logo" src="${logo}" alt="">` : '<span class="logo-texto"><b>USS</b><small>Universidad<br>Señor de Sipán</small></span>'}</div>
    <div id="banda-der">${banda}</div></div></div>`;
}

// tipos con etiqueta superior, titulo y subtitulo (todos menos "logo" e "imagen")
const CON_TEXTO = 'portada pregunta idea definicion temario lista pasos ruta flujo codigo comparacion tarjetas dato cierre';
function edDiapo(d, i) {
  d = d || {};
  const lineas = (arr, f) => (arr || []).map(f).join('\n');
  const campo = (tipos, html) => `<div data-tipos="${tipos}">${html}</div>`;
  const inp = (k, v, ph = '') => `<input type="text" id="${k}-${i}" data-k="${k}" value="${esc(v)}" placeholder="${esc(ph)}">`;
  const lbl = (k, texto, ayuda = '') => `<label for="${k}-${i}">${texto}${ayuda ? ` <span class="ayuda">${ayuda}</span>` : ''}</label>`;
  // "Lámina (imagen)" solo aparece en los bloques que tienen una lamina subida
  const tipos = TIPOS.filter(([v]) => v !== 'imagen' || d.tipo === 'imagen');
  return `<div class="diapo-ed">
    ${lbl('tipo', editor.laminas ? 'Lámina o diapositiva' : 'Diapositiva')}
    <select id="tipo-${i}" data-k="tipo">${tipos.map(([v, n]) => `<option value="${v}" ${v === (d.tipo || '') ? 'selected' : ''}>${n}</option>`).join('')}</select>
    ${d.tipo === 'imagen' ? campo('imagen', `<input type="hidden" data-k="imagen" value="${esc(d.imagen)}">
      <input type="hidden" data-k="efectos" value="${esc(JSON.stringify(d.efectos || []))}">
      <p class="ayuda" style="margin:10px 0 0" data-resumen-efectos>${resumenEfectos(d.efectos)}</p>
      ${(d.efectos || []).length ? `<button type="button" class="boton chico" data-quitar-efectos style="margin-top:6px">${ico('x', 14)}Quitar efectos</button>` : ''}
      <label class="soltar chico" style="margin-top:12px"><input type="file" data-lamina accept="image/png,image/jpeg,image/webp">
        <span class="modo-ico">${ico('imagen', 16)}</span><span><b>Reemplazar esta lámina</b><small>${esc(d.imagen)} · PNG o JPG</small></span></label>`) : ''}
    ${campo(CON_TEXTO, `${lbl('kicker', 'Etiqueta superior')}${inp('kicker', d.kicker, 'Ej.: Paso 1 · El DNS')}`)}
    ${campo(`${CON_TEXTO} logo`, `${lbl('titulo', d.tipo === 'logo' ? 'Despedida' : 'Título', 'máx. 7 palabras · *clave* destacada')}${inp('titulo', d.titulo, d.tipo === 'logo' ? '¡Nos vemos en la *próxima sesión*!' : 'Ej.: Semántica = *significado*')}`)}
    ${campo(`${CON_TEXTO} logo`, `${lbl('sub', d.tipo === 'logo' ? 'Firma' : d.tipo === 'definicion' ? 'Definición o logro' : 'Subtítulo')}${inp('sub', d.sub, d.tipo === 'logo' ? 'SIPANCITOBOT · Asistente docente IA' : '')}`)}
    ${campo('portada idea definicion cierre', `${lbl('icono', 'Icono', 'vacío = lo elige según el texto')}<select id="icono-${i}" data-k="icono">
      <option value="">Automático</option>${(motor ? motor.NOMBRES_ICONOS : d.icono ? [d.icono] : []).map(n => `<option value="${n}" ${n === d.icono ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
    ${motor ? Object.entries(motor.VARIANTES).map(([t, vs]) => campo(t, `${lbl(`variante-${t}`, 'Variante', 'automática = la elige «Otro diseño»')}
      <select id="variante-${t}-${i}" data-k="variante-${t}"><option value="">Automática</option>${Object.entries(vs).map(([v, n]) =>
    `<option value="${v}" ${d.tipo === t && d.variante === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`)).join('') : ''}
    ${campo('dato', `${lbl('dato', 'Dato grande')}${inp('dato', d.dato, 'Ej.: 404')}`)}
    ${campo('portada definicion', `${lbl('chips', 'Etiquetas', 'una por línea')}<textarea id="chips-${i}" data-k="chips" rows="3">${esc(lineas(d.items, x => x.texto))}</textarea>`)}
    ${campo('ruta', `${lbl('app', 'Aplicación', 'se ve en la barra de la ventana')}${inp('app', d.app, 'Ej.: Gmail · Configuración')}`)}
    ${campo('lista pasos temario ruta cierre', `${lbl('items', d.tipo === 'ruta' ? 'Botones o menús, en orden' : 'Puntos', 'uno por línea · «texto | palabra que dice la voz | icono»')}
      <textarea id="items-${i}" data-k="items" rows="4">${esc(lineas(d.items, x => [x.texto, x.cuando, x.icono].join(' | ').replace(/( \| )+$/, '')))}</textarea>`)}
    ${campo('codigo', `${lbl('archivo', 'Nombre de la ventana', 'opcional')}${inp('archivo', d.archivo, 'Ej.: index.html · Buscar en Gmail')}
      ${lbl('codigo', 'Código o texto', 'máx. 14 líneas')}<textarea id="codigo-${i}" class="mono" data-k="codigo" rows="7" spellcheck="false">${esc(d.codigo)}</textarea>`)}
    ${campo('comparacion', `<div class="campos2"><div>${lbl('izq_etiqueta', 'Izquierda · etiqueta')}${inp('izq_etiqueta', d.izq && d.izq.etiqueta, 'SIN')}
      ${lbl('izq_titulo', 'Izquierda · título')}${inp('izq_titulo', d.izq && d.izq.titulo)}${lbl('izq_texto', 'Izquierda · texto')}${inp('izq_texto', d.izq && d.izq.texto)}</div>
      <div>${lbl('der_etiqueta', 'Derecha · etiqueta')}${inp('der_etiqueta', d.der && d.der.etiqueta, 'CON')}${lbl('der_titulo', 'Derecha · título')}${inp('der_titulo', d.der && d.der.titulo)}
      ${lbl('der_texto', 'Derecha · texto')}${inp('der_texto', d.der && d.der.texto)}</div></div>
      ${['izq', 'der'].flatMap(l => ['cuando', 'icono'].map(k => `<input type="hidden" data-k="${l}_${k}" value="${esc((d[l] && d[l][k]) || '')}">`)).join('')}`)}
    ${campo('tarjetas flujo', `${lbl('tarjetas', d.tipo === 'flujo' ? 'Etapas, en orden' : 'Tarjetas', 'una por línea: «título | texto | palabra | icono»')}
      <textarea id="tarjetas-${i}" data-k="tarjetas" rows="4">${esc(lineas(d.tarjetas, x => [x.titulo, x.texto, x.cuando, x.icono].join(' | ').replace(/( \| )+$/, '')))}</textarea>`)}
    ${campo('cierre', `${lbl('reto', 'Reto', 'opcional · se ve en una tarjeta oscura')}${inp('reto', d.reto, 'Ej.: Crea tu firma y dos etiquetas')}`)}
    ${campo('cierre', `${lbl('despedida', 'Despedida')}${inp('despedida', d.despedida, '¡Nos vemos en la próxima clase!')}`)}
    ${campo('pregunta idea definicion temario lista pasos ruta flujo codigo comparacion tarjetas dato cierre logo', `${lbl('nota', 'Nota al pie', 'opcional')}${inp('nota', d.nota)}`)}
  </div>`;
}

// "3 efectos: 2 números y 1 foco, cuando la voz dice «primero», «segundo»…"
function resumenEfectos(efectos) {
  const lista = efectos || [];
  if (!lista.length) return 'Sin efectos: la lámina se ve completa con un acercamiento lento.';
  const nombres = { numero: ['número', 'números'], foco: ['foco', 'focos'], resaltar: ['resaltado', 'resaltados'], zoom: ['zoom', 'zooms'] };
  const cuenta = {};
  for (const e of lista) cuenta[e.tipo] = (cuenta[e.tipo] || 0) + 1;
  const partes = Object.entries(cuenta).map(([t, n]) => `${n} ${(nombres[t] || [t, t])[n === 1 ? 0 : 1]}`);
  const cuando = lista.map(e => e.cuando).filter(Boolean).slice(0, 4).map(c => `«${c}»`).join(', ');
  return `${lista.length} efecto${lista.length === 1 ? '' : 's'}: ${partes.join(', ')}${cuando ? `, cuando la voz dice ${cuando}` : ''}.`;
}

function visibles(ed) {
  const tipo = $('[data-k=tipo]', ed).value;
  $$('[data-tipos]', ed).forEach(x => x.classList.toggle('oculto', !tipo || !x.dataset.tipos.split(' ').includes(tipo)));
}

function leerDiapo(ed) {
  const v = k => { const el = $(`[data-k=${k}]`, ed); return el ? el.value.trim() : ''; };
  const tipo = v('tipo');
  if (!tipo) return null;
  if (tipo === 'imagen') {
    let efectos = [];
    try { efectos = JSON.parse(v('efectos') || '[]'); } catch { /* sin efectos */ }
    return { tipo, imagen: v('imagen'), ...(efectos.length ? { efectos } : {}) };
  }
  const partes = l => l.split('|').map(x => x.trim());
  const filas = k => v(k).split('\n').map(x => x.trim()).filter(Boolean);
  const d = {
    tipo, variante: v(`variante-${tipo}`), kicker: v('kicker'), titulo: v('titulo'), sub: v('sub'), nota: v('nota'), icono: v('icono'), dato: v('dato'), reto: v('reto'),
    despedida: v('despedida'), archivo: v('archivo'), app: v('app'), codigo: $('[data-k=codigo]', ed).value
  };
  const conIcono = icono => (icono ? { icono } : {});
  d.items = ['portada', 'definicion'].includes(tipo) ? filas('chips').map(texto => ({ texto, cuando: '' }))
    : filas('items').map(l => { const [texto, cuando = '', icono = ''] = partes(l); return { texto, cuando, ...conIcono(icono) }; });
  d.tarjetas = filas('tarjetas').map(l => { const [titulo, texto = '', cuando = '', icono = ''] = partes(l); return { titulo, texto, cuando, ...conIcono(icono) }; });
  const lado = l => ({ etiqueta: v(`${l}_etiqueta`), titulo: v(`${l}_titulo`), texto: v(`${l}_texto`), cuando: v(`${l}_cuando`), ...conIcono(v(`${l}_icono`)) });
  d.izq = lado('izq');
  d.der = lado('der');
  return d;
}

// ----- pestaña: agenda y pronunciacion
function pintarAgendaPron(cont) {
  cont.innerHTML = `
    <section class="panel">
      <div class="panel-cab"><div><h2>Agenda</h2><p class="muted">Aparece en la columna derecha del video y avanza sola. De 3 a 6 puntos cortos.</p></div>
        <div class="acciones"><button class="boton chico" id="mas-agenda">${ico('mas', 14)}Punto</button></div></div>
      <div id="agenda" class="filas"></div>
    </section>
    <section class="panel">
      <div class="panel-cab"><div><h2>Pronunciación</h2><p class="muted">Cómo debe leer la voz las siglas o palabras en inglés. No cambia lo que se ve.</p></div>
        <div class="acciones"><button class="boton chico" id="mas-pron">${ico('mas', 14)}Palabra</button></div></div>
      <div id="pron" class="filas"></div>
    </section>`;
  pintarAgenda();
  pintarPron();
  $('#mas-agenda').onclick = () => { editor.agenda.push({ titulo: '', desde: editor.items[0] && editor.items[0].id }); sucio(); pintarAgenda(); $$('#agenda input').pop().focus(); };
  $('#mas-pron').onclick = () => { editor.pron.push({ escrito: '', dice: '' }); sucio(); pintarPron(); $$('#pron input').at(-2).focus(); };
}

function opcionesBloques(sel) {
  return editor.items.map((it, i) => `<option value="${esc(it.id)}" ${it.id === sel ? 'selected' : ''}>Bloque ${dos(i + 1)} · ${esc(it.texto.split(/\s+/).slice(0, 4).join(' '))}…</option>`).join('');
}
function pintarAgenda() {
  $('#agenda').innerHTML = editor.agenda.map((a, i) => `<div class="fila" data-i="${i}">
    <span class="n">${i + 1}</span>
    <input type="text" data-k="titulo" value="${esc(a.titulo)}" placeholder="Título corto (máx. 24 letras)" maxlength="30" aria-label="Punto ${i + 1} de la agenda">
    <select data-k="desde" aria-label="Bloque donde empieza">${opcionesBloques(a.desde)}</select>
    <button class="icono-boton peligro" data-acc="x" aria-label="Quitar punto">${ico('basura')}</button></div>`).join('')
    || '<div class="sin-filas">Sin agenda: la columna derecha del video queda vacía.</div>';
  $$('#agenda .fila').forEach(f => {
    const a = editor.agenda[+f.dataset.i];
    f.oninput = f.onchange = () => { if (!f.isConnected) return; a.titulo = $('[data-k=titulo]', f).value; a.desde = $('[data-k=desde]', f).value; sucio(); };
    $('[data-acc]', f).onclick = () => { editor.agenda.splice(+f.dataset.i, 1); sucio(); pintarAgenda(); };
  });
}
function pintarPron() {
  $('#pron').innerHTML = editor.pron.map((p, i) => `<div class="fila pron" data-i="${i}">
    <input type="text" class="mono" data-k="escrito" value="${esc(p.escrito)}" placeholder="Se escribe (ej.: CSS)" aria-label="Se escribe">
    <span class="flecha">${ico('flecha')}</span>
    <input type="text" data-k="dice" value="${esc(p.dice)}" placeholder="Se dice (ej.: ce ese ese)" aria-label="Se dice">
    <button class="icono-boton peligro" data-acc="x" aria-label="Quitar palabra">${ico('basura')}</button></div>`).join('')
    || '<div class="sin-filas">Sin palabras especiales.</div>';
  $$('#pron .fila').forEach(f => {
    const p = editor.pron[+f.dataset.i];
    f.oninput = () => { p.escrito = $('[data-k=escrito]', f).value; p.dice = $('[data-k=dice]', f).value; sucio(); };
    $('[data-acc]', f).onclick = () => { editor.pron.splice(+f.dataset.i, 1); sucio(); pintarPron(); };
  });
}

async function rehacerConIa(modo) {
  const conLaminas = editor.laminas;
  const ok = await confirmar(conLaminas
    ? { titulo: 'Reescribir la voz leyendo las láminas', texto: 'La IA vuelve a mirar cada lámina y reemplaza lo que dice la voz, la agenda y la pronunciación. Tus láminas no cambian.', boton: 'Reescribir la voz' }
    : { titulo: 'Rehacer las diapositivas con IA', texto: 'La IA reemplaza las diapositivas, la agenda y la pronunciación. Tu guion no cambia.', boton: 'Rehacer diapositivas' });
  if (!ok) return;
  try { await guardar(true); } catch (e) { aviso(e.message, true); return; }
  const b = $(`#ia-${modo}`);
  b.disabled = true;
  b.innerHTML = '<span class="anillo-carga" style="width:14px;height:14px;border-width:2px"></span>Trabajando…';
  try {
    const r = await api(`/api/clases/${editor.slug}/ia`, { method: 'POST', body: JSON.stringify({ modo, laminas: conLaminas }) });
    editor.clase = r.clase;
    prepararItems();
    editor.sucio = false;
    fotoGuardada();
    pintarTodo();
    aviso(r.aviso || (conLaminas ? 'Voz nueva lista: revísala' : 'Diapositivas nuevas listas: revísalas'), !!r.aviso);
  } catch (e) { aviso(e.message, true); pintarPestana(); }
}

// Reemplaza la imagen de una lamina (se manda en JPG, como las que se suben al crear la clase)
async function reemplazarLamina(i, archivo) {
  const it = editor.items[i];
  if (!archivo || !it || !it.diapo || it.diapo.tipo !== 'imagen') return;
  try {
    const nombre = it.diapo.imagen.replace(/\.(png|webp)$/, '.jpg');
    const r = await fetch(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(nombre)}`, { method: 'PUT', body: await blobDe(await imagenAJpg(archivo)) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
    if (nombre !== it.diapo.imagen) { it.diapo.imagen = nombre; sucio(); }
    editor.version = Date.now();
    pintarMiniaturas();
    pintarProps();
    programarEscena(0);
    aviso('Lámina reemplazada');
  } catch (e) { aviso(`No se pudo reemplazar la lámina: ${e.message}`, true); }
}

// ----- pestaña: voz y avatar
function pintarVoz(cont) {
  const v = editor.clase.voz || { proveedor: 'auto', elevenlabs_voz: '' };
  const arch = editor.archivos;
  const buscar = n => arch.find(a => a.nombre.replace(/\.[^.]+$/, '') === n);
  const fila = (n, titulo, icono) => {
    const a = buscar(n);
    return a ? `<div class="archivo"><span class="modo-ico">${ico(icono, 16)}</span><div><b>${esc(titulo)}</b><small>${esc(a.nombre)} · ${MB(a.tam)}</small></div>
      <button class="icono-boton peligro" data-borrar="${esc(a.nombre)}" aria-label="Quitar ${esc(titulo)}">${ico('basura')}</button></div>` : '';
  };
  const soltar = (id, titulo, detalle, acepta) => `<label class="soltar" data-soltar="${id}"><input type="file" id="${id}" accept="${acepta}">
    <span class="modo-ico">${ico('subir', 17)}</span><span><b>${titulo}</b><small>${detalle}</small></span></label>`;
  const opcion = (valor, icono, titulo, detalle) => `<label class="opcion"><input type="radio" name="v-prov" value="${valor}" ${(v.proveedor || 'auto') === valor ? 'checked' : ''}>
    <span class="modo-ico">${ico(icono, 16)}</span><span><b>${titulo}</b><small>${detalle}</small></span></label>`;
  cont.innerHTML = `
  <section class="panel">
    <div class="panel-cab"><div><h2>Voz de la vista previa</h2><p class="muted">${editor.real ? 'La voz está al día con el texto: dale play para oírla.'
      : editor.voz ? 'Cambiaste el texto: la vista previa usa tiempos estimados hasta que generes la voz otra vez.' : 'Todavía no hay voz: la vista previa usa tiempos estimados y no suena.'}</p></div></div>
    <button class="boton ${editor.real ? '' : 'lima'} ancho" id="b-generar-voz">${ico('ondas')}${editor.voz ? 'Generar la voz otra vez' : 'Generar la voz'} · ≈ 1 min</button>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Voz del avatar</h2><p class="muted">Con qué voz habla el avatar en esta clase.</p></div></div>
    <div class="opciones">
      ${opcion('auto', 'rayo', 'Automática', 'Tu grabación si existe; si no, la mejor voz configurada (tu voz en esta PC › Hugging Face › ElevenLabs › Azure › local › sistema).')}
      ${opcion('voicestudio', 'mic', 'Tu voz (en esta PC)', estado.voz.voicestudio
        ? 'Tu voz clonada con VoiceStudio: sin internet, sin cuota y sin costo. Rápida: en un Mac M4 hace la voz en casi lo mismo que dura (una clase de 3 min, unos 4 min).'
        : 'Primero crea tu voz en Ajustes › Tu voz en esta PC.')}
      ${opcion('clonada', 'mic', 'Voz gratis de Hugging Face', estado.voz.clonada
        ? `Muy natural, pero rinde unos ${(estado.voz.cupoClonada || {}).limite || 6} bloques al día: ideal para videos cortos. Abajo ves si alcanza hoy.`
        : 'Elegiste tu voz clonada pero aún no la grabas: hazlo en Ajustes › Voz Hugging Face.')}
      ${opcion('local', 'volumen', 'Voz local gratis', estado.voz.local ? `Piper en la PC del estudio: sin internet, sin cuenta, sin límite. Voz de ${/mujer/.test(editor.clase.avatar_tipo || '') ? 'mujer' : /hombre/.test(editor.clase.avatar_tipo || 'docente-anim-hombre') ? 'hombre' : 'mujer'}, como el avatar.` : 'Instálala con INSTALAR-VOZ-LOCAL en la PC del estudio.')}
      ${opcion('azure', 'ondas', 'Azure', estado.voz.azure ? 'Voces neurales de Perú y México. 0,5 M caracteres gratis al mes.' : 'Configúrala en Ajustes.')}
      ${opcion('elevenlabs', 'ondas', 'ElevenLabs', estado.voz.elevenlabs ? 'Voz natural (clonada o elegida).' : 'Configúrala en Ajustes.')}
      ${opcion('grabacion', 'mic', 'Solo mi grabación', 'Tu propia voz grabada (abajo).')}
      ${opcion('sistema', 'volumen', 'Voz del sistema', 'Gratis y sin internet; suena sintética.')}
    </div>
    <div class="plan-hf" id="plan-hf" hidden></div>
    <label for="v-id">Voice ID de ElevenLabs para esta clase <span class="ayuda">opcional: vacío usa el de Ajustes</span></label>
    <input type="text" id="v-id" class="mono" value="${esc(v.elevenlabs_voz)}" placeholder="Ej.: JBFqnCBsd6RMkjVDRZzb">
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Grabar tu propia voz</h2><p class="muted">Tu grabación es la narración del video (no clona tu voz).</p></div>
      <div class="acciones"><button class="boton chico" id="b-guion">${ico('descargar', 14)}Guion para grabar</button></div></div>
    <div class="pasos-voz">
      <div><b>Descarga el guion</b>Tiene cada bloque separado.</div>
      <div><b>Graba de corrido</b>Calla 2 segundos entre bloques.</div>
      <div><b>Sube el audio</b>El estudio lo corta solo.</div>
    </div>
    ${fila('voz/completa', 'Grabación completa', 'mic')}
    ${soltar('up-completa', 'Subir grabación completa', 'Arrastra aquí o elige · m4a, mp3, wav', 'audio/*,video/mp4')}
    <label for="up-bloque-id">Corregir un solo bloque</label>
    <div class="campos2"><select id="up-bloque-id">${editor.items.map((it, i) => `<option value="${dos(i + 1)}">Bloque ${dos(i + 1)}</option>`).join('')}</select>
      ${soltar('up-bloque', 'Subir audio del bloque', 'Reemplaza solo ese bloque', 'audio/*')}</div>
    ${arch.filter(a => /^voz\/\d{2}\./.test(a.nombre)).map(a => fila(a.nombre.replace(/\.[^.]+$/, ''), `Bloque ${a.nombre.slice(4, 6)}`, 'mic')).join('')}
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Avatar y recuadro de cámara</h2><p class="muted">Elige un docente físico con polo del Centro de Informática USS, el robot, tu foto o un video.</p></div></div>
    <button class="boton ancho" id="b-ir-avatar">${ico('usuario', 16)}Abrir selector de Avatar y cámara</button>
    <div class="subida oculto" id="subiendo"><div class="medidor"><div class="medidor-barra"><i id="subida-barra"></i></div><span id="subida-txt"></span></div></div>
  </section>`;
  const guardarVoz = () => {
    const partes = $('#v-partes');
    editor.clase.voz = {
      proveedor: (cont.querySelector('[name=v-prov]:checked') || {}).value || 'auto', elevenlabs_voz: $('#v-id').value.trim(),
      por_partes: partes ? partes.checked : !!(editor.clase.voz && editor.clase.voz.por_partes),
    };
    fichaVoz();
    sucio();
  };
  // ¿Alcanza hoy la voz de Hugging Face para esta clase? Recomienda la voz y ofrece avanzar por partes.
  const pintarPlanHF = async () => {
    const el = $('#plan-hf');
    if (!el || !estado.voz.clonada) return;
    let p;
    try { p = await api(`/api/voz-clonada/plan?clase=${encodeURIComponent(editor.slug)}`); } catch { return; }
    if (!$('#plan-hf')) return;
    const c = p.cupo;
    const por = !!(editor.clase.voz && editor.clase.voz.por_partes);
    const elegida = (editor.clase.voz || {}).proveedor || 'auto';
    const usaHF = elegida === 'clonada' || elegida === 'auto';
    const listo = !p.pendientes.length;
    const vuelve = p.horaVuelve ? ` (vuelve hacia las ${p.horaVuelve})` : '';
    const dias = Math.max(1, Math.ceil(p.pedidos / Math.max(1, c.limite)));
    const ok = listo || p.alcanza;
    el.dataset.estado = ok ? 'ok' : 'no';
    el.innerHTML = `<b>${ok ? ico('check', 15) : ico('alerta', 15)}${listo ? `Hugging Face: los ${p.total} bloques ya están hechos` : ok ? 'Hugging Face alcanza hoy' : 'Hoy Hugging Face no alcanza para esta clase'}</b>
      <p>${listo ? `Con la voz «${esc(p.nombreVoz)}». Generar la voz otra vez no gasta cupo.`
        : `Faltan ${p.pendientes.length} de ${p.total} bloques con la voz «${esc(p.nombreVoz)}»${p.pedidos > p.pendientes.length ? ` (${p.pedidos} pedidos: los bloques largos van en dos)` : ''} y hoy quedan ${c.quedan} de ${c.limite}${vuelve}.`}</p>
      <p class="plan-hf-reco">${ok ? (usaHF ? 'Recomendado: Voz gratis de Hugging Face.' : 'Puedes elegir Voz gratis de Hugging Face: la clase termina hoy.')
        : por ? `Por partes: cada día avanza hasta ${c.limite} bloques con Hugging Face (unos ${dias} día(s) más) y, mientras tanto, la clase sale entera con la voz local.`
        : !usaHF ? 'Bien: con la voz que elegiste la clase termina hoy. Hugging Face queda para videos cortos o para avanzar por partes.'
        : 'Recomendado para terminarla hoy: <b>Voz local gratis</b> (Piper). Si prefieres Hugging Face, activa «Avanzar por partes».'}</p>
      ${(ok && !por) || !usaHF ? '' : `<label class="plan-hf-partes"><input type="checkbox" id="v-partes" ${por ? 'checked' : ''}> Avanzar por partes con Hugging Face</label>`}`;
    el.hidden = false;
    const cb = $('#v-partes');
    if (cb) cb.onchange = () => { guardarVoz(); pintarPlanHF(); };
  };
  editor.refrescarPlanHF = pintarPlanHF;
  pintarPlanHF();
  pintarCargaVoz();
  $$('[name=v-prov]', cont).forEach(r => { r.onchange = () => { guardarVoz(); pintarPlanHF(); }; });
  $('#v-id').oninput = guardarVoz;
  $('#b-guion').onclick = descargarGuion;
  $('#b-generar-voz').onclick = () => lanzar('voz');
  $('#b-ir-avatar').onclick = () => abrirPanel('avatar');
  const ext = f => (f.name.split('.').pop() || 'm4a').toLowerCase();
  const destino = {
    'up-completa': f => `voz/completa.${ext(f)}`,
    'up-bloque': f => `voz/${$('#up-bloque-id').value}.${ext(f)}`,
  };
  $$('[data-soltar]', cont).forEach(z => {
    const id = z.dataset.soltar;
    $('input', z).onchange = e => subir(e.target.files[0], destino[id]);
    z.ondragover = e => { e.preventDefault(); z.classList.add('encima'); };
    z.ondragleave = () => z.classList.remove('encima');
    z.ondrop = e => { e.preventDefault(); z.classList.remove('encima'); subir(e.dataTransfer.files[0], destino[id]); };
  });
  $$('[data-borrar]', cont).forEach(b => {
    b.onclick = async () => {
      if (!await confirmar({ titulo: '¿Quitar este archivo?', texto: b.dataset.borrar, boton: 'Quitar', peligro: true })) return;
      await api(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(b.dataset.borrar)}`, { method: 'DELETE' });
      await recargarArchivos();
    };
  });
}

// ----- pestaña: avatar y cámara (avatares docentes animados USS, fotográficos USS, robot, foto propia o video)
const AVATARES_CATALOGO = [
  { id: 'docente-anim-hombre', grupo: 'animado', nombre: 'Docente USS (Animado)', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Boca, ojos y polo USS', img: '' },
  { id: 'docente-anim-mujer', grupo: 'animado', nombre: 'Docente USS Mujer', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Boca, ojos y polo USS', img: '' },
  { id: 'robot', grupo: 'animado', nombre: 'SIPANCITOBOT', etq: 'SIPANCITOBOT', rol: 'Asistente docente IA', desc: 'Robot animado clásico', img: '' },
  { id: 'docente-hombre', grupo: 'foto', nombre: 'Foto · Docente USS', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Retrato con polo USS', img: '/marca/avatares/docente-hombre.jpg' },
  { id: 'docente-mujer', grupo: 'foto', nombre: 'Foto · Docente Mujer', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Retrato con logo USS', img: '/marca/avatares/docente-mujer.jpg' },
];

function pintarAvatar(cont) {
  const c = editor.clase;
  const arch = editor.archivos || [];
  const buscar = n => arch.find(a => a.nombre.replace(/\.[^.]+$/, '') === n);
  const videoCam = buscar('camara');
  const videoAv = buscar('avatar');
  const fotoPropia = buscar('avatar-foto');
  const hayVideo = !!(videoCam || videoAv);
  const tipoActual = c.avatar_tipo || 'docente-anim-hombre';
  const urlFotoPropia = fotoPropia ? `/clases/${editor.slug}/${encodeURIComponent(fotoPropia.nombre)}?v=${editor.version}` : '';

  const fila = (n, titulo, icono) => {
    const a = buscar(n);
    return a ? `<div class="archivo"><span class="modo-ico">${ico(icono, 16)}</span><div><b>${esc(titulo)}</b><small>${esc(a.nombre)} · ${MB(a.tam)}</small></div>
      <button class="icono-boton peligro" data-borrar="${esc(a.nombre)}" aria-label="Quitar ${esc(titulo)}">${ico('basura')}</button></div>` : '';
  };
  const soltar = (id, titulo, detalle, acepta) => `<label class="soltar" data-soltar="${id}"><input type="file" id="${id}" accept="${acepta}">
    <span class="modo-ico">${ico('subir', 17)}</span><span><b>${titulo}</b><small>${detalle}</small></span></label>`;

  const tarjeta = a => {
    const activo = !hayVideo && tipoActual === a.id;
    return `<button type="button" class="av-card ${activo ? 'activo' : ''}" data-av-id="${a.id}" aria-pressed="${activo}">
      <span class="av-thumb">${a.img ? `<img src="${a.img}" alt="${esc(a.nombre)}">` : `<span class="av-robot-prev" data-av-svg="${a.id}"></span>`}${activo ? '<span class="av-badge">Activo</span>' : ''}</span>
      <span class="av-info"><b>${esc(a.nombre)}</b><small>${esc(a.desc)}</small></span>
    </button>`;
  };

  const animados = AVATARES_CATALOGO.filter(a => a.grupo === 'animado').map(tarjeta);
  const fotos = AVATARES_CATALOGO.filter(a => a.grupo === 'foto').map(tarjeta);
  if (fotoPropia) {
    const activo = !hayVideo && tipoActual === 'foto';
    fotos.push(`<button type="button" class="av-card ${activo ? 'activo' : ''}" data-av-id="foto" aria-pressed="${activo}">
      <span class="av-thumb"><img src="${esc(urlFotoPropia)}" alt="Tu foto de avatar">${activo ? '<span class="av-badge">Activo</span>' : ''}</span>
      <span class="av-info"><b>Tu foto</b><small>${esc(fotoPropia.nombre)}</small></span>
    </button>`);
  }

  const fotoDescarga = tipoActual === 'foto' && fotoPropia ? urlFotoPropia
    : tipoActual === 'docente-mujer' || tipoActual === 'docente-anim-mujer' ? '/marca/avatares/docente-mujer.jpg'
    : '/marca/avatares/docente-hombre.jpg';
  const nomFotoDescarga = tipoActual === 'foto' && fotoPropia ? fotoPropia.nombre
    : tipoActual === 'docente-mujer' || tipoActual === 'docente-anim-mujer' ? 'docente-uss-mujer.jpg'
    : 'docente-uss-hombre.jpg';
  const tieneAudio = !!(editor.voz || editor.real);

  cont.innerHTML = `
  <section class="panel">
    <div class="panel-cab"><div><h2>Animados en tiempo real</h2><p class="muted">Mueven boca, ojos, cejas y cabeza con la voz en la vista previa, el HTML y el MP4 final.</p></div></div>
    ${hayVideo ? `<div class="aviso-caja" style="margin-bottom:12px">${ico('info')}<span>Esta clase usa <b>${esc(videoCam ? videoCam.nombre : videoAv.nombre)}</b> en la cámara. Quita el video abajo para usar estos avatares.</span></div>` : ''}
    <div class="av-grid">${animados.join('')}</div>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Fotográficos con polo USS</h2><p class="muted">Imagen real de estudio (ideal también para animar labios en HeyGen o Hedra).</p></div></div>
    <div class="av-grid">${fotos.join('')}</div>
    <div style="height:12px"></div>
    ${fotoPropia ? fila('avatar-foto', 'Tu foto de avatar', 'imagen') : ''}
    ${soltar('up-avatar-foto', fotoPropia ? 'Cambiar tu foto de avatar' : 'Subir tu propia foto de avatar', 'Retrato 4:3 · JPG, PNG o WebP', 'image/png,image/jpeg,image/webp')}
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Nombre y rol en cámara</h2><p class="muted">Aparecen en la esquina inferior izquierda del recuadro de cámara.</p></div></div>
    <div class="campos2">
      <div><label for="av-nombre">Nombre visible</label><input type="text" id="av-nombre" value="${esc(c.avatar)}" placeholder="Ej.: Docente USS"></div>
      <div><label for="av-rol">Rol o área</label><input type="text" id="av-rol" value="${esc(c.rol_avatar)}" placeholder="Ej.: Centro de Informática USS"></div>
    </div>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Video con lip-sync real o cámara</h2><p class="muted">Descarga la foto del docente USS y el audio para animar labios fotorrealistas en Hedra o HeyGen, y sube el video aquí.</p></div></div>
    <div class="av-lipsync">
      <a class="boton chico" href="${esc(fotoDescarga)}" download="${esc(nomFotoDescarga)}">${ico('descargar', 14)}Foto USS</a>
      ${tieneAudio
        ? `<a class="boton chico" href="/clases/${editor.slug}/salida/voz-completa.mp3" download="voz-${esc(editor.slug)}.mp3">${ico('ondas', 14)}Audio MP3</a>`
        : `<button type="button" class="boton chico" id="av-gen-voz">${ico('ondas', 14)}Generar voz primero</button>`}
    </div>
    ${fila('camara', 'Tu video de cámara', 'camara')}
    ${soltar('up-camara', 'Tu video de cámara leyendo el guion', 'Tu cara y tu voz · con pausas de 2 s entre bloques', 'video/*')}
    <div style="height:10px"></div>
    ${fila('avatar', 'Avatar de HeyGen o Hedra', 'bot')}
    ${soltar('up-avatar', 'Video de avatar (HeyGen o Hedra)', 'Hecho con el audio de esta clase', 'video/*')}
    <div class="subida oculto" id="subiendo"><div class="medidor"><div class="medidor-barra"><i id="subida-barra"></i></div><span id="subida-txt"></span></div></div>
  </section>`;

  // Renderizar las miniaturas reales de los avatares animados usando motor/robot.js
  if (motor && motor.crearRobot) {
    $$('[data-av-svg]', cont).forEach(el => {
      const rb = motor.crearRobot(el, { tipo: el.dataset.avSvg });
      if (rb && rb.actualizar) rb.actualizar(0.4, 0, false);
    });
  }

  const genericos = new Set(['', 'SIPANCITOBOT', 'Docente USS', 'Avatar']);
  const rolesGen = new Set(['', 'Asistente docente IA', 'Centro de Informática USS']);

  $$('[data-av-id]', cont).forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.avId;
      c.avatar_tipo = id;
      if (id === 'foto' && fotoPropia) c.avatar_foto = fotoPropia.nombre;
      const cat = AVATARES_CATALOGO.find(a => a.id === id);
      if (cat) {
        if (genericos.has(String(c.avatar || '').trim())) c.avatar = cat.etq;
        if (rolesGen.has(String(c.rol_avatar || '').trim())) c.rol_avatar = cat.rol;
      }
      sucio({ corte: true });
      programarEscena(0);
      pintarPistas();
      pintarAvatar(cont);
      aviso(hayVideo ? 'Avatar elegido (quita el video de cámara abajo para verlo)' : `Avatar activo: ${cat ? cat.nombre : 'Tu foto'}`);
    };
  });

  $('#av-nombre', cont).oninput = e => { c.avatar = e.target.value; sucio(); pintarPistas(); };
  $('#av-rol', cont).oninput = e => { c.rol_avatar = e.target.value; sucio(); };
  const bGenVoz = $('#av-gen-voz', cont);
  if (bGenVoz) bGenVoz.onclick = () => lanzar('voz');

  const subirFotoAvatar = async archivo => {
    if (!archivo) return;
    try {
      const jpg = await blobDe(await imagenAJpg(archivo));
      const r = await fetch(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent('avatar-foto.jpg')}`, { method: 'PUT', body: jpg });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
      c.avatar_tipo = 'foto';
      c.avatar_foto = 'avatar-foto.jpg';
      editor.version = Date.now();
      sucio({ corte: true });
      await recargarArchivos();
      aviso('Foto de avatar lista');
    } catch (e) { aviso(`No se pudo subir la foto: ${e.message}`, true); }
  };

  const ext = f => (f.name.split('.').pop() || 'mp4').toLowerCase();
  const destino = {
    'up-camara': f => `camara.${ext(f)}`,
    'up-avatar': f => `avatar.${ext(f)}`,
  };
  $$('[data-soltar]', cont).forEach(z => {
    const id = z.dataset.soltar;
    const manejar = f => (id === 'up-avatar-foto' ? subirFotoAvatar(f) : subir(f, destino[id]));
    $('input', z).onchange = e => manejar(e.target.files[0]);
    z.ondragover = e => { e.preventDefault(); z.classList.add('encima'); };
    z.ondragleave = () => z.classList.remove('encima');
    z.ondrop = e => { e.preventDefault(); z.classList.remove('encima'); manejar(e.dataTransfer.files[0]); };
  });
  $$('[data-borrar]', cont).forEach(b => {
    b.onclick = async () => {
      if (!await confirmar({ titulo: '¿Quitar este archivo?', texto: b.dataset.borrar, boton: 'Quitar', peligro: true })) return;
      await api(`/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(b.dataset.borrar)}`, { method: 'DELETE' });
      if (/^avatar-foto\./.test(b.dataset.borrar) && c.avatar_tipo === 'foto') {
        c.avatar_tipo = 'docente-anim-hombre';
        delete c.avatar_foto;
        sucio({ corte: true });
      }
      await recargarArchivos();
    };
  });
}

function subir(archivo, nombreDe) {
  if (!archivo) return;
  const nombre = nombreDe(archivo);
  const caja = $('#subiendo');
  caja.classList.remove('oculto');
  const x = new XMLHttpRequest();
  x.open('PUT', `/api/clases/${editor.slug}/archivo?nombre=${encodeURIComponent(nombre)}`);
  x.upload.onprogress = e => {
    if (!e.lengthComputable) return;
    const p = Math.round((e.loaded / e.total) * 100);
    $('#subida-barra').style.width = `${p}%`;
    $('#subida-txt').textContent = `Subiendo ${archivo.name} · ${p}%`;
  };
  x.onload = async () => {
    caja.classList.add('oculto');
    if (x.status >= 200 && x.status < 300) { aviso('Archivo subido'); await recargarArchivos(); } else aviso(`No se pudo subir: ${x.responseText}`, true);
  };
  x.onerror = () => { caja.classList.add('oculto'); aviso('Se cortó la subida', true); };
  x.send(archivo);
}
async function recargarArchivos() {
  const d = await api(`/api/clases/${editor.slug}`);
  editor.archivos = d.archivos;
  if (editor.pestana === 'voz') pintarVoz($('#contenido'));
  if (editor.pestana === 'avatar') pintarAvatar($('#contenido'));
  pintarPistas();
  programarEscena(0);
}

function descargarGuion() {
  const lineas = [`GUION PARA GRABAR - ${editor.clase.tema}`, '', 'Lee de corrido. CALLA 2 SEGUNDOS entre bloque y bloque.', 'Lugar silencioso, micrófono a un palmo, voz de clase normal.', ''];
  editor.items.forEach((it, i) => { lineas.push(`[BLOQUE ${dos(i + 1)}]`, it.texto, '', '   . . . pausa de 2 segundos . . .', ''); });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/plain;charset=utf-8' }));
  a.download = `guion-${editor.slug}.txt`;
  a.click();
}

// ----- pestaña: datos
function pintarDatos(cont) {
  const c = editor.clase;
  const campos = [['tema', 'Tema'], ['curso', 'Curso'], ['modulo', 'Módulo (carpeta en Google Drive)'], ['banda', 'Texto de la franja verde'], ['nivel', 'Nivel'],
  ['avatar', 'Nombre del avatar'], ['rol_avatar', 'Rol del avatar'], ['docente', 'Docente que revisó'], ['institucion', 'Institución']];
  cont.innerHTML = `
    <section class="panel">
      <div class="panel-cab"><div><h2>Datos de la clase</h2><p class="muted">El avatar aparece en el recuadro de cámara; el docente, abajo a la derecha del video.</p></div></div>
      <div class="campos2">${campos.map(([k, n]) => `<div><label for="d-${k}">${n}</label><input type="text" id="d-${k}" data-k="${k}" value="${esc(c[k])}"></div>`).join('')}</div>
    </section>
    <section class="panel peligro-zona">
      <div class="panel-cab"><div><h2>Zona de peligro</h2><p class="muted">Elimina permanentemente la carpeta de la clase y sus videos generados de tu disco.</p></div>
        <div class="acciones"><button class="boton peligro" id="b-borrar">${ico('basura')}Eliminar del disco</button></div></div>
    </section>`;
  $$('[data-k]', cont).forEach(i => { i.oninput = () => { c[i.dataset.k] = i.value; sucio(); }; });
  $('#b-borrar').onclick = async () => {
    if (!await confirmar({ titulo: '¿Eliminar esta clase del disco?', texto: `${c.tema} — Se borrarán permanentemente su carpeta y sus videos generados.`, boton: 'Eliminar del disco', peligro: true })) return;
    await api(`/api/clases/${editor.slug}`, { method: 'DELETE' });
    editor = null;
    aviso('Clase eliminada del disco');
    location.hash = '#/';
  };
}

// ----- guardar y trabajos
async function guardar(silencioso = false) {
  // se confirma cualquier edición abierta dentro del video y el campo enfocado antes de guardar
  const wEsc = escenaWin();
  if (wEsc && wEsc.__confirmarEdicion) {
    const pend = wEsc.__confirmarEdicion();
    if (pend && pend.meta) aplicarEdicionEscena(pend.meta, pend.valor, false, false);
  }
  cerrarCtxEscena();
  const foco = document.activeElement;
  const idFoco = foco && foco.id && $('.ed2') && $('.ed2').contains(foco) ? foco.id : '';
  if (idFoco) foco.blur();
  const c = editor.clase;
  c.bloques = editor.items.map(it => ({ id: it.id, texto: it.texto }));
  c.diapositivas = editor.plantillas ? editor.items.map(it => (it.diapo && it.diapo.tipo ? { ...it.diapo, bloque: it.id } : null)).filter(Boolean) : [];
  if (editor.plantillas && !c.diapositivas.length) throw new Error('Elige una diapositiva para el primer bloque');
  c.agenda = editor.agenda.filter(a => a.titulo.trim()).map(a => ({ titulo: a.titulo.trim(), desde: a.desde }));
  c.pronunciacion = Object.fromEntries(editor.pron.filter(p => p.escrito.trim() && p.dice.trim()).map(p => [p.escrito.trim(), p.dice.trim()]));
  if (editor.items.some(it => !it.texto.trim())) throw new Error('Hay un bloque vacío: escribe su texto o quítalo');
  const r = await api(`/api/clases/${editor.slug}`, { method: 'PUT', body: JSON.stringify({ clase: c }) });
  editor.clase = r.clase;
  editor.sucio = false;
  fotoGuardada();
  if (!silencioso) {
    prepararItems();
    fotoGuardada();
    pintarTodo();
    aviso('Cambios guardados');
  }
  if (idFoco && document.getElementById(idFoco)) document.getElementById(idFoco).focus();
  estimar();
}

async function lanzar(modo) {
  try {
    if (editor.sucio) await guardar();
    if (modo === 'voz') {
      editor.esperoVista = true;
      editor.trabajoVoz = { modo: 'voz', estado: 'en-cola', progreso: 0, mensaje: 'Preparando la voz…', inicio: Date.now() };
      pintarEstadoVoz();
    }
    await api(`/api/clases/${editor.slug}/trabajo`, { method: 'POST', body: JSON.stringify({ modo }) });
    aviso(`${TRABAJOS[modo].nombre}: en marcha`);
    actualizarTrabajos();
  } catch (e) { aviso(e.message, true); }
}

// Mientras un video se crea, se pregunta cada 2 s; si no hay nada en marcha, cada 30 s
// (por si alguien del equipo lanza uno) y nada mientras la pestaña está oculta.
let ultimoEstado = {};
function programarSondeo(ms) { clearTimeout(sondeo); sondeo = setTimeout(actualizarTrabajos, ms); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && editor && $('.ed2')) actualizarTrabajos(); });
async function actualizarTrabajos() {
  if (!editor || !$('.ed2')) return;
  if (document.hidden) return clearTimeout(sondeo);
  let lista;
  try { lista = await api('/api/trabajos'); } catch { return programarSondeo(10000); }
  if (!editor || !$('.ed2')) return;
  programarSondeo(lista.some(t => t.estado === 'trabajando' || t.estado === 'en-cola') ? 2000 : 30000);
  const mios = lista.filter(t => t.slug === editor.slug).slice(0, 4);
  const otros = lista.filter(t => t.slug !== editor.slug && (t.estado === 'trabajando' || t.estado === 'en-cola')).length;
  const enCurso = mios.some(t => t.estado === 'trabajando' || t.estado === 'en-cola');
  const hf = mios.find(t => t.modo === 'hyperframes' && (t.estado === 'trabajando' || t.estado === 'en-cola'));
  if ($('#hf-avance')) $('#hf-avance').textContent = hf ? `${hf.mensaje}${hf.progreso ? `: ${hf.progreso}%` : ''}` : '';
  // en la barra de arriba: lo que se está creando ahora
  const vivo = mios.find(t => t.estado === 'trabajando' || t.estado === 'en-cola');
  const mini = $('#trabajo-mini');
  if (mini) {
    mini.hidden = !vivo;
    if (vivo) mini.innerHTML = `<span class="anillo-carga"></span>${esc((TRABAJOS[vivo.modo] || { nombre: vivo.modo }).nombre)}${vivo.estado === 'en-cola' ? ': en cola' : vivo.progreso ? ` · ${vivo.progreso}%` : '…'}`;
    mini.onclick = () => abrirPanel('exportar');
  }
  editor.trabajoVoz = mios.find(t => t.modo === 'voz' && (t.estado === 'trabajando' || t.estado === 'en-cola')) || null;
  pintarEstadoVoz();
  if ($('#trabajos')) $('#trabajos').innerHTML = (otros && enCurso ? `<p class="nota-cola">${ico('reloj', 14)}Hay ${otros} trabajo(s) de otras clases antes que el tuyo.</p>` : '') + mios.map(t => {
    const info = TRABAJOS[t.modo] || { nombre: t.modo, icono: 'pelicula' };
    const seg = ((t.fin || Date.now()) - t.inicio) / 1000;
    const p = t.estado === 'listo' ? 100 : t.estado === 'en-cola' ? 0 : t.progreso;
    return `<div class="trabajo ${t.estado}">
      <div class="trabajo-cab">${ico(info.icono)}<b>${info.nombre}</b><span class="pildora ${t.estado}">${ESTADO_TRABAJO[t.estado] || t.estado}</span></div>
      <div class="progreso"><i style="width:${p}%"></i></div>
      <div class="trabajo-pie"><span>${t.estado === 'en-cola' ? 'Esperando turno' : esc(t.mensaje)}</span><span>${t.estado === 'trabajando' && t.progreso ? `${t.progreso}% · ` : ''}${mmss(seg)}</span></div>
      ${t.estado === 'error' ? `<details class="log"><summary>Ver detalle del error</summary><pre>${esc(t.log.join('\n'))}</pre></details>` : ''}
    </div>`;
  }).join('');
  // cuando algo termina, mostrar el resultado
  for (const t of mios) {
    const antes = ultimoEstado[t.id];
    if (t.estado === 'listo' && antes && antes !== 'listo') {
      if (t.modo === 'voz') { editor.esperoVista = false; editor.mostrar = 'vista'; cargarVoz(); if (editor.refrescarPlanHF) editor.refrescarPlanHF(); }
      if (t.modo === 'capturas') editor.mostrar = 'capturas';
      if (t.modo === 'video' || t.modo === 'borrador') editor.mostrar = t.modo;
      if (t.modo === 'drive') editor.mostrar = 'video';
      if (t.modo === 'hyperframes' && editor.pestana === 'imagenes') pintarImagenes($('#contenido'));
      aviso(t.modo === 'voz' ? 'Voz lista: dale play para oír la clase' : `${(TRABAJOS[t.modo] || {}).nombre || t.modo}: listo`);
      pintarResultado();
    }
    if (t.estado === 'error' && antes && antes !== 'error') aviso(`${(TRABAJOS[t.modo] || {}).nombre || t.modo}: falló. Mira el detalle en Exportar.`, true);
    ultimoEstado[t.id] = t.estado;
  }
}

async function pintarResultado() {
  const r = $('#resultado');
  if (!r) return;
  const slug = editor.slug;
  const arch = editor.archivos || [];
  const cam = arch.find(a => /^camara\./.test(a.nombre)) || arch.find(a => /^avatar\./.test(a.nombre));
  const urlVista = `/motor/plantilla.html?clase=${slug}&modo=vista${cam ? `&avatar=${encodeURIComponent(cam.nombre)}` : ''}${estado.logo ? '&logo=1' : ''}`;
  if (editor.mostrar === 'vista') {
    r.innerHTML = `<h4>Voz lista</h4><p class="ayuda">El reproductor del editor ya suena con la voz nueva.</p>
      <a class="boton ancho" href="${urlVista}" target="_blank" rel="noopener" style="margin-top:8px">${ico('play')}Abrir la vista previa en otra pestaña</a>`;
  } else if (editor.mostrar === 'capturas') {
    const imgs = await api(`/api/clases/${slug}/capturas`);
    r.innerHTML = `<h4>Diapositivas (${imgs.length})</h4><div class="miniaturas">${imgs.slice(0, 4).map(u => `<img src="${u}" alt="" loading="lazy">`).join('')}</div>
      <button class="boton ancho" id="b-galeria">${ico('imagen')}Ver las ${imgs.length} capturas</button>`;
    $('#b-galeria').onclick = () => abrirGaleria(imgs);
  } else {
    const d = await api(`/api/clases/${slug}`).catch(() => null);
    const res = d && d.resumen;
    if (editor.mostrar === 'borrador') {
      r.innerHTML = `<h4>Borrador</h4><video class="reproductor" controls preload="metadata" src="/api/clases/${slug}/video?borrador=1&ver=1&t=${Date.now()}"></video>
        <div class="acciones"><a class="boton ancho" href="/api/clases/${slug}/video?borrador=1">${ico('descargar')}Descargar borrador</a></div>`;
    } else if (res && res.video) {
      const dr = res.drive;
      r.innerHTML = `<h4>Video final</h4><video class="reproductor" controls preload="metadata" src="/api/clases/${slug}/video?ver=1&t=${res.video.fecha}"></video>
        <div class="acciones"><a class="boton lima ancho" href="/api/clases/${slug}/video">${ico('descargar')}Descargar MP4 · ${MB(res.video.tam)}</a></div>
        ${res.html ? `<div class="acciones" style="margin-top:8px"><a class="boton ancho" href="/api/clases/${slug}/html" title="Se abre con doble clic en cualquier navegador">${ico('texto')}Clase en HTML · ${MB(res.html.tam)}</a></div>` : ''}
        ${dr && dr.enlace ? `<div class="acciones" style="margin-top:8px"><a class="boton ancho" href="${esc(dr.enlace)}" target="_blank" rel="noopener">${ico('subir')}Abrir en Google Drive</a></div>` : ''}
        <p class="ayuda" style="margin-top:8px;text-align:center">Creado ${hace(res.video.fecha)}${dr ? ` · en Drive: ${esc(dr.ruta)}` : ''}</p>`;
    }
    if (d) { editor.resumen = d.resumen; fichaDrive(); }
  }
}

// ---------------------------------------------------------------- ajustes
async function vistaAjustes() {
  editor = null;
  const a = await api('/api/ajustes');
  const campo = (k, nombre, ayuda = '', { secreto = false, mono = false, ph = '' } = {}) => `<label for="aj-${k}">${nombre}</label>
    <input type="${secreto ? 'password' : 'text'}" id="aj-${k}" name="${k}" value="${secreto ? '' : esc(a[k])}" autocomplete="off" spellcheck="false" class="${mono || secreto ? 'mono' : ''}"
      placeholder="${esc(secreto ? (a[k] ? `${a[k]}  (guardada)` : 'Pega aquí tu clave') : ph)}">
    ${ayuda ? `<p class="ayuda" style="margin-top:6px">${ayuda}</p>` : ''}`;
  const pild = (ok, si = 'Configurado', no = 'Sin configurar') => `<span class="pildora ${ok ? 'ok' : ''}"><i class="punto ${ok ? 'on' : ''}"></i>${ok ? si : no}</span>`;
  const dr = estado.drive;
  const rd = estado.redes || {};
  const nRedes = Object.keys(NOMBRE_RED).filter(r => rd[r] && rd[r].conectado).length;
  const recargar = async () => { estado = await api('/api/estado'); await vistaAjustes(); pintarLateral('/ajustes'); };

  app.innerHTML = `<div class="vista">
  <div class="ajustes-hero">
    <div>
      <h1>Ajustes y Conexiones del Estudio</h1>
      <p>Administra los proveedores de Voz Neural, Inteligencia Artificial Multimodal (Gemini, Groq, Claude) y Google Drive para la Universidad Señor de Sipán.</p>
    </div>
    <div class="ajustes-badges">
      <span class="ajustes-badge-pill ${estado.voz.clonada || estado.voz.elevenlabs || estado.voz.azure || estado.voz.local ? 'on' : ''}">
        ${ico('mic', 14)} Voz: ${estado.voz.clonada ? (estado.voz.clonadaVoz === 'propia' ? 'Clonada' : 'Hugging Face') : estado.voz.elevenlabs ? 'ElevenLabs' : estado.voz.azure ? 'Azure' : estado.voz.local ? 'Local' : 'Sistema'}
      </span>
      <span class="ajustes-badge-pill ${estado.ia.gratis || estado.ia.claude ? 'on' : ''}">
        ${ico('chispas', 14)} IA: ${estado.ia.vision ? 'Visión Activa' : 'Texto'}
      </span>
      <span class="ajustes-badge-pill ${dr.conectado ? 'on' : ''}">
        ${ico('subir', 14)} Drive: ${dr.conectado ? 'Conectado' : 'Sin conectar'}
      </span>
    </div>
  </div>

  <!-- Pestañas de Cuadros Comparativos -->
  <div class="comp-tabs">
    <button type="button" class="comp-tab activo" id="tab-comp-voces">${ico('volumen', 15)}<span>Cuadro Comparativo: Voces y Audio</span></button>
    <button type="button" class="comp-tab" id="tab-comp-ia">${ico('chispas', 15)}<span>Cuadro Comparativo: Motores de IA y Visión</span></button>
  </div>

  <!-- Cuadro 1: Voces y Audio -->
  <div class="comp-box" id="box-comp-voces">
    <table class="comp-tabla">
      <thead>
        <tr>
          <th>Proveedor</th>
          <th>Calidad y Naturalidad</th>
          <th>Costo y Cuota</th>
          <th>Ideal Para</th>
          <th>Estado Actual</th>
          <th>Configuración</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('audio')}</span>
              <div><b>Tu voz en esta PC</b><small style="display:block;color:var(--gris)">VoiceStudio · MOSS-TTS-Nano</small></div>
            </div>
          </td>
          <td><b>Tu propia voz</b> <span class="badge-tag local">Sin internet</span></td>
          <td>Gratis e ilimitada · rápida, en esta PC</td>
          <td>Clases completas con tu voz</td>
          <td>${pild(estado.voz.voicestudio, 'Voz lista', 'Sin elegir')}</td>
          <td><button type="button" class="boton chico" data-ajuste="voicestudio">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('audio')}</span>
              <div><b>Voz Hugging Face</b><small style="display:block;color:var(--gris)">Chatterbox · español latino</small></div>
            </div>
          </td>
          <td><b>Natural</b> <span class="badge-tag rec">Gratis</span></td>
          <td>Gratis · máx. ${limitesClonada().caracteres} caracteres y ${limitesClonada().audioMaxSeg} s de audio por pedido · ${limitesClonada().cuotaDiaMin.sinCuenta} min de GPU al día sin cuenta, ${limitesClonada().cuotaDiaMin.tokenGratis} min con token gratis</td>
          <td>Videos cortos: hasta ${(estado.voz.cupoClonada || {}).limite || 6} bloques al día</td>
          <td>${pild(estado.voz.clonada, estado.voz.clonadaVoz === 'propia' ? 'Tu voz' : estado.voz.clonadaVoz === 'avatar' || !estado.voz.clonadaVoz ? 'Según el avatar' : ((estado.voz.vocesSpace || {})[estado.voz.clonadaVoz] || 'Lista'), 'Sin tu voz')}</td>
          <td><button type="button" class="boton chico" data-ajuste="clonada">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('elevenlabs')}</span>
              <div><b>ElevenLabs</b><small style="display:block;color:var(--gris)">Voz humana clonada</small></div>
            </div>
          </td>
          <td><b>Voz realista</b> <span class="badge-tag pro">Humana</span></td>
          <td>Plan Free (George/Sarah) o Starter ($5/mes)</td>
          <td>Video final institucional de alta gama</td>
          <td>${pild(estado.voz.elevenlabs)}</td>
          <td><button type="button" class="boton chico" data-ajuste="elevenlabs">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('azure')}</span>
              <div><b>Azure Speech</b><small style="display:block;color:var(--gris)">Microsoft Cognitive</small></div>
            </div>
          </td>
          <td><b>Muy natural</b> <span class="badge-tag rec">Acento Perú</span></td>
          <td>Gratis 500k car/mes (~240 clases)</td>
          <td>Producción académica diaria en Perú</td>
          <td>${pild(estado.voz.azure)}</td>
          <td><button type="button" class="boton chico" data-ajuste="azure">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('audio')}</span>
              <div><b>Piper (Voz Local)</b><small style="display:block;color:var(--gris)">Motor local offline</small></div>
            </div>
          </td>
          <td>Sintética clara <span class="badge-tag local">Sin internet</span></td>
          <td>100% Gratis e ilimitada</td>
          <td>Borradores y trabajo sin conexión</td>
          <td>${pild(estado.voz.local, 'Instalada', 'Sin instalar')}</td>
          <td><button type="button" class="boton chico" data-ajuste="piper">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${ico('volumen', 16)}</span>
              <div><b>Voz del Sistema</b><small style="display:block;color:var(--gris)">Voz nativa del equipo</small></div>
            </div>
          </td>
          <td>Robótica básica</td>
          <td>100% Gratis</td>
          <td>Pruebas de emergencia y respaldo</td>
          <td><span class="pildora ok"><i class="punto on"></i>Disponible</span></td>
          <td><button type="button" class="boton chico" data-ajuste="sistema">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Cuadro 2: Motores de IA y Visión -->
  <div class="comp-box" id="box-comp-ia" style="display:none">
    <table class="comp-tabla">
      <thead>
        <tr>
          <th>Modelo / Proveedor</th>
          <th>Capacidad</th>
          <th>Costo y Límites</th>
          <th>Mejor Uso</th>
          <th>Estado Actual</th>
          <th>Configuración</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('gemini')}</span>
              <div><b>Google Gemini</b><small style="display:block;color:var(--gris)">Flash / AI Studio</small></div>
            </div>
          </td>
          <td><b>Visión multimodal</b> <span class="badge-tag rec">Opción 1</span></td>
          <td>Gratis 1.500 clases/día (AI Studio)</td>
          <td>Lectura de láminas Nano Banana/PDF y efectos de cámara</td>
          <td>${pild(estado.ia.vision)}</td>
          <td><button type="button" class="boton chico" data-ajuste="gemini">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('groq')}</span>
              <div><b>Groq (OpenAI / Qwen)</b><small style="display:block;color:var(--gris)">Inferencia rápida</small></div>
            </div>
          </td>
          <td>Redacción de guion en segundos</td>
          <td>100% Gratis con límites por minuto</td>
          <td>Clases rápidas en HTML animadas</td>
          <td>${pild(estado.ia.gratis)}</td>
          <td><button type="button" class="boton chico" data-ajuste="groq">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('claude')}</span>
              <div><b>Anthropic Claude</b><small style="display:block;color:var(--gris)">Opus 5.5 / Sonnet</small></div>
            </div>
          </td>
          <td>Redacción docente estructurada</td>
          <td>Pago por uso (~$0.30 por clase)</td>
          <td>Syllabus complejos y clases magistrales</td>
          <td>${pild(estado.ia.claude)}</td>
          <td><button type="button" class="boton chico" data-ajuste="claude">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
        <tr>
          <td>
            <div class="comp-serv">
              <span class="ico-wrap">${marcaIco('ollama')}</span>
              <div><b>Ollama (Local)</b><small style="display:block;color:var(--gris)">Modelos en la PC local</small></div>
            </div>
          </td>
          <td>100% privado y sin internet</td>
          <td>100% Gratis (consume CPU/GPU local)</td>
          <td>Trabajo confidencial desconectado</td>
          <td><span class="badge-tag local">Local</span></td>
          <td><button type="button" class="boton chico" data-ajuste="ollama">${ico('ajustes', 13)} Ver detalles</button></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Servicios Adicionales en Tarjetas Compactas -->
  <div class="ajustes-seccion-tit">
    ${ico('ajustes', 18)} Servicios adicionales del estudio <small>· Voz por defecto, almacenamiento y seguridad</small>
  </div>
  <div class="ajustes-cards-grid">
    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('audio')}</span>
        <div>
          <h4>Voz predeterminada</h4>
          <p>Motor asignado automáticamente a las nuevas clases del estudio.</p>
          <div style="margin-top:8px">
            <span class="pildora ok"><i class="punto on"></i>Activa: <b class="mono" style="margin-left:4px">${esc(a.VOZ || 'auto')}</b></span>
          </div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Configurable por clase</span>
        <button type="button" class="boton chico" data-ajuste="voz_defecto">${ico('ajustes', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('google-drive')}</span>
        <div>
          <h4>Google Drive USS</h4>
          <p>Sincronización y respaldo automático en la nube compartida de la universidad.</p>
          <div style="margin-top:8px">
            ${pild(dr.conectado && dr.carpeta, 'Conectado a USS', dr.conectado ? 'Falta carpeta' : 'Sin conectar')}
          </div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">${dr.conectado ? 'Sincronización activa' : 'Requiere vincular'}</span>
        <button type="button" class="boton chico ${dr.conectado ? '' : 'prim'}" data-ajuste="drive">${ico('subir', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('youtube')}</span>
        <div>
          <h4>Redes sociales</h4>
          <p>Publica o programa tus clases en YouTube, Facebook, Instagram y TikTok.</p>
          <div class="redes-mini">
            ${Object.keys(NOMBRE_RED).map(r => `<span class="${rd[r] && rd[r].conectado ? '' : 'apagada'}" title="${NOMBRE_RED[r]}: ${rd[r] && rd[r].conectado ? 'conectado' : 'sin conectar'}">${marcaIco(r, NOMBRE_RED[r])}</span>`).join('')}
            ${pild(nRedes > 0, `${nRedes} de 4 conectadas`, 'Sin conectar')}
          </div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Se publica desde cada clase</span>
        <button type="button" class="boton chico ${nRedes ? '' : 'prim'}" data-ajuste="redes">${ico('subir', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${ico('candado', 20)}</span>
        <div>
          <h4>Seguridad y clave</h4>
          <p>Control de acceso a la plataforma web para docentes y diseñadores del equipo.</p>
          <div style="margin-top:8px">
            <span class="pildora ok"><i class="punto on"></i>Protegido</span>
          </div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Mínimo 6 caracteres</span>
        <button type="button" class="boton chico" data-ajuste="seguridad">${ico('candado', 13)} Ver detalles</button>
      </div>
    </div>
  </div>
  </div>`;

  // Control de pestañas
  const btnVoces = $('#tab-comp-voces');
  const btnIA = $('#tab-comp-ia');
  const boxVoces = $('#box-comp-voces');
  const boxIA = $('#box-comp-ia');
  if (btnVoces && btnIA) {
    btnVoces.onclick = () => {
      btnVoces.classList.add('activo');
      btnIA.classList.remove('activo');
      boxVoces.style.display = '';
      boxIA.style.display = 'none';
    };
    btnIA.onclick = () => {
      btnIA.classList.add('activo');
      btnVoces.classList.remove('activo');
      boxIA.style.display = '';
      boxVoces.style.display = 'none';
    };
  }

  // Modal para cada ajuste
  function abrirModalAjuste(id) {
    const d = document.createElement('dialog');
    d.className = 'modal modal-ajustes';

    let titulo = '';
    let descripcion = '';
    let cuerpoHtml = '';
    let onRender = () => { };

    if (id === 'elevenlabs') {
      titulo = `${marcaIco('elevenlabs')} ElevenLabs · Voz humana neural`;
      descripcion = `Voz de máxima naturalidad y realismo. Puedes clonar tu propia voz o usar voces oficiales del catálogo. En el plan gratuito (Free), usa los Voice ID predeterminados: <b>JBFqnCBsd6RMkjVDRZzb</b> (George) o <b>EXAVITQu4vr4xnSDxMaL</b> (Sarah).`;
      cuerpoHtml = `
        ${campo('ELEVENLABS_API_KEY', 'API Key de ElevenLabs', 'elevenlabs.io › Developers › API Keys (permiso: Text-to-Speech).', { secreto: true })}
        ${campo('ELEVENLABS_VOICE_ID', 'Voice ID por defecto', 'Recomendado para cuenta Free: JBFqnCBsd6RMkjVDRZzb (George). En Starter: tu voz clonada.', { mono: true, ph: 'JBFqnCBsd6RMkjVDRZzb' })}
      `;
    } else if (id === 'clonada') {
      const LEER = 'Hola, soy docente del Centro de Informática de la Universidad Señor de Sipán. Esta grabación sirve para que el estudio aprenda mi voz. Hablo con calma, con el mismo tono de mis clases, y pronuncio bien cada palabra.';
      titulo = `${marcaIco('audio')} Voz gratis · Hugging Face`;
      descripcion = `Escribes el texto y el avatar habla con una voz natural de español latino. Usa Chatterbox, un modelo abierto (licencia MIT), en los servidores de Hugging Face: tu PC no hace el trabajo pesado. Empieza con una <b>voz del Space</b>; cuando grabes la tuya, eliges <b>Mi voz clonada</b>. Es gratis con una cuota diaria; si se acaba, la clase entera sale con la voz local.`;
      const L = limitesClonada();
      const VS = estado.voz.vocesSpace || { mujer: 'Mujer · México', hombre: 'Hombre · latino' };
      const vozActual = estado.voz.clonadaVoz || 'avatar';
      const C = estado.voz.cupoClonada || { limite: L.bloquesDia || 6, usados: 0, quedan: L.bloquesDia || 6, vuelve: null };
      const hora = ms => { const d = new Date(ms); const h = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : `${h} de mañana`; };
      const caja = (titulo, valor, detalle) => `<div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:10px 12px;background:#fff">
          <small style="display:block;color:var(--gris);font-size:12px">${titulo}</small><b style="font-size:19px;letter-spacing:-.01em">${valor}</b>
          <small style="display:block;color:var(--gris);font-size:12px;margin-top:3px;line-height:1.35">${detalle}</small></div>`;
      const opVoz = (valor, icono, nombre, detalle) => `<label class="opcion"><input type="radio" name="VOZ_CLONADA_VOZ" value="${valor}" ${vozActual === valor ? 'checked' : ''}>
          <span class="modo-ico">${ico(icono, 16)}</span><span><b>${nombre}</b><small>${detalle}</small></span></label>`;
      cuerpoHtml = `
        <h4 style="margin:4px 0 8px">Límites del proveedor</h4>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 16px">
          ${caja('Texto por pedido', `${L.caracteres} caracteres`, 'Lo que pase se corta. El estudio parte cada bloque solo.')}
          ${caja('Audio por pedido', `${L.audioMaxSeg} s máximo`, `${L.caracteres} caracteres suelen ser unos 20 s de voz.`)}
          ${caja('Tu voz de referencia', `${L.referenciaMinSeg} a ${L.referenciaMaxSeg} s`, `Solo para tu voz clonada. El modelo usa los primeros ${L.referenciaUsaSeg} s.`)}
          ${caja('GPU gratis al día', `${L.cuotaDiaMin.sinCuenta} · ${L.cuotaDiaMin.tokenGratis} · ${L.cuotaDiaMin.pro} min`, `Sin cuenta · token gratis · PRO. Cada pedido reserva ${L.gpuPorPedidoSeg} s.`)}
        </div>
        <div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:10px 12px;margin:0 0 16px;background:${C.quedan ? '#f6fbef' : '#fdf3f2'}">
          <b>Hoy: ${C.usados} de ${C.limite} bloques usados · ${C.quedan ? `te quedan ${C.quedan}` : 'sin cupo'}</b>${C.vuelve ? ` <span class="ayuda">· vuelve hacia las ${hora(C.vuelve)}</span>` : ''}
          <p class="ayuda" style="margin:4px 0 0">Cuándo usarla: <b>videos cortos de hasta ${C.limite} bloques</b> (≈ 1 min), que terminan en un día. Para clases de 2 a 3 min usa la voz local gratis (Piper) o activa «Avanzar por partes» en la clase.</p>
        </div>
        <h4 style="margin:4px 0 6px">1 · Elige la voz</h4>
        <p class="ayuda" style="margin:0 0 8px">Se usa en todas las clases con esta voz. Si la cambias, la próxima vez que generes una clase se rehace entera con la nueva: nunca se mezclan dos voces.</p>
        <div class="opciones" id="voces-hf">
          ${opVoz('avatar', 'usuario', 'Según el avatar', 'Docente hombre: voz de hombre. Docente mujer, robot o foto: voz de mujer.')}
          ${opVoz('mujer', 'mic', VS.mujer, 'La que trae el Space. Lista para usar.')}
          ${opVoz('hombre', 'mic', VS.hombre, 'La otra voz del Space. Lista para usar.')}
          ${opVoz('propia', 'ondas', 'Mi voz clonada', estado.voz.clonadaPropia ? 'Con tu grabación de referencia.' : 'Primero graba tu voz (paso 3).')}
        </div>
        <h4 style="margin:18px 0 6px">2 · Probar</h4>
        <textarea id="prueba-texto" rows="3" maxlength="${L.caracteres}" style="width:100%">Hola, soy docente del Centro de Informática de la USS. En esta clase vas a aprender a compartir archivos en Google Drive, paso a paso.</textarea>
        <div class="acciones" style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <button type="button" class="boton chico" id="b-probar">${ico('ondas', 14)} Probar esta voz</button>
          <span class="ayuda mono" id="prueba-cuenta"></span>
          <span class="ayuda" id="prueba-estado"></span>
        </div>
        <div id="prueba-res" style="margin-top:8px"></div>
        <details class="plegable" style="margin-top:14px" ${estado.voz.clonadaPropia ? 'open' : ''}>
          <summary>${ico('mic')} 3 · Mi voz clonada <span class="muted">· para después</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            <p class="ayuda" style="margin:0 0 8px">De 10 a ${L.referenciaMaxSeg} segundos hablando (se graba hasta ${L.referenciaMaxSeg} s), en un lugar silencioso y con el micrófono a un palmo. Puedes leer esto. <b>Clona solo tu voz o la de alguien que te dio permiso.</b></p>
            <p style="margin:0 0 10px;padding:10px 14px;border-left:3px solid var(--lima, #9bd21c);background:#f8f8f7;border-radius:6px;font-size:14px;line-height:1.5">${LEER}</p>
            <div id="ref-estado" style="margin-bottom:10px"></div>
            <div class="acciones" style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="boton chico prim" id="b-ref-grabar">${ico('mic', 14)} Grabar con el micrófono</button>
              <label class="boton chico" style="cursor:pointer">${ico('subir', 14)} Subir un audio<input type="file" id="ref-archivo" accept="audio/*,video/*" hidden></label>
            </div>
          </div>
        </details>
        <details class="plegable" style="margin-top:10px">
          <summary>${ico('ajustes')} 4 · Opciones avanzadas <span class="muted">· opcional</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            ${campo('HF_TOKEN', 'Token de Hugging Face', 'Opcional y gratis: más cuota diaria. huggingface.co › Settings › Access Tokens › tipo «Read» › botón «Copy» (empieza con hf_; no copies el nombre). Una sola cuenta.', { secreto: true })}
            <p class="ayuda" id="token-estado" style="margin:-2px 0 10px"></p>
            ${campo('VOZ_CLONADA_SPACE', 'Space de Hugging Face', 'Vacío = ResembleAI/Chatterbox-Multilingual-TTS-es-mx-latam (español latino).', { mono: true, ph: 'ResembleAI/Chatterbox-Multilingual-TTS-es-mx-latam' })}
            ${campo('VOZ_CLONADA_EXPRESION', 'Expresividad', '0,5 = natural. Más alto, más emoción (hasta 2).', { mono: true, ph: '0.5' })}
            ${campo('VOZ_CLONADA_LIMITE', 'Bloques de Hugging Face por día', `Vacío = ${L.bloquesDia || 6} (medido con token gratis). Con PRO puedes subirlo.`, { mono: true, ph: String(L.bloquesDia || 6) })}
          </div>
        </details>
      `;
      onRender = () => {
        let cambio = false;
        d.addEventListener('close', () => { if (cambio) recargar(); });
        const radioPropia = $('#voces-hf input[value="propia"]', d);
        const vozMarcada = () => ($('#voces-hf input:checked', d) || {}).value || 'avatar';
        const pintarPropia = () => {
          radioPropia.disabled = !estado.voz.clonadaPropia;
          radioPropia.closest('.opcion').style.opacity = estado.voz.clonadaPropia ? '' : '.55';
          $('small', radioPropia.closest('.opcion')).textContent = estado.voz.clonadaPropia ? 'Con tu grabación de referencia.' : 'Primero graba tu voz (paso 3).';
        };
        // elegir una voz la guarda al momento
        $('#voces-hf', d).onchange = async () => {
          const v = vozMarcada();
          try {
            await api('/api/ajustes', { method: 'POST', body: JSON.stringify({ VOZ_CLONADA_VOZ: v }) });
            estado.voz.clonadaVoz = v; estado.voz.clonada = v !== 'propia' || estado.voz.clonadaPropia; cambio = true;
            aviso(`Voz elegida: ${v === 'propia' ? 'tu voz clonada' : v === 'avatar' ? 'según el avatar' : VS[v]}`);
          } catch (err) { aviso(err.message, true); }
        };
        const pintarRef = () => {
          pintarPropia();
          $('#ref-estado', d).innerHTML = estado.voz.clonadaPropia
            ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls preload="metadata" id="ref-audio" src="/api/voz-clonada/referencia?t=${Date.now()}" style="height:36px"></audio>
                <button type="button" class="boton chico" id="b-ref-quitar">${ico('basura', 14)} Quitar</button><span class="ayuda" id="ref-dur"></span></div>`
            : `<p class="ayuda" style="margin:0">${pild(false, '', 'Todavía no grabaste tu voz')}</p>`;
          const au = $('#ref-audio', d);
          if (au) au.onloadedmetadata = () => {
            const seg = au.duration;
            if (!Number.isFinite(seg)) return;
            $('#ref-dur', d).textContent = `Dura ${seg.toFixed(1).replace('.', ',')} s · el modelo usa los primeros ${Math.min(L.referenciaUsaSeg, Math.floor(seg))} s`;
          };
          const q = $('#b-ref-quitar', d);
          if (q) q.onclick = async () => {
            if (!confirm('¿Quitar tu voz de referencia? Las clases ya generadas no cambian.')) return;
            await api('/api/voz-clonada/referencia', { method: 'DELETE' });
            estado.voz.clonadaPropia = false; cambio = true;
            if (vozMarcada() === 'propia') { $('#voces-hf input[value="avatar"]', d).checked = true; $('#voces-hf', d).onchange(); }
            pintarRef();
          };
        };
        const subirRef = async (blob, ext) => {
          aviso('Guardando tu voz…');
          const r = await fetch(`/api/voz-clonada/referencia?ext=${encodeURIComponent(ext)}`, { method: 'PUT', body: blob });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) return aviso(j.error || `Error ${r.status}`, true);
          estado.voz.clonadaPropia = true; cambio = true; pintarRef();
          aviso(`Voz de referencia guardada (${String(j.segundos).replace('.', ',')} s). Elige «Mi voz clonada» y pruébala.`);
        };
        pintarRef();
        api('/api/voz-clonada/token').then(t => {
          const el = $('#token-estado', d);
          if (!el) return;
          el.innerHTML = t.ok ? `${pild(true, `Token válido · cuenta ${esc(t.usuario)}${t.pro ? ' (PRO: 40 min al día)' : ` (gratis: ${L.cuotaDiaMin.tokenGratis} min al día)`}`)}`
            : t.error === 'sin token' ? `Sin token: ${L.cuotaDiaMin.sinCuenta} min de GPU al día por tu IP.` : `<span style="color:var(--peligro, #c0392b)">Token guardado con problema: ${esc(t.error)}.</span>`;
        }).catch(() => {});
        $('#ref-archivo', d).onchange = e => {
          const f = e.target.files[0];
          if (f) subirRef(f, (f.name.split('.').pop() || 'm4a').toLowerCase());
        };
        const bGrabar = $('#b-ref-grabar', d);
        let rec = null;
        bGrabar.onclick = async () => {
          if (rec && rec.state === 'recording') return rec.stop();
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
            return aviso('Desde esta dirección el navegador no deja usar el micrófono. Entra desde la PC del estudio (http://localhost:8080) o sube un audio grabado con el celular.', true);
          }
          let flujo;
          try { flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
          catch { return aviso('No hay permiso para usar el micrófono', true); }
          const partes = [];
          rec = new MediaRecorder(flujo);
          let seg = 0;
          const reloj = setInterval(() => { seg++; bGrabar.innerHTML = `${ico('x', 14)} Detener · ${seg} / ${L.referenciaMaxSeg} s`; }, 1000);
          const tope = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, L.referenciaMaxSeg * 1000 + 500);
          rec.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
          rec.onstop = () => {
            clearInterval(reloj); clearTimeout(tope);
            flujo.getTracks().forEach(t => t.stop());
            bGrabar.innerHTML = `${ico('mic', 14)} Grabar otra vez`;
            const tipo = rec.mimeType || 'audio/webm';
            subirRef(new Blob(partes, { type: tipo }), /mp4/.test(tipo) ? 'mp4' : /ogg/.test(tipo) ? 'ogg' : 'webm');
          };
          rec.start();
          bGrabar.innerHTML = `${ico('x', 14)} Detener · 0 / ${L.referenciaMaxSeg} s`;
          aviso(`Grabando: lee el texto con calma. Se detiene sola a los ${L.referenciaMaxSeg} s.`);
        };
        const cuenta = () => {
          const n = $('#prueba-texto', d).value.length;
          const c = $('#prueba-cuenta', d);
          c.textContent = `${n} / ${L.caracteres} caracteres`;
          c.style.color = n >= L.caracteres ? 'var(--peligro, #c0392b)' : '';
        };
        $('#prueba-texto', d).oninput = cuenta;
        cuenta();
        const bProbar = $('#b-probar', d);
        bProbar.onclick = async () => {
          const frase = $('#prueba-texto', d).value.trim();
          const voz = vozMarcada();
          if (!frase) return aviso('Escribe una frase para probar', true);
          if (voz === 'propia' && !estado.voz.clonadaPropia) return aviso('Primero graba o sube tu voz en el paso 3', true);
          bProbar.disabled = true;
          $('#prueba-estado', d).textContent = 'Generando en Hugging Face… (10 a 40 s)';
          try {
            const r = await fetch('/api/voz-clonada/probar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto: frase, voz }) });
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
            const u = URL.createObjectURL(await r.blob());
            $('#prueba-res', d).innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls autoplay src="${u}" style="height:36px"></audio>
              <a class="boton chico" href="${u}" download="voz-hugging-face-${voz}.wav">${ico('descargar', 14)} Descargar</a></div>`;
            $('#prueba-estado', d).textContent = '';
          } catch (err) {
            $('#prueba-estado', d).textContent = '';
            aviso(err.message, true);
          } finally { bProbar.disabled = false; }
        };
      };
    } else if (id === 'voicestudio') {
      titulo = `${marcaIco('audio')} Tu voz en esta PC · VoiceStudio`;
      descripcion = `Tu voz clonada, generada en esta PC con <b>VoiceStudio</b> (app gratis y de código abierto) y el modelo <b>MOSS-TTS-Nano</b> (licencia Apache-2.0: sirve para la USS). Sin internet, sin cuota diaria y sin pagar. El estudio abre la app solo cuando la necesita. <b>Clona solo tu voz o la de alguien que te dio permiso.</b>`;
      cuerpoHtml = `
        <div id="vs-estado" style="margin:0 0 16px"><span class="ayuda"><span class="anillo-carga"></span> Revisando VoiceStudio…</span></div>
        <h4 style="margin:4px 0 6px">Voz que se clona</h4>
        <p class="ayuda" style="margin:0 0 8px">La voz de VoiceStudio que usan tus clases. Cuando crees la tuya, aparece aquí como «Mi voz (Estudio USS)».</p>
        <div id="vs-voces" style="margin:0 0 16px"><span class="ayuda"><span class="anillo-carga"></span> Cargando las voces…</span></div>
        <h4 style="margin:4px 0 6px">Probar la voz elegida</h4>
        <textarea id="vs-texto" rows="3" style="width:100%;box-sizing:border-box">Hola, soy docente del Centro de Informática de la USS. En esta clase vas a aprender, paso a paso, a usar la inteligencia artificial con criterio.</textarea>
        <div class="acciones" style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><button type="button" class="boton chico" id="vs-probar">${ico('ondas', 14)} Probar mi voz</button><span class="ayuda" id="vs-probar-estado"></span></div>
        <p class="ayuda" style="margin:6px 0 0">La primera prueba después de abrir VoiceStudio tarda un poco más (carga el modelo en memoria). Las siguientes salen en casi lo mismo que dura la frase. No cierres la app mientras genera.</p>
        <div id="vs-res" style="margin-top:8px"></div>
        <details class="plegable" style="margin-top:14px">
          <summary>${ico('ajustes')} Opciones avanzadas <span class="muted">· opcional</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            ${campo('VOICESTUDIO_MOTOR', 'Motor de VoiceStudio', 'Vacío = moss-tts-nano (Apache-2.0, rápido, Mac y Windows). No uses omnivoice para la USS: su modelo prohíbe el uso comercial.', { mono: true, ph: 'moss-tts-nano' })}
            ${campo('VOICESTUDIO_URL', 'Dirección de VoiceStudio', 'Vacío = http://127.0.0.1:3900 (la app en esta PC).', { mono: true, ph: 'http://127.0.0.1:3900' })}
          </div>
        </details>
      `;
      onRender = () => {
        let cambio = false;
        let vivo = true;
        d.addEventListener('close', () => { vivo = false; if (cambio) recargar(); });
        const caja = $('#vs-estado', d);
        const fila = (ok, txt, extra = '') => `<li style="display:flex;gap:8px;align-items:center;margin:5px 0;flex-wrap:wrap">${ok ? ico('check', 15) : ico('alerta', 15)}<span style="flex:1 1 220px;min-width:0">${txt}</span>${extra}</li>`;
        // VoiceStudio no esta instalada en esta PC: guia paso a paso segun el sistema (Mac con chip M o Windows)
        const pintarGuia = s => {
          const mac = s.sistema === 'darwin';
          const win = s.sistema === 'win32';
          const archivo = mac ? (s.arquitectura === 'arm64' ? 'VoiceStudio-…-mac-arm64.dmg' : 'VoiceStudio-…-mac-x64.dmg') : win ? 'VoiceStudio-…-win-x64.exe' : 'el archivo para tu sistema';
          const paso = (n, t) => `<li style="display:flex;gap:10px;margin:0 0 10px"><b style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--lima, #9bd21c);color:#111;display:grid;place-items:center;font-size:12px">${n}</b><span style="line-height:1.5">${t}</span></li>`;
          caja.innerHTML = `<div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:12px 14px;background:#fdf9ef">
              <p style="margin:0 0 4px;display:flex;gap:6px;align-items:center">${ico('alerta', 15)}<b>VoiceStudio no está instalada en esta PC</b></p>
              <p class="ayuda" style="margin:0 0 12px">Es gratis y la instalas una sola vez. Sigue estos pasos y vuelve aquí.</p>
              ${mac && s.arquitectura !== 'arm64' ? '<p class="ayuda" style="margin:0 0 12px"><b>Ojo:</b> esta Mac tiene chip Intel. VoiceStudio abre, pero no genera la voz bien aquí: usa mejor la voz local gratis (Piper).</p>' : ''}
              ${win ? '<p class="ayuda" style="margin:0 0 12px"><b>Ojo:</b> con tarjeta NVIDIA va rápido; sin ella funciona, pero lento. Para clases largas, la voz local gratis (Piper) es más rápida.</p>' : ''}
              <ol style="list-style:none;padding:0;margin:0">
                ${paso(1, `Descárgala de su página oficial: <a href="${esc(s.descargas)}" target="_blank" rel="noopener">github.com/debpalash/VoiceStudio › Releases</a>. Elige la versión <b>0.5.9 o más nueva</b>, aunque diga «beta» (la 0.5.8 falla con el motor rápido MOSS-TTS-Nano), y el archivo <code>${archivo}</code>${mac ? ' (pide macOS 13.3 o más nuevo)' : ''}.`)}
                ${paso(2, mac ? 'Abre el .dmg y arrastra <b>VoiceStudio</b> a la carpeta Aplicaciones.'
                  : 'Ejecuta el instalador. No está firmado, así que Windows puede decir «Windows protegió su PC». Si lo bajaste de la página oficial y confías en él, pulsa «Más información» y luego «Ejecutar de todas formas»: esa decisión es tuya.')}
                ${paso(3, 'Abre VoiceStudio. La pregunta de estadísticas es tuya (puedes decir «No, gracias»). Luego pulsa <b>«Instalar entorno local»</b>: baja Python y bibliotecas de IA (varios GB; necesita 5 GB libres) y tarda unos minutos.')}
                ${paso(4, 'Vuelve aquí y pulsa <b>«Revisar otra vez»</b>. Después pulsa <b>«Instalar el motor moss-tts-nano»</b> (0,4 GB, licencia Apache-2.0).')}
                ${paso(5, 'Graba tu voz (10 a 20 s) y pulsa <b>«Crear mi voz en VoiceStudio»</b>. Desde ahí, en cada clase eliges «Tu voz (en esta PC)».')}
              </ol>
              <div class="acciones" style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">
                <a class="boton chico prim" href="${esc(s.descargas)}" target="_blank" rel="noopener">${ico('descargar', 14)} Ir a la descarga</a>
                <button type="button" class="boton chico" id="vs-revisar">Revisar otra vez</button>
              </div>
            </div>`;
          $('#vs-revisar', d).onclick = () => { caja.innerHTML = '<span class="ayuda"><span class="anillo-carga"></span> Revisando VoiceStudio…</span>'; pintar(); };
        };
        const pintar = async () => {
          let s;
          try { s = await api('/api/voicestudio/estado'); } catch (err) { caja.innerHTML = `<p class="ayuda">${esc(err.message)}</p>`; return; }
          if (!vivo) return;
          if (!s.instalada) return pintarGuia(s);
          const motorOk = s.abierta && s.motorListo && s.modeloListo;
          const todo = motorOk && s.referencia && s.perfilExiste;
          const dl = s.descarga;
          const textoMotor = s.motorListo && s.modeloListo ? `Motor ${esc(s.motorNombre || s.motor)} listo${s.dispositivo === 'mps' ? ' · usa la GPU del Mac' : ''}`
            : dl ? `Bajando el modelo ${esc(s.motor)}: ${dl.gb} de ${dl.de} GB${dl.faltaSeg ? ` · faltan unos ${Math.max(1, Math.round(dl.faltaSeg / 60))} min` : ''}`
            : `Falta instalar el motor ${esc(s.motor)}${s.modeloGb ? ` (${s.modeloGb} GB)` : ''} en VoiceStudio`;
          caja.innerHTML = `<ul style="list-style:none;padding:10px 14px;margin:0;border:1px solid var(--linea, #e5e5e3);border-radius:8px;background:${todo ? '#f6fbef' : '#fff'}">
              ${fila(s.abierta, s.abierta ? `VoiceStudio abierta${s.version ? ` (versión ${esc(s.version)})` : ''}` : s.iniciando ? 'VoiceStudio está arrancando…' : 'VoiceStudio está cerrada', s.abierta ? '' : '<button type="button" class="boton chico" id="vs-abrir">Abrir VoiceStudio</button>')}
              ${s.abierta ? fila(s.motorListo && s.modeloListo, textoMotor, s.motorListo && s.modeloListo || dl ? '' : `<button type="button" class="boton chico" id="vs-motor">Instalar el motor ${esc(s.motor)}${s.modeloGb ? ` (${s.modeloGb} GB)` : ''}</button>`) : ''}
              ${fila(s.referencia, s.referencia ? 'Tu grabación está lista (la misma de Voz Hugging Face › Mi voz clonada)' : 'Falta tu grabación: 10 a 20 s de tu voz', s.referencia ? '' : '<button type="button" class="boton chico" id="vs-grabar">Grabar mi voz</button>')}
              ${fila(s.perfilExiste, !s.perfilExiste ? 'Aún no eliges la voz que se clona (abajo)'
                : s.perfilPropio ? 'Voz en uso: tu voz. Elígela en cada clase con «Tu voz (en esta PC)»'
                : `Voz en uso: ${esc(s.perfilNombre)}${s.perfilDemo ? ' (la de prueba de VoiceStudio)' : ''}. Cuando grabes la tuya, créala abajo`)}
            </ul>
            <div class="acciones" style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap">
              <button type="button" class="boton chico ${s.perfilExiste ? '' : 'prim'}" id="vs-crear" ${motorOk && s.referencia ? '' : 'disabled'}>${ico('mic', 14)} ${s.perfilPropio ? 'Actualizar mi voz con mi grabación' : 'Crear mi voz en VoiceStudio'}</button>
              <span class="ayuda" id="vs-crear-estado"></span>
            </div>`;
          const bAbrir = $('#vs-abrir', d);
          if (bAbrir) bAbrir.onclick = async () => {
            bAbrir.disabled = true;
            bAbrir.innerHTML = '<span class="anillo-carga"></span> Abriendo… (hasta 1 min)';
            try { await api('/api/voicestudio/abrir', { method: 'POST' }); } catch (err) { aviso(err.message, true); }
            pintar();
          };
          const bMotor = $('#vs-motor', d);
          if (bMotor) bMotor.onclick = async () => {
            bMotor.disabled = true;
            bMotor.innerHTML = '<span class="anillo-carga"></span> Empezando la descarga…';
            try { await api('/api/voicestudio/instalar-motor', { method: 'POST' }); } catch (err) { aviso(err.message, true); }
            pintar();
          };
          const bGrabar = $('#vs-grabar', d);
          if (bGrabar) bGrabar.onclick = () => { d.close(); abrirModalAjuste('clonada'); };
          const bCrear = $('#vs-crear', d);
          bCrear.onclick = async () => {
            bCrear.disabled = true;
            $('#vs-crear-estado', d).innerHTML = '<span class="anillo-carga"></span> Creando tu voz en VoiceStudio…';
            try {
              await api('/api/voicestudio/perfil', { method: 'POST' });
              estado.voz.voicestudio = true;
              cambio = true;
              aviso('Tu voz quedó creada en VoiceStudio');
            } catch (err) { aviso(err.message, true); }
            pintar();
            pintarVoces();
          };
          // mientras baja el modelo o arranca la app, se actualiza solo
          if (vivo && (dl || s.iniciando)) setTimeout(() => { if (vivo) pintar(); }, 5000);
        };
        // las voces guardadas en VoiceStudio: la elegida es la que se clona en las clases
        const pintarVoces = async () => {
          const cv = $('#vs-voces', d);
          let r;
          try { r = await api('/api/voicestudio/voces'); } catch (err) { cv.innerHTML = `<p class="ayuda">Abre VoiceStudio para ver sus voces (${esc(err.message)}).</p>`; return; }
          if (!vivo) return;
          const nota = v => v.propia ? 'Tu grabación' : v.demo ? 'Voz de prueba de VoiceStudio, grabada en inglés: en español se oye con acento' : `Voz de VoiceStudio${v.idioma ? ` · ${esc(v.idioma)}` : ''}`;
          cv.innerHTML = `${r.voces.map(v => `<label class="opcion"><input type="radio" name="vs-voz" value="${esc(v.id)}" ${r.actual === v.id ? 'checked' : ''}>
              <span class="modo-ico">${ico(v.propia ? 'mic' : 'ondas', 16)}</span><span><b>${esc(v.nombre)}</b><small>${nota(v)}</small></span>
              <button type="button" class="boton chico" data-oir="${esc(v.id)}" style="margin-left:auto">${ico('play', 13)} Original</button></label>`).join('')}
            ${r.voces.some(v => v.propia) ? '' : `<button type="button" class="boton chico" id="vs-grabar-2" style="margin-top:8px">${ico('mic', 14)} Grabar mi voz para clonarla</button>`}`;
          $$('[name="vs-voz"]', cv).forEach(x => {
            x.onchange = async () => {
              try {
                await api('/api/voicestudio/usar', { method: 'POST', body: JSON.stringify({ id: x.value }) });
                estado.voz.voicestudio = true;
                cambio = true;
                aviso('Listo: tus clases usarán esta voz');
                pintar();
              } catch (err) { aviso(err.message, true); pintarVoces(); }
            };
          });
          $$('[data-oir]', cv).forEach(b => {
            b.onclick = e => { e.preventDefault(); new Audio(`/api/voicestudio/voces/${encodeURIComponent(b.dataset.oir)}/audio`).play().catch(() => aviso('No se pudo reproducir la voz original', true)); };
          });
          const g = $('#vs-grabar-2', cv);
          if (g) g.onclick = () => { d.close(); abrirModalAjuste('clonada'); };
        };
        pintar();
        pintarVoces();
        const bProbar = $('#vs-probar', d);
        bProbar.onclick = async () => {
          const frase = $('#vs-texto', d).value.trim();
          if (!frase) return aviso('Escribe una frase para probar', true);
          bProbar.disabled = true;
          const t0 = Date.now();
          const marca = () => { $('#vs-probar-estado', d).innerHTML = `<span class="anillo-carga"></span> Generando con tu voz en esta PC… ${mmss((Date.now() - t0) / 1000)}`; };
          marca();
          const reloj = setInterval(marca, 500);
          try {
            const r = await fetch('/api/voicestudio/probar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto: frase }) });
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
            const u = URL.createObjectURL(await r.blob());
            $('#vs-res', d).innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls autoplay src="${u}" style="height:36px"></audio>
              <a class="boton chico" href="${u}" download="mi-voz-prueba.wav">${ico('descargar', 14)} Descargar</a></div>`;
          } catch (err) {
            aviso(err.message, true);
          } finally {
            clearInterval(reloj);
            $('#vs-probar-estado', d).textContent = '';
            bProbar.disabled = false;
          }
        };
      };
    } else if (id === 'redes') {
      titulo = `${marcaIco('youtube')} Redes sociales · publicar y programar`;
      descripcion = `Publica cada clase en YouTube, Facebook, Instagram y TikTok, ahora o a una hora. Cada red pide una <b>app de desarrollador a tu nombre</b> (gratis): la creas una sola vez con la guía de cada red. Las claves quedan solo en esta PC. <b>YouTube y Facebook</b> guardan la hora ellos mismos; <b>Instagram y TikTok</b> los publica el estudio a la hora, así que esta PC y la web deben estar encendidas.`;
      const paso = (n, t) => `<li style="display:flex;gap:10px;margin:0 0 8px"><b style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--lima, #9bd21c);color:#111;display:grid;place-items:center;font-size:12px">${n}</b><span style="line-height:1.5">${t}</span></li>`;
      const guia = pasos => `<details class="plegable" style="margin:8px 0 4px"><summary>${ico('info')} Cómo crear la app, paso a paso ${ico('abajo')}</summary><ol style="list-style:none;padding:8px 0 0;margin:0">${pasos.map((t, k) => paso(k + 1, t)).join('')}</ol></details>`;
      const bloque = (red, nombre, cuerpo) => `<section style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:12px 14px;margin:0 0 12px">
          <h4 style="margin:0 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">${marcaIco(red, nombre)} ${nombre} <span id="rs-${red}" style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"></span></h4>${cuerpo}</section>`;
      cuerpoHtml = `
        ${bloque('youtube', 'YouTube', `
          <p class="ayuda" style="margin:0">Usa el mismo cliente de Google de «Google Drive USS». Sube el video y YouTube lo publica solo a la hora elegida.</p>
          ${guia([
            'En <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud</a>, en el mismo proyecto de Google Drive, activa <b>YouTube Data API v3</b>.',
            'En <b>Pantalla de consentimiento de OAuth</b>: si está en «Prueba», agrega tu correo como usuario de prueba. En «Prueba» el permiso dura 7 días; en «Producción» no vence.',
            'Pulsa <b>Conectar YouTube</b> aquí, en la PC del estudio, y elige la cuenta del canal.',
            '<b>Importante:</b> Google deja en <b>privado</b> los videos que suben los proyectos nuevos sin auditoría. Para que se publiquen solos, pide la auditoría con el <a href="https://support.google.com/youtube/contact/yt_api_form" target="_blank" rel="noopener">formulario de la API de YouTube</a>. Mientras tanto, el video queda privado y lo haces público en YouTube Studio.',
          ])}
          ${campo('YOUTUBE_PRIVACIDAD', 'Al publicar ahora', '<code>public</code>, <code>unlisted</code> (oculto) o <code>private</code>. Vacío = public. Lo programado queda privado hasta la hora.', { mono: true, ph: 'public' })}
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-con-youtube">${ico('der', 14)} Conectar YouTube</button></div>`)}
        ${bloque('facebook', 'Facebook e Instagram', `
          <p class="ayuda" style="margin:0">Una app de Meta conecta tu página de Facebook y la cuenta de Instagram vinculada a ella. Facebook guarda la hora; Instagram lo publica el estudio.</p>
          ${guia([
            'En <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com › Mis apps</a>, crea una app de tipo <b>Empresa</b> (Business).',
            'Agrega los casos de uso para <b>administrar tu página</b> y <b>publicar en Instagram</b>. Tu Instagram debe ser una cuenta profesional (empresa o creador) vinculada a la página.',
            'En la app, <b>Configuración › Básica</b>: copia el <b>ID de la app</b> y la <b>Clave secreta</b> aquí abajo y pulsa <b>Guardar ajustes</b>.',
            'Abre el <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener">Explorador de la API Graph</a>, elige tu app y genera un token de usuario con estos permisos: <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code>, <code>instagram_basic</code>, <code>instagram_content_publish</code> y <code>business_management</code>.',
            'Pega ese token abajo y pulsa <b>Buscar mis páginas</b>. Elige la página: el estudio guarda un permiso de la página que no vence mientras no cambies tu contraseña ni quites el acceso.',
            'Si eres administrador de la app y de la página, publica sin la revisión de Meta. Para páginas de otras personas, Meta pide revisar la app.',
          ])}
          ${campo('META_APP_ID', 'ID de la app de Meta', '', { mono: true, ph: '1234567890' })}
          ${campo('META_APP_SECRET', 'Clave secreta de la app', '', { secreto: true })}
          <label for="rs-meta-token">Token de usuario <span class="muted">· no se guarda</span></label>
          <input type="password" id="rs-meta-token" class="mono" autocomplete="off" spellcheck="false" placeholder="Pega el token del Explorador de la API Graph">
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-meta-buscar">${ico('buscar', 14)} Buscar mis páginas</button></div>
          <div id="rs-meta-paginas" style="margin-top:8px"></div>`)}
        ${bloque('tiktok', 'TikTok', `
          <p class="ayuda" style="margin:0">TikTok no guarda la hora: el estudio publica el video a la hora elegida.</p>
          ${guia([
            'En <a href="https://developers.tiktok.com/apps/" target="_blank" rel="noopener">developers.tiktok.com › Manage apps</a>, crea una app y elige la plataforma <b>Desktop</b>.',
            'Agrega los productos <b>Login Kit</b> y <b>Content Posting API</b>, y activa <b>Direct Post</b>. Permisos: <code>user.info.basic</code> y <code>video.publish</code>.',
            'En Login Kit, como Redirect URI escribe <code>http://127.0.0.1:*/callback/</code> (tal cual, con el asterisco).',
            'Copia el <b>Client key</b> y el <b>Client secret</b> aquí abajo y pulsa <b>Guardar ajustes</b>. Luego abre otra vez esta ventana y pulsa <b>Conectar TikTok</b>.',
            'Mientras TikTok no revise tu app, solo publica en cuentas <b>privadas</b>, como «Solo yo», y hasta 5 cuentas al día. Para publicar en público, envía la app a revisión desde el mismo portal.',
          ])}
          ${campo('TIKTOK_CLIENT_KEY', 'Client key', '', { mono: true })}
          ${campo('TIKTOK_CLIENT_SECRET', 'Client secret', '', { secreto: true })}
          ${campo('TIKTOK_PRIVACIDAD', 'Quién lo ve', '<code>PUBLIC_TO_EVERYONE</code>, <code>MUTUAL_FOLLOW_FRIENDS</code>, <code>FOLLOWER_OF_CREATOR</code> o <code>SELF_ONLY</code>. Si la cuenta no lo permite, se usa SELF_ONLY.', { mono: true, ph: 'PUBLIC_TO_EVERYONE' })}
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-con-tiktok">${ico('der', 14)} Conectar TikTok</button></div>`)}
      `;
      onRender = () => {
        let vivo = true;
        let cambio = false;
        d.addEventListener('close', () => { vivo = false; if (cambio) recargar(); });
        const est = (ok, cuenta, no) => pild(ok, cuenta ? `Conectado · ${esc(cuenta)}` : 'Conectado', no);
        const pintarEstado = async () => {
          let s;
          try { s = await api('/api/redes/estado'); } catch { return null; }
          if (!vivo) return s;
          $('#rs-youtube', d).innerHTML = est(s.youtube.conectado, s.youtube.cuenta, s.youtube.cliente ? 'Sin conectar' : 'Falta el cliente de Google');
          $('#rs-facebook', d).innerHTML = `${est(s.facebook.conectado, s.facebook.cuenta, 'Sin conectar')}${s.facebook.conectado ? est(s.instagram.conectado, s.instagram.cuenta, 'Sin Instagram') : ''}`;
          $('#rs-tiktok', d).innerHTML = est(s.tiktok.conectado, s.tiktok.cuenta, s.tiktok.app ? 'Sin conectar' : 'Falta la app');
          $('#rs-con-youtube', d).disabled = !s.youtube.cliente;
          $('#rs-con-tiktok', d).disabled = !s.tiktok.app;
          return s;
        };
        pintarEstado();
        const conectar = red => async () => {
          const b = $(`#rs-con-${red}`, d);
          const texto0 = b.innerHTML;
          b.disabled = true;
          try {
            const { url } = await api(`/api/redes/${red}/conectar`, { method: 'POST' });
            const w = window.open(url, '_blank');
            if (w) w.opener = null;
            else aviso(`Tu navegador bloqueó la ventana: permite las ventanas emergentes de esta página y vuelve a pulsar «Conectar ${NOMBRE_RED[red]}»`, true);
            b.innerHTML = '<span class="anillo-carga"></span> Esperando tu permiso en la otra pestaña…';
            const desde = Date.now();
            const mirar = async () => {
              if (!vivo) return;
              const s = await pintarEstado();
              if (s && s[red].conectado) { cambio = true; aviso(`${NOMBRE_RED[red]} conectado`); b.innerHTML = `${ico('check', 14)} Conectado`; return; }
              if (Date.now() - desde < 5 * 60e3) setTimeout(mirar, 3000);
              else { b.disabled = false; b.innerHTML = texto0; }
            };
            setTimeout(mirar, 3000);
          } catch (err) { aviso(err.message, true); b.disabled = false; b.innerHTML = texto0; }
        };
        $('#rs-con-youtube', d).onclick = conectar('youtube');
        $('#rs-con-tiktok', d).onclick = conectar('tiktok');
        $('#rs-meta-buscar', d).onclick = async () => {
          const caja = $('#rs-meta-paginas', d);
          caja.innerHTML = '<span class="ayuda"><span class="anillo-carga"></span> Buscando tus páginas…</span>';
          try {
            const { paginas } = await api('/api/redes/meta/paginas', { method: 'POST', body: JSON.stringify({ token: $('#rs-meta-token', d).value }) });
            $('#rs-meta-token', d).value = '';
            caja.innerHTML = paginas.map(pg => `<div style="display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap"><b>${esc(pg.nombre)}</b>
              <span class="ayuda">${pg.igUsuario ? `Instagram @${esc(pg.igUsuario)}` : 'sin Instagram vinculado'}</span>
              <button type="button" class="boton chico prim" data-pagina="${esc(pg.id)}" style="margin-left:auto">Usar esta página</button></div>`).join('');
            $$('[data-pagina]', caja).forEach(b => {
              b.onclick = async () => {
                b.disabled = true;
                try {
                  await api('/api/redes/meta/pagina', { method: 'POST', body: JSON.stringify({ id: b.dataset.pagina }) });
                  cambio = true;
                  aviso('Página conectada');
                  caja.innerHTML = '';
                  pintarEstado();
                } catch (err) { aviso(err.message, true); b.disabled = false; }
              };
            });
          } catch (err) { caja.innerHTML = ''; aviso(err.message, true); }
        };
      };
    } else if (id === 'azure') {
      titulo = `${marcaIco('azure')} Microsoft Azure Speech`;
      descripcion = `Voces neurales con acento de Perú (<b>es-PE-CamilaNeural</b> y <b>es-PE-AlexNeural</b>). El plan gratuito F0 incluye <b>500.000 caracteres gratis al mes</b> (~240 clases académicas).`;
      cuerpoHtml = `
        ${campo('AZURE_SPEECH_KEY', 'Clave de Azure (Key 1)', 'portal.azure.com › crea recurso «Speech» plan F0 gratis › Keys and Endpoint.', { secreto: true })}
        ${campo('AZURE_SPEECH_REGION', 'Región de Azure', 'En minúsculas: eastus, brazilsouth, westeurope…', { mono: true, ph: 'eastus' })}
        ${campo('AZURE_VOZ', 'Voz por defecto', 'Perú: es-PE-CamilaNeural (mujer) o es-PE-AlexNeural (hombre).', { mono: true, ph: 'es-PE-CamilaNeural' })}
      `;
    } else if (id === 'piper') {
      titulo = `${marcaIco('audio')} Piper · Voz local gratis (sin red)`;
      descripcion = `Sintetizador neural que funciona directamente en la PC del estudio. Sin internet, sin límites de caracteres y sin costo.`;
      cuerpoHtml = `
        <div style="background:#f3f3f3;padding:10px 14px;border-radius:8px;font-size:13px;color:#232323;margin-bottom:8px">
          Para instalarla en Mac ejecuta <code>./INSTALAR-VOZ-LOCAL.command</code> (en Windows: <code>INSTALAR-VOZ-LOCAL.bat</code>) en la carpeta del estudio.
        </div>
        ${campo('PIPER_VOZ', 'Modelo de voz de Piper', 'Vacío = es_MX-claude-high. Otras: es_MX-ald-medium, es_AR-daniela-high.', { mono: true, ph: 'es_MX-claude-high' })}
        ${campo('VOZ_LOCAL_URL', 'Servidor alternativo (Docker / OpenAI TTS)', 'Opcional. Ej: http://localhost:8880/v1', { mono: true, ph: 'http://localhost:8880/v1' })}
        ${campo('VOZ_LOCAL_VOZ', 'Voz del servidor alternativo', 'Ej: ef_dora o em_alex.', { mono: true, ph: 'ef_dora' })}
      `;
    } else if (id === 'sistema') {
      titulo = `${ico('volumen', 18)} Voz del sistema`;
      descripcion = `Utiliza el motor nativo de síntesis de voz del sistema operativo. Es gratuita, inmediata y funciona sin conexión, pensada para pruebas de respaldo.`;
      cuerpoHtml = `
        <div style="background:#f8f8f7;border:1px solid var(--linea);padding:14px;border-radius:8px;font-size:13px;line-height:1.5">
          <p style="margin:0 0 8px"><b>Estado:</b> Disponible de fábrica en la PC del estudio (no requiere clave ni instalación).</p>
          <p style="margin:0;color:var(--gris)">Si deseas que sea la voz predeterminada para nuevas clases, selecciónala en la tarjeta <b>«Voz predeterminada»</b>.</p>
        </div>
      `;
    } else if (id === 'gemini') {
      titulo = `${marcaIco('gemini')} Google Gemini · Visión de láminas`;
      descripcion = `Motor multimodal de alta resolución para la <b>Opción 1 (Láminas con imágenes)</b>. Analiza diapositivas de PowerPoint, Canva o Nano Banana y redacta la narración docente sincronizada.`;
      cuerpoHtml = `
        ${campo('IA_VISION_URL', 'Dirección del endpoint API', 'Gemini: https://generativelanguage.googleapis.com/v1beta/openai · Groq: https://api.groq.com/openai/v1', { mono: true, ph: 'https://generativelanguage.googleapis.com/v1beta/openai' })}
        ${campo('IA_VISION_KEY', 'API Key de Gemini (Google AI Studio)', 'aistudio.google.com › Get API Key (gratis hasta 1.500 clases diarias con cuenta Google).', { secreto: true })}
        ${campo('IA_VISION_MODELO', 'Modelo Multimodal', 'Gemini: gemini-2.0-flash o gemini-1.5-flash · Groq: qwen/qwen3.8-27b', { mono: true, ph: estado.ia.modeloVision || 'gemini-2.0-flash' })}
      `;
    } else if (id === 'groq') {
      titulo = `${marcaIco('groq')} Groq · Guion y diapositivas HTML`;
      descripcion = `Inferencia rápida para redactar guiones docentes y generar diapositivas animadas en HTML sin costo.`;
      cuerpoHtml = `
        ${campo('IA_GRATIS_URL', 'Dirección de la API', 'Groq: https://api.groq.com/openai/v1 · Ollama: http://localhost:11434/v1', { mono: true, ph: 'https://api.groq.com/openai/v1' })}
        ${campo('IA_GRATIS_KEY', 'API Key de Groq', 'console.groq.com › API Keys (gratis).', { secreto: true })}
        ${campo('IA_GRATIS_MODELO', 'Modelo de Lenguaje', 'Recomendado: openai/gpt-oss-120b o qwen/qwen3.8-27b', { mono: true, ph: 'openai/gpt-oss-120b' })}
      `;
    } else if (id === 'claude') {
      titulo = `${marcaIco('claude')} Anthropic Claude`;
      descripcion = `Modelo de lenguaje con redacción docente estructurada para asignaturas técnicas y guiones extensos.`;
      cuerpoHtml = `
        ${campo('ANTHROPIC_API_KEY', 'API Key de Anthropic', 'platform.claude.com › API Keys.', { secreto: true })}
        ${campo('CLAUDE_MODELO', 'Modelo de Claude', 'Vacío = claude-opus-5-5 (máxima calidad). Otras opciones: claude-3-5-sonnet-20241022.', { mono: true, ph: 'claude-opus-5-5' })}
      `;
    } else if (id === 'ollama') {
      titulo = `${marcaIco('ollama')} Ollama · Modelos locales`;
      descripcion = `Ejecuta modelos LLM abiertos (Llama 3, Mistral, Qwen) de forma local y privada sin enviar datos a la nube.`;
      cuerpoHtml = `
        <div style="background:#f3f3f3;padding:10px 14px;border-radius:8px;font-size:13px;color:#232323;margin-bottom:8px">
          Requiere tener instalada la aplicación <b>Ollama</b> (<a href="https://ollama.com" target="_blank" rel="noopener">ollama.com</a>) en la PC del estudio.
        </div>
        ${campo('IA_GRATIS_URL', 'Dirección del servidor local de Ollama', 'Por defecto: http://localhost:11434/v1', { mono: true, ph: 'http://localhost:11434/v1' })}
        ${campo('IA_GRATIS_MODELO', 'Nombre del modelo en Ollama', 'Ej: llama3.2, qwen2.5, mistral', { mono: true, ph: 'llama3.2' })}
      `;
    } else if (id === 'voz_defecto') {
      titulo = `${marcaIco('audio')} Voz predeterminada de las clases`;
      descripcion = `Elige el motor de voz con el que se generarán por defecto los videos de las nuevas clases creadas en el estudio.`;
      cuerpoHtml = `
        <label for="modal-VOZ">Voz por defecto para nuevas clases</label>
        <select id="modal-VOZ" name="VOZ">
          <option value="auto">Automática (Grabación › Tu voz en esta PC › Hugging Face › ElevenLabs › Azure › Local › Sistema)</option>
          <option value="voicestudio">Tu voz en esta PC (VoiceStudio, sin internet ni cuota)</option>
          <option value="clonada">Voz gratis de Hugging Face (del Space o tu voz clonada)</option>
          <option value="elevenlabs">ElevenLabs (Voz humana clonada o George / Sarah)</option>
          <option value="azure">Azure Speech (Voces peruanas Camila / Alex)</option>
          <option value="local">Voz local gratis (Piper sin conexión)</option>
          <option value="sistema">Voz del sistema</option>
        </select>
      `;
      onRender = () => {
        const sel = $('#modal-VOZ', d);
        if (sel) sel.value = a.VOZ || 'auto';
      };
    } else if (id === 'drive') {
      titulo = `${marcaIco('google-drive')} Google Drive USS · Almacenamiento`;
      descripcion = `Sube y organiza automáticamente los videos finales (.mp4) y las láminas interactivas (.html) directamente en la carpeta institucional compartida de Google Drive.`;
      cuerpoHtml = `
        ${campo('DRIVE_CARPETA_ID', 'Enlace de la carpeta compartida en Drive', 'Pega el enlace de la carpeta compartida de Google Drive (debes ser Editor).', { mono: true, ph: 'https://drive.google.com/drive/folders/…' })}
        ${campo('DRIVE_CARPETA', 'Subcarpeta interna', 'Vacío = «Videos de clases IA».', { ph: 'Videos de clases IA' })}
        
        <details class="plegable" ${dr.cliente ? '' : 'open'} style="margin-top:12px">
          <summary>${ico('candado')} 1 · Credenciales OAuth (Google Cloud) ${dr.cliente ? '<span class="muted">· guardado</span>' : ''} ${ico('abajo')}</summary>
          <div style="padding-top:10px">
            <p class="ayuda" style="margin:0 0 8px">console.cloud.google.com › Activa Google Drive API › Credenciales › ID OAuth tipo «App de escritorio» › Descargar JSON y pega su contenido aquí:</p>
            <textarea id="modal-drive-json" rows="4" class="mono" spellcheck="false" placeholder='{"installed":{"client_id":"…","client_secret":"…"}}' style="width:100%"></textarea>
            <div class="acciones" style="margin-top:8px">
              <button type="button" class="boton chico" id="b-modal-drive-json">${ico('guardar', 14)} Guardar cliente OAuth</button>
            </div>
          </div>
        </details>

        <div class="acciones" style="margin-top:14px;display:flex;align-items:center;gap:10px">
          <button type="button" class="boton chico ${dr.conectado ? '' : 'prim'}" id="b-modal-drive-conectar" ${dr.cliente && dr.local && dr.modo === 'api' ? '' : 'disabled'}>
            ${ico('flecha', 14)} ${dr.conectado ? '2 · Volver a conectar' : '2 · Conectar Google Drive'}
          </button>
          ${dr.local ? '' : '<span class="ayuda">Se conecta desde la PC del estudio (http://localhost).</span>'}
        </div>
      `;
      onRender = () => {
        const bJson = $('#b-modal-drive-json', d);
        if (bJson) {
          bJson.onclick = async () => {
            try {
              await api('/api/drive/cliente', { method: 'POST', body: JSON.stringify({ json: $('#modal-drive-json', d).value }) });
              aviso('Cliente de Google guardado correctamente. Ahora pulsa «Conectar Google Drive».');
              await recargar();
              d.close();
            } catch (err) { aviso(err.message, true); }
          };
        }
        const bCon = $('#b-modal-drive-conectar', d);
        if (bCon) {
          bCon.onclick = async () => {
            try {
              await api('/api/drive/conectar', { method: 'POST' });
              aviso('Se abrió el navegador de esta PC: inicia sesión con la cuenta de Google autorizada.');
              const fin = Date.now() + 5 * 60 * 1000;
              const mirar = async () => {
                const s = await api('/api/estado').catch(() => null);
                if (!s) return;
                if (s.drive.conectando && Date.now() < fin) return setTimeout(mirar, 3000);
                estado = s;
                aviso(s.drive.conectado ? 'Google Drive conectado correctamente' : 'No se completó la conexión', !s.drive.conectado);
                await recargar();
                d.close();
              };
              setTimeout(mirar, 3000);
            } catch (err) { aviso(err.message, true); }
          };
        }
      };
    } else if (id === 'seguridad') {
      titulo = `${ico('candado', 18)} Seguridad y Clave del Estudio`;
      descripcion = `Configura la clave de acceso web para el equipo docente y de diseño multimedia.`;
      cuerpoHtml = `
        ${campo('WEB_CLAVE', 'Nueva clave del equipo', 'Déjala vacía para conservar la actual. Mínimo 6 caracteres.', { secreto: true })}
      `;
    }

    const esSoloInformativo = id === 'sistema';

    d.innerHTML = `
      <div class="modal-cab">
        <h3>${titulo}</h3>
        <button type="button" class="icono-boton modal-cerrar-x" aria-label="Cerrar">${ico('x', 18)}</button>
      </div>
      <form id="f-modal-ajuste">
        <div class="modal-desc-box">${descripcion}</div>
        ${cuerpoHtml}
        <div class="modal-pie">
          <button type="button" class="boton modal-cancelar">Cerrar</button>
          ${esSoloInformativo ? '' : `<button type="submit" class="boton prim">${ico('guardar', 14)} Guardar ajustes</button>`}
        </div>
      </form>
    `;

    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('.modal-cerrar-x', d).onclick = () => d.close();
    $('.modal-cancelar', d).onclick = () => d.close();

    onRender();

    const fm = $('#f-modal-ajuste', d);
    if (fm && !esSoloInformativo) {
      fm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const datos = Object.fromEntries(new FormData(e.target));
          await api('/api/ajustes', { method: 'POST', body: JSON.stringify(datos) });
          aviso('Ajustes guardados correctamente');
          d.close();
          await recargar();
        } catch (err) {
          aviso(err.message, true);
        }
      };
    }

    d.showModal();
  }

  // Asignar clicks a todos los botones "Ver detalles"
  app.querySelectorAll('[data-ajuste]').forEach(btn => {
    btn.onclick = () => abrirModalAjuste(btn.dataset.ajuste);
  });
  if (ajustePendiente) { const id = ajustePendiente; ajustePendiente = null; abrirModalAjuste(id); }
}

ir();
