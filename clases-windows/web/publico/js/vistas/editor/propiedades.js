import { $, $$, esc, mmss, dos, palabras, crecer } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { TIPOS, PALABRAS_POR_SEG } from '../../core/constantes.js';
import { aviso, sugerirUrlApp } from '../../core/ui.js';
import { enlazarDictado } from '../../core/dictado.js';
import { imagenAJpg, blobDe } from '../../core/archivos.js';
import { abrirEstudioImagen } from '../../componentes/estudio-imagen.js';
import { guardarImagenClase, subirArchivoClase } from '../../api/clases.api.js';
import { hooks, nombreTipo, sucio, programarEscena, resumenEfectos, urlLamina } from './estado-editor.js';
import {
  seleccionar,
  pintarPistas,
  pintarMiniaturas,
  actualizarClip,
  duplicarBloque,
  quitarBloque,
  dividirBloque,
} from './linea-tiempo.js';

/**
 * Inspector de propiedades del bloque seleccionado (texto de voz, tipo de diapositiva, lámina y campos).
 */
const CON_TEXTO = 'portada pregunta idea definicion temario lista pasos ruta flujo codigo comparacion tarjetas dato cierre';
const CON_FOTO_INTEGRADA = 'portada pregunta idea definicion lista ruta';

export function edDiapo(d, i) {
  const ed = ctx.editor;
  d = d || {};
  const lineas = (arr, f) => (arr || []).map(f).join('\n');
  const campo = (tipos, html) => `<div data-tipos="${tipos}">${html}</div>`;
  const inp = (k, v, ph = '') => `<input type="text" id="${k}-${i}" data-k="${k}" value="${esc(v)}" placeholder="${esc(ph)}">`;
  const lbl = (k, texto, ayuda = '') => `<label for="${k}-${i}">${texto}${ayuda ? ` <span class="ayuda">${ayuda}</span>` : ''}</label>`;
  const tipos = TIPOS.filter(([v]) => v !== 'imagen' || d.tipo === 'imagen');
  return `<div class="diapo-ed">
    ${lbl('tipo', ed.laminas ? 'Lámina o diapositiva' : 'Diapositiva')}
    <select id="tipo-${i}" data-k="tipo">${tipos.map(([v, n]) => `<option value="${v}" ${v === (d.tipo || '') ? 'selected' : ''}>${n}</option>`).join('')}</select>
    ${
      d.tipo === 'imagen'
        ? campo(
            'imagen',
            `<input type="hidden" data-k="imagen" value="${esc(d.imagen)}">
      <input type="hidden" data-k="efectos" value="${esc(JSON.stringify(d.efectos || []))}">
      <p class="ayuda" style="margin:10px 0 0" data-resumen-efectos>${resumenEfectos(d.efectos)}</p>
      ${(d.efectos || []).length ? `<button type="button" class="boton chico" data-quitar-efectos style="margin-top:6px">${ico('x', 14)}Quitar efectos</button>` : ''}
      <button type="button" class="boton chico prim" data-obtener-lamina style="margin-top:10px;width:100%">${ico('camara', 14)}Capturar web / generar con IA</button>
      <label class="soltar chico" style="margin-top:8px"><input type="file" data-lamina accept="image/png,image/jpeg,image/webp">
        <span class="modo-ico">${ico('imagen', 16)}</span><span><b>Reemplazar esta lámina</b><small>${esc(d.imagen)} · PNG o JPG</small></span></label>`,
          )
        : `<input type="hidden" data-k="imagen" value="${esc(d.imagen || '')}">
          <input type="hidden" data-k="imagenPrompt" value="${esc(d.imagenPrompt || '')}">
          <input type="hidden" data-k="imagenEscena" value="${esc(d.imagenEscena || '')}">
          <input type="hidden" data-k="imagenProveedor" value="${esc(d.imagenProveedor || '')}">
          ${campo(
            CON_FOTO_INTEGRADA,
            d.imagen
              ? `<div class="foto-int-box">
                  <img class="foto-int-thumb" src="${esc(urlLamina(d.imagen))}" alt="">
                  <div class="foto-int-info">
                    <b>Foto integrada${d.imagenProveedor ? ` · ${esc(d.imagenProveedor)}` : ''}</b>
                    ${d.imagenEscena ? `<small class="ayuda" style="display:block;margin:2px 0 4px">${esc(d.imagenEscena)}</small>` : ''}
                    <div class="foto-int-acc">
                      <button type="button" class="boton chico" data-foto-integrada>${ico('imagen', 13)}Cambiar / editar prompt</button>
                      <button type="button" class="boton chico fantasma" data-quitar-foto>${ico('x', 13)}Quitar</button>
                    </div>
                  </div>
                </div>`
              : `<button type="button" class="boton chico" data-foto-integrada style="margin-top:8px;width:100%">${ico('imagen', 14)}Agregar foto integrada a esta diapositiva</button>`,
          )}`
    }
    ${campo(CON_TEXTO, `${lbl('kicker', 'Etiqueta superior')}${inp('kicker', d.kicker, 'Ej.: Paso 1 · El DNS')}`)}
    ${campo(`${CON_TEXTO} logo`, `${lbl('titulo', d.tipo === 'logo' ? 'Despedida' : 'Título', 'máx. 7 palabras · *clave* destacada')}${inp('titulo', d.titulo, d.tipo === 'logo' ? '¡Nos vemos en la *próxima sesión*!' : 'Ej.: Semántica = *significado*')}`)}
    ${campo(`${CON_TEXTO} logo`, `${lbl('sub', d.tipo === 'logo' ? 'Firma' : d.tipo === 'definicion' ? 'Definición o logro' : 'Subtítulo')}${inp('sub', d.sub, d.tipo === 'logo' ? 'SIPANCITOBOT · Asistente docente IA' : '')}`)}
    ${campo(
      'portada idea definicion cierre',
      `${lbl('icono', 'Icono', 'vacío = lo elige según el texto')}<select id="icono-${i}" data-k="icono">
      <option value="">Automático</option>${(ctx.motor ? ctx.motor.NOMBRES_ICONOS : d.icono ? [d.icono] : []).map(n => `<option value="${n}" ${n === d.icono ? 'selected' : ''}>${n}</option>`).join('')}</select>`,
    )}
    ${
      ctx.motor
        ? Object.entries(ctx.motor.VARIANTES)
            .map(([t, vs]) =>
              campo(
                t,
                `${lbl(`variante-${t}`, 'Variante', 'automática = la elige «Otro diseño»')}
      <select id="variante-${t}-${i}" data-k="variante-${t}"><option value="">Automática</option>${Object.entries(vs)
                  .map(([v, n]) => `<option value="${v}" ${d.tipo === t && d.variante === v ? 'selected' : ''}>${n}</option>`)
                  .join('')}</select>`,
              ),
            )
            .join('')
        : ''
    }
    ${campo('dato', `${lbl('dato', 'Dato grande')}${inp('dato', d.dato, 'Ej.: 404')}`)}
    ${campo('portada definicion', `${lbl('chips', 'Etiquetas', 'una por línea')}<textarea id="chips-${i}" data-k="chips" rows="3">${esc(lineas(d.items, x => x.texto))}</textarea>`)}
    ${campo('ruta', `${lbl('app', 'Aplicación', 'se ve en la barra de la ventana')}${inp('app', d.app, 'Ej.: Gmail · Configuración')}`)}
    ${campo('lista pasos temario ruta cierre', `${lbl('items', d.tipo === 'ruta' ? 'Botones o menús, en orden' : 'Puntos', 'uno por línea · «texto | palabra que dice la voz | icono»')}
      <textarea id="items-${i}" data-k="items" rows="4">${esc(lineas(d.items, x => [x.texto, x.cuando, x.icono].join(' | ').replace(/( \| )+$/, '')))}</textarea>`)}
    ${campo('codigo', `${lbl('archivo', 'Nombre de la ventana', 'opcional')}${inp('archivo', d.archivo, 'Ej.: index.html · Buscar en Gmail')}
      ${lbl('codigo', 'Código o texto', 'máx. 14 líneas')}<textarea id="codigo-${i}" class="mono" data-k="codigo" rows="7" spellcheck="false">${esc(d.codigo)}</textarea>`)}
    ${campo(
      'comparacion',
      `<div class="campos2"><div>${lbl('izq_etiqueta', 'Izquierda · etiqueta')}${inp('izq_etiqueta', d.izq && d.izq.etiqueta, 'SIN')}
      ${lbl('izq_titulo', 'Izquierda · título')}${inp('izq_titulo', d.izq && d.izq.titulo)}${lbl('izq_texto', 'Izquierda · texto')}${inp('izq_texto', d.izq && d.izq.texto)}</div>
      <div>${lbl('der_etiqueta', 'Derecha · etiqueta')}${inp('der_etiqueta', d.der && d.der.etiqueta, 'CON')}${lbl('der_titulo', 'Derecha · título')}${inp('der_titulo', d.der && d.der.titulo)}
      ${lbl('der_texto', 'Derecha · texto')}${inp('der_texto', d.der && d.der.texto)}</div></div>
      ${['izq', 'der'].flatMap(l => ['cuando', 'icono'].map(k => `<input type="hidden" data-k="${l}_${k}" value="${esc((d[l] && d[l][k]) || '')}">`)).join('')}`,
    )}
    ${campo('tarjetas flujo', `${lbl('tarjetas', d.tipo === 'flujo' ? 'Etapas, en orden' : 'Tarjetas', 'una por línea: «título | texto | palabra | icono»')}
      <textarea id="tarjetas-${i}" data-k="tarjetas" rows="4">${esc(lineas(d.tarjetas, x => [x.titulo, x.texto, x.cuando, x.icono].join(' | ').replace(/( \| )+$/, '')))}</textarea>`)}
    ${campo('cierre', `${lbl('reto', 'Reto', 'opcional · se ve en una tarjeta oscura')}${inp('reto', d.reto, 'Ej.: Crea tu firma y dos etiquetas')}`)}
    ${campo('cierre', `${lbl('despedida', 'Despedida')}${inp('despedida', d.despedida, '¡Nos vemos en la próxima clase!')}`)}
    ${campo('pregunta idea definicion temario lista pasos ruta flujo codigo comparacion tarjetas dato cierre logo', `${lbl('nota', 'Nota al pie', 'opcional')}${inp('nota', d.nota)}`)}
  </div>`;
}

