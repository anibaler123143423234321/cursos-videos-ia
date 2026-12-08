import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RAIZ, leerEnv } from './env.mjs';
import { json, leerJson } from './http.mjs';

const SESIONES_F = path.join(RAIZ, '.sesiones.json');
const sesiones = new Map((() => {
  try { return Object.entries(JSON.parse(fs.readFileSync(SESIONES_F, 'utf8'))).filter(([t, v]) => /^[a-f0-9]{48}$/.test(t) && v > Date.now()); } catch { return []; }
})());
const intentos = new Map();

function guardarSesiones() {
  try { fs.writeFileSync(SESIONES_F, JSON.stringify(Object.fromEntries(sesiones))); } catch { /* sin permiso de escritura */ }
}

export const esLocal = req => /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');

export function sesionValida(req) {
  const m = /(?:^|;\s*)sesion=([a-f0-9]{48})/.exec(req.headers.cookie || '');
  if (!m) return false;
  const vence = sesiones.get(m[1]);
  if (!vence || vence < Date.now()) { sesiones.delete(m[1]); return false; }
  return true;
}

function claveCorrecta(c, webClave) {
  const a = Buffer.from(String(c || ''));
  const b = Buffer.from(String(webClave || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function iniciarSesion(req, res, webClave) {
  const ip = req.socket.remoteAddress || '';
  const recientes = (intentos.get(ip) || []).filter(x => x > Date.now() - 60000);
  if (recientes.length >= 8) return json(res, 429, { error: 'Demasiados intentos. Espera un minuto.' });
  const { clave } = await leerJson(req);
  const actual = leerEnv().WEB_CLAVE || webClave;
  if (!claveCorrecta(clave, actual)) {
    recientes.push(Date.now());
    intentos.set(ip, recientes);
    return json(res, 401, { error: 'Clave incorrecta' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  sesiones.set(token, Date.now() + 12 * 3600e3);
  guardarSesiones();
  res.setHeader('Set-Cookie', `sesion=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
  return json(res, 200, { ok: true });
}

export function cerrarSesion(req, res) {
  const t = /(?:^|;\s*)sesion=([a-f0-9]{48})/.exec(req.headers.cookie || '');
  if (t) { sesiones.delete(t[1]); guardarSesiones(); }
  res.setHeader('Set-Cookie', 'sesion=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  return json(res, 200, { ok: true });
}
