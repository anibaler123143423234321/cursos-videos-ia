import { $, $$, esc, mmss, dos } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { aviso, confirmar } from '../../core/ui.js';
import {
  hooks,
  EJEMPLOS,
  nuevoId,
  nombreTipo,
  etiquetaDiapo,
  sucio,
  bloqueEn,
  disenoClase,
  pintarVista,
} from './estado-editor.js';
import { pausar, buscar, irAlInicio } from './reproductor.js';

/**
 * Línea de tiempo multipista (diapositivas, voz con forma de onda, agenda y cámara) y manipulación de bloques.
 */
const observaTl = new ResizeObserver(() => {
  if (ctx.editor && $('#tl-lienzo')) posicionar();
});

export function pintarLineaTiempo() {
  const ed = ctx.editor;
  const fijo = !ed.plantillas;
  $('#tl').innerHTML = `
    <div class="tl-barra">
      <div class="tl-herr">
        <button class="boton chico" id="tl-mas" ${fijo ? 'disabled' : ''} title="Agregar bloque nuevo">${ico('mas', 14)}Bloque</button>
        <button class="boton chico lima ed2-solo-movil" id="tl-editar" aria-label="Editar propiedades del bloque" aria-controls="props" aria-expanded="false">${ico('ajustes', 14)}<span>Editar <b id="tl-editar-num">${dos(ed.sel + 1)}</b></span></button>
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
        <input type="range" id="tl-zoom" min="1" max="16" step="0.25" value="${ed.zoom}" aria-label="Zoom de la línea de tiempo">
        <button class="icono-boton" id="tl-acercar" aria-label="Acercar la línea de tiempo (+)" title="Acercar (+)" data-tip="Acercar · +">${ico('mas', 17)}</button>
        <button class="boton chico" id="tl-ajustar" title="Ver toda la clase" data-tip="Ver toda la clase" data-tip-pos="arriba-der">Ajustar</button>
      </div>
    </div>
    <div class="tl-cuerpo">
      <div class="tl-nombres" aria-hidden="true">
        <div class="tl-nombre-regla"></div>
        <div class="tl-nombre n-diapos">${ico('capas', 14)}<span>${ed.clase.tipo === 'anuncio' ? 'Escenas' : 'Diapositivas'}</span></div>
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
  $('#tl-editar').onclick = () => hooks.abrirPropsMovil(!$('.ed2').classList.contains('con-props'));
  $('#tl-dividir').onclick = dividirBloque;
  $('#tl-duplicar').onclick = () => duplicarBloque();
  $('#tl-izq').onclick = () => { if (ctx.editor.sel > 0) moverBloque(ctx.editor.sel, ctx.editor.sel - 1); };
  $('#tl-der').onclick = () => { if (ctx.editor.sel < ctx.editor.items.length - 1) moverBloque(ctx.editor.sel, ctx.editor.sel + 1); };
  $('#tl-quitar').onclick = () => quitarBloque();
  $('#tl-zoom').oninput = e => zoom(+e.target.value);
  $('#tl-alejar').onclick = () => zoom(ctx.editor.zoom / 1.3);
  $('#tl-acercar').onclick = () => zoom(ctx.editor.zoom * 1.3);
  $('#tl-ajustar').onclick = () => { zoom(1); $('#tl-scroll').scrollLeft = 0; };

  enlazarLineaTiempo();
  observaTl.disconnect();
  observaTl.observe($('#tl-scroll'));
  pintarPistas();
}

export function pintarPistas() {
  const ed = ctx.editor;
  if (!ed || !$('#p-diapos')) return;
  const sigue = it => ed.plantillas && !(it.diapo && it.diapo.tipo);
  $('#p-diapos').innerHTML = ed.items
    .map(
      (it, i) => `<div class="clip clip-diapo ${sigue(it) ? 'sigue' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Bloque ${dos(i + 1)}: ${esc(etiquetaDiapo(it))}">
      <span class="clip-mini" data-mini></span><span class="clip-txt"><b>${dos(i + 1)}</b><span data-etq>${esc(etiquetaDiapo(it))}</span></span></div>`,
    )
    .join('');
  const cargandoOnda = !!(ed.real && ed.voz && !ed.voz.picos);
  $('#p-voz').innerHTML = ed.items
    .map(
      (it, i) => `<div class="clip clip-voz ${cargandoOnda ? 'cargando-onda' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Voz del bloque ${dos(i + 1)}"><canvas aria-hidden="true"></canvas>
      <span class="clip-txt" data-txt>${esc(it.texto) || 'Sin texto'}</span></div>`,
    )
    .join('');
  const arch = ed.archivos || [];
  const cam = arch.some(a => /^camara\./.test(a.nombre));
  const av = arch.some(a => /^avatar\./.test(a.nombre));
  const tipoAv = ed.clase.avatar_tipo || 'docente-anim-hombre';
  const descAv = cam
    ? 'Tu video de cámara'
    : av
      ? 'Avatar en video (HeyGen o Hedra)'
      : tipoAv === 'robot'
        ? `${esc(ed.clase.avatar || 'SIPANCITOBOT')} · robot animado`
        : tipoAv === 'foto'
          ? `${esc(ed.clase.avatar || 'Docente USS')} · tu foto de avatar`
          : tipoAv === 'docente-anim-mujer'
            ? `${esc(ed.clase.avatar || 'Docente USS')} · Docente USS Mujer (boca, ojos y polo USS)`
            : tipoAv === 'docente-anim-hombre'
              ? `${esc(ed.clase.avatar || 'Docente USS')} · Docente USS (boca, ojos y polo USS)`
              : tipoAv === 'docente-mujer'
                ? `${esc(ed.clase.avatar || 'Docente USS')} · Foto Docente USS (Mujer)`
                : `${esc(ed.clase.avatar || 'Docente USS')} · Foto Docente USS (Hombre)`;
  $('#p-avatar').innerHTML = `<div class="clip clip-avatar" data-panel="avatar" role="button" tabindex="0" aria-label="Cambiar el recuadro de cámara o avatar" title="Cambiar el avatar o video de cámara">${ico(cam ? 'camara' : av ? 'pelicula' : tipoAv === 'robot' ? 'bot' : 'usuario', 14)}
    <span class="clip-txt">${descAv}</span></div>`;
  ed.activo = -1;
  pintarPistaAgenda();
  posicionar();
  pintarMiniaturas();
  marcarSeleccion();
  marcarActivo();
}

export function pintarPistaAgenda() {
  const ed = ctx.editor;
  const p = $('#p-agenda');
  if (!p || !ed) return;
  const lista = ed.agenda
    .filter(a => a.titulo.trim())
    .map(a => ({ ...a, i: ed.items.findIndex(it => it.id === a.desde) }))
    .filter(a => a.i >= 0)
    .sort((a, z) => a.i - z.i);
  const clave = JSON.stringify(lista.map(a => [a.i, a.titulo]));
  if (p.dataset.k !== clave) {
    p.dataset.k = clave;
    p.innerHTML = lista.length
      ? lista
          .map(
            (a, k) => `<div class="clip clip-agenda" data-panel="agenda" data-desde="${a.i}" data-hasta="${k + 1 < lista.length ? lista[k + 1].i : -1}" role="button" tabindex="0" aria-label="Agenda ${k + 1}: ${esc(a.titulo)}" title="Agenda: ${esc(a.titulo)}">
        <b>${k + 1}</b><span class="clip-txt">${esc(a.titulo)}</span></div>`,
          )
          .join('')
      : `<button class="tl-vacia" data-panel="agenda">${ico('mas', 13)}Agregar la agenda de la clase</button>`;
  }
  posicionarAgenda();
}

function pps() {
  const ed = ctx.editor;
  const sc = $('#tl-scroll');
  const ancho = sc ? Math.max(200, sc.clientWidth - 28) : 800;
  return (ancho / ed.tiempos.total) * (ed.zoom || 1);
}

function poner(el, a, z) {
  el.style.left = `${a * ctx.editor.pps}px`;
  el.style.width = `${Math.max(6, (z - a) * ctx.editor.pps - 3)}px`;
}

export function posicionar() {
  const ed = ctx.editor;
  const lienzo = $('#tl-lienzo');
  if (!lienzo || !ed || !ed.ts) return;
  if ($$('#p-voz .clip').length !== ed.items.length) return pintarPistas();
  ed.pps = pps();
  const total = ed.tiempos.total;
  lienzo.style.width = `${Math.ceil(total * ed.pps) + 28}px`;
  $$('#p-diapos .clip').forEach((el, i) => poner(el, i ? ed.ts[i][0] : 0, i + 1 < ed.ts.length ? ed.ts[i + 1][0] : total));
  $$('#p-voz .clip').forEach((el, i) => poner(el, ed.ts[i][0], ed.ts[i][1]));
  const av = $('#p-avatar .clip');
  if (av) poner(av, 0, total);
  posicionarAgenda();
  pintarRegla();
  moverCabezal();
  clearTimeout(ed.tOnda);
  ed.tOnda = setTimeout(dibujarOndas, 90);
}

export function posicionarAgenda() {
  const ed = ctx.editor;
  if (!ed || !ed.pps) return;
  $$('#p-agenda .clip').forEach(el => {
    const a = +el.dataset.desde;
    const z = +el.dataset.hasta;
    if (!ed.ts[a]) return;
    poner(el, a ? ed.ts[a][0] : 0, z >= 0 && ed.ts[z] ? ed.ts[z][0] : ed.tiempos.total);
  });
}

function pintarRegla() {
  const ed = ctx.editor;
  const r = $('#tl-regla');
  if (!r || !ed) return;
  const k = ed.pps;
  const paso = [1, 2, 5, 10, 15, 30, 60, 120].find(s => s * k >= 70) || 120;
  const div = paso % 5 === 0 ? 5 : paso % 2 === 0 ? 2 : 4;
  const sub = paso / div;
  let html = '';
  for (let n = 0; n * sub <= ed.tiempos.total; n++) {
    const s = n * sub;
    const mayor = n % div === 0;
    html += `<i class="${mayor ? 'mayor' : ''}" style="left:${(s * k).toFixed(1)}px">${mayor ? `<span>${mmss(s)}</span>` : ''}</i>`;
  }
  r.innerHTML = html;
}

export function moverCabezal(seguir = false) {
  const ed = ctx.editor;
  const c = $('#tl-cabezal');
  if (!c || !ed || !ed.pps) return;
  const x = ed.t * ed.pps;
  c.style.transform = `translateX(${x.toFixed(1)}px)`;
  if (seguir) {
    const sc = $('#tl-scroll');
    if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = x - sc.clientWidth * 0.15;
  }
}

export function marcarActivo() {
  const ed = ctx.editor;
  if (!ed || !ed.ts) return;
  const k = bloqueEn(ed.t);
  if (ed.activo === k) return;
  ed.activo = k;
  $$('#tl .clip.activo').forEach(c => c.classList.remove('activo'));
  $$(`#tl .clip[data-i="${k}"]`).forEach(c => c.classList.add('activo'));
}

