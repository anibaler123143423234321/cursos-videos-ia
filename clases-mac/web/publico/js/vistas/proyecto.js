import { $, $$, esc, mmss, dos, hace, titulo } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { VOCES } from '../core/constantes.js';
import { aviso, confirmar } from '../core/ui.js';
import { miniatura } from '../core/archivos.js';
import { listarClases, eliminarClase } from '../api/clases.api.js';
import {
  listarProyectos,
  obtenerProyecto,
  actualizarProyecto,
  eliminarProyecto,
  reordenarSesionesProyecto,
  agregarClaseAProyecto,
  generarTemarioProyecto,
  guardarTemarioProyecto,
} from '../api/proyectos.api.js';

/**
 * Vista de detalle de un Proyecto de clases:
 * muestra todas sus sesiones (S01, S02, S03...), permite crear la siguiente sesión heredando
 * estilo/avatar/voz/contexto IA, reordenar sesiones, mover clases o renombrar el proyecto.
 */
export async function vistaProyecto(id) {
  ctx.editor = null;
  ctx.app.innerHTML = '<div class="vista"><div class="esqueleto"></div></div>';

  let proyecto;
  try {
    proyecto = await obtenerProyecto(id);
  } catch (err) {
    aviso(err.message || 'No existe ese proyecto', true);
    location.hash = '#/';
    return;
  }

  const durDe = s => s.duracion || (s.palabras || 0) / 2.4;

  const abrirModalEditar = () => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `
      <form id="f-editar-proy">
        <h3>Editar proyecto</h3>
        <p class="ayuda" style="margin-bottom:14px">Las nuevas sesiones que agregues heredarán estos datos por defecto.</p>
        <label for="ep-nombre">Nombre del proyecto</label>
        <input type="text" id="ep-nombre" name="nombre" required value="${esc(proyecto.nombre)}">
        <label for="ep-desc">Descripción breve <span class="ayuda">opcional</span></label>
        <textarea id="ep-desc" name="descripcion" rows="2" placeholder="Ej.: Serie de 6 videos prácticos sobre herramientas de IA">${esc(proyecto.descripcion || '')}</textarea>
        <div class="campos2">
          <div>
            <label for="ep-curso">Curso</label>
            <input type="text" id="ep-curso" name="curso" value="${esc(proyecto.curso || '')}">
          </div>
          <div>
            <label for="ep-nivel">Nivel</label>
            <select id="ep-nivel" name="nivel">
              ${['Básico', 'Intermedio', 'Avanzado'].map(n => `<option value="${n}" ${(proyecto.nivel || 'Básico') === n ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="campos2">
          <div>
            <label for="ep-modulo">Módulo / carpeta Drive</label>
            <input type="text" id="ep-modulo" name="modulo" value="${esc(proyecto.modulo || '')}" placeholder="Ej.: Módulo 1">
          </div>
          <div>
            <label for="ep-avatar">Nombre del avatar</label>
            <input type="text" id="ep-avatar" name="avatar" value="${esc(proyecto.avatar || 'Docente USS')}">
          </div>
        </div>
        <div class="modal-pie">
          <button type="button" class="boton" id="ep-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="ep-guardar">${ico('check', 14)}Guardar cambios</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#ep-cancelar', d).onclick = () => d.close();
    $('#f-editar-proy', d).onsubmit = async e => {
      e.preventDefault();
      const b = $('#ep-guardar', d);
      b.disabled = true;
      try {
        const datos = Object.fromEntries(new FormData(e.target));
        proyecto = await actualizarProyecto(proyecto.id, datos);
        d.close();
        pintar();
        aviso('Proyecto actualizado');
      } catch (err) {
        aviso(err.message || 'No se pudo actualizar el proyecto', true);
        b.disabled = false;
      }
    };
    d.showModal();
  };

  const abrirModalAgregarExistente = async () => {
    let todas = [];
    try {
      todas = await listarClases();
    } catch (err) {
      return aviso(err.message || 'No se pudieron cargar las clases', true);
    }
    const candidatas = todas.filter(c => !(c.proyecto && c.proyecto.id === proyecto.id));
    if (!candidatas.length) {
      return aviso('Todas tus clases ya pertenecen a este proyecto');
    }
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `
      <form id="f-agregar-ex">
        <h3>Traer sesión existente</h3>
        <p class="ayuda" style="margin-bottom:12px">Mueve una clase que ya creaste a «${esc(proyecto.nombre)}» como Sesión ${dos(proyecto.siguienteSesion)}.</p>
        <label for="ae-clase">Elige la clase</label>
        <select id="ae-clase" name="slug">
          ${candidatas
            .map(c => `<option value="${esc(c.slug)}">${esc(c.tema)}${c.proyecto && c.proyecto.nombre ? ` (en: ${esc(c.proyecto.nombre)})` : ''}</option>`)
            .join('')}
        </select>
        <div class="modal-pie">
          <button type="button" class="boton" id="ae-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="ae-ok">${ico('mas', 14)}Mover a este proyecto</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#ae-cancelar', d).onclick = () => d.close();
    $('#f-agregar-ex', d).onsubmit = async e => {
      e.preventDefault();
      const b = $('#ae-ok', d);
      b.disabled = true;
      try {
        const slug = $('#ae-clase', d).value;
        proyecto = await agregarClaseAProyecto(proyecto.id, slug);
        d.close();
        pintar();
        aviso('Sesión movida a este proyecto');
      } catch (err) {
        aviso(err.message || 'No se pudo mover la clase', true);
        b.disabled = false;
      }
    };
    d.showModal();
  };

  const abrirModalMover = async sesion => {
    let proyectos = [];
    try {
      proyectos = (await listarProyectos()).filter(p => p.id !== proyecto.id);
    } catch (err) {
      return aviso(err.message || 'No se pudieron cargar los proyectos', true);
    }
    if (!proyectos.length) {
      return aviso('Crea otro proyecto primero para mover esta sesión');
    }
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `
      <form id="f-mover-ses">
        <h3>Mover «${esc(sesion.tema)}»</h3>
        <p class="ayuda" style="margin-bottom:12px">Elige a qué proyecto quieres mover esta sesión.</p>
        <label for="ms-proy">Proyecto destino</label>
        <select id="ms-proy" name="proy">
          ${proyectos.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)} (${p.totalSesiones} ${p.totalSesiones === 1 ? 'sesión' : 'sesiones'})</option>`).join('')}
        </select>
        <div class="modal-pie">
          <button type="button" class="boton" id="ms-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="ms-ok">${ico('flecha', 14)}Mover sesión</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#ms-cancelar', d).onclick = () => d.close();
    $('#f-mover-ses', d).onsubmit = async e => {
      e.preventDefault();
      const b = $('#ms-ok', d);
      b.disabled = true;
      try {
        await agregarClaseAProyecto($('#ms-proy', d).value, sesion.slug);
        proyecto = await obtenerProyecto(proyecto.id);
        d.close();
        pintar();
        aviso('Sesión movida al otro proyecto');
      } catch (err) {
        aviso(err.message || 'No se pudo mover la sesión', true);
        b.disabled = false;
      }
    };
    d.showModal();
  };

  const abrirModalAgregarTema = () => {
    const temActual = proyecto.temario || [];
    const modDef = temActual.length ? temActual[temActual.length - 1].modulo : `1.- Módulo principal`;
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `
      <form id="f-add-tema">
        <h3>Agregar clase al temario</h3>
        <p class="ayuda" style="margin-bottom:12px">Se guardará como pendiente dentro de «${esc(proyecto.nombre)}» lista para generar cuando quieras.</p>
        <label for="at-mod">Módulo</label>
        <input type="text" id="at-mod" name="modulo" value="${esc(modDef)}" placeholder="Ej.: 2.- Contexto y prompts">
        <label for="at-tit">Título de la clase</label>
        <input type="text" id="at-tit" name="titulo" required placeholder="Ej.: Cómo depurar errores silenciosos con Copilot">
        <label for="at-obj">Objetivo <span class="ayuda">opcional</span></label>
        <input type="text" id="at-obj" name="objetivo" placeholder="Al terminar, el estudiante podrá…">
        <div class="modal-pie">
          <button type="button" class="boton" id="at-cancelar">Cancelar</button>
          <button type="submit" class="boton prim" id="at-ok">${ico('mas', 14)}Agregar al temario</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#at-cancelar', d).onclick = () => d.close();
    $('#f-add-tema', d).onsubmit = async e => {
      e.preventDefault();
      const b = $('#at-ok', d);
      b.disabled = true;
      try {
        const datos = Object.fromEntries(new FormData(e.target));
        const modNum = parseInt(String(datos.modulo || ''), 10) || 1;
        const nuevoTem = [
          ...temActual,
          {
            numero: temActual.length + 1,
            moduloNum: modNum,
            modulo: String(datos.modulo || `${modNum}.- Módulo ${modNum}`).trim(),
            titulo: String(datos.titulo || '').trim(),
            objetivo: String(datos.objetivo || '').trim(),
            puntos: [],
            ejemplo: '',
            reto: '',
            claseSlug: '',
          },
        ];
        proyecto = await guardarTemarioProyecto(proyecto.id, nuevoTem);
        d.close();
        pintar();
        aviso('Tema agregado al temario del proyecto');
      } catch (err) {
        aviso(err.message || 'No se pudo agregar el tema', true);
        b.disabled = false;
      }
    };
    d.showModal();
  };

  const generarTemarioParaEsteProyecto = async btnEl => {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = '<span class="anillo-carga"></span>Generando temario…';
    }
    try {
      const r = await generarTemarioProyecto({
        proyectoId: proyecto.id,
        nombre: proyecto.nombre,
        nivel: proyecto.nivel || 'Básico',
        curso: proyecto.curso || proyecto.nombre,
        descripcion: proyecto.descripcion || '',
        cantidad: Math.max(8, (proyecto.temario || []).length || 8),
      });
      if (r.proyecto) proyecto = r.proyecto;
      else proyecto = await obtenerProyecto(proyecto.id);
      pintar();
      aviso(`Temario listo con ${(proyecto.temario || []).length} clases`);
    } catch (err) {
      aviso(err.message || 'No se pudo generar el temario', true);
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = `${ico('chispas', 14)}Generar temario IA (8+ clases)`;
      }
    }
  };

  const pintar = () => {
    titulo(proyecto.nombre);
    const sesiones = proyecto.sesiones || [];
    const temario = proyecto.temario || [];
    const porSlug = new Map(sesiones.map(s => [s.slug, s]));
    const slugsEnTemario = new Set(temario.map(t => t.claseSlug).filter(Boolean));
    const sesionesExtra = sesiones.filter(s => !slugsEnTemario.has(s.slug));
    const totalMeta = temario.length || sesiones.length;
    const pct = totalMeta ? Math.round((proyecto.videosListos / totalMeta) * 100) : 0;
    const vozNombre = VOCES[(proyecto.voz && proyecto.voz.proveedor) || 'auto'] || 'Automática';
    const esAnuncioProy = !!(
      proyecto.esAnuncio ||
      proyecto.tipo === 'anuncio' ||
      (proyecto.nivel && /lanzamiento|anuncio/i.test(proyecto.nivel)) ||
      /^anuncios?\b/i.test(proyecto.nombre || '')
    );
    const sigPend = proyecto.siguientePendiente;
    const hrefSiguiente = esAnuncioProy
      ? '#/anuncio'
      : sigPend
        ? `#/nueva?proyecto=${encodeURIComponent(proyecto.id)}&plan=${sigPend.numero}`
        : `#/nueva?proyecto=${encodeURIComponent(proyecto.id)}`;
    const lblSiguiente = esAnuncioProy ? 'Nuevo anuncio' : sigPend ? `Crear Clase ${dos(sigPend.numero)}` : `Nueva Sesión ${dos(proyecto.siguienteSesion)}`;

    // Agrupar temario por módulos
    const gruposMod = [];
    for (const it of temario) {
      let g = gruposMod.find(x => x.modulo === it.modulo);
      if (!g) {
        g = { modulo: it.modulo, items: [] };
        gruposMod.push(g);
      }
      g.items.push(it);
    }

    const renderFilaSesion = (s, idx, numMostrar, conReorden = true) => {
      const dur = s.duracion ? mmss(s.duracion) : `≈ ${mmss(durDe(s))}`;
      return `
        <article class="ses-fila" data-slug="${esc(s.slug)}">
          <div class="ses-orden">
            <span class="ses-num">${s.tipo === 'anuncio' || esAnuncioProy ? 'ANUNCIO' : `S${dos(numMostrar)}`}</span>
            ${
              conReorden
                ? `<div class="ses-flechas">
                    <button type="button" class="icono-boton" data-mover-dir="-1" data-idx="${idx}" title="Subir sesión" ${idx === 0 ? 'disabled' : ''}>${ico('arriba', 14)}</button>
                    <button type="button" class="icono-boton" data-mover-dir="1" data-idx="${idx}" title="Bajar sesión" ${idx === sesiones.length - 1 ? 'disabled' : ''}>${ico('abajo', 14)}</button>
                  </div>`
                : ''
            }
          </div>
          <a class="ses-thumb" href="#/clase/${esc(s.slug)}" aria-label="Abrir Sesión ${dos(numMostrar)}: ${esc(s.tema)}">
            ${miniatura({
              slug: s.slug,
              tipo: s.tipo === 'anuncio' || esAnuncioProy ? 'anuncio' : 'clase',
              items: s.portada && s.portada.items ? s.portada.items : [],
              titulo: s.portada && s.portada.titulo ? s.portada.titulo : s.tema,
              kicker: s.portada ? s.portada.kicker : `Sesión ${dos(numMostrar)}`,
              banda: s.banda,
              avatar: s.avatar,
              avatarTipo: s.avatar_tipo,
              avatarFoto: s.avatar_foto,
              portadaImagen: s.portada ? s.portada.imagen : '',
              estilo: s.estilo,
            })}
            <span class="cc-dur-badge">${ico('reloj', 12)}${dur}</span>
          </a>
          <div class="ses-info">
            <div class="cc-fila">
              <span class="estado ${s.video ? 'ok' : ''}"><i></i>${s.video ? 'Video listo' : 'En preparación'}</span>
              ${(s.conFotos || 0) > 0 ? `<span class="cc-tag-foto">${ico('imagen', 11)}${s.conFotos} foto${s.conFotos === 1 ? '' : 's'}</span>` : ''}
              ${s.html ? '<span class="cc-tag-html">HTML</span>' : ''}
              ${s.editada ? `<span class="ayuda">${hace(s.editada)}</span>` : ''}
            </div>
            <h3><a href="#/clase/${esc(s.slug)}">${esc(s.tema)}</a></h3>
            <div class="ses-datos">
              <span>${ico('capas', 13)}${s.bloques || 0} bloques</span>
              <span>${ico('texto', 13)}${s.palabras || 0} palabras</span>
              ${s.nivel ? `<span>${esc(s.nivel)}</span>` : ''}
            </div>
          </div>
          <div class="ses-acciones">
            <a class="boton chico prim" href="#/clase/${esc(s.slug)}">${ico('lapiz', 13)}Editar</a>
            ${s.video ? `<a class="boton chico" href="/api/clases/${esc(s.slug)}/video" title="Descargar MP4">${ico('descargar', 13)}MP4</a>` : ''}
            <button type="button" class="icono-boton" data-mover-proy="${esc(s.slug)}" title="Mover a otro proyecto">${ico('externo', 15)}</button>
            <button type="button" class="icono-boton peligro" data-borrar-ses="${esc(s.slug)}" title="Eliminar sesión">${ico('basura', 15)}</button>
          </div>
        </article>`;
    };

    ctx.app.innerHTML = `
      <div class="vista vista-proyecto">
        <header class="cabecera proy-cab">
          <div class="proy-cab-izq">
            <nav class="migas">
              <a href="#/">Proyectos y clases</a>
              ${ico('der', 14)}
              <span>${esc(proyecto.nombre)}</span>
            </nav>
            <div class="proy-tit-linea">
              <h1>${esc(proyecto.nombre)}</h1>
              <span class="pildora lima">${temario.length ? `${proyecto.planCompletadas}/${temario.length} clases creadas` : `${sesiones.length} ${sesiones.length === 1 ? 'sesión' : 'sesiones'}`}</span>
            </div>
            ${proyecto.descripcion ? `<p class="muted">${esc(proyecto.descripcion)}</p>` : ''}
            <div class="proy-meta-chips">
              ${proyecto.curso ? `<span class="proy-chip">${ico('capas', 13)}${esc(proyecto.curso)}</span>` : ''}
              ${proyecto.nivel ? `<span class="proy-chip">${esc(proyecto.nivel)}</span>` : ''}
              ${proyecto.estilo ? `<span class="proy-chip">${ico('paleta', 13)}Estilo ${esc(proyecto.estilo)}</span>` : ''}
              <span class="proy-chip">${ico('usuario', 13)}${esc(proyecto.avatar || 'Docente USS')}</span>
              <span class="proy-chip">${ico('ondas', 13)}${esc(vozNombre)}</span>
            </div>
          </div>
          <div class="acciones">
            <button type="button" class="boton chico" id="b-proy-editar">${ico('lapiz', 14)}Editar proyecto</button>
            <button type="button" class="boton chico" id="b-proy-traer">${ico('subir', 14)}Traer sesión existente</button>
            <a class="boton prim" href="${hrefSiguiente}">${ico('mas', 15)}${esc(lblSiguiente)}</a>
          </div>
        </header>

        <div class="cifras">
          <div class="cifra cifra-total">
            <span class="ico-caja">${ico('clases', 20)}</span>
            <div class="cifra-body">
              <span class="cifra-lbl">${temario.length ? 'Avance del temario' : 'Sesiones en el proyecto'}</span>
              <b>${temario.length ? `${proyecto.planCompletadas}/${temario.length}` : sesiones.length}</b>
              <small>${temario.length ? `${gruposMod.length} módulos · ${sesiones.length} creadas` : `${proyecto.bloquesTotales || 0} bloques en total`}</small>
            </div>
          </div>
          <div class="cifra cifra-video">
            <span class="ico-caja ico-lima">${ico('pelicula', 20)}</span>
            <div class="cifra-body">
              <span class="cifra-lbl">Videos finales listos</span>
              <div class="cifra-val-row"><b>${proyecto.videosListos || 0}</b><span class="cifra-pct">${pct}%</span></div>
              <div class="cifra-prog"><i style="width:${pct}%"></i></div>
            </div>
          </div>
          <div class="cifra cifra-tiempo">
            <span class="ico-caja">${ico('reloj', 20)}</span>
            <div class="cifra-body">
              <span class="cifra-lbl">Duración acumulada</span>
              <b>${mmss(proyecto.duracionTotal || 0)}</b>
              <small>${sigPend ? `Siguiente: Clase ${dos(sigPend.numero)}` : `Siguiente: Sesión ${dos(proyecto.siguienteSesion)}`}</small>
            </div>
          </div>
        </div>

        ${
          temario.length
            ? `<section class="proy-sesiones-sec">
                <div class="proy-sec-cab">
                  <div>
                    <h2>Temario del proyecto (${temario.length} clases)</h2>
                    <p class="ayuda">Genera los videos uno por uno cuando los necesites; cada clase hereda el estilo, avatar, voz y contexto de las anteriores.</p>
                  </div>
                  <div class="acciones">
                    <button type="button" class="boton chico" id="b-proy-add-tema">${ico('mas', 14)}Agregar tema</button>
                    <button type="button" class="boton chico" id="b-proy-gen-temario">${ico('chispas', 14)}Regenerar temario IA</button>
                    <button type="button" class="boton chico peligro" id="b-proy-borrar">${ico('basura', 14)}Eliminar proyecto</button>
                  </div>
                </div>
                <div class="proy-modulos-wrap">
                  ${gruposMod
                    .map(
                      g => `
                    <div class="proy-mod-bloque">
                      <div class="proy-mod-cab">
                        ${ico('capas', 15)}
                        <h3>${esc(g.modulo)}</h3>
                        <span class="pildora">${g.items.filter(x => x.claseSlug).length}/${g.items.length} creadas</span>
                      </div>
                      <div class="proy-sesiones-lista">
                        ${g.items
                          .map(it => {
                            const ses = it.claseSlug ? porSlug.get(it.claseSlug) : null;
                            if (ses) return renderFilaSesion(ses, sesiones.indexOf(ses), it.numero, false);
                            return `
                              <article class="ses-fila ses-pendiente">
                                <div class="ses-orden">
                                  <span class="ses-num pend">${dos(it.numero)}</span>
                                </div>
                                <div class="ses-pend-info">
                                  <div class="cc-fila">
                                    <span class="pildora">Pendiente por crear</span>
                                    ${it.ejemplo ? `<span class="ayuda">Ejemplo: ${esc(it.ejemplo)}</span>` : ''}
                                  </div>
                                  <h3>${esc(it.numero)}.- ${esc(it.titulo)}</h3>
                                  ${it.objetivo ? `<p class="ayuda">${esc(it.objetivo)}</p>` : ''}
                                  ${it.puntos && it.puntos.length ? `<div class="ses-pend-puntos">${it.puntos.map(pt => `<span>${esc(pt)}</span>`).join('')}</div>` : ''}
                                </div>
                                <div class="ses-acciones">
                                  <a class="boton chico prim" href="#/nueva?proyecto=${encodeURIComponent(proyecto.id)}&plan=${it.numero}">${ico('chispas', 13)}Crear video ${dos(it.numero)}</a>
                                  <button type="button" class="icono-boton peligro" data-del-plan-proy="${it.numero}" title="Quitar del temario">${ico('basura', 15)}</button>
                                </div>
                              </article>`;
                          })
                          .join('')}
                      </div>
                    </div>`,
                    )
                    .join('')}
                </div>
              </section>`
            : `<section class="proy-temario-cta">
                <div>
                  <h3>Planifica el temario completo del curso (mín. 8 clases)</h3>
                  <p class="ayuda">La IA divide «${esc(proyecto.nombre)}» en módulos y al menos 8 clases concretas para que vayas generando los videos uno por uno.</p>
                </div>
                <button type="button" class="boton prim" id="b-proy-gen-temario">${ico('chispas', 15)}Generar temario IA (8+ clases)</button>
              </section>`
        }

        ${
          !temario.length || sesionesExtra.length
            ? `<section class="proy-sesiones-sec" style="${temario.length ? 'margin-top:22px' : ''}">
                <div class="proy-sec-cab">
                  <div>
                    <h2>${temario.length ? 'Otras sesiones en este proyecto' : 'Sesiones del proyecto'}</h2>
                    <p class="ayuda">Cada nueva sesión hereda el estilo, avatar y voz de este proyecto y conoce las sesiones anteriores para no repetir contenido.</p>
                  </div>
                  ${temario.length ? '' : `<button type="button" class="boton chico peligro" id="b-proy-borrar">${ico('basura', 14)}Eliminar proyecto</button>`}
                </div>

                <div class="proy-sesiones-lista" id="proy-sesiones-lista">
                  ${
                    (temario.length ? sesionesExtra : sesiones).length
                      ? (temario.length ? sesionesExtra : sesiones)
                          .map((s, idx) => renderFilaSesion(s, idx, (s.proyecto && s.proyecto.sesion) || idx + 1, !temario.length))
                          .join('')
                      : `<div class="vacio">
                          <span class="icono-grande">${ico('pelicula', 26)}</span>
                          <h3>Este proyecto aún no tiene sesiones</h3>
                          <p>Crea la Sesión 01 o genera el temario arriba para planificar 8 o más videos dentro de este proyecto.</p>
                          <a class="boton prim" href="#/nueva?proyecto=${encodeURIComponent(proyecto.id)}">${ico('mas', 15)}Crear Sesión 01</a>
                        </div>`
                  }
                </div>
              </section>`
            : ''
        }
      </div>
    `;

    $('#b-proy-editar').onclick = abrirModalEditar;
    $('#b-proy-traer').onclick = abrirModalAgregarExistente;
    const bAddTema = $('#b-proy-add-tema');
    if (bAddTema) bAddTema.onclick = abrirModalAgregarTema;
    const bGenTem = $('#b-proy-gen-temario');
    if (bGenTem) bGenTem.onclick = () => generarTemarioParaEsteProyecto(bGenTem);
    $$('[data-del-plan-proy]').forEach(btn => {
      btn.onclick = async () => {
        const num = +btn.dataset.delPlanProy;
        const nuevoTem = (proyecto.temario || []).filter(x => x.numero !== num);
        try {
          proyecto = await guardarTemarioProyecto(proyecto.id, nuevoTem);
          pintar();
          aviso('Tema quitado del temario');
        } catch (err) {
          aviso(err.message || 'No se pudo quitar el tema', true);
        }
      };
    });

    const bBorrarProy = $('#b-proy-borrar');
    if (bBorrarProy) bBorrarProy.onclick = async () => {
      const conSes = sesiones.length > 0;
      const ok = await confirmar({
        titulo: `¿Eliminar el proyecto «${proyecto.nombre}»?`,
        texto: conSes
          ? `Se eliminarán el proyecto y permanentemente sus ${sesiones.length} sesión(es) y videos del disco. Esta acción no se puede deshacer.`
          : 'El proyecto está vacío y se borrará de la lista.',
        boton: conSes ? `Eliminar proyecto y ${sesiones.length} sesión(es)` : 'Eliminar proyecto',
        peligro: true,
      });
      if (!ok) return;
      try {
        await eliminarProyecto(proyecto.id, { eliminarSesiones: conSes });
        aviso('Proyecto eliminado');
        location.hash = '#/';
      } catch (err) {
        aviso(err.message || 'No se pudo eliminar el proyecto', true);
      }
    };

    $$('[data-mover-dir]').forEach(btn => {
      btn.onclick = async () => {
        const idx = +btn.dataset.idx;
        const dir = +btn.dataset.moverDir;
        const nuevoIdx = idx + dir;
        if (nuevoIdx < 0 || nuevoIdx >= sesiones.length) return;
        const slugs = sesiones.map(s => s.slug);
        [slugs[idx], slugs[nuevoIdx]] = [slugs[nuevoIdx], slugs[idx]];
        try {
          proyecto = await reordenarSesionesProyecto(proyecto.id, slugs);
          pintar();
          aviso('Orden de sesiones actualizado');
        } catch (err) {
          aviso(err.message || 'No se pudo reordenar', true);
        }
      };
    });

    $$('[data-mover-proy]').forEach(btn => {
      btn.onclick = () => {
        const s = sesiones.find(x => x.slug === btn.dataset.moverProy);
        if (s) abrirModalMover(s);
      };
    });

    $$('[data-borrar-ses]').forEach(btn => {
      btn.onclick = async () => {
        const s = sesiones.find(x => x.slug === btn.dataset.borrarSes);
        if (!s) return;
        const ok = await confirmar({
          titulo: `¿Eliminar «${s.tema}» del disco?`,
          texto: 'Se borrarán permanentemente esta sesión y sus videos generados.',
          boton: 'Eliminar sesión',
          peligro: true,
        });
        if (!ok) return;
        try {
          await eliminarClase(s.slug);
          proyecto = await obtenerProyecto(proyecto.id);
          pintar();
          aviso('Sesión eliminada');
        } catch (err) {
          aviso(err.message || 'No se pudo eliminar la sesión', true);
        }
      };
    });
  };

  pintar();
}
