// Vista del video dentro del editor: el mismo marco, robot, agenda y diapositivas que el video final
// (motor/plantilla.html y motor/plantilla.js), pero se vuelve a armar con cada cambio sin guardar.
// El editor la maneja desde afuera: __armar(datos), __ir(segundo) y __reproducir(si/no).
import { crearUtil } from '/motor/util.js';
import { crearRobot } from '/motor/robot.js';
import { construirAuto } from '/motor/diapos-auto.js';

const $ = s => document.querySelector(s);
const mmss = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let tl = null;
let datos = null;
let robot = null;
let agenda = [];
let lis = [];
let video = null;
let actual = 0;
let ultimo = Promise.resolve();

// el marco se copia de la plantilla del video para que siempre sea el mismo
const listo = fetch('/motor/plantilla.html', { cache: 'no-store' })
  .then(r => r.text())
  .then(html => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    document.body.prepend(document.importNode(doc.getElementById('lienzo'), true));
    robot = crearRobot($('#robot'));
    video = $('#avatar-video');
    const lienzo = $('#lienzo');
    const ajustar = () => { lienzo.style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`; };
    ajustar();
    addEventListener('resize', ajustar);
  });

function fallo(msg) {
  $('#fallo-txt').textContent = msg || '';
  $('#fallo').hidden = !msg;
}

function marco(clase, tiempos, logo) {
  const enCamara = !!(tiempos.camara && clase.docente);
  document.querySelectorAll('.nombre-avatar').forEach(n => { n.textContent = enCamara ? clase.docente : (clase.avatar || 'Avatar'); });
  $('#rol').textContent = enCamara ? 'Docente' : (clase.rol_avatar || '');
  $('#banda-der').textContent = clase.banda || clase.curso || '';
  $('#pie-inst').textContent = clase.institucion || 'Universidad Señor de Sipán';
  $('#pie-der').textContent = tiempos.camara ? 'Diapositivas generadas con IA'
    : clase.docente ? `Clase generada con IA · Revisó: ${clase.docente}` : 'Clase generada con IA';
  const img = $('#logo');
  if (logo && img.getAttribute('src') !== logo) img.src = logo;
  img.hidden = !logo;
  $('.logo-texto').style.display = logo ? 'none' : '';

  agenda = (clase.agenda || []).map(a => ({ ...a, t: tiempos.bloques[a.desde] ? tiempos.bloques[a.desde].inicio : Infinity }));
  const ol = $('#ag-lista');
  ol.innerHTML = '';
  lis = agenda.map((a, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<i>${i + 1}</i><span></span>`;
    li.querySelector('span').textContent = a.titulo;
    ol.appendChild(li);
    return li;
  });
  $('#agenda').style.visibility = agenda.length ? '' : 'hidden';
}

async function construir(d) {
  await listo;
  if (tl) tl.kill();
  // el CSS que agregan las diapositivas se vuelve a poner en cada armado
  document.querySelectorAll('head style:not([data-fijo])').forEach(s => s.remove());
  const escena = $('#diapos');
  escena.innerHTML = '';
  const { clase, tiempos } = d;
  tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
  const b = (id, frac = 0) => {
    const x = tiempos.bloques[id];
    if (!x) throw new Error(`El bloque ${id} todavía no tiene tiempo.`);
    return x.inicio + (x.fin - x.inicio) * frac;
  };
  const fin = id => b(id, 1);
  const textos = Object.fromEntries(clase.bloques.map(x => [x.id, x.texto]));
  const p = (id, palabra, extra = 0) => {
    const t = textos[id] || '';
    const i = t.toLowerCase().indexOf(String(palabra).toLowerCase());
    return i < 0 ? b(id) + extra : b(id, i / t.length) + extra;
  };
  const archivo = rel => `${d.base}/${String(rel).split('/').map(encodeURIComponent).join('/')}?v=${d.version}`;
  const u = crearUtil({ tl, gsap, escena });
  if (Array.isArray(clase.diapositivas) && clase.diapositivas.length) {
    construirAuto({ tl, gsap, escena, b, fin, p, u, clase, tiempos, archivo, logo: d.logo });
  } else if (d.codigo) {
    const mod = await import(`${d.base}/diapositivas.js?v=${d.version}`);
    await mod.default({ tl, gsap, escena, b, fin, p, u, clase, tiempos });
  }
  tl.set({}, {}, tiempos.total);
  marco(clase, tiempos, d.logo);
  if (d.avatar) {
    if (video.dataset.src !== d.avatar) { video.dataset.src = d.avatar; video.src = d.avatar; }
    video.hidden = false;
    document.body.classList.add('con-avatar');
  } else {
    video.hidden = true;
    video.removeAttribute('src');
    delete video.dataset.src;
    document.body.classList.remove('con-avatar');
  }
  datos = d;
  fallo('');
  ir(actual);
}

function ir(t) {
  actual = t;
  if (!tl || !datos) return;
  const { tiempos, boca } = datos;
  tl.seek(t, false);
  const vals = boca.valores || [];
  const i = Math.min(vals.length - 1, Math.max(0, Math.floor(t * boca.fps)));
  let hablando = false;
  for (let k = i - 8; k <= i + 8; k++) if ((vals[k] || 0) > 0.12) { hablando = true; break; }
  robot.actualizar(t, vals[i] || 0, hablando);
  $('#camara').classList.toggle('hablando', hablando);
  let enCurso = -1;
  agenda.forEach((a, k) => { if (t + 0.05 >= a.t) enCurso = k; });
  lis.forEach((li, k) => {
    li.classList.toggle('actual', k === enCurso);
    li.classList.toggle('hecho', k < enCurso);
    li.querySelector('i').textContent = k < enCurso ? '✓' : String(k + 1);
  });
  $('#ag-tiempo').textContent = `${mmss(t)} / ${mmss(tiempos.total)}`;
  $('#ag-fill').style.width = `${Math.min(100, (t / tiempos.total) * 100)}%`;
  if (datos.avatar && video.readyState >= 1 && Math.abs(video.currentTime - t) > (video.paused ? 0.04 : 0.3)) video.currentTime = t;
}

// cada armado espera al anterior: asi nunca se mezclan dos lineas de tiempo
window.__armar = d => {
  ultimo = ultimo.then(() => construir(d)).catch(e => { console.error(e); fallo(String((e && e.message) || e)); });
  return ultimo;
};
window.__ir = ir;
window.__reproducir = si => {
  if (!video || !datos || !datos.avatar) return;
  if (si) video.play().catch(() => { }); else video.pause();
};
// un clic en el video lo pausa o lo reproduce (lo decide el editor)
document.addEventListener('click', () => parent.postMessage({ escena: 'clic' }, location.origin));
document.addEventListener('keydown', e => parent.postMessage({ escena: 'tecla', code: e.code, key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }, location.origin));
