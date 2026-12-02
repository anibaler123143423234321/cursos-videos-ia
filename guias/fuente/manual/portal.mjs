// Portal de la documentación: guias/index.html. Se abre con doble clic, sin internet y sin instalar nada.
// Solo enlaza los archivos que existen, con rutas relativas a la carpeta guias/.
import fs from 'node:fs';
import path from 'node:path';

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ESTILOS = `
:root {
  --bg: #ffffff;
  --surface: #f3f3f3;
  --surface-2: #fafafa;
  --ink: #232323;
  --ink-2: #383838;
  --muted: #595959;
  --line: rgba(35, 35, 35, .12);
  --line-strong: rgba(35, 35, 35, .24);
  --accent: #a1ffcb;
  --accent-soft: #e9fbf0;
  --accent-ink: #143321;
  --inv-bg: #232323;
  --inv-surface: #303030;
  --inv-ink: #ffffff;
  --inv-muted: #c4c4c4;
  --inv-line: rgba(255, 255, 255, .14);
  --font-display: "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-text: "Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --ease: cubic-bezier(.22, 1, .36, 1);
  --gutter: clamp(20px, 5.5vw, 80px);
  --max: 1440px;
}

*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font: 400 15px/1.55 var(--font-text);
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; }
img { display: block; max-width: 100%; }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: 6px; }
.on-dark :focus-visible { outline-color: var(--accent); }

.saltar {
  position: absolute;
  left: 16px;
  top: -56px;
  z-index: 50;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--ink);
  color: var(--bg);
  font-weight: 600;
  text-decoration: none;
}
.saltar:focus { top: 12px; }

.wrap {
  width: 100%;
  max-width: var(--max);
  margin: 0 auto;
  padding-inline: var(--gutter);
}

/* Barra superior fija */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  background: rgba(255, 255, 255, .94);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--line);
}
.topbar__inner {
  min-height: 72px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  text-decoration: none;
  min-width: 0;
}
.brand img { height: 34px; width: auto; }
.brand__tag {
  padding-left: 12px;
  border-left: 1px solid var(--line-strong);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}
.topbar__nav {
  display: flex;
  align-items: center;
  gap: 4px;
}
.topbar__nav a {
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  text-decoration: none;
  transition: background .16s ease, color .16s ease;
}
.topbar__nav a:hover { background: var(--surface); color: var(--ink); }
.topbar__ver {
  font: 500 12px/1 var(--font-mono);
  padding: 7px 11px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink-2);
  white-space: nowrap;
}

/* Hero editorial */
.hero {
  background: var(--inv-bg);
  color: var(--inv-ink);
  padding-block: clamp(48px, 7vw, 84px);
  border-bottom: 1px solid var(--line);
}
.hero__grid {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: clamp(28px, 4vw, 56px);
  align-items: end;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 500 12.5px/1.2 var(--font-mono);
  color: var(--accent);
  margin: 0 0 18px;
}
.eyebrow__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}
.hero h1 {
  margin: 0;
  font: 500 clamp(32px, 4vw, 52px)/1.06 var(--font-display);
  letter-spacing: -0.038em;
  max-width: 17ch;
}
.hero__lead {
  margin: 18px 0 0;
  max-width: 52ch;
  font-size: 16px;
  line-height: 1.55;
  color: var(--inv-muted);
}
.hero__card {
  padding: 20px 22px;
  border-radius: 14px;
  background: var(--inv-surface);
  border: 1px solid var(--inv-line);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hero__card-title {
  margin: 0;
  font: 500 13px/1.2 var(--font-mono);
  color: var(--accent);
}
.hero__links {
  display: grid;
  gap: 8px;
}
.hero__link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, .05);
  border: 1px solid var(--inv-line);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  transition: transform .16s var(--ease), background .16s ease, border-color .16s ease;
}
.hero__link:hover { transform: translateY(-1px); background: rgba(255, 255, 255, .1); border-color: rgba(161, 255, 203, .45); }
.hero__link:active { transform: translateY(1px); }
.hero__link-left { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
.hero__link-left img { width: 18px; height: 18px; flex: none; }
.hero__link small { font: 500 12px/1 var(--font-mono); color: var(--inv-muted); white-space: nowrap; }

/* Secciones con alternancia limpia */
.sec { padding-block: clamp(40px, 5vw, 64px); }
.sec--surface { background: var(--surface); border-block: 1px solid var(--line); }
.sec__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px 24px;
  margin-bottom: 22px;
}
.sec__head h2 {
  margin: 0;
  font: 500 clamp(22px, 2.2vw, 30px)/1.15 var(--font-display);
  letter-spacing: -0.03em;
}
.sec__note {
  margin: 0;
  font-size: 14px;
  color: var(--muted);
}

/* Accesos rápidos */
.atajos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}
.atajo {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  text-decoration: none;
  transition: transform .18s var(--ease), border-color .18s ease, background .18s ease;
}
.atajo:hover {
  transform: translateY(-2px);
  border-color: var(--line-strong);
  background: var(--surface-2);
}
.atajo:active { transform: translateY(0) scale(.99); }
.atajo__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.atajo__ico {
  width: 24px;
  height: 24px;
  flex: none;
}
.atajo__ext {
  font: 500 11.5px/1 var(--font-mono);
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--ink-2);
}
.atajo b {
  display: block;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.015em;
}
.atajo span {
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--muted);
}

/* Controles de búsqueda y filtro */
.controles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  margin-bottom: 18px;
}
.campo-buscar {
  position: relative;
  flex: 1 1 280px;
  min-width: 0;
}
.campo-buscar svg {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--muted);
  pointer-events: none;
}
.campo-buscar input {
  width: 100%;
  height: 44px;
  padding: 0 42px 0 40px;
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font: 400 15px/1 var(--font-text);
}
.campo-buscar input:focus {
  outline: none;
  border-color: var(--ink);
  box-shadow: 0 0 0 3px rgba(35, 35, 35, .1);
}
.campo-buscar kbd {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  font: 500 11px/1 var(--font-mono);
  padding: 4px 6px;
  border-radius: 5px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--muted);
  pointer-events: none;
}
.filtros {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
}
.filtros button {
  padding: 8px 14px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink-2);
  font: 600 13.5px/1 var(--font-text);
  cursor: pointer;
  transition: background .15s ease, color .15s ease, transform .12s ease;
}
.filtros button:hover { background: var(--surface); color: var(--ink); }
.filtros button:active { transform: translateY(1px); }
.filtros button[aria-pressed="true"] { background: var(--ink); color: var(--bg); }
.conteo {
  font: 500 12.5px/1 var(--font-mono);
  color: var(--muted);
  margin-left: auto;
  white-space: nowrap;
}

.atajos-grupos {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 28px;
}
.atajos-grupos a {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-2);
  text-decoration: none;
  transition: border-color .15s ease, background .15s ease;
}
.atajos-grupos a:hover { border-color: var(--line-strong); background: var(--surface); color: var(--ink); }

/* Grupos y tarjetas de guías */
.grupo + .grupo { margin-top: 36px; }
.grupo__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.grupo__head h3 {
  margin: 0;
  font: 500 20px/1.2 var(--font-display);
  letter-spacing: -0.025em;
}
.grupo__n {
  font: 500 12px/1 var(--font-mono);
  color: var(--muted);
}
.rejilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 14px;
}
.guia {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--bg);
  transition: transform .18s var(--ease), border-color .18s ease, box-shadow .18s ease;
}
.guia:hover {
  transform: translateY(-2px);
  border-color: var(--line-strong);
  box-shadow: 0 8px 24px -18px rgba(35, 35, 35, .28);
}
.guia__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.codigo {
  padding: 4px 9px;
  border-radius: 6px;
  background: var(--ink);
  color: var(--bg);
  font: 600 12px/1 var(--font-mono);
  letter-spacing: 0.02em;
}
.via {
  padding: 4px 10px;
  border-radius: 999px;
  font: 600 12px/1 var(--font-text);
}
.via--web { background: var(--accent-soft); color: var(--accent-ink); border: 1px solid rgba(20, 51, 33, .14); }
.via--term { background: var(--surface); color: var(--ink-2); border: 1px solid var(--line); }
.guia h4 {
  margin: 2px 0 0;
  font: 600 16.5px/1.3 var(--font-display);
  letter-spacing: -0.02em;
}
.guia p {
  flex: 1;
  margin: 0;
  color: var(--ink-2);
  font-size: 14px;
  line-height: 1.5;
}
.enlaces {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.enlaces a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--bg);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: transform .14s var(--ease), background .14s ease, border-color .14s ease;
}
.enlaces a:hover { background: var(--surface); border-color: var(--ink); transform: translateY(-1px); }
.enlaces a:active { transform: translateY(1px); }
.enlaces a img { width: 16px; height: 16px; flex: none; }

.nada {
  padding: 36px 20px;
  border: 1px dashed var(--line-strong);
  border-radius: 14px;
  background: var(--surface-2);
  color: var(--muted);
  text-align: center;
  font-size: 15px;
}

/* Medidas únicas F16: tabla + plano visual 1920x1080 */
.spec-grid {
  display: grid;
  grid-template-columns: minmax(0, 6fr) minmax(0, 6fr);
  gap: clamp(20px, 3vw, 40px);
  align-items: start;
}
.tabla {
  overflow-x: auto;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--bg);
}
.medidas {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.medidas th, .medidas td {
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.medidas tr:last-child td { border-bottom: 0; }
.medidas th {
  font: 600 12px/1 var(--font-mono);
  color: var(--muted);
  background: var(--surface-2);
}
.medidas td:not(:first-child) { font-family: var(--font-mono); font-size: 13px; color: var(--ink); }
.medidas td:first-child { font-weight: 600; }

.plano {
  background: var(--inv-bg);
  color: var(--inv-ink);
  border-radius: 14px;
  padding: 18px;
  border: 1px solid var(--line);
}
.plano__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font: 500 12px/1 var(--font-mono);
  color: var(--inv-muted);
  margin-bottom: 12px;
}
.plano__stage {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  background: #171819;
  border: 1px solid var(--inv-line);
  overflow: hidden;
}
.plano__slide {
  position: absolute;
  left: 4%;
  top: 7%;
  width: 61%;
  height: 86%;
  border-radius: 8px;
  background: #232528;
  border: 1px dashed rgba(255, 255, 255, .24);
  padding: 5%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.plano__slide span { font: 500 12px/1.2 var(--font-mono); color: #c9cdd4; }
.plano__lines { display: grid; gap: 8px; }
.plano__lines i { display: block; height: 7px; border-radius: 4px; background: rgba(255, 255, 255, .14); }
.plano__lines i:first-child { width: 70%; background: rgba(161, 255, 203, .55); }
.plano__lines i:nth-child(2) { width: 90%; }
.plano__lines i:nth-child(3) { width: 56%; }
.plano__logo {
  position: absolute;
  right: 4%;
  top: 7%;
  width: 29%;
  padding: 7px 9px;
  border-radius: 7px;
  background: #ffffff;
  color: #232323;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.plano__logo img { width: 82%; height: auto; }
.plano__logo span { font: 500 11px/1.1 var(--font-mono); color: #555555; }
.plano__avatar {
  position: absolute;
  right: 4%;
  top: 40%;
  width: 29%;
  height: 46%;
  border-radius: 7px;
  background: #1f2b24;
  border: 1.5px solid var(--accent);
  padding: 9px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 3px;
}
.plano__dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); margin-bottom: auto; }
.plano__avatar strong { font-size: 12.5px; font-weight: 600; color: #ffffff; }
.plano__avatar span { font: 500 11px/1.1 var(--font-mono); color: #b5e7cc; }

/* Pie de página */
.pie {
  border-top: 1px solid var(--line);
  padding-block: 24px;
  font-size: 13px;
  color: var(--muted);
}
.pie__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
}

.oculto { display: none !important; }

@keyframes enter {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
[data-enter] { animation: enter .55s var(--ease) both; }
[data-enter="2"] { animation-delay: .08s; }
@media (prefers-reduced-motion: reduce) {
  [data-enter], .atajo, .guia, .enlaces a { animation: none !important; transition: none !important; }
  html { scroll-behavior: auto; }
}

@media (max-width: 980px) {
  .hero__grid, .spec-grid { grid-template-columns: minmax(0, 1fr); }
  .brand__tag, .topbar__nav { display: none; }
}
@media (max-width: 640px) {
  .rejilla { grid-template-columns: minmax(0, 1fr); }
  .conteo { width: 100%; margin-left: 0; }
  .plano__logo span, .plano__avatar span { display: none; }
}
`;

