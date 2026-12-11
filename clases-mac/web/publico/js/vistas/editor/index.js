import { $, $$, esc, titulo, cargarHtml } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { PANELES, PANEL_EXPORTAR, TRABAJOS } from '../../core/constantes.js';
import { aviso } from '../../core/ui.js';
import { obtenerClase, guardarClase, lanzarTrabajoClase } from '../../api/clases.api.js';
import {
  hooks,
  cargarMotor,
  prepararItems,
  fotoGuardada,
  deshacer,
  rehacer,
  pintarHistoria,
  recalcular,
  estimar,
  escenaWin,
  programarEscena,
} from './estado-editor.js';
import {
  alternar,
  pausar,
  buscar,
  irA,
  irAlInicio,
  pintarReloj,
  pintarSubtitulo,
  pintarEstadoVoz,
  cargarVoz,
  pintarBotonPantalla,
  salirPantallaCompleta,
  alternarPantallaCompleta,
} from './reproductor.js';
import {
  pintarLineaTiempo,
  pintarPistas,
  pintarPistaAgenda,
  posicionar,
  dibujarOndas,
  pintarMiniaturas,
  marcarActivo,
  zoom,
  duplicarBloque,
  quitarBloque,
  dividirBloque,
  saltarBloque,
  moverCabezal,
  actualizarClip,
} from './linea-tiempo.js';
import { pintarProps, reemplazarLamina } from './propiedades.js';
import { pintarExportar, fichaVoz, actualizarTrabajos, registrarTrabajoIniciado } from './publicar.js';
import {
  pintarPlantillas,
  pintarDiseno,
  pintarGuion,
  pintarVoz,
  pintarAvatar,
  pintarImagenes,
  pintarAgendaPron,
  pintarAgenda,
  pintarDatos,
} from './paneles.js';
import {
  pintarModoEdicion,
  alternarEditarEnPantalla,
  cerrarCtxEscena,
  pintarCtxEscena,
  aplicarEdicionEscena,
  aplicarCajaEfecto,
} from './escena-ctx.js';

/**
 * Coordinador principal del editor de video y atajos globales de teclado.
 */
hooks.pintarTodo = pintarTodo;
hooks.pintarPestana = pintarPestana;
hooks.abrirPanel = abrirPanel;
hooks.abrirPropsMovil = abrirPropsMovil;
hooks.pintarProps = pintarProps;
hooks.pintarPistas = pintarPistas;
hooks.pintarPistaAgenda = pintarPistaAgenda;
hooks.pintarMiniaturas = pintarMiniaturas;
hooks.posicionar = posicionar;
hooks.dibujarOndas = dibujarOndas;
hooks.actualizarClip = actualizarClip;
hooks.moverCabezal = moverCabezal;
hooks.pintarReloj = pintarReloj;
hooks.pintarSubtitulo = pintarSubtitulo;
hooks.marcarActivo = marcarActivo;
hooks.pintarEstadoVoz = pintarEstadoVoz;
hooks.pausar = pausar;
hooks.irA = irA;
hooks.cargarVoz = cargarVoz;
hooks.cerrarCtxEscena = cerrarCtxEscena;
hooks.fichaVoz = fichaVoz;
hooks.pintarAgenda = pintarAgenda;
hooks.guardar = guardar;
hooks.lanzar = lanzar;

let enlazadosGlobales = false;