export function visibles(edEl) {
  const tipo = $('[data-k=tipo]', edEl).value;
  $$('[data-tipos]', edEl).forEach(x => x.classList.toggle('oculto', !tipo || !x.dataset.tipos.split(' ').includes(tipo)));
}

export function leerDiapo(edEl) {
  const v = k => {
    const el = $(`[data-k=${k}]`, edEl);
    return el ? el.value.trim() : '';
  };
  const tipo = v('tipo');
  if (!tipo) return null;
  if (tipo === 'imagen') {
    let efectos = [];
    try {
      efectos = JSON.parse(v('efectos') || '[]');
    } catch {
      /* sin efectos */
    }
    return { tipo, imagen: v('imagen'), ...(efectos.length ? { efectos } : {}) };
  }
  const partes = l => l.split('|').map(x => x.trim());
  const filas = k => v(k).split('\n').map(x => x.trim()).filter(Boolean);
  const imagenIntegrada = v('imagen');
  const imagenPrompt = v('imagenPrompt');
  const imagenEscena = v('imagenEscena');
  const imagenProveedor = v('imagenProveedor');
  const d = {
    tipo,
    ...(imagenIntegrada ? { imagen: imagenIntegrada } : {}),
    ...(imagenIntegrada && imagenPrompt ? { imagenPrompt } : {}),
    ...(imagenIntegrada && imagenEscena ? { imagenEscena } : {}),
    ...(imagenIntegrada && imagenProveedor ? { imagenProveedor } : {}),
    variante: v(`variante-${tipo}`),
    kicker: v('kicker'),
    titulo: v('titulo'),
    sub: v('sub'),
    nota: v('nota'),
    icono: v('icono'),
    dato: v('dato'),
    reto: v('reto'),
    despedida: v('despedida'),
    archivo: v('archivo'),
    app: v('app'),
    codigo: $('[data-k=codigo]', edEl).value,
  };
  const conIcono = icono => (icono ? { icono } : {});
  d.items = ['portada', 'definicion'].includes(tipo)
    ? filas('chips').map(texto => ({ texto, cuando: '' }))
    : filas('items').map(l => {
        const [texto, cuando = '', icono = ''] = partes(l);
        return { texto, cuando, ...conIcono(icono) };
      });
  d.tarjetas = filas('tarjetas').map(l => {
    const [titulo, texto = '', cuando = '', icono = ''] = partes(l);
    return { titulo, texto, cuando, ...conIcono(icono) };
  });
  const lado = l => ({
    etiqueta: v(`${l}_etiqueta`),
    titulo: v(`${l}_titulo`),
    texto: v(`${l}_texto`),
    cuando: v(`${l}_cuando`),
    ...conIcono(v(`${l}_icono`)),
  });
  d.izq = lado('izq');
  d.der = lado('der');
  return d;
}