export function marcarSeleccion() {
  const ed = ctx.editor;
  if (!ed) return;
  $$('#tl .clip.sel').forEach(c => c.classList.remove('sel'));
  $$(`#tl .clip[data-i="${ed.sel}"]`).forEach(c => c.classList.add('sel'));
  $$('.guion-fila').forEach(f => f.classList.toggle('sel', +f.dataset.i === ed.sel));
}

export function pintarMiniaturas() {
  const ed = ctx.editor;
  if (!ed) return;
  clearTimeout(ed.tMini);
  ed.tMini = setTimeout(() => {
    if (!ctx.editor || !ctx.editor.plantillas) return;
    const diseno = disenoClase();
    let j = -1;
    let previa = null;
    let op = {};
    $$('#p-diapos .clip').forEach((el, i) => {
      const d = ctx.editor.items[i] && ctx.editor.items[i].diapo;
      if (d && d.tipo) {
        j++;
        previa = d;
        op = diseno ? { estilo: diseno.estilo, variante: diseno.variantes[j], indice: j, tinte: diseno.tinte } : {};
      }
      const mini = $('[data-mini]', el);
      if (previa) pintarVista(mini, previa, op);
      else mini.innerHTML = '';
    });
  }, 60);
}

export function dibujarOndas() {
  const ed = ctx.editor;
  const v = ed && ed.voz;
  if (!ed) return;
  $$('#p-voz .clip').forEach((el, i) => {
    el.classList.toggle('estimada', !ed.real);
    el.classList.toggle('cargando-onda', !!(ed.real && v && !v.picos));
    const cv = $('canvas', el);
    if (!ed.real || !v || !v.picos || !ed.ts[i]) {
      cv.width = 0;
      return;
    }
    const w = el.clientWidth;
    const h = el.clientHeight;
    const dpr = devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = 'rgba(17, 89, 52, .5)';
    const [a, z] = ed.ts[i];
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

export function zoom(z, clientX) {
  const ed = ctx.editor;
  const sc = $('#tl-scroll');
  if (!sc || !ed) return;
  const ancla = clientX != null ? clientX - sc.getBoundingClientRect().left : sc.clientWidth / 2;
  const tAncla = (sc.scrollLeft + ancla) / ed.pps;
  ed.zoom = Math.max(1, Math.min(16, z));
  posicionar();
  sc.scrollLeft = tAncla * ed.pps - ancla;
  $('#tl-zoom').value = ed.zoom;
}

const tiempoDe = x => (x - $('#tl-lienzo').getBoundingClientRect().left - 12) / ctx.editor.pps;

function enlazarLineaTiempo() {
  const lienzo = $('#tl-lienzo');
  lienzo.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const clip = e.target.closest('.clip, .tl-vacia');
    if (clip && clip.dataset.panel) {
      buscar(tiempoDe(e.clientX));
      hooks.abrirPanel(clip.dataset.panel);
      return;
    }
    if (clip && clip.dataset.i != null) {
      arrastrarClip(e, clip);
      return;
    }
    arrastrarCabezal(e);
  });
  lienzo.addEventListener('keydown', e => {
    const clip = e.target.closest('.clip[data-i]');
    if (clip && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.stopPropagation();
      seleccionar(+clip.dataset.i, true);
    }
  });
  $('#tl-scroll').addEventListener(
    'wheel',
    e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoom(ctx.editor.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX);
    },
    { passive: false },
  );
}

