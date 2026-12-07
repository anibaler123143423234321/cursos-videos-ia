import { $, esc } from '../core/dom.js';
import { ico, marcaIco } from '../core/iconos.js';
import { ctx } from '../core/estado.js';
import { aviso } from '../core/ui.js';
import { obtenerEstado } from '../api/sistema.api.js';

/**
 * Modal de requisitos obligatorios (ffmpeg, navegador, IA, voz).
 */
export const faltanRequisitos = () =>
  (ctx.estado && ctx.estado.requisitos && ctx.estado.requisitos.faltan) || [];

export function abrirRequisitos({ onActualizarLateral, onIrAjustes } = {}) {
  const viejo = $('dialog.modal-req');
  if (viejo) viejo.remove();
  const d = document.createElement('dialog');
  d.className = 'modal modal-req';
  d.setAttribute('aria-labelledby', 'req-titulo');
  document.body.append(d);

  const pintar = () => {
    const R = ctx.estado.requisitos || { faltan: [], opcionales: [] };
    const faltan = R.faltan;
    if (!faltan.length) {
      d.innerHTML = `<div class="req-cab">
          <div class="req-icono ok" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-17"/></svg></div>
          <h3 id="req-titulo">Todo listo para crear videos</h3>
          <p>Esta PC ya tiene lo necesario: ${esc(R.sistema === 'windows' ? 'Windows' : R.sistema === 'mac' ? 'Mac' : 'el equipo')} con ffmpeg, navegador, IA y voz.</p></div>
        <div class="req-pie"><button class="boton prim" type="button" data-cerrar>Empezar</button></div>`;
      $('[data-cerrar]', d).onclick = () => d.close();
      $('[data-cerrar]', d).focus();
      return;
    }
    const tituloModal = faltan.length === 1 ? 'Falta 1 paso para crear videos' : `Faltan ${faltan.length} pasos para crear videos`;
    const sub = R.local
      ? 'Hazlos una sola vez en esta PC. Sin ellos, la clase no se crea o sale incompleta.'
      : 'Estos pasos se hacen en la PC del estudio: avísale a quien la maneja. Sin ellos, la clase no se crea o sale incompleta.';
    d.innerHTML = `<div class="req-cab">
        <div class="req-icono" aria-hidden="true"><span>!</span></div>
        <h3 id="req-titulo">${esc(tituloModal)}</h3>
        <p>${esc(sub)}</p></div>
      <ol class="req-lista">${faltan.map((f, i) => `<li class="req-item">
          <span class="req-marca">${marcaIco(f.icono)}<i>${i + 1}</i></span>
          <div class="req-texto"><b>${esc(f.titulo)}</b><small>${esc(f.porque)}</small>
            <ol class="req-pasos">${f.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
            ${f.enlace || f.ajuste ? `<div class="req-acciones">
              ${f.enlace ? `<a class="boton chico" href="${esc(f.enlace.url)}" target="_blank" rel="noopener">${esc(f.enlace.texto)}${ico('externo', 14)}</a>` : ''}
              ${f.ajuste ? `<button class="boton chico lima" type="button" data-ajuste-req="${esc(f.ajuste.id)}">${esc(f.ajuste.texto)}</button>` : ''}
            </div>` : ''}
          </div></li>`).join('')}</ol>
      ${R.opcionales && R.opcionales.length ? `<p class="req-opc"><b>Opcional, cuando quieras:</b> ${R.opcionales.map(o => `<a href="#/ajustes" data-ajuste-req="${esc(o.id)}">${esc(o.titulo)}</a> (${esc(o.texto)})`).join(' · ')}.</p>` : ''}
      <div class="req-pie">
        <button class="boton" type="button" data-cerrar>Lo hago después</button>
        <button class="boton prim" type="button" data-revisar>${ico('recargar', 16)}Revisar otra vez</button>
      </div>`;
    $('[data-cerrar]', d).onclick = () => d.close();
    const bRev = $('[data-revisar]', d);
    bRev.onclick = async () => {
      bRev.disabled = true;
      bRev.innerHTML = '<span class="anillo-carga"></span>Revisando…';
      try {
        ctx.estado = await obtenerEstado({ revisar: true });
        if (onActualizarLateral) onActualizarLateral(location.hash.replace(/^#/, '') || '/');
        pintar();
        if (faltanRequisitos().length) aviso('Todavía falta algo: sigue los pasos de la lista.', true);
      } catch (e) {
        aviso(e.message, true);
        bRev.disabled = false;
        bRev.innerHTML = `${ico('recargar', 16)}Revisar otra vez`;
      }
    };
    d.querySelectorAll('[data-ajuste-req]').forEach(b => {
      b.onclick = e => {
        e.preventDefault();
        d.close();
        ctx.ajustePendiente = b.dataset.ajusteReq;
        if (onIrAjustes) onIrAjustes();
      };
    });
    bRev.focus();
  };

  pintar();
  d.addEventListener('close', () => d.remove());
  d.showModal();
}