export async function reemplazarLamina(i, archivo) {
  const ed = ctx.editor;
  const it = ed && ed.items[i];
  if (!archivo || !it || !it.diapo || it.diapo.tipo !== 'imagen') return;
  try {
    const nombre = it.diapo.imagen.replace(/\.(png|webp)$/, '.jpg');
    await subirArchivoClase(ed.slug, nombre, await blobDe(await imagenAJpg(archivo)));
    if (nombre !== it.diapo.imagen) {
      it.diapo.imagen = nombre;
      sucio();
    }
    ed.version = Date.now();
    pintarMiniaturas();
    pintarProps();
    programarEscena(0);
    aviso('Lámina reemplazada');
  } catch (e) {
    aviso(`No se pudo reemplazar la lámina: ${e.message}`, true);
  }
}

export function abrirFotoIntegrada(i = ctx.editor ? ctx.editor.sel : 0) {
  const edObj = ctx.editor;
  const it = edObj && edObj.items[i];
  if (!edObj || !it) return;
  const tema = edObj.clase.tema || '';
  const dActual = it.diapo || {};
  const promptSug =
    dActual.imagenPrompt ||
    `Editorial photography focused on "${dActual.titulo || tema}" (${it.texto.slice(0, 120)}), authentic natural studio lighting, no empty white offices, no potted plants, no readable text, no letters, no watermarks.`;
  abrirEstudioImagen({
    titulo: `Foto integrada · bloque ${dos(i + 1)}`,
    promptInicial: promptSug,
    consultaInicial: dActual.app || dActual.titulo || tema,
    urlSugerida: sugerirUrlApp(`${dActual.app || ''} ${tema} ${it.texto}`),
    tabInicial: dActual.imagenPrompt
      ? 'ia'
      : dActual.app || /gmail|drive|windows|excel|word|navegador|clic/i.test(`${dActual.tipo || ''} ${it.texto}`)
        ? 'captura'
        : 'ia',
    alElegir: async (dataUrl, _info, meta = {}) => {
      const base = String(it.id || dos(i + 1)).replace(/[^a-z0-9_-]/gi, '') || dos(i + 1);
      const destino = dActual.imagen || `laminas/auto_${base}.png`;
      const res = await guardarImagenClase(edObj.slug, destino, dataUrl);
      it.diapo = {
        ...(it.diapo || {}),
        imagen: res.ruta,
        ...(meta.prompt ? { imagenPrompt: meta.prompt } : {}),
        ...(meta.proveedor ? { imagenProveedor: meta.proveedor } : {}),
      };
      edObj.version = Date.now();
      sucio({ corte: true });
      pintarProps();
      pintarMiniaturas();
      programarEscena(0);
      aviso('Foto integrada actualizada');
    },
  });
}