function arrastrarCabezal(e) {
  const lienzo = $('#tl-lienzo');
  lienzo.setPointerCapture(e.pointerId);
  const mover = ev => buscar(tiempoDe(ev.clientX));
  const fin = () => {
    lienzo.removeEventListener('pointermove', mover);
    lienzo.removeEventListener('pointerup', fin);
    lienzo.removeEventListener('pointercancel', fin);
  };
  mover(e);
  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerup', fin);
  lienzo.addEventListener('pointercancel', fin);
}

function arrastrarClip(e, clip) {
  const ed = ctx.editor;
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
      if (Math.abs(dx) < 6 || !ed.plantillas || ed.items.length < 2) return;
      arrastrando = true;
      if (ed.reproduciendo) pausar();
      clips().forEach(c => c.classList.add('arrastrando'));
      lienzo.appendChild(marca);
    }
    clips().forEach(c => {
      c.style.transform = `translateX(${dx}px)`;
    });
    const t = tiempoDe(ev.clientX);
    const otros = ed.items.map((_, k) => k).filter(k => k !== i);
    destino = otros.filter(k => (ed.ts[k][0] + ed.ts[k][1]) / 2 < t).length;
    const x =
      destino === 0
        ? 0
        : destino >= otros.length
          ? ed.ts[otros[otros.length - 1]][1] + 0.15
          : (ed.ts[otros[destino - 1]][1] + ed.ts[otros[destino]][0]) / 2;
    marca.style.left = `${x * ed.pps}px`;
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
    clips().forEach(c => {
      c.classList.remove('arrastrando');
      c.style.transform = '';
    });
    if (destino !== i) moverBloque(i, destino);
  };
  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
}