export function enlazarEventosGlobalesEditor() {
  if (enlazadosGlobales) return;
  enlazadosGlobales = true;

  document.addEventListener('keydown', teclaEditor);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx.editor && $('.ed2')) actualizarTrabajos();
  });

  const cambioPantallaCompleta = () => {
    const escEl = $('.ed2-escenario');
    if (escEl) escEl.classList.remove('en-ventana');
    pintarBotonPantalla();
  };
  document.addEventListener('fullscreenchange', cambioPantallaCompleta);
  document.addEventListener('webkitfullscreenchange', cambioPantallaCompleta);

  window.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || !document.querySelector('.ed2-escenario.en-ventana')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      salirPantallaCompleta();
    },
    true,
  );

  document.addEventListener('pointerdown', e => {
    if (!ctx.editor || !$('.ed2')) return;
    if (e.target.closest && (e.target.closest('#ed-ctx') || e.target.closest('#ed-ico-pop') || e.target.closest('#b-editar-vivo'))) return;
    const ctxBar = $('#ed-ctx');
    const icoPop = $('#ed-ico-pop');
    if ((ctxBar && !ctxBar.hidden) || (icoPop && !icoPop.hidden)) {
      const w = escenaWin();
      if (w && w.__confirmarEdicion) w.__confirmarEdicion();
      cerrarCtxEscena();
    }
  });

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || !e.data.escena || !ctx.editor || !$('.ed2')) return;
    if (e.data.escena === 'clic') alternar();
    if (e.data.escena === 'seleccion') pintarCtxEscena(e.data.info);
    if (e.data.escena === 'editar') aplicarEdicionEscena(e.data.info, e.data.valor, !!e.data.confirmar, false);
    if (e.data.escena === 'cancelar') aplicarEdicionEscena(e.data.info, e.data.valorOriginal, false, true);
    if (e.data.escena === 'efecto-caja') aplicarCajaEfecto(e.data.bloqueId, e.data.idx, e.data.caja, !!e.data.confirmar);
    if (e.data.escena === 'tecla') {
      if (e.data.ctrl && e.data.key.toLowerCase() === 's') {
        guardar().catch(err => aviso(err.message, true));
        return;
      }
      teclaEditor({
        key: e.data.key,
        shiftKey: e.data.shift,
        ctrlKey: e.data.ctrl,
        metaKey: false,
        altKey: false,
        target: document.body,
        preventDefault() {},
      });
    }
  });
}

function teclaEditor(e) {
  const ed = ctx.editor;
  if (!ed || !$('.ed2') || document.querySelector('dialog[open]')) return;
  const k = e.key;
  const ctrl = e.ctrlKey || e.metaKey;
  const campo = e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
  if (ctrl && !campo && k.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) rehacer();
    else deshacer();
    return;
  }
  if (ctrl && !campo && k.toLowerCase() === 'y') {
    e.preventDefault();
    rehacer();
    return;
  }
  if (campo) {
    if (k === 'Escape') e.target.blur();
    return;
  }
  if (ctrl && k.toLowerCase() === 'd') {
    e.preventDefault();
    duplicarBloque();
    return;
  }
  if (ctrl || e.altKey) return;
  if (k === ' ' && e.target.closest && e.target.closest('button, a, [role=button]')) return;
  const acciones = {
    ' ': alternar,
    ArrowLeft: () => buscar(ed.t - (e.shiftKey ? 5 : 1)),
    ArrowRight: () => buscar(ed.t + (e.shiftKey ? 5 : 1)),
    ArrowUp: () => saltarBloque(-1),
    ArrowDown: () => saltarBloque(1),
    Home: () => buscar(0),
    End: () => buscar(ed.tiempos.total),
    Delete: () => quitarBloque(),
    Backspace: () => quitarBloque(),
    s: dividirBloque,
    S: dividirBloque,
    e: alternarEditarEnPantalla,
    E: alternarEditarEnPantalla,
    '+': () => zoom(ed.zoom * 1.3),
    '=': () => zoom(ed.zoom * 1.3),
    '-': () => zoom(ed.zoom / 1.3),
    Escape: () => {
      const icoPop = $('#ed-ico-pop');
      const ctxBar = $('#ed-ctx');
      if ((icoPop && !icoPop.hidden) || (ctxBar && !ctxBar.hidden)) {
        const w = escenaWin();
        if (w && w.__cancelarEdicion) w.__cancelarEdicion();
        cerrarCtxEscena();
        return;
      }
      if (ed.pestana) abrirPanel('');
    },
  };
  if (!acciones[k]) return;
  e.preventDefault();
  acciones[k]();
}

