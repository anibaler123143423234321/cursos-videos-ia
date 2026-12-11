import { $, $$, esc, mmss, dos, MB, crecer, paginador, paginaValida } from '../../core/dom.js';
import { ico } from '../../core/iconos.js';
import { ctx } from '../../core/estado.js';
import { TIPOS, AVATARES_CATALOGO, VOCES } from '../../core/constantes.js';
import { aviso, confirmar, sugerirUrlApp, esPromptCaptura } from '../../core/ui.js';
import { enlazarDictado } from '../../core/dictado.js';
import { imagenAJpg, blobDe } from '../../core/archivos.js';
import { abrirEstudioImagen } from '../../componentes/estudio-imagen.js';
import {
  obtenerClase,
  rehacerClaseConIa,
  guardarImagenClase,
  subirArchivoClase,
  subirArchivoClaseConProgreso,
  borrarArchivoClase,
  borrarArchivoClaseRaw,
  estadoHyperframes,
  generarHyperframes,
  eliminarClase,
} from '../../api/clases.api.js';
import { generarImagen } from '../../api/imagenes.api.js';
import { planVozClonada, catalogoVoces, probarVoz } from '../../api/sistema.api.js';
import { listarProyectos, agregarClaseAProyecto } from '../../api/proyectos.api.js';
import {
  hooks,
  EJEMPLOS,
  nombreTipo,
  sucio,
  fotoGuardada,
  prepararItems,
  programarEscena,
  disenoClase,
  pintarVista,
  motivoVozDesactualizada,
} from './estado-editor.js';
import { pintarCargaVoz, pintarEstadoVoz } from './reproductor.js';
import { seleccionar, pintarPistas, pintarMiniaturas, actualizarClip, agregarBloque, usarPlantilla } from './linea-tiempo.js';
import { pintarProps } from './propiedades.js';
import { fichaVoz } from './publicar.js';

/**
 * Paneles laterales del editor: Guion, Plantillas, Diseño, Medios (Hyperframes), Voz, Avatar, Agenda y Datos.
 */
const IMAGENES_POR_PAGINA = 3;
const CLIPS_POR_PAGINA = 5;
let errorHf = '';