export function seleccionar(i, irAlBloque = false) {
  const ed = ctx.editor;
  if (!ed) return;
  hooks.cerrarCtxEscena();
  ed.sel = Math.max(0, Math.min(i, ed.items.length - 1));
  marcarSeleccion();
  hooks.pintarProps();
  if (ed.pestana === 'plantillas' || ed.pestana === 'diseno') hooks.pintarPestana();
  if (irAlBloque && bloqueEn(ed.t) !== ed.sel) irAlInicio(ed.sel);
  const clip = $(`#p-voz .clip[data-i="${ed.sel}"]`);
  const sc = $('#tl-scroll');
  if (clip && sc && (clip.offsetLeft < sc.scrollLeft || clip.offsetLeft > sc.scrollLeft + sc.clientWidth - 60)) {
    sc.scrollLeft = clip.offsetLeft - 40;
  }
}

export function saltarBloque(paso) {
  const ed = ctx.editor;
  if (!ed) return;
  const k = bloqueEn(ed.t);
  const j = paso < 0 && ed.t - ed.ts[k][0] > 1.3 ? k : k + paso;
  seleccionar(Math.max(0, Math.min(j, ed.items.length - 1)));
  irAlInicio(ed.sel);
}

export function trasCambioDeBloques() {
  const ed = ctx.editor;
  sucio({ corte: true });
  pintarPistas();
  hooks.pintarProps();
  if (['guion', 'agenda', 'plantillas', 'diseno'].includes(ed.pestana)) hooks.pintarPestana();
}

