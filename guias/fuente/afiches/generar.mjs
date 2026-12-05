// Afiche A3: dónde se elige la voz de las clases (voz que se clona, voz por defecto y voz de una clase).
// Uso, desde la carpeta del repositorio:  node guias/fuente/afiches/generar.mjs
// Crea guias/afiches/voz-de-las-clases.pdf y .png. Las capturas son de la web real (carpeta capturas/).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, '..', '..', '..');
const SALIDA = path.join(REPO, 'guias', 'afiches');
const datos = (f, tipo) => `data:${tipo};base64,${fs.readFileSync(f).toString('base64')}`;
const LOGO = datos(path.join(REPO, 'clases-mac', 'marca', 'logo-transparente.png'), 'image/png');
const foto = n => datos(path.join(AQUI, 'capturas', n), 'image/jpeg');
const kit = ['clases-mac', 'clases-windows'].find(k => fs.existsSync(path.join(REPO, k, 'node_modules', '@fontsource')));
if (!kit) throw new Error('Falta el kit instalado (clases-mac o clases-windows con node_modules).');
const fuente = peso => {
  const f = path.join(REPO, kit, 'node_modules', '@fontsource', 'inter', 'files', `inter-latin-${peso}-normal.woff2`);
  return `@font-face { font-family: Inter; font-weight: ${peso}; src: url(${datos(f, 'font/woff2')}) format('woff2'); }`;
};

const SECCIONES = [
  {
    titulo: 'Voz que se clona',
    ruta: ['Ajustes', 'Tu voz en esta PC', 'Ver detalles'],
    texto: 'La voz que VoiceStudio copia para hablar en tus clases. Hoy: <b>Demo Voice</b>, grabada en inglés (en español se oye con acento).',
    capturas: [['1-ajustes-tu-voz-en-esta-pc.jpg', 'Abre «Ver detalles»'], ['2-voz-que-se-clona.jpg', 'Marca la voz']],
  },
  {
    titulo: 'Voz por defecto',
    ruta: ['Ajustes', 'Servicios adicionales', 'Voz predeterminada', 'Ver detalles'],
    texto: 'La usan las clases que no tienen una voz elegida. Hoy: <b>Tu voz en esta PC</b>. Después de cambiarla, pulsa «Guardar ajustes».',
    capturas: [['3-voz-predeterminada.jpg', 'Abre «Ver detalles»'], ['4-elegir-voz-por-defecto.jpg', 'Elige y guarda']],
  },
  {
    titulo: 'Voz de una sola clase',
    ruta: ['Editor de la clase', 'Voz', 'Voz del avatar'],
    texto: 'Para que una clase hable con otra voz. Lo que elijas aquí manda sobre la voz por defecto.',
    capturas: [['5-voz-de-cada-clase.jpg', 'Elige la voz']],
  },
];

const MANDA = [
  'Si la clase tiene una voz elegida en el editor, usa esa.',
  'Si no tiene, usa la voz por defecto de Ajustes.',
  '«Automática» toma la primera voz lista: tu grabación, tu voz en esta PC, Hugging Face, ElevenLabs, Azure, la voz local y la del sistema.',
];

const CSS = `
${[400, 600, 700, 800].map(fuente).join('\n')}
@page { size: A3; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font-family: Inter, Arial, sans-serif; color: #121214; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.afiche { width: 297mm; height: 420mm; overflow: hidden; display: flex; flex-direction: column; background: #fff; }
header { display: grid; grid-template-columns: 1fr auto; gap: 32px; align-items: end; padding: 32px 56px 30px; background: #121214; color: #fff; }
.arriba { display: flex; align-items: center; gap: 18px; }
.logo { display: block; width: 150px; padding: 9px 12px; border-radius: 10px; background: #fff; }
.marca { font-size: 16px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #a6c61a; margin: 0; }
h1 { margin: 20px 0 0; font-size: 50px; line-height: 1.04; letter-spacing: -.03em; font-weight: 800; }
.bajada { margin: 12px 0 0; max-width: 660px; font-size: 18px; line-height: 1.4; color: #c4c7ce; }
.hoy { display: grid; gap: 8px; min-width: 300px; }
.hoy div { padding: 10px 16px; border-radius: 10px; background: #1f2024; }
.hoy span { display: block; font-size: 13px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #8b8f99; }
.hoy b { display: block; margin-top: 2px; font-size: 18px; font-weight: 700; color: #fff; }
main { flex: 1; display: grid; grid-template-rows: repeat(3, auto); align-content: space-evenly; padding: 0 56px; }
.seccion { display: grid; gap: 14px; }
.cabeza { display: grid; grid-template-columns: auto 1fr 318px; grid-template-rows: auto auto; gap: 6px 16px; align-items: center; }
.num { grid-row: span 2; display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: #a6c61a; color: #121214; font-size: 26px; font-weight: 800; }
h2 { margin: 0; font-size: 29px; line-height: 1.1; letter-spacing: -.02em; font-weight: 800; }
.ruta { grid-column: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.ruta span { padding: 4px 10px; border-radius: 999px; background: #f3f8dc; color: #3f4c00; font-size: 15px; font-weight: 700; }
.ruta i { font-style: normal; color: #8b8f99; font-weight: 700; }
.texto { grid-column: 3; grid-row: 1 / span 2; margin: 0; font-size: 16px; line-height: 1.42; color: #3a3d44; }
.texto b { color: #121214; }
.fotos { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
.foto { position: relative; margin: 0; border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 1.5px #dfe1e6, 0 8px 24px rgba(18, 18, 20, .08); }
.foto img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
.paso { position: absolute; top: 12px; left: 12px; padding: 7px 13px 7px 9px; border-radius: 999px; background: #121214; color: #fff; font-size: 15px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.paso em { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: #a6c61a; color: #121214; font-style: normal; font-size: 13px; }
.manda { align-self: stretch; display: flex; flex-direction: column; justify-content: center; gap: 12px; padding: 22px 26px; border-radius: 14px; background: #f5f6f8; }
.manda h3 { margin: 0 0 2px; font-size: 22px; font-weight: 800; letter-spacing: -.01em; }
.manda ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; counter-reset: m; }
.manda li { counter-increment: m; display: grid; grid-template-columns: 28px 1fr; gap: 10px; font-size: 16px; line-height: 1.38; color: #3a3d44; }
.manda li::before { content: counter(m); display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: #121214; color: #fff; font-size: 14px; font-weight: 700; }
.propia { margin: 0 56px; display: grid; grid-template-columns: auto 1fr; gap: 22px; align-items: center; padding: 16px 24px; border-radius: 14px; background: #121214; color: #fff; }
.propia strong { font-size: 21px; font-weight: 800; color: #a6c61a; white-space: nowrap; }
.propia p { margin: 0; font-size: 16px; line-height: 1.45; color: #e3e4e8; }
.propia p b { color: #fff; }
footer { display: flex; justify-content: space-between; padding: 14px 56px 20px; font-size: 13px; color: #6b6f78; }
`;

