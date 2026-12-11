import { $, $$, esc } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { aviso } from '../../core/ui.js';
import { hooks, nombreTipo, sucio, escenaWin, programarEscena } from './estado-editor.js';
import { buscar } from './reproductor.js';
import { pintarMiniaturas } from './linea-tiempo.js';
import { pintarProps, abrirFotoIntegrada } from './propiedades.js';

/**
 * Edición directa sobre el iframe de vista previa (textos, iconos, agenda, marco y cajas en láminas).
 */
const RETO_RE = /^\s*(tu\s+)?(reto|desaf[ií]o|tarea)\s*[:·.-]\s*/i;

export function pintarModoEdicion() {
  const ed = ctx.editor;
  const b = $('#b-editar-vivo');
  if (!b || !ed) return;
  const on = !!ed.editarEnPantalla;
  b.setAttribute('aria-pressed', String(on));
  const txt = on ? 'Editar en pantalla (activo) · E' : 'Vista limpia (clic reproduce) · E';
  b.setAttribute('aria-label', txt);
  b.title = txt;
  b.dataset.tip = on ? 'Editar en pantalla · E' : 'Vista limpia · E';
  b.innerHTML = `${ico(on ? 'lapiz' : 'ojo', 15)}<span>${on ? 'Editar' : 'Vista limpia'}</span>`;
}

export function alternarEditarEnPantalla() {
  const ed = ctx.editor;
  if (!ed) return;
  ed.editarEnPantalla = !ed.editarEnPantalla;
  pintarModoEdicion();
  if (!ed.editarEnPantalla) cerrarCtxEscena();
  const w = escenaWin();
  if (w && w.__modoEdicion) w.__modoEdicion(ed.editarEnPantalla);
  import('../../core/ui.js').then(({ aviso }) =>
    aviso(ed.editarEnPantalla ? 'Edición en pantalla activa: haz clic en cualquier elemento del video' : 'Vista limpia: haz clic en el video para reproducir o pausar'),
  );
}

export function cerrarCtxEscena() {
  if (ctx.editor) ctx.editor.ctxEscena = null;
  const bar = $('#ed-ctx');
  const pop = $('#ed-ico-pop');
  if (bar) {
    bar.hidden = true;
    bar.innerHTML = '';
  }
  if (pop) {
    pop.hidden = true;
    pop.innerHTML = '';
  }
}

function bloqueIdxDe(bloqueId) {
  const ed = ctx.editor;
  if (!ed || !bloqueId) return ed ? ed.sel : -1;
  const i = ed.items.findIndex(x => x.id === bloqueId);
  return i >= 0 ? i : ed.sel;
}

function mutarDiapoCampo(d, info, valor, confirmar = true) {
  if (!d) return;
  const itemsActivos = () => (d.items || []).filter(x => x != null);
  const tarjetasActivas = () => (d.tarjetas || []).filter(x => x != null);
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
      if (valor) d.izq.icono = valor;
      else delete d.izq.icono;
      break;
    case 'der-etiqueta': d.der = { ...(d.der || {}), etiqueta: valor }; break;
    case 'der-titulo': d.der = { ...(d.der || {}), titulo: valor }; break;
    case 'der-texto': d.der = { ...(d.der || {}), texto: valor }; break;
    case 'der-icono':
      d.der = { ...(d.der || {}) };
      if (valor) d.der.icono = valor;
      else delete d.der.icono;
      break;
    default: break;
  }
}

