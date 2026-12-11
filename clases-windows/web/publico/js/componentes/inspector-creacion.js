import { $, $$, esc, mmss, dos, palabras } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { aviso } from '../core/ui.js';
import { cargarMotor } from '../vistas/editor/estado-editor.js';
import { regenerarImagenBloque } from '../api/clases.api.js';

const esMac = () => /mac/i.test(navigator.platform || navigator.userAgent || '');

const fmtMs = ms => {
  const n = Number(ms || 0);
  if (!n) return '—';
  return n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(2)} s`;
};

const formatearJson = texto => {
  const s = String(texto || '').trim();
  if (!s) return '';
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
};

const formatearHtml = html =>
  String(html || '')
    .replace(/>\s+</g, '>\n<')
    .replace(/(<(?:div|section|figure|pre|ul|ol|li|h1|h2|h3|p|span class="chip)[^>]*>)/g, '\n$1')
    .replace(/\n{2,}/g, '\n')
    .trim();

const sinAsteriscos = s => String(s || '').replace(/\*/g, '');

async function copiarTexto(texto, boton) {
  try {
    await navigator.clipboard.writeText(String(texto || ''));
    if (boton) {
      const prev = boton.innerHTML;
      boton.innerHTML = `${ico('check', 13)}Copiado`;
      boton.classList.add('ok');
      setTimeout(() => {
        boton.innerHTML = prev;
        boton.classList.remove('ok');
      }, 1500);
    }
  } catch {
    aviso('No se pudo copiar al portapapeles', true);
  }
}

const etiquetaEstado = est => {
  if (est === 'ok') return { txt: 'OK', cls: 'ok' };
  if (est === 'espera') return { txt: 'Pausa límite', cls: 'aviso' };
  if (est === 'reintento') return { txt: 'Reintento', cls: 'aviso' };
  if (est === 'detenida') return { txt: 'Detenida', cls: 'aviso' };
  if (est === 'error') return { txt: 'Error', cls: 'aviso' };
  return { txt: 'Enviando…', cls: 'trabajando' };
};

/**
 * Inspector transparente en tiempo real para la creación de clases con IA.
 * Muestra cada petición a los LLMs y a Cloudflare/imágenes, el HTML animado en vivo
 * con vista previa 16:9 en Shadow DOM, y editor/regenerador de prompts por bloque.
 */
export function crearInspectorCreacion(contenedor, opciones = {}) {
  const {
    esLaminas = false,
    temaInicial = '',
    modo = 'gratis',
    alVolver = () => {},
    alAbrirEditor = () => {},
    alDetener = () => {},
  } = opciones;

  const inicio = Date.now();
  let estado = 'corriendo'; // 'corriendo' | 'listo' | 'detenida' | 'error'
  let tabActiva = 'peticiones';
  let filtroReq = 'todas'; // 'todas' | 'llm' | 'imagen' | 'alertas'
  let textoVivo = '';
  let slug = '';
  let resultadoFinal = null;
  let clase = {
    tema: temaInicial,
    bloques: [],
    diapositivas: [],
    agenda: [],
    pronunciacion: {},
  };
  let bloques = [];
  let agenda = [];
  let pronunciacion = [];
  const diaposMap = new Map(); // bloque -> diapo
  const ordenBloques = [];
  const peticiones = []; // lista cronológica unificada (LLM + Imágenes)
  const reqMap = new Map(); // id -> objeto petición
  const ultimoReqImgPorBloque = new Map(); // bloque -> reqId activo
  let seqImgReq = 0;

  let imagenPlan = null;
  const imagenesMap = new Map(); // bloque -> estado visual de imagen
  const imagenUrlPorBloque = new Map(); // bloque -> url final con cache-buster

  const escalador = new ResizeObserver(lista => {
    for (const entry of lista) {
      if (entry.contentRect.width > 0) {
        entry.target.style.setProperty('--k', entry.contentRect.width / 1440);
      }
    }
  });

  const archivoInicio = esMac() ? 'INICIAR-WEB.command' : 'INICIAR-WEB.bat';
  const nombreModo = modo === 'claude' ? 'Claude' : 'IA gratis';

  const pasosDef = esLaminas
    ? [
        [1, 'Lectura visual y guion'],
        [2, 'Agenda y pronunciación'],
        [3, 'Listo para revisar'],
      ]
    : [
        [1, 'Guion y agenda'],
        [2, 'HTML animado'],
        [3, 'Imágenes IA'],
        [4, 'Listo para revisar'],
      ];

  contenedor.innerHTML = `
    <div class="insp-shell" id="insp-shell" aria-busy="true">
      <header class="insp-cab">
        <div class="insp-cab-izq">
          <div class="insp-indicador corriendo" id="insp-indicador" role="status" aria-label="La IA está trabajando">
            <span class="insp-spinner"></span>
          </div>
          <div class="insp-cab-tit">
            <div class="insp-cab-linea">
              <h2 id="insp-titulo">${esLaminas ? 'La IA está leyendo tus láminas' : 'Generando clase con IA'}</h2>
              <span class="pildora" id="insp-badge-modo">${esc(nombreModo)}</span>
              ${temaInicial ? `<span class="insp-tema-pill" title="${esc(temaInicial)}">${esc(temaInicial)}</span>` : ''}
            </div>
            <p class="insp-fase" id="insp-fase-txt" aria-live="polite">${esLaminas ? 'Preparando láminas…' : 'Conectando con el modelo de IA…'}</p>
          </div>
        </div>
        <div class="insp-cab-der">
          <div class="insp-metricas">
            <span class="insp-met"><i data-ico="reloj" data-t="13"></i><b class="mono" id="insp-crono">0:00</b></span>
            <span class="insp-met"><b id="insp-m-reqs">0</b> peticiones</span>
            <span class="insp-met"><b id="insp-m-palabras">0</b> palabras</span>
            <span class="insp-met"><b id="insp-m-diapos">0</b> ${esLaminas ? 'láminas' : 'diapos HTML'}</span>
            ${esLaminas ? '' : '<span class="insp-met"><b id="insp-m-imgs">0/0</b> imágenes</span>'}
          </div>
          <div class="insp-acciones-cab" id="insp-acciones-cab">
            <button type="button" class="boton chico insp-detener" id="insp-btn-detener" aria-label="Detener generación de IA">
              ${ico('pausa', 14)}<span>Detener IA</span>
            </button>
          </div>
        </div>
      </header>

      <ol class="insp-pasos" id="insp-pasos" aria-label="Etapas de creación">
        ${pasosDef
          .map(
            ([n, txt], idx) => `
          <li data-step="${n}" class="${idx === 0 ? 'activo' : ''}">
            <b>${n}</b>
            <span>${esc(txt)}</span>
          </li>`,
          )
          .join('')}
      </ol>

      <div id="insp-banner" class="insp-banner oculto" role="status"></div>

      <div class="insp-tabs-bar">
        <div class="insp-tabs" role="tablist" aria-label="Paneles del inspector">
          <button type="button" role="tab" class="insp-tab activa" data-tab="peticiones" aria-selected="true">
            ${ico('rayo', 15)}<span>Peticiones IA y red</span><em class="insp-cnt" id="cnt-peticiones">0</em>
          </button>
          <button type="button" role="tab" class="insp-tab" data-tab="html" aria-selected="false">
            ${ico('capas', 15)}<span>${esLaminas ? 'Láminas y voz' : 'HTML animado (Vista previa)'}</span><em class="insp-cnt" id="cnt-html">0</em>
          </button>
          ${
            esLaminas
              ? ''
              : `<button type="button" role="tab" class="insp-tab" data-tab="imagenes" aria-selected="false">
                  ${ico('imagen', 15)}<span>Imágenes IA / Cloudflare</span><em class="insp-cnt" id="cnt-imagenes">0</em>
                </button>`
          }
          <button type="button" role="tab" class="insp-tab" data-tab="guion" aria-selected="false">
            ${ico('texto', 15)}<span>Guion y agenda</span><em class="insp-cnt" id="cnt-guion">0</em>
          </button>
        </div>
      </div>

      <section class="insp-panel" data-panel="peticiones" role="tabpanel">
        <div class="insp-stream-wrap" id="insp-stream-wrap">
          <div class="insp-stream-cab">
            <span class="insp-live-dot" id="insp-live-dot"></span>
            <b>Salida en vivo del modelo</b>
            <span class="ayuda" id="insp-stream-meta">Recibiendo flujo SSE…</span>
          </div>
          <div class="insp-stream-box" id="insp-stream-box" aria-live="polite"><span id="insp-stream-txt">${
            ctx.estado && ctx.estado.streaming
              ? 'Esperando las primeras palabras del modelo…'
              : `El servidor local está en una versión anterior: cierra y vuelve a abrir ${archivoInicio} para activar el inspector en tiempo real.`
          }</span><span class="ia-cursor" id="insp-cursor" aria-hidden="true"></span></div>
        </div>

        <div class="insp-req-toolbar">
          <div class="insp-filtros" role="group" aria-label="Filtrar peticiones">
            <button type="button" class="insp-filtro activo" data-filtro="todas">Todas</button>
            <button type="button" class="insp-filtro" data-filtro="llm">Modelos de texto</button>
            ${esLaminas ? '' : '<button type="button" class="insp-filtro" data-filtro="imagen">Imágenes / Cloudflare</button>'}
            <button type="button" class="insp-filtro" data-filtro="alertas">Pausas y errores</button>
          </div>
          <span class="ayuda" id="insp-req-nota">Cada envío y respuesta aparece aquí con su endpoint, modelo, prompts y JSON crudo.</span>
        </div>

        <div class="insp-req-lista" id="insp-lista-req">
          <div class="insp-vacio" id="insp-req-vacio">
            ${ico('chispas', 20)}
            <span>Aún no sale la primera petición al servidor de IA…</span>
          </div>
        </div>
      </section>

      <section class="insp-panel oculto" data-panel="html" role="tabpanel">
        <div class="insp-sec-cab" id="insp-html-cab">
          <div>
            <h3>${esLaminas ? 'Láminas cargadas y narración' : 'Diapositivas HTML animadas en vivo'}</h3>
            <p class="ayuda" id="insp-html-meta">Conforme la IA genera cada diapositiva, se compila con el motor real de video 1440×810 y puedes inspeccionar su HTML y JSON exactos.</p>
          </div>
          <div class="insp-chips-diseno" id="insp-chips-diseno"></div>
        </div>
        <div class="insp-diapos-grid" id="insp-lista-diapos">
          <div class="insp-vacio">
            ${ico('capas', 20)}
            <span>Las vistas previas 16:9 aparecerán aquí en cuanto la IA termine el guion y comience a construir las diapositivas HTML…</span>
          </div>
        </div>
      </section>

      ${
        esLaminas
          ? ''
          : `<section class="insp-panel oculto" data-panel="imagenes" role="tabpanel">
              <div class="insp-sec-cab">
                <div>
                  <h3>Pipeline de imágenes IA (Director de arte + Cloudflare FLUX.1)</h3>
                  <p class="ayuda" id="insp-img-resumen">Primero un Director de arte IA redacta prompts específicos por diapositiva según el tema y el estilo visual; luego se envían a Cloudflare Workers AI (o respaldo). Si alguna no te convence, edita el prompt aquí mismo y regenérala.</p>
                </div>
                <div class="insp-chips-diseno" id="insp-chips-img"></div>
              </div>
              <div class="insp-imgs-grid" id="insp-lista-imgs">
                <div class="insp-vacio">
                  ${ico('imagen', 20)}
                  <span>El plan de imágenes y las peticiones a Cloudflare aparecerán al completar las diapositivas HTML…</span>
                </div>
              </div>
            </section>`
      }

      <section class="insp-panel oculto" data-panel="guion" role="tabpanel">
        <div class="insp-sec-cab">
          <div>
            <h3>Guion de voz, agenda y pronunciación</h3>
            <p class="ayuda" id="insp-guion-meta">Se actualiza automáticamente cuando la IA entrega el guion estructurado por bloques.</p>
          </div>
        </div>
        <div id="insp-guion-cuerpo">
          <div class="insp-vacio">
            ${ico('texto', 20)}
            <span>Esperando los bloques del guion…</span>
          </div>
        </div>
      </section>
    </div>

    <dialog class="modal insp-modal-zoom" id="insp-modal-zoom" aria-label="Vista ampliada">
      <div class="insp-zoom-cab">
        <strong id="insp-zoom-tit">Vista previa</strong>
        <button type="button" class="icono-boton" id="insp-zoom-cerrar" aria-label="Cerrar">${ico('x', 18)}</button>
      </div>
      <div class="insp-zoom-cuerpo" id="insp-zoom-cuerpo"></div>
    </dialog>
  `;

  // Hidratar iconos con data-ico dentro del inspector
  contenedor.querySelectorAll('[data-ico]').forEach(el => {
    el.outerHTML = ico(el.dataset.ico, Number(el.dataset.t || 16));
  });

  const reloj = setInterval(() => {
    const c = $('#insp-crono', contenedor);
    if (!c) {
      clearInterval(reloj);
      return;
    }
    if (estado === 'corriendo') c.textContent = mmss((Date.now() - inicio) / 1000);
  }, 500);

  // Precargar motor de diapositivas HTML animadas para vistas previas reales
  if (!esLaminas) {
    cargarMotor()
      .then(() => {
        if (diaposMap.size > 0) repintarTodasLasDiapos();
      })
      .catch(() => {});
  }

  // ---- Navegación de pestañas
  const cambiarTab = nombre => {
    tabActiva = nombre;
    $$('.insp-tab', contenedor).forEach(b => {
      const on = b.dataset.tab === nombre;
      b.classList.toggle('activa', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.insp-panel', contenedor).forEach(p => {
      p.classList.toggle('oculto', p.dataset.panel !== nombre);
    });
    if (nombre === 'html') {
      // Recalcular escala --k de los Shadow DOM recién mostrados
      requestAnimationFrame(() => {
        $$('.insp-diapo-prev .md-vivo', contenedor).forEach(host => {
          const w = host.getBoundingClientRect().width;
          if (w > 0) host.style.setProperty('--k', w / 1440);
        });
      });
    }
  };

  $$('.insp-tab', contenedor).forEach(b => {
    b.onclick = () => cambiarTab(b.dataset.tab);
  });

  // ---- Filtros de peticiones
  const aplicarFiltroReq = () => {
    const lista = $('#insp-lista-req', contenedor);
    if (!lista) return;
    let visibles = 0;
    $$('.insp-req', lista).forEach(card => {
      const cat = card.dataset.cat;
      const st = card.dataset.estado;
      const mostrar =
        filtroReq === 'todas' ||
        (filtroReq === 'llm' && cat === 'llm') ||
        (filtroReq === 'imagen' && cat === 'imagen') ||
        (filtroReq === 'alertas' && (st === 'espera' || st === 'reintento' || st === 'detenida' || st === 'error'));
      card.classList.toggle('oculto', !mostrar);
      if (mostrar) visibles++;
    });
    let vacioFiltro = $('.insp-vacio-filtro', lista);
    if (peticiones.length > 0 && visibles === 0) {
      if (!vacioFiltro) {
        vacioFiltro = document.createElement('div');
        vacioFiltro.className = 'insp-vacio insp-vacio-filtro';
        vacioFiltro.textContent = 'No hay peticiones que coincidan con este filtro.';
        lista.appendChild(vacioFiltro);
      }
    } else if (vacioFiltro) {
      vacioFiltro.remove();
    }
  };

  $$('.insp-filtro', contenedor).forEach(b => {
    b.onclick = () => {
      filtroReq = b.dataset.filtro;
      $$('.insp-filtro', contenedor).forEach(x => x.classList.toggle('activo', x === b));
      aplicarFiltroReq();
    };
  });

  // ---- Modal de ampliación (vista previa 16:9 o imagen completa)
  const modalZoom = $('#insp-modal-zoom', contenedor);
  const cerrarZoom = () => {
    if (modalZoom && modalZoom.open) modalZoom.close();
    const body = $('#insp-zoom-cuerpo', contenedor);
    if (body) body.innerHTML = '';
  };
  $('#insp-zoom-cerrar', contenedor).onclick = cerrarZoom;
  modalZoom.addEventListener('click', e => {
    if (e.target === modalZoom) cerrarZoom();
  });

  const abrirZoomImagen = (titulo, url, sub) => {
    $('#insp-zoom-tit', contenedor).textContent = titulo;
    $('#insp-zoom-cuerpo', contenedor).innerHTML = `
      <div class="insp-zoom-img-wrap">
        <img src="${esc(url)}" alt="${esc(titulo)}">
        ${sub ? `<p class="ayuda">${esc(sub)}</p>` : ''}
      </div>`;
    modalZoom.showModal();
  };

  const abrirZoomDiapo = bloqueId => {
    const d = diaposMap.get(bloqueId);
    if (!d) return;
    $('#insp-zoom-tit', contenedor).textContent = `Bloque ${bloqueId} · ${sinAsteriscos(d.titulo) || d.tipo}`;
    const cuerpo = $('#insp-zoom-cuerpo', contenedor);
    cuerpo.innerHTML = '<div class="insp-zoom-slide"></div>';
    modalZoom.showModal();
    requestAnimationFrame(() => {
      const slot = $('.insp-zoom-slide', cuerpo);
      if (slot) pintarSlideEnContenedor(slot, d, indiceDeBloque(bloqueId));
    });
  };

  // ---- Utilidades de actualización de métricas y pasos
  const actualizarContadores = () => {
    const nReq = peticiones.length;
    const nDiapos = diaposMap.size;
    const nBloques = bloques.length;
    const nImgsListas = [...imagenesMap.values()].filter(x => x.estado === 'ok').length;
    const nImgsTotal = imagenesMap.size;
    const nPal = bloques.length ? bloques.reduce((s, b) => s + palabras(b.texto), 0) : palabras(textoVivo);

    const setTxt = (sel, val) => {
      const el = $(sel, contenedor);
      if (el) el.textContent = String(val);
    };
    setTxt('#insp-m-reqs', nReq);
    setTxt('#insp-m-palabras', nPal);
    setTxt('#insp-m-diapos', nDiapos);
    setTxt('#insp-m-imgs', `${nImgsListas}/${nImgsTotal}`);
    setTxt('#cnt-peticiones', nReq);
    setTxt('#cnt-html', nDiapos);
    setTxt('#cnt-imagenes', nImgsTotal ? `${nImgsListas}/${nImgsTotal}` : 0);
    setTxt('#cnt-guion', nBloques);
  };

  const actualizarPasos = paso => {
    const lista = $('#insp-pasos', contenedor);
    if (!lista) return;
    $$('li[data-step]', lista).forEach(li => {
      const k = +li.dataset.step;
      li.classList.toggle('hecho', k < paso || estado === 'listo');
      li.classList.toggle('activo', k === paso && estado !== 'listo');
    });
  };

  // ---- TAB 1: Renderizado incremental de peticiones (LLM + Imágenes)
  const construirHtmlPeticion = req => {
    const st = etiquetaEstado(req.estado);
    const metaBadges = [];
    if (req.proveedor) metaBadges.push(`<span class="insp-tag prov">${esc(req.proveedor)}</span>`);
    if (req.modelo) metaBadges.push(`<span class="insp-tag mono">${esc(req.modelo)}</span>`);
    if (req.httpStatus) metaBadges.push(`<span class="insp-tag mono ${req.httpStatus >= 400 ? 'err' : 'ok'}">HTTP ${req.httpStatus}</span>`);
    if (req.duracionMs) metaBadges.push(`<span class="insp-tag mono">${fmtMs(req.duracionMs)}</span>`);
    if (req.tokens) {
      const tin = req.tokens.prompt_tokens ?? req.tokens.input_tokens ?? 0;
      const tout = req.tokens.completion_tokens ?? req.tokens.output_tokens ?? 0;
      if (tin || tout) metaBadges.push(`<span class="insp-tag mono">${tin} in · ${tout} out tok</span>`);
    }
    if (req.tamanoKB) metaBadges.push(`<span class="insp-tag mono">${req.tamanoKB} KB</span>`);
    if (req.parametros && req.parametros.pasos) metaBadges.push(`<span class="insp-tag mono">${req.parametros.pasos} steps</span>`);
    if (req.parametros && req.parametros.max_tokens) metaBadges.push(`<span class="insp-tag mono">max ${req.parametros.max_tokens}</span>`);
    if (req.parametros && req.parametros.clave && req.parametros.clave !== '1/1') {
      metaBadges.push(`<span class="insp-tag mono">clave ${esc(req.parametros.clave)}</span>`);
    }
    if (req.cortada) metaBadges.push('<span class="insp-tag aviso">cortada por límite</span>');

    const hora = new Date(req.timestamp).toLocaleTimeString('es-PE', { hour12: false });
    const respPretty = req.respuestaCruda ? formatearJson(req.respuestaCruda) : '';

    return `
      <div class="insp-req-cab">
        <div class="insp-req-izq">
          <span class="insp-req-tipo ${req.categoria}">${req.categoria === 'imagen' ? ico('imagen', 14) : ico('chispas', 14)}</span>
          <div>
            <div class="insp-req-tit">
              <strong>${esc(req.etapa || 'Petición IA')}</strong>
              ${req.intento > 1 ? `<span class="insp-tag aviso">Intento ${req.intento}</span>` : ''}
            </div>
            ${req.endpoint ? `<code class="insp-endpoint">${esc(req.endpoint)}</code>` : ''}
          </div>
        </div>
        <div class="insp-req-der">
          <span class="pildora ${st.cls}">${st.txt}</span>
          <span class="insp-hora mono">${hora}</span>
        </div>
      </div>

      <div class="insp-req-meta">${metaBadges.join('')}</div>

      ${req.detalle ? `<p class="insp-req-detalle ${req.estado === 'error' ? 'err' : ''}">${esc(req.detalle)}</p>` : ''}

      ${
        req.urlImagen
          ? `<div class="insp-req-miniatura">
              <img src="${esc(req.urlImagen)}" alt="Imagen recibida del bloque ${esc(req.bloque || '')}">
              <div>
                <b>Imagen guardada en la clase</b>
                <span class="ayuda">Bloque ${esc(req.bloque || '—')} · ${esc(req.proveedor || '')}</span>
              </div>
            </div>`
          : ''
      }

      <div class="insp-req-detalles">
        ${
          req.sistema
            ? `<details class="insp-det">
                <summary><span>System prompt (instrucciones al modelo)</span><em>${req.sistema.length.toLocaleString('es-PE')} caracteres</em></summary>
                <div class="insp-det-body">
                  <button type="button" class="boton chico insp-copiar" data-copiar="sistema">${ico('duplicar', 13)}Copiar</button>
                  <pre class="insp-pre">${esc(req.sistema)}</pre>
                </div>
              </details>`
            : ''
        }
        ${
          req.usuario
            ? `<details class="insp-det" ${req.categoria === 'imagen' ? 'open' : ''}>
                <summary><span>${req.categoria === 'imagen' ? 'Prompt enviado al generador de imagen' : 'Prompt / payload de usuario enviado'}</span><em>${req.usuario.length.toLocaleString('es-PE')} caracteres</em></summary>
                <div class="insp-det-body">
                  <button type="button" class="boton chico insp-copiar" data-copiar="usuario">${ico('duplicar', 13)}Copiar</button>
                  <pre class="insp-pre">${esc(req.usuario)}</pre>
                </div>
              </details>`
            : ''
        }
        ${
          respPretty
            ? `<details class="insp-det">
                <summary><span>Respuesta cruda recibida</span><em>${respPretty.length.toLocaleString('es-PE')} caracteres</em></summary>
                <div class="insp-det-body">
                  <button type="button" class="boton chico insp-copiar" data-copiar="respuesta">${ico('duplicar', 13)}Copiar</button>
                  <pre class="insp-pre">${esc(respPretty)}</pre>
                </div>
              </details>`
            : ''
        }
      </div>
    `;
  };

  const enlazarCopiasReq = (card, req) => {
    $$('[data-copiar]', card).forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.copiar;
        const txt = k === 'sistema' ? req.sistema : k === 'usuario' ? req.usuario : formatearJson(req.respuestaCruda);
        copiarTexto(txt, btn);
      };
    });
    const miniImg = $('.insp-req-miniatura img', card);
    if (miniImg && req.urlImagen) {
      miniImg.onclick = () => abrirZoomImagen(`Imagen generada · Bloque ${req.bloque || ''}`, req.urlImagen, req.usuario);
    }
  };

  const pintarOActualizarPeticion = req => {
    const lista = $('#insp-lista-req', contenedor);
    if (!lista) return;
    const vacio = $('#insp-req-vacio', lista);
    if (vacio) vacio.remove();

    let card = lista.querySelector(`.insp-req[data-req-id="${CSS.escape(req.id)}"]`);
    if (!card) {
      card = document.createElement('article');
      card.className = `insp-req estado-${req.estado}`;
      card.dataset.reqId = req.id;
      card.dataset.cat = req.categoria;
      card.dataset.estado = req.estado;
      card.innerHTML = construirHtmlPeticion(req);
      enlazarCopiasReq(card, req);
      lista.appendChild(card);
    } else {
      // Conservar qué <details> tenía abiertos el usuario en esta tarjeta
      const abiertos = new Set(
        $$('details', card)
          .map((d, idx) => (d.open ? idx : -1))
          .filter(i => i >= 0),
      );
      card.className = `insp-req estado-${req.estado}`;
      card.dataset.estado = req.estado;
      card.innerHTML = construirHtmlPeticion(req);
      $$('details', card).forEach((d, idx) => {
        if (abiertos.has(idx)) d.open = true;
      });
      enlazarCopiasReq(card, req);
    }
    aplicarFiltroReq();
    actualizarContadores();
  };

  // ---- TAB 2: Vistas previas 16:9 HTML animado + código generado
  const resolverUrlArchivo = (rel, bloqueId) => {
    if (!rel) return '';
    if (/^(https?:|data:|\/)/i.test(rel)) return rel;
    if (bloqueId && imagenUrlPorBloque.has(bloqueId)) return imagenUrlPorBloque.get(bloqueId);
    if (slug) return `/clases/${slug}/${rel}?v=${Date.now()}`;
    return rel;
  };

  const calcularDisenoActual = () => {
    if (!ctx.motor) return { estilo: 'vibrante', variantes: [], tinte: 0, transicion: 'deslizar', transiciones: [] };
    const lista = ordenBloques.map(id => diaposMap.get(id)).filter(Boolean);
    return ctx.motor.elegirDiseno({
      estilo: clase.estilo,
      semilla: clase.semilla,
      transicion: clase.transicion,
      diapositivas: lista,
    });
  };

  const indiceDeBloque = bloqueId => Math.max(0, ordenBloques.indexOf(bloqueId));

  const pintarSlideEnContenedor = (cont, d, indice) => {
    const banda = esc(clase.banda || clase.curso || clase.tema || 'Centro de Informática USS');
    if (d.tipo === 'imagen') {
      const src = resolverUrlArchivo(d.imagen, d.bloque);
      cont.innerHTML = `<div class="md md-imagen"><div class="md-area">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}</div>
        <div class="md-banda"><b>USS</b><span>${banda}</span></div></div>`;
      return { html: `<img src="${esc(src)}" alt="">`, clase: 'imagen', diseno: null };
    }
    if (!ctx.motor) {
      cont.innerHTML = '<div class="md md-vacia"><span>Cargando motor HTML…</span></div>';
      return null;
    }
    const dis = calcularDisenoActual();
    const logo = ctx.estado && ctx.estado.logo ? '/marca/logo.png' : '';
    const variante = dis.variantes[indice] || d.variante || '';
    const transicion = dis.transiciones[indice] || dis.transicion || 'deslizar';
    const r = ctx.motor.htmlDiapo(d, {
      logo,
      institucion: clase.institucion || 'Universidad Señor de Sipán',
      archivo: rel => resolverUrlArchivo(rel, d.bloque),
      estilo: dis.estilo,
      variante,
      tinte: dis.tinte,
      indice,
    });
    if (!r) return null;

    let host = cont.querySelector('.md-vivo');
    if (!host) {
      cont.innerHTML = '<div class="md md-vivo"></div>';
      host = cont.firstChild;
      host.attachShadow({ mode: 'open' }).adoptedStyleSheets = [ctx.motor.hoja];
      escalador.observe(host);
    }
    host.shadowRoot.innerHTML = `<div class="escena"><div id="diapos"><section class="diapo ${r.clase}">${r.html}</section></div>
      <div id="banda"><div class="banda-logo">${
        logo ? `<img id="logo" src="${logo}" alt="">` : '<span class="logo-texto"><b>USS</b><small>Universidad<br>Señor de Sipán</small></span>'
      }</div><div id="banda-der">${banda}</div></div></div>`;

    const w = host.getBoundingClientRect().width;
    if (w > 0) host.style.setProperty('--k', w / 1440);

    return {
      html: `<section class="diapo ${r.clase}">\n${formatearHtml(r.html)}\n</section>`,
      clase: r.clase,
      estilo: dis.estilo,
      variante,
      transicion,
    };
  };

  const extraerCuesAnimacion = d => {
    const cues = [];
    for (const it of d.items || []) if (it && it.cuando) cues.push(it.cuando);
    for (const t of d.tarjetas || []) if (t && t.cuando) cues.push(t.cuando);
    return cues;
  };

  const pintarChipsDiseno = () => {
    const chips = $('#insp-chips-diseno', contenedor);
    if (!chips || !ctx.motor || esLaminas) return;
    const dis = calcularDisenoActual();
    const nomEst = (ctx.motor.ESTILOS && ctx.motor.ESTILOS[dis.estilo]) || dis.estilo;
    const nomTr = (ctx.motor.TRANSICIONES && ctx.motor.TRANSICIONES[dis.transicion]) || dis.transicion;
    chips.innerHTML = `
      <span class="pildora lima">Estilo: ${esc(nomEst)}</span>
      <span class="pildora">Transición: ${esc(nomTr)}</span>
      ${clase.semilla != null ? `<span class="pildora mono">Semilla #${esc(clase.semilla)}</span>` : ''}
    `;
  };

  const pintarTarjetaDiapo = bloqueId => {
    const d = diaposMap.get(bloqueId);
    const grid = $('#insp-lista-diapos', contenedor);
    if (!d || !grid) return;

    const vacio = $('.insp-vacio', grid);
    if (vacio) vacio.remove();

    const indice = indiceDeBloque(bloqueId);
    const bloque = bloques.find(b => String(b.id) === String(bloqueId));
    const cues = extraerCuesAnimacion(d);

    let card = grid.querySelector(`.insp-diapo-card[data-bloque="${CSS.escape(bloqueId)}"]`);
    if (!card) {
      card = document.createElement('article');
      card.className = 'insp-diapo-card';
      card.dataset.bloque = bloqueId;
      grid.appendChild(card);
    }

    const abiertos = new Set(
      $$('details', card)
        .map((det, i) => (det.open ? i : -1))
        .filter(i => i >= 0),
    );

    card.innerHTML = `
      <div class="insp-diapo-cab">
        <span class="bloque-num">${esc(bloqueId)}</span>
        <span class="insp-tag">${esc(d.tipo || 'diapo')}</span>
        ${bloque && bloque.parte && bloque.parte !== d.tipo ? `<span class="insp-tag suave">${esc(bloque.parte)}</span>` : ''}
        <strong class="insp-diapo-tit" title="${esc(sinAsteriscos(d.titulo || ''))}">${esc(sinAsteriscos(d.titulo || '') || 'Diapositiva')}</strong>
        <button type="button" class="icono-boton insp-diapo-zoom" title="Ampliar diapositiva" aria-label="Ampliar diapositiva ${esc(bloqueId)}">${ico('ampliar', 15)}</button>
      </div>
      <div class="insp-diapo-prev"></div>
      <div class="insp-diapo-meta"></div>
      <div class="insp-diapo-detalles"></div>
    `;

    const prevSlot = $('.insp-diapo-prev', card);
    const comp = pintarSlideEnContenedor(prevSlot, d, indice);

    const metaEl = $('.insp-diapo-meta', card);
    const metaTags = [];
    if (comp && comp.variante) metaTags.push(`<span class="insp-tag">variante: ${esc(comp.variante)}</span>`);
    if (comp && comp.transicion) metaTags.push(`<span class="insp-tag">transición: ${esc(comp.transicion)}</span>`);
    if (d.imagen) metaTags.push(`<span class="insp-tag ok">con imagen: ${esc(d.imagenProveedor || 'lista')}</span>`);
    if (cues.length) {
      metaTags.push(`<span class="insp-tag lima" title="Palabras clave que disparan animaciones al hablar">animación: ${esc(cues.slice(0, 3).join(' · '))}${cues.length > 3 ? '…' : ''}</span>`);
    }
    metaEl.innerHTML = metaTags.join('');

    const htmlTexto = (comp && comp.html) || '<!-- Motor cargando -->';
    const jsonTexto = JSON.stringify(d, null, 2);
    const vozTexto = (bloque && bloque.texto) || '';

    const detWrap = $('.insp-diapo-detalles', card);
    detWrap.innerHTML = `
      <details class="insp-det">
        <summary><span>HTML animado compilado</span><em>${htmlTexto.length} chars</em></summary>
        <div class="insp-det-body">
          <button type="button" class="boton chico insp-copiar" data-copiar="html">${ico('duplicar', 13)}Copiar HTML</button>
          <pre class="insp-pre">${esc(htmlTexto)}</pre>
        </div>
      </details>
      <details class="insp-det">
        <summary><span>JSON de la diapositiva</span><em>${jsonTexto.length} chars</em></summary>
        <div class="insp-det-body">
          <button type="button" class="boton chico insp-copiar" data-copiar="json">${ico('duplicar', 13)}Copiar JSON</button>
          <pre class="insp-pre">${esc(jsonTexto)}</pre>
        </div>
      </details>
      ${
        vozTexto
          ? `<details class="insp-det">
              <summary><span>Voz del bloque (${palabras(vozTexto)} palabras)</span></summary>
              <div class="insp-det-body"><p class="insp-voz-txt">${esc(vozTexto)}</p></div>
            </details>`
          : ''
      }
    `;

    $$('details', detWrap).forEach((det, i) => {
      if (abiertos.has(i)) det.open = true;
    });
    $$('[data-copiar]', detWrap).forEach(btn => {
      btn.onclick = () => copiarTexto(btn.dataset.copiar === 'html' ? htmlTexto : jsonTexto, btn);
    });
    $('.insp-diapo-zoom', card).onclick = () => abrirZoomDiapo(bloqueId);
    prevSlot.onclick = () => abrirZoomDiapo(bloqueId);

    pintarChipsDiseno();
    actualizarContadores();
  };

  const repintarTodasLasDiapos = () => {
    const grid = $('#insp-lista-diapos', contenedor);
    if (!grid || !ordenBloques.length) return;
    grid.innerHTML = '';
    for (const id of ordenBloques) {
      if (diaposMap.has(id)) pintarTarjetaDiapo(id);
    }
    pintarChipsDiseno();
  };

  // ---- TAB 3: Imágenes IA / Cloudflare + regeneración por bloque
  const pintarTarjetaImagen = bloqueId => {
    const item = imagenesMap.get(bloqueId);
    const grid = $('#insp-lista-imgs', contenedor);
    if (!item || !grid) return;

    const vacio = $('.insp-vacio', grid);
    if (vacio) vacio.remove();

    let card = grid.querySelector(`.insp-img-card[data-img-bloque="${CSS.escape(bloqueId)}"]`);
    if (!card) {
      card = document.createElement('article');
      card.className = 'insp-img-card';
      card.dataset.imgBloque = bloqueId;
      grid.appendChild(card);
    }

    // Preservar texto editado si el usuario está escribiendo en el prompt
    const textareaPrev = $('.insp-img-prompt', card);
    const valorPrompt = textareaPrev && document.activeElement === textareaPrev ? textareaPrev.value : item.prompt || '';
    const provSelPrev = $('.insp-img-prov-sel', card)?.value || 'auto';
    const pasosSelPrev = $('.insp-img-pasos-sel', card)?.value || String(item.pasos || 6);

    const estBadge =
      item.regenerando
        ? { txt: 'Regenerando…', cls: 'trabajando' }
        : item.estado === 'ok'
          ? { txt: item.proveedor || 'Lista', cls: 'ok' }
          : item.estado === 'generando'
            ? { txt: `Generando (${item.proveedor || 'IA'})…`, cls: 'trabajando' }
            : item.estado === 'error'
              ? { txt: 'Error', cls: 'aviso' }
              : { txt: 'En cola', cls: '' };

    const metaItems = [];
    if (item.modelo) metaItems.push(`<span class="insp-tag mono">${esc(item.modelo)}</span>`);
    if (item.pasos) metaItems.push(`<span class="insp-tag mono">${item.pasos} steps</span>`);
    if (item.httpStatus) metaItems.push(`<span class="insp-tag mono ${item.httpStatus >= 400 ? 'err' : 'ok'}">HTTP ${item.httpStatus}</span>`);
    if (item.duracionMs) metaItems.push(`<span class="insp-tag mono">${fmtMs(item.duracionMs)}</span>`);
    if (item.tamanoKB) metaItems.push(`<span class="insp-tag mono">${item.tamanoKB} KB</span>`);
    if (item.origenPrompt) metaItems.push(`<span class="insp-tag lima">${esc(item.origenPrompt)}</span>`);

    const puedeRegenerar = !!slug && !item.regenerando && item.estado !== 'generando';

    card.innerHTML = `
      <div class="insp-img-cab">
        <span class="bloque-num">${esc(bloqueId)}</span>
        <span class="insp-tag">${esc(item.tipoDiapo || 'diapo')}</span>
        <strong title="${esc(item.tituloDiapo || '')}">${esc(item.tituloDiapo || `Bloque ${bloqueId}`)}</strong>
        <span class="pildora ${estBadge.cls}">${esc(estBadge.txt)}</span>
      </div>

      <div class="insp-img-marco ${item.estado === 'generando' || item.regenerando ? 'cargando' : ''}">
        ${
          item.url
            ? `<img src="${esc(item.url)}" alt="${esc(item.escenaEs || item.tituloDiapo || '')}" class="insp-img-foto">`
            : `<div class="insp-img-placeholder">
                ${item.estado === 'generando' || item.regenerando ? '<span class="anillo-carga"></span>' : ico(item.estado === 'error' ? 'alerta' : 'imagen', 24)}
                <span>${
                  item.estado === 'generando' || item.regenerando
                    ? `Enviando petición a ${esc(item.proveedor || 'Cloudflare Workers AI')}…`
                    : item.estado === 'error'
                      ? 'No se pudo generar esta imagen'
                      : 'Esperando turno en la cola…'
                }</span>
              </div>`
        }
        ${item.url ? `<button type="button" class="insp-img-zoom-btn" title="Ver imagen completa" aria-label="Ampliar imagen">${ico('ampliar', 14)}</button>` : ''}
      </div>

      <div class="insp-img-body">
        ${item.escenaEs ? `<p class="insp-img-escena"><b>Concepto visual:</b> ${esc(item.escenaEs)}</p>` : ''}
        <div class="insp-req-meta">${metaItems.join('')}</div>
        ${item.endpoint ? `<code class="insp-endpoint">${esc(item.endpoint)}</code>` : ''}
        ${item.error ? `<p class="insp-req-detalle err">${esc(item.error)}</p>` : ''}
        ${
          item.intentosFallidos && item.intentosFallidos.length
            ? `<details class="insp-det">
                <summary><span>Intentos previos / respaldos (${item.intentosFallidos.length})</span></summary>
                <div class="insp-det-body"><pre class="insp-pre">${esc(
                  item.intentosFallidos.map(x => `${x.proveedor} (HTTP ${x.httpStatus || 0}): ${x.error}`).join('\n'),
                )}</pre></div>
              </details>`
            : ''
        }

        <label class="insp-img-lbl">
          <span>Prompt exacto enviado a la IA de imágenes (en inglés · editable)</span>
          <textarea class="insp-img-prompt mono" rows="3">${esc(valorPrompt)}</textarea>
        </label>

        <div class="insp-img-controles">
          <select class="insp-img-prov-sel" aria-label="Proveedor de imagen">
            <option value="auto" ${provSelPrev === 'auto' ? 'selected' : ''}>Automático (Cloudflare / IA)</option>
            <option value="cloudflare" ${provSelPrev === 'cloudflare' ? 'selected' : ''}>Cloudflare FLUX.1</option>
            <option value="huggingface" ${provSelPrev === 'huggingface' ? 'selected' : ''}>Hugging Face FLUX.1</option>
          </select>
          <select class="insp-img-pasos-sel" aria-label="Pasos de generación">
            <option value="4" ${pasosSelPrev === '4' ? 'selected' : ''}>4 pasos (rápido)</option>
            <option value="6" ${pasosSelPrev === '6' ? 'selected' : ''}>6 pasos (equilibrado)</option>
            <option value="8" ${pasosSelPrev === '8' ? 'selected' : ''}>8 pasos (máx. detalle)</option>
          </select>
          <button type="button" class="boton chico prim insp-btn-regen" ${puedeRegenerar ? '' : 'disabled'}>
            ${ico('recargar', 14)}${item.regenerando ? 'Generando…' : slug ? 'Regenerar imagen' : 'Espera al guardado…'}
          </button>
        </div>
      </div>
    `;

    const foto = $('.insp-img-foto', card);
    const zoomBtn = $('.insp-img-zoom-btn', card);
    if (foto && item.url) foto.onclick = () => abrirZoomImagen(`Bloque ${bloqueId} · ${item.tituloDiapo || ''}`, item.url, item.prompt);
    if (zoomBtn && item.url) zoomBtn.onclick = () => abrirZoomImagen(`Bloque ${bloqueId} · ${item.tituloDiapo || ''}`, item.url, item.prompt);

    const btnRegen = $('.insp-btn-regen', card);
    if (btnRegen) {
      btnRegen.onclick = async () => {
        if (!slug) return;
        const promptNuevo = ($('.insp-img-prompt', card)?.value || '').trim();
        if (!promptNuevo) {
          aviso('Escribe un prompt para generar la imagen', true);
          return;
        }
        const proveedor = $('.insp-img-prov-sel', card)?.value || 'auto';
        const pasos = Number($('.insp-img-pasos-sel', card)?.value || 6);
        item.prompt = promptNuevo;
        item.regenerando = true;
        item.error = '';
        pintarTarjetaImagen(bloqueId);

        const reqId = `img_regen_${bloqueId}_${++seqImgReq}`;
        const reqObj = {
          id: reqId,
          categoria: 'imagen',
          etapa: `Regenerar imagen · Bloque ${bloqueId} (${item.tituloDiapo || item.tipoDiapo})`,
          intento: 1,
          proveedor: proveedor === 'cloudflare' ? 'Cloudflare Workers AI' : proveedor === 'huggingface' ? 'Hugging Face FLUX.1' : 'Proveedor automático',
          modelo: 'FLUX.1',
          endpoint: `/api/clases/${slug}/imagen-bloque`,
          parametros: { pasos },
          usuario: promptNuevo,
          estado: 'enviando',
          bloque: bloqueId,
          timestamp: Date.now(),
        };
        peticiones.push(reqObj);
        reqMap.set(reqId, reqObj);
        pintarOActualizarPeticion(reqObj);

        try {
          const r = await regenerarImagenBloque(slug, { bloque: bloqueId, prompt: promptNuevo, proveedor, pasos });
          item.regenerando = false;
          item.estado = 'ok';
          item.proveedor = r.proveedor || proveedor;
          item.modelo = r.modelo || item.modelo;
          item.endpoint = r.endpoint || item.endpoint;
          item.pasos = r.pasos || pasos;
          item.httpStatus = r.httpStatus || 200;
          item.duracionMs = r.duracionMs || 0;
          item.tamanoKB = r.tamanoKB || 0;
          item.ruta = r.ruta;
          item.url = r.url;
          item.error = '';

          imagenUrlPorBloque.set(bloqueId, r.url);
          const diapo = diaposMap.get(bloqueId);
          if (diapo) {
            diapo.imagen = r.ruta;
            diapo.imagenPrompt = promptNuevo;
            diapo.imagenProveedor = r.proveedor || '';
            pintarTarjetaDiapo(bloqueId);
          }

          Object.assign(reqObj, {
            proveedor: r.proveedor || reqObj.proveedor,
            modelo: r.modelo || reqObj.modelo,
            endpoint: r.endpoint || reqObj.endpoint,
            estado: 'ok',
            httpStatus: r.httpStatus || 200,
            duracionMs: r.duracionMs || 0,
            tamanoKB: r.tamanoKB || 0,
            urlImagen: r.url,
            detalle: `Imagen regenerada y actualizada en la diapositiva ${bloqueId}`,
            respuestaCruda: JSON.stringify(r, null, 2),
          });
          pintarOActualizarPeticion(reqObj);
          pintarTarjetaImagen(bloqueId);
          aviso(`Imagen del bloque ${bloqueId} regenerada con ${r.proveedor || 'IA'}`);
        } catch (err) {
          item.regenerando = false;
          item.error = err.message || 'No se pudo regenerar la imagen';
          Object.assign(reqObj, {
            estado: 'error',
            httpStatus: 502,
            detalle: item.error,
          });
          pintarOActualizarPeticion(reqObj);
          pintarTarjetaImagen(bloqueId);
          aviso(item.error, true);
        }
      };
    }

    actualizarContadores();
  };

  // ---- TAB 4: Guion, agenda y pronunciación
  const pintarGuion = () => {
    const wrap = $('#insp-guion-cuerpo', contenedor);
    if (!wrap) return;
    if (!bloques.length) return;

    const totalPal = bloques.reduce((s, b) => s + palabras(b.texto), 0);
    const meta = $('#insp-guion-meta', contenedor);
    if (meta) {
      meta.textContent = `${bloques.length} bloques · ${totalPal} palabras · duración estimada ≈ ${mmss(totalPal / 2.4)}`;
    }

    const pronLista = Array.isArray(pronunciacion)
      ? pronunciacion.map(p => [p.escrito, p.dice]).filter(([a]) => a)
      : Object.entries(pronunciacion || {});

    wrap.innerHTML = `
      <div class="insp-guion-grid">
        <div class="insp-guion-bloques">
          ${bloques
            .map(
              b => `
            <article class="insp-guion-item">
              <div class="insp-guion-item-cab">
                <span class="bloque-num">${esc(b.id)}</span>
                ${b.parte ? `<span class="insp-tag suave">${esc(b.parte)}</span>` : ''}
                <span class="ayuda">${palabras(b.texto)} palabras</span>
              </div>
              <p>${esc(b.texto)}</p>
            </article>`,
            )
            .join('')}
        </div>
        <aside class="insp-guion-lado">
          <div class="insp-mini-panel">
            <h4>Agenda lateral (${agenda.length})</h4>
            ${
              agenda.length
                ? `<ol class="insp-agenda-lista">${agenda
                    .map(a => `<li><span class="mono">${esc(a.desde || '—')}</span><span>${esc(a.titulo || '')}</span></li>`)
                    .join('')}</ol>`
                : '<p class="ayuda">Sin puntos de agenda.</p>'
            }
          </div>
          <div class="insp-mini-panel">
            <h4>Diccionario de pronunciación (${pronLista.length})</h4>
            ${
              pronLista.length
                ? `<dl class="insp-pron-lista">${pronLista
                    .map(([escrito, dice]) => `<div><dt class="mono">${esc(escrito)}</dt><dd>${esc(dice)}</dd></div>`)
                    .join('')}</dl>`
                : '<p class="ayuda">Sin reglas especiales de pronunciación.</p>'
            }
          </div>
        </aside>
      </div>
    `;
    actualizarContadores();
  };

  // ---- Receptor de todos los eventos SSE del servidor
  const manejarEvento = (ev, payload = {}) => {
    if (estado !== 'corriendo') return;
    if (ev === 'fase') {
      if (payload.mensaje) {
        const el = $('#insp-fase-txt', contenedor);
        if (el) el.textContent = payload.mensaje;
      }
      if (payload.paso) actualizarPasos(payload.paso);
      return;
    }

    if (ev === 'delta') {
      if (!payload.texto) return;
      textoVivo += payload.texto;
      const txtEl = $('#insp-stream-txt', contenedor);
      const boxEl = $('#insp-stream-box', contenedor);
      const metaEl = $('#insp-stream-meta', contenedor);
      if (txtEl) txtEl.textContent = textoVivo;
      if (metaEl) metaEl.textContent = `${palabras(textoVivo)} palabras recibidas en vivo`;
      if (boxEl) boxEl.scrollTop = boxEl.scrollHeight;
      actualizarContadores();
      return;
    }

    if (ev === 'peticion_ia') {
      const req = {
        id: payload.id || `ia_${Date.now()}_${peticiones.length}`,
        categoria: 'llm',
        etapa: payload.etapa || 'Consulta IA',
        intento: payload.intento || 1,
        proveedor: payload.proveedor || 'IA',
        modelo: payload.modelo || '',
        endpoint: payload.endpoint || '',
        parametros: payload.parametros || {},
        sistema: payload.sistema || '',
        usuario: payload.usuario || '',
        estado: 'enviando',
        httpStatus: 0,
        duracionMs: 0,
        tokens: null,
        cortada: false,
        detalle: '',
        respuestaCruda: '',
        timestamp: Date.now(),
      };
      peticiones.push(req);
      reqMap.set(req.id, req);
      pintarOActualizarPeticion(req);
      return;
    }

    if (ev === 'respuesta_ia') {
      const req = reqMap.get(payload.id);
      if (!req) return;
      req.estado = payload.estado || 'ok';
      req.httpStatus = payload.httpStatus ?? req.httpStatus;
      req.duracionMs = payload.duracionMs ?? req.duracionMs;
      if (payload.tokens) req.tokens = payload.tokens;
      req.cortada = !!payload.cortada;
      if (payload.detalle) req.detalle = payload.detalle;
      if (payload.respuestaCruda) req.respuestaCruda = payload.respuestaCruda;
      pintarOActualizarPeticion(req);
      return;
    }

    if (ev === 'guion_listo') {
      if (payload.tema) clase.tema = payload.tema;
      bloques = Array.isArray(payload.bloques) ? payload.bloques : [];
      agenda = Array.isArray(payload.agenda) ? payload.agenda : [];
      pronunciacion = payload.pronunciacion || [];
      clase.bloques = bloques;
      clase.agenda = agenda;
      pintarGuion();
      return;
    }

    if (ev === 'diapositiva') {
      const d = payload.diapo;
      if (!d) return;
      const bId = String(payload.bloque || d.bloque || dos(ordenBloques.length + 1));
      d.bloque = bId;
      if (!ordenBloques.includes(bId)) ordenBloques.push(bId);
      diaposMap.set(bId, d);
      pintarTarjetaDiapo(bId);
      return;
    }

    if (ev === 'diapositivas_listas') {
      if (payload.clase) {
        clase = { ...clase, ...payload.clase };
        bloques = Array.isArray(clase.bloques) ? clase.bloques : bloques;
        agenda = Array.isArray(clase.agenda) ? clase.agenda : agenda;
        pronunciacion = clase.pronunciacion || pronunciacion;
        ordenBloques.length = 0;
        diaposMap.clear();
        for (const d of clase.diapositivas || []) {
          const bId = String(d.bloque || dos(ordenBloques.length + 1));
          d.bloque = bId;
          ordenBloques.push(bId);
          diaposMap.set(bId, d);
        }
        pintarGuion();
        repintarTodasLasDiapos();
      }
      return;
    }

    if (ev === 'imagen_plan') {
      imagenPlan = payload;
      const chipsImg = $('#insp-chips-img', contenedor);
      if (chipsImg) {
        chipsImg.innerHTML = `
          <span class="pildora lima">${payload.conDirectorIA ? 'Director de arte IA activo' : 'Prompts locales'}</span>
          <span class="pildora">Estilo: ${esc(payload.estilo || 'vibrante')}</span>
          <span class="pildora">${esc(payload.proveedorPrincipal || 'IA')}</span>
        `;
      }
      for (const it of payload.items || []) {
        const bId = String(it.bloque);
        imagenesMap.set(bId, {
          id: it.id,
          bloque: bId,
          orden: it.orden,
          tipoDiapo: it.tipoDiapo,
          tituloDiapo: it.tituloDiapo,
          escenaEs: it.escenaEs || '',
          prompt: it.prompt || '',
          origenPrompt: it.origenPrompt || '',
          consultas: it.consultas || [],
          estado: 'en_cola',
          proveedor: '',
          modelo: '',
          endpoint: '',
          pasos: null,
          httpStatus: 0,
          duracionMs: 0,
          tamanoKB: 0,
          ruta: '',
          url: '',
          error: '',
          intentosFallidos: [],
          regenerando: false,
        });
        pintarTarjetaImagen(bId);
      }
      return;
    }

    if (ev === 'imagen_peticion') {
      const bId = String(payload.bloque || '');
      const existente = imagenesMap.get(bId) || {
        id: payload.id || `img_${bId}`,
        bloque: bId,
        orden: payload.orden || 0,
        tipoDiapo: payload.tipoDiapo || '',
        tituloDiapo: payload.tituloDiapo || '',
        escenaEs: payload.escenaEs || '',
        prompt: payload.prompt || '',
        intentosFallidos: [],
        regenerando: false,
      };
      Object.assign(existente, {
        estado: 'generando',
        proveedor: payload.proveedor || existente.proveedor,
        modelo: payload.modelo || existente.modelo,
        endpoint: payload.endpoint || existente.endpoint,
        pasos: payload.pasos || existente.pasos,
        prompt: payload.prompt || existente.prompt,
      });
      imagenesMap.set(bId, existente);
      pintarTarjetaImagen(bId);

      // También registrar esta llamada exacta en el timeline unificado de Peticiones IA
      const reqId = `${payload.id || `img_${bId}`}_try_${++seqImgReq}`;
      ultimoReqImgPorBloque.set(bId, reqId);
      const req = {
        id: reqId,
        categoria: 'imagen',
        etapa: `Imagen bloque ${bId} · ${payload.tituloDiapo || payload.tipoDiapo || 'Diapositiva'}`,
        intento: (existente.intentosFallidos?.length || 0) + 1,
        proveedor: payload.proveedor || 'Imagen IA',
        modelo: payload.modelo || '',
        endpoint: payload.endpoint || '',
        parametros: payload.pasos ? { pasos: payload.pasos } : {},
        sistema: payload.escenaEs ? `Concepto visual: ${payload.escenaEs}` : '',
        usuario: payload.prompt || '',
        estado: 'enviando',
        httpStatus: 0,
        duracionMs: 0,
        tamanoKB: 0,
        bloque: bId,
        timestamp: Date.now(),
      };
      peticiones.push(req);
      reqMap.set(reqId, req);
      pintarOActualizarPeticion(req);
      return;
    }

    if (ev === 'imagen_resultado') {
      const bId = String(payload.bloque || '');
      const item = imagenesMap.get(bId);
      const reqId = ultimoReqImgPorBloque.get(bId);
      const req = reqId ? reqMap.get(reqId) : null;

      if (payload.parcial && !payload.ok) {
        if (item) {
          item.intentosFallidos = [...(item.intentosFallidos || []), { proveedor: payload.proveedor, httpStatus: payload.httpStatus, error: payload.error }];
          pintarTarjetaImagen(bId);
        }
        if (req) {
          Object.assign(req, {
            estado: 'reintento',
            httpStatus: payload.httpStatus || 0,
            duracionMs: payload.duracionMs || 0,
            detalle: `${payload.proveedor || 'Proveedor'} falló (${payload.error || 'error'}): probando respaldo…`,
          });
          pintarOActualizarPeticion(req);
        }
        return;
      }

      if (item) {
        Object.assign(item, {
          estado: payload.ok ? 'ok' : 'error',
          proveedor: payload.proveedor || item.proveedor,
          modelo: payload.modelo || item.modelo,
          endpoint: payload.endpoint || item.endpoint,
          pasos: payload.pasos || item.pasos,
          httpStatus: payload.httpStatus || (payload.ok ? 200 : 0),
          duracionMs: payload.duracionMs || item.duracionMs,
          tamanoKB: payload.tamanoKB || item.tamanoKB,
          ruta: payload.ruta || item.ruta,
          url: payload.url || item.url,
          error: payload.ok ? '' : payload.error || 'No se pudo obtener imagen',
          intentosFallidos: payload.intentosFallidos || item.intentosFallidos,
        });
        pintarTarjetaImagen(bId);
      }

      if (req) {
        Object.assign(req, {
          estado: payload.ok ? 'ok' : 'error',
          proveedor: payload.proveedor || req.proveedor,
          modelo: payload.modelo || req.modelo,
          endpoint: payload.endpoint || req.endpoint,
          httpStatus: payload.httpStatus || (payload.ok ? 200 : 0),
          duracionMs: payload.duracionMs || 0,
          tamanoKB: payload.tamanoKB || 0,
          urlImagen: payload.ok ? payload.url : '',
          detalle: payload.ok
            ? `Imagen guardada en ${payload.ruta || 'laminas/'} (${payload.tamanoKB || '?'} KB)`
            : payload.error || 'No se pudo generar la imagen',
          respuestaCruda: JSON.stringify(payload, null, 2),
        });
        pintarOActualizarPeticion(req);
      }

      if (payload.ok && payload.url) {
        imagenUrlPorBloque.set(bId, payload.url);
        const diapo = diaposMap.get(bId);
        if (diapo) {
          diapo.imagen = payload.ruta || diapo.imagen;
          diapo.imagenPrompt = payload.prompt || diapo.imagenPrompt;
          diapo.imagenProveedor = payload.proveedor || diapo.imagenProveedor;
          pintarTarjetaDiapo(bId);
        }
      }
    }
  };

  // ---- Estado final (listo o error)
  const marcarListo = resultado => {
    estado = 'listo';
    clearInterval(reloj);
    $('#insp-shell', contenedor)?.setAttribute('aria-busy', 'false');
    resultadoFinal = resultado || {};
    slug = resultadoFinal.slug || '';

    if (resultadoFinal.clase) {
      clase = { ...clase, ...resultadoFinal.clase };
      bloques = Array.isArray(clase.bloques) ? clase.bloques : bloques;
      agenda = Array.isArray(clase.agenda) ? clase.agenda : agenda;
      pronunciacion = clase.pronunciacion || pronunciacion;
      ordenBloques.length = 0;
      diaposMap.clear();
      for (const d of clase.diapositivas || []) {
        const bId = String(d.bloque || dos(ordenBloques.length + 1));
        d.bloque = bId;
        ordenBloques.push(bId);
        diaposMap.set(bId, d);
        if (d.imagen && !imagenUrlPorBloque.has(bId) && slug) {
          imagenUrlPorBloque.set(bId, `/clases/${slug}/${d.imagen}?v=${Date.now()}`);
        }
      }
      pintarGuion();
      repintarTodasLasDiapos();
    }

    // Habilitar los botones "Regenerar imagen" ahora que ya existe `slug`
    for (const bId of imagenesMap.keys()) pintarTarjetaImagen(bId);

    const ind = $('#insp-indicador', contenedor);
    if (ind) {
      ind.className = 'insp-indicador listo';
      ind.innerHTML = ico('check', 18);
      ind.setAttribute('aria-label', 'Generación completada');
    }
    const tit = $('#insp-titulo', contenedor);
    if (tit) tit.textContent = 'Clase generada · lista para revisar';
    const fase = $('#insp-fase-txt', contenedor);
    if (fase) {
      const nImgs = resultadoFinal.imagenesAuto || [...imagenesMap.values()].filter(x => x.estado === 'ok').length;
      fase.textContent = esLaminas
        ? `Listo en ${mmss((Date.now() - inicio) / 1000)}. Revisa el registro y abre el editor cuando quieras.`
        : `Listo en ${mmss((Date.now() - inicio) / 1000)} · ${diaposMap.size} diapositivas HTML${nImgs ? ` y ${nImgs} imágenes` : ''}. Puedes inspeccionar todo o regenerar imágenes antes de abrir el editor.`;
    }
    const cursor = $('#insp-cursor', contenedor);
    if (cursor) cursor.remove();
    const liveDot = $('#insp-live-dot', contenedor);
    if (liveDot) liveDot.classList.add('parado');

    actualizarPasos(pasosDef[pasosDef.length - 1][0]);

    const banner = $('#insp-banner', contenedor);
    if (banner) {
      if (resultadoFinal.aviso) {
        banner.className = 'insp-banner aviso';
        banner.innerHTML = `${ico('alerta', 16)}<span>${esc(resultadoFinal.aviso)}</span>`;
      } else {
        banner.className = 'insp-banner ok';
        banner.innerHTML = `${ico('check', 16)}<span>Todo el proceso terminó sin ocultar ningún paso. Revisa las pestañas <b>HTML animado</b> e <b>Imágenes IA / Cloudflare</b> o pasa directo al editor.</span>`;
      }
    }

    const acc = $('#insp-acciones-cab', contenedor);
    if (acc) {
      const proy = resultadoFinal.proyecto || (clase && clase.proyecto);
      const proyId = proy && proy.id ? proy.id : '';
      const proySes = resultadoFinal.sesion || (proy && proy.sesion) || 1;
      acc.innerHTML = `
        <button type="button" class="boton chico" id="insp-btn-volver">${ico('izq', 14)}Volver al formulario</button>
        ${proyId ? `<a class="boton chico" href="#/proyecto/${esc(proyId)}" id="insp-btn-proy">${ico('capas', 14)}Ver proyecto (S${dos(proySes)})</a>` : ''}
        <button type="button" class="boton prim" id="insp-btn-abrir">${ico('der', 15)}Abrir en el editor</button>
      `;
      $('#insp-btn-volver', acc).onclick = () => alVolver();
      $('#insp-btn-abrir', acc).onclick = () => alAbrirEditor(slug);
    }

    actualizarContadores();
  };

  const marcarDetenida = () => {
    if (estado !== 'corriendo') return;
    estado = 'detenida';
    clearInterval(reloj);
    $('#insp-shell', contenedor)?.setAttribute('aria-busy', 'false');
    const ind = $('#insp-indicador', contenedor);
    if (ind) {
      ind.className = 'insp-indicador detenida';
      ind.innerHTML = ico('pausa', 18);
      ind.setAttribute('aria-label', 'Generación detenida');
    }
    const tit = $('#insp-titulo', contenedor);
    if (tit) tit.textContent = 'Generación detenida';
    const fase = $('#insp-fase-txt', contenedor);
    if (fase) fase.textContent = 'Se canceló la petición. Puedes volver al formulario cuando quieras.';
    $('#insp-cursor', contenedor)?.remove();
    $('#insp-live-dot', contenedor)?.classList.add('parado');

    const banner = $('#insp-banner', contenedor);
    if (banner) {
      banner.className = 'insp-banner aviso';
      banner.innerHTML = `${ico('pausa', 16)}<span>Detuviste la generación. Los avances que ya llegaron siguen visibles en este panel.</span>`;
    }
    const acc = $('#insp-acciones-cab', contenedor);
    if (acc) {
      acc.innerHTML = `<button type="button" class="boton chico" id="insp-btn-volver">${ico('izq', 14)}Volver al formulario</button>`;
      $('#insp-btn-volver', acc).onclick = () => alVolver();
    }
  };

  const marcarError = mensaje => {
    estado = 'error';
    clearInterval(reloj);
    $('#insp-shell', contenedor)?.setAttribute('aria-busy', 'false');
    const ind = $('#insp-indicador', contenedor);
    if (ind) {
      ind.className = 'insp-indicador error';
      ind.innerHTML = ico('alerta', 18);
      ind.setAttribute('aria-label', 'Error de generación');
    }
    const tit = $('#insp-titulo', contenedor);
    if (tit) tit.textContent = 'No se pudo completar la creación';
    const fase = $('#insp-fase-txt', contenedor);
    if (fase) fase.textContent = mensaje || 'Ocurrió un error al consultar la IA.';
    const cursor = $('#insp-cursor', contenedor);
    if (cursor) cursor.remove();
    const liveDot = $('#insp-live-dot', contenedor);
    if (liveDot) liveDot.classList.add('parado');

    const banner = $('#insp-banner', contenedor);
    if (banner) {
      banner.className = 'insp-banner error';
      banner.innerHTML = `${ico('alerta', 16)}<span>${esc(mensaje || 'Error desconocido')}. Revisa el detalle técnico exacto en las peticiones de abajo.</span>`;
    }

    const acc = $('#insp-acciones-cab', contenedor);
    if (acc) {
      acc.innerHTML = `<button type="button" class="boton prim" id="insp-btn-volver">${ico('izq', 14)}Volver al formulario y corregir</button>`;
      $('#insp-btn-volver', acc).onclick = () => alVolver();
    }
  };

  const destruir = () => {
    clearInterval(reloj);
    escalador.disconnect();
  };

  const btnDetener = $('#insp-btn-detener', contenedor);
  if (btnDetener) {
    btnDetener.onclick = () => {
      if (estado !== 'corriendo') return;
      marcarDetenida();
      alDetener();
    };
  }

  return {
    manejarEvento,
    marcarListo,
    marcarDetenida,
    marcarError,
    destruir,
    cambiarTab,
  };
}
