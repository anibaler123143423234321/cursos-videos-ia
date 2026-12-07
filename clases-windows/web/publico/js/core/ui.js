import { $, esc } from './dom.js';
import { ico } from './iconos.js';
import { APPS_URL_SUG } from './constantes.js';

/**
 * Componentes de notificación, confirmación y galería común.
 */
export function aviso(msg, error = false) {
  const cont = $('#avisos');
  if (!cont) {
    const st = $('#login-estado');
    if (st) {
      st.textContent = msg;
      st.classList.toggle('is-error', !!error);
    }
    return;
  }
  const t = document.createElement('div');
  t.className = `toast ${error ? 'error' : 'ok'}`;
  t.setAttribute('role', error ? 'alert' : 'status');
  t.innerHTML = `${ico(error ? 'alerta' : 'check', 18)}<span>${esc(msg)}</span><button class="toast-x" type="button" aria-label="Cerrar">${ico('x', 14)}</button>`;
  cont.append(t);
  const quitar = () => {
    t.classList.add('sale');
    setTimeout(() => t.remove(), 200);
  };
  $('.toast-x', t).onclick = quitar;
  setTimeout(quitar, error ? 9000 : 3500);
}

export function confirmar({ titulo, texto = '', boton = 'Confirmar', peligro = false }) {
  return new Promise(listo => {
    const d = document.createElement('dialog');
    d.className = 'modal';
    d.innerHTML = `<form method="dialog"><h3>${esc(titulo)}</h3>${texto ? `<p>${esc(texto)}</p>` : ''}
      <div class="modal-pie"><button class="boton" value="no">Cancelar</button><button class="boton ${peligro ? 'peligro-lleno' : 'prim'}" value="si">${esc(boton)}</button></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => {
      listo(d.returnValue === 'si');
      d.remove();
    });
    d.showModal();
    $('button[value=si]', d).focus();
  });
}

export function abrirGaleria(imgs) {
  const d = document.createElement('dialog');
  d.className = 'modal galeria-modal';
  const leyenda = u => {
    const m = /(\d{2})-([ab])\.jpg/.exec(u);
    return m ? `Bloque ${m[1]} · ${m[2] === 'a' ? 'a la mitad' : 'al final'}` : 'Final';
  };
  d.innerHTML = `<div class="galeria-cab"><h3>Diapositivas (${imgs.length} capturas)</h3><button class="icono-boton" aria-label="Cerrar">${ico('x', 18)}</button></div>
    <div class="galeria">${imgs.map(u => `<figure><a href="${u}" target="_blank" rel="noopener"><img src="${u}" loading="lazy" alt="${leyenda(u)}"></a><figcaption>${leyenda(u)}</figcaption></figure>`).join('')}</div>`;
  document.body.append(d);
  $('.galeria-cab button', d).onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
}

export const sugerirUrlApp = txt => (APPS_URL_SUG.find(([re]) => re.test(String(txt || ''))) || [])[1] || '';
export const esPromptCaptura = txt => /captura de pantalla|interfaz real|ventana de (navegador|programa)|escritorio/i.test(String(txt || ''));
