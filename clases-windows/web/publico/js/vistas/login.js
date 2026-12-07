import { $ } from '../core/dom.js';
import { ctx } from '../core/estado.js';
import { iniciarSesion } from '../api/sistema.api.js';

/**
 * Control de formulario de inicio de sesión en portada.
 */
export function enlazarLogin(onAutenticado) {
  const form = $('#f-login');
  if (!form || form.dataset.enlazado) return;
  form.dataset.enlazado = '1';
  const input = $('#clave');
  const errEl = $('#clave-err');
  const estadoEl = $('#login-estado');
  const boton = $('#b-entrar') || $('button[type="submit"]', form);
  if (input) {
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') === 'true' && input.value.trim()) {
        input.removeAttribute('aria-invalid');
        if (errEl) errEl.hidden = true;
      }
    });
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const val = (input && input.value) || '';
    if (!val.trim()) {
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
      if (errEl) {
        errEl.textContent = 'Escribe la clave del equipo.';
        errEl.hidden = false;
      }
      if (estadoEl) {
        estadoEl.textContent = 'Revisa el campo señalado.';
        estadoEl.classList.add('is-error');
      }
      return;
    }
    if (input) input.removeAttribute('aria-invalid');
    if (errEl) errEl.hidden = true;
    if (boton) boton.disabled = true;
    if (estadoEl) {
      estadoEl.textContent = 'Verificando acceso…';
      estadoEl.classList.remove('is-error');
    }
    try {
      await iniciarSesion(val);
      if (estadoEl) estadoEl.textContent = '';
      if (input) input.value = '';
      location.hash = '#/';
      await onAutenticado();
    } catch (err) {
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        input.select();
      }
      if (errEl) {
        errEl.textContent = err.message || 'No se pudo iniciar sesión.';
        errEl.hidden = false;
      }
      if (estadoEl) {
        estadoEl.textContent = err.message || 'No se pudo iniciar sesión.';
        estadoEl.classList.add('is-error');
      }
    } finally {
      if (boton) boton.disabled = false;
    }
  };
}

export function mostrarLogin(irAlAcceso = false, { desmontarWorkspace, onAutenticado } = {}) {
  ctx.editor = null;
  clearTimeout(ctx.sondeo);
  document.body.classList.remove('con-sesion');
  if (desmontarWorkspace) desmontarWorkspace();
  document.title = 'Estudio de clases USS: clases en video con IA para docentes';
  enlazarLogin(onAutenticado);
  if (irAlAcceso) {
    const acc = $('#acceso');
    if (acc) acc.scrollIntoView({ behavior: 'auto', block: 'start' });
    const clave = $('#clave');
    if (clave) clave.focus();
  }
}
