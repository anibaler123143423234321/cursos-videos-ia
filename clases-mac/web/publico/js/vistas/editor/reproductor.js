import { $, esc, mmss, dos } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { aviso } from '../../core/ui.js';
import { obtenerTiemposVoz } from '../../api/clases.api.js';
import {
  hooks,
  recalcular,
  estimar,
  bloqueEn,
  escenaWin,
  programarEscena,
  inferirProveedorVoz,
  motivoVozDesactualizada,
} from './estado-editor.js';

/**
 * Reproductor de vista previa, subtítulos karaoke, carga de audio/ondas y pantalla completa.
 */
let relojBase = 0;
let relojInicio = 0;
const reloj = s => `${mmss(Math.floor(s))}.${Math.floor((s % 1) * 10)}`;

export function alternar() {
  if (!ctx.editor) return;
  if (ctx.editor.reproduciendo) pausar();
  else reproducir();
}

export function reproducir() {
  const ed = ctx.editor;
  if (!ed || ed.reproduciendo) return;
  if (ed.t >= ed.tiempos.total - 0.05) ed.t = 0;
  if (ed.inicioSel != null && ed.t - ed.inicioSel < 1.2) ed.t = ed.inicioSel;
  ed.inicioSel = null;
  ed.reproduciendo = true;
  ed.audioActivo = ed.real ? ed.voz.audio : null;
  if (ed.audioActivo) {
    ed.audioActivo.currentTime = ed.t;
    ed.audioActivo.play().catch(() => aviso('El navegador no dejó reproducir la voz', true));
  }
  relojBase = ed.t;
  relojInicio = performance.now();
  hooks.cerrarCtxEscena();
  const w = escenaWin();
  if (w) w.__reproducir(true);
  pintarPlay();
  requestAnimationFrame(bucle);
}

export function pausar() {
  const ed = ctx.editor;
  if (!ed) return;
  ed.reproduciendo = false;
  if (ed.audioActivo) ed.audioActivo.pause();
  ed.audioActivo = null;
  const w = escenaWin();
  if (w) w.__reproducir(false);
  pintarPlay();
}

function bucle() {
  const ed = ctx.editor;
  if (!ed || !ed.reproduciendo) return;
  if (ed.audioActivo && !ed.real) {
    relojBase = ed.t;
    relojInicio = performance.now();
    ed.audioActivo.pause();
    ed.audioActivo = null;
  }
  const t = ed.audioActivo ? ed.audioActivo.currentTime : relojBase + (performance.now() - relojInicio) / 1000;
  if (t >= ed.tiempos.total || (ed.audioActivo && ed.audioActivo.ended)) {
    irA(ed.tiempos.total, true);
    pausar();
    return;
  }
  irA(t, true);
  requestAnimationFrame(bucle);
}

export function buscar(t) {
  const ed = ctx.editor;
  ed.inicioSel = null;
  t = Math.max(0, Math.min(t, ed.tiempos.total));
  if (ed.reproduciendo) {
    if (ed.audioActivo) ed.audioActivo.currentTime = t;
    relojBase = t;
    relojInicio = performance.now();
  }
  irA(t);
}

export function irA(t, seguir = false) {
  const ed = ctx.editor;
  ed.t = Math.max(0, Math.min(t, ed.tiempos.total));
  const w = escenaWin();
  if (w && w.__ir) w.__ir(ed.t);
  hooks.moverCabezal(seguir);
  pintarReloj();
  pintarSubtitulo();
  hooks.marcarActivo();
}

export function pintarReloj() {
  const ed = ctx.editor;
  const r = $('#reloj');
  if (r && ed) r.innerHTML = `<b>${reloj(ed.t)}</b> / ${reloj(ed.tiempos.total)}`;
}

export function irAlInicio(i) {
  const ed = ctx.editor;
  const [a, z] = ed.ts[i];
  if (ed.reproduciendo) return buscar(a);
  buscar(a + Math.min(1, (z - a) * 0.3));
  ed.inicioSel = a;
}

export function pintarPlay() {
  const ed = ctx.editor;
  const b = $('#b-play');
  if (!b || !ed) return;
  const txt = ed.reproduciendo ? 'Pausar' : 'Reproducir';
  b.innerHTML = ico(ed.reproduciendo ? 'pausa' : 'play', 20);
  b.setAttribute('aria-label', `${txt} (Espacio)`);
  b.title = `${txt} (Espacio)`;
  b.dataset.tip = `${txt} · Espacio`;
}