export function agregarBloque(tipo = '') {
  const ed = ctx.editor;
  if (!ed || !ed.plantillas) return;
  const j = Math.min(ed.sel + 1, ed.items.length);
  const diapo = tipo ? JSON.parse(JSON.stringify({ ...EJEMPLOS[tipo], tipo })) : { tipo: 'idea', kicker: '', titulo: '', sub: '' };
  ed.items.splice(j, 0, { id: nuevoId(), texto: '', diapo });
  ed.sel = j;
  trasCambioDeBloques();
  irAlInicio(j);
  const tx = $('#props-texto');
  if (tx) tx.focus();
  aviso(`Bloque ${dos(j + 1)} agregado: escribe lo que dice la voz`);
}

export function duplicarBloque(i = ctx.editor && ctx.editor.sel) {
  const ed = ctx.editor;
  if (!ed || !ed.plantillas || !ed.items[i]) return;
  ed.items.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(ed.items[i])), id: nuevoId() });
  ed.sel = i + 1;
  trasCambioDeBloques();
  aviso(`Bloque ${dos(i + 1)} duplicado`);
}

export function moverBloque(i, j) {
  const ed = ctx.editor;
  if (!ed || !ed.plantillas) return;
  const [it] = ed.items.splice(i, 1);
  ed.items.splice(j, 0, it);
  ed.sel = j;
  trasCambioDeBloques();
  irAlInicio(j);
}

export async function quitarBloque(i = ctx.editor && ctx.editor.sel) {
  const ed = ctx.editor;
  if (!ed) return;
  if (!ed.plantillas) return aviso('Esta clase usa diapositivas programadas: no se pueden quitar bloques', true);
  if (ed.items.length < 2) return aviso('La clase necesita al menos un bloque', true);
  if (
    !(await confirmar({
      titulo: `¿Quitar el bloque ${dos(i + 1)}?`,
      texto: 'Se quitan su texto y su diapositiva. Puedes deshacerlo con Ctrl+Z.',
      boton: 'Quitar bloque',
      peligro: true,
    }))
  ) {
    return;
  }
  const [fuera] = ed.items.splice(i, 1);
  const otro = ed.items[Math.min(i, ed.items.length - 1)];
  ed.agenda.forEach(a => {
    if (a.desde === fuera.id) a.desde = otro.id;
  });
  ed.sel = Math.min(i, ed.items.length - 1);
  trasCambioDeBloques();
}

export function dividirBloque() {
  const ed = ctx.editor;
  if (!ed) return;
  if (!ed.plantillas) return aviso('Esta clase usa diapositivas programadas: no se pueden dividir bloques', true);
  const k = bloqueEn(ed.t);
  const it = ed.items[k];
  const [a, z] = ed.ts[k];
  const pal = it.texto.split(/\s+/).filter(Boolean);
  const corte = Math.round(((ed.t - a) / Math.max(0.1, z - a)) * pal.length);
  if (pal.length < 2 || corte < 1 || corte >= pal.length) {
    return aviso('Pon el cabezal sobre la voz del bloque, entre dos palabras, y vuelve a dividir', true);
  }
  it.texto = pal.slice(0, corte).join(' ');
  ed.items.splice(k + 1, 0, { id: nuevoId(), texto: pal.slice(corte).join(' '), diapo: null });
  ed.sel = k + 1;
  trasCambioDeBloques();
  aviso(`Bloque ${dos(k + 1)} dividido en dos`);
}

export function usarPlantilla(tipo) {
  const ed = ctx.editor;
  const it = ed && ed.items[ed.sel];
  if (!it || !ed.plantillas) return;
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
  aviso(`Bloque ${dos(ed.sel + 1)}: ${nombreTipo(nueva)}`);
}

export function actualizarClip(i) {
  const ed = ctx.editor;
  const it = ed && ed.items[i];
  if (!it) return;
  const etq = $(`#p-diapos .clip[data-i="${i}"] [data-etq]`);
  if (etq) etq.textContent = etiquetaDiapo(it);
  const txt = $(`#p-voz .clip[data-i="${i}"] [data-txt]`);
  if (txt) txt.textContent = it.texto || 'Sin texto';
  const t = $('#props-tiempo');
  if (t && ed.sel === i) t.textContent = `${mmss(ed.ts[i][0])} – ${mmss(ed.ts[i][1])}`;
}