export function descargarGuion() {
  const ed = ctx.editor;
  const lineas = [
    `GUION PARA GRABAR - ${ed.clase.tema}`,
    '',
    'Lee de corrido. CALLA 2 SEGUNDOS entre bloque y bloque.',
    'Lugar silencioso, micrófono a un palmo, voz de clase normal.',
    '',
  ];
  ed.items.forEach((it, i) => {
    lineas.push(`[BLOQUE ${dos(i + 1)}]`, it.texto, '', '   . . . pausa de 2 segundos . . .', '');
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/plain;charset=utf-8' }));
  a.download = `guion-${ed.slug}.txt`;
  a.click();
}

export async function recargarArchivos() {
  const ed = ctx.editor;
  if (!ed) return;
  const d = await obtenerClase(ed.slug);
  ed.archivos = d.archivos;
  if (ed.pestana === 'voz') pintarVoz($('#contenido'));
  if (ed.pestana === 'avatar') pintarAvatar($('#contenido'));
  pintarPistas();
  programarEscena(0);
}

export function subir(archivo, nombreDe) {
  const ed = ctx.editor;
  if (!archivo || !ed) return;
  const nombre = nombreDe(archivo);
  const caja = $('#subiendo');
  caja.classList.remove('oculto');
  subirArchivoClaseConProgreso(ed.slug, nombre, archivo, p => {
    $('#subida-barra').style.width = `${p}%`;
    $('#subida-txt').textContent = `Subiendo ${archivo.name} · ${p}%`;
  })
    .then(async () => {
      caja.classList.add('oculto');
      aviso('Archivo subido');
      await recargarArchivos();
    })
    .catch(err => {
      caja.classList.add('oculto');
      aviso(`No se pudo subir: ${err.message}`, true);
    });
}

async function rehacerConIa(modo) {
  const ed = ctx.editor;
  const conLaminas = ed.laminas;
  const ok = await confirmar(
    conLaminas
      ? {
          titulo: 'Reescribir la voz leyendo las láminas',
          texto: 'La IA vuelve a mirar cada lámina y reemplaza lo que dice la voz, la agenda y la pronunciación. Tus láminas no cambian.',
          boton: 'Reescribir la voz',
        }
      : {
          titulo: 'Rehacer las diapositivas con IA',
          texto: 'La IA reemplaza las diapositivas, la agenda y la pronunciación. Tu guion no cambia.',
          boton: 'Rehacer diapositivas',
        },
  );
  if (!ok) return;
  try {
    await hooks.guardar(true);
  } catch (e) {
    aviso(e.message, true);
    return;
  }
  const b = $(`#ia-${modo}`);
  b.disabled = true;
  b.innerHTML = '<span class="anillo-carga" style="width:14px;height:14px;border-width:2px"></span>Trabajando…';
  try {
    const r = await rehacerClaseConIa(ed.slug, { modo, laminas: conLaminas });
    ed.clase = r.clase;
    prepararItems();
    ed.sucio = false;
    fotoGuardada();
    hooks.pintarTodo();
    aviso(r.aviso || (conLaminas ? 'Voz nueva lista: revísala' : 'Diapositivas nuevas listas: revísalas'), !!r.aviso);
  } catch (e) {
    aviso(e.message, true);
    hooks.pintarPestana();
  }
}

export function pintarGuion(cont) {
  const ed = ctx.editor;
  const fijo = !ed.plantillas;
  const estado = ctx.estado;
  cont.innerHTML = `
    ${
      fijo
        ? ''
        : ed.laminas
          ? `
    <div class="barra-ia">
      <span class="ico-caja">${ico('imagen', 18)}</span>
      <div><b>Voz con IA leyendo tus láminas</b><span>La IA vuelve a mirar cada lámina y reescribe lo que dice la voz, la agenda y la pronunciación.</span></div>
      <div class="acciones"><button class="boton chico" id="ia-gratis" ${estado.ia.vision ? '' : 'disabled'}>IA gratis</button>
      <button class="boton chico" id="ia-claude" ${estado.ia.claude ? '' : 'disabled'}>Claude</button></div>
    </div>`
          : `
    <div class="barra-ia">
      <span class="ico-caja">${ico('chispas', 18)}</span>
      <div><b>Diapositivas con IA</b><span>Respeta tu guion y propone diapositivas, agenda y pronunciación.</span></div>
      <div class="acciones"><button class="boton chico" id="ia-gratis" ${estado.ia.gratis ? '' : 'disabled'}>IA gratis</button>
      <button class="boton chico" id="ia-claude" ${estado.ia.claude ? '' : 'disabled'}>Claude</button></div>
    </div>`
    }
    <div class="guion-lista">${ed.items
      .map(
        (it, i) => `<div class="guion-fila ${i === ed.sel ? 'sel' : ''}" data-i="${i}">
      <button class="guion-num" data-ir="${i}" aria-label="Ir al bloque ${dos(i + 1)}"><b>${dos(i + 1)}</b><small>${mmss(ed.ts[i][0])}</small></button>
      <textarea id="g-tx-${i}" data-i="${i}" rows="2" aria-label="Lo que dice la voz en el bloque ${dos(i + 1)}" placeholder="Escribe lo que dice la voz">${esc(it.texto)}</textarea>
      <button type="button" class="icono-boton mic-btn" data-dictar="#g-tx-${i}" aria-pressed="false" aria-label="Dictar bloque ${dos(i + 1)}" title="Dictar por voz (Google)">${ico('mic', 15)}</button></div>`,
      )
      .join('')}</div>
    <div class="guion-pie">
      ${fijo ? '' : `<button class="boton chico" id="g-mas">${ico('mas', 14)}Bloque nuevo</button>`}
      <button class="boton chico" id="g-descargar">${ico('descargar', 14)}Guion para grabar</button>
    </div>`;
  requestAnimationFrame(() => $$('.guion-lista textarea', cont).forEach(crecer));
  enlazarDictado(cont);
  $$('.guion-num', cont).forEach(b => {
    b.onclick = () => seleccionar(+b.dataset.ir, true);
  });
  $$('.guion-lista textarea', cont).forEach(tx => {
    const i = +tx.dataset.i;
    tx.onfocus = tx.onclick = () => {
      if (ed.sel !== i) seleccionar(i, true);
    };
    tx.oninput = () => {
      ed.items[i].texto = tx.value;
      crecer(tx);
      actualizarClip(i);
      const p = $('#props-texto');
      if (p && ed.sel === i) {
        p.value = tx.value;
        crecer(p);
      }
      sucio();
    };
  });
  $('#g-descargar').onclick = descargarGuion;
  if (fijo) return;
  $('#g-mas').onclick = () => {
    ed.sel = ed.items.length - 1;
    agregarBloque('');
  };
  $('#ia-gratis').onclick = () => rehacerConIa('gratis');
  $('#ia-claude').onclick = () => rehacerConIa('claude');
}

export function pintarPlantillas(cont) {
  const ed = ctx.editor;
  if (!ed.plantillas) {
    cont.innerHTML = `<div class="aviso-caja">${ico('info')}<span>Esta clase usa <b>diapositivas programadas</b> (código): no tiene plantillas.</span></div>`;
    return;
  }
  const it = ed.items[ed.sel];
  const actual = it && it.diapo && it.diapo.tipo;
  const tipos = TIPOS.filter(([v]) => v && v !== 'imagen');
  cont.innerHTML = `
    <p class="ed2-ayuda">Toca una plantilla para usarla en el <b>bloque ${dos(ed.sel + 1)}</b>. Con <b>+</b> agregas un bloque nuevo después.</p>
    <div class="plantillas">${tipos
      .map(
        ([v, n]) => `<div class="plantilla ${actual === v ? 'activa' : ''}">
      <button class="plantilla-usar" data-tipo="${v}" aria-label="Usar ${esc(n)} en el bloque ${dos(ed.sel + 1)}" ${actual === v ? 'aria-current="true"' : ''}>
        <span class="plantilla-mini" data-ej="${v}"></span><span class="plantilla-nombre">${esc(n.replace(/\s*\(.*\)/, ''))}</span></button>
      <button class="plantilla-mas" data-nuevo="${v}" aria-label="Agregar un bloque nuevo con ${esc(n)}" title="Bloque nuevo con esta plantilla">${ico('mas', 15)}</button>
    </div>`,
      )
      .join('')}</div>`;
  const diseno = disenoClase();
  const op = diseno ? { estilo: diseno.estilo, tinte: diseno.tinte, indice: 0 } : {};
  $$('[data-ej]', cont).forEach(el => {
    const v = el.dataset.ej;
    pintarVista(
      el,
      actual === v
        ? it.diapo
        : { ...EJEMPLOS[v], tipo: v, ...(v === 'logo' ? { sub: `${ed.clase.avatar || 'Avatar'} · ${ed.clase.rol_avatar || 'Asistente docente'}` } : {}) },
      op,
    );
  });
  $$('[data-tipo]', cont).forEach(b => {
    b.onclick = () => usarPlantilla(b.dataset.tipo);
  });
  $$('[data-nuevo]', cont).forEach(b => {
    b.onclick = () => agregarBloque(b.dataset.nuevo);
  });
}

export function pintarDiseno(cont) {
  const ed = ctx.editor;
  const motor = ctx.motor;
  if (!ed.plantillas || !motor) {
    cont.innerHTML = `<div class="aviso-caja">${ico('info')}<span>${ed.plantillas ? 'Cargando los diseños…' : 'Esta clase usa <b>diapositivas programadas</b> (código): su diseño está en el código.'}</span></div>`;
    return;
  }
  const c = ed.clase;
  const diseno = disenoClase();
  const conDiapo = ed.items.map(x => x.diapo).filter(d => d && d.tipo);
  const muestra = conDiapo.find(d => d.tipo !== 'imagen') || { ...EJEMPLOS.portada, tipo: 'portada' };
  const it = ed.items[ed.sel];
  const d = it && it.diapo && it.diapo.tipo ? it.diapo : null;
  const j = d ? conDiapo.indexOf(d) : -1;
  const vs = d && motor.VARIANTES[d.tipo];
  const chipTrans = (attr, v, nombre, activo) => `<button type="button" class="trans" ${attr}="${v}" aria-pressed="${activo}">${esc(nombre)}</button>`;
  const tarjeta = (attr, v, nombre, activo) =>
    `<button class="estilo ${activo ? 'activo' : ''}" ${attr}="${v}" aria-pressed="${activo}"><span class="estilo-mini" data-m="${v}"></span><span class="estilo-nombre">${nombre}</span></button>`;
  cont.innerHTML = `
    <section class="ed2-sec">
      <h3>Estilo de toda la clase</h3>
      <p class="ed2-ayuda">Colores y letras de todas las diapositivas.</p>
      <div class="estilos" id="estilos">${[['', `Automático · ${motor.ESTILOS[diseno.estilo]}`], ...Object.entries(motor.ESTILOS)].map(([v, n]) => tarjeta('data-estilo', v, n, (c.estilo || '') === v)).join('')}</div>
      <button class="boton ancho" id="otro-diseno">${ico('chispas')}Otro diseño al azar</button>
    </section>
    <section class="ed2-sec">
      <h3>Variante del bloque ${dos(ed.sel + 1)}</h3>
      ${
        vs
          ? `<p class="ed2-ayuda">${esc(nombreTipo(d))}: la misma información con otro acomodo.</p>
      <div class="estilos" id="variantes">${[['', 'Automática'], ...Object.entries(vs)].map(([v, n]) => tarjeta('data-variante', v, n, (d.variante || '') === v)).join('')}</div>`
          : `<p class="ed2-ayuda">${d ? `«${esc(nombreTipo(d))}» tiene un solo acomodo.` : 'Este bloque sigue con la diapositiva anterior.'}</p>`
      }
    </section>
    <section class="ed2-sec">
      <h3>Transición entre diapositivas</h3>
      <p class="ed2-ayuda">Cómo pasa de una diapositiva a la siguiente, como en CapCut. Al elegir una, escuchas su sonido.</p>
      <div class="transiciones" id="trans-clase">${[['', `Automática · ${motor.TRANSICIONES[motor.elegirDiseno({ semilla: c.semilla, diapositivas: [] }).transicion]}`], ...Object.entries(motor.TRANSICIONES)].map(([v, n]) => chipTrans('data-trans', v, n, (c.transicion || '') === v)).join('')}</div>
      <label class="ed2-check"><input type="checkbox" id="trans-sonidos" ${c.sonidos === false ? '' : 'checked'}> Sonido en cada cambio de diapositiva</label>
    </section>
    <section class="ed2-sec">
      <h3>Transición del bloque ${dos(ed.sel + 1)}</h3>
      ${
        d && j > 0
          ? `<p class="ed2-ayuda">Solo para esta diapositiva.</p>
      <div class="transiciones" id="trans-diapo">${[['', 'Igual que la clase'], ...Object.entries(motor.TRANSICIONES)].map(([v, n]) => chipTrans('data-trans-d', v, n, (d.transicion || '') === v)).join('')}</div>`
          : `<p class="ed2-ayuda">${d ? 'La primera diapositiva aparece sin transición.' : 'Este bloque sigue con la diapositiva anterior.'}</p>`
      }
    </section>`;
  $$('#estilos [data-m]', cont).forEach(el =>
    pintarVista(el, muestra, { estilo: el.dataset.m || diseno.estilo, tinte: diseno.tinte, indice: 0, variante: diseno.variantes[conDiapo.indexOf(muestra)] }),
  );
  if (vs) {
    $$('#variantes [data-m]', cont).forEach(el =>
      pintarVista(el, d, { estilo: diseno.estilo, tinte: diseno.tinte, indice: j, variante: el.dataset.m || diseno.variantes[j] }),
    );
  }
  $$('[data-estilo]', cont).forEach(b => {
    b.onclick = () => {
      c.estilo = b.dataset.estilo;
      sucio({ corte: true });
      pintarMiniaturas();
      pintarDiseno(cont);
    };
  });
  $$('[data-variante]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.variante) d.variante = b.dataset.variante;
      else delete d.variante;
      sucio({ corte: true });
      pintarMiniaturas();
      pintarProps();
      pintarDiseno(cont);
    };
  });
  const oir = tipo => {
    if (c.sonidos !== false && tipo) new Audio(`/api/sonido/${tipo}`).play().catch(() => {});
  };
  $$('[data-trans]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.trans) c.transicion = b.dataset.trans;
      else delete c.transicion;
      sucio({ corte: true });
      oir(disenoClase().transicion);
      pintarDiseno(cont);
    };
  });
  $$('[data-trans-d]', cont).forEach(b => {
    b.onclick = () => {
      if (b.dataset.transD) d.transicion = b.dataset.transD;
      else delete d.transicion;
      sucio({ corte: true });
      oir(disenoClase().transiciones[j]);
      pintarDiseno(cont);
    };
  });
  $('#trans-sonidos', cont).onchange = e => {
    if (e.target.checked) delete c.sonidos;
    else c.sonidos = false;
    sucio();
    oir(e.target.checked && diseno.transicion);
  };
  $('#otro-diseno').onclick = () => {
    c.semilla = Math.floor(Math.random() * 1e6);
    sucio({ corte: true });
    pintarMiniaturas();
    pintarDiseno(cont);
    aviso(`Diseño nuevo: ${motor.ESTILOS[disenoClase().estilo]}. Guarda si te gusta.`);
  };
}