export function pintarSubtitulo() {
  const ed = ctx.editor;
  const el = $('#subtitulo');
  if (!el || !ed) return;
  const k = bloqueEn(ed.t);
  const it = ed.items[k];
  const pal = it ? it.texto.split(/\s+/).filter(Boolean) : [];
  if (!pal.length) {
    el.textContent = '';
    el.dataset.k = '';
    return;
  }
  const [a, z] = ed.ts[k];
  const actual = ed.t < a ? -1 : ed.t > z ? pal.length : Math.min(pal.length - 1, Math.floor(((ed.t - a) / Math.max(0.1, z - a)) * pal.length));
  const clave = `${k}:${actual}:${it.texto.length}`;
  if (el.dataset.k === clave) return;
  el.dataset.k = clave;
  const desde = Math.max(0, Math.min(actual - 5, pal.length - 15));
  const hasta = Math.min(pal.length, desde + 15);
  el.innerHTML = `<b>${dos(k + 1)}</b>${desde ? '… ' : ''}${pal
    .slice(desde, hasta)
    .map((p, i) => `<span class="${desde + i < actual ? 'dicho' : desde + i === actual ? 'ahora' : ''}">${esc(p)}</span>`)
    .join(' ')}${hasta < pal.length ? ' …' : ''}`;
}

export function pintarCargaVoz() {
  const ed = ctx.editor;
  const job = ed.trabajoVoz;
  const capa = $('#voz-carga');
  const boton = $('#b-generar-voz');
  const texto = job
    ? job.estado === 'en-cola' && job.id
      ? 'En cola: espera su turno'
      : job.mensaje && !/^Preparando/.test(job.mensaje)
        ? job.mensaje
        : 'Preparando la voz…'
    : '';
  const seg = job ? Math.max(0, Math.round((Date.now() - (job.inicio || Date.now())) / 1000)) : 0;
  if (capa) {
    capa.hidden = !job;
    if (job) {
      capa.innerHTML = `<div class="ed2-voz-carga-caja"><span class="anillo-carga"></span><b>Generando la voz…</b>
      <span class="ed2-voz-carga-txt">${esc(texto)}</span>
      <div class="ed2-voz-carga-barra"><i style="width:${Math.max(4, job.progreso || 0)}%"></i></div>
      <small>${mmss(seg)}${job.progreso ? ` · ${job.progreso}%` : ''} · no cierres esta pestaña</small></div>`;
    }
  }
  if (boton) {
    const motivo = motivoVozDesactualizada();
    boton.disabled = !!job;
    boton.classList.toggle('cargando', !!job);
    boton.classList.toggle('lima', !job && motivo !== '');
    const etiqueta =
      motivo === 'modelo'
        ? 'Reemplazar la voz con este modelo'
        : ed.voz
          ? 'Generar la voz otra vez'
          : 'Generar la voz';
    boton.innerHTML = job ? `<span class="anillo-carga"></span>Generando la voz… ${esc(texto)}` : `${ico('ondas')}${etiqueta} · ≈ 1 min`;
  }
  return texto;
}

export function pintarEstadoVoz() {
  const ed = ctx.editor;
  const el = $('#voz-estado');
  if (!el || !ed) return;
  const job = ed.trabajoVoz;
  const texto = pintarCargaVoz();
  const motivo = motivoVozDesactualizada();
  const provCompleto = (ed.voz && ed.voz.proveedor) || '';
  const prov = provCompleto.split(' (')[0];
  const clave = job ? `j${job.progreso}|${texto}` : `${ed.real ? 'real' : ed.voz ? 'vieja' : 'sin'}|${motivo}|${provCompleto}`;
  if (el.dataset.k === clave) return;
  el.dataset.k = clave;
  if (job) {
    el.innerHTML = `<span class="voz-chip voz-chip--gen"><span class="anillo-carga"></span>Generando la voz · ${esc(texto)}${job.progreso ? ` · ${job.progreso}%` : ''}</span>`;
  } else if (ed.real && motivo === 'modelo') {
    el.innerHTML = `<span class="voz-chip voz-chip--aviso"><i class="punto ambar"></i>Audio actual: ${esc(prov || 'anterior')} · cambiaste el modelo</span>
      <button class="boton chico lima" id="b-voz-gen" title="Reemplaza el audio anterior usando el nuevo modelo de voz">${ico('ondas', 14)}Reemplazar voz</button>`;
    $('#b-voz-gen').onclick = () => hooks.lanzar('voz');
  } else if (ed.real) {
    el.innerHTML = `<span class="voz-chip voz-chip--real"><i class="punto on"></i>Voz real${prov ? ` · ${esc(prov)}` : ''}</span>`;
  } else {
    el.innerHTML = `<span class="voz-chip ${ed.voz ? 'voz-chip--aviso' : 'voz-chip--sin'}"><i class="punto ${ed.voz ? 'ambar' : ''}"></i>${ed.voz ? 'La voz ya no coincide · tiempos estimados' : 'Clase sin voz · tiempos estimados'}</span>
      <button class="boton chico lima" id="b-voz-gen" title="Crea la voz de esta clase en la PC del estudio (≈ 1 min)">${ico('ondas', 14)}Generar voz</button>`;
    $('#b-voz-gen').onclick = () => hooks.lanzar('voz');
  }
}

