import { $, esc, mmss, dos, palabras, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { OBJETIVO_PALABRAS } from '../core/constantes.js';
import { aviso } from '../core/ui.js';
import { enlazarDictado, detenerDictado } from '../core/dictado.js';
import { aLaminas } from '../core/archivos.js';
import { crearClase, crearClaseStream } from '../api/clases.api.js';
import { listarProyectos, generarTemarioProyecto } from '../api/proyectos.api.js';
import { crearInspectorCreacion } from '../componentes/inspector-creacion.js';

/**
 * Vista asistente para crear una nueva clase (con dictado Google, IA o láminas PDF/imagen).
 * Si es primera sesión crea automáticamente un proyecto (con opción de temario >= 8 clases);
 * al continuar genera SOLO el video seleccionado y guarda las demás clases pendientes en el proyecto.
 */
export async function vistaNueva({ proyectoId = '', planNum = 0 } = {}) {
  ctx.editor = null;
  await cargarHtml('nueva-clase', ctx.app);
  const f = $('#f-nueva');
  if (!f) return;

  let proyectos = [];
  try {
    proyectos = await listarProyectos();
  } catch {
    proyectos = [];
  }
  const proyectoPorId = id => proyectos.find(p => p.id === id) || null;
  let proyectoAplicadoId = '';
  let temarioPropuesto = []; // temario IA generado para un proyecto nuevo (mín. 8 clases)
  let descripcionPropuesta = '';
  let telemetriaTemario = null;
  let planSeleccionado = Number(planNum) || 0;

  let laminas = [];
  const conImagenes = () => f.laminas.value === 'imagen';
  const parrafos = t => String(t || '').split(/\n\s*\n/).filter(x => x.trim()).length;

  const NOMBRES_PASO = { 1: 'Láminas', 2: 'Guion', 3: 'La clase', 4: 'Texto' };
  let paso = 1;
  const visibles = () => [1, 2, 3, ...($('#p-guion').classList.contains('oculto') ? [] : [4])];
  const irPaso = n => {
    const lista = visibles();
    paso = lista.includes(n) ? n : lista[lista.length - 1];
    const esUltimo = paso === lista[lista.length - 1];
    f.querySelectorAll('[data-paso]').forEach(x => x.classList.toggle('fuera-de-paso', +x.dataset.paso !== paso));
    $('#pasos-nueva').innerHTML = lista
      .map(
        k =>
          `<li><button type="button" class="${k === paso ? 'activo' : ''}" data-paso-ir="${k}" ${k === paso ? 'aria-current="step"' : ''}><b>${k}</b>${NOMBRES_PASO[k]}</button></li>`,
      )
      .join('');
    $('#pasos-nueva')
      .querySelectorAll('[data-paso-ir]')
      .forEach(b => {
        b.onclick = () => {
          if (+b.dataset.pasoIr < paso || pasoListo()) irPaso(+b.dataset.pasoIr);
        };
      });
    $('#paso-atras').classList.toggle('oculto', paso === lista[0]);
    $('#paso-sigue').classList.toggle('oculto', esUltimo);
    const lateral = $('.nueva-lado', f);
    if (lateral) lateral.classList.toggle('oculto', !esUltimo);
    f.classList.toggle('sin-resumen', !esUltimo);
  };

  const pasoListo = () => {
    const img = conImagenes();
    if (paso === 1 && img && !laminas.length) {
      aviso('Sube tus láminas (PNG, JPG o PDF)', true);
      return false;
    }
    if (paso === 3 && (!img || f.modo.value === 'manual') && !f.tema.value.trim()) {
      const modoProy = (f.proyecto_modo && f.proyecto_modo.value) || 'nuevo';
      const nomProy = f.proyecto_nombre ? f.proyecto_nombre.value.trim() : '';
      if (!img && f.modo.value !== 'manual' && modoProy !== 'existente' && nomProy && !temarioPropuesto.length) {
        lanzarGenerarTemario();
        return false;
      }
      aviso('Escribe el tema de la clase o pulsa «Proponer temario con IA»', true);
      $('#n-tema').focus();
      return false;
    }
    return true;
  };
  $('#paso-sigue').onclick = () => {
    if (pasoListo()) irPaso(paso + 1);
  };
  $('#paso-atras').onclick = () => irPaso(paso - 1);
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      if (e.target.id === 'n-proy-nom' && !temarioPropuesto.length) {
        lanzarGenerarTemario();
        return;
      }
      $('#paso-sigue').click();
    }
  });

  const pintarModos = () => {
    const img = conImagenes();
    const antes = f.modo ? f.modo.value : '';
    const ia = ctx.estado.ia;
    const lista = img
      ? [
          ['manual', 'texto', 'Escribo la voz', 'Un párrafo por lámina, en el mismo orden.', 'Gratis', true],
          [
            'gratis',
            'chispas',
            'IA gratis lee las láminas',
            ia.vision ? `Mira cada lámina y escribe la voz (${ia.modeloVision}).` : 'Configura «IA que lee láminas» en Ajustes.',
            'Gratis',
            ia.vision,
          ],
          [
            'claude',
            'rayo',
            'Claude lee las láminas',
            ia.claude ? 'La mejor redacción. Unos centavos por clase.' : 'Necesita una API key de Claude.',
            'De pago',
            ia.claude,
          ],
        ]
      : [
          ['manual', 'texto', 'Pego mi guion', 'Escribes o pegas el texto y eliges las diapositivas.', 'Gratis', true],
          [
            'gratis',
            'chispas',
            'IA gratis',
            ia.gratis ? 'Un modelo abierto escribe guion y diapositivas.' : 'Necesita una API key gratuita.',
            'Gratis',
            ia.gratis,
          ],
          [
            'claude',
            'rayo',
            'Claude',
            ia.claude ? 'La mejor calidad de redacción y exactitud.' : 'Necesita una API key de Claude.',
            'De pago',
            ia.claude,
          ],
        ];
    const disponible = v => (lista.find(x => x[0] === v) || [])[5];
    const elegido = disponible(antes) ? antes : disponible('gratis') ? 'gratis' : 'manual';
    $('#modos').innerHTML = lista
      .map(
        ([v, i, t, d, insignia, ok]) => `
      <label class="modo ${ok ? '' : 'apagado'}">
        <input type="radio" name="modo" value="${v}" ${v === elegido ? 'checked' : ''} ${ok ? '' : 'disabled'}>
        <span class="modo-cab"><span class="modo-ico">${ico(i, 18)}</span><span class="pildora ${insignia === 'Gratis' ? 'lima' : ''}">${insignia}</span></span>
        <span><b>${t}</b><small>${d}</small></span>
        ${ok ? '' : '<a href="#/ajustes">Configurar en Ajustes →</a>'}
      </label>`,
      )
      .join('');
  };

  const pintarLaminas = () => {
    $('#laminas-rejilla').innerHTML = laminas
      .map((l, i) => `<figure><img src="${l.url}" alt=""><figcaption><b>${dos(i + 1)}</b>${esc(l.nombre)}</figcaption></figure>`)
      .join('');
    $('#laminas-estado').textContent = laminas.length
      ? `${laminas.length} lámina${laminas.length === 1 ? '' : 's'} · cada una será un bloque del video`
      : 'Aún no subes láminas.';
    $('#b-quitar-laminas').classList.toggle('oculto', !laminas.length);
    actualizar();
  };

  const agregarLaminas = async archivos => {
    if (!archivos || !archivos.length) return;
    const caja = $('#laminas-estado');
    try {
      const nuevas = await aLaminas(archivos, txt => {
        caja.textContent = `Preparando ${txt}…`;
      });
      if (!nuevas.length) {
        aviso('Sube imágenes PNG o JPG, o un PDF', true);
        return pintarLaminas();
      }
      laminas = [...laminas, ...nuevas].slice(0, 40);
      if (laminas.length === 40) aviso('Máximo 40 láminas por clase');
    } catch (e) {
      aviso(`No pude leer el archivo: ${e.message}`, true);
    }
    pintarLaminas();
  };
  $('#up-laminas').onchange = e => {
    agregarLaminas(e.target.files);
    e.target.value = '';
  };
  const zona = $('#soltar-laminas');
  zona.ondragover = e => {
    e.preventDefault();
    zona.classList.add('encima');
  };
  zona.ondragleave = () => zona.classList.remove('encima');
  zona.ondrop = e => {
    e.preventDefault();
    zona.classList.remove('encima');
    agregarLaminas(e.dataTransfer.files);
  };
  $('#b-quitar-laminas').onclick = () => {
    laminas = [];
    pintarLaminas();
  };

  const lado = () => {
    $('#lado-nueva').innerHTML = `<h3>Resumen</h3>
      <dl class="resumen-lista">
        <div><dt>Proyecto</dt><dd id="r-proyecto"></dd></div>
        <div><dt>Tema</dt><dd id="r-tema"></dd></div>
        <div><dt>Láminas</dt><dd id="r-laminas"></dd></div>
        <div><dt>Guion</dt><dd id="r-modo"></dd></div>
        <div><dt id="r-dur-t">Duración</dt><dd id="r-dur"></dd></div>
        <div><dt>Tiempo de creación</dt><dd id="r-tiempo"></dd></div>
      </dl>
      <button class="boton prim ancho grande" id="b-crear"></button>
      <div class="nota-lima">${ico('info')}<span id="r-nota"></span></div>`;
  };

  const aplicarItemPlanAFormulario = item => {
    if (!item) return;
    planSeleccionado = Number(item.numero) || 1;
    if (item.titulo && f.tema) f.tema.value = item.titulo;
    if (item.modulo && f.modulo) f.modulo.value = item.modulo;
    if (item.objetivo && f.objetivo) f.objetivo.value = item.objetivo;
    if (Array.isArray(item.puntos) && item.puntos.length && f.puntos) f.puntos.value = item.puntos.join('\n');
    if (item.ejemplo && f.ejemplo) f.ejemplo.value = item.ejemplo;
    if (item.reto && f.reto) f.reto.value = item.reto;
    actualizar();
  };

  const pintarTemarioPropuesto = () => {
    const cont = $('#zona-temario-propuesto');
    if (!cont) return;
    if (!temarioPropuesto.length) {
      cont.classList.add('oculto');
      cont.innerHTML = '';
      return;
    }
    cont.classList.remove('oculto');
    if (!temarioPropuesto.some(x => x.numero === planSeleccionado)) {
      planSeleccionado = temarioPropuesto[0].numero;
    }

    // Agrupar por módulo manteniendo orden
    const grupos = [];
    for (const it of temarioPropuesto) {
      let g = grupos.find(x => x.modulo === it.modulo);
      if (!g) {
        g = { modulo: it.modulo, items: [] };
        grupos.push(g);
      }
      g.items.push(it);
    }

    const metaIA = telemetriaTemario && telemetriaTemario.modelo
      ? `${telemetriaTemario.proveedor || 'IA'} · ${telemetriaTemario.modelo}${telemetriaTemario.duracionMs ? ` · ${(telemetriaTemario.duracionMs / 1000).toFixed(1)}s` : ''}`
      : 'Temario con IA';

    cont.innerHTML = `
      <div class="temario-prop-cab">
        <div>
          <strong>Temario del proyecto (${temarioPropuesto.length} clases en ${grupos.length} módulos)</strong>
          <small class="ayuda">${esc(metaIA)} · Al pulsar Siguiente se generará <b>solo el video marcado</b>; el resto queda guardado en el proyecto.</small>
        </div>
        <div class="acciones">
          <button type="button" class="boton chico" id="b-temario-agregar">${ico('mas', 13)}Agregar tema</button>
          <button type="button" class="boton chico" id="b-temario-regen">${ico('recargar', 13)}Regenerar</button>
        </div>
      </div>
      <div class="temario-modulos">
        ${grupos
          .map(
            g => `
          <div class="temario-mod">
            <div class="temario-mod-tit">${ico('capas', 14)}<span>${esc(g.modulo)}</span></div>
            <ol class="temario-lista">
              ${g.items
                .map(it => {
                  const sel = it.numero === planSeleccionado;
                  return `
                <li class="temario-item ${sel ? 'activo' : ''}" data-plan-num="${it.numero}">
                  <button type="button" class="temario-sel-btn" data-sel-plan="${it.numero}" title="Elegir esta clase para generar primero">
                    <span class="temario-num">${dos(it.numero)}</span>
                  </button>
                  <div class="temario-item-body">
                    <div class="temario-item-fila">
                      <input type="text" class="temario-inp" data-edit-plan="${it.numero}" value="${esc(it.titulo)}" aria-label="Título de clase ${it.numero}">
                      ${sel ? '<span class="pildora lima">Video a generar ahora</span>' : '<span class="pildora">Pendiente en proyecto</span>'}
                      ${temarioPropuesto.length > 1 ? `<button type="button" class="icono-boton peligro" data-del-plan="${it.numero}" title="Quitar tema">${ico('x', 14)}</button>` : ''}
                    </div>
                    ${it.objetivo ? `<small class="temario-obj">${esc(it.objetivo)}</small>` : ''}
                  </div>
                </li>`;
                })
                .join('')}
            </ol>
          </div>`,
          )
          .join('')}
      </div>`;

    cont.querySelectorAll('[data-sel-plan]').forEach(b => {
      b.onclick = () => {
        const it = temarioPropuesto.find(x => x.numero === +b.dataset.selPlan);
        if (it) {
          aplicarItemPlanAFormulario(it);
          pintarTemarioPropuesto();
        }
      };
    });
    cont.querySelectorAll('[data-edit-plan]').forEach(inp => {
      inp.oninput = () => {
        const it = temarioPropuesto.find(x => x.numero === +inp.dataset.editPlan);
        if (!it) return;
        it.titulo = inp.value;
        if (it.numero === planSeleccionado && f.tema) {
          f.tema.value = inp.value;
          resumen();
        }
      };
    });
    cont.querySelectorAll('[data-del-plan]').forEach(btn => {
      btn.onclick = () => {
        const num = +btn.dataset.delPlan;
        temarioPropuesto = temarioPropuesto
          .filter(x => x.numero !== num)
          .map((x, idx) => ({ ...x, numero: idx + 1 }));
        if (planSeleccionado === num && temarioPropuesto[0]) {
          aplicarItemPlanAFormulario(temarioPropuesto[0]);
        }
        pintarTemarioPropuesto();
      };
    });
    const bAgr = $('#b-temario-agregar', cont);
    if (bAgr) {
      bAgr.onclick = () => {
        const ult = temarioPropuesto[temarioPropuesto.length - 1];
        const nuevo = {
          numero: temarioPropuesto.length + 1,
          moduloNum: ult ? ult.moduloNum : 1,
          modulo: ult ? ult.modulo : '1.- Módulo principal',
          titulo: `Nueva clase práctica ${temarioPropuesto.length + 1}`,
          objetivo: '',
          puntos: [],
          ejemplo: '',
          reto: '',
          claseSlug: '',
        };
        temarioPropuesto.push(nuevo);
        pintarTemarioPropuesto();
      };
    }
    const bReg = $('#b-temario-regen', cont);
    if (bReg) bReg.onclick = () => lanzarGenerarTemario();
  };

  const lanzarGenerarTemario = async () => {
    const nombreProy = (f.proyecto_nombre && f.proyecto_nombre.value.trim()) || (f.tema && f.tema.value.trim()) || (f.curso && f.curso.value.trim());
    if (!nombreProy) {
      aviso('Escribe primero el nombre del proyecto (ej.: GitHub Copilot IA)', true);
      $('#n-proy-nom')?.focus();
      return;
    }
    if (f.proyecto_nombre && !f.proyecto_nombre.value.trim()) f.proyecto_nombre.value = nombreProy;
    const btn = $('#b-gen-temario');
    const cant = Math.max(8, Number($('#n-temario-cant')?.value || 8));
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="anillo-carga"></span><span>Diseñando ${cant} clases…</span>`;
    }
    try {
      const res = await generarTemarioProyecto({
        nombre: nombreProy,
        nivel: (f.nivel && f.nivel.value) || 'Básico',
        curso: (f.curso && f.curso.value.trim()) || nombreProy,
        cantidad: cant,
        modo: (f.modo && f.modo.value === 'claude') ? 'claude' : 'gratis',
      });
      temarioPropuesto = Array.isArray(res.temario) ? res.temario : [];
      descripcionPropuesta = res.descripcion || '';
      telemetriaTemario = res.telemetria || null;
      if (f.curso && !f.curso.value.trim()) f.curso.value = nombreProy;
      if (temarioPropuesto[0]) {
        aplicarItemPlanAFormulario(temarioPropuesto[0]);
      }
      pintarTemarioPropuesto();
      aviso(`Temario listo con ${temarioPropuesto.length} clases · Video 1 seleccionado`);
    } catch (err) {
      aviso(err.message || 'No se pudo generar el temario', true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `${ico('chispas', 14)}<span>Proponer temario con IA</span>`;
      }
    }
  };

  const sincronizarUIProyecto = ({ heredar = false } = {}) => {
    const modoProy = (f.proyecto_modo && f.proyecto_modo.value) || 'nuevo';
    const sel = $('#n-proy-id');
    const lblEx = $('#lbl-proy-existente');
    if (lblEx) {
      const inpEx = lblEx.querySelector('input');
      if (inpEx) inpEx.disabled = !proyectos.length;
      lblEx.style.opacity = proyectos.length ? '' : '.5';
    }
    const esExistente = modoProy === 'existente' && proyectos.length > 0;
    $('#zona-proy-nuevo')?.classList.toggle('oculto', esExistente);
    $('#zona-proy-existente')?.classList.toggle('oculto', !esExistente);

    const pActivo = esExistente && sel ? proyectoPorId(sel.value) : null;
    const prevBox = $('#proy-previas-box');
    const banner = $('#proy-banner-nueva');

    if (pActivo) {
      const itemPlan = planSeleccionado
        ? (pActivo.temario || []).find(it => it.numero === planSeleccionado)
        : pActivo.siguientePendiente || null;
      if (heredar && proyectoAplicadoId !== pActivo.id) {
        proyectoAplicadoId = pActivo.id;
        if (pActivo.curso) f.curso.value = pActivo.curso;
        if (pActivo.modulo) f.modulo.value = pActivo.modulo;
        if (pActivo.nivel && f.nivel) f.nivel.value = pActivo.nivel;
        if (pActivo.avatar) f.avatar.value = pActivo.avatar;
        if (pActivo.rol_avatar) f.rol_avatar.value = pActivo.rol_avatar;
        if (pActivo.docente) f.docente.value = pActivo.docente;
        if (itemPlan && !f.tema.value.trim()) {
          aplicarItemPlanAFormulario(itemPlan);
        }
      }
      if (banner) {
        banner.classList.remove('oculto');
        const numMostrar = itemPlan ? itemPlan.numero : pActivo.siguienteSesion;
        banner.innerHTML = `${ico('capas', 18)}<div><b>Proyecto «${esc(pActivo.nombre)}» · Creando Clase ${dos(numMostrar)}${pActivo.planTotal ? ` de ${pActivo.planTotal}` : ''}${itemPlan ? `: ${esc(itemPlan.titulo)}` : ''}</b>
          Hereda curso, nivel, estilo visual, avatar y voz. Además la IA conoce las ${pActivo.totalSesiones} sesiones previas para continuar sin repetirse.</div>
          <a class="boton chico" href="#/proyecto/${esc(pActivo.id)}">Ver proyecto</a>`;
      }
      if (prevBox) {
        const prevs = pActivo.sesiones || [];
        const pendientes = (pActivo.temario || []).filter(it => !it.claseSlug);
        prevBox.classList.toggle('oculto', !prevs.length && !pendientes.length);
        if (prevs.length || pendientes.length) {
          prevBox.innerHTML = `
            ${
              pendientes.length
                ? `<div class="proy-pend-picks"><b>Clases pendientes en el temario (clic para rellenar):</b>
                    <div class="proy-pend-chips">${pendientes
                      .slice(0, 8)
                      .map(
                        it =>
                          `<button type="button" class="proy-pend-chip ${itemPlan && itemPlan.numero === it.numero ? 'activo' : ''}" data-pick-pend="${it.numero}"><b>${dos(it.numero)}</b>${esc(it.titulo)}</button>`,
                      )
                      .join('')}</div></div>`
                : ''
            }
            ${
              prevs.length
                ? `<div style="${pendientes.length ? 'margin-top:8px' : ''}"><b>Contexto automático para la IA (${prevs.length} ${prevs.length === 1 ? 'sesión previa' : 'sesiones previas'}):</b>
                    <ul>${prevs.slice(-5).map(s => `<li><b>S${dos((s.proyecto && s.proyecto.sesion) || 1)}:</b> ${esc(s.tema)}</li>`).join('')}</ul></div>`
                : ''
            }`;
          prevBox.querySelectorAll('[data-pick-pend]').forEach(btn => {
            btn.onclick = () => {
              const elegido = (pActivo.temario || []).find(it => it.numero === +btn.dataset.pickPend);
              if (elegido) {
                aplicarItemPlanAFormulario(elegido);
                sincronizarUIProyecto({ heredar: false });
              }
            };
          });
        }
      }
    } else {
      proyectoAplicadoId = '';
      if (banner) banner.classList.add('oculto');
      if (prevBox) prevBox.classList.add('oculto');
    }
  };

  const poblarProyectos = () => {
    const sel = $('#n-proy-id');
    if (!sel) return;
    sel.innerHTML = proyectos
      .map(p => `<option value="${esc(p.id)}">${esc(p.nombre)} · ${p.totalSesiones} ${p.totalSesiones === 1 ? 'sesión' : 'sesiones'} → Sesión ${dos(p.siguienteSesion)}</option>`)
      .join('');
    if (proyectoId && proyectoPorId(proyectoId)) {
      const rEx = f.querySelector('input[name="proyecto_modo"][value="existente"]');
      if (rEx) rEx.checked = true;
      sel.value = proyectoId;
      sincronizarUIProyecto({ heredar: true });
    } else {
      sincronizarUIProyecto({ heredar: false });
    }
  };

  const resumen = () => {
    const modo = f.modo.value;
    const img = conImagenes();
    const manual = modo === 'manual';
    const n = laminas.length;
    const modoProy = (f.proyecto_modo && f.proyecto_modo.value) || 'nuevo';
    const pSel = modoProy === 'existente' ? proyectoPorId($('#n-proy-id')?.value) : null;
    if ($('#r-proyecto')) {
      const nomNuevo = (f.proyecto_nombre && f.proyecto_nombre.value.trim()) || f.curso.value.trim() || f.tema.value.trim() || 'Automático';
      $('#r-proyecto').textContent = pSel
        ? `${pSel.nombre} · S${dos(planSeleccionado || pSel.siguienteSesion)}`
        : temarioPropuesto.length
          ? `Nuevo (${nomNuevo}) · Video ${dos(planSeleccionado || 1)} de ${temarioPropuesto.length}`
          : `Nuevo (${nomNuevo}) · S01`;
    }
    $('#r-tema').textContent = f.tema.value.trim() || (img && !manual ? 'Según la 1.ª lámina' : 'Sin tema');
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
      ? manual
        ? 'Escribe un párrafo por lámina. Cada lámina se ve mientras la voz dice su párrafo.'
        : 'La IA mira cada lámina y escribe lo que dice la voz. Después lo revisas antes de crear el video.'
      : manual
        ? 'Separa los bloques con una línea en blanco. Luego eliges una diapositiva para cada bloque.'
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
    $('#d-guion').textContent = img
      ? 'Un párrafo por lámina, en el mismo orden, separados por una línea en blanco.'
      : manual
        ? 'Un párrafo por bloque, separados por una línea en blanco.'
        : 'Si ya tienes tu guion, pégalo: la IA solo hará las diapositivas.';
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
  f.addEventListener('change', e => {
    if (e.target.name === 'laminas') pintarModos();
    if (e.target.name === 'proyecto_modo' || e.target.name === 'proyecto_id') {
      sincronizarUIProyecto({ heredar: true });
    }
    actualizar();
  });
  const btnTemario = $('#b-gen-temario');
  if (btnTemario) btnTemario.onclick = lanzarGenerarTemario;
  pintarModos();
  lado();
  poblarProyectos();
  pintarLaminas();
  enlazarDictado(f);
  irPaso(1);

  f.onsubmit = async e => {
    e.preventDefault();
    await detenerDictado();
    const ficha = Object.fromEntries(new FormData(f));
    const { modo, guion } = ficha;
    const img = ficha.laminas === 'imagen';
    delete ficha.modo;
    delete ficha.guion;
    delete ficha.laminas;
    if (ficha.proyecto_modo === 'existente') {
      delete ficha.proyecto_nombre;
      if (planSeleccionado) ficha.plan_numero = planSeleccionado;
    } else {
      delete ficha.proyecto_id;
      if (temarioPropuesto.length) {
        ficha.proyecto_temario = temarioPropuesto;
        if (descripcionPropuesta) ficha.proyecto_descripcion = descripcionPropuesta;
        ficha.plan_numero = planSeleccionado || 1;
      }
    }
    if (img && !laminas.length) {
      aviso('Sube tus láminas (PNG, JPG o PDF)', true);
      irPaso(1);
      return;
    }
    if ((!img || modo === 'manual') && !String(ficha.tema || '').trim()) {
      aviso('Escribe el tema de la clase', true);
      irPaso(3);
      $('#n-tema').focus();
      return;
    }
    if (img && modo === 'manual' && parrafos(guion) !== laminas.length) {
      aviso(`Escribe un párrafo por lámina: tienes ${parrafos(guion)} párrafos y ${laminas.length} láminas`, true);
      irPaso(4);
      f.guion.focus();
      return;
    }
    if (!img && modo === 'manual' && !palabras(guion)) {
      aviso('Pega el guion: un párrafo por bloque', true);
      irPaso(4);
      f.guion.focus();
      return;
    }
    $('#fs-nueva').disabled = true;
    const lateral = $('.nueva-lado', f);
    if (lateral) lateral.classList.remove('oculto');
    f.classList.remove('sin-resumen');

    if (modo === 'manual') {
      $('#lado-nueva').innerHTML = '<div class="generando"><div class="orbita"></div><h3>Creando la clase…</h3></div>';
      try {
        const cuerpo = { ficha, modo, guion };
        if (img) cuerpo.laminas = laminas.map(l => l.url);
        const r = await crearClase(cuerpo);
        location.hash = `#/clase/${r.slug}`;
        const msgMan = r.proyecto
          ? `${r.proyectoCreado ? 'Proyecto creado' : 'Sesión agregada'}: «${r.proyecto.nombre}» · Sesión ${dos(r.sesion || 1)}`
          : 'Clase creada: revisa el guion y las diapositivas';
        setTimeout(() => aviso(msgMan), 600);
      } catch (err) {
        aviso(err.message, true);
        $('#fs-nueva').disabled = false;
        lado();
        resumen();
      }
      return;
    }

    f.classList.add('en-vivo', 'modo-inspector');
    let inspector = null;
    const controlador = new AbortController();
    const limpiarInspector = () => {
      if (!controlador.signal.aborted) controlador.abort();
      if (inspector) {
        inspector.destruir();
        inspector = null;
      }
    };
    const volverAlFormulario = () => {
      limpiarInspector();
      f.classList.remove('en-vivo', 'modo-inspector');
      $('#fs-nueva').disabled = false;
      lado();
      resumen();
      irPaso(paso);
    };
    const abrirEditor = slugCreado => {
      limpiarInspector();
      if (slugCreado) location.hash = `#/clase/${slugCreado}`;
    };

    inspector = crearInspectorCreacion($('#lado-nueva'), {
      esLaminas: img,
      temaInicial: String(ficha.tema || '').trim(),
      modo,
      alVolver: volverAlFormulario,
      alAbrirEditor: abrirEditor,
      alDetener: () => controlador.abort(),
    });
    window.addEventListener('hashchange', limpiarInspector, { once: true });

    try {
      const cuerpo = { ficha, modo, guion };
      if (img) cuerpo.laminas = laminas.map(l => l.url);
      const r = await crearClaseStream(cuerpo, {
        signal: controlador.signal,
        onEvento: (ev, payload) => {
          if (inspector) inspector.manejarEvento(ev, payload);
        },
      });
      if (inspector) inspector.marcarListo(r);
      const msgOk =
        r.aviso ||
        (r.proyecto
          ? `${r.proyectoCreado ? 'Nuevo proyecto creado' : 'Agregada a proyecto'}: «${r.proyecto.nombre}» · Sesión ${dos(r.sesion || 1)}`
          : r.imagenesAuto
            ? `Clase lista con ${r.imagenesAuto} imágenes IA · revisa todo o abre el editor`
            : 'Clase lista · revisa peticiones, HTML e imágenes o abre el editor');
      aviso(msgOk, !!r.aviso);
    } catch (err) {
      if (controlador.signal.aborted) {
        if (inspector) inspector.marcarDetenida();
        return;
      }
      if (inspector) inspector.marcarError(err.message);
    }
  };
}
