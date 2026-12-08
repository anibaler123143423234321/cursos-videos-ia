import { $, $$ } from './dom.js';
import { aviso } from './ui.js';

/**
 * Dictado gratuito por voz (Web Speech API / Google en Chrome y Edge).
 */
let dictadoActual = null;

export function detenerDictado() {
  return dictadoActual ? dictadoActual.detener() : Promise.resolve();
}

export function enlazarDictado(raiz = document) {
  if (dictadoActual && !dictadoActual.campo.isConnected) detenerDictado();
  $$('[data-dictar]', raiz).forEach(btn => {
    if (btn.dataset.dictadoListo) return;
    btn.dataset.dictadoListo = '1';
    btn.onclick = async () => {
      const sel = btn.dataset.dictar;
      const campo = $(sel, raiz) || $(sel);
      if (!campo) return;
      if (dictadoActual && dictadoActual.btn === btn) {
        await detenerDictado();
        return;
      }
      await detenerDictado();
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        aviso('El dictado gratis de Google funciona en Google Chrome o Microsoft Edge.', true);
        return;
      }
      if (!window.isSecureContext) {
        aviso('Por seguridad del navegador, el micrófono solo funciona entrando por http://localhost:8080 o HTTPS.', true);
        return;
      }
      const estadoEl = $(`[data-dictar-estado="${sel}"]`, raiz) || $(`[data-dictar-estado="${sel}"]`);
      const textoBaseEstado = estadoEl ? estadoEl.textContent : '';
      const spanBtn = $('span', btn);
      const textoBaseBtn = spanBtn ? spanBtn.textContent : '';
      const rec = new SR();
      rec.lang = 'es-PE';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      const prefijo = campo.value;
      const sep = !prefijo || /\s$/.test(prefijo) ? '' : (campo.dataset.dictadoSep === 'linea' ? '\n' : ' ');
      let confirmado = '';
      let parcial = '';
      let limpio = false;
      let resolverFin;
      const finPromesa = new Promise(r => { resolverFin = r; });

      const limpiar = () => {
        if (!limpio) {
          limpio = true;
          btn.classList.remove('escuchando');
          btn.setAttribute('aria-pressed', 'false');
          if (spanBtn) spanBtn.textContent = textoBaseBtn;
          if (estadoEl) estadoEl.textContent = textoBaseEstado;
          campo.classList.remove('dictando');
          if (dictadoActual && dictadoActual.btn === btn) dictadoActual = null;
        }
        resolverFin();
      };

      const aplicar = (texto) => {
        if (!campo.isConnected) return;
        const t = texto.trimStart();
        campo.value = t ? `${prefijo}${sep}${t}` : prefijo;
        if (campo.tagName === 'TEXTAREA') campo.scrollTop = campo.scrollHeight;
        campo.dispatchEvent(new Event('input', { bubbles: true }));
      };

      dictadoActual = {
        btn,
        campo,
        detener: () => {
          try { rec.stop(); } catch { limpiar(); }
          return Promise.race([finPromesa, new Promise(r => setTimeout(() => { limpiar(); r(); }, 300))]);
        },
      };

      btn.classList.add('escuchando');
      btn.setAttribute('aria-pressed', 'true');
      if (spanBtn) spanBtn.textContent = 'Detener dictado';
      if (estadoEl) estadoEl.textContent = 'Escuchando… habla ahora';
      campo.classList.add('dictando');
      campo.focus();

      rec.onresult = e => {
        let f = '';
        let p = '';
        for (let i = 0; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) f += t;
          else p += t;
        }
        confirmado = f.trimStart();
        parcial = p.trimStart();
        const vivo = [confirmado, parcial].filter(Boolean).join(confirmado && parcial && !/\s$/.test(confirmado) ? ' ' : '');
        aplicar(vivo);
        if (estadoEl) estadoEl.textContent = parcial ? `Escuchando: «${parcial}»` : 'Escuchando… habla ahora';
      };

      rec.onerror = e => {
        const msgs = {
          'not-allowed': ['Permiso de micrófono denegado. Actívalo en el candado junto a la dirección.', true],
          'service-not-allowed': ['Permiso de micrófono denegado. Actívalo en el candado junto a la dirección.', true],
          'audio-capture': ['No se detectó ningún micrófono en esta PC.', true],
          network: ['El servicio de voz de Google necesita conexión a internet en Chrome o Edge.', true],
          'no-speech': ['No se escuchó voz. Intenta hablar más cerca del micrófono.', false],
        };
        if (e.error in msgs) aviso(...msgs[e.error]);
        else if (e.error !== 'aborted') aviso(`No se pudo transcribir (${e.error})`, true);
      };

      rec.onend = () => {
        const final = [confirmado, parcial].filter(Boolean).join(confirmado && parcial && !/\s$/.test(confirmado) ? ' ' : '');
        if (final) aplicar(final);
        limpiar();
      };

      try {
        rec.start();
      } catch (err) {
        limpiar();
        aviso(err.message || 'No se pudo iniciar el micrófono', true);
      }
    };
  });
}