export function aplicarEdicionEscena(info, valor, confirmar, cancelar) {
  const ed = ctx.editor;
  if (!ed || !info) return;
  let idxBloque = -1;
  if (info.ambito === 'marco') {
    ed.clase[info.campo] = valor;
    if (ed.pestana === 'datos') {
      const inp = $(`#d-${info.campo}`);
      if (inp) inp.value = valor;
    }
  } else if (info.ambito === 'agenda') {
    if (ed.agenda[info.idx]) ed.agenda[info.idx].titulo = valor;
    if (ed.pestana === 'agenda') {
      const inp = $(`#agenda .fila[data-i="${info.idx}"] [data-k="titulo"]`);
      if (inp) inp.value = valor;
    }
  } else if (info.ambito === 'diapo') {
    idxBloque = bloqueIdxDe(info.bloqueId);
    const it = ed.items[idxBloque];
    if (!it || !it.diapo) return;
    mutarDiapoCampo(it.diapo, info, valor, confirmar);
  }

  if (cancelar) {
    if (idxBloque === ed.sel) pintarProps();
    return;
  }
  if (!confirmar) {
    if (info.ambito === 'diapo' && idxBloque === ed.sel) {
      const kDirecto = {
        kicker: 'kicker',
        titulo: 'titulo',
        sub: 'sub',
        nota: 'nota',
        dato: 'dato',
        app: 'app',
        archivo: 'archivo',
        codigo: 'codigo',
        reto: 'reto',
        despedida: 'despedida',
        'izq-etiqueta': 'izq_etiqueta',
        'izq-titulo': 'izq_titulo',
        'izq-texto': 'izq_texto',
        'der-etiqueta': 'der_etiqueta',
        'der-titulo': 'der_titulo',
        'der-texto': 'der_texto',
      }[info.campo];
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
    hooks.actualizarClip(idxBloque);
    pintarMiniaturas();
    if (idxBloque === ed.sel) pintarProps();
    if (ed.pestana === 'plantillas' || ed.pestana === 'diseno') hooks.pintarPestana();
  }
  if (info.ambito === 'agenda' && ed.pestana === 'agenda') hooks.pintarAgenda?.();
  if (info.ambito === 'marco') {
    pintarMiniaturas();
    if (ed.pestana === 'datos') hooks.pintarPestana();
  }
}

export function aplicarCajaEfecto(bloqueId, idx, caja, confirmar) {
  const ed = ctx.editor;
  if (!ed) return;
  const i = bloqueIdxDe(bloqueId);
  const it = ed.items[i];
  if (!it || !it.diapo || !Array.isArray(it.diapo.efectos) || !it.diapo.efectos[idx]) return;
  it.diapo.efectos[idx].caja = caja;
  if (!confirmar) return;
  sucio({ corte: true });
  programarEscena(0);
  if (i === ed.sel) pintarProps();
}

function posicionarFlotante(el, rectIframe, prefAbajo = false) {
  const escEl = $('.ed2-escenario');
  const frame = $('#escena');
  if (!el || !escEl || !frame) return;
  const rEsc = escEl.getBoundingClientRect();
  const rFr = frame.getBoundingClientRect();
  const objX = rFr.left - rEsc.left + (rectIframe ? rectIframe.x : rFr.width / 2);
  const objY = rFr.top - rEsc.top + (rectIframe ? rectIframe.y : 20);
  const objW = rectIframe ? rectIframe.w : 0;
  const objH = rectIframe ? rectIframe.h : 0;

  el.hidden = false;
  const w = el.offsetWidth || 280;
  const h = el.offsetHeight || 40;
  const margen = 12;
  let left = objX + (objW - w) / 2;
  left = Math.max(margen, Math.min(rEsc.width - w - margen, left));

  let top = prefAbajo ? objY + objH + 10 : objY - h - 10;
  if (!prefAbajo && top < 8) top = objY + objH + 10;
  if (top + h > rEsc.height - 64) top = Math.max(8, objY - h - 10);
  if (top + h > rEsc.height - 64) top = 10;

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function abrirSelectorIconos(info) {
  const motor = ctx.motor;
  const pop = $('#ed-ico-pop');
  if (!pop || !motor || !motor.ICONOS) return;
  const actual = info.valorActual || '';
  const nombres = motor.NOMBRES_ICONOS || Object.keys(motor.ICONOS);
  const svgIco = n =>
    `<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${motor.ICONOS[n] || ''}</svg>`;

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
    $('#ed-ico-grid', pop).innerHTML =
      lista
        .map(
          n =>
            `<button type="button" class="ed-ico-item ${actual === n ? 'activo' : ''}" data-ico="${n}" title="${esc(n)}" aria-label="${esc(n)}">${svgIco(n)}<span>${esc(n)}</span></button>`,
        )
        .join('') || '<p class="ed-ico-vacio">Sin coincidencias</p>';
    $$('.ed-ico-item', pop).forEach(b => {
      b.onclick = () => elegir(b.dataset.ico);
    });
  };
  pintar('');
  $('#ed-ico-auto', pop).onclick = () => elegir('');
  $('#ed-ico-cerrar', pop).onclick = () => {
    const w = escenaWin();
    if (w && w.__cancelarEdicion) w.__cancelarEdicion();
    cerrarCtxEscena();
  };
  const qEl = $('#ed-ico-q', pop);
  qEl.oninput = () => pintar(qEl.value);
  qEl.onkeydown = e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cerrarCtxEscena();
    }
  };

  posicionarFlotante(pop, info.rect, true);
  requestAnimationFrame(() => qEl.focus());
}