export async function cargarVoz() {
  const ed = ctx.editor;
  if (!ed) return;
  const slug = ed.slug;
  let voz = null;
  try {
    const res = await obtenerTiemposVoz(slug);
    if (res && res.mp3) {
      const { tiempos, boca, mp3 } = res;
      const textos = tiempos.textos || Object.fromEntries((ed.clase.bloques || []).map(b => [b.id, b.texto]));
      const audio = new Audio(URL.createObjectURL(new Blob([mp3], { type: 'audio/mpeg' })));
      audio.preload = 'auto';
      voz = {
        tiempos: { total: tiempos.total, bloques: tiempos.bloques, camara: tiempos.camara },
        boca,
        textos,
        audio,
        proveedor: tiempos.proveedor || '',
        proveedorId: inferirProveedorVoz(tiempos.proveedor, tiempos.proveedor_id),
        elevenlabsVoz: tiempos.elevenlabs_voz || '',
        aviso: tiempos.aviso || '',
        picos: null,
        buf: mp3,
      };
    }
  } catch {
    /* sin voz todavia */
  }
  if (!ctx.editor || ctx.editor.slug !== slug) return;
  if (ctx.editor.reproduciendo) pausar();
  if (ctx.editor.voz && ctx.editor.voz.audio) {
    ctx.editor.voz.audio.pause();
    URL.revokeObjectURL(ctx.editor.voz.audio.src);
  }
  ctx.editor.voz = voz;
  if (voz) voz.audio.muted = ctx.editor.silencio;
  recalcular();
  estimar();
  hooks.posicionar();
  pintarEstadoVoz();
  hooks.actualizarClip(ctx.editor.sel);
  irA(ctx.editor.t);
  if (ctx.editor.pestana === 'voz') hooks.pintarPestana();
  programarEscena(0);
  if (voz) calcularOnda(voz);
}

async function calcularOnda(voz) {
  try {
    const audioCtx = new OfflineAudioContext(1, 1, 22050);
    const audio = await audioCtx.decodeAudioData(voz.buf.slice(0));
    const datos = audio.getChannelData(0);
    const porSeg = 100;
    const paso = Math.max(1, Math.floor(audio.sampleRate / porSeg));
    const picos = new Float32Array(Math.ceil(datos.length / paso));
    let max = 0;
    for (let i = 0; i < picos.length; i++) {
      let m = 0;
      for (let j = i * paso, z = Math.min(datos.length, j + paso); j < z; j++) {
        const v = datos[j] < 0 ? -datos[j] : datos[j];
        if (v > m) m = v;
      }
      picos[i] = m;
      if (m > max) max = m;
    }
    if (max) for (let i = 0; i < picos.length; i++) picos[i] /= max;
    voz.picos = picos;
    voz.porSeg = porSeg;
    voz.buf = null;
    if (ctx.editor && ctx.editor.voz === voz) hooks.dibujarOndas();
  } catch {
    /* sin onda: la pista igual funciona */
  }
}

export function pantallaCompletaActiva() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.querySelector('.ed2-escenario.en-ventana'));
}

export function pintarBotonPantalla() {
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

export function salirPantallaCompleta() {
  const escEl = $('.ed2-escenario');
  if (escEl) escEl.classList.remove('en-ventana');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
  pintarBotonPantalla();
}

export function alternarPantallaCompleta() {
  const escEl = $('.ed2-escenario');
  if (!escEl) return;
  if (pantallaCompletaActiva()) return salirPantallaCompleta();
  const enVentana = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    escEl.classList.add('en-ventana');
    pintarBotonPantalla();
  };
  const pedir = escEl.requestFullscreen || escEl.webkitRequestFullscreen;
  if (!pedir) return enVentana();
  try {
    const p = pedir.call(escEl);
    if (p && p.catch) p.catch(enVentana);
  } catch {
    enVentana();
  }
  setTimeout(enVentana, 400);
}
