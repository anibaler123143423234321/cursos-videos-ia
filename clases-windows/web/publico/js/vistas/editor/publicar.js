import { $, $$, esc, mmss, MB, hace } from '../../core/dom.js';
import { ico, marcaIco } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { NOMBRE_RED, TRABAJOS, VOCES, ESTADO_TRABAJO } from '../../core/constantes.js';
import { aviso, abrirGaleria } from '../../core/ui.js';
import { obtenerClase, listarTrabajos, listarCapturasClase } from '../../api/clases.api.js';
import { listarPublicaciones, accionPublicacion, crearPublicacion } from '../../api/sistema.api.js';
import { hooks } from './estado-editor.js';

/**
 * Panel Exportar, monitoreo de trabajos en cola y publicación en redes sociales.
 */
const ESTADO_PUB = {
  pendiente: 'En cola',
  subiendo: 'Subiendo…',
  programada: 'Programada',
  publicada: 'Publicada',
  error: 'Falló',
  cancelada: 'Cancelada',
};

let ultimoEstado = {};

export function registrarTrabajoIniciado(t) {
  if (t && t.id) ultimoEstado[t.id] = t.estado === 'listo' ? 'trabajando' : t.estado || 'en-cola';
}

export function programarSondeo(ms) {
  clearTimeout(ctx.sondeo);
  ctx.sondeo = setTimeout(actualizarTrabajos, ms);
}

export function fichaVoz() {
  const ed = ctx.editor;
  if (!ed) return;
  const p = (ed.clase.voz && ed.clase.voz.proveedor) || 'auto';
  const el = $('#ficha-voz');
  if (el) el.textContent = VOCES[p] || p;
}

export function fichaDrive() {
  const ed = ctx.editor;
  const el = $('#ficha-drive');
  const d = ed && ed.resumen && ed.resumen.drive;
  if (!el) return;
  if (d) {
    el.innerHTML = d.enlace
      ? `<a href="${esc(d.enlace)}" target="_blank" rel="noopener" title="${esc(d.ruta)}">Abrir carpeta</a>`
      : `<span title="${esc(d.local || d.ruta)}">Copiado</span>`;
  } else {
    el.textContent = ctx.estado.drive.conectado ? 'Se sube con el video final' : 'Sin conectar';
  }
}