export async function pintarImagenes(cont) {
  const ed = ctx.editor;
  const url = `/api/clases/${ed.slug}/hyperframes`;
  cont.innerHTML = '<section class="panel"><p class="muted">Cargando…</p></section>';
  let estadoHf;
  try {
    estadoHf = await estadoHyperframes(ed.slug);
  } catch (err) {
    cont.innerHTML = `<section class="panel"><div class="panel-cab"><div><h2>Video animado (Hyperframes)</h2><p class="muted">${esc(err.message || 'Hyperframes no está habilitado en este servidor.')}</p></div></div></section>`;
    return;
  }
  if (ed.pestana !== 'imagenes') return;
  const vista = ed.vistaHf || 'imagenes';
  const faltan = estadoHf.imagenes.filter(i => !i.archivo).length;
  const subirAsset = async (archivo, nombre) => {
    aviso('Subiendo…');
    try {
      await subirArchivoClase(ed.slug, nombre, archivo);
    } catch {
      return aviso('No se pudo subir el archivo', true);
    }
    await generarHyperframes(ed.slug, true);
    aviso('Archivo agregado a las láminas');
    pintarImagenes(cont);
  };
  const quitar = async nombre => {
    await borrarArchivoClaseRaw(ed.slug, nombre);
    await generarHyperframes(ed.slug, true);
    aviso('Avatar quitado');
    pintarImagenes(cont);
  };

  const tarjeta = i => `<article class="hueco ${i.archivo ? 'listo' : ''}">
    <div class="hueco-vista">${i.archivo ? `<img src="${url}/imagen/${i.id}?v=${Date.now()}" alt="${esc(i.titulo)}">` : `${ico('imagen', 28)}<b>Inserta aquí la imagen</b>`}</div>
    <div class="hueco-datos">
      <h3>Lámina ${esc(i.lamina)}</h3>
      <p>${esc(i.titulo)}</p>
      <details><summary>Ver el prompt</summary><p class="muted">${esc(i.prompt)}</p></details>
      <div class="hueco-acciones">
        <button type="button" class="boton chico ${i.archivo ? '' : 'prim'}" data-obtener-hf="${esc(i.id)}">${ico('chispas', 14)}${i.archivo ? 'Cambiar imagen / captura' : 'Obtener imagen'}</button>
        <button type="button" class="boton chico" data-copiar="${esc(i.id)}">Copiar prompt</button>
        <label class="boton chico">${ico('subir', 14)}Subir<input type="file" accept="image/jpeg,image/png,image/webp" data-subir="${esc(i.id)}" hidden></label>
      </div>
    </div>
  </article>`;
  const fila = l => {
    const tiene = estadoHf.avatar.clips.includes(l.id);
    return `<article class="clip-fila">
      <div><b>Lámina ${esc(l.id)}</b><span class="muted">${esc(l.parte)} · ${mmss(l.duracion)}</span></div>
      <div class="hueco-acciones">
        <button class="boton chico" data-guion="${esc(l.id)}">Copiar guion</button>
        <label class="boton chico ${tiene ? '' : 'prim'}">${tiene ? 'Cambiar clip' : 'Subir clip'}<input type="file" accept="video/mp4,video/webm" data-clip="${esc(l.id)}" hidden></label>
        ${tiene ? `<button class="boton chico" data-quitar="hyperframes/assets/l${esc(l.id)}-avatar.${estadoHf.avatar.extension[l.id]}">Quitar</button>` : ''}
      </div>
    </article>`;
  };
  const conClip = estadoHf.avatar ? estadoHf.avatar.clips.length : 0;
  const fotosPendientes = (estadoHf.imagenes || []).filter(i => !i.archivo && !esPromptCaptura(i.prompt));

  cont.innerHTML = `<section class="panel">
    <div class="panel-cab"><div><h2>Video animado</h2>
      <p class="muted">${estadoHf.existe ? (faltan ? `Faltan ${faltan} de ${estadoHf.imagenes.length} imágenes. Usa «Obtener imagen» (captura real, IA gratis, foto o subida).` : 'Todas las imágenes están listas.') : 'Primero genera las láminas. Los íconos y los logos salen solos.'}</p></div>
      <div class="acciones">
        ${estadoHf.existe && fotosPendientes.length ? `<button type="button" class="boton chico" id="hf-generar-ia">${ico('chispas', 14)}Generar fotos con IA (${fotosPendientes.length})</button>` : ''}
        <button class="boton ${estadoHf.existe ? '' : 'prim'}" id="hf-generar">${estadoHf.existe ? 'Volver a armar' : 'Generar láminas'}</button>
      </div></div>
    ${errorHf ? `<p class="hf-error">${esc(errorHf)}</p>` : ''}
    ${
      estadoHf.existe && !faltan
        ? `<div class="hf-video">
      <div class="hueco-acciones">
        <button class="boton prim" id="hf-crear">${estadoHf.video ? 'Crear el video otra vez' : 'Crear video'}</button>
        ${estadoHf.video ? `<a class="boton" href="${url}/video?descargar=1">Descargar video</a>` : ''}
        <span class="muted" id="hf-avance"></span>
      </div>
      ${estadoHf.video ? `<video class="reproductor" controls preload="metadata" src="${url}/video?v=${estadoHf.video}"></video>` : ''}
    </div>`
        : ''
    }
    ${
      estadoHf.existe
        ? `<div class="segmentado hf-vistas" role="radiogroup" aria-label="Qué quieres revisar">
      <label><input type="radio" name="hf-vista" value="imagenes" ${vista === 'imagenes' ? 'checked' : ''}><span>Imágenes (${estadoHf.imagenes.length})</span></label>
      <label><input type="radio" name="hf-vista" value="avatar" ${vista === 'avatar' ? 'checked' : ''}><span>Avatar que habla</span></label>
    </div>`
        : ''
    }
    <div id="hf-lista"></div><div id="hf-paginas"></div>
  </section>`;

  const enlazar = () => {
    cont.querySelectorAll('[data-obtener-hf]').forEach(b => {
      b.onclick = () => {
        const im = estadoHf.imagenes.find(x => x.id === b.dataset.obtenerHf);
        if (!im) return;
        abrirEstudioImagen({
          titulo: `Lámina ${im.lamina} · ${im.titulo || 'Imagen'}`,
          promptInicial: im.prompt || '',
          consultaInicial: im.titulo || ed.clase.tema || '',
          urlSugerida: sugerirUrlApp(`${im.prompt} ${ed.clase.tema}`),
          alElegir: async dataUrl => {
            await guardarImagenClase(ed.slug, `hyperframes/assets/${im.id}.png`, dataUrl);
            aviso(`Imagen guardada en lámina ${im.lamina}`);
            pintarImagenes(cont);
          },
        });
      };
    });
    cont.querySelectorAll('[data-copiar]').forEach(b => {
      b.onclick = async () => {
        await navigator.clipboard.writeText(estadoHf.imagenes.find(i => i.id === b.dataset.copiar).prompt);
        aviso('Prompt copiado');
      };
    });
    cont.querySelectorAll('[data-guion]').forEach(b => {
      b.onclick = async () => {
        await navigator.clipboard.writeText(estadoHf.lista.find(l => l.id === b.dataset.guion).guion);
        aviso('Guion copiado');
      };
    });
    cont.querySelectorAll('[data-subir]').forEach(entrada => {
      entrada.onchange = () => {
        const archivo = entrada.files[0];
        if (!archivo) return;
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[archivo.type];
        if (!ext) return aviso('Usa una imagen JPG, PNG o WebP', true);
        subirAsset(archivo, `hyperframes/assets/${entrada.dataset.subir}.${ext}`);
      };
    });
    cont.querySelectorAll('[data-clip], #hf-completo').forEach(entrada => {
      entrada.onchange = () => {
        const archivo = entrada.files[0];
        if (!archivo) return;
        const ext = { 'video/mp4': 'mp4', 'video/webm': 'webm' }[archivo.type];
        if (!ext) return aviso('Usa un video MP4 o WebM', true);
        subirAsset(archivo, `hyperframes/assets/${entrada.dataset.clip ? `l${entrada.dataset.clip}-avatar` : 'avatar'}.${ext}`);
      };
    });
    cont.querySelectorAll('[data-quitar]').forEach(b => {
      b.onclick = () => quitar(b.dataset.quitar);
    });
  };

  const pintarLista = (pagina = 1) => {
    const lista = $('#hf-lista');
    if (vista === 'avatar' && estadoHf.existe) {
      const actual = paginaValida(pagina, estadoHf.lista.length, CLIPS_POR_PAGINA);
      const completo = estadoHf.avatar.completo;
      lista.innerHTML = `<div class="avatar-completo">
          <div><b>Un solo video con toda la clase</b><p class="muted">${completo ? 'Listo: las láminas siguen el tiempo de este video y los clips de abajo no se usan.' : 'Por ejemplo, de HeyGen, de tu cámara o de Google Vids con todas sus escenas.'}</p></div>
          <div class="hueco-acciones">
            <label class="boton chico ${completo ? '' : 'prim'}">${completo ? 'Cambiar video' : 'Subir video'}<input type="file" accept="video/mp4,video/webm" id="hf-completo" hidden></label>
            ${completo ? `<button class="boton chico" data-quitar="hyperframes/${esc(completo)}">Quitar</button>` : ''}
          </div>
        </div>
        <h3 class="clips-titulo">O un clip por lámina <span class="muted">· ${conClip} de ${estadoHf.lista.length}</span></h3>
        <p class="muted">Copia el guion, crea el avatar y sube su video. Cada lámina dura lo que dure su clip.</p>
        <div class="clips">${estadoHf.lista.length ? '' : '<p class="muted">Pulsa Volver a armar para ver las láminas.</p>'}${estadoHf.lista.slice((actual - 1) * CLIPS_POR_PAGINA, actual * CLIPS_POR_PAGINA).map(fila).join('')}</div>`;
      paginador($('#hf-paginas'), estadoHf.lista.length, CLIPS_POR_PAGINA, actual, pintarLista);
    } else {
      const actual = paginaValida(pagina, estadoHf.imagenes.length, IMAGENES_POR_PAGINA);
      lista.innerHTML = `<div class="huecos">${estadoHf.imagenes.slice((actual - 1) * IMAGENES_POR_PAGINA, actual * IMAGENES_POR_PAGINA).map(tarjeta).join('')}</div>`;
      paginador($('#hf-paginas'), estadoHf.imagenes.length, IMAGENES_POR_PAGINA, actual, pintarLista);
    }
    enlazar();
  };
  pintarLista();

  cont.querySelectorAll('[name="hf-vista"]').forEach(r => {
    r.onchange = () => {
      ed.vistaHf = r.value;
      pintarImagenes(cont);
    };
  });
  if ($('#hf-crear')) $('#hf-crear').onclick = () => hooks.lanzar('hyperframes');
  const bGenIa = $('#hf-generar-ia');
  if (bGenIa) {
    bGenIa.onclick = async () => {
      bGenIa.disabled = true;
      let hechas = 0;
      try {
        for (const im of fotosPendientes) {
          bGenIa.innerHTML = `<span class="anillo-carga"></span>Generando ${hechas + 1} de ${fotosPendientes.length}…`;
          const r = await generarImagen({ prompt: im.prompt });
          await guardarImagenClase(ed.slug, `hyperframes/assets/${im.id}.png`, r.dataUrl);
          hechas++;
        }
        aviso(`${hechas} foto${hechas === 1 ? '' : 's'} generadas y guardadas`);
      } catch (err) {
        aviso(hechas ? `Se generaron ${hechas}; falló la siguiente: ${err.message}` : err.message, true);
      }
      pintarImagenes(cont);
    };
  }
  $('#hf-generar').onclick = async e => {
    e.target.disabled = true;
    e.target.textContent = estadoHf.existe ? 'Trabajando…' : 'Generando: puede tardar varios minutos…';
    errorHf = '';
    try {
      await generarHyperframes(ed.slug, estadoHf.existe);
      aviso('Láminas listas');
    } catch (err) {
      errorHf = err.message;
      aviso('No se terminaron las láminas', true);
    }
    pintarImagenes(cont);
  };
}

