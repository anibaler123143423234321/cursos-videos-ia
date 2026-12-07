import { $, $$, esc, mmss, hace, paginador, paginaValida, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { aviso, confirmar } from '../core/ui.js';
import { miniatura } from '../core/archivos.js';
import { listarClases, eliminarClase, eliminarVariasClases } from '../api/clases.api.js';

/**
 * Vista de listado, búsqueda, paginación y selección múltiple para eliminación.
 */
export async function vistaLista() {
  ctx.editor = null;
  await cargarHtml('clases', ctx.app);

  let clases = (await listarClases()).sort((a, b) => (b.editada || 0) - (a.editada || 0));
  if (!$('#lista')) return;

  let modoSeleccion = false;
  let paginaActual = 1;
  let estadoFiltro = 'todas';
  let ordenActual = 'recientes';
  const seleccionadas = new Set();
  const POR_PAGINA = 6;

  const durDe = c => c.duracion || (c.palabras || 0) / 2.4;

  const pintarCifras = () => {
    const total = clases.length;
    const conVideo = clases.filter(c => c.video).length;
    const conFotos = clases.filter(c => (c.conFotos || 0) > 0).length;
    const bloquesTot = clases.reduce((t, c) => t + (c.bloques || 0), 0);
    const minutos = clases.reduce((t, c) => t + durDe(c), 0);
    const pct = total ? Math.round((conVideo / total) * 100) : 0;

    if ($('#cnt-todas')) $('#cnt-todas').textContent = total;
    if ($('#cnt-video')) $('#cnt-video').textContent = conVideo;
    if ($('#cnt-borrador')) $('#cnt-borrador').textContent = total - conVideo;

    $('#cifras').innerHTML = `
      <div class="cifra cifra-total">
        <span class="ico-caja">${ico('clases', 20)}</span>
        <div class="cifra-body">
          <span class="cifra-lbl">${total === 1 ? 'Clase creada' : 'Clases creadas'}</span>
          <b>${total}</b>
          <small>${conFotos ? `${conFotos} con fotos reales` : `${bloquesTot} bloques en total`}</small>
        </div>
      </div>
      <div class="cifra cifra-video">
        <span class="ico-caja ico-lima">${ico('pelicula', 20)}</span>
        <div class="cifra-body">
          <span class="cifra-lbl">Videos finales listos</span>
          <div class="cifra-val-row"><b>${conVideo}</b><span class="cifra-pct">${pct}%</span></div>
          <div class="cifra-prog"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="cifra cifra-tiempo">
        <span class="ico-caja">${ico('reloj', 20)}</span>
        <div class="cifra-body">
          <span class="cifra-lbl">Contenido producido</span>
          <b>${mmss(minutos)}</b>
          <small>${bloquesTot} bloques · ≈ ${Math.max(0, Math.round(minutos / 60))} min de aula</small>
        </div>
      </div>`;
  };
  pintarCifras();

  const pintar = (filtro, pagina = 1) => {
    const f = filtro.trim().toLowerCase();
    const vis = clases
      .filter(c => {
        if (estadoFiltro === 'video' && !c.video) return false;
        if (estadoFiltro === 'borrador' && c.video) return false;
        return !f || `${c.tema} ${c.curso} ${c.nivel || ''}`.toLowerCase().includes(f);
      })
      .sort((a, b) => {
        if (ordenActual === 'titulo') return String(a.tema || '').localeCompare(String(b.tema || ''), 'es');
        if (ordenActual === 'duracion') return durDe(b) - durDe(a);
        return (b.editada || 0) - (a.editada || 0);
      });
    const actual = paginaValida(pagina, vis.length, POR_PAGINA);
    paginaActual = actual;
    const visiblesPagina = vis.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA);
    paginador($('#paginas-lista'), vis.length, POR_PAGINA, actual, n => {
      pintar(filtro, n);
      window.scrollTo(0, 0);
    });
    const enSeleccion = () => modoSeleccion || seleccionadas.size > 0;

    const actualizarBarra = () => {
      const btnModo = $('#b-seleccionar');
      if (btnModo) {
        btnModo.hidden = !clases.length;
        btnModo.setAttribute('aria-pressed', String(modoSeleccion));
        btnModo.classList.toggle('prim', modoSeleccion);
        $('span', btnModo).textContent = modoSeleccion ? 'Listo' : 'Seleccionar';
      }
      const activa = enSeleccion() && clases.length > 0;
      $('#lista').classList.toggle('en-seleccion', activa);
      const barra = $('#barra-seleccion');
      barra.classList.toggle('oculto', !activa);
      if (!activa) {
        barra.innerHTML = '';
        return;
      }
      const n = seleccionadas.size;
      const slugsPag = visiblesPagina.map(c => c.slug);
      const slugsVis = vis.map(c => c.slug);
      const todasPag = slugsPag.length > 0 && slugsPag.every(s => seleccionadas.has(s));
      const todasVis = slugsVis.length > 0 && slugsVis.every(s => seleccionadas.has(s));
      barra.innerHTML = `
        <div class="barra-sel-info">
          <b>${n ? `${n} ${n === 1 ? 'clase seleccionada' : 'clases seleccionadas'}` : 'Elige las clases que quieres eliminar'}</b>
        </div>
        <div class="acciones">
          ${slugsPag.length ? `<button type="button" class="boton chico" id="b-sel-pagina">${todasPag ? 'Quitar página' : `Seleccionar página (${slugsPag.length})`}</button>` : ''}
          ${slugsVis.length > slugsPag.length ? `<button type="button" class="boton chico" id="b-sel-todas">${todasVis ? 'Quitar todas' : `Todas (${slugsVis.length})`}</button>` : ''}
          <button type="button" class="boton chico peligro-lleno" id="b-borrar-sel" ${n ? '' : 'disabled'}>${ico('basura', 14)}Eliminar${n ? ` (${n})` : ''}</button>
          <button type="button" class="boton chico" id="b-cancelar-sel">Cancelar</button>
        </div>`;

      const bPag = $('#b-sel-pagina', barra);
      if (bPag) {
        bPag.onclick = () => {
          if (todasPag) slugsPag.forEach(s => seleccionadas.delete(s));
          else slugsPag.forEach(s => seleccionadas.add(s));
          pintar($('#buscar').value, paginaActual);
        };
      }
      const bTodas = $('#b-sel-todas', barra);
      if (bTodas) {
        bTodas.onclick = () => {
          if (todasVis) slugsVis.forEach(s => seleccionadas.delete(s));
          else slugsVis.forEach(s => seleccionadas.add(s));
          pintar($('#buscar').value, paginaActual);
        };
      }
      $('#b-cancelar-sel', barra).onclick = () => {
        seleccionadas.clear();
        modoSeleccion = false;
        pintar($('#buscar').value, paginaActual);
      };
      $('#b-borrar-sel', barra).onclick = async () => {
        const objetivos = clases.filter(c => seleccionadas.has(c.slug));
        if (!objetivos.length) return;
        const muestra = objetivos.slice(0, 5).map(c => `«${c.tema}»`).join(', ');
        const extra = objetivos.length > 5 ? ` y ${objetivos.length - 5} más` : '';
        const ok = await confirmar({
          titulo: objetivos.length === 1 ? `¿Eliminar «${objetivos[0].tema}» del disco?` : `¿Eliminar ${objetivos.length} clases del disco?`,
          texto: `${muestra}${extra}. Se borrarán permanentemente sus carpetas y videos generados. Esta acción no se puede deshacer.`,
          boton: objetivos.length === 1 ? 'Eliminar del disco' : `Eliminar ${objetivos.length} clases`,
          peligro: true,
        });
        if (!ok) return;
        const bDel = $('#b-borrar-sel', barra);
        bDel.disabled = true;
        bDel.textContent = 'Eliminando…';
        try {
          const { eliminadas = [], errores = [] } = await eliminarVariasClases(objetivos.map(c => c.slug), clases);
          const borradas = new Set(eliminadas);
          clases = clases.filter(x => !borradas.has(x.slug));
          borradas.forEach(s => seleccionadas.delete(s));
          if (!seleccionadas.size) modoSeleccion = false;
          pintarCifras();
          pintar($('#buscar').value, paginaActual);
          if (errores.length) aviso(`Se eliminaron ${eliminadas.length}; ${errores[0].error}`, true);
          else aviso(eliminadas.length === 1 ? 'Clase eliminada del disco' : `${eliminadas.length} clases eliminadas del disco`);
        } catch (err) {
          aviso(err.message || 'No se pudieron eliminar las clases', true);
          actualizarBarra();
        }
      };
    };

    if (!clases.length) {
      modoSeleccion = false;
      seleccionadas.clear();
      actualizarBarra();
      $('#lista').innerHTML = `<div class="vacio" style="grid-column:1/-1"><span class="icono-grande">${ico('pelicula', 26)}</span>
        <h3>Aún no hay clases</h3><p>Escribe un tema y la IA prepara el guion y las diapositivas. Después lo revisas y creas el video.</p>
        <a class="boton prim" href="#/nueva">${ico('mas')}Crear la primera clase</a></div>`;
      return;
    }

    $('#lista').innerHTML =
      visiblesPagina
        .map(c => {
          const dur = c.duracion ? mmss(c.duracion) : `≈ ${mmss(c.palabras / 2.4)}`;
          const marcada = seleccionadas.has(c.slug);
          const cursoTxt = [c.curso || 'Sin curso', c.nivel].filter(Boolean).join(' · ');
          return `<article class="clase-card ${marcada ? 'seleccionada' : ''}" data-slug="${c.slug}">
        <a class="cc-enlace" href="#/clase/${c.slug}" aria-label="Abrir ${esc(c.tema)}"></a>
        <label class="cc-sel" title="Seleccionar clase">
          <input type="checkbox" data-sel-clase="${c.slug}" ${marcada ? 'checked' : ''} aria-label="Seleccionar ${esc(c.tema)}">
          <span class="cc-sel-caja" aria-hidden="true">${ico('check', 14)}</span>
        </label>
        <div class="cc-thumb">
          ${miniatura({
            slug: c.slug,
            titulo: c.portada && c.portada.titulo ? c.portada.titulo : c.tema,
            kicker: c.portada ? c.portada.kicker : c.curso,
            banda: c.banda,
            avatar: c.avatar,
            avatarTipo: c.avatar_tipo,
            avatarFoto: c.avatar_foto,
            portadaImagen: c.portada ? c.portada.imagen : '',
            estilo: c.estilo,
          })}
          <span class="cc-dur-badge">${ico('reloj', 12)}${dur}</span>
        </div>
        <div class="cc-acciones">
          ${c.video ? `<a class="cc-descargar" href="/api/clases/${c.slug}/video" title="Descargar MP4" aria-label="Descargar MP4">${ico('descargar', 15)}</a>` : ''}
          <button type="button" class="cc-borrar" data-borrar-clase="${c.slug}" title="Eliminar clase del disco" aria-label="Eliminar ${esc(c.tema)}">${ico('basura', 15)}</button>
        </div>
        <div class="cc-cuerpo">
          <div class="cc-fila">
            <span class="estado ${c.video ? 'ok' : ''}"><i></i>${c.video ? 'Video listo' : 'En preparación'}</span>
            ${(c.conFotos || 0) > 0 ? `<span class="cc-tag-foto">${ico('imagen', 11)}${c.conFotos} foto${c.conFotos === 1 ? '' : 's'}</span>` : ''}
            ${c.html ? '<span class="cc-tag-html">HTML</span>' : ''}
          </div>
          <h3>${esc(c.tema)}</h3>
          <p class="cc-curso">${esc(cursoTxt)}</p>
          <div class="cc-datos">
            <span>${ico('capas', 13)}${c.bloques} bloques</span>
            ${c.editada ? `<span>${ico('lapiz', 13)}${hace(c.editada)}</span>` : ''}
            <span class="cc-abrir-hint">Abrir ${ico('flecha', 13)}</span>
          </div>
        </div></article>`;
        })
        .join('') || `<div class="nada"><p>${f ? `Ninguna clase coincide con «${esc(filtro)}».` : 'No hay clases en esta categoría.'}</p></div>`;
    actualizarBarra();

    const alternar = (slug, forzar) => {
      const marcar = forzar !== undefined ? forzar : !seleccionadas.has(slug);
      if (marcar) seleccionadas.add(slug);
      else seleccionadas.delete(slug);
      const card = $(`.clase-card[data-slug="${slug}"]`, $('#lista'));
      if (card) {
        card.classList.toggle('seleccionada', marcar);
        const chk = $(`[data-sel-clase="${slug}"]`, card);
        if (chk) chk.checked = marcar;
      }
      actualizarBarra();
    };
    $$('.cc-sel', $('#lista')).forEach(lbl => {
      lbl.onclick = e => e.stopPropagation();
    });
    $$('[data-sel-clase]', $('#lista')).forEach(chk => {
      chk.onchange = () => alternar(chk.dataset.selClase, chk.checked);
    });
    $$('.cc-enlace', $('#lista')).forEach(a => {
      a.onclick = e => {
        if (!enSeleccion()) return;
        e.preventDefault();
        const card = a.closest('.clase-card');
        if (card) alternar(card.dataset.slug);
      };
    });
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
          await eliminarClase(slug);
          clases = clases.filter(x => x.slug !== slug);
          seleccionadas.delete(slug);
          pintarCifras();
          pintar($('#buscar').value, actual);
          aviso('Clase eliminada del disco');
        } catch (err) {
          aviso(err.message || 'No se pudo eliminar la clase', true);
        }
      };
    });
  };

  $('#b-seleccionar').onclick = () => {
    modoSeleccion = !modoSeleccion;
    if (!modoSeleccion) seleccionadas.clear();
    pintar($('#buscar').value, paginaActual);
  };
  $$('#filtros-estado .filtro-pill').forEach(btn => {
    btn.onclick = () => {
      estadoFiltro = btn.dataset.filtro || 'todas';
      $$('#filtros-estado .filtro-pill').forEach(b => {
        const on = b === btn;
        b.classList.toggle('activo', on);
        b.setAttribute('aria-selected', String(on));
      });
      pintar($('#buscar').value, 1);
    };
  });
  const ordEl = $('#ordenar-clases');
  if (ordEl) {
    ordEl.onchange = () => {
      ordenActual = ordEl.value;
      pintar($('#buscar').value, 1);
    };
  }
  pintar('');
  $('#buscar').oninput = e => pintar(e.target.value, 1);
}