const LOGICA = `
const buscar = document.getElementById('buscar');
const filtros = [...document.querySelectorAll('[data-filtro]')];
const nada = document.getElementById('nada');
const conteo = document.getElementById('conteo');
const total = document.querySelectorAll('[data-guia]').length;
let via = 'todas';

function aplicar() {
  const q = buscar.value.trim().toLowerCase();
  let visibles = 0;
  document.querySelectorAll('[data-guia]').forEach(g => {
    const ok = (via === 'todas' || g.dataset.via === via) && (!q || g.dataset.texto.includes(q));
    g.classList.toggle('oculto', !ok);
    visibles += ok ? 1 : 0;
  });
  document.querySelectorAll('[data-grupo]').forEach(s => {
    const n = s.querySelectorAll('[data-guia]:not(.oculto)').length;
    s.classList.toggle('oculto', n === 0);
    const badge = s.querySelector('[data-grupo-n]');
    if (badge) badge.textContent = n + (n === 1 ? ' guía' : ' guías');
  });
  nada.classList.toggle('oculto', visibles > 0);
  if (conteo) conteo.textContent = visibles === total ? total + ' guías' : visibles + ' de ' + total;
}

buscar.addEventListener('input', aplicar);
filtros.forEach(b => b.addEventListener('click', () => {
  via = b.dataset.filtro;
  filtros.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  aplicar();
}));
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== buscar && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    buscar.focus();
  } else if (e.key === 'Escape' && document.activeElement === buscar && buscar.value) {
    buscar.value = '';
    aplicar();
  }
});
`;