export function pintarAgendaPron(cont) {
  const ed = ctx.editor;
  cont.innerHTML = `
    <section class="panel">
      <div class="panel-cab"><div><h2>Agenda</h2><p class="muted">Aparece en la columna derecha del video y avanza sola. De 3 a 6 puntos cortos.</p></div>
        <div class="acciones"><button class="boton chico" id="mas-agenda">${ico('mas', 14)}Punto</button></div></div>
      <div id="agenda" class="filas"></div>
    </section>
    <section class="panel">
      <div class="panel-cab"><div><h2>Pronunciación</h2><p class="muted">Cómo debe leer la voz las siglas o palabras en inglés. No cambia lo que se ve.</p></div>
        <div class="acciones"><button class="boton chico" id="mas-pron">${ico('mas', 14)}Palabra</button></div></div>
      <div id="pron" class="filas"></div>
    </section>`;
  pintarAgenda();
  pintarPron();
  $('#mas-agenda').onclick = () => {
    ed.agenda.push({ titulo: '', desde: ed.items[0] && ed.items[0].id });
    sucio();
    pintarAgenda();
    $$('#agenda input').pop().focus();
  };
  $('#mas-pron').onclick = () => {
    ed.pron.push({ escrito: '', dice: '' });
    sucio();
    pintarPron();
    $$('#pron input').at(-2).focus();
  };
}

function opcionesBloques(sel) {
  return ctx.editor.items
    .map((it, i) => `<option value="${esc(it.id)}" ${it.id === sel ? 'selected' : ''}>Bloque ${dos(i + 1)} · ${esc(it.texto.split(/\s+/).slice(0, 4).join(' '))}…</option>`)
    .join('');
}

export function pintarAgenda() {
  const ed = ctx.editor;
  if (!$('#agenda')) return;
  $('#agenda').innerHTML =
    ed.agenda
      .map(
        (a, i) => `<div class="fila" data-i="${i}">
    <span class="n">${i + 1}</span>
    <input type="text" data-k="titulo" value="${esc(a.titulo)}" placeholder="Título corto (máx. 24 letras)" maxlength="30" aria-label="Punto ${i + 1} de la agenda">
    <select data-k="desde" aria-label="Bloque donde empieza">${opcionesBloques(a.desde)}</select>
    <button class="icono-boton peligro" data-acc="x" aria-label="Quitar punto">${ico('basura')}</button></div>`,
      )
      .join('') || '<div class="sin-filas">Sin agenda: la columna derecha del video queda vacía.</div>';
  $$('#agenda .fila').forEach(f => {
    const a = ed.agenda[+f.dataset.i];
    f.oninput = f.onchange = () => {
      if (!f.isConnected) return;
      a.titulo = $('[data-k=titulo]', f).value;
      a.desde = $('[data-k=desde]', f).value;
      sucio();
    };
    $('[data-acc]', f).onclick = () => {
      ed.agenda.splice(+f.dataset.i, 1);
      sucio();
      pintarAgenda();
    };
  });
}

function pintarPron() {
  const ed = ctx.editor;
  $('#pron').innerHTML =
    ed.pron
      .map(
        (p, i) => `<div class="fila pron" data-i="${i}">
    <input type="text" class="mono" data-k="escrito" value="${esc(p.escrito)}" placeholder="Se escribe (ej.: CSS)" aria-label="Se escribe">
    <span class="flecha">${ico('flecha')}</span>
    <input type="text" data-k="dice" value="${esc(p.dice)}" placeholder="Se dice (ej.: ce ese ese)" aria-label="Se dice">
    <button class="icono-boton peligro" data-acc="x" aria-label="Quitar palabra">${ico('basura')}</button></div>`,
      )
      .join('') || '<div class="sin-filas">Sin palabras especiales.</div>';
  $$('#pron .fila').forEach(f => {
    const p = ed.pron[+f.dataset.i];
    f.oninput = () => {
      p.escrito = $('[data-k=escrito]', f).value;
      p.dice = $('[data-k=dice]', f).value;
      sucio();
    };
    $('[data-acc]', f).onclick = () => {
      ed.pron.splice(+f.dataset.i, 1);
      sucio();
      pintarPron();
    };
  });
}

