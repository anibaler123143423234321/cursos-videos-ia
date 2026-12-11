import { $, esc, mmss, dos, palabras, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { OBJETIVO_PALABRAS } from '../core/constantes.js';
import { aviso } from '../core/ui.js';
import { enlazarDictado, detenerDictado } from '../core/dictado.js';
import { crearClase, crearClaseStream } from '../api/clases.api.js';
import { listarProyectos } from '../api/proyectos.api.js';
import { crearInspectorCreacion } from '../componentes/inspector-creacion.js';

/**
 * Vista para crear un Video de Anuncio ("lo que se viene"):
 * presenta los cursos a futuro de Centros Empresariales USS (Informática, Idiomas, Emprendimiento).
 */
export async function vistaAnuncio() {
  ctx.editor = null;
  await cargarHtml('anuncio', ctx.app);
  const f = $('#f-anuncio');
  if (!f) return;

  let proyectos = [];
  try {
    proyectos = await listarProyectos();
  } catch {
    proyectos = [];
  }

  let cursos = [
    { nombre: 'Centro de Informática · IA y Código', detalle: 'Inteligencia artificial aplicada, automatización y herramientas digitales' },
    { nombre: 'Centro de Idiomas · Inglés Profesional', detalle: 'Inglés práctico y certificación para el entorno laboral' },
    { nombre: 'Centro de Emprendimiento · Innovación', detalle: 'Validación de ideas, modelos de negocio y proyectos reales' },
  ];

  const leerCursosDOM = () => {
    const filas = [...f.querySelectorAll('.anuncio-curso-fila')];
    if (!filas.length) return cursos;
    return filas.map(fila => ({
      nombre: ($('.an-c-nom', fila)?.value || '').trim(),
      detalle: ($('.an-c-det', fila)?.value || '').trim(),
    }));
  };

  const cursosValidos = () => leerCursosDOM().filter(c => c.nombre);

  const pintarCursos = () => {
    const cont = $('#an-lista-cursos');
    if (!cont) return;
    cont.innerHTML = cursos
      .map(
        (c, i) => `
      <div class="anuncio-curso-fila" data-idx="${i}">
        <span class="anuncio-curso-num">${i + 1}</span>
        <input type="text" class="an-c-nom" value="${esc(c.nombre)}" placeholder="Nombre del curso (ej.: GitHub Copilot IA)">
        <input type="text" class="an-c-det" value="${esc(c.detalle)}" placeholder="Qué aprenderán o fecha (ej.: Automatiza tu código · Marzo)">
        <button type="button" class="icono-boton an-c-quitar" aria-label="Quitar curso ${i + 1}" title="Quitar curso" ${cursos.length <= 1 ? 'disabled' : ''}>${ico('x', 15)}</button>
      </div>`,
      )
      .join('');

    cont.querySelectorAll('.an-c-quitar').forEach(btn => {
      btn.onclick = () => {
        cursos = leerCursosDOM();
        const idx = Number(btn.closest('.anuncio-curso-fila')?.dataset.idx);
        if (cursos.length > 1 && Number.isFinite(idx)) {
          cursos.splice(idx, 1);
          pintarCursos();
          actualizarResumen();
        }
      };
    });
    const btnAdd = $('#an-agregar-curso');
    if (btnAdd) btnAdd.disabled = cursos.length >= 6;
  };

  const pintarChipsProyectos = () => {
    const zona = $('#an-chips-proy');
    if (!zona || !proyectos.length) return;
    const sugeridos = proyectos.filter(p => p.nombre && !/^anuncios/i.test(p.nombre)).slice(0, 6);
    if (!sugeridos.length) return;
    zona.classList.remove('oculto');
    zona.innerHTML = `<span class="ayuda">Importar de tus proyectos:</span>${sugeridos
      .map(p => `<button type="button" class="chip-proy" data-proy-id="${esc(p.id)}">+ ${esc(p.nombre)}</button>`)
      .join('')}`;
    zona.querySelectorAll('.chip-proy').forEach(btn => {
      btn.onclick = () => {
        const p = proyectos.find(x => x.id === btn.dataset.proyId);
        if (!p) return;
        cursos = leerCursosDOM();
        if (cursos.some(c => c.nombre.toLowerCase() === p.nombre.toLowerCase())) {
          return aviso(`«${p.nombre}» ya está en la lista`);
        }
        const vacio = cursos.findIndex(c => !c.nombre);
        const nuevo = { nombre: p.nombre, detalle: p.descripcion || (p.nivel ? `Nivel ${p.nivel}` : '') };
        if (vacio >= 0) cursos[vacio] = nuevo;
        else if (cursos.length < 6) cursos.push(nuevo);
        else return aviso('Máximo 6 cursos por anuncio', true);
        pintarCursos();
        actualizarResumen();
      };
    });
  };

  const pintarModos = () => {
    const ia = ctx.estado.ia;
    const antes = f.modo ? f.modo.value : '';
    const lista = [
      ['gratis', 'chispas', 'IA gratis', ia.gratis ? 'Un modelo abierto escribe guion y diapositivas.' : 'Necesita una API key gratuita.', 'Gratis', ia.gratis],
      ['claude', 'rayo', 'Claude', ia.claude ? 'La mejor calidad de redacción y exactitud.' : 'Necesita una API key de Claude.', 'De pago', ia.claude],
      ['manual', 'texto', 'Tu texto', 'Escribes o pegas el guion del anuncio por bloques.', 'Gratis', true],
    ];
    const elegido = lista.find(m => m[0] === antes && m[5])?.[0] || lista.find(m => m[5])?.[0] || 'manual';
    $('#an-modos').innerHTML = lista
      .map(
        ([v, i, t, d, p, ok]) => `
      <label class="modo ${ok ? '' : 'apagado'}">
        <input type="radio" name="modo" value="${v}" ${v === elegido ? 'checked' : ''} ${ok ? '' : 'disabled'}>
        <span class="modo-cab"><span class="modo-ico">${ico(i, 18)}</span><span class="pildora ${p === 'Gratis' ? 'lima' : ''}">${p}</span></span>
        <span><b>${t}</b><small>${d}</small></span>
        ${ok ? '' : '<a href="#/ajustes">Configurar en Ajustes →</a>'}
      </label>`,
      )
      .join('');
  };

  const poblarProyectos = () => {
    const sel = $('#an-proy');
    if (!sel) return;
    const existenteAnuncio = proyectos.find(p => /^anuncios/i.test(p.nombre));
    const opts = ['<option value="">Nuevo proyecto: Anuncios · Próximos cursos</option>']
      .concat(proyectos.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)} (${p.totalSesiones} ${p.totalSesiones === 1 ? 'video' : 'videos'})</option>`));
    sel.innerHTML = opts.join('');
    if (existenteAnuncio) sel.value = existenteAnuncio.id;
  };

  const pintarLado = () => {
    $('#lado-anuncio').innerHTML = `
      <div class="resumen">
        <h3>Tu video de anuncio</h3>
        <dl>
          <dt>Título</dt><dd id="ar-tema"></dd>
          <dt>Cursos a futuro</dt><dd id="ar-cursos"></dd>
          <dt>Duración · palabras</dt><dd id="ar-dur"></dd>
          <dt>Guion</dt><dd id="ar-modo"></dd>
          <dt>Tiempo estimado</dt><dd id="ar-tiempo"></dd>
        </dl>
        <button type="submit" class="boton prim grande" id="an-crear"></button>
        <p class="ayuda" id="ar-nota"></p>
      </div>`;
  };

  const actualizarResumen = () => {
    const modo = f.modo ? f.modo.value : 'manual';
    const manual = modo === 'manual';
    const dur = f.duracion.value;
    const obj = OBJETIVO_PALABRAS[dur] || 144;
    const listaC = cursosValidos();

    $('#an-zona-guion').classList.toggle('oculto', !manual);
    $('#an-resumen-meta').textContent = `· ${f.avatar.value || 'Docente USS'} · ${f.modulo.value || 'Anuncios'}`;

    const n = palabras(f.guion.value);
    const med = $('#an-medidor');
    if (med) {
      med.style.width = `${Math.min(100, (n / obj) * 100)}%`;
      med.className = n > obj * 1.15 ? 'largo' : n >= obj * 0.85 ? 'bien' : '';
      $('#an-cuenta-guion').textContent = n ? `${n} / ${obj} palabras · ≈ ${mmss(n / 2.4)}` : `Sugerido: ≈ ${obj} palabras`;
    }

    if ($('#ar-tema')) $('#ar-tema').textContent = f.tema.value.trim() || 'Sin título';
    if ($('#ar-cursos')) $('#ar-cursos').textContent = listaC.length ? `${listaC.length} curso${listaC.length === 1 ? '' : 's'}` : 'Ninguno aún';
    if ($('#ar-dur')) $('#ar-dur').textContent = `${dur} min · ≈ ${obj} palabras`;
    if ($('#ar-modo')) $('#ar-modo').textContent = manual ? 'Tu texto' : modo === 'gratis' ? 'IA gratis' : 'Claude';
    if ($('#ar-tiempo')) $('#ar-tiempo').textContent = manual ? 'Al instante' : '1 a 2 min';

    const btn = $('#an-crear');
    if (btn) {
      const etiqueta = manual ? 'Crear video anuncio' : 'Crear video anuncio con IA';
      if (btn.dataset.etiqueta !== etiqueta) {
        btn.dataset.etiqueta = etiqueta;
        btn.innerHTML = `${ico(manual ? 'check' : 'anuncio', 16)}${etiqueta}`;
      }
    }
    if ($('#ar-nota')) {
      $('#ar-nota').textContent = manual
        ? 'Separa los bloques con una línea en blanco. Luego eliges diapositiva y voz en el editor.'
        : 'La IA arma el guion promocional y las diapositivas animadas. Luego revisas y generas el MP4.';
    }
  };

  $('#an-agregar-curso').onclick = () => {
    cursos = leerCursosDOM();
    if (cursos.length >= 6) return aviso('Máximo 6 cursos por anuncio', true);
    cursos.push({ nombre: '', detalle: '' });
    pintarCursos();
    const ultimo = $('#an-lista-cursos .anuncio-curso-fila:last-child .an-c-nom');
    if (ultimo) ultimo.focus();
  };

  f.addEventListener('input', actualizarResumen);
  f.addEventListener('change', e => {
    if (e.target && e.target.id === 'an-centro' && f.rol_avatar) {
      f.rol_avatar.value = e.target.value;
    }
    actualizarResumen();
  });

  pintarModos();
  pintarCursos();
  pintarChipsProyectos();
  poblarProyectos();
  pintarLado();
  enlazarDictado(f);
  actualizarResumen();

  f.onsubmit = async e => {
    e.preventDefault();
    await detenerDictado();
    const datos = Object.fromEntries(new FormData(f));
    const listaC = cursosValidos();
    if (!String(datos.tema || '').trim()) {
      aviso('Escribe el título del anuncio', true);
      $('#an-tema').focus();
      return;
    }
    if (!listaC.length && datos.modo !== 'manual') {
      aviso('Agrega al menos un curso que se viene', true);
      $('.an-c-nom', f)?.focus();
      return;
    }
    if (datos.modo === 'manual' && !palabras(datos.guion)) {
      aviso('Escribe el guion del anuncio: un párrafo por bloque', true);
      $('#an-guion').focus();
      return;
    }

    const centro = (datos.centro || 'Centros Empresariales USS').trim();
    const ficha = {
      tipo: 'anuncio',
      centro,
      tema: datos.tema.trim(),
      curso: centro,
      banda: centro,
      nivel: 'Lanzamiento',
      duracion: datos.duracion || '1:00',
      estilo: datos.estilo || 'vibrante',
      modulo: (datos.modulo || 'Anuncios').trim(),
      avatar: (datos.avatar || 'Docente USS').trim(),
      rol_avatar: (datos.rol_avatar || centro).trim(),
      publico: (datos.publico || '').trim(),
      fecha_lanzamiento: (datos.fecha_lanzamiento || '').trim(),
      llamada_accion: (datos.llamada_accion || '').trim(),
      cursos_futuros: listaC,
      puntos: listaC.map(c => (c.detalle ? `${c.nombre}: ${c.detalle}` : c.nombre)).join('\n'),
    };
    if (datos.proyecto_id) {
      ficha.proyecto_modo = 'existente';
      ficha.proyecto_id = datos.proyecto_id;
    } else {
      ficha.proyecto_modo = 'nuevo';
      ficha.proyecto_nombre = 'Anuncios · Próximos cursos';
    }

    const modo = datos.modo;
    const guion = datos.guion || '';

    $('#fs-anuncio').disabled = true;

    if (modo === 'manual') {
      $('#lado-anuncio').innerHTML = '<div class="generando"><div class="orbita"></div><h3>Creando el anuncio…</h3></div>';
      try {
        const r = await crearClase({ ficha, modo, guion });
        location.hash = `#/clase/${r.slug}`;
        setTimeout(() => aviso('Video anuncio creado: revisa las diapositivas y genera el MP4'), 600);
      } catch (err) {
        aviso(err.message, true);
        $('#fs-anuncio').disabled = false;
        pintarLado();
        actualizarResumen();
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
      $('#fs-anuncio').disabled = false;
      pintarLado();
      actualizarResumen();
    };
    const abrirEditor = slugCreado => {
      limpiarInspector();
      if (slugCreado) location.hash = `#/clase/${slugCreado}`;
    };

    inspector = crearInspectorCreacion($('#lado-anuncio'), {
      esLaminas: false,
      temaInicial: ficha.tema,
      modo,
      alVolver: volverAlFormulario,
      alAbrirEditor: abrirEditor,
      alDetener: () => controlador.abort(),
    });
    window.addEventListener('hashchange', limpiarInspector, { once: true });

    try {
      const r = await crearClaseStream(
        { ficha, modo, guion },
        {
          signal: controlador.signal,
          onEvento: (ev, payload) => {
            if (inspector) inspector.manejarEvento(ev, payload);
          },
        },
      );
      if (inspector) inspector.marcarListo(r);
      aviso(r.aviso || 'Video anuncio listo · revisa el guion y genera el MP4', !!r.aviso);
    } catch (err) {
      if (controlador.signal.aborted) {
        if (inspector) inspector.marcarDetenida();
        return;
      }
      if (inspector) inspector.marcarError(err.message);
    }
  };
}