export function abrirPublicar() {
  const ed = ctx.editor;
  const c = ed.clase;
  const slug = ed.slug;
  const d = document.createElement('dialog');
  d.className = 'modal modal-ajustes';
  const manana = new Date(Date.now() + 864e5);
  manana.setHours(9, 0, 0, 0);
  const local = t => new Date(t - new Date(t).getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  const palabra = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean)
      .map(w => w[0].toUpperCase() + w.slice(1))
      .join('');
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
  d.addEventListener('close', () => {
    vivo = false;
    d.remove();
  });
  $('.modal-cerrar-x', d).onclick = () => d.close();
  $('.modal-cancelar', d).onclick = () => d.close();
  const modo = () => $('[name="modo"]:checked', d).value;
  const pintarModo = () => {
    const prog = modo() === 'programar';
    $('#pub-fecha', d).disabled = !prog;
    $('#pub-enviar', d).innerHTML = prog ? `${ico('reloj', 14)} Programar` : `${ico('subir', 14)} Publicar ahora`;
  };
  $$('[name="modo"]', d).forEach(r => {
    r.onchange = pintarModo;
  });
  pintarModo();
  const fecha = t => new Date(t).toLocaleString('es-PE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let primera = true;
  let reloj = null;
  const cargar = async () => {
    clearTimeout(reloj);
    let s;
    try {
      s = await listarPublicaciones(slug);
    } catch (err) {
      $('#pub-lista', d).innerHTML = `<p class="ayuda">${esc(err.message)}</p>`;
      return;
    }
    if (!vivo) return;
    if (primera) {
      primera = false;
      $('#pub-redes', d).innerHTML = Object.keys(NOMBRE_RED)
        .map(r => {
          const e = s.redes[r] || {};
          return `<label class="pub-red ${e.conectado ? '' : 'apagada'}"><input type="checkbox" name="red" value="${r}" ${e.conectado ? 'checked' : 'disabled'}>${marcaIco(r, NOMBRE_RED[r])}
          <span><b>${NOMBRE_RED[r]}</b><small>${e.conectado ? esc(e.cuenta || 'Conectada') : 'Conéctala en Ajustes › Redes sociales'}</small></span></label>`;
        })
        .join('');
      const aviso1 = !s.video
        ? 'Primero crea el video final de la clase (botón «Crear video final»). Después vuelve aquí.'
        : !Object.values(s.redes).some(e => e.conectado)
          ? 'Aún no conectas ninguna red. Hazlo en <b>Ajustes › Redes sociales</b>: hay una guía paso a paso para cada una.'
          : '';
      if (aviso1) {
        $('#pub-aviso', d).innerHTML = `<div class="aviso-caja" style="margin:12px 0 0">${ico('alerta')}<span>${aviso1}</span></div>`;
        $('#pub-enviar', d).disabled = true;
      }
    }
    $('#pub-lista', d).innerHTML = s.lista.length
      ? s.lista
          .map(
            p => `<div class="pub-item">
        <div class="pub-item-cab"><b>${esc(p.titulo)}</b><span class="ayuda">${p.cuando ? fecha(p.cuando) : 'Al momento'}${p.vertical ? ' · vertical en TikTok e Instagram' : ''}</span></div>
        ${Object.entries(p.redes)
          .map(
            ([r, e]) => `<div class="pub-fila">${marcaIco(r, NOMBRE_RED[r])}
          <span class="pildora ${e.estado === 'publicada' || e.estado === 'programada' ? 'ok' : ''}">${e.estado === 'subiendo' ? '<span class="anillo-carga"></span> ' : ''}${ESTADO_PUB[e.estado] || esc(e.estado)}</span>
          ${e.enlace ? `<a href="${esc(e.enlace)}" target="_blank" rel="noopener" class="ayuda">Abrir</a>` : ''}
          ${e.estado === 'pendiente' || e.estado === 'error' ? `<button type="button" class="boton chico" data-pub="${esc(p.id)}" data-red="${r}" data-acc="cancelar">Cancelar</button>` : ''}
          ${e.estado === 'error' ? `<button type="button" class="boton chico" data-pub="${esc(p.id)}" data-red="${r}" data-acc="reintentar">Reintentar</button>` : ''}
          ${e.mensaje && e.estado !== 'subiendo' ? `<small class="pub-msg">${esc(e.mensaje)}</small>` : ''}</div>`,
          )
          .join('')}
      </div>`,
          )
          .join('')
      : '<p class="ayuda">Todavía no publicas esta clase.</p>';
    $$('[data-acc]', d).forEach(b => {
      b.onclick = async () => {
        b.disabled = true;
        try {
          await accionPublicacion(b.dataset.pub, b.dataset.acc, b.dataset.red);
        } catch (err) {
          aviso(err.message, true);
        }
        cargar();
      };
    });
    if (s.lista.some(p => Object.values(p.redes).some(e => e.estado === 'subiendo' || e.estado === 'pendiente'))) {
      reloj = setTimeout(() => {
        if (vivo) cargar();
      }, 5000);
    }
  };
  $('#f-publicar', d).onsubmit = async e => {
    e.preventDefault();
    const prog = modo() === 'programar';
    const cuando = $('#pub-fecha', d).value;
    if (prog && !cuando) return aviso('Elige la fecha y la hora', true);
    const b = $('#pub-enviar', d);
    b.disabled = true;
    try {
      await crearPublicacion({
        slug,
        redes: $$('[name="red"]:checked', d).map(x => x.value),
        titulo: $('#pub-titulo', d).value,
        texto: $('#pub-texto', d).value,
        etiquetas: $('#pub-etiquetas', d).value,
        cuando: prog ? new Date(cuando).toISOString() : null,
        vertical: $('#pub-vertical', d).checked,
      });
      aviso(prog ? `Programada para el ${fecha(new Date(cuando).getTime())}` : 'Publicando: el avance se ve abajo');
      cargar();
    } catch (err) {
      aviso(err.message, true);
    }
    b.disabled = false;
  };
  cargar();
  d.showModal();
}

export function pintarExportar(cont) {
  const ed = ctx.editor;
  const c = ed.clase;
  const fila = m => `<button class="prod-accion" id="b-${m === 'voz' ? 'vista' : m}">
    <span class="modo-ico">${ico(TRABAJOS[m].icono, 17)}</span><span><b>${TRABAJOS[m].nombre}</b><small>${TRABAJOS[m].desc}</small></span><span class="pildora">${TRABAJOS[m].dura}</span></button>`;
  cont.innerHTML = `
    <section class="ed2-sec">
      <button class="boton prim grande ancho" id="b-video">${ico('pelicula')}Crear video final · 1080p</button>
      <p class="ed2-ayuda">MP4 de 1920 × 1080 y la clase en un HTML que funciona sin internet. Los videos se crean en la PC del estudio, de uno en uno.</p>
    </section>
    <section class="ed2-sec">
      <h3>Antes del video final</h3>
      <div class="prod-acciones">${['voz', 'capturas', 'borrador', ...(ctx.estado.drive.conectado ? ['drive'] : [])].map(fila).join('')}</div>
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
        <div><dt>Láminas</dt><dd>${ed.laminas ? 'Imágenes' : ed.plantillas ? 'HTML animadas' : 'Código'}</dd></div>
        <div><dt>Nivel</dt><dd>${esc(c.nivel || '—')}</dd></div>
        <div><dt>Avatar</dt><dd>${esc(c.avatar || '—')}</dd></div>
        <div><dt>Voz</dt><dd id="ficha-voz"></dd></div>
        <div><dt>Google Drive</dt><dd id="ficha-drive"></dd></div>
      </dl>
    </section>`;
  $('#b-vista').onclick = () => hooks.lanzar('voz');
  $('#b-capturas').onclick = () => hooks.lanzar('capturas');
  $('#b-borrador').onclick = () => hooks.lanzar('borrador');
  if ($('#b-drive')) $('#b-drive').onclick = () => hooks.lanzar('drive');
  $('#b-video').onclick = () => hooks.lanzar('video');
  $('#b-publicar').onclick = () => abrirPublicar();
  fichaVoz();
  fichaDrive();
  pintarResultado();
  actualizarTrabajos();
}

export async function actualizarTrabajos() {
  const ed = ctx.editor;
  if (!ed || !$('.ed2')) return;
  if (document.hidden) return clearTimeout(ctx.sondeo);
  let lista;
  try {
    lista = await listarTrabajos();
  } catch {
    return programarSondeo(10000);
  }
  if (!ctx.editor || !$('.ed2')) return;
  programarSondeo(lista.some(t => t.estado === 'trabajando' || t.estado === 'en-cola') ? 2000 : 30000);
  const mios = lista.filter(t => t.slug === ed.slug).slice(0, 4);
  const otros = lista.filter(t => t.slug !== ed.slug && (t.estado === 'trabajando' || t.estado === 'en-cola')).length;
  const enCurso = mios.some(t => t.estado === 'trabajando' || t.estado === 'en-cola');
  const hf = mios.find(t => t.modo === 'hyperframes' && (t.estado === 'trabajando' || t.estado === 'en-cola'));
  if ($('#hf-avance')) $('#hf-avance').textContent = hf ? `${hf.mensaje}${hf.progreso ? `: ${hf.progreso}%` : ''}` : '';
  const vivo = mios.find(t => t.estado === 'trabajando' || t.estado === 'en-cola');
  const mini = $('#trabajo-mini');
  if (mini) {
    mini.hidden = !vivo;
    if (vivo) {
      mini.innerHTML = `<span class="anillo-carga"></span>${esc((TRABAJOS[vivo.modo] || { nombre: vivo.modo }).nombre)}${vivo.estado === 'en-cola' ? ': en cola' : vivo.progreso ? ` · ${vivo.progreso}%` : '…'}`;
    }
    mini.onclick = () => hooks.abrirPanel('exportar');
  }
  ed.trabajoVoz = mios.find(t => t.modo === 'voz' && (t.estado === 'trabajando' || t.estado === 'en-cola')) || null;
  hooks.pintarEstadoVoz();
  if ($('#trabajos')) {
    $('#trabajos').innerHTML =
      (otros && enCurso ? `<p class="nota-cola">${ico('reloj', 14)}Hay ${otros} trabajo(s) de otras clases antes que el tuyo.</p>` : '') +
      mios
        .map(t => {
          const info = TRABAJOS[t.modo] || { nombre: t.modo, icono: 'pelicula' };
          const seg = ((t.fin || Date.now()) - t.inicio) / 1000;
          const p = t.estado === 'listo' ? 100 : t.estado === 'en-cola' ? 0 : t.progreso;
          return `<div class="trabajo ${t.estado}">
      <div class="trabajo-cab">${ico(info.icono)}<b>${info.nombre}</b><span class="pildora ${t.estado}">${ESTADO_TRABAJO[t.estado] || t.estado}</span></div>
      <div class="progreso"><i style="width:${p}%"></i></div>
      <div class="trabajo-pie"><span>${t.estado === 'en-cola' ? 'Esperando turno' : esc(t.mensaje)}</span><span>${t.estado === 'trabajando' && t.progreso ? `${t.progreso}% · ` : ''}${mmss(seg)}</span></div>
      ${t.estado === 'error' ? `<details class="log"><summary>Ver detalle del error</summary><pre>${esc(t.log.join('\n'))}</pre></details>` : ''}
    </div>`;
        })
        .join('');
  }
  for (const t of mios) {
    const antes = ultimoEstado[t.id];
    const esVozEsperada = t.modo === 'voz' && ed.esperoVista && (!ed.ultimoTrabajoVozId || t.id === ed.ultimoTrabajoVozId);
    if (t.estado === 'listo' && ((antes && antes !== 'listo') || esVozEsperada)) {
      if (t.modo === 'voz') {
        ed.esperoVista = false;
        ed.ultimoTrabajoVozId = '';
        ed.mostrar = 'vista';
        await hooks.cargarVoz();
        if (ed.refrescarPlanHF) ed.refrescarPlanHF();
        const provNuevo = ((ed.voz && ed.voz.proveedor) || '').split(' (')[0];
        if (ed.voz && ed.voz.aviso) aviso(ed.voz.aviso, true);
        else aviso(`Voz lista${provNuevo ? ` (${provNuevo})` : ''}: dale play para oír la clase`);
      } else {
        if (t.modo === 'capturas') ed.mostrar = 'capturas';
        if (t.modo === 'video' || t.modo === 'borrador') ed.mostrar = t.modo;
        if (t.modo === 'drive') ed.mostrar = 'video';
        if (t.modo === 'hyperframes' && ed.pestana === 'imagenes') hooks.pintarPestana();
        aviso(`${(TRABAJOS[t.modo] || {}).nombre || t.modo}: listo`);
      }
      pintarResultado();
    }
    if (t.estado === 'error' && ((antes && antes !== 'error') || esVozEsperada)) {
      if (t.modo === 'voz') {
        ed.esperoVista = false;
        ed.ultimoTrabajoVozId = '';
      }
      const detalle = (t.mensaje && t.mensaje !== 'Falló: revisa el detalle') ? t.mensaje : 'falló. Mira el detalle en Exportar.';
      aviso(`${(TRABAJOS[t.modo] || {}).nombre || t.modo}: ${detalle}`, true);
    }
    ultimoEstado[t.id] = t.estado;
  }
}

export async function pintarResultado() {
  const ed = ctx.editor;
  const r = $('#resultado');
  if (!r || !ed) return;
  const slug = ed.slug;
  const arch = ed.archivos || [];
  const cam = arch.find(a => /^camara\./.test(a.nombre)) || arch.find(a => /^avatar\./.test(a.nombre));
  const urlVista = `/motor/plantilla.html?clase=${slug}&modo=vista${cam ? `&avatar=${encodeURIComponent(cam.nombre)}` : ''}${ctx.estado.logo ? '&logo=1' : ''}`;
  if (ed.mostrar === 'vista') {
    r.innerHTML = `<h4>Voz lista</h4><p class="ayuda">El reproductor del editor ya suena con la voz nueva.</p>
      <a class="boton ancho" href="${urlVista}" target="_blank" rel="noopener" style="margin-top:8px">${ico('play')}Abrir la vista previa en otra pestaña</a>`;
  } else if (ed.mostrar === 'capturas') {
    const imgs = await listarCapturasClase(slug);
    r.innerHTML = `<h4>Diapositivas (${imgs.length})</h4><div class="miniaturas">${imgs.slice(0, 4).map(u => `<img src="${u}" alt="" loading="lazy">`).join('')}</div>
      <button class="boton ancho" id="b-galeria">${ico('imagen')}Ver las ${imgs.length} capturas</button>`;
    $('#b-galeria').onclick = () => abrirGaleria(imgs);
  } else {
    const d = await obtenerClase(slug).catch(() => null);
    const res = d && d.resumen;
    if (ed.mostrar === 'borrador') {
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
    if (d) {
      ed.resumen = d.resumen;
      fichaDrive();
    }
  }
}