export function pintarCtxEscena(info) {
  const ed = ctx.editor;
  const motor = ctx.motor;
  const bar = $('#ed-ctx');
  const pop = $('#ed-ico-pop');
  if (!bar || !ed || !ed.editarEnPantalla || ed.reproduciendo || !info) {
    cerrarCtxEscena();
    return;
  }
  ed.ctxEscena = info;
  if (pop) {
    pop.hidden = true;
    pop.innerHTML = '';
  }

  if (info.tipoEd === 'icono') {
    bar.hidden = true;
    abrirSelectorIconos(info);
    return;
  }

  const idxBloque = bloqueIdxDe(info.bloqueId);
  const it = idxBloque >= 0 ? ed.items[idxBloque] : null;
  const d = it && it.diapo;
  const partes = [`<span class="ed-ctx-etq">${esc(info.etiqueta)}</span>`];

  const confirmarAntes = () => {
    const w = escenaWin();
    if (w && w.__confirmarEdicion) w.__confirmarEdicion();
  };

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
      if (ed.agenda.length > 0) partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-del-ag" aria-label="Quitar punto de agenda" title="Quitar punto">${ico('basura', 13)}</button>`);
    }
    if (info.ambito === 'marco' && info.campo === 'avatar' && !ed.clase.rol_avatar) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-mas-rol" title="Agregar subtítulo de rol bajo el nombre">${ico('mas', 13)}Rol</button>`);
    }
    partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-listo" title="Confirmar texto (Enter)">${ico('check', 13)}Listo</button>`);
  } else if (info.tipoEd === 'foto' && d) {
    partes[0] = '<span class="ed-ctx-etq">Imagen</span>';
    partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-cambiar-foto">${ico('imagen', 13)}Cambiar / editar prompt</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn peligro" id="ctx-quitar-foto" title="Quitar imagen de esta diapositiva">${ico('basura', 13)}Quitar</button>`);
  } else if (info.tipoEd === 'camara') {
    partes[0] = '<span class="ed-ctx-etq">Avatar en cámara</span>';
    partes.push(`<button type="button" class="ed-ctx-btn ok" id="ctx-cambiar-av">${ico('usuario', 13)}Cambiar avatar</button>`);
    partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-nom-av">${ico('lapiz', 13)}Editar nombre</button>`);
  } else if (info.tipoEd === 'lamina' && d) {
    partes.push('<button type="button" class="ed-ctx-btn" data-add-ef="foco" title="Enmarca una zona y oscurece el resto">+ Foco</button>');
    partes.push('<button type="button" class="ed-ctx-btn" data-add-ef="numero" title="Enumera y enmarca un punto">+ Número</button>');
    partes.push('<button type="button" class="ed-ctx-btn" data-add-ef="resaltar" title="Resalta una línea como plumón">+ Resaltar</button>');
    partes.push('<button type="button" class="ed-ctx-btn" data-add-ef="zoom" title="Acerca una zona de la lámina">+ Zoom</button>');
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
    if (['portada', 'pregunta', 'idea', 'definicion', 'lista', 'ruta'].includes(d.tipo)) {
      partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-cambiar-foto">${ico('imagen', 13)}${d.imagen ? 'Cambiar imagen' : 'Agregar imagen'}</button>`);
    }
    partes.push(`<button type="button" class="ed-ctx-btn" id="ctx-plantillas">${ico('capas', 13)}Plantillas</button>`);
  }

  partes.push(`<button type="button" class="ed-ctx-x" id="ctx-cerrar" aria-label="Cerrar barra">${ico('x', 13)}</button>`);
  bar.innerHTML = partes.join('');
  posicionarFlotante(bar, info.rect, info.tipoEd === 'fondo' || info.tipoEd === 'lamina');

  const bCerrar = $('#ctx-cerrar', bar);
  if (bCerrar) bCerrar.onclick = () => { const w = escenaWin(); if (w && w.__cancelarEdicion) w.__cancelarEdicion(); cerrarCtxEscena(); };

  const bCambiarAv = $('#ctx-cambiar-av', bar);
  if (bCambiarAv) bCambiarAv.onclick = () => { const w = escenaWin(); if (w && w.__cancelarEdicion) w.__cancelarEdicion(); cerrarCtxEscena(); hooks.abrirPanel('avatar'); };

  const bNomAv = $('#ctx-nom-av', bar);
  if (bNomAv) {
    bNomAv.onclick = () => {
      const w = escenaWin();
      const campo = ed.tiempos && ed.tiempos.camara && ed.clase.docente ? 'docente' : 'avatar';
      if (w && w.__abrirEditable) w.__abrirEditable('marco', null, campo, -1);
    };
  }

  const bAcento = $('#ctx-acento', bar);
  if (bAcento) {
    bAcento.onmousedown = e => e.preventDefault();
    bAcento.onclick = () => { const w = escenaWin(); if (w && w.__envolverAcento) w.__envolverAcento(); };
  }
  const bListo = $('#ctx-listo', bar);
  if (bListo) {
    bListo.onmousedown = e => e.preventDefault();
    bListo.onclick = () => { confirmarAntes(); cerrarCtxEscena(); };
  }

  const bMasItem = $('#ctx-mas-item', bar);
  if (bMasItem && d) {
    bMasItem.onclick = () => {
      confirmarAntes();
      const lista = (d.items || []).filter(x => x && x.texto);
      const pos = info.campo === 'item' && info.idx >= 0 ? info.idx + 1 : lista.length;
      lista.splice(pos, 0, { texto: 'Nuevo punto', cuando: '' });
      d.items = lista;
      ed.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: 'item', idx: pos };
      if (idxBloque >= 0 && ed.ts[idxBloque]) buscar(Math.max(ed.t, ed.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  }
  const bDelItem = $('#ctx-del-item', bar);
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
  const bMasTarj = $('#ctx-mas-tarj', bar);
  if (bMasTarj && d) {
    bMasTarj.onclick = () => {
      confirmarAntes();
      const llenoT = x => x && String(x.titulo || x.texto || '').trim();
      const lista = (d.tarjetas || []).filter(llenoT);
      const pos = info.idx >= 0 ? info.idx + 1 : lista.length;
      lista.splice(pos, 0, { titulo: 'Nueva idea', texto: 'Descripción breve', cuando: '' });
      d.tarjetas = lista;
      ed.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: 'tarjeta-titulo', idx: pos };
      if (idxBloque >= 0 && ed.ts[idxBloque]) buscar(Math.max(ed.t, ed.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  }
  const bDelTarj = $('#ctx-del-tarj', bar);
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
  const bMasAg = $('#ctx-mas-ag', bar);
  if (bMasAg) {
    bMasAg.onclick = () => {
      confirmarAntes();
      const pos = info.idx + 1;
      const desde = (ed.items[ed.sel] && ed.items[ed.sel].id) || (ed.items[0] && ed.items[0].id);
      ed.agenda.splice(pos, 0, { titulo: 'Nuevo tema', desde });
      ed.abrirTrasArmar = { ambito: 'agenda', bloqueId: null, campo: 'agenda', idx: pos };
      sucio({ corte: true });
      programarEscena(0);
      if (ed.pestana === 'agenda') hooks.pintarAgenda?.();
    };
  }
  const bVerAg = $('#ctx-ver-ag', bar);
  if (bVerAg) bVerAg.onclick = () => { confirmarAntes(); cerrarCtxEscena(); hooks.abrirPanel('agenda'); };
  const bDelAg = $('#ctx-del-ag', bar);
  if (bDelAg) {
    bDelAg.onclick = () => {
      confirmarAntes();
      ed.agenda.splice(info.idx, 1);
      sucio({ corte: true });
      programarEscena(0);
      if (ed.pestana === 'agenda') hooks.pintarAgenda?.();
      cerrarCtxEscena();
    };
  }
  const bMasRol = $('#ctx-mas-rol', bar);
  if (bMasRol) {
    bMasRol.onclick = () => {
      confirmarAntes();
      ed.clase.rol_avatar = 'Asistente docente';
      ed.abrirTrasArmar = { ambito: 'marco', bloqueId: null, campo: 'rol_avatar', idx: -1 };
      sucio({ corte: true });
      programarEscena(0);
    };
  }
  $$('[data-add-campo]', bar).forEach(b => {
    b.onclick = () => {
      if (!d) return;
      const c = b.dataset.addCampo;
      const ejemplos = { sub: 'Subtítulo de apoyo', nota: 'Nota aclaratoria', reto: 'Tu reto para practicar' };
      d[c] = ejemplos[c] || 'Texto';
      ed.abrirTrasArmar = { ambito: 'diapo', bloqueId: info.bloqueId, campo: c, idx: -1 };
      if (idxBloque >= 0 && ed.ts[idxBloque]) buscar(Math.max(ed.t, ed.ts[idxBloque][1] - 0.15));
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
    };
  });
  const selVar = $('#ctx-var', bar);
  if (selVar && d) {
    selVar.onchange = () => {
      if (selVar.value) d.variante = selVar.value;
      else delete d.variante;
      sucio({ corte: true });
      programarEscena(0);
      pintarProps();
      pintarMiniaturas();
      if (ed.pestana === 'diseno') hooks.pintarPestana();
    };
  }
  const bVerTodo = $('#ctx-ver-todo', bar);
  if (bVerTodo && idxBloque >= 0 && ed.ts[idxBloque]) {
    bVerTodo.onclick = () => {
      const [a, z] = ed.ts[idxBloque];
      buscar(Math.max(a + 0.2, z - 0.12));
      cerrarCtxEscena();
    };
  }
  const bPlant = $('#ctx-plantillas', bar);
  if (bPlant) bPlant.onclick = () => { cerrarCtxEscena(); hooks.abrirPanel('plantillas'); };

  const bCambiarFoto = $('#ctx-cambiar-foto', bar);
  if (bCambiarFoto) bCambiarFoto.onclick = () => { cerrarCtxEscena(); abrirFotoIntegrada(idxBloque); };

  const bQuitarFoto = $('#ctx-quitar-foto', bar);
  if (bQuitarFoto && d) {
    bQuitarFoto.onclick = () => {
      delete d.imagen;
      sucio({ corte: true });
      pintarProps();
      pintarMiniaturas();
      programarEscena(0);
      cerrarCtxEscena();
      aviso('Foto quitada de esta diapositiva');
    };
  }

  $$('[data-add-ef]', bar).forEach(b => {
    b.onclick = () => {
      if (!d) return;
      d.efectos = Array.isArray(d.efectos) ? d.efectos : [];
      const off = (d.efectos.length % 4) * 5;
      const tipo = b.dataset.addEf;
      const caja = tipo === 'resaltar' ? [18 + off, 36 + off, 46, 8] : [22 + off, 20 + off, 44, 30];
      d.efectos.push({ tipo, caja, cuando: '' });
      const nuevoIdx = d.efectos.length - 1;
      ed.abrirTrasArmar = { efecto: nuevoIdx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === ed.sel) pintarProps();
    };
  });
  const bReempLam = $('#ctx-reemp-lam', bar);
  if (bReempLam) {
    bReempLam.onclick = () => {
      const inp = $('#ed-lamina-file');
      if (!inp) return;
      inp.dataset.bloqueIdx = String(idxBloque);
      inp.click();
    };
  }
  const selEfTipo = $('#ctx-ef-tipo', bar);
  if (selEfTipo && d && d.efectos && d.efectos[info.idx]) {
    selEfTipo.onchange = () => {
      d.efectos[info.idx].tipo = selEfTipo.value;
      ed.abrirTrasArmar = { efecto: info.idx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === ed.sel) pintarProps();
    };
  }
  const inpEfCuando = $('#ctx-ef-cuando', bar);
  if (inpEfCuando && d && d.efectos && d.efectos[info.idx]) {
    inpEfCuando.onchange = () => {
      d.efectos[info.idx].cuando = inpEfCuando.value.trim();
      ed.abrirTrasArmar = { efecto: info.idx };
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === ed.sel) pintarProps();
    };
    inpEfCuando.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); inpEfCuando.blur(); }
      if (e.key === 'Escape') { e.stopPropagation(); cerrarCtxEscena(); }
    };
  }
  const bEfDel = $('#ctx-ef-del', bar);
  if (bEfDel && d && d.efectos) {
    bEfDel.onclick = () => {
      d.efectos.splice(info.idx, 1);
      if (!d.efectos.length) delete d.efectos;
      sucio({ corte: true });
      programarEscena(0);
      if (idxBloque === ed.sel) pintarProps();
      cerrarCtxEscena();
    };
  }
}
