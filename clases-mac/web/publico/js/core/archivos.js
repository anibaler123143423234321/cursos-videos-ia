import { esc, acento } from './dom.js';

/**
 * Conversión de imágenes y PDFs a láminas JPG (1920x1080) y miniatura visual.
 */
const MAX_W = 1920;
const MAX_H = 1080;

function lienzo(w, h) {
  const k = Math.min(1, MAX_W / w, MAX_H / h);
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return { c, g };
}

export async function imagenAJpg(archivo) {
  const bmp = await createImageBitmap(archivo);
  const { c, g } = lienzo(bmp.width, bmp.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

export async function pdfAJpgs(archivo, avance = () => {}) {
  const pdfjs = await import('/node_modules/pdfjs-dist/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({
    data: await archivo.arrayBuffer(),
    cMapUrl: '/node_modules/pdfjs-dist/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/node_modules/pdfjs-dist/standard_fonts/',
  }).promise;
  const res = [];
  for (let i = 1; i <= doc.numPages; i++) {
    avance(`${archivo.name}: página ${i} de ${doc.numPages}`);
    const pag = await doc.getPage(i);
    const v0 = pag.getViewport({ scale: 1 });
    const v = pag.getViewport({ scale: Math.min(MAX_W / v0.width, MAX_H / v0.height) });
    const { c, g } = lienzo(v.width, v.height);
    await pag.render({ canvasContext: g, viewport: v }).promise;
    res.push({ nombre: `${archivo.name} · pág. ${i}`, url: c.toDataURL('image/jpeg', 0.9) });
  }
  return res;
}

export async function aLaminas(archivos, avance = () => {}) {
  const lista = [...archivos].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  const res = [];
  for (const f of lista) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) res.push(...await pdfAJpgs(f, avance));
    else if (/^image\//.test(f.type)) {
      avance(f.name);
      res.push({ nombre: f.name, url: await imagenAJpg(f) });
    }
  }
  return res;
}

export const blobDe = url => fetch(url).then(r => r.blob());

export function miniatura({ slug = '', tipo = 'clase', items = [], titulo, kicker = '', banda = '', avatar = 'Docente USS', avatarTipo = 'docente-anim-hombre', avatarFoto = '', portadaImagen = '', estilo = '' }) {
  if (tipo === 'anuncio') {
    const chips = (Array.isArray(items) ? items : [])
      .filter(Boolean)
      .slice(0, 3)
      .map(t => `<span>${esc(t)}</span>`)
      .join('');
    return `<div class="mini-frame mf-anuncio" aria-hidden="true">
      <div class="mfa-bg"><i class="mfa-orb"></i><i class="mfa-orb dos"></i><div class="mfa-grid"></div></div>
      <div class="mfa-in">
        <div class="mfa-top">
          <span class="mfa-brand"><b>USS</b>${esc(banda || 'Centros Empresariales USS')}</span>
          <span class="mfa-live"><i></i>ANUNCIO</span>
        </div>
        <div class="mfa-centro">
          ${kicker ? `<span class="mfa-kicker">${esc(kicker)}</span>` : ''}
          <strong>${acento(titulo)}</strong>
          <i class="mfa-linea"></i>
          ${chips ? `<div class="mfa-chips">${chips}</div>` : ''}
        </div>
        <div class="mfa-barra"><i></i></div>
      </div>
    </div>`;
  }
  const fotoUrl = slug && portadaImagen ? `/clases/${encodeURIComponent(slug)}/${String(portadaImagen).split('/').map(encodeURIComponent).join('/')}` : '';
  const avUrl = avatarTipo === 'foto' && slug && avatarFoto
    ? `/clases/${encodeURIComponent(slug)}/${String(avatarFoto).split('/').map(encodeURIComponent).join('/')}`
    : avatarTipo === 'docente-mujer'
      ? '/marca/avatares/docente-mujer.jpg'
      : avatarTipo === 'docente-hombre'
        ? '/marca/avatares/docente-hombre.jpg'
        : '';
  const esRobot = avatarTipo === 'robot';
  const esMujerAnim = avatarTipo === 'docente-anim-mujer';
  const camVisual = avUrl
    ? `<img class="mf-avatar-foto" src="${esc(avUrl)}" alt="" loading="lazy">`
    : esRobot
      ? '<span class="robot"><i></i></span>'
      : `<span class="mf-docente${esMujerAnim ? ' mujer' : ''}"><i></i><b></b></span>`;
  return `<div class="mini-frame${estilo === 'noche' ? ' mf-noche' : ''}" aria-hidden="true"><div class="mf-in">
    <div class="mf-top"><b>USS</b><span>Aula virtual</span><i></i></div>
    <div class="mf-cuerpo">
      <div class="mf-diapo">
        <div class="mf-contenido${fotoUrl ? ' con-foto' : ''}">
          <div class="mf-texto">${kicker ? `<span class="mf-kicker">${esc(kicker)}</span>` : ''}<strong>${acento(titulo)}</strong></div>
          ${fotoUrl ? `<div class="mf-foto-wrap"><img class="mf-foto" src="${esc(fotoUrl)}" alt="" loading="lazy"></div>` : ''}
        </div>
        <div class="mf-banda"><b>USS</b><span>${esc(banda)}</span></div>
      </div>
      <div class="mf-lado"><div class="mf-cam">${camVisual}<span class="mf-nombre">${esc(avatar || 'Docente USS')}</span></div><div class="mf-agenda"><i></i><i></i><i></i></div></div>
    </div></div></div>`;
}