export function pintarVoz(cont) {
  const ed = ctx.editor;
  const estado = ctx.estado;
  const v = ed.clase.voz || { proveedor: 'auto', elevenlabs_voz: '' };
  const arch = ed.archivos;
  const buscarArch = n => arch.find(a => a.nombre.replace(/\.[^.]+$/, '') === n);
  const fila = (n, titulo, icono) => {
    const a = buscarArch(n);
    return a
      ? `<div class="archivo"><span class="modo-ico">${ico(icono, 16)}</span><div><b>${esc(titulo)}</b><small>${esc(a.nombre)} · ${MB(a.tam)}</small></div>
      <button class="icono-boton peligro" data-borrar="${esc(a.nombre)}" aria-label="Quitar ${esc(titulo)}">${ico('basura')}</button></div>`
      : '';
  };
  const soltar = (id, titulo, detalle, acepta) =>
    `<label class="soltar" data-soltar="${id}"><input type="file" id="${id}" accept="${acepta}">
    <span class="modo-ico">${ico('subir', 17)}</span><span><b>${titulo}</b><small>${detalle}</small></span></label>`;
  const opcion = (valor, icono, titulo, detalle, conPrueba = false) =>
    `<label class="opcion opcion-voz"><input type="radio" name="v-prov" value="${valor}" ${(v.proveedor || 'auto') === valor ? 'checked' : ''}>
    <span class="modo-ico">${ico(icono, 16)}</span><span><b>${titulo}</b><small>${detalle}</small></span>
    ${conPrueba ? `<button type="button" class="boton chico btn-probar-voz" data-probar-prov="${valor}" title="Escuchar cómo suena la intro con ${esc(titulo)}">${ico('play', 12)}<span>Escuchar</span></button>` : ''}</label>`;

  const textoEstadoVozPanel = () => {
    const mot = motivoVozDesactualizada();
    const provActual = ((ed.voz && ed.voz.proveedor) || '').split(' (')[0];
    const provElegido = VOCES[(ed.clase.voz && ed.clase.voz.proveedor) || 'auto'] || (ed.clase.voz && ed.clase.voz.proveedor) || '';
    if (mot === 'modelo') {
      return `Audio actual: ${provActual || 'anterior'}. Elegiste «${provElegido}»: genera la voz otra vez para reemplazar el audio anterior.`;
    }
    if (mot === 'texto') {
      return 'Cambiaste el texto: la vista previa usa tiempos estimados hasta que generes la voz otra vez.';
    }
    if (mot === 'sin') {
      return 'Todavía no hay voz: la vista previa usa tiempos estimados y no suena.';
    }
    return `La voz está al día${provActual ? ` (${provActual})` : ''}: dale play para oírla.`;
  };

  const fraseIntro = String((ed.items[0] && ed.items[0].texto) || '¡Hola! Así suena mi voz para los videos de Centros Empresariales de la Universidad Señor de Sipán.').slice(0, 220);

  cont.innerHTML = `
  <section class="panel">
    <div class="panel-cab"><div><h2>Voz de la vista previa</h2><p class="muted" id="voz-panel-msg">${esc(textoEstadoVozPanel())}</p></div></div>
    ${ed.voz && ed.voz.aviso ? `<div class="aviso-caja" style="margin-bottom:10px">${ico('alerta', 15)}<span>${esc(ed.voz.aviso)}</span></div>` : ''}
    <button class="boton ${motivoVozDesactualizada() ? 'lima' : ''} ancho" id="b-generar-voz">${ico('ondas')}${motivoVozDesactualizada() === 'modelo' ? 'Reemplazar la voz con este modelo' : ed.voz ? 'Generar la voz otra vez' : 'Generar la voz'} · ≈ 1 min</button>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Voz del avatar</h2><p class="muted">Escucha una intro de prueba antes de generar todo el video.</p></div></div>
    <div class="voz-prueba-barra">
      <label for="v-frase-prueba">Frase de intro para escuchar</label>
      <input type="text" id="v-frase-prueba" value="${esc(fraseIntro)}" placeholder="Escribe una frase corta para probar las voces…">
      <div class="voz-prueba-repro" id="voz-prueba-repro" hidden>
        <span id="voz-prueba-estado" class="ayuda"></span>
        <audio id="voz-prueba-audio" controls></audio>
      </div>
    </div>
    <div class="opciones">
      ${opcion('auto', 'rayo', 'Automática (gratis primero)', 'Tu grabación si existe; si no, prioriza voces gratuitas (tu voz en esta PC › Piper local › Hugging Face › Azure › ElevenLabs › sistema).')}
      ${opcion('voicestudio', 'mic', 'Tu voz (en esta PC)', estado.voz.voicestudio ? 'Tu voz clonada con VoiceStudio: sin internet, sin cuota y sin costo.' : 'Primero crea tu voz en Ajustes › Tu voz en esta PC.', !!estado.voz.voicestudio)}
      ${opcion('clonada', 'mic', 'Voz gratis de Hugging Face', estado.voz.clonada ? `Muy natural, rinde unos ${(estado.voz.cupoClonada || {}).limite || 6} bloques al día: ideal para videos cortos.` : 'Configúrala en Ajustes › Voz Hugging Face.', !!estado.voz.clonada)}
      ${opcion('local', 'volumen', 'Voz local gratis (Piper)', estado.voz.local ? 'Piper en la PC del estudio: sin internet, sin cuenta, sin límite.' : 'Instálala con INSTALAR-VOZ-LOCAL en la PC del estudio.', !!estado.voz.local)}
      ${opcion('azure', 'ondas', 'Azure Neural', estado.voz.azure ? 'Voces neurales de Perú, México, Colombia y España (0,5 M caracteres/mes gratis).' : 'Configúrala en Ajustes.', !!estado.voz.azure)}
      ${opcion('elevenlabs', 'ondas', 'ElevenLabs', estado.voz.elevenlabs ? 'Voz natural (clonada o elegida).' : 'Configúrala en Ajustes.', !!estado.voz.elevenlabs)}
      ${opcion('grabacion', 'mic', 'Solo mi grabación', 'Tu propia voz grabada (abajo).')}
      ${opcion('sistema', 'volumen', 'Voz del sistema', 'Gratis y sin internet; suena sintética.', true)}
    </div>
    <div class="voz-catalogo" id="voz-catalogo"></div>
    <div class="plan-hf" id="plan-hf" hidden></div>
    <label for="v-id">Voice ID de ElevenLabs para esta clase <span class="ayuda">opcional: vacío usa el de Ajustes</span></label>
    <input type="text" id="v-id" class="mono" value="${esc(v.elevenlabs_voz)}" placeholder="Ej.: JBFqnCBsd6RMkjVDRZzb">
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Grabar tu propia voz</h2><p class="muted">Tu grabación es la narración del video (no clona tu voz).</p></div>
      <div class="acciones"><button class="boton chico" id="b-guion">${ico('descargar', 14)}Guion para grabar</button></div></div>
    <div class="pasos-voz">
      <div><b>Descarga el guion</b>Tiene cada bloque separado.</div>
      <div><b>Graba de corrido</b>Calla 2 segundos entre bloques.</div>
      <div><b>Sube el audio</b>El estudio lo corta solo.</div>
    </div>
    ${fila('voz/completa', 'Grabación completa', 'mic')}
    ${soltar('up-completa', 'Subir grabación completa', 'Arrastra aquí o elige · m4a, mp3, wav', 'audio/*,video/mp4')}
    <label for="up-bloque-id">Corregir un solo bloque</label>
    <div class="campos2"><select id="up-bloque-id">${ed.items.map((it, i) => `<option value="${dos(i + 1)}">Bloque ${dos(i + 1)}</option>`).join('')}</select>
      ${soltar('up-bloque', 'Subir audio del bloque', 'Reemplaza solo ese bloque', 'audio/*')}</div>
    ${arch.filter(a => /^voz\/\d{2}\./.test(a.nombre)).map(a => fila(a.nombre.replace(/\.[^.]+$/, ''), `Bloque ${a.nombre.slice(4, 6)}`, 'mic')).join('')}
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Avatar y recuadro de cámara</h2><p class="muted">Elige un docente físico con polo del Centro de Informática USS, el robot, tu foto o un video.</p></div></div>
    <button class="boton ancho" id="b-ir-avatar">${ico('usuario', 16)}Abrir selector de Avatar y cámara</button>
    <div class="subida oculto" id="subiendo"><div class="medidor"><div class="medidor-barra"><i id="subida-barra"></i></div><span id="subida-txt"></span></div></div>
  </section>`;

  const guardarVoz = () => {
    const partes = $('#v-partes');
    const az = $('#v-azure-voz');
    const pi = $('#v-piper-voz');
    const hf = $('#v-hf-voz');
    ed.clase.voz = {
      proveedor: (cont.querySelector('[name=v-prov]:checked') || {}).value || 'auto',
      elevenlabs_voz: $('#v-id').value.trim(),
      azure_voz: az ? az.value : (v.azure_voz || ''),
      piper_voz: pi ? pi.value : (v.piper_voz || ''),
      hf_voz: hf ? hf.value : (v.hf_voz || ''),
      por_partes: partes ? partes.checked : !!(ed.clase.voz && ed.clase.voz.por_partes),
    };
    fichaVoz();
    sucio();
    const msgEl = $('#voz-panel-msg', cont);
    if (msgEl) msgEl.textContent = textoEstadoVozPanel();
    pintarEstadoVoz();
  };

  let audioUrlActiva = '';
  const escucharMuestra = async (prov, voz = '', btn = null) => {
    const repro = $('#voz-prueba-repro', cont);
    const estEl = $('#voz-prueba-estado', cont);
    const audioEl = $('#voz-prueba-audio', cont);
    const textoPrueba = ($('#v-frase-prueba', cont)?.value || '').trim() || fraseIntro;
    if (btn) btn.disabled = true;
    if (repro) repro.hidden = false;
    if (estEl) estEl.textContent = `Generando intro con ${VOCES[prov] || prov}${voz ? ` (${voz})` : ''}…`;
    try {
      const blob = await probarVoz({ proveedor: prov, voz, texto: textoPrueba });
      if (audioUrlActiva) URL.revokeObjectURL(audioUrlActiva);
      audioUrlActiva = URL.createObjectURL(blob);
      audioEl.src = audioUrlActiva;
      if (estEl) estEl.textContent = `Reproduciendo: ${VOCES[prov] || prov}${voz ? ` · ${voz}` : ''}`;
      await audioEl.play().catch(() => {});
    } catch (err) {
      if (estEl) estEl.textContent = err.message || 'No se pudo generar la muestra';
      aviso(err.message || 'No se pudo generar la muestra de voz', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  const pintarCatalogoVoces = async () => {
    const box = $('#voz-catalogo', cont);
    if (!box) return;
    let cat;
    try {
      cat = await catalogoVoces();
    } catch {
      return;
    }
    if (!$('#voz-catalogo', cont)) return;
    const azSel = v.azure_voz || cat.azureActual || 'es-PE-CamilaNeural';
    const piSel = v.piper_voz || cat.piperActual || 'es_MX-claude-high';
    const hfSel = v.hf_voz || cat.hfActual || 'mujer';
    const filas = [];
    if (estado.voz.azure && cat.azure?.length) {
      filas.push(`<div class="voz-cat-fila">
        <label for="v-azure-voz">Voz Azure Neural</label>
        <div class="voz-cat-ctrl">
          <select id="v-azure-voz">${cat.azure.map(x => `<option value="${esc(x.id)}" ${x.id === azSel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>
          <button type="button" class="boton chico" id="b-probar-azure">${ico('play', 12)}<span>Escuchar intro</span></button>
        </div>
      </div>`);
    }
    if (estado.voz.local && cat.piper?.length) {
      filas.push(`<div class="voz-cat-fila">
        <label for="v-piper-voz">Voz Piper local (gratis)</label>
        <div class="voz-cat-ctrl">
          <select id="v-piper-voz">${cat.piper.map(x => `<option value="${esc(x.id)}" ${x.id === piSel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>
          <button type="button" class="boton chico" id="b-probar-piper">${ico('play', 12)}<span>Escuchar intro</span></button>
        </div>
      </div>`);
    }
    if (estado.voz.clonada && cat.hf?.length) {
      filas.push(`<div class="voz-cat-fila">
        <label for="v-hf-voz">Voz Hugging Face (gratis)</label>
        <div class="voz-cat-ctrl">
          <select id="v-hf-voz">${cat.hf.map(x => `<option value="${esc(x.id)}" ${x.id === hfSel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>
          <button type="button" class="boton chico" id="b-probar-hf">${ico('play', 12)}<span>Escuchar intro</span></button>
        </div>
      </div>`);
    }
    if (!filas.length) return;
    box.innerHTML = `<div class="voz-cat-tit">Elige y escucha una voz específica</div>${filas.join('')}`;
    const azEl = $('#v-azure-voz', box);
    if (azEl) azEl.onchange = () => { const r = cont.querySelector('[name=v-prov][value="azure"]'); if (r) r.checked = true; guardarVoz(); };
    const piEl = $('#v-piper-voz', box);
    if (piEl) piEl.onchange = () => { const r = cont.querySelector('[name=v-prov][value="local"]'); if (r) r.checked = true; guardarVoz(); };
    const hfEl = $('#v-hf-voz', box);
    if (hfEl) hfEl.onchange = () => { const r = cont.querySelector('[name=v-prov][value="clonada"]'); if (r) r.checked = true; guardarVoz(); };
    const bAz = $('#b-probar-azure', box);
    if (bAz) bAz.onclick = () => { const r = cont.querySelector('[name=v-prov][value="azure"]'); if (r) r.checked = true; guardarVoz(); escucharMuestra('azure', azEl.value, bAz); };
    const bPi = $('#b-probar-piper', box);
    if (bPi) bPi.onclick = () => { const r = cont.querySelector('[name=v-prov][value="local"]'); if (r) r.checked = true; guardarVoz(); escucharMuestra('local', piEl.value, bPi); };
    const bHf = $('#b-probar-hf', box);
    if (bHf) bHf.onclick = () => { const r = cont.querySelector('[name=v-prov][value="clonada"]'); if (r) r.checked = true; guardarVoz(); escucharMuestra('clonada', hfEl.value, bHf); };
  };
  pintarCatalogoVoces();

  $$('[data-probar-prov]', cont).forEach(btn => {
    btn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      const prov = btn.dataset.probarProv;
      const r = cont.querySelector(`[name=v-prov][value="${prov}"]`);
      if (r) r.checked = true;
      guardarVoz();
      const vozEsp = prov === 'azure' ? ($('#v-azure-voz', cont)?.value || '')
        : prov === 'local' ? ($('#v-piper-voz', cont)?.value || '')
        : prov === 'clonada' ? ($('#v-hf-voz', cont)?.value || '')
        : prov === 'elevenlabs' ? ($('#v-id', cont)?.value.trim() || '')
        : '';
      escucharMuestra(prov, vozEsp, btn);
    };
  });

  const pintarPlanHF = async () => {
    const el = $('#plan-hf');
    if (!el || !estado.voz.clonada) return;
    let p;
    try {
      p = await planVozClonada(ed.slug);
    } catch {
      return;
    }
    if (!$('#plan-hf')) return;
    const c = p.cupo;
    const por = !!(ed.clase.voz && ed.clase.voz.por_partes);
    const elegida = (ed.clase.voz || {}).proveedor || 'auto';
    const usaHF = elegida === 'clonada' || elegida === 'auto';
    const listo = !p.pendientes.length;
    const vuelve = p.horaVuelve ? ` (vuelve hacia las ${p.horaVuelve})` : '';
    const dias = Math.max(1, Math.ceil(p.pedidos / Math.max(1, c.limite)));
    const ok = listo || p.alcanza;
    el.dataset.estado = ok ? 'ok' : 'no';
    el.innerHTML = `<b>${ok ? ico('check', 15) : ico('alerta', 15)}${listo ? `Hugging Face: los ${p.total} bloques ya están hechos` : ok ? 'Hugging Face alcanza hoy' : 'Hoy Hugging Face no alcanza para esta clase'}</b>
      <p>${
        listo
          ? `Con la voz «${esc(p.nombreVoz)}». Generar la voz otra vez no gasta cupo.`
          : `Faltan ${p.pendientes.length} de ${p.total} bloques con la voz «${esc(p.nombreVoz)}»${p.pedidos > p.pendientes.length ? ` (${p.pedidos} pedidos: los bloques largos van en dos)` : ''} y hoy quedan ${c.quedan} de ${c.limite}${vuelve}.`
      }</p>
      <p class="plan-hf-reco">${
        ok
          ? usaHF
            ? 'Recomendado: Voz gratis de Hugging Face.'
            : 'Puedes elegir Voz gratis de Hugging Face: la clase termina hoy.'
          : por
            ? `Por partes: cada día avanza hasta ${c.limite} bloques con Hugging Face (unos ${dias} día(s) más) y, mientras tanto, la clase sale entera con la voz local.`
            : !usaHF
              ? 'Bien: con la voz que elegiste la clase termina hoy. Hugging Face queda para videos cortos o para avanzar por partes.'
              : 'Recomendado para terminarla hoy: <b>Voz local gratis</b> (Piper). Si prefieres Hugging Face, activa «Avanzar por partes».'
      }</p>
      ${(ok && !por) || !usaHF ? '' : `<label class="plan-hf-partes"><input type="checkbox" id="v-partes" ${por ? 'checked' : ''}> Avanzar por partes con Hugging Face</label>`}`;
    el.hidden = false;
    const cb = $('#v-partes');
    if (cb) {
      cb.onchange = () => {
        guardarVoz();
        pintarPlanHF();
      };
    }
  };
  ed.refrescarPlanHF = pintarPlanHF;
  pintarPlanHF();
  pintarCargaVoz();

  $$('[name=v-prov]', cont).forEach(r => {
    r.onchange = () => {
      guardarVoz();
      pintarPlanHF();
    };
  });
  $('#v-id').oninput = guardarVoz;
  $('#b-guion').onclick = descargarGuion;
  $('#b-generar-voz').onclick = () => hooks.lanzar('voz');
  $('#b-ir-avatar').onclick = () => hooks.abrirPanel('avatar');

  const ext = f => (f.name.split('.').pop() || 'm4a').toLowerCase();
  const destino = {
    'up-completa': f => `voz/completa.${ext(f)}`,
    'up-bloque': f => `voz/${$('#up-bloque-id').value}.${ext(f)}`,
  };
  $$('[data-soltar]', cont).forEach(z => {
    const id = z.dataset.soltar;
    $('input', z).onchange = e => subir(e.target.files[0], destino[id]);
    z.ondragover = e => {
      e.preventDefault();
      z.classList.add('encima');
    };
    z.ondragleave = () => z.classList.remove('encima');
    z.ondrop = e => {
      e.preventDefault();
      z.classList.remove('encima');
      subir(e.dataTransfer.files[0], destino[id]);
    };
  });
  $$('[data-borrar]', cont).forEach(b => {
    b.onclick = async () => {
      if (!(await confirmar({ titulo: '¿Quitar este archivo?', texto: b.dataset.borrar, boton: 'Quitar', peligro: true }))) return;
      await borrarArchivoClase(ed.slug, b.dataset.borrar);
      await recargarArchivos();
    };
  });
}

export function pintarAvatar(cont) {
  const ed = ctx.editor;
  const c = ed.clase;
  const arch = ed.archivos || [];
  const buscarArch = n => arch.find(a => a.nombre.replace(/\.[^.]+$/, '') === n);
  const videoCam = buscarArch('camara');
  const videoAv = buscarArch('avatar');
  const fotoPropia = buscarArch('avatar-foto');
  const hayVideo = !!(videoCam || videoAv);
  const tipoActual = c.avatar_tipo || 'docente-anim-hombre';
  const urlFotoPropia = fotoPropia ? `/clases/${ed.slug}/${encodeURIComponent(fotoPropia.nombre)}?v=${ed.version}` : '';

  const fila = (n, titulo, icono) => {
    const a = buscarArch(n);
    return a
      ? `<div class="archivo"><span class="modo-ico">${ico(icono, 16)}</span><div><b>${esc(titulo)}</b><small>${esc(a.nombre)} · ${MB(a.tam)}</small></div>
      <button class="icono-boton peligro" data-borrar="${esc(a.nombre)}" aria-label="Quitar ${esc(titulo)}">${ico('basura')}</button></div>`
      : '';
  };
  const soltar = (id, titulo, detalle, acepta) =>
    `<label class="soltar" data-soltar="${id}"><input type="file" id="${id}" accept="${acepta}">
    <span class="modo-ico">${ico('subir', 17)}</span><span><b>${titulo}</b><small>${detalle}</small></span></label>`;

  const tarjeta = a => {
    const activo = !hayVideo && tipoActual === a.id;
    return `<button type="button" class="av-card ${activo ? 'activo' : ''}" data-av-id="${a.id}" aria-pressed="${activo}">
      <span class="av-thumb">${a.img ? `<img src="${a.img}" alt="${esc(a.nombre)}">` : `<span class="av-robot-prev" data-av-svg="${a.id}"></span>`}${activo ? '<span class="av-badge">Activo</span>' : ''}</span>
      <span class="av-info"><b>${esc(a.nombre)}</b><small>${esc(a.desc)}</small></span>
    </button>`;
  };

  const animados = AVATARES_CATALOGO.filter(a => a.grupo === 'animado').map(tarjeta);
  const fotos = AVATARES_CATALOGO.filter(a => a.grupo === 'foto').map(tarjeta);
  if (fotoPropia) {
    const activo = !hayVideo && tipoActual === 'foto';
    fotos.push(`<button type="button" class="av-card ${activo ? 'activo' : ''}" data-av-id="foto" aria-pressed="${activo}">
      <span class="av-thumb"><img src="${esc(urlFotoPropia)}" alt="Tu foto de avatar">${activo ? '<span class="av-badge">Activo</span>' : ''}</span>
      <span class="av-info"><b>Tu foto</b><small>${esc(fotoPropia.nombre)}</small></span>
    </button>`);
  }

  const fotoDescarga =
    tipoActual === 'foto' && fotoPropia
      ? urlFotoPropia
      : tipoActual === 'docente-mujer' || tipoActual === 'docente-anim-mujer'
        ? '/marca/avatares/docente-mujer.jpg'
        : '/marca/avatares/docente-hombre.jpg';
  const nomFotoDescarga =
    tipoActual === 'foto' && fotoPropia
      ? fotoPropia.nombre
      : tipoActual === 'docente-mujer' || tipoActual === 'docente-anim-mujer'
        ? 'docente-uss-mujer.jpg'
        : 'docente-uss-hombre.jpg';
  const tieneAudio = !!(ed.voz || ed.real);

  cont.innerHTML = `
  <section class="panel">
    <div class="panel-cab"><div><h2>Animados en tiempo real</h2><p class="muted">Mueven boca, ojos, cejas y cabeza con la voz en la vista previa, el HTML y el MP4 final.</p></div></div>
    ${hayVideo ? `<div class="aviso-caja" style="margin-bottom:12px">${ico('info')}<span>Esta clase usa <b>${esc(videoCam ? videoCam.nombre : videoAv.nombre)}</b> en la cámara. Quita el video abajo para usar estos avatares.</span></div>` : ''}
    <div class="av-grid">${animados.join('')}</div>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Fotográficos con polo USS</h2><p class="muted">Retrato real de estudio: articula labios, parpadeo y cabeza con la voz en tiempo real (o sube abajo un video de HeyGen/Hedra).</p></div></div>
    <div class="av-grid">${fotos.join('')}</div>
    <div style="height:12px"></div>
    ${fotoPropia ? fila('avatar-foto', 'Tu foto de avatar', 'imagen') : ''}
    ${soltar('up-avatar-foto', fotoPropia ? 'Cambiar tu foto de avatar' : 'Subir tu propia foto de avatar', 'Retrato 4:3 · JPG, PNG o WebP', 'image/png,image/jpeg,image/webp')}
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Nombre y rol en cámara</h2><p class="muted">Aparecen en la esquina inferior izquierda del recuadro de cámara.</p></div></div>
    <div class="campos2">
      <div><label for="av-nombre">Nombre visible</label><input type="text" id="av-nombre" value="${esc(c.avatar)}" placeholder="Ej.: Docente USS"></div>
      <div><label for="av-rol">Rol o área</label><input type="text" id="av-rol" value="${esc(c.rol_avatar)}" placeholder="Ej.: Centro de Informática USS"></div>
    </div>
  </section>
  <section class="panel">
    <div class="panel-cab"><div><h2>Video con lip-sync real o cámara</h2><p class="muted">Descarga la foto del docente USS y el audio para animar labios fotorrealistas en Hedra o HeyGen, y sube el video aquí.</p></div></div>
    <div class="av-lipsync">
      <a class="boton chico" href="${esc(fotoDescarga)}" download="${esc(nomFotoDescarga)}">${ico('descargar', 14)}Foto USS</a>
      ${
        tieneAudio
          ? `<a class="boton chico" href="/clases/${ed.slug}/salida/voz-completa.mp3" download="voz-${esc(ed.slug)}.mp3">${ico('ondas', 14)}Audio MP3</a>`
          : `<button type="button" class="boton chico" id="av-gen-voz">${ico('ondas', 14)}Generar voz primero</button>`
      }
    </div>
    ${fila('camara', 'Tu video de cámara', 'camara')}
    ${soltar('up-camara', 'Tu video de cámara leyendo el guion', 'Tu cara y tu voz · con pausas de 2 s entre bloques', 'video/*')}
    <div style="height:10px"></div>
    ${fila('avatar', 'Avatar de HeyGen o Hedra', 'bot')}
    ${soltar('up-avatar', 'Video de avatar (HeyGen o Hedra)', 'Hecho con el audio de esta clase', 'video/*')}
    <div class="subida oculto" id="subiendo"><div class="medidor"><div class="medidor-barra"><i id="subida-barra"></i></div><span id="subida-txt"></span></div></div>
  </section>`;

  if (ctx.motor && ctx.motor.crearRobot) {
    $$('[data-av-svg]', cont).forEach(el => {
      const rb = ctx.motor.crearRobot(el, { tipo: el.dataset.avSvg });
      if (rb && rb.actualizar) rb.actualizar(0.4, 0, false);
    });
  }

  const genericos = new Set(['', 'SIPANCITOBOT', 'Docente USS', 'Avatar']);
  const rolesGen = new Set(['', 'Asistente docente IA', 'Centro de Informática USS']);

  $$('[data-av-id]', cont).forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.avId;
      c.avatar_tipo = id;
      if (id === 'foto' && fotoPropia) c.avatar_foto = fotoPropia.nombre;
      const cat = AVATARES_CATALOGO.find(a => a.id === id);
      if (cat) {
        if (genericos.has(String(c.avatar || '').trim())) c.avatar = cat.etq;
        if (rolesGen.has(String(c.rol_avatar || '').trim())) c.rol_avatar = cat.rol;
      }
      sucio({ corte: true });
      programarEscena(0);
      pintarPistas();
      pintarAvatar(cont);
      aviso(hayVideo ? 'Avatar elegido (quita el video de cámara abajo para verlo)' : `Avatar activo: ${cat ? cat.nombre : 'Tu foto'}`);
    };
  });

  $('#av-nombre', cont).oninput = e => {
    c.avatar = e.target.value;
    sucio();
    pintarPistas();
  };
  $('#av-rol', cont).oninput = e => {
    c.rol_avatar = e.target.value;
    sucio();
  };
  const bGenVoz = $('#av-gen-voz', cont);
  if (bGenVoz) bGenVoz.onclick = () => hooks.lanzar('voz');

  const subirFotoAvatar = async archivo => {
    if (!archivo) return;
    try {
      const jpg = await blobDe(await imagenAJpg(archivo));
      await subirArchivoClase(ed.slug, 'avatar-foto.jpg', jpg);
      c.avatar_tipo = 'foto';
      c.avatar_foto = 'avatar-foto.jpg';
      ed.version = Date.now();
      sucio({ corte: true });
      await recargarArchivos();
      aviso('Foto de avatar lista');
    } catch (e) {
      aviso(`No se pudo subir la foto: ${e.message}`, true);
    }
  };

  const ext = f => (f.name.split('.').pop() || 'mp4').toLowerCase();
  const destino = {
    'up-camara': f => `camara.${ext(f)}`,
    'up-avatar': f => `avatar.${ext(f)}`,
  };
  $$('[data-soltar]', cont).forEach(z => {
    const id = z.dataset.soltar;
    const manejar = f => (id === 'up-avatar-foto' ? subirFotoAvatar(f) : subir(f, destino[id]));
    $('input', z).onchange = e => manejar(e.target.files[0]);
    z.ondragover = e => {
      e.preventDefault();
      z.classList.add('encima');
    };
    z.ondragleave = () => z.classList.remove('encima');
    z.ondrop = e => {
      e.preventDefault();
      z.classList.remove('encima');
      manejar(e.dataTransfer.files[0]);
    };
  });
  $$('[data-borrar]', cont).forEach(b => {
    b.onclick = async () => {
      if (!(await confirmar({ titulo: '¿Quitar este archivo?', texto: b.dataset.borrar, boton: 'Quitar', peligro: true }))) return;
      await borrarArchivoClase(ed.slug, b.dataset.borrar);
      if (/^avatar-foto\./.test(b.dataset.borrar) && c.avatar_tipo === 'foto') {
        c.avatar_tipo = 'docente-anim-hombre';
        delete c.avatar_foto;
        sucio({ corte: true });
      }
      await recargarArchivos();
    };
  });
}

export function pintarDatos(cont) {
  const ed = ctx.editor;
  const c = ed.clase;
  const campos = [
    ['tema', 'Tema'],
    ['curso', 'Curso'],
    ['modulo', 'Módulo (carpeta en Google Drive)'],
    ['banda', 'Texto de la franja verde'],
    ['nivel', 'Nivel'],
    ['avatar', 'Nombre del avatar'],
    ['rol_avatar', 'Rol del avatar'],
    ['docente', 'Docente que revisó'],
    ['institucion', 'Institución'],
  ];
  const proy = c.proyecto && c.proyecto.id ? c.proyecto : null;
  cont.innerHTML = `
    <section class="panel">
      <div class="panel-cab">
        <div>
          <h2>Proyecto y sesión</h2>
          <p class="muted">Agrupa esta clase junto con las demás sesiones del mismo curso.</p>
        </div>
        ${proy ? `<div class="acciones"><a class="boton chico" href="#/proyecto/${esc(proy.id)}">${ico('capas', 14)}Abrir proyecto</a></div>` : ''}
      </div>
      <div class="campos2">
        <div>
          <label for="d-proy-sel">Proyecto</label>
          <select id="d-proy-sel"><option value="">Cargando proyectos…</option></select>
        </div>
        <div>
          <label for="d-proy-ses">Número de sesión</label>
          <input type="text" id="d-proy-ses" class="mono" value="${esc(proy ? proy.sesion || 1 : 1)}" placeholder="1">
        </div>
      </div>
      <div class="acciones" style="margin-top:10px">
        <button type="button" class="boton chico" id="b-mover-proy-ed">${ico('check', 14)}Aplicar proyecto y sesión</button>
      </div>
    </section>
    <section class="panel">
      <div class="panel-cab"><div><h2>Datos de la clase</h2><p class="muted">El avatar aparece en el recuadro de cámara; el docente, abajo a la derecha del video.</p></div></div>
      <div class="campos2">${campos.map(([k, n]) => `<div><label for="d-${k}">${n}</label><input type="text" id="d-${k}" data-k="${k}" value="${esc(c[k])}"></div>`).join('')}</div>
    </section>
    <section class="panel peligro-zona">
      <div class="panel-cab"><div><h2>Zona de peligro</h2><p class="muted">Elimina permanentemente la carpeta de la clase y sus videos generados de tu disco.</p></div>
        <div class="acciones"><button class="boton peligro" id="b-borrar">${ico('basura')}Eliminar del disco</button></div></div>
    </section>`;

  listarProyectos()
    .then(lista => {
      const sel = $('#d-proy-sel', cont);
      if (!sel) return;
      sel.innerHTML = lista
        .map(p => `<option value="${esc(p.id)}" ${proy && proy.id === p.id ? 'selected' : ''}>${esc(p.nombre)} (${p.totalSesiones} ${p.totalSesiones === 1 ? 'sesión' : 'sesiones'})</option>`)
        .join('');
    })
    .catch(() => {});

  $('#b-mover-proy-ed', cont).onclick = async () => {
    const pid = $('#d-proy-sel', cont).value;
    const ses = Math.max(1, parseInt($('#d-proy-ses', cont).value, 10) || 1);
    if (!pid) return;
    const btn = $('#b-mover-proy-ed', cont);
    btn.disabled = true;
    try {
      const proyAct = await agregarClaseAProyecto(pid, ed.slug, ses);
      c.proyecto = { id: proyAct.id, nombre: proyAct.nombre, sesion: ses };
      const volverEl = $('.ed2-volver');
      if (volverEl) volverEl.href = `#/proyecto/${encodeURIComponent(proyAct.id)}`;
      const temaEl = $('#ed-tema');
      if (temaEl) temaEl.textContent = `S${dos(ses)} · ${c.tema || ''}`;
      aviso(`Movida a «${proyAct.nombre}» como Sesión ${dos(ses)}`);
      pintarDatos(cont);
    } catch (err) {
      aviso(err.message || 'No se pudo cambiar de proyecto', true);
      btn.disabled = false;
    }
  };
  $$('[data-k]', cont).forEach(i => {
    i.oninput = () => {
      c[i.dataset.k] = i.value;
      sucio();
    };
  });
  $('#b-borrar').onclick = async () => {
    if (
      !(await confirmar({
        titulo: '¿Eliminar esta clase del disco?',
        texto: `${c.tema} — Se borrarán permanentemente su carpeta y sus videos generados.`,
        boton: 'Eliminar del disco',
        peligro: true,
      }))
    ) {
      return;
    }
    await eliminarClase(ed.slug);
    ctx.editor = null;
    aviso('Clase eliminada del disco');
    location.hash = '#/';
  };
}
