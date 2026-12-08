import { json, leerJson, texto } from '../lib/http.mjs';
import { leerEnv } from '../lib/env.mjs';
import { generarTemarioProyecto } from '../ia.mjs';
import { trabajos } from '../lib/trabajos.mjs';
import {
  listarProyectos,
  obtenerProyecto,
  crearProyecto,
  actualizarProyecto,
  eliminarProyecto,
  asignarClaseAProyecto,
  reordenarSesionesProyecto,
  guardarTemarioProyecto,
} from '../lib/proyectos.mjs';

export async function manejarRutasProyectos(req, res, url) {
  const p = url.pathname;
  const m = patron => patron.exec(p);
  let r;

  if (p === '/api/proyectos' && req.method === 'GET') {
    return json(res, 200, listarProyectos());
  }
  if (p === '/api/proyectos' && req.method === 'POST') {
    try {
      const datos = await leerJson(req);
      return json(res, 201, crearProyecto(datos));
    } catch (e) {
      return json(res, 400, { error: texto(e) });
    }
  }
  if (p === '/api/proyectos/temario' && req.method === 'POST') {
    try {
      const datos = await leerJson(req);
      const existente = datos.proyectoId ? obtenerProyecto(datos.proyectoId) : null;
      const resTem = await generarTemarioProyecto({
        nombre: datos.nombre || (existente && existente.nombre) || '',
        nivel: datos.nivel || (existente && existente.nivel) || 'Básico',
        curso: datos.curso || (existente && existente.curso) || '',
        descripcion: datos.descripcion || (existente && existente.descripcion) || '',
        cantidad: Math.max(8, Number(datos.cantidad) || 8),
        sesionesExistentes: existente ? existente.sesiones || [] : [],
        modo: datos.modo || 'gratis',
        env: leerEnv(),
      });
      if (existente) {
        const proyectoActualizado = guardarTemarioProyecto(existente.id, resTem.temario, resTem.descripcion);
        return json(res, 200, { ...resTem, proyecto: proyectoActualizado });
      }
      return json(res, 200, resTem);
    } catch (e) {
      return json(res, 502, { error: texto(e) });
    }
  }
  if ((r = m(/^\/api\/proyectos\/([a-z0-9-]+)\/temario$/)) && req.method === 'PUT') {
    try {
      const { temario = [], descripcion = '' } = await leerJson(req);
      const proy = guardarTemarioProyecto(r[1], temario, descripcion);
      if (!proy) return json(res, 404, { error: 'No existe ese proyecto' });
      return json(res, 200, proy);
    } catch (e) {
      return json(res, 400, { error: texto(e) });
    }
  }
  if ((r = m(/^\/api\/proyectos\/([a-z0-9-]+)$/))) {
    const id = r[1];
    if (req.method === 'GET') {
      const proy = obtenerProyecto(id);
      if (!proy) return json(res, 404, { error: 'No existe ese proyecto' });
      return json(res, 200, proy);
    }
    if (req.method === 'PUT') {
      try {
        const datos = await leerJson(req);
        const actualizado = actualizarProyecto(id, datos);
        if (!actualizado) return json(res, 404, { error: 'No existe ese proyecto' });
        return json(res, 200, actualizado);
      } catch (e) {
        return json(res, 400, { error: texto(e) });
      }
    }
    if (req.method === 'DELETE') {
      const eliminarSesiones = url.searchParams.get('sesiones') === '1';
      const resDel = eliminarProyecto(id, { eliminarSesiones, trabajos });
      if (!resDel.ok) return json(res, resDel.status || 400, { error: resDel.error });
      return json(res, 200, resDel);
    }
  }
  if ((r = m(/^\/api\/proyectos\/([a-z0-9-]+)\/reordenar$/)) && req.method === 'POST') {
    try {
      const { slugs = [] } = await leerJson(req);
      return json(res, 200, reordenarSesionesProyecto(r[1], slugs));
    } catch (e) {
      return json(res, 400, { error: texto(e) });
    }
  }
  if ((r = m(/^\/api\/proyectos\/([a-z0-9-]+)\/agregar-clase$/)) && req.method === 'POST') {
    try {
      const { slug, sesion } = await leerJson(req);
      return json(res, 200, asignarClaseAProyecto(slug, r[1], sesion));
    } catch (e) {
      return json(res, 400, { error: texto(e) });
    }
  }
  return false;
}
