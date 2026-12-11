import { $, $$, esc, mmss, palabras } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { TIPOS, PALABRAS_POR_SEG, PAUSA_BLOQUE, INICIO_VOZ } from '../../core/constantes.js';
import { aviso } from '../../core/ui.js';

/**
 * Hooks registrados por el coordinador del editor (index.js) para evitar ciclos de importación.
 */
export const hooks = {
  pintarTodo: () => {},
  pintarPestana: () => {},
  abrirPanel: () => {},
  abrirPropsMovil: () => {},
  pintarProps: () => {},
  pintarPistas: () => {},
  pintarPistaAgenda: () => {},
  pintarMiniaturas: () => {},
  posicionar: () => {},
  dibujarOndas: () => {},
  actualizarClip: () => {},
  moverCabezal: () => {},
  pintarReloj: () => {},
  pintarSubtitulo: () => {},
  marcarActivo: () => {},
  pintarPlay: () => {},
  pintarEstadoVoz: () => {},
  pausar: () => {},
  irA: () => {},
  cargarVoz: () => {},
  cerrarCtxEscena: () => {},
  guardar: async () => {},
  lanzar: async () => {},
};

export const EJEMPLOS = {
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

export const nuevoId = () => `n${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
export const sinAsteriscos = s => String(s || '').replace(/\*/g, '');
export const nombreTipo = d => (TIPOS.find(([v]) => v === ((d && d.tipo) || '')) || ['', ''])[1].replace(/—/g, '').trim();

export function etiquetaDiapo(it) {
  const d = it && it.diapo;
  if (!ctx.editor || !ctx.editor.plantillas) return 'Diapositiva programada';
  if (!d || !d.tipo) return 'Sigue la anterior';
  if (d.tipo === 'imagen') return `Lámina ${String(d.imagen || '').split('/').pop()}`;
  return sinAsteriscos(d.titulo) || nombreTipo(d);
}

export function prepararItems() {
  const ed = ctx.editor;
  const c = ed.clase;
  const diapos = c.diapositivas || [];
  ed.plantillas = diapos.length > 0 || !ed.codigo;
  ed.laminas = diapos.some(d => d.tipo === 'imagen');
  ed.version = ed.version || Date.now();
  ed.items = (c.bloques || []).map(b => ({ id: b.id, texto: b.texto, diapo: diapos.find(x => x.bloque === b.id) || null }));
  ed.agenda = (c.agenda || []).map(a => ({ ...a }));
  ed.pron = Object.entries(c.pronunciacion || {}).map(([escrito, dice]) => ({ escrito, dice }));
  ed.sel = Math.max(0, Math.min(ed.sel || 0, ed.items.length - 1));
}

function foto() {
  const ed = ctx.editor;
  return JSON.stringify({ items: ed.items, agenda: ed.agenda, pron: ed.pron, clase: ed.clase });
}

export function fotoGuardada() {
  const ed = ctx.editor;
  ed.estadoActual = ed.guardada = foto();
}

export function registrarHistoria(corte) {
  const ed = ctx.editor;
  const ahora = foto();
  if (ahora === ed.estadoActual) return;
  const t = Date.now();
  if (corte || !ed.ultimaFoto || t - ed.ultimaFoto > 1200) {
    ed.deshacer.push(ed.estadoActual);
    if (ed.deshacer.length > 80) ed.deshacer.shift();
    ed.rehacer = [];
  }
  ed.ultimaFoto = corte ? 0 : t;
  ed.estadoActual = ahora;
  ed.sucio = ahora !== ed.guardada;
  pintarHistoria();
}

function restaurar(s) {
  const ed = ctx.editor;
  const o = JSON.parse(s);
  ed.items = o.items;
  ed.agenda = o.agenda;
  ed.pron = o.pron;
  ed.clase = o.clase;
  ed.sel = Math.max(0, Math.min(ed.sel, ed.items.length - 1));
  ed.estadoActual = s;
  ed.ultimaFoto = 0;
  ed.sucio = s !== ed.guardada;
  hooks.pintarTodo();
}

export function deshacer() {
  const ed = ctx.editor;
  if (!ed || !ed.deshacer.length) return;
  ed.rehacer.push(ed.estadoActual);
  restaurar(ed.deshacer.pop());
  aviso('Cambio deshecho');
}

export function rehacer() {
  const ed = ctx.editor;
  if (!ed || !ed.rehacer.length) return;
  ed.deshacer.push(ed.estadoActual);
  restaurar(ed.rehacer.pop());
  aviso('Cambio rehecho');
}

export function pintarHistoria() {
  const ed = ctx.editor;
  if (!ed) return;
  if ($('#b-deshacer')) $('#b-deshacer').disabled = !ed.deshacer.length;
  if ($('#b-rehacer')) $('#b-rehacer').disabled = !ed.rehacer.length;
}

export function inferirProveedorVoz(proveedor = '', proveedorId = '') {
  if (proveedorId) return proveedorId;
  const s = String(proveedor || '').toLowerCase();
  if (!s) return '';
  if (s.includes('voicestudio')) return 'voicestudio';
  if (s.includes('elevenlabs')) return 'elevenlabs';
  if (s.includes('azure')) return 'azure';
  if (s.includes('hugging face')) return 'clonada';
  if (s.includes('piper') || s.includes('voz local')) return 'local';
  if (s.includes('grabada') || s.includes('camara') || s.includes('cámara')) return 'grabacion';
  if (s.includes('sistema')) return 'sistema';
  return '';
}

export function vozCoincideTexto() {
  const ed = ctx.editor;
  const v = ed && ed.voz;
  if (!v) return false;
  const b = v.tiempos.bloques;
  if (Object.keys(b).length !== ed.items.length) return false;
  return ed.items.every((it, i) => b[it.id] && v.textos[it.id] === it.texto && (i === 0 || b[it.id].inicio > b[ed.items[i - 1].id].inicio));
}

export function motivoVozDesactualizada() {
  const ed = ctx.editor;
  const v = ed && ed.voz;
  if (!v) return 'sin';
  if (!vozCoincideTexto()) return 'texto';
  const elegida = (ed.clase.voz && ed.clase.voz.proveedor) || 'auto';
  const actualId = inferirProveedorVoz(v.proveedor, v.proveedorId);
  if (elegida && elegida !== 'auto' && actualId && elegida !== actualId) return 'modelo';
  if (elegida === 'elevenlabs') {
    const idPedido = String((ed.clase.voz && ed.clase.voz.elevenlabs_voz) || '').trim();
    if (idPedido && v.elevenlabsVoz && idPedido !== v.elevenlabsVoz) return 'modelo';
  }
  return '';
}

export function vozAlDia() {
  return vozCoincideTexto();
}

export function recalcular() {
  const ed = ctx.editor;
  const real = vozAlDia();
  let tiempos;
  if (real) {
    tiempos = ed.voz.tiempos;
  } else {
    let t = INICIO_VOZ;
    const bloques = {};
    for (const it of ed.items) {
      const dura = Math.max(1.5, palabras(it.texto) / PALABRAS_POR_SEG);
      bloques[it.id] = { inicio: t, fin: t + dura };
      t += dura + PAUSA_BLOQUE;
    }
    tiempos = { total: Math.max(3, t - PAUSA_BLOQUE + 2), bloques };
  }
  ed.real = real;
  ed.tiempos = tiempos;
  ed.ts = ed.items.map(it => [tiempos.bloques[it.id].inicio, tiempos.bloques[it.id].fin]);
  if (ed.t > tiempos.total) ed.t = tiempos.total;
}

export function bloqueEn(t) {
  let k = 0;
  ctx.editor.ts.forEach(([a], i) => {
    if (t + 0.001 >= a) k = i;
  });
  return k;
}

export function bocaActual() {
  const ed = ctx.editor;
  if (ed.real && ed.voz.boca) return ed.voz.boca;
  const fps = 30;
  const n = Math.ceil(ed.tiempos.total * fps) + 1;
  const valores = new Array(n).fill(0);
  ed.ts.forEach(([a, z]) => {
    for (let k = Math.floor(a * fps); k < Math.min(n, z * fps); k++) {
      valores[k] = 0.3 + 0.45 * Math.abs(Math.sin(k * 0.55)) * Math.abs(Math.sin(k * 0.13 + 1));
    }
  });
  return { fps, valores };
}

export function estimar() {
  const ed = ctx.editor;
  if (!ed) return;
  const n = ed.items.reduce((t, it) => t + palabras(it.texto), 0);
  const seg = ed.tiempos ? ed.tiempos.total : n / PALABRAS_POR_SEG;
  const obj = ed.clase.duracion_objetivo || 150;
  const e = $('#estimado');
  if (e) {
    const fuera = !ed.laminas && Math.abs(seg - obj) / obj > 0.2;
    e.innerHTML = `<span>${ico('capas', 13)}${ed.items.length} bloques</span><span>${ico('texto', 13)}${n} palabras</span>
      <span class="${fuera ? 'fuera' : ''}" title="${ed.laminas ? '' : `Objetivo: ${mmss(obj)}`}">${ico('reloj', 13)}${ed.real ? '' : '≈ '}${mmss(seg)}</span>`;
  }
  const g = $('#guardado');
  if (g) g.innerHTML = ed.sucio ? '<i class="punto ambar"></i>Sin guardar' : `${ico('check', 14)}Guardado`;
}

export function sucio({ corte = false } = {}) {
  if (!ctx.editor) return;
  ctx.editor.sucio = true;
  registrarHistoria(corte);
  hooks.fichaVoz?.();
  recalcular();
  estimar();
  hooks.posicionar();
  hooks.pintarReloj();
  hooks.pintarPistaAgenda();
  hooks.pintarEstadoVoz();
  programarEscena();
}

export function claseActual() {
  const ed = ctx.editor;
  const c = ed.clase;
  return {
    ...c,
    bloques: ed.items.map(it => ({ id: it.id, texto: it.texto })),
    diapositivas: ed.plantillas ? ed.items.map(it => (it.diapo && it.diapo.tipo ? { ...it.diapo, bloque: it.id } : null)).filter(Boolean) : [],
    agenda: ed.agenda.filter(a => a.titulo.trim()).map(a => ({ titulo: a.titulo.trim(), desde: a.desde })),
  };
}

export function urlCamara() {
  const ed = ctx.editor;
  const arch = ed.archivos || [];
  const cam = arch.find(a => /^camara\./.test(a.nombre)) || arch.find(a => /^avatar\./.test(a.nombre));
  return cam ? `/clases/${ed.slug}/${encodeURIComponent(cam.nombre)}` : '';
}

export function escenaWin() {
  const f = $('#escena');
  return f && f.contentWindow && f.contentWindow.__armar ? f.contentWindow : null;
}

let temporizadorEscena = null;
export function programarEscena(ms = 260) {
  clearTimeout(temporizadorEscena);
  temporizadorEscena = setTimeout(armarEscena, ms);
}

export async function armarEscena() {
  const w = escenaWin();
  const ed = ctx.editor;
  if (!ed || !w) return;
  await w.__armar({
    clase: claseActual(),
    tiempos: ed.tiempos,
    boca: bocaActual(),
    logo: ctx.estado.logoTransparente ? '/marca/logo-transparente.png' : ctx.estado.logo ? '/marca/logo.png' : '',
    base: `/clases/${ed.slug}`,
    version: ed.version,
    avatar: urlCamara(),
    codigo: !ed.plantillas,
    editarEnPantalla: !!ed.editarEnPantalla,
  });
  if (!ctx.editor || escenaWin() !== w) return;
  w.__ir(ed.t);
  const carga = $('#escena-carga');
  if (carga) carga.remove();
  if (ed.abrirTrasArmar) {
    const ped = ed.abrirTrasArmar;
    ed.abrirTrasArmar = null;
    requestAnimationFrame(() => {
      const wn = escenaWin();
      if (!wn) return;
      if (ped.efecto != null && wn.__seleccionarEfecto) wn.__seleccionarEfecto(ped.efecto);
      else if (ped.campo && wn.__abrirEditable) wn.__abrirEditable(ped.ambito, ped.bloqueId, ped.campo, ped.idx ?? -1);
    });
  }
}

let cargandoMotor = null;
export function cargarMotor() {
  cargandoMotor =
    cargandoMotor ||
    Promise.all([import('/motor/diapos-auto.js'), fetch('/motor/plantilla.css').then(r => r.text()), import('/motor/robot.js')])
      .then(([m, css, rb]) => {
        const hoja = new CSSStyleSheet();
        hoja.replaceSync(
          css.replace(/:root\b/g, ':host') +
            m.ESTILO_AUTO +
            `
          :host { display: block; position: relative; }
          .escena { position: absolute; left: 0; top: 0; width: 1440px; height: 810px; transform-origin: 0 0; transform: scale(var(--k, .3));
            background: var(--papel); overflow: hidden; font-family: var(--sans); color: var(--tinta); }
          .escena.modo-anuncio { width: 1920px; height: 1080px; transform: scale(calc(var(--k, .3) * 0.75)); background: #06090e; }
          .escena.modo-anuncio #diapos { width: 1920px; height: 1080px; }
          .sin-titulo .titulo { opacity: .3; }`,
        );
        ctx.motor = { ...m, crearRobot: rb.crearRobot, hoja };
        return ctx.motor;
      })
      .catch(e => {
        cargandoMotor = null;
        throw e;
      });
  return cargandoMotor;
}

const escalas = new ResizeObserver(lista => lista.forEach(e => e.target.style.setProperty('--k', e.contentRect.width / 1440)));
export const urlLamina = rel => `/clases/${ctx.editor.slug}/${rel}?v=${ctx.editor.version}`;

export function pintarVista(cont, d, diseno = {}) {
  const ed = ctx.editor;
  if (!d || !d.tipo) {
    cont.innerHTML = `<div class="md md-vacia"><span>${ico('capas')}Continúa ${ed.laminas ? 'la lámina' : 'la diapositiva'} anterior</span></div>`;
    return;
  }
  const banda = esc(ed.clase.banda || ed.clase.curso || '');
  if (d.tipo === 'imagen') {
    cont.innerHTML = `<div class="md md-imagen"><div class="md-area">${d.imagen ? `<img src="${esc(urlLamina(d.imagen))}" alt="" loading="lazy">` : ''}</div>
      <div class="md-banda"><b>USS</b><span>${banda}</span></div></div>`;
    return;
  }
  if (!ctx.motor) {
    cont.innerHTML = '<div class="md md-vacia"><span>Preparando la vista…</span></div>';
    return;
  }
  let host = cont.querySelector('.md-vivo');
  if (!host) {
    cont.innerHTML = '<div class="md md-vivo"></div>';
    host = cont.firstChild;
    host.attachShadow({ mode: 'open' }).adoptedStyleSheets = [ctx.motor.hoja];
    escalas.observe(host);
  }
  const logo = ctx.estado.logoTransparente ? '/marca/logo-transparente.png' : ctx.estado.logo ? '/marca/logo.png' : '';
  const esAnuncio = ed.clase.tipo === 'anuncio';
  const sinTitulo = !d.titulo && d.tipo !== 'logo';
  const r = ctx.motor.htmlDiapo(sinTitulo ? { ...d, titulo: 'Título de la diapositiva' } : d, {
    logo,
    institucion: ed.clase.institucion,
    archivo: urlLamina,
    anuncio: esAnuncio,
    ...diseno,
  });
  host.shadowRoot.innerHTML = esAnuncio
    ? `<div class="escena modo-anuncio${sinTitulo ? ' sin-titulo' : ''}"><div id="diapos"><section class="diapo ${r.clase}">${r.html}</section></div></div>`
    : `<div class="escena${sinTitulo ? ' sin-titulo' : ''}"><div id="diapos"><section class="diapo ${r.clase}">${r.html}</section></div>
    <div id="banda"><div class="banda-logo">${logo ? `<img id="logo" src="${logo}" alt="">` : '<span class="logo-texto"><b>USS</b><small>Universidad<br>Señor de Sipán</small></span>'}</div>
    <div id="banda-der">${banda}</div></div></div>`;
}

export function disenoClase() {
  const ed = ctx.editor;
  const lista = ed.items.map(it => it.diapo).filter(d => d && d.tipo);
  return ctx.motor
    ? ctx.motor.elegirDiseno({ estilo: ed.clase.estilo, semilla: ed.clase.semilla, transicion: ed.clase.transicion, diapositivas: lista })
    : null;
}

export function resumenEfectos(efectos) {
  const lista = efectos || [];
  if (!lista.length) return 'Sin efectos: la lámina se ve completa con un acercamiento lento.';
  const nombres = { numero: ['número', 'números'], foco: ['foco', 'focos'], resaltar: ['resaltado', 'resaltados'], zoom: ['zoom', 'zooms'] };
  const cuenta = {};
  for (const e of lista) cuenta[e.tipo] = (cuenta[e.tipo] || 0) + 1;
  const partes = Object.entries(cuenta).map(([t, n]) => `${n} ${(nombres[t] || [t, t])[n === 1 ? 0 : 1]}`);
  const cuando = lista.map(e => e.cuando).filter(Boolean).slice(0, 4).map(c => `«${c}»`).join(', ');
  return `${lista.length} efecto${lista.length === 1 ? '' : 's'}: ${partes.join(', ')}${cuando ? `, cuando la voz dice ${cuando}` : ''}.`;
}
