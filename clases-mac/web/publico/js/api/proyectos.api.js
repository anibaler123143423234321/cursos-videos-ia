import { api } from './http.js';

/**
 * Endpoints AJAX para proyectos de clases (agrupación de múltiples sesiones/videos).
 */
export const listarProyectos = () => api('/api/proyectos');

export const obtenerProyecto = id => api(`/api/proyectos/${encodeURIComponent(id)}`);

export const crearProyecto = datos =>
  api('/api/proyectos', {
    method: 'POST',
    body: JSON.stringify(datos),
  });

export const actualizarProyecto = (id, datos) =>
  api(`/api/proyectos/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(datos),
  });

export const eliminarProyecto = (id, { eliminarSesiones = false } = {}) =>
  api(`/api/proyectos/${encodeURIComponent(id)}${eliminarSesiones ? '?sesiones=1' : ''}`, {
    method: 'DELETE',
  });

export const reordenarSesionesProyecto = (id, slugs) =>
  api(`/api/proyectos/${encodeURIComponent(id)}/reordenar`, {
    method: 'POST',
    body: JSON.stringify({ slugs }),
  });

export const agregarClaseAProyecto = (id, slug, sesion = null) =>
  api(`/api/proyectos/${encodeURIComponent(id)}/agregar-clase`, {
    method: 'POST',
    body: JSON.stringify({ slug, ...(sesion ? { sesion } : {}) }),
  });

export const generarTemarioProyecto = ({ nombre, nivel = 'Básico', curso = '', descripcion = '', cantidad = 8, modo = 'gratis', proyectoId = '' }) =>
  api('/api/proyectos/temario', {
    method: 'POST',
    body: JSON.stringify({ nombre, nivel, curso, descripcion, cantidad, modo, ...(proyectoId ? { proyectoId } : {}) }),
  });

export const guardarTemarioProyecto = (id, temario, descripcion = '') =>
  api(`/api/proyectos/${encodeURIComponent(id)}/temario`, {
    method: 'PUT',
    body: JSON.stringify({ temario, descripcion }),
  });
