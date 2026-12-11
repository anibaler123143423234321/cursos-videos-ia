import fs from 'node:fs';
import path from 'node:path';
import { rutaLamina } from '../ia.mjs';
import { CLASES, RAIZ } from './env.mjs';

export const slugValido = s => /^[a-z0-9][a-z0-9-]{0,60}$/.test(String(s || ''));
export const dirClase = s => path.join(CLASES, s);

export function slugDe(tema) {
  const base = String(tema || 'clase').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').concat('-').slice(0, 41).replace(/-[^-]*$/, '') || 'clase';
  let s = base;
  for (let i = 2; fs.existsSync(dirClase(s)); i++) s = `${base}-${i}`;
  return s;
}

export function leerClase(slug) {
  const f = path.join(dirClase(slug), 'clase.json');
  if (!slugValido(slug) || !fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
}

export function guardarClase(slug, clase) {
  fs.mkdirSync(dirClase(slug), { recursive: true });
  clase.slug = slug;
  fs.writeFileSync(path.join(dirClase(slug), 'clase.json'), JSON.stringify(clase, null, 2));
}

export function eliminarClase(slug, trabajos = []) {
  if (!slugValido(slug) || !leerClase(slug)) return { ok: false, status: 404, error: 'No existe esa clase' };
  const enUso = trabajos.find(t => t.slug === slug && (t.estado === 'en-cola' || t.estado === 'trabajando'));
  if (enUso) return { ok: false, status: 409, error: `«${slug}» está en curso o en cola; espera a que termine` };
  fs.rmSync(dirClase(slug), { recursive: true, force: true });
  for (const f of [`${slug}.mp4`, `${slug}-borrador.mp4`, `${slug}-vertical.mp4`, `${slug}.html`]) {
    fs.rmSync(path.join(RAIZ, 'salidas', f), { force: true });
  }
  return { ok: true };
}

const EXT_AUDIO = ['m4a', 'mp3', 'wav', 'ogg', 'opus', 'aac', 'flac', 'webm', 'mp4', 'mov', 'aiff'];
const EXT_VIDEO = ['mp4', 'mov', 'webm', 'm4v'];
const EXT_IMG = ['jpg', 'jpeg', 'png', 'webp'];

export function archivosDe(slug) {
  const d = dirClase(slug);
  const lista = [];
  const agregar = (rel) => { const f = path.join(d, rel); if (fs.existsSync(f)) lista.push({ nombre: rel.replace(/\\/g, '/'), tam: fs.statSync(f).size }); };
  for (const e of EXT_VIDEO) { agregar(`camara.${e}`); agregar(`avatar.${e}`); }
  for (const e of EXT_IMG) agregar(`avatar-foto.${e}`);
  const voz = path.join(d, 'voz');
  if (fs.existsSync(voz)) for (const f of fs.readdirSync(voz)) if (EXT_AUDIO.includes(path.extname(f).slice(1).toLowerCase())) agregar(path.join('voz', f));
  return lista;
}

export function resumen(slug) {
  const c = leerClase(slug);
  if (!c) return null;
  const tiempos = path.join(dirClase(slug), 'salida', 'tiempos.json');
  const video = path.join(RAIZ, 'salidas', `${slug}.mp4`);
  const enDrive = path.join(dirClase(slug), 'drive.json');
  const html = path.join(RAIZ, 'salidas', `${slug}.html`);
  const portada = Array.isArray(c.diapositivas) && c.diapositivas[0];
  return {
    slug, tipo: c.tipo || 'clase', tema: c.tema || slug, curso: c.curso || '', modulo: c.modulo || '', avatar: c.avatar || '', avatar_tipo: c.avatar_tipo || 'docente-anim-hombre', avatar_foto: c.avatar_foto || '', estilo: c.estilo || '', nivel: c.nivel || '', banda: c.banda || c.curso || '',
    proyecto: c.proyecto && c.proyecto.id ? { id: c.proyecto.id, nombre: c.proyecto.nombre || '', sesion: Number(c.proyecto.sesion) || 1 } : null,
    portada: portada
      ? {
          kicker: portada.kicker || '',
          titulo: portada.titulo || '',
          imagen: portada.imagen || '',
          items: Array.isArray(portada.items) ? portada.items.map(x => (x && x.texto) || '').filter(Boolean).slice(0, 4) : [],
        }
      : null,
    conFotos: (c.diapositivas || []).filter(d => d && d.imagen).length,
    laminas: (c.diapositivas || []).some(d => d.tipo === 'imagen'),
    drive: fs.existsSync(enDrive) ? JSON.parse(fs.readFileSync(enDrive, 'utf8')) : null,
    html: fs.existsSync(html) ? { tam: fs.statSync(html).size } : null,
    editada: fs.statSync(path.join(dirClase(slug), 'clase.json')).mtimeMs,
    bloques: (c.bloques || []).length,
    palabras: (c.bloques || []).reduce((n, b) => n + String(b.texto || '').split(/\s+/).filter(Boolean).length, 0),
    duracion: fs.existsSync(tiempos) ? JSON.parse(fs.readFileSync(tiempos, 'utf8')).total : null,
    video: fs.existsSync(video) ? { tam: fs.statSync(video).size, fecha: fs.statSync(video).mtimeMs } : null,
    diapositivas: Array.isArray(c.diapositivas) && c.diapositivas.length ? 'plantillas' : fs.existsSync(path.join(dirClase(slug), 'diapositivas.js')) ? 'codigo' : 'ninguna',
  };
}

export function guardarLaminas(dir, lista) {
  if (!Array.isArray(lista) || !lista.length) return [];
  if (lista.length > 40) throw new Error('Máximo 40 láminas por clase');
  fs.mkdirSync(path.join(dir, 'laminas'), { recursive: true });
  return lista.map((u, i) => {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(u || ''));
    if (!m) throw new Error(`La lámina ${i + 1} no es una imagen JPG, PNG o WEBP`);
    const datos = Buffer.from(m[2], 'base64');
    const ok = { jpeg: [0xff, 0xd8], png: [0x89, 0x50], webp: [0x52, 0x49] }[m[1]].every((b, k) => datos[k] === b);
    if (!ok || datos.length > 15 * 1024 ** 2) throw new Error(`La lámina ${i + 1} está dañada o pesa más de 15 MB`);
    const rel = `laminas/${String(i + 1).padStart(2, '0')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    fs.writeFileSync(path.join(dir, ...rel.split('/')), datos);
    return rel;
  });
}

export const laminasDe = clase => (clase.diapositivas || []).filter(d => d.tipo === 'imagen' && rutaLamina(d.imagen)).map(d => d.imagen);
