import { $, $$, esc, mmss, dos, hace, paginador, paginaValida, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { aviso, confirmar } from '../core/ui.js';
import { miniatura } from '../core/archivos.js';
import { listarClases, eliminarClase, eliminarVariasClases } from '../api/clases.api.js';
import { listarProyectos, crearProyecto, eliminarProyecto } from '../api/proyectos.api.js';

/**
 * Vista principal: Proyectos de clases (agrupación automática de sesiones y videos)
 * + pestaña de Todas las sesiones con filtros, búsqueda y selección múltiple.
 */
export async function vistaLista() {
  ctx.editor = null;
  await cargarHtml('clases', ctx.app);

  let [proyectos, clases] = await Promise.all([listarProyectos(), listarClases()]);
  clases.sort((a, b) => (b.editada || 0) - (a.editada || 0));
  if (!$('#lista')) return;

  let modoVista = 'proyectos'; // 'proyectos' | 'sesiones'
  let modoSeleccion = false;
  let paginaActual = 1;
  let estadoFiltro = 'todas';
  let ordenActual = 'recientes';
  const seleccionadas = new Set();
  const POR_PAGINA = 6;

  const durDe = c => c.duracion || (c.palabras || 0) / 2.4;

  const recargarDatos = async () => {
    [proyectos, clases] = await Promise.all([listarProyectos(), listarClases()]);
    clases.sort((a, b) => (b.editada || 0) - (a.editada || 0));
  };

  const pintarCifras = () => {
    const totalProy = proyectos.length;
    const total = clases.length;
    const conVideo = clases.filter(c => c.video).length;
    const bloquesTot = clases.reduce((t, c) => t + (c.bloques || 0), 0);
    const minutos = clases.reduce((t, c) => t + durDe(c), 0);
    const pct = total ? Math.round((conVideo / total) * 100) : 0;

    if ($('#cnt-proyectos')) $('#cnt-proyectos').textContent = totalProy;
    if ($('#cnt-sesiones-tab')) $('#cnt-sesiones-tab').textContent = total;
    if ($('#cnt-todas')) $('#cnt-todas').textContent = total;
    if ($('#cnt-video')) $('#cnt-video').textContent = conVideo;
    if ($('#cnt-borrador')) $('#cnt-borrador').textContent = total - conVideo;

    $('#cifras').innerHTML = `
      <div class="cifra cifra-total">
        <span class="ico-caja">${ico('capas', 20)}</span>
        <div class="cifra-body">
          <span class="cifra-lbl">${totalProy === 1 ? 'Proyecto activo' : 'Proyectos activos'}</span>
          <b>${totalProy}</b>
          <small>${total} ${total === 1 ? 'sesión creada' : 'sesiones creadas'} en total</small>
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

  const abrirModalNuevoProyecto = () => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `
      <form id="f-nuevo-proy">
        <h3>Nuevo proyecto de clases</h3>
        <p class="ayuda" style="margin-bottom:14px">Agrupa aquí todas las sesiones y videos de un curso. También puedes crear directamente una clase nueva y su proyecto se creará solo.</p>
        <label for="np-nombre">Nombre del proyecto</label>
        <input type="text" id="np-nombre" name="nombre" required placeholder="Ej.: Curso GitHub Copilot IA">
        <label for="np-desc">Descripción <span class="ayuda">opcional</span></label>
        <textarea id="np-desc" name="descripcion" rows="2" placeholder="Ej.: 5 sesiones prácticas desde introducción hasta agentes"></textarea>
        <div class="campos2">
          <div>
            <label for="np-curso">Curso</label>
            <input type="text" id="np-curso" name="curso" placeholder="Ej.: Herramientas IA">
          </div>
          <div>
            <label for="np-nivel">Nivel</label>
            <select id="np-nivel" name="nivel">
              <option value="Básico">Básico</option>
              <option value="Intermedio">Intermedio</option>
              <option value="Avanzado">Avanzado</option>
            </select>
          </div>
        </div>
        <div class="modal-pie">
          <button type="button" class="boton" id="np-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="np-crear">${ico('mas', 14)}Crear proyecto</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#np-cancelar', d).onclick = () => d.close();
    $('#f-nuevo-proy', d).onsubmit = async e => {
      e.preventDefault();
      const b = $('#np-crear', d);
      b.disabled = true;
      try {
        const datos = Object.fromEntries(new FormData(e.target));
        const nuevo = await crearProyecto(datos);
        d.close();
        aviso(`Proyecto «${nuevo.nombre}» creado`);
        location.hash = `#/proyecto/${nuevo.id}`;
      } catch (err) {
        aviso(err.message || 'No se pudo crear el proyecto', true);
        b.disabled = false;
      }
    };
    d.showModal();
  };

  const pintarProyectos = filtro => {
    const zona = $('#zona-proyectos');
    const lista = $('#lista');
    const pags = $('#paginas-lista');
    const barra = $('#barra-seleccion');
    const btnSel = $('#b-seleccionar');
    if (btnSel) btnSel.classList.add('oculto');
    if (barra) {
      barra.classList.add('oculto');
      barra.innerHTML = '';
    }
    lista.classList.add('oculto');
    zona.classList.remove('oculto');
    pags.innerHTML = '';

    const f = filtro.trim().toLowerCase();
    const vis = proyectos
      .filter(p => {
        if (estadoFiltro === 'video' && (p.videosListos || 0) === 0) return false;
        if (estadoFiltro === 'borrador' && p.totalSesiones > 0 && p.videosListos === p.totalSesiones) return false;
        if (!f) return true;
        const temasSes = (p.sesiones || []).map(s => s.tema).join(' ');
        return `${p.nombre} ${p.curso || ''} ${p.nivel || ''} ${p.descripcion || ''} ${temasSes}`.toLowerCase().includes(f);
      })
      .sort((a, b) => {
        if (ordenActual === 'titulo') return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es');
        if (ordenActual === 'duracion') return (b.duracionTotal || 0) - (a.duracionTotal || 0);
        return (b.ultimaEdicion || 0) - (a.ultimaEdicion || 0);
      });

    if (!proyectos.length) {
      zona.innerHTML = `<div class="vacio" style="grid-column:1/-1"><span class="icono-grande">${ico('capas', 26)}</span>
        <h3>Aún no tienes proyectos ni sesiones</h3>
        <p>Crea tu primera clase y automáticamente se guardará como la Sesión 01 de un nuevo proyecto para ir acumulando todos los videos del curso.</p>
        <a class="boton prim" href="#/nueva">${ico('mas')}Crear la primera sesión</a></div>`;
      return;
    }

    zona.innerHTML =
      vis
        .map(p => {
          const sesiones = p.sesiones || [];
          const temario = p.temario || [];
          const esAnuncio = !!(
            p.esAnuncio ||
            p.tipo === 'anuncio' ||
            (p.nivel && /lanzamiento|anuncio/i.test(p.nivel)) ||
            /^anuncios?\b/i.test(p.nombre || '')
          );
          const sigPend = p.siguientePendiente;
          const hrefAbrir = esAnuncio && sesiones.length === 1 ? `#/clase/${encodeURIComponent(sesiones[0].slug)}` : `#/proyecto/${esc(p.id)}`;
          const hrefSig = esAnuncio
            ? '#/anuncio'
            : sigPend
              ? `#/nueva?proyecto=${encodeURIComponent(p.id)}&plan=${sigPend.numero}`
              : `#/nueva?proyecto=${encodeURIComponent(p.id)}`;
          const lblSig = esAnuncio ? 'Nuevo anuncio' : sigPend ? `Clase ${dos(sigPend.numero)}` : `Sesión ${dos(p.siguienteSesion)}`;
          const muestra = sesiones.slice(0, 3);
          const extra = sesiones.length - muestra.length;
          const pendMuestra = temario.filter(it => !it.claseSlug).slice(0, Math.max(0, 3 - muestra.length));
          const pendResto = Math.max(0, temario.filter(it => !it.claseSlug).length - pendMuestra.length);
          const metaSub = esAnuncio
            ? ['Video anuncio · Motion', p.curso && p.curso !== p.nombre ? p.curso : '', p.duracionTotal ? mmss(p.duracionTotal) : ''].filter(Boolean).join(' · ')
            : [p.curso && p.curso !== p.nombre ? p.curso : '', p.nivel, p.duracionTotal ? mmss(p.duracionTotal) : ''].filter(Boolean).join(' · ');
          const badgeArriba = esAnuncio
            ? p.totalSesiones === 1
              ? 'Video anuncio'
              : `${p.totalSesiones} anuncios`
            : p.planTotal
              ? `${p.planCompletadas}/${p.planTotal} clases`
              : `${p.totalSesiones} ${p.totalSesiones === 1 ? 'sesión' : 'sesiones'}`;
          return `
          <article class="proy-card ${esAnuncio ? 'es-anuncio' : ''}" data-proy-id="${esc(p.id)}">
            <a class="proy-card-thumb" href="${hrefAbrir}" aria-label="Abrir ${esAnuncio ? 'anuncio' : 'proyecto'} ${esc(p.nombre)}">
              ${
                p.portada
                  ? miniatura({
                      slug: p.portada.slug,
                      tipo: p.portada.tipo || (esAnuncio ? 'anuncio' : 'clase'),
                      items: p.portada.items || [],
                      titulo: p.portada.titulo,
                      kicker: p.portada.kicker,
                      banda: p.portada.banda,
                      avatar: p.portada.avatar,
                      avatarTipo: p.portada.avatar_tipo,
                      avatarFoto: p.portada.avatar_foto,
                      portadaImagen: p.portada.imagen,
                      estilo: p.portada.estilo,
                    })
                  : `<div class="proy-card-thumb-vacia">${ico(esAnuncio ? 'anuncio' : 'capas', 32)}</div>`
              }
              <span class="proy-ses-badge ${esAnuncio ? 'es-anuncio' : ''}">${esAnuncio ? ico('anuncio', 12) : '<i></i>'}${esc(badgeArriba)}</span>
              ${p.duracionTotal ? `<span class="cc-dur-badge">${ico('reloj', 12)}${mmss(p.duracionTotal)}</span>` : ''}
            </a>
            <div class="cc-acciones">
              <button type="button" class="cc-borrar" data-borrar-proy="${esc(p.id)}" title="Eliminar ${esAnuncio ? 'anuncio' : 'proyecto'}" aria-label="Eliminar ${esc(p.nombre)}">${ico('basura', 15)}</button>
            </div>
            <div class="proy-card-body">
              <div class="proy-card-cab">
                <div class="cc-fila">
                  <span class="estado ${p.videosListos > 0 ? 'ok' : ''}"><i></i>${p.videosListos}/${p.planTotal || p.totalSesiones} ${esAnuncio ? (p.totalSesiones === 1 ? 'anuncio listo' : 'anuncios listos') : 'videos listos'}</span>
                  ${p.ultimaEdicion ? `<span class="ayuda">${hace(p.ultimaEdicion)}</span>` : ''}
                </div>
                <h3><a href="${hrefAbrir}">${esc(p.nombre)}</a></h3>
                ${metaSub ? `<p class="proy-card-sub">${esc(metaSub)}</p>` : ''}
              </div>

              ${
                muestra.length || pendMuestra.length
                  ? `<ul class="proy-card-sesiones">
                      ${muestra
                        .map((s, idx) => {
                          const num = (s.proyecto && s.proyecto.sesion) || idx + 1;
                          const esAnS = s.tipo === 'anuncio' || esAnuncio;
                          return `<li><a href="#/clase/${esc(s.slug)}"><span class="s-num ${esAnS ? 'anuncio' : ''}">${esAnS ? 'ANUNCIO' : `S${dos(num)}`}</span><span class="s-tit">${esc(s.tema)}</span><i class="s-dot ${s.video ? 'ok' : ''}" title="${s.video ? 'Video listo' : 'En preparación'}"></i></a></li>`;
                        })
                        .join('')}
                      ${pendMuestra
                        .map(
                          it =>
                            `<li><a class="es-pend" href="#/nueva?proyecto=${encodeURIComponent(p.id)}&plan=${it.numero}"><span class="s-num pend">${dos(it.numero)}</span><span class="s-tit">${esc(it.titulo)}</span><span class="s-pend-lbl">Pendiente</span></a></li>`,
                        )
                        .join('')}
                    </ul>
                    ${extra + pendResto > 0 ? `<span class="proy-card-mas">+ ${extra + pendResto} ${extra + pendResto === 1 ? 'clase más en el temario' : 'clases más en el temario'}</span>` : ''}`
                  : '<p class="ayuda">Sin sesiones aún. Agrega la Sesión 01.</p>'
              }

              <div class="proy-card-pie">
                <a class="boton chico" href="${hrefAbrir}">${ico(esAnuncio ? 'play' : 'ojo', 14)}${esAnuncio ? (sesiones.length === 1 ? 'Abrir anuncio' : 'Ver anuncios') : 'Abrir proyecto'}</a>
                <a class="boton chico prim" href="${hrefSig}">${ico('mas', 14)}${esc(lblSig)}</a>
              </div>
            </div>
          </article>`;
        })
        .join('') || `<div class="nada"><p>${f ? `Ningún proyecto coincide con «${esc(filtro)}».` : 'No hay proyectos en esta categoría.'}</p></div>`;

    $$('[data-borrar-proy]', zona).forEach(btn => {
      btn.onclick = async e => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.borrarProy;
        const p = proyectos.find(x => x.id === id);
        if (!p) return;
        const nSes = (p.sesiones || []).length;
        const conSes = nSes > 0;
        const ok = await confirmar({
          titulo: `¿Eliminar el proyecto «${p.nombre}»?`,
          texto: conSes
            ? `Se eliminarán el proyecto y permanentemente sus ${nSes} sesión(es) y videos del disco. Esta acción no se puede deshacer.`
            : 'El proyecto está vacío y se borrará de la lista.',
          boton: conSes ? `Eliminar proyecto y ${nSes} sesión(es)` : 'Eliminar proyecto',
          peligro: true,
        });
        if (!ok) return;
        btn.disabled = true;
        try {
          await eliminarProyecto(p.id, { eliminarSesiones: conSes });
          await recargarDatos();
          pintarCifras();
          pintarProyectos($('#buscar').value);
          aviso('Proyecto eliminado');
        } catch (err) {
          btn.disabled = false;
          aviso(err.message || 'No se pudo eliminar el proyecto', true);
        }
      };
    });
  };

  const pintarSesiones = (filtro, pagina = 1) => {
    const zona = $('#zona-proyectos');
    const lista = $('#lista');
    const btnSel = $('#b-seleccionar');
    zona.classList.add('oculto');
    lista.classList.remove('oculto');
    if (btnSel) btnSel.classList.toggle('oculto', !clases.length);

    const f = filtro.trim().toLowerCase();
    const vis = clases
      .filter(c => {
        if (estadoFiltro === 'video' && !c.video) return false;
        if (estadoFiltro === 'borrador' && c.video) return false;
        const proyNom = (c.proyecto && c.proyecto.nombre) || '';
        return !f || `${c.tema} ${c.curso} ${c.nivel || ''} ${proyNom}`.toLowerCase().includes(f);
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
      pintarSesiones(filtro, n);
      window.scrollTo(0, 0);
    });
    const enSeleccion = () => modoSeleccion || seleccionadas.size > 0;

    const actualizarBarra = () => {
      if (btnSel) {
        btnSel.hidden = !clases.length;
        btnSel.setAttribute('aria-pressed', String(modoSeleccion));
        btnSel.classList.toggle('prim', modoSeleccion);
        $('span', btnSel).textContent = modoSeleccion ? 'Listo' : 'Seleccionar';
      }
      const activa = enSeleccion() && clases.length > 0;
      lista.classList.toggle('en-seleccion', activa);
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
          <b>${n ? `${n} ${n === 1 ? 'sesión seleccionada' : 'sesiones seleccionadas'}` : 'Elige las sesiones que quieres eliminar'}</b>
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
          pintarSesiones($('#buscar').value, paginaActual);
        };
      }
      const bTodas = $('#b-sel-todas', barra);
      if (bTodas) {
        bTodas.onclick = () => {
          if (todasVis) slugsVis.forEach(s => seleccionadas.delete(s));
          else slugsVis.forEach(s => seleccionadas.add(s));
          pintarSesiones($('#buscar').value, paginaActual);
        };
      }
      $('#b-cancelar-sel', barra).onclick = () => {
        seleccionadas.clear();
        modoSeleccion = false;
        pintarSesiones($('#buscar').value, paginaActual);
      };
      $('#b-borrar-sel', barra).onclick = async () => {
        const objetivos = clases.filter(c => seleccionadas.has(c.slug));
        if (!objetivos.length) return;
        const muestra = objetivos.slice(0, 5).map(c => `«${c.tema}»`).join(', ');
        const extra = objetivos.length > 5 ? ` y ${objetivos.length - 5} más` : '';
        const ok = await confirmar({
          titulo: objetivos.length === 1 ? `¿Eliminar «${objetivos[0].tema}» del disco?` : `¿Eliminar ${objetivos.length} sesiones del disco?`,
          texto: `${muestra}${extra}. Se borrarán permanentemente sus carpetas y videos generados. Esta acción no se puede deshacer.`,
          boton: objetivos.length === 1 ? 'Eliminar del disco' : `Eliminar ${objetivos.length} sesiones`,
          peligro: true,
        });
        if (!ok) return;
        const bDel = $('#b-borrar-sel', barra);
        bDel.disabled = true;
        bDel.textContent = 'Eliminando…';
        try {
          const { eliminadas = [], errores = [] } = await eliminarVariasClases(objetivos.map(c => c.slug), clases);
          const borradas = new Set(eliminadas);
          borradas.forEach(s => seleccionadas.delete(s));
          if (!seleccionadas.size) modoSeleccion = false;
          await recargarDatos();
          pintarCifras();
          pintarSesiones($('#buscar').value, paginaActual);
          if (errores.length) aviso(`Se eliminaron ${eliminadas.length}; ${errores[0].error}`, true);
          else aviso(eliminadas.length === 1 ? 'Sesión eliminada del disco' : `${eliminadas.length} sesiones eliminadas del disco`);
        } catch (err) {
          aviso(err.message || 'No se pudieron eliminar las sesiones', true);
          actualizarBarra();
        }
      };
    };

    if (!clases.length) {
      modoSeleccion = false;
      seleccionadas.clear();
      actualizarBarra();
      lista.innerHTML = `<div class="vacio" style="grid-column:1/-1"><span class="icono-grande">${ico('pelicula', 26)}</span>
        <h3>Aún no hay clases</h3><p>Escribe un tema y la IA prepara el guion y las diapositivas. Después lo revisas y creas el video.</p>
        <a class="boton prim" href="#/nueva">${ico('mas')}Crear la primera clase</a></div>`;
      return;
    }

    lista.innerHTML =
      visiblesPagina
        .map(c => {
          const dur = c.duracion ? mmss(c.duracion) : `≈ ${mmss(c.palabras / 2.4)}`;
          const marcada = seleccionadas.has(c.slug);
          const esAnuncioC = c.tipo === 'anuncio' || (c.nivel && /lanzamiento|anuncio/i.test(c.nivel)) || /^anuncios?$/i.test(c.modulo || '');
          const cursoTxt = esAnuncioC ? ['Video anuncio · Motion', c.curso || 'Centros Empresariales USS'].filter(Boolean).join(' · ') : [c.curso || 'Sin curso', c.nivel].filter(Boolean).join(' · ');
          const anuncioBadge = esAnuncioC
            ? `<span class="cc-anuncio-badge">${ico('anuncio', 11)}Video anuncio</span>`
            : '';
          const proyBadge = c.proyecto && c.proyecto.nombre
            ? `<span class="cc-proy-tag" title="Proyecto ${esc(c.proyecto.nombre)} · Sesión ${dos(c.proyecto.sesion || 1)}">S${dos(c.proyecto.sesion || 1)} · ${esc(c.proyecto.nombre)}</span>`
            : '';
          const badgesLinea = [anuncioBadge, proyBadge].filter(Boolean).join('');
          return `<article class="clase-card ${marcada ? 'seleccionada' : ''}" data-slug="${c.slug}">
        <a class="cc-enlace" href="#/clase/${c.slug}" aria-label="Abrir ${esc(c.tema)}"></a>
        <label class="cc-sel" title="Seleccionar clase">
          <input type="checkbox" data-sel-clase="${c.slug}" ${marcada ? 'checked' : ''} aria-label="Seleccionar ${esc(c.tema)}">
          <span class="cc-sel-caja" aria-hidden="true">${ico('check', 14)}</span>
        </label>
        <div class="cc-thumb">
          ${miniatura({
            slug: c.slug,
            tipo: esAnuncioC ? 'anuncio' : (c.tipo || 'clase'),
            items: c.portada && c.portada.items ? c.portada.items : [],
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
          ${badgesLinea}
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
      const card = $(`.clase-card[data-slug="${slug}"]`, lista);
      if (card) {
        card.classList.toggle('seleccionada', marcar);
        const chk = $(`[data-sel-clase="${slug}"]`, card);
        if (chk) chk.checked = marcar;
      }
      actualizarBarra();
    };
    $$('.cc-sel', lista).forEach(lbl => {
      lbl.onclick = e => e.stopPropagation();
    });
    $$('[data-sel-clase]', lista).forEach(chk => {
      chk.onchange = () => alternar(chk.dataset.selClase, chk.checked);
    });
    $$('.cc-enlace', lista).forEach(a => {
      a.onclick = e => {
        if (!enSeleccion()) return;
        e.preventDefault();
        const card = a.closest('.clase-card');
        if (card) alternar(card.dataset.slug);
      };
    });
    $$('[data-borrar-clase]', lista).forEach(btn => {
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
          seleccionadas.delete(slug);
          await recargarDatos();
          pintarCifras();
          pintarSesiones($('#buscar').value, actual);
          aviso('Clase eliminada del disco');
        } catch (err) {
          aviso(err.message || 'No se pudo eliminar la clase', true);
        }
      };
    });
  };

  const pintarActual = (pagina = 1) => {
    const q = $('#buscar').value || '';
    if (modoVista === 'proyectos') pintarProyectos(q);
    else pintarSesiones(q, pagina);
  };

  $$('[data-vista-modo]').forEach(btn => {
    btn.onclick = () => {
      modoVista = btn.dataset.vistaModo;
      $$('[data-vista-modo]').forEach(b => {
        const on = b === btn;
        b.classList.toggle('activo', on);
        b.setAttribute('aria-selected', String(on));
      });
      pintarActual(1);
    };
  });

  $('#b-nuevo-proyecto').onclick = abrirModalNuevoProyecto;

  $('#b-seleccionar').onclick = () => {
    modoSeleccion = !modoSeleccion;
    if (!modoSeleccion) seleccionadas.clear();
    pintarSesiones($('#buscar').value, paginaActual);
  };
  $$('#filtros-estado .filtro-pill').forEach(btn => {
    btn.onclick = () => {
      estadoFiltro = btn.dataset.filtro || 'todas';
      $$('#filtros-estado .filtro-pill').forEach(b => {
        const on = b === btn;
        b.classList.toggle('activo', on);
        b.setAttribute('aria-selected', String(on));
      });
      pintarActual(1);
    };
  });
  const ordEl = $('#ordenar-clases');
  if (ordEl) {
    ordEl.onchange = () => {
      ordenActual = ordEl.value;
      pintarActual(1);
    };
  }
  pintarCifras();
  pintarActual(1);
  $('#buscar').oninput = () => pintarActual(1);
}
