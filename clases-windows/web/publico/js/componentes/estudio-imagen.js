import { $, $$, esc, cargarHtml } from '../core/dom.js';
import { ico } from '../core/iconos.js';
import { aviso, sugerirUrlApp, esPromptCaptura } from '../core/ui.js';
import { enlazarDictado, detenerDictado } from '../core/dictado.js';
import { imagenAJpg } from '../core/archivos.js';
import {
  estadoImagenes,
  capturarUrl,
  abrirSesionWeb,
  capturarPantalla,
  generarImagen,
  buscarImagenesStock,
  descargarImagenStock,
} from '../api/imagenes.api.js';

/**
 * Estudio unificado de imágenes:
 * 1) IA gratuita (Cloudflare FLUX.1, Hugging Face, OpenAI compatible)
 * 2) Captura real de web (Playwright 1920x1080)
 * 3) Captura real de escritorio Windows/Mac o portapapeles Ctrl+V
 * 4) Fotos reales Wikimedia Commons / subida de archivo
 */
export async function abrirEstudioImagen({
  titulo = 'Obtener imagen real o con IA',
  promptInicial = '',
  consultaInicial = '',
  urlSugerida = '',
  tabInicial = '',
  alElegir,
}) {
  const d = document.createElement('dialog');
  d.className = 'modal modal-img-estudio';
  const capAuto = esPromptCaptura(promptInicial);
  const urlDef = urlSugerida || sugerirUrlApp(`${promptInicial} ${consultaInicial}`) || 'https://mail.google.com';
  let tab = tabInicial || (capAuto ? 'captura' : 'ia');
  let elegida = '';
  let infoElegida = '';
  let metaElegida = {};

  await cargarHtml('estudio-imagen', d);
  $('#img-est-titulo', d).textContent = titulo;
  $('#img-web-url', d).value = urlDef;
  $('#img-ia-prompt', d).value =
    promptInicial ||
    `Fotografía real y luminosa relacionada con: ${consultaInicial || 'educación tecnológica'}, horizontal 16:9, sin texto y sin marcas de agua.`;
  $('#img-stock-q', d).value = consultaInicial || '';
  if (capAuto) $('#img-ia-aviso', d).classList.remove('oculto');
  if (promptInicial) $('#img-gemini-caja', d).classList.remove('oculto');

  document.body.append(d);
  enlazarDictado(d);
  d.addEventListener('close', () => {
    detenerDictado();
    d.remove();
  });
  $('.modal-cerrar-x', d).onclick = () => d.close();
  $('#img-cancelar', d).onclick = () => d.close();

  const ponerPreview = (dataUrl, info = '', meta = {}) => {
    elegida = dataUrl;
    infoElegida = info;
    metaElegida = meta;
    $('#img-prev', d).innerHTML = `<img src="${dataUrl}" alt="Vista previa de imagen">`;
    $('#img-prev-info', d).textContent = info;
    $('#img-usar', d).disabled = false;
  };

  const leerArchivo = f =>
    new Promise((ok, mal) => {
      if (!f || !/^image\/(png|jpeg|webp)/.test(f.type || '')) {
        return mal(new Error('El archivo debe ser PNG, JPG o WebP'));
      }
      if (f.size > 10 * 1024 * 1024) return imagenAJpg(f).then(ok, mal);
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = () => mal(new Error('No pude leer la imagen'));
      r.readAsDataURL(f);
    });

  const pintarTabs = () => {
    $$('.img-est-tab', d).forEach(b => b.classList.toggle('activo', b.dataset.tab === tab));
    $$('.img-est-panel', d).forEach(p => p.classList.toggle('oculto', p.dataset.panel !== tab));
  };
  $$('.img-est-tab', d).forEach(b => {
    b.onclick = () => {
      tab = b.dataset.tab;
      pintarTabs();
    };
  });
  pintarTabs();

  estadoImagenes()
    .then(st => {
      if (!d.isConnected) return;
      const h = $('#img-ia-ayuda', d);
      if (st.cloudflare) h.innerHTML = '<b>Listo:</b> Cloudflare FLUX.1 configurado (≈ 170 fotos gratis/día).';
      else if (st.openai) h.textContent = 'Listo: usando tu API de imágenes configurada en Ajustes.';
      else {
        h.innerHTML =
          'Sin Cloudflare configurado: se intentará con Hugging Face Space gratis (puede tener cola). Para mayor velocidad y ~170 fotos/día gratis, configura <b>Cloudflare FLUX.1</b> en Ajustes.';
      }
      if (!st.capturaPantalla) $('#img-pc-cap', d).disabled = true;
    })
    .catch(() => {});

  d.addEventListener('paste', async e => {
    const items = [...((e.clipboardData && e.clipboardData.items) || [])];
    const imgItem = items.find(x => /^image\//.test(x.type));
    if (!imgItem) return;
    e.preventDefault();
    try {
      const f = imgItem.getAsFile();
      ponerPreview(await leerArchivo(f), 'Pegada desde el portapapeles');
      aviso('Imagen pegada desde el portapapeles');
    } catch (err) {
      aviso(err.message, true);
    }
  });

  $('#img-web-cap', d).onclick = async () => {
    const b = $('#img-web-cap', d);
    const url = $('#img-web-url', d).value.trim();
    b.disabled = true;
    b.textContent = 'Capturando…';
    try {
      const r = await capturarUrl(url);
      ponerPreview(r.dataUrl, `Captura web · ${r.urlFinal || url}`);
      aviso('Captura web lista');
    } catch (err) {
      aviso(err.message, true);
    }
    b.disabled = false;
    b.innerHTML = `${ico('camara', 14)} Capturar web`;
  };

  $('#img-web-login', d).onclick = async () => {
    const url = $('#img-web-url', d).value.trim() || 'https://mail.google.com';
    try {
      await abrirSesionWeb(url);
      aviso('Se abrió el navegador: inicia sesión, ciérralo al terminar y pulsa «Capturar web».');
    } catch (err) {
      aviso(err.message, true);
    }
  };

  $('#img-pc-cap', d).onclick = async () => {
    const b = $('#img-pc-cap', d);
    const st = $('#img-pc-estado', d);
    b.disabled = true;
    try {
      for (let s = 3; s >= 1; s--) {
        st.textContent = `Cambia a la ventana que quieres capturar… ${s}`;
        await new Promise(r => setTimeout(r, 1000));
        if (!d.isConnected) return;
      }
      st.textContent = 'Capturando…';
      const r = await capturarPantalla(0);
      ponerPreview(r.dataUrl, 'Captura real del escritorio');
      aviso('Pantalla capturada');
    } catch (err) {
      aviso(err.message, true);
    }
    st.textContent = '';
    b.disabled = false;
  };

  $('#img-ia-gen', d).onclick = async () => {
    const b = $('#img-ia-gen', d);
    const prompt = $('#img-ia-prompt', d).value.trim();
    const proveedor = $('#img-ia-prov', d).value;
    if (!prompt) return aviso('Escribe una descripción para generar la imagen', true);
    b.disabled = true;
    b.innerHTML = '<span class="anillo-carga"></span> Generando…';
    const ayuda = $('#img-ia-ayuda', d);
    if (ayuda) {
      ayuda.innerHTML = `Enviando petición a <b>${esc(proveedor)}</b> · prompt (${prompt.length} chars)…`;
    }
    try {
      const r = await generarImagen({ prompt, proveedor });
      const seg = r.duracionMs ? `${(r.duracionMs / 1000).toFixed(2)}s` : '';
      const detalles = [r.modelo, r.pasos ? `${r.pasos} steps` : '', r.httpStatus ? `HTTP ${r.httpStatus}` : '', seg, r.tamanoKB ? `${r.tamanoKB} KB` : ''].filter(Boolean).join(' · ');
      ponerPreview(r.dataUrl, `${r.proveedor}${detalles ? ` · ${detalles}` : ''}`, { prompt, proveedor: r.proveedor || proveedor });
      if (ayuda) {
        ayuda.innerHTML = `<b>${esc(r.proveedor)}</b>${detalles ? ` · <span class="mono">${esc(detalles)}</span>` : ''}${r.endpoint ? `<br><code class="mono">${esc(r.endpoint)}</code>` : ''}`;
      }
      aviso(`Imagen generada con ${r.proveedor}`);
    } catch (err) {
      if (ayuda) ayuda.innerHTML = `<span style="color:var(--rojo)"><b>Error:</b> ${esc(err.message)}</span>`;
      aviso(err.message, true);
    }
    b.disabled = false;
    b.innerHTML = `${ico('chispas', 14)} Generar imagen`;
  };

  const buscarStock = async () => {
    const q = $('#img-stock-q', d).value.trim();
    const cont = $('#img-stock-res', d);
    if (!q) return aviso('Escribe qué foto quieres buscar', true);
    cont.innerHTML = '<p class="ayuda">Buscando fotos reales…</p>';
    try {
      const { fotos = [] } = await buscarImagenesStock(q);
      cont.innerHTML = fotos.length
        ? fotos
            .map(
              f =>
                `<button type="button" class="img-stock-item" data-url="${esc(f.url)}" title="${esc(f.titulo)}"><img src="${esc(f.thumb)}" alt="${esc(f.titulo)}" loading="lazy"><span>${esc(f.titulo)}</span></button>`,
            )
            .join('')
        : '<p class="ayuda">No hubo coincidencias. Prueba palabras más simples (o en inglés).</p>';
      $$('.img-stock-item', cont).forEach(btn => {
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            const r = await descargarImagenStock(btn.dataset.url);
            ponerPreview(r.dataUrl, 'Foto gratuita de Wikimedia Commons');
          } catch (err) {
            aviso(err.message, true);
          }
          btn.disabled = false;
        };
      });
    } catch (err) {
      cont.innerHTML = `<p class="ayuda">${esc(err.message)}</p>`;
    }
  };
  $('#img-stock-buscar', d).onclick = buscarStock;
  $('#img-stock-q', d).onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      buscarStock();
    }
  };

  $('#img-file-up', d).onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      ponerPreview(await leerArchivo(f), f.name);
    } catch (err) {
      aviso(err.message, true);
    }
  };
  const soltar = $('#img-soltar', d);
  soltar.ondragover = e => {
    e.preventDefault();
    soltar.classList.add('encima');
  };
  soltar.ondragleave = () => soltar.classList.remove('encima');
  soltar.ondrop = async e => {
    e.preventDefault();
    soltar.classList.remove('encima');
    const f = e.dataTransfer.files[0];
    if (f) {
      try {
        ponerPreview(await leerArchivo(f), f.name);
      } catch (err) {
        aviso(err.message, true);
      }
    }
  };
  const bCopiarP = $('#img-copiar-p', d);
  if (bCopiarP) {
    bCopiarP.onclick = async () => {
      await navigator.clipboard.writeText(promptInicial);
      aviso('Prompt copiado');
    };
  }

  $('#img-usar', d).onclick = async () => {
    if (!elegida) return;
    const b = $('#img-usar', d);
    b.disabled = true;
    b.textContent = 'Guardando…';
    try {
      await alElegir(elegida, infoElegida, metaElegida);
      d.close();
    } catch (err) {
      aviso(err.message || 'No se pudo guardar la imagen', true);
      b.disabled = false;
      b.innerHTML = `${ico('check', 14)} Usar esta imagen`;
    }
  };

  d.showModal();
}