export function pintarProps() {
  const edObj = ctx.editor;
  const p = $('#props');
  if (!p || !edObj) return;
  const i = edObj.sel;
  const it = edObj.items[i];
  if (!it) {
    p.innerHTML = '<p class="props-vacio">Esta clase no tiene bloques.</p>';
    return;
  }
  const fijo = !edObj.plantillas;
  const [a, z] = edObj.ts[i];
  p.innerHTML = `
    <header class="props-cab">
      <div class="props-tit">
        <span class="props-num">Bloque ${dos(i + 1)} de ${edObj.items.length} · <span id="props-tiempo">${mmss(a)} – ${mmss(z)}</span></span>
        <h2 id="props-tipo">${esc(fijo ? 'Diapositiva programada' : it.diapo && it.diapo.tipo ? nombreTipo(it.diapo) : 'Sigue la diapositiva anterior')}</h2>
      </div>
      <div class="props-nav">
        <button class="icono-boton" id="pr-ant" aria-label="Bloque anterior (↑)" title="Bloque anterior (↑)" data-tip="Bloque anterior · ↑" data-tip-pos="abajo" ${i ? '' : 'disabled'}>${ico('izq', 18)}</button>
        <button class="icono-boton" id="pr-sig" aria-label="Bloque siguiente (↓)" title="Bloque siguiente (↓)" data-tip="Bloque siguiente · ↓" data-tip-pos="abajo-der" ${i < edObj.items.length - 1 ? '' : 'disabled'}>${ico('der', 18)}</button>
        <button class="icono-boton ed2-solo-movil" id="props-cerrar" aria-label="Cerrar propiedades" title="Cerrar">${ico('x', 18)}</button>
      </div>
    </header>
    <div class="props-cuerpo">
      <section class="props-sec">
        <div class="props-sec-cab"><label for="props-texto">${ico('mic', 14)}Lo que dice la voz</label>
          <div class="props-cab-der"><button type="button" class="icono-boton mic-btn" data-dictar="#props-texto" aria-pressed="false" aria-label="Dictar bloque por voz" title="Dictar por voz (Google)">${ico('mic', 15)}</button><span class="pildora contador" id="props-cuenta"></span></div></div>
        <textarea id="props-texto" rows="4" placeholder="Escribe lo que dirá el avatar en este bloque">${esc(it.texto)}</textarea>
        <p class="ayuda props-voz" id="props-voz"></p>
      </section>
      ${
        fijo
          ? `<div class="aviso-caja">${ico('info')}<span>Esta clase usa <b>diapositivas programadas</b> (código). Puedes corregir lo que dice la voz, pero no cambiar las diapositivas.</span></div>`
          : `
      <section class="props-sec">
        <div class="props-sec-cab"><span class="props-sec-tit">${ico('capas', 14)}${edObj.laminas ? 'Lámina o diapositiva' : 'Diapositiva'}</span>
          <div class="props-cab-der">
            <button type="button" class="boton chico fantasma" id="pr-imagen" title="Poner una foto real, captura web/Windows o imagen IA en este bloque">${ico('imagen', 14)}Imagen</button>
            <button type="button" class="boton chico fantasma" id="pr-plantillas">${ico('capas', 14)}Plantillas</button>
          </div>
        </div>
        ${edDiapo(it.diapo, i)}
      </section>
      <section class="props-sec props-acciones">
        <button class="boton chico" id="pr-dividir" title="Dividir en el cabezal (S)" data-tip="Dividir · S">${ico('tijera', 14)}Dividir</button>
        <button class="boton chico" id="pr-duplicar" title="Duplicar bloque (Ctrl+D)" data-tip="Duplicar · Ctrl+D">${ico('duplicar', 14)}Duplicar</button>
        <button class="boton chico peligro" id="pr-quitar" title="Quitar bloque (Suprimir)" data-tip="Quitar · Suprimir" data-tip-pos="arriba-der">${ico('basura', 14)}Quitar</button>
      </section>`
      }
    </div>`;

  $('#pr-ant').onclick = () => seleccionar(i - 1, true);
  $('#pr-sig').onclick = () => seleccionar(i + 1, true);
  const cerrarProps = $('#props-cerrar');
  if (cerrarProps) cerrarProps.onclick = () => hooks.abrirPropsMovil(false);
  const numEdit = $('#tl-editar-num');
  if (numEdit) numEdit.textContent = dos(i + 1);

  const tx = $('#props-texto');
  const contar = () => {
    const n = palabras(it.texto);
    const c = $('#props-cuenta');
    c.textContent = n ? `${n} palabras · ${Math.round(n / PALABRAS_POR_SEG)} s${n > 60 ? ' · muy largo' : ''}` : 'Vacío';
    c.className = `pildora contador ${n > 60 || n === 0 ? 'mal' : n < 15 ? 'aviso' : ''}`;
    c.title = n > 60 ? 'Divide este bloque en dos' : '';
    const v = $('#props-voz');
    v.textContent = !edObj.voz ? '' : edObj.voz.textos[it.id] === it.texto ? 'La voz de este bloque está al día.' : 'Este texto cambió: genera la voz otra vez para oírlo.';
  };
  contar();
  enlazarDictado(p);
  requestAnimationFrame(() => crecer(tx));
  tx.oninput = () => {
    it.texto = tx.value;
    crecer(tx);
    contar();
    actualizarClip(i);
    const g = $(`.guion-fila[data-i="${i}"] textarea`);
    if (g) {
      g.value = tx.value;
      crecer(g);
    }
    sucio();
  };
  if (fijo) return;

  const elegirImagenBloque = () => {
    const tema = edObj.clase.tema || '';
    const dActual = it.diapo || {};
    const promptSug = `Fotografía o ilustración limpia para la diapositiva «${dActual.titulo || tema}» (${it.texto.slice(0, 120)}), sin texto y sin marcas de agua, 16:9.`;
    abrirEstudioImagen({
      titulo: `Imagen para el bloque ${dos(i + 1)}`,
      promptInicial: promptSug,
      consultaInicial: dActual.app || dActual.titulo || tema,
      urlSugerida: sugerirUrlApp(`${dActual.app || ''} ${tema} ${it.texto}`),
      tabInicial: dActual.app || /gmail|drive|windows|excel|word|navegador|clic/i.test(`${dActual.tipo || ''} ${it.texto}`) ? 'captura' : '',
      alElegir: async dataUrl => {
        const base = String(it.id || dos(i + 1)).replace(/[^a-z0-9_-]/gi, '') || dos(i + 1);
        const destino = dActual.tipo === 'imagen' && dActual.imagen ? dActual.imagen : `laminas/b_${base}.png`;
        const res = await guardarImagenClase(edObj.slug, destino, dataUrl);
        it.diapo = { tipo: 'imagen', imagen: res.ruta, ...(dActual.efectos ? { efectos: dActual.efectos } : {}) };
        edObj.version = Date.now();
        sucio({ corte: true });
        pintarProps();
        pintarMiniaturas();
        pintarPistas();
        programarEscena(0);
        aviso('Imagen aplicada al bloque');
      },
    });
  };

  $('#pr-imagen').onclick = elegirImagenBloque;
  $('#pr-plantillas').onclick = () => hooks.abrirPanel('plantillas');
  $('#pr-dividir').onclick = dividirBloque;
  $('#pr-duplicar').onclick = () => duplicarBloque(i);
  $('#pr-quitar').onclick = () => quitarBloque(i);

  const ed = $('.diapo-ed', p);
  visibles(ed);
  requestAnimationFrame(() => $$('textarea', ed).forEach(crecer));
  const obtenerLamina = $('[data-obtener-lamina]', ed);
  if (obtenerLamina) obtenerLamina.onclick = elegirImagenBloque;
  const btnFotoInt = $('[data-foto-integrada]', ed);
  if (btnFotoInt) btnFotoInt.onclick = () => abrirFotoIntegrada(i);
  const btnQuitarFoto = $('[data-quitar-foto]', ed);
  if (btnQuitarFoto) {
    btnQuitarFoto.onclick = () => {
      if (it.diapo) delete it.diapo.imagen;
      sucio({ corte: true });
      pintarProps();
      pintarMiniaturas();
      programarEscena(0);
      aviso('Foto quitada de esta diapositiva');
    };
  }
  const cambiarLamina = $('[data-lamina]', ed);
  if (cambiarLamina) cambiarLamina.onchange = e => reemplazarLamina(i, e.target.files[0]);
  const quitarEfectos = $('[data-quitar-efectos]', ed);
  if (quitarEfectos) {
    quitarEfectos.onclick = () => {
      if (it.diapo) delete it.diapo.efectos;
      sucio({ corte: true });
      pintarProps();
    };
  }
  ed.oninput = ed.onchange = () => {
    if (!ed.isConnected) return;
    const antes = it.diapo && it.diapo.tipo;
    it.diapo = leerDiapo(ed);
    visibles(ed);
    $$('textarea', ed).forEach(crecer);
    const tipo = it.diapo && it.diapo.tipo;
    $('#props-tipo').textContent = tipo ? nombreTipo(it.diapo) : 'Sigue la diapositiva anterior';
    sucio();
    if (antes !== tipo) {
      pintarPistas();
      if (edObj.pestana === 'plantillas' || edObj.pestana === 'diseno') hooks.pintarPestana();
    } else {
      actualizarClip(i);
      pintarMiniaturas();
    }
  };
}