const ruta = r => r.map(t => `<span>${t}</span>`).join('<i>›</i>');
const foto1 = ([archivo, paso], i) => `<figure class="foto"><img src="${foto(archivo)}" alt=""><div class="paso"><em>${i + 1}</em>${paso}</div></figure>`;
const seccion = (s, n) => `
  <section class="seccion">
    <div class="cabeza">
      <div class="num">${n + 1}</div>
      <h2>${s.titulo}</h2>
      <p class="texto">${s.texto}</p>
      <div class="ruta">${ruta(s.ruta)}</div>
    </div>
    <div class="fotos">
      ${s.capturas.map(foto1).join('')}
      ${s.capturas.length === 1 ? `<div class="manda"><h3>¿Qué voz manda?</h3><ol>${MANDA.map(m => `<li><span>${m}</span></li>`).join('')}</ol></div>` : ''}
    </div>
  </section>`;

const HTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Dónde se elige la voz de las clases</title><style>${CSS}</style></head><body>
<div class="afiche">
  <header>
    <div>
      <div class="arriba"><img class="logo" src="${LOGO}" alt="Universidad Señor de Sipán"><p class="marca">Estudio de clases · Voz</p></div>
      <h1>¿Dónde elijo la voz<br>de mis clases?</h1>
      <p class="bajada">Son tres lugares en la web del estudio. Los dos primeros están en Ajustes; el tercero, en el editor de cada clase.</p>
    </div>
    <div class="hoy">
      <div><span>Voz que se clona</span><b>Demo Voice</b></div>
      <div><span>Voz por defecto</span><b>Tu voz en esta PC</b></div>
      <div><span>Programa</span><b>VoiceStudio · MOSS-TTS-Nano</b></div>
    </div>
  </header>
  <main>${SECCIONES.map(seccion).join('')}</main>
  <div class="propia">
    <strong>Tu propia voz</strong>
    <p>Graba de 10 a 20 segundos con <b>«Grabar mi voz»</b>, pulsa <b>«Crear mi voz en VoiceStudio»</b> y márcala en <b>«Voz que se clona»</b>: aparece como «Mi voz (Estudio USS)». Clona solo tu voz o la de alguien que te dio permiso.</p>
  </div>
  <footer><span>Estudio de clases · Centro de Informática USS</span><span>Diciembre de 2026</span></footer>
</div>
</body></html>`;

fs.mkdirSync(SALIDA, { recursive: true });
const { chromium } = await import(pathToFileURL(path.join(REPO, kit, 'node_modules', 'playwright', 'index.mjs')).href);
// Si Playwright no tiene su navegador descargado, usa el Google Chrome instalado.
const navegador = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
try {
  // A3 a 96 ppp: 1123 x 1587 px. La imagen sale al doble para que se lea al ampliarla.
  const p = await navegador.newPage({ viewport: { width: 1123, height: 1587 }, deviceScaleFactor: 2 });
  await p.setContent(HTML, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const { desborde, partes } = await p.evaluate(() => {
    const a = document.querySelector('.afiche');
    const alto = s => [...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().height)).join('+');
    return { desborde: a.scrollHeight - a.clientHeight, partes: `cabecera ${alto('header')}, secciones ${alto('.seccion')}, tu voz ${alto('.propia')}, pie ${alto('footer')}` };
  });
  if (desborde > 0) console.warn(`[!] El afiche se pasa ${desborde} px de alto (${partes}): acorta un texto.`);
  await (await p.$('.afiche')).screenshot({ path: path.join(SALIDA, 'voz-de-las-clases.png') });
  await p.pdf({ path: path.join(SALIDA, 'voz-de-las-clases.pdf'), format: 'A3', printBackground: true });
  console.log(`Listo: ${path.relative(REPO, SALIDA)}/voz-de-las-clases.pdf y .png`);
} finally {
  await navegador.close();
}
