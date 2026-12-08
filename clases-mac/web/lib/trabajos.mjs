import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { RAIZ, leerEnv } from './env.mjs';
import { texto } from './http.mjs';
import { dirClase } from './clases.mjs';

export const trabajos = [];
let ocupado = false;
export const MODOS = { video: [], borrador: ['--rapido'], voz: ['--solo-voz'], capturas: ['--capturas'], drive: null, hyperframes: [] };

export function encolar(slug, modo) {
  const ya = trabajos.find(t => t.slug === slug && t.modo === modo && (t.estado === 'en-cola' || t.estado === 'trabajando'));
  if (ya) return ya;
  const t = { id: crypto.randomBytes(4).toString('hex'), slug, modo, estado: 'en-cola', progreso: 0, mensaje: 'En cola', log: [], inicio: Date.now(), fin: null };
  trabajos.unshift(t);
  trabajos.splice(40);
  siguiente();
  return t;
}

function siguiente() {
  if (ocupado) return;
  const t = [...trabajos].reverse().find(x => x.estado === 'en-cola');
  if (!t) return;
  ocupado = true;
  t.estado = 'trabajando';
  t.mensaje = { drive: 'Subiendo a Google Drive...', hyperframes: 'Revisando las láminas...' }[t.modo] || 'Preparando la voz...';
  const env = { ...process.env, ...leerEnv() };
  const orden = t.modo === 'drive' ? ['drive.mjs', 'subir', t.slug] : ['crear-video.mjs', t.slug, ...MODOS[t.modo]];
  const enWindows = process.platform === 'win32';
  const hijo = t.modo === 'hyperframes'
    ? spawn(enWindows ? 'npx.cmd' : 'npx', ['-y', 'hyperframes@0.9.19', 'render', '--strict', '--output', `renders/${t.slug}.mp4`], { cwd: path.join(dirClase(t.slug), 'hyperframes'), env, windowsHide: true, shell: enWindows })
    : spawn(process.execPath, [path.join(RAIZ, 'motor', orden[0]), ...orden.slice(1)], { cwd: RAIZ, env, windowsHide: true });

  let resto = '';
  const leer = d => {
    resto += d.toString();
    const partes = resto.split(/[\r\n]+/);
    resto = partes.pop();
    for (const l of partes.map(x => x.trimEnd()).filter(Boolean)) {
      const m = /cuadro (\d+)\/(\d+)/.exec(l);
      if (m) { t.progreso = Math.round(15 + (85 * +m[1]) / +m[2]); t.mensaje = `Dibujando el video: ${m[1]}/${m[2]} cuadros`; continue; }
      if (t.modo === 'hyperframes') {
        const hf = /^@hf-progress .*"pct":(\d+)/.exec(l);
        if (hf) { t.progreso = +hf[1]; t.mensaje = 'Creando el video'; }
        if (/^@hf-|^\[INFO\]|^\s*[█░]/.test(l)) continue;
      }
      t.log.push(l);
      t.log.splice(0, Math.max(0, t.log.length - 60));
      const nb = /^== Clase: .*\((\d+) bloques\)/.exec(l);
      if (nb) t.total = +nb[1];
      const vb = /^\s*voz (\d+): (?:generando con (.+?)\.\.\.|reutilizada)/.exec(l);
      if (vb) {
        if (vb[2]) t.voz = vb[2];
        const n = +vb[1];
        t.mensaje = `Bloque ${n}${t.total ? ` de ${t.total}` : ''}${t.voz ? ` · ${t.voz}` : ''}`;
        const tope = t.modo === 'voz' ? 95 : 15;
        if (t.total) t.progreso = Math.max(5, Math.round((tope * n) / t.total));
        else t.progreso = Math.max(t.progreso, 5);
      }
      const otra = /^\s*Uso (.+) para TODA la clase/.exec(l);
      if (otra) { t.voz = otra[1]; t.progreso = 5; t.mensaje = `Cambio de voz: ${otra[1]} para toda la clase`; }
      if (/\[OK\] Voz:/.test(l)) { t.progreso = Math.max(t.progreso, 15); t.mensaje = l.replace(/^\[OK\]\s*/, ''); }
      if (/^\s*drive: /.test(l)) t.mensaje = `Subiendo a Google Drive: ${l.replace(/^\s*drive:\s*|\.\.\..*$/g, '')}`;
      if (/\[X\]/.test(l)) t.mensaje = l.replace(/^\[X\]\s*/, '');
    }
  };

  hijo.stdout.on('data', leer);
  hijo.stderr.on('data', leer);
  hijo.on('close', codigo => {
    if (resto.trim()) leer('\n');
    t.fin = Date.now();
    t.estado = codigo === 0 ? 'listo' : 'error';
    t.progreso = codigo === 0 ? 100 : t.progreso;
    if (codigo === 0) t.mensaje = { video: 'Video listo', borrador: 'Borrador listo', voz: 'Voz lista: ya puedes ver la vista previa', capturas: 'Capturas listas', drive: 'Subido a Google Drive', hyperframes: 'Video animado listo' }[t.modo];
    else if (t.modo === 'hyperframes' || !/\w/.test(t.mensaje) || t.mensaje === 'Preparando la voz...') t.mensaje = 'Falló: revisa el detalle';
    ocupado = false;
    siguiente();
  });
  hijo.on('error', e => { t.estado = 'error'; t.mensaje = texto(e); ocupado = false; siguiente(); });
}