export async function vistaEditor(slug) {
  enlazarEventosGlobalesEditor();
  const d = await obtenerClase(slug);
  const antes = ctx.editor && ctx.editor.slug === slug ? ctx.editor : null;
  if (antes && antes.reproduciendo) pausar();
  ctx.editor = {
    slug,
    ...d,
    sucio: false,
    esperoVista: false,
    pestana: antes ? antes.pestana : innerWidth >= 1280 ? 'plantillas' : '',
    sel: antes ? antes.sel : 0,
    t: antes ? antes.t : 0,
    zoom: antes ? antes.zoom : 1,
    silencio: antes ? antes.silencio : false,
    editarEnPantalla: antes ? antes.editarEnPantalla : true,
    ctxEscena: null,
    abrirTrasArmar: null,
    voz: null,
    real: false,
    reproduciendo: false,
    deshacer: [],
    rehacer: [],
  };
  titulo(d.clase.tema || 'Editor');
  prepararItems();
  await cargarMotor().catch(() => {});
  if (!ctx.editor || ctx.editor.slug !== slug) return;
  fotoGuardada();
  recalcular();
  await pintarEditor();
  if (!ctx.editor || ctx.editor.slug !== slug) return;
  if (!antes && ctx.editor.items.length) irAlInicio(0);
  if (ctx.editor.resumen && ctx.editor.resumen.duracion != null) cargarVoz();
  actualizarTrabajos();
}

async function pintarEditor() {
  const ed = ctx.editor;
  const c = ed.clase;
  const boton = ([id, icono, nombre]) => `<button class="riel-boton" data-panel="${id}" aria-controls="ed-panel">${ico(icono, 20)}<span>${nombre}</span></button>`;

  await cargarHtml('editor', ctx.app);
  const esAnuncio = c.tipo === 'anuncio';
  const edRoot = $('.ed2');
  if (edRoot) edRoot.classList.toggle('ed2-anuncio', esAnuncio);
  const volverEl = $('.ed2-volver');
  if (volverEl && c.proyecto && c.proyecto.id && !esAnuncio) {
    const titProy = `Volver al proyecto «${c.proyecto.nombre || c.proyecto.id}»`;
    volverEl.href = `#/proyecto/${encodeURIComponent(c.proyecto.id)}`;
    volverEl.title = titProy;
    volverEl.setAttribute('aria-label', titProy);
    volverEl.dataset.tip = titProy;
  }
  const temaEl = $('#ed-tema');
  if (temaEl) {
    const pref = esAnuncio ? 'ANUNCIO · ' : c.proyecto && c.proyecto.sesion ? `S${String(c.proyecto.sesion).padStart(2, '0')} · ` : '';
    temaEl.textContent = `${pref}${c.tema || ''}`;
    temaEl.title = esAnuncio
      ? `Video anuncio · ${c.tema || ''}`
      : c.proyecto && c.proyecto.nombre
        ? `${c.proyecto.nombre} · Sesión ${c.proyecto.sesion || 1} — ${c.tema || ''}`
        : c.tema || '';
  }
  const rielEl = $('#ed-riel');
  if (rielEl) {
    const panelesVis = esAnuncio ? PANELES.filter(([id]) => id !== 'avatar' && id !== 'agenda') : PANELES;
    rielEl.innerHTML = `${panelesVis.map(boton).join('')}<span class="riel-espacio"></span>${boton(PANEL_EXPORTAR)}`;
  }

  const bSil = $('#b-silencio');
  if (bSil) {
    const txtSil = ed.silencio ? 'Activar la voz' : 'Silenciar la voz';
    bSil.innerHTML = ico(ed.silencio ? 'silencio' : 'volumen', 18);
    bSil.setAttribute('aria-pressed', String(ed.silencio));
    bSil.setAttribute('aria-label', txtSil);
    bSil.title = txtSil;
    bSil.dataset.tip = txtSil;
  }

  $$('.riel-boton').forEach(b => {
    b.onclick = () => abrirPanel(ctx.editor.pestana === b.dataset.panel ? '' : b.dataset.panel);
  });
  $('#panel-cerrar').onclick = () => abrirPanel('');
  $('#ed-velo').onclick = () => {
    if (ctx.editor.pestana) abrirPanel('');
    abrirPropsMovil(false);
  };
  $('#b-exportar').onclick = () => abrirPanel('exportar');
  $('#b-guardar').onclick = () => guardar().catch(e => aviso(e.message, true));
  $('#b-deshacer').onclick = deshacer;
  $('#b-rehacer').onclick = rehacer;
  $('#b-play').onclick = alternar;
  $('#b-atras').onclick = () => buscar(ctx.editor.t - 5);
  $('#b-adelante').onclick = () => buscar(ctx.editor.t + 5);
  $('#b-ant').onclick = () => saltarBloque(-1);
  $('#b-sig').onclick = () => saltarBloque(1);
  $('#b-silencio').onclick = () => {
    ctx.editor.silencio = !ctx.editor.silencio;
    if (ctx.editor.voz) ctx.editor.voz.audio.muted = ctx.editor.silencio;
    const b = $('#b-silencio');
    b.innerHTML = ico(ctx.editor.silencio ? 'silencio' : 'volumen', 18);
    b.setAttribute('aria-pressed', ctx.editor.silencio);
    const txtSil = ctx.editor.silencio ? 'Activar la voz' : 'Silenciar la voz';
    b.setAttribute('aria-label', txtSil);
    b.title = txtSil;
    b.dataset.tip = txtSil;
  };
  $('#b-editar-vivo').onclick = alternarEditarEnPantalla;
  $('#ed-lamina-file').onchange = e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    const idx = +(e.target.dataset.bloqueIdx ?? ctx.editor.sel);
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
  irA(ed.t);
}

