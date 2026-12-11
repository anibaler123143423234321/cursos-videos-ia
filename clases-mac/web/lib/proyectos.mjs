import fs from 'node:fs';
import path from 'node:path';
import { CLASES } from './env.mjs';
import { slugValido, leerClase, guardarClase, resumen, eliminarClase } from './clases.mjs';

const ARCHIVO_PROYECTOS = path.join(CLASES, 'proyectos.json');

export const idProyectoValido = s => /^[a-z0-9][a-z0-9-]{0,60}$/.test(String(s || ''));

const normalizarTexto = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function slugProyectoDe(nombre, existentes = new Set()) {
  const base =
    String(nombre || 'proyecto')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/, '') || 'proyecto';
  let id = base;
  for (let i = 2; existentes.has(id); i++) id = `${base}-${i}`;
  return id;
}

function leerRegistroCrudo() {
  if (!fs.existsSync(ARCHIVO_PROYECTOS)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(ARCHIVO_PROYECTOS, 'utf8'));
    if (Array.isArray(raw)) return { proyectos: raw };
    if (raw && Array.isArray(raw.proyectos)) return raw;
  } catch {
    /* archivo dañado: se reconstruye */
  }
  return { proyectos: [] };
}

function guardarRegistro(data) {
  fs.mkdirSync(CLASES, { recursive: true });
  const tmp = `${ARCHIVO_PROYECTOS}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ proyectos: data.proyectos || [] }, null, 2));
  fs.renameSync(tmp, ARCHIVO_PROYECTOS);
}

function todasLasClasesDisco() {
  if (!fs.existsSync(CLASES)) return [];
  return fs
    .readdirSync(CLASES)
    .filter(slugValido)
    .map(slug => {
      const clase = leerClase(slug);
      return clase ? { slug, clase } : null;
    })
    .filter(Boolean);
}

function defaultsDeClase(c = {}) {
  return {
    curso: String(c.curso || '').trim(),
    modulo: String(c.modulo || '').trim(),
    nivel: String(c.nivel || 'Básico').trim(),
    banda: String(c.banda || c.curso || '').trim(),
    avatar: String(c.avatar || 'Docente USS').trim(),
    rol_avatar: String(c.rol_avatar || 'Centro de Informática USS').trim(),
    avatar_tipo: String(c.avatar_tipo || 'docente-anim-hombre').trim(),
    docente: String(c.docente || '').trim(),
    estilo: String(c.estilo || '').trim(),
    transicion: String(c.transicion || '').trim(),
    voz: c.voz && typeof c.voz === 'object' ? { ...c.voz } : { proveedor: 'auto', elevenlabs_voz: '' },
  };
}

/**
 * Sincroniza `proyectos.json` con todas las clases existentes en disco.
 * Cualquier clase suelta (antigua o creada antes de Proyectos) se agrupa
 * inteligentemente en un proyecto por curso (o en su propio proyecto como Sesión 1).
 */
export function sincronizarProyectos() {
  const reg = leerRegistroCrudo() || { proyectos: [] };
  const proyectos = [...reg.proyectos];
  const porId = new Map(proyectos.map(p => [p.id, p]));
  const idsUsados = new Set(porId.keys());
  let cambio = !fs.existsSync(ARCHIVO_PROYECTOS);

  const clasesDisco = todasLasClasesDisco();
  // Ordenar por fecha de archivo ascendente para asignar Sesión 1, 2, 3 en orden cronológico
  clasesDisco.sort((a, b) => {
    const ta = fs.statSync(path.join(CLASES, a.slug, 'clase.json')).mtimeMs;
    const tb = fs.statSync(path.join(CLASES, b.slug, 'clase.json')).mtimeMs;
    return ta - tb;
  });

  // Contar sesiones actuales por proyecto
  const maxSesionPorProyecto = new Map();
  for (const { clase } of clasesDisco) {
    const pid = clase.proyecto && clase.proyecto.id;
    const s = Number(clase.proyecto && clase.proyecto.sesion) || 0;
    if (pid && porId.has(pid)) {
      maxSesionPorProyecto.set(pid, Math.max(maxSesionPorProyecto.get(pid) || 0, s));
    }
  }

  for (const { slug, clase } of clasesDisco) {
    const pClase = clase.proyecto && clase.proyecto.id ? clase.proyecto : null;
    if (pClase && porId.has(pClase.id)) {
      // Asegurar nombre actualizado y número de sesión válido
      const pRef = porId.get(pClase.id);
      const ses = Number(pClase.sesion) > 0 ? Math.floor(Number(pClase.sesion)) : (maxSesionPorProyecto.get(pRef.id) || 0) + 1;
      maxSesionPorProyecto.set(pRef.id, Math.max(maxSesionPorProyecto.get(pRef.id) || 0, ses));
      if (pClase.nombre !== pRef.nombre || pClase.sesion !== ses) {
        clase.proyecto = { id: pRef.id, nombre: pRef.nombre, sesion: ses };
        guardarClase(slug, clase);
      }
      continue;
    }

    // Clase sin proyecto (o cuyo proyecto ya no existía): agrupar inteligentemente
    const esAnuncioClase = clase.tipo === 'anuncio';
    const nombreBase = String((pClase && pClase.nombre) || (esAnuncioClase ? 'Anuncios · Próximos cursos' : (clase.curso || clase.tema || slug))).trim();
    const claveCurso = esAnuncioClase ? 'anuncios proximos cursos' : (clase.curso ? normalizarTexto(clase.curso) : '');
    let destino =
      (pClase && porId.get(pClase.id)) ||
      (esAnuncioClase ? proyectos.find(p => p.tipo === 'anuncio') : null) ||
      (claveCurso
        ? proyectos.find(p => normalizarTexto(p.curso || p.nombre) === claveCurso)
        : null);

    if (!destino) {
      const id = pClase && idProyectoValido(pClase.id) && !idsUsados.has(pClase.id)
        ? pClase.id
        : slugProyectoDe(nombreBase, idsUsados);
      idsUsados.add(id);
      const ahora = Date.now();
      destino = {
        id,
        nombre: nombreBase,
        ...(esAnuncioClase ? { tipo: 'anuncio' } : {}),
        descripcion: '',
        ...defaultsDeClase(clase),
        creado: ahora,
        actualizado: ahora,
      };
      proyectos.push(destino);
      porId.set(id, destino);
      cambio = true;
    }

    const sesion = Number(pClase && pClase.sesion) > 0
      ? Math.floor(Number(pClase.sesion))
      : (maxSesionPorProyecto.get(destino.id) || 0) + 1;
    maxSesionPorProyecto.set(destino.id, Math.max(maxSesionPorProyecto.get(destino.id) || 0, sesion));
    clase.proyecto = { id: destino.id, nombre: destino.nombre, sesion };
    guardarClase(slug, clase);
  }

  if (cambio) guardarRegistro({ proyectos });
  return proyectos;
}

export function normalizarTemario(lista = []) {
  if (!Array.isArray(lista)) return [];
  const salida = [];
  for (const raw of lista) {
    if (!raw || !String(raw.titulo || '').trim()) continue;
    const num = salida.length + 1;
    const modNum = Math.max(1, Number(raw.moduloNum) || parseInt(String(raw.modulo || ''), 10) || 1);
    const modTxt = String(raw.modulo || '').trim() || `${modNum}.- Módulo ${modNum}`;
    const puntos = Array.isArray(raw.puntos)
      ? raw.puntos.map(x => String(x || '').trim()).filter(Boolean).slice(0, 6)
      : String(raw.puntos || '')
          .split(/\n+/)
          .map(x => x.replace(/^[-•*]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 6);
    salida.push({
      numero: num,
      moduloNum: modNum,
      modulo: modTxt.slice(0, 90),
      titulo: String(raw.titulo).trim().slice(0, 120),
      objetivo: String(raw.objetivo || '').trim().slice(0, 240),
      puntos,
      ejemplo: String(raw.ejemplo || '').trim().slice(0, 200),
      reto: String(raw.reto || '').trim().slice(0, 200),
      claseSlug: slugValido(raw.claseSlug) ? String(raw.claseSlug) : '',
    });
  }
  return salida.slice(0, 30);
}

function armarProyectoDetallado(p, resumenesPorProyecto) {
  const sesiones = (resumenesPorProyecto.get(p.id) || []).sort(
    (a, b) => ((a.proyecto && a.proyecto.sesion) || 999) - ((b.proyecto && b.proyecto.sesion) || 999) || (a.editada || 0) - (b.editada || 0),
  );
  const slugsExistentes = new Set(sesiones.map(s => s.slug));
  const temario = normalizarTemario(p.temario || []).map(it => {
    let slug = it.claseSlug && slugsExistentes.has(it.claseSlug) ? it.claseSlug : '';
    if (!slug) {
      const porNum = sesiones.find(s => s.proyecto && Number(s.proyecto.sesion) === it.numero);
      if (porNum && normalizarTexto(porNum.tema) === normalizarTexto(it.titulo)) slug = porNum.slug;
    }
    return { ...it, claseSlug: slug };
  });
  const planTotal = temario.length;
  const planCompletadas = temario.filter(it => !!it.claseSlug).length;
  const siguientePendiente = temario.find(it => !it.claseSlug) || null;
  const videosListos = sesiones.filter(s => !!s.video).length;
  const duracionTotal = sesiones.reduce((acc, s) => acc + (s.duracion || (s.palabras || 0) / 2.4), 0);
  const bloquesTotales = sesiones.reduce((acc, s) => acc + (s.bloques || 0), 0);
  const maxSes = sesiones.reduce((m, s) => Math.max(m, Number(s.proyecto && s.proyecto.sesion) || 0), 0);
  const ultimaEdicion = sesiones.reduce((m, s) => Math.max(m, s.editada || 0), p.actualizado || p.creado || 0);
  const portadaSesion = sesiones.find(s => s.portada && s.portada.imagen) || sesiones[0] || null;
  const esAnuncio = p.tipo === 'anuncio' || (sesiones.length > 0 && sesiones.every(s => s.tipo === 'anuncio'));
  return {
    ...p,
    esAnuncio,
    temario,
    planTotal,
    planCompletadas,
    siguientePendiente,
    sesiones,
    totalSesiones: sesiones.length,
    videosListos,
    duracionTotal,
    bloquesTotales,
    siguienteSesion: siguientePendiente ? siguientePendiente.numero : maxSes + 1,
    ultimaEdicion,
    portada: portadaSesion
      ? {
          slug: portadaSesion.slug,
          tipo: portadaSesion.tipo || (esAnuncio ? 'anuncio' : 'clase'),
          titulo: (portadaSesion.portada && portadaSesion.portada.titulo) || portadaSesion.tema,
          kicker: (portadaSesion.portada && portadaSesion.portada.kicker) || p.curso || p.nombre,
          items: (portadaSesion.portada && portadaSesion.portada.items) || [],
          banda: portadaSesion.banda || p.banda || p.nombre,
          avatar: portadaSesion.avatar || p.avatar,
          avatar_tipo: portadaSesion.avatar_tipo || p.avatar_tipo,
          avatar_foto: portadaSesion.avatar_foto || '',
          imagen: (portadaSesion.portada && portadaSesion.portada.imagen) || '',
          estilo: portadaSesion.estilo || p.estilo || '',
        }
      : null,
  };
}

export function listarProyectos() {
  const proyectos = sincronizarProyectos();
  const mapa = new Map();
  if (fs.existsSync(CLASES)) {
    for (const slug of fs.readdirSync(CLASES).filter(slugValido)) {
      const r = resumen(slug);
      if (!r || !r.proyecto || !r.proyecto.id) continue;
      if (!mapa.has(r.proyecto.id)) mapa.set(r.proyecto.id, []);
      mapa.get(r.proyecto.id).push(r);
    }
  }
  return proyectos
    .map(p => armarProyectoDetallado(p, mapa))
    .sort((a, b) => (b.ultimaEdicion || 0) - (a.ultimaEdicion || 0) || a.nombre.localeCompare(b.nombre, 'es'));
}

export function obtenerProyecto(id) {
  if (!idProyectoValido(id)) return null;
  return listarProyectos().find(p => p.id === id) || null;
}

export function crearProyecto(datos = {}) {
  const proyectos = sincronizarProyectos();
  const nombre = String(datos.nombre || '').trim().slice(0, 100);
  if (!nombre) throw new Error('Escribe un nombre para el proyecto');
  const ids = new Set(proyectos.map(p => p.id));
  const id = slugProyectoDe(nombre, ids);
  const ahora = Date.now();
  const nuevo = {
    id,
    nombre,
    descripcion: String(datos.descripcion || '').trim().slice(0, 300),
    curso: String(datos.curso || nombre).trim().slice(0, 80),
    modulo: String(datos.modulo || '').trim().slice(0, 60),
    nivel: String(datos.nivel || 'Básico').trim(),
    banda: String(datos.banda || datos.curso || nombre).trim().slice(0, 60),
    avatar: String(datos.avatar || 'Docente USS').trim(),
    rol_avatar: String(datos.rol_avatar || 'Centro de Informática USS').trim(),
    avatar_tipo: String(datos.avatar_tipo || 'docente-anim-hombre').trim(),
    docente: String(datos.docente || '').trim(),
    estilo: String(datos.estilo || '').trim(),
    transicion: String(datos.transicion || '').trim(),
    voz: datos.voz && typeof datos.voz === 'object' ? { ...datos.voz } : { proveedor: 'auto', elevenlabs_voz: '' },
    temario: normalizarTemario(datos.temario || []),
    creado: ahora,
    actualizado: ahora,
  };
  proyectos.push(nuevo);
  guardarRegistro({ proyectos });
  return obtenerProyecto(id);
}

export function actualizarProyecto(id, cambios = {}) {
  if (!idProyectoValido(id)) return null;
  const proyectos = sincronizarProyectos();
  const p = proyectos.find(x => x.id === id);
  if (!p) return null;

  const nombreAntes = p.nombre;
  if (cambios.nombre !== undefined) {
    const n = String(cambios.nombre || '').trim().slice(0, 100);
    if (!n) throw new Error('El nombre del proyecto no puede estar vacío');
    p.nombre = n;
  }
  for (const k of ['descripcion', 'curso', 'modulo', 'nivel', 'banda', 'avatar', 'rol_avatar', 'avatar_tipo', 'docente', 'estilo', 'transicion']) {
    if (cambios[k] !== undefined) p[k] = String(cambios[k] || '').trim();
  }
  if (cambios.voz && typeof cambios.voz === 'object') p.voz = { ...p.voz, ...cambios.voz };
  if (Array.isArray(cambios.temario)) p.temario = normalizarTemario(cambios.temario);
  p.actualizado = Date.now();
  guardarRegistro({ proyectos });

  // Propagar nuevo nombre del proyecto a todas sus sesiones
  if (p.nombre !== nombreAntes) {
    for (const { slug, clase } of todasLasClasesDisco()) {
      if (clase.proyecto && clase.proyecto.id === id) {
        clase.proyecto = { ...clase.proyecto, nombre: p.nombre };
        guardarClase(slug, clase);
      }
    }
  }
  return obtenerProyecto(id);
}

export function eliminarProyecto(id, { eliminarSesiones = false, trabajos = [] } = {}) {
  if (!idProyectoValido(id)) return { ok: false, status: 404, error: 'No existe ese proyecto' };
  const proyectos = sincronizarProyectos();
  const idx = proyectos.findIndex(p => p.id === id);
  if (idx < 0) return { ok: false, status: 404, error: 'No existe ese proyecto' };

  const sesiones = todasLasClasesDisco().filter(({ clase }) => clase.proyecto && clase.proyecto.id === id);
  if (eliminarSesiones) {
    for (const { slug } of sesiones) {
      const enUso = trabajos.find(t => t.slug === slug && (t.estado === 'en-cola' || t.estado === 'trabajando'));
      if (enUso) return { ok: false, status: 409, error: `La sesión «${slug}» está en curso o en cola; espera a que termine` };
    }
    for (const { slug } of sesiones) eliminarClase(slug, trabajos);
  } else if (sesiones.length) {
    return {
      ok: false,
      status: 409,
      error: `Este proyecto tiene ${sesiones.length} sesión(es). Elige eliminar también sus sesiones o muévelas a otro proyecto primero.`,
    };
  }

  proyectos.splice(idx, 1);
  guardarRegistro({ proyectos });
  return { ok: true, eliminadas: eliminarSesiones ? sesiones.map(s => s.slug) : [] };
}

export function asignarClaseAProyecto(slug, proyectoId, sesionOpt = null) {
  const clase = leerClase(slug);
  if (!clase) throw new Error('No existe esa clase');
  const proyectos = sincronizarProyectos();
  const p = proyectos.find(x => x.id === proyectoId);
  if (!p) throw new Error('No existe ese proyecto');

  const otras = todasLasClasesDisco().filter(
    x => x.slug !== slug && x.clase.proyecto && x.clase.proyecto.id === proyectoId,
  );
  const maxSes = otras.reduce((m, x) => Math.max(m, Number(x.clase.proyecto.sesion) || 0), 0);
  const sesion = Number(sesionOpt) > 0 ? Math.floor(Number(sesionOpt)) : maxSes + 1;

  clase.proyecto = { id: p.id, nombre: p.nombre, sesion };
  if (!clase.curso && p.curso) clase.curso = p.curso;
  guardarClase(slug, clase);

  p.actualizado = Date.now();
  guardarRegistro({ proyectos });
  return obtenerProyecto(proyectoId);
}

export function reordenarSesionesProyecto(proyectoId, slugsOrdenados = []) {
  const proyectos = sincronizarProyectos();
  const p = proyectos.find(x => x.id === proyectoId);
  if (!p) throw new Error('No existe ese proyecto');
  const miembros = todasLasClasesDisco().filter(x => x.clase.proyecto && x.clase.proyecto.id === proyectoId);
  const porSlug = new Map(miembros.map(x => [x.slug, x.clase]));

  let n = 1;
  const vistos = new Set();
  for (const s of slugsOrdenados) {
    const c = porSlug.get(s);
    if (!c || vistos.has(s)) continue;
    vistos.add(s);
    c.proyecto = { id: p.id, nombre: p.nombre, sesion: n++ };
    guardarClase(s, c);
  }
  for (const { slug, clase } of miembros) {
    if (vistos.has(slug)) continue;
    clase.proyecto = { id: p.id, nombre: p.nombre, sesion: n++ };
    guardarClase(slug, clase);
  }
  p.actualizado = Date.now();
  guardarRegistro({ proyectos });
  return obtenerProyecto(proyectoId);
}

/**
 * Antes de llamar a la IA en POST /api/clases:
 * - Si se eligió un proyecto existente (o coincide por nombre/curso cuando no se pidió "nuevo"),
 *   hereda sus valores por defecto (curso, nivel, avatar, estilo, voz) e inyecta el resumen de
 *   las sesiones anteriores para que la IA continúe el curso de forma progresiva sin repetirse.
 * - Si es la primera sesión de un proyecto nuevo, marca `sesion_numero = 1`.
 */
export function guardarTemarioProyecto(id, temario = [], descripcion = '') {
  if (!idProyectoValido(id)) return null;
  const proyectos = sincronizarProyectos();
  const p = proyectos.find(x => x.id === id);
  if (!p) return null;
  p.temario = normalizarTemario(temario);
  if (descripcion && !p.descripcion) p.descripcion = String(descripcion).trim().slice(0, 300);
  p.actualizado = Date.now();
  guardarRegistro({ proyectos });
  return obtenerProyecto(id);
}

export function prepararFichaConProyecto(fichaIn = {}) {
  const ficha = { ...fichaIn };
  const proyectos = listarProyectos();
  const modo = String(ficha.proyecto_modo || 'auto').trim();
  const idPedido = String(ficha.proyecto_id || '').trim();
  const nombrePedido = String(ficha.proyecto_nombre || '').trim();
  const planNum = Number(ficha.plan_numero) || 0;

  let destino = null;
  if (modo !== 'nuevo' && idPedido) {
    destino = proyectos.find(p => p.id === idPedido) || null;
  }
  if (!destino && modo !== 'nuevo') {
    const clave = normalizarTexto(nombrePedido || ficha.curso || '');
    if (clave) {
      destino = proyectos.find(p => normalizarTexto(p.nombre) === clave || (p.curso && normalizarTexto(p.curso) === clave)) || null;
    }
  }

  if (destino) {
    const previas = (destino.sesiones || []).map(s => {
      const c = leerClase(s.slug);
      const primerBloque = c && Array.isArray(c.bloques) && c.bloques[0] ? String(c.bloques[0].texto || '').slice(0, 140) : '';
      return {
        sesion: (s.proyecto && s.proyecto.sesion) || 1,
        tema: s.tema,
        resumen: primerBloque,
      };
    });
    const itemPlan = planNum ? (destino.temario || []).find(it => it.numero === planNum) : null;
    const sesionNum = itemPlan ? itemPlan.numero : destino.siguienteSesion || previas.length + 1;
    return {
      ...ficha,
      proyecto_id: destino.id,
      proyecto_nombre: destino.nombre,
      proyecto_modo: 'existente',
      plan_numero: itemPlan ? itemPlan.numero : planNum,
      sesion_numero: sesionNum,
      sesiones_previas: previas,
      curso: ficha.curso || destino.curso || destino.nombre,
      modulo: ficha.modulo || (itemPlan && itemPlan.modulo) || destino.modulo || '',
      nivel: ficha.nivel || destino.nivel || 'Básico',
      banda: ficha.banda || destino.banda || destino.nombre,
      avatar: ficha.avatar || destino.avatar || 'Docente USS',
      rol_avatar: ficha.rol_avatar || destino.rol_avatar || 'Centro de Informática USS',
      avatar_tipo: ficha.avatar_tipo || destino.avatar_tipo || 'docente-anim-hombre',
      docente: ficha.docente || destino.docente || '',
      estilo: ficha.estilo || destino.estilo || '',
      transicion: ficha.transicion || destino.transicion || '',
      voz: ficha.voz || destino.voz || undefined,
    };
  }

  const nombreNuevo = nombrePedido || String(ficha.curso || ficha.tema || '').trim();
  const temarioNuevo = normalizarTemario(ficha.proyecto_temario || []);
  return {
    ...ficha,
    proyecto_id: '',
    proyecto_nombre: nombreNuevo,
    proyecto_modo: 'nuevo',
    proyecto_temario: temarioNuevo,
    plan_numero: planNum || (temarioNuevo.length ? 1 : 0),
    sesion_numero: planNum || 1,
    sesiones_previas: [],
  };
}

export function vincularClaseAProyecto(slug, clase, fichaPreparada = {}) {
  const proyectos = sincronizarProyectos();
  const idExistente = String(fichaPreparada.proyecto_id || '').trim();
  const planNum = Number(fichaPreparada.plan_numero) || 0;
  let p = idExistente ? proyectos.find(x => x.id === idExistente) : null;

  if (!p) {
    const nombre = String(fichaPreparada.proyecto_nombre || clase.curso || clase.tema || slug).trim().slice(0, 100);
    const ids = new Set(proyectos.map(x => x.id));
    const id = slugProyectoDe(nombre, ids);
    const ahora = Date.now();
    const temarioNuevo = normalizarTemario(fichaPreparada.proyecto_temario || []);
    const numSes = planNum > 0 ? planNum : 1;
    if (temarioNuevo.length) {
      const target = temarioNuevo.find(it => it.numero === numSes) || temarioNuevo[0];
      if (target) {
        target.claseSlug = slug;
        if (target.modulo && !clase.modulo) clase.modulo = target.modulo;
      }
    }
    p = {
      id,
      nombre,
      descripcion: String(fichaPreparada.proyecto_descripcion || '').trim().slice(0, 300),
      ...defaultsDeClase(clase),
      curso: String(clase.curso || nombre).trim(),
      temario: temarioNuevo,
      creado: ahora,
      actualizado: ahora,
    };
    proyectos.push(p);
    guardarRegistro({ proyectos });
    clase.proyecto = { id: p.id, nombre: p.nombre, sesion: numSes };
    if (!clase.curso) clase.curso = p.curso;
    guardarClase(slug, clase);
    return { proyecto: obtenerProyecto(p.id), creado: true, sesion: numSes };
  }

  const otras = todasLasClasesDisco().filter(x => x.slug !== slug && x.clase.proyecto && x.clase.proyecto.id === p.id);
  const maxSes = otras.reduce((m, x) => Math.max(m, Number(x.clase.proyecto.sesion) || 0), 0);
  const temarioExistente = normalizarTemario(p.temario || []);
  let sesion = maxSes + 1;
  if (temarioExistente.length) {
    const target = planNum
      ? temarioExistente.find(it => it.numero === planNum)
      : temarioExistente.find(it => !it.claseSlug && normalizarTexto(it.titulo) === normalizarTexto(clase.tema));
    if (target) {
      target.claseSlug = slug;
      sesion = target.numero;
      if (target.modulo && !clase.modulo) clase.modulo = target.modulo;
    }
    p.temario = temarioExistente;
  }

  // Heredar estilo/transición/voz/avatar del proyecto si la nueva sesión no definió propios
  if (!clase.estilo && p.estilo) clase.estilo = p.estilo;
  if (!clase.transicion && p.transicion) clase.transicion = p.transicion;
  if ((!clase.voz || clase.voz.proveedor === 'auto') && p.voz && p.voz.proveedor && p.voz.proveedor !== 'auto') {
    clase.voz = { ...p.voz };
  }
  if (!clase.curso && p.curso) clase.curso = p.curso;
  clase.proyecto = { id: p.id, nombre: p.nombre, sesion };
  guardarClase(slug, clase);

  // Si el proyecto aún no tenía estilo fijo (p. ej. creado vacío), aprenderlo de su 1.ª sesión
  if (sesion === 1 && !p.estilo && clase.estilo) p.estilo = clase.estilo;
  if (sesion === 1 && !p.transicion && clase.transicion) p.transicion = clase.transicion;
  p.actualizado = Date.now();
  guardarRegistro({ proyectos });
  return { proyecto: obtenerProyecto(p.id), creado: false, sesion };
}
