import { api } from './http.js';

/**
 * Endpoints AJAX de Estudio de Imágenes (IA gratuita, capturas Web/PC y Wikimedia).
 */
export const estadoImagenes = () => api('/api/imagenes/estado');

export const capturarUrl = url =>
  api('/api/imagenes/capturar-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });

export const abrirSesionWeb = url =>
  api('/api/imagenes/abrir-sesion', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });

export const capturarPantalla = (demoraMs = 0) =>
  api('/api/imagenes/capturar-pantalla', {
    method: 'POST',
    body: JSON.stringify({ demoraMs }),
  });

export const generarImagen = ({ prompt, proveedor = 'auto' }) =>
  api('/api/imagenes/generar', {
    method: 'POST',
    body: JSON.stringify({ prompt, proveedor }),
  });

export const buscarImagenesStock = q =>
  api('/api/imagenes/buscar', {
    method: 'POST',
    body: JSON.stringify({ q }),
  });

export const descargarImagenStock = url =>
  api('/api/imagenes/descargar', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });

export const probarCloudflare = ({ accountId = '', apiToken = '', modelo = '' } = {}) =>
  api('/api/imagenes/probar-cloudflare', {
    method: 'POST',
    body: JSON.stringify({ accountId, apiToken, modelo }),
  });
