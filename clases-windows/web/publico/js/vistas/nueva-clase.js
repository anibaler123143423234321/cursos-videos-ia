import { $, esc, mmss, dos, palabras, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { OBJETIVO_PALABRAS } from '../core/constantes.js';
import { aviso } from '../core/ui.js';
import { enlazarDictado, detenerDictado } from '../core/dictado.js';
import { aLaminas } from '../core/archivos.js';
import { crearClase, crearClaseStream } from '../api/clases.api.js';

/**
 * Vista asistente para crear una nueva clase (con dictado Google, IA o láminas PDF/imagen).
 */
export async function vistaNueva() {
  ctx.editor = null;
  await cargarHtml('nueva-clase', ctx.app);
  const f = $('#f-nueva');
  if (!f) return;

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
      aviso('Escribe el tema de la clase', true);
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
        <div><dt>Tema</dt><dd id="r-tema"></dd></div>
        <div><dt>Láminas</dt><dd id="r-laminas"></dd></div>
        <div><dt>Guion</dt><dd id="r-modo"></dd></div>
        <div><dt id="r-dur-t">Duración</dt><dd id="r-dur"></dd></div>
        <div><dt>Tiempo de creación</dt><dd id="r-tiempo"></dd></div>
      </dl>
      <button class="boton prim ancho grande" id="b-crear"></button>
      <div class="nota-lima">${ico('info')}<span id="r-nota"></span></div>`;
  };

  const resumen = () => {
    const modo = f.modo.value;
    const img = conImagenes();
    const manual = modo === 'manual';
    const n = laminas.length;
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
    actualizar();
  });
  pintarModos();
  lado();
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
    if (modo !== 'manual') f.classList.add('en-vivo');
    const inicio = Date.now();
    $('#lado-nueva').innerHTML =
      modo === 'manual'
        ? '<div class="generando"><div class="orbita"></div><h3>Creando la clase…</h3></div>'
        : `<div class="generando">
        <div class="orbita"></div>
        <h3>${img ? 'La IA está mirando tus láminas' : 'La IA está escribiendo tu clase'}</h3>
        <p class="ia-fase-txt" id="ia-fase-txt">${img ? 'Preparando láminas…' : 'Conectando con la IA…'}</p>
        <div class="ia-stream-meta">
          <div class="cronometro" id="crono">0:00</div>
          <span class="pildora lima" id="ia-palabras">0 palabras</span>
        </div>
        <div class="ia-stream-box" id="ia-stream" aria-live="polite"><span id="ia-stream-txt">${ctx.estado && ctx.estado.streaming ? 'Esperando las primeras palabras…' : 'El servidor local es de una versión anterior: la clase se está creando, pero para ver las palabras en vivo cierra y vuelve a abrir INICIAR-WEB.bat.'}</span><span class="ia-cursor" aria-hidden="true"></span></div>
        <ol class="pasos-ia" id="pasos-ia">
          <li data-step="1" class="activo"><b>1</b>${img ? 'Lo que dice la voz en cada lámina' : 'Guion, agenda y pronunciación'}</li>
          <li data-step="2"><b>2</b>${img ? 'Agenda y pronunciación' : 'Diapositivas HTML animadas'}</li>
          ${img ? '' : '<li data-step="3"><b>3</b>Imágenes reales automáticas</li>'}
          <li data-step="${img ? 3 : 4}"><b>${img ? 3 : 4}</b>Se abre el editor para que revises</li>
        </ol>
        <p class="ayuda" style="margin-top:14px">No cierres esta pestaña.</p></div>`;
    const reloj = setInterval(() => {
      const c = $('#crono');
      if (c) c.textContent = mmss((Date.now() - inicio) / 1000);
      else clearInterval(reloj);
    }, 500);
    let textoVivo = '';
    const actualizarPasoIa = n => {
      const lista = $('#pasos-ia');
      if (!lista) return;
      lista.querySelectorAll('li[data-step]').forEach(li => {
        const k = +li.dataset.step;
        li.classList.toggle('hecho', k < n);
        li.classList.toggle('activo', k === n);
      });
    };
    try {
      const cuerpo = { ficha, modo, guion };
      if (img) cuerpo.laminas = laminas.map(l => l.url);
      const r =
        modo === 'manual'
          ? await crearClase(cuerpo)
          : await crearClaseStream(cuerpo, {
              onFase: ({ paso: pFase, mensaje }) => {
                const el = $('#ia-fase-txt');
                if (el && mensaje) el.textContent = mensaje;
                if (pFase) actualizarPasoIa(pFase);
              },
              onDelta: ({ texto: trozo }) => {
                if (!trozo) return;
                textoVivo += trozo;
                const txtEl = $('#ia-stream-txt');
                const boxEl = $('#ia-stream');
                const cntEl = $('#ia-palabras');
                if (txtEl) txtEl.textContent = textoVivo;
                if (cntEl) cntEl.textContent = `${palabras(textoVivo)} palabras`;
                if (boxEl) boxEl.scrollTop = boxEl.scrollHeight;
              },
            });
      clearInterval(reloj);
      location.hash = `#/clase/${r.slug}`;
      const msgOk = r.aviso || (r.imagenesAuto ? `Clase creada con ${r.imagenesAuto} imágenes reales automáticas` : 'Clase creada: revisa el guion y las diapositivas');
      setTimeout(() => aviso(msgOk, !!r.aviso), 600);
    } catch (err) {
      clearInterval(reloj);
      aviso(err.message, true);
      f.classList.remove('en-vivo');
      $('#fs-nueva').disabled = false;
      lado();
      resumen();
    }
  };
}