export function abrirPropsMovil(abierto) {
  const ed = $('.ed2');
  if (!ed) return;
  if (abierto && ctx.editor.pestana) abrirPanel('');
  ed.classList.toggle('con-props', !!abierto);
  const bt = $('#tl-editar');
  if (bt) bt.setAttribute('aria-expanded', String(!!abierto));
}

export function abrirPanel(id) {
  ctx.editor.pestana = id;
  pintarPestana();
  if (id) {
    const cuerpo = $('#contenido');
    if (cuerpo) cuerpo.scrollTop = 0;
  }
}

export function pintarPestana() {
  const panel = $('#ed-panel');
  if (!panel || !ctx.editor) return;
  const info = [...PANELES, PANEL_EXPORTAR].find(p => p[0] === ctx.editor.pestana);
  $$('.riel-boton').forEach(b => {
    const a = b.dataset.panel === ctx.editor.pestana;
    b.classList.toggle('activo', a);
    b.setAttribute('aria-expanded', a);
  });
  panel.hidden = !info;
  $('.ed2').classList.toggle('con-panel', !!info);
  if (info) abrirPropsMovil(false);
  if (!info) return;
  $('#panel-titulo').textContent = info[3];
  const c = $('#contenido');
  if (ctx.editor.pestana === 'plantillas') return pintarPlantillas(c);
  if (ctx.editor.pestana === 'diseno') return pintarDiseno(c);
  if (ctx.editor.pestana === 'guion') return pintarGuion(c);
  if (ctx.editor.pestana === 'voz') return pintarVoz(c);
  if (ctx.editor.pestana === 'avatar') return pintarAvatar(c);
  if (ctx.editor.pestana === 'imagenes') return pintarImagenes(c);
  if (ctx.editor.pestana === 'agenda') return pintarAgendaPron(c);
  if (ctx.editor.pestana === 'datos') return pintarDatos(c);
  if (ctx.editor.pestana === 'exportar') return pintarExportar(c);
}

export function pintarTodo() {
  const ed = ctx.editor;
  if (!ed) return;
  ed.sel = Math.max(0, Math.min(ed.sel, ed.items.length - 1));
  recalcular();
  estimar();
  pintarPestana();
  pintarProps();
  pintarPistas();
  pintarEstadoVoz();
  pintarHistoria();
  programarEscena(0);
  irA(ed.t);
}