function cargarIcono(repo, nombre) {
  const rutas = [
    path.join(repo, 'clases-mac', 'web', 'publico', 'assets', 'icons', `${nombre}.svg`),
    path.join(repo, 'clases-windows', 'web', 'publico', 'assets', 'icons', `${nombre}.svg`),
  ];
  for (const r of rutas) {
    if (fs.existsSync(r)) {
      return `data:image/svg+xml;base64,${fs.readFileSync(r).toString('base64')}`;
    }
  }
  return '';
}

export function crearPortal({ salida, guias, flujos, grupos, version, viaDe, logo }) {
  const repo = path.resolve(guias, '..');
  const existe = r => fs.existsSync(path.join(guias, r));
  const ico = {
    pdf: cargarIcono(repo, 'pdf'),
    docx: cargarIcono(repo, 'docx'),
    html: cargarIcono(repo, 'html'),
    pptx: cargarIcono(repo, 'pptx'),
  };
  const imgIco = (k, cls = '') => (ico[k] ? `<img ${cls ? `class="${cls}" ` : ''}src="${ico[k]}" alt="" aria-hidden="true">` : '');
  const txtIco = `<svg class="atajo__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`;

  const enlace = (r, texto, tipo) => (existe(r)
    ? `<a href="${esc(r)}">${imgIco(tipo)}<span>${esc(texto)}</span></a>`
    : '');

  const tarjeta = f => {
    const via = viaDe(f);
    const texto = `${f.codigo} ${f.nombre} ${f.proposito}`.toLowerCase();
    return `<article class="guia" data-guia data-via="${via}" data-texto="${esc(texto)}">
      <div class="guia__top">
        <span class="codigo">${esc(f.codigo)}</span>
        <span class="via ${via === 'por-web' ? 'via--web' : 'via--term'}">${via === 'por-web' ? 'Por web' : 'Por terminal'}</span>
      </div>
      <h4>${esc(f.nombre)}</h4>
      <p>${esc(f.proposito)}</p>
      <div class="enlaces">
        ${enlace(`${via}/pdf/${f.archivo}.pdf`, 'PDF', 'pdf')}
        ${enlace(`${via}/word/${f.archivo}.docx`, 'Word', 'docx')}
        ${enlace(`fuente/manual/html/${f.archivo}.html`, 'Ver aquí', 'html')}
      </div>
    </article>`;
  };

  const slugGrupo = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const gruposNav = grupos.map(g => `<a href="#g-${slugGrupo(g.titulo)}">${esc(g.titulo)}</a>`).join('\n      ');
  const secciones = grupos.map(g => {
    const items = g.codigos.map(c => flujos.find(f => f.codigo === c)).filter(Boolean);
    return `<section class="grupo" id="g-${slugGrupo(g.titulo)}" data-grupo>
      <div class="grupo__head">
        <h3>${esc(g.titulo)}</h3>
        <span class="grupo__n" data-grupo-n>${items.length} ${items.length === 1 ? 'guía' : 'guías'}</span>
      </div>
      <div class="rejilla">${items.map(tarjeta).join('\n')}</div>
    </section>`;
  }).join('\n');

  const atajo = (r, titulo, detalle, tipo, ext) => {
    if (!existe(r)) return '';
    const visual = tipo === 'txt' ? txtIco : imgIco(tipo, 'atajo__ico');
    return `<a class="atajo" href="${esc(r)}">
      <div class="atajo__top">${visual}<span class="atajo__ext">${esc(ext)}</span></div>
      <b>${esc(titulo)}</b>
      <span>${esc(detalle)}</span>
    </a>`;
  };

  const porWeb = flujos.filter(f => viaDe(f) === 'por-web').length;
  const porTerm = flujos.length - porWeb;
  const logoDatos = `data:image/png;base64,${fs.readFileSync(logo).toString('base64')}`;

  fs.writeFileSync(salida, `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Guías en PDF, Word y HTML del Estudio de clases USS para docentes y equipo técnico.">
<title>Documentación · Estudio de clases USS</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700&display=swap">
<style>${ESTILOS}</style>
</head>
<body>
<a class="saltar" href="#guias">Ir a las guías</a>

<header class="topbar">
  <div class="wrap topbar__inner">
    <a class="brand" href="#inicio">
      <img src="${logoDatos}" alt="Universidad Señor de Sipán · Centro de Informática">
      <span class="brand__tag">Documentación del estudio</span>
    </a>
    <nav class="topbar__nav" aria-label="Secciones del portal">
      <a href="#accesos">Accesos rápidos</a>
      <a href="#guias">Guías</a>
      <a href="#medidas">Medidas únicas</a>
    </nav>
    <span class="topbar__ver">${esc(version)}</span>
  </div>
</header>

<section class="hero on-dark" id="inicio">
  <div class="wrap hero__grid">
    <div data-enter="1">
      <p class="eyebrow"><span class="eyebrow__dot" aria-hidden="true"></span>Sin conexión · ${flujos.length} flujos (${porWeb} web, ${porTerm} terminal)</p>
      <h1>Manual operativo del Estudio de clases USS</h1>
      <p class="hero__lead">Guías en PDF, Word y HTML para crear, revisar y producir clases en video de 2 a 3 minutos desde el navegador o la terminal.</p>
    </div>
    <div class="hero__card" data-enter="2">
      <p class="hero__card-title">Empieza en un clic</p>
      <div class="hero__links">
        ${existe('por-web/pdf/Guia-docente-crear-un-video.pdf') ? `<a class="hero__link" href="por-web/pdf/Guia-docente-crear-un-video.pdf"><span class="hero__link-left">${imgIco('pdf')}<span>Guía docente en 6 pasos</span></span><small>PDF</small></a>` : ''}
        ${existe('por-web/pdf/F16-las-4-formas-de-crear-el-video.pdf') ? `<a class="hero__link" href="por-web/pdf/F16-las-4-formas-de-crear-el-video.pdf"><span class="hero__link-left">${imgIco('pdf')}<span>F16 · Las 4 formas de video</span></span><small>PDF</small></a>` : ''}
        ${existe('presentaciones/Las-4-formas-de-crear-el-video.pptx') ? `<a class="hero__link" href="presentaciones/Las-4-formas-de-crear-el-video.pptx"><span class="hero__link-left">${imgIco('pptx')}<span>Presentación para capacitar</span></span><small>PPTX</small></a>` : ''}
      </div>
    </div>
  </div>
</section>

<main>
  <section class="sec sec--surface" id="accesos" aria-label="Accesos rápidos">
    <div class="wrap">
      <div class="sec__head">
        <h2>Accesos rápidos</h2>
        <p class="sec__note">Los archivos más usados por docentes, capacitadores e instaladores.</p>
      </div>
      <div class="atajos">
        ${atajo('por-web/pdf/Guia-docente-crear-un-video.pdf', 'Soy docente', 'Crea tu clase en 6 pasos desde el navegador.', 'pdf', 'PDF')}
        ${atajo('por-web/pdf/F16-las-4-formas-de-crear-el-video.pdf', 'Las 4 formas', 'Compara las 4 formas de video y sus medidas únicas.', 'pdf', 'PDF')}
        ${atajo('presentaciones/Las-4-formas-de-crear-el-video.pptx', 'Presentación', 'Diapositivas listas para capacitar al equipo.', 'pptx', 'PPTX')}
        ${atajo('instalacion/INSTALAR-EN-OTRA-PC.txt', 'Instalar en otra PC', 'Instalación inicial en una computadora nueva.', 'txt', 'TXT')}
        ${atajo('instalacion/PC-DEL-ESTUDIO.txt', 'PC del estudio', 'Cómo encender y mantener la web cada día.', 'txt', 'TXT')}
      </div>
    </div>
  </section>

  <section class="sec" id="guias">
    <div class="wrap">
      <div class="sec__head">
        <h2>Guías por etapa</h2>
        <p class="sec__note">Abre cada flujo en PDF para imprimir, Word para editar o HTML en el navegador.</p>
      </div>

      <div class="controles">
        <label class="oculto" for="buscar">Buscar guía</label>
        <div class="campo-buscar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="buscar" type="search" placeholder="Buscar: avatar, voz, Drive, Hyperframes…" autocomplete="off" aria-label="Buscar guía">
          <kbd aria-hidden="true">/</kbd>
        </div>
        <div class="filtros" role="group" aria-label="Dónde se trabaja">
          <button type="button" data-filtro="todas" aria-pressed="true">Todas</button>
          <button type="button" data-filtro="por-web" aria-pressed="false">Por web</button>
          <button type="button" data-filtro="por-terminal" aria-pressed="false">Por terminal</button>
        </div>
        <span class="conteo" id="conteo" aria-live="polite">${flujos.length} guías</span>
      </div>

      <nav class="atajos-grupos" aria-label="Ir al grupo">
        ${gruposNav}
      </nav>

      ${secciones}
      <p class="nada oculto" id="nada">Ninguna guía coincide con tu búsqueda.</p>
    </div>
  </section>

  <section class="sec sec--surface" id="medidas">
    <div class="wrap">
      <div class="sec__head">
        <h2>Medidas únicas de pantalla (F16)</h2>
        <p class="sec__note">Coordenadas exactas para avatar, logo USS y lámina de fondo en 1920 × 1080 px.</p>
      </div>
      <div class="spec-grid">
        <div class="tabla">
          <table class="medidas">
            <thead>
              <tr><th>Elemento</th><th>Ancho</th><th>Altura</th><th>Ángulo</th><th>X</th><th>Y</th></tr>
            </thead>
            <tbody>
              <tr><td>Avatar</td><td>600 px</td><td>337.5 px</td><td>0°</td><td>1320</td><td>371</td></tr>
              <tr><td>Logo USS</td><td>300 px</td><td>76.2 px</td><td>0°</td><td>1600</td><td>20</td></tr>
              <tr><td>Lámina de fondo</td><td>1920 px</td><td>1080 px</td><td>0°</td><td>0</td><td>0</td></tr>
            </tbody>
          </table>
        </div>
        <div class="plano" aria-label="Esquema de ubicación de lámina, logo y avatar en 1920 por 1080">
          <div class="plano__bar">
            <span>Lienzo maestro · 1920 × 1080 · 30 fps</span>
            <span>X + Ancho = 1920</span>
          </div>
          <div class="plano__stage">
            <div class="plano__slide">
              <span>Zona de lámina · 0, 0</span>
              <div class="plano__lines"><i></i><i></i><i></i></div>
            </div>
            <div class="plano__logo">
              <img src="${logoDatos}" alt="Logo USS">
              <span>300 × 76.2 · 1600, 20</span>
            </div>
            <div class="plano__avatar">
              <i class="plano__dot" aria-hidden="true"></i>
              <strong>Avatar docente</strong>
              <span>600 × 337.5 · 1320, 371</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</main>

<footer class="pie">
  <div class="wrap pie__inner">
    <span>Centro de Informática · Universidad Señor de Sipán · ${esc(version)}</span>
    <span>Portal local sin conexión · Iconos de archivo: Iconify</span>
  </div>
</footer>

<script>${LOGICA}</script>
</body>
</html>
`);
}