export async function guardar(silencioso = false) {
  const ed = ctx.editor;
  const wEsc = escenaWin();
  if (wEsc && wEsc.__confirmarEdicion) {
    const pend = wEsc.__confirmarEdicion();
    if (pend && pend.meta) aplicarEdicionEscena(pend.meta, pend.valor, false, false);
  }
  cerrarCtxEscena();
  const foco = document.activeElement;
  const idFoco = foco && foco.id && $('.ed2') && $('.ed2').contains(foco) ? foco.id : '';
  if (idFoco) foco.blur();
  const c = ed.clase;
  c.bloques = ed.items.map(it => ({ id: it.id, texto: it.texto }));
  c.diapositivas = ed.plantillas ? ed.items.map(it => (it.diapo && it.diapo.tipo ? { ...it.diapo, bloque: it.id } : null)).filter(Boolean) : [];
  if (ed.plantillas && !c.diapositivas.length) throw new Error('Elige una diapositiva para el primer bloque');
  c.agenda = ed.agenda.filter(a => a.titulo.trim()).map(a => ({ titulo: a.titulo.trim(), desde: a.desde }));
  c.pronunciacion = Object.fromEntries(ed.pron.filter(p => p.escrito.trim() && p.dice.trim()).map(p => [p.escrito.trim(), p.dice.trim()]));
  if (ed.items.some(it => !it.texto.trim())) throw new Error('Hay un bloque vacío: escribe su texto o quítalo');
  const r = await guardarClase(ed.slug, c);
  ed.clase = r.clase;
  ed.sucio = false;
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

function abrirSelectorVoz() {
  return new Promise(resolve => {
    const ed = ctx.editor;
    const vEst = (ctx.estado && ctx.estado.voz) || {};
    const actual = (ed.clase.voz && ed.clase.voz.proveedor) || 'auto';
    const tieneGrab = (ed.archivos || []).some(a => /^voz\/(completa|\d{2})\./.test(a.nombre));
    const bloques = (ed.items || []).length;
    const cupoHF = (vEst.cupoClonada && vEst.cupoClonada.limite) || 6;
    const defectoGratis = tieneGrab
      ? 'grabacion'
      : vEst.local
        ? 'local'
        : vEst.voicestudio
          ? 'voicestudio'
          : vEst.clonada && bloques <= cupoHF
            ? 'clonada'
            : vEst.azure
              ? 'azure'
              : 'sistema';
    const preseleccion = actual && actual !== 'auto' ? actual : defectoGratis;

    const opciones = [
      {
        id: 'local',
        ico: 'volumen',
        nombre: 'Voz local gratis (Piper)',
        badge: 'Gratis · sin límite',
        claseBadge: 'lima',
        ok: !!vEst.local,
        desc: vEst.local
          ? 'Rápida, sin internet y sin gastar créditos. Recomendada por defecto para pruebas y clases largas.'
          : 'Sin instalar en esta PC (ejecuta INSTALAR-VOZ-LOCAL).',
      },
      {
        id: 'voicestudio',
        ico: 'mic',
        nombre: 'Tu voz en esta PC (VoiceStudio)',
        badge: 'Gratis · tu PC',
        claseBadge: 'lima',
        ok: !!vEst.voicestudio,
        desc: vEst.voicestudio ? 'Tu voz clonada local sin internet ni cuota.' : 'No configurada aún (Ajustes › Tu voz en esta PC).',
      },
      {
        id: 'clonada',
        ico: 'mic',
        nombre: 'Voz gratis de Hugging Face',
        badge: `Gratis · ${cupoHF} bloques/día`,
        claseBadge: 'lima',
        ok: !!vEst.clonada,
        desc: vEst.clonada
          ? bloques > cupoHF
            ? `Esta clase tiene ${bloques} bloques (supera el cupo diario de ${cupoHF}): si la eliges, activa «Por partes» o caerá a voz local.`
            : 'Voz natural en español latino (Chatterbox).'
          : 'Configúrala en Ajustes › Voz Hugging Face.',
      },
      {
        id: 'azure',
        ico: 'ondas',
        nombre: 'Microsoft Azure Speech',
        badge: 'Gratis · 500k car/mes',
        claseBadge: 'lima',
        ok: !!vEst.azure,
        desc: vEst.azure ? 'Voz neural con acento de Perú (Camila / Alex).' : 'Sin configurar (Ajustes › Azure Speech).',
      },
      {
        id: 'elevenlabs',
        ico: 'ondas',
        nombre: 'ElevenLabs',
        badge: 'Consume créditos',
        claseBadge: 'aviso',
        ok: !!vEst.elevenlabs,
        desc: vEst.elevenlabs ? 'Voz humana de alta gama. Usa créditos de tu cuenta de ElevenLabs.' : 'Sin configurar (Ajustes › ElevenLabs).',
      },
      ...(tieneGrab
        ? [{ id: 'grabacion', ico: 'mic', nombre: 'Tu grabación subida', badge: 'Tu audio', claseBadge: 'lima', ok: true, desc: 'Usa los audios grabados que subiste a esta clase.' }]
        : []),
      {
        id: 'sistema',
        ico: 'volumen',
        nombre: 'Voz del sistema',
        badge: 'Gratis · respaldo',
        claseBadge: '',
        ok: true,
        desc: 'Voz nativa del equipo sin internet (robótica, útil para pruebas rápidas).',
      },
    ];

    const elegidoInicial = (opciones.find(o => o.id === preseleccion && o.ok) || opciones.find(o => o.ok) || opciones[0]).id;
    const d = document.createElement('dialog');
    d.className = 'modal modal-ajustes modal-elegir-voz';
    d.innerHTML = `
      <div class="modal-cab">
        <h3>${ico('ondas', 18)} Elige la voz antes de generar</h3>
        <button type="button" class="icono-boton modal-cerrar-x" aria-label="Cerrar">${ico('x', 18)}</button>
      </div>
      <form id="f-elegir-voz">
        <p class="ayuda" style="margin:0 0 12px">Por defecto se preselecciona una voz <b>gratuita</b> para no gastar créditos de ElevenLabs sin aviso. Puedes cambiarla cuando quieras.</p>
        <div class="opciones" style="display:flex;flex-direction:column;gap:8px">
          ${opciones
            .map(
              o => `<label class="opcion${o.ok ? '' : ' apagado'}" style="margin:0;${o.ok ? '' : 'opacity:.55;cursor:not-allowed'}">
              <input type="radio" name="voz-elegida" value="${o.id}" ${o.id === elegidoInicial ? 'checked' : ''} ${o.ok ? '' : 'disabled'}>
              <span class="modo-ico">${ico(o.ico, 16)}</span>
              <span style="flex:1;min-width:0">
                <b style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${esc(o.nombre)} <span class="pildora ${o.claseBadge}" style="font-size:11px;padding:2px 8px">${esc(o.badge)}</span></b>
                <small>${esc(o.desc)}</small>
              </span>
            </label>`,
            )
            .join('')}
        </div>
        <div class="modal-pie" style="margin-top:16px">
          <button type="button" class="boton modal-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="b-confirmar-voz">${ico('ondas', 15)} Generar voz ahora</button>
        </div>
      </form>`;
    document.body.append(d);
    let resultado = null;
    d.addEventListener('close', () => {
      d.remove();
      resolve(resultado);
    });
    $('.modal-cerrar-x', d).onclick = () => d.close();
    $('.modal-cancelar', d).onclick = () => d.close();
    $('#f-elegir-voz', d).onsubmit = e => {
      e.preventDefault();
      const sel = $('input[name="voz-elegida"]:checked', d);
      resultado = sel ? sel.value : elegidoInicial;
      d.close();
    };
    d.showModal();
  });
}

export async function lanzar(modo, { confirmado = false } = {}) {
  const ed = ctx.editor;
  try {
    if (modo === 'voz' && !confirmado) {
      const proveedor = await abrirSelectorVoz();
      if (!proveedor) return;
      const anterior = (ed.clase.voz && ed.clase.voz.proveedor) || 'auto';
      if (anterior !== proveedor) {
        ed.clase.voz = { ...(ed.clase.voz || {}), proveedor };
        ed.sucio = true;
        fichaVoz();
        if (ed.pestana === 'voz') pintarPestana();
      }
    }
    if (ed.sucio) await guardar(modo === 'voz');
    if (modo === 'voz') {
      ed.esperoVista = true;
      ed.trabajoVoz = { modo: 'voz', estado: 'en-cola', progreso: 0, mensaje: 'Preparando la voz…', inicio: Date.now() };
      pintarEstadoVoz();
    }
    const trabajo = await lanzarTrabajoClase(ed.slug, modo);
    registrarTrabajoIniciado(trabajo);
    if (modo === 'voz' && trabajo && trabajo.id) ed.ultimoTrabajoVozId = trabajo.id;
    aviso(`${TRABAJOS[modo].nombre}: en marcha`);
    actualizarTrabajos();
  } catch (e) {
    aviso(e.message, true);
  }
}
