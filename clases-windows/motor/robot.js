// Avatares incluidos del Estudio de clases USS:
// - Avatares docentes humanos articulados (hombre y mujer) con polo y logo "USS Centro de Informática":
//   parpadeo orgánico, mirada viva, cejas expresivas, boca articulada sincronizada con la voz y movimiento natural de cabeza.
// - Avatares fotográficos oficiales USS (hombre y mujer) o foto propia con presencia en cámara + indicador de voz.
// - Robot animado clásico (SIPANCITOBOT).
// Todo depende solo de t y nivel, así cada cuadro sale idéntico en cada render del MP4 final y en HTML offline.

const NS = 'http://www.w3.org/2000/svg';

export const AVATAR_PREDETERMINADO = 'docente-anim-hombre';

export const AVATARES_OFICIALES = [
  {
    id: 'docente-anim-hombre',
    nombre: 'Docente USS (Animado)',
    etiqueta: 'Docente USS',
    rol: 'Centro de Informática USS',
    descripcion: 'Polo USS · mueve boca, ojos y cabeza',
    modo: 'animado',
    archivo: '',
  },
  {
    id: 'docente-anim-mujer',
    nombre: 'Docente USS Mujer (Animada)',
    etiqueta: 'Docente USS',
    rol: 'Centro de Informática USS',
    descripcion: 'Polo blanco USS · mueve boca, ojos y cabeza',
    modo: 'animado',
    archivo: '',
  },
  {
    id: 'robot',
    nombre: 'SIPANCITOBOT',
    etiqueta: 'SIPANCITOBOT',
    rol: 'Asistente docente IA',
    descripcion: 'Robot animado clásico',
    modo: 'robot',
    archivo: '',
  },
  {
    id: 'docente-hombre',
    nombre: 'Foto · Docente USS (Hombre)',
    etiqueta: 'Docente USS',
    rol: 'Centro de Informática USS',
    descripcion: 'Retrato fotográfico con polo USS',
    modo: 'foto',
    archivo: 'docente-hombre.jpg',
  },
  {
    id: 'docente-mujer',
    nombre: 'Foto · Docente USS (Mujer)',
    etiqueta: 'Docente USS',
    rol: 'Centro de Informática USS',
    descripcion: 'Retrato fotográfico con logo USS',
    modo: 'foto',
    archivo: 'docente-mujer.jpg',
  },
];

export function tipoAvatarDe(clase) {
  const t = clase && clase.avatar_tipo;
  if (t === 'foto' || t === 'robot') return t;
  if (AVATARES_OFICIALES.some(a => a.id === t)) return t;
  return AVATAR_PREDETERMINADO;
}

export function resolverAvatar(clase, { base = '', marca = '/marca', embebido = null, version = '' } = {}) {
  const tipo = tipoAvatarDe(clase);
  if (tipo === 'robot') return { tipo: 'robot', modo: 'robot', url: '' };
  if (tipo === 'docente-anim-hombre' || tipo === 'docente-anim-mujer') return { tipo, modo: 'animado', url: '' };
  if (embebido) return { tipo, modo: 'foto', url: embebido };
  if (tipo === 'foto') {
    const f = clase && clase.avatar_foto;
    if (f) {
      const qs = version ? `?v=${encodeURIComponent(version)}` : '';
      return { tipo: 'foto', modo: 'foto', url: `${base}/${String(f).split('/').map(encodeURIComponent).join('/')}${qs}` };
    }
    return { tipo: AVATAR_PREDETERMINADO, modo: 'animado', url: '' };
  }
  const oficial = AVATARES_OFICIALES.find(a => a.id === tipo && a.archivo);
  if (oficial) return { tipo: oficial.id, modo: 'foto', url: `${marca}/avatares/${oficial.archivo}` };
  return { tipo: AVATAR_PREDETERMINADO, modo: 'animado', url: '' };
}

export function crearRobot(cont, opciones = {}) {
  const tipo = (opciones && opciones.tipo) || '';
  const foto = opciones && opciones.foto ? String(opciones.foto) : '';
  if (tipo === 'docente-anim-hombre') return crearDocenteAnimado(cont, 'hombre');
  if (tipo === 'docente-anim-mujer') return crearDocenteAnimado(cont, 'mujer');
  if (foto) return crearAvatarFisico(cont, foto);
  if (tipo === 'robot') return crearRobotSvg(cont);
  return crearDocenteAnimado(cont, 'hombre');
}

// ---------------------------------------------------------------- avatar humano docente USS articulado (boca, ojos, cejas, cabeza)
function crearDocenteAnimado(cont, genero = 'hombre') {
  const mujer = genero === 'mujer';
  const uid = `av-${genero}`;
  const piel = mujer ? '#e6b796' : '#dba582';
  const pielOsc = mujer ? '#ce9977' : '#bf8763';
  const pielLuz = mujer ? '#f2cbb0' : '#eac0a2';
  const labio = mujer ? '#bd6c63' : '#ad6a5e';
  const pelo = mujer ? '#251c19' : '#1d1917';
  const peloLuz = mujer ? '#46342d' : '#38302c';

  // Polo institucional Centro de Informática USS (hombre: azul marino con ribete verde lima; mujer: blanco perla con ribete verde lima)
  const polo = mujer ? '#f3f5f8' : '#1e3556';
  const poloOsc = mujer ? '#dce2ea' : '#152640';
  const poloCuello = mujer ? '#e7ecf2' : '#25426b';
  const logoCol = mujer ? '#26292e' : '#f4f7fa';
  const logoSub = mujer ? '#4a5058' : '#d5e0ec';

  const peloAtras = mujer
    ? `<path d="M126 112 C116 148 118 196 130 226 L246 226 C258 196 260 148 250 112 C245 72 222 50 188 50 C154 50 131 72 126 112 Z" fill="${pelo}"/>`
    : '';
  const peloFrente = mujer
    ? `<path d="M132 110 C134 72 158 52 188 52 C218 52 242 72 244 110 C236 86 218 76 196 76 C174 76 146 86 132 110 Z" fill="${pelo}"/>
       <path d="M133 108 C126 134 126 168 138 196 C142 172 142 140 146 112 Z" fill="${pelo}"/>
       <path d="M243 108 C250 134 250 168 238 196 C234 172 234 140 230 112 Z" fill="${pelo}"/>
       <path d="M164 62 Q190 55 218 67" stroke="${peloLuz}" stroke-width="4" stroke-linecap="round" fill="none" opacity=".55"/>`
    : `<path d="M135 104 C135 66 158 48 188 48 C220 48 242 66 241 104 C236 84 222 72 192 72 C164 72 146 82 135 104 Z" fill="${pelo}"/>
       <path d="M136 96 C138 108 140 118 143 123 L145 102 Z" fill="${pelo}"/>
       <path d="M240 96 C238 108 236 118 233 123 L231 102 Z" fill="${pelo}"/>
       <path d="M158 60 Q188 52 220 64" stroke="${peloLuz}" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/>`;

  const detalleRostro = mujer
    ? `<circle cx="137" cy="138" r="3" fill="#e8e2d0"/><circle cx="239" cy="138" r="3" fill="#e8e2d0"/>`
    : `<path d="M148 148 Q154 178 188 183 Q222 178 228 148 Q220 171 188 175 Q156 171 148 148 Z" fill="${pelo}" opacity=".22"/>`;

  cont.innerHTML = `
<svg viewBox="0 0 376 282" xmlns="${NS}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${uid}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#222a35"/><stop offset="55%" stop-color="#191f27"/><stop offset="100%" stop-color="#13171d"/>
    </linearGradient>
    <radialGradient id="${uid}-luz" cx="50%" cy="34%" r="60%">
      <stop offset="0%" stop-color="#a6c61a" stop-opacity=".14"/><stop offset="100%" stop-color="#a6c61a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${uid}-cara" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${pielLuz}"/><stop offset="68%" stop-color="${piel}"/><stop offset="100%" stop-color="${pielOsc}"/>
    </linearGradient>
    <linearGradient id="${uid}-polo" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${polo}"/><stop offset="100%" stop-color="${poloOsc}"/>
    </linearGradient>
    <clipPath id="${uid}-clip-oi"><ellipse cx="167" cy="122" rx="10.5" ry="7.6"/></clipPath>
    <clipPath id="${uid}-clip-od"><ellipse cx="209" cy="122" rx="10.5" ry="7.6"/></clipPath>
    <clipPath id="${uid}-clip-boca"><path id="${uid}-boca-clip-path" d="M174 156 Q188 164 202 156 Q188 166 174 156 Z"/></clipPath>
  </defs>

  <!-- Fondo estudio universitario limpio -->
  <rect width="376" height="282" fill="url(#${uid}-bg)"/>
  <rect x="22" y="18" width="96" height="170" rx="10" fill="#ffffff" opacity=".04"/>
  <rect x="266" y="28" width="88" height="130" rx="10" fill="#ffffff" opacity=".035"/>
  <line x1="266" y1="74" x2="354" y2="74" stroke="#ffffff" stroke-opacity=".05" stroke-width="2"/>
  <line x1="266" y1="118" x2="354" y2="118" stroke="#ffffff" stroke-opacity=".05" stroke-width="2"/>
  <rect width="376" height="282" fill="url(#${uid}-luz)"/>

  <!-- Torso y polo institucional Centro de Informática USS -->
  <g id="${uid}-torso">
    <path d="M74 286 C78 232 108 206 154 198 L222 198 C268 206 298 232 302 286 Z" fill="url(#${uid}-polo)"/>
    <!-- Sombras de mangas -->
    <path d="M114 226 Q108 256 104 286" stroke="${poloOsc}" stroke-width="3" fill="none" opacity=".55"/>
    <path d="M262 226 Q268 256 272 286" stroke="${poloOsc}" stroke-width="3" fill="none" opacity=".55"/>
    <!-- Escote y tapeta polo -->
    <path d="M164 196 L188 228 L212 196 Z" fill="${pielOsc}" opacity=".9"/>
    <rect x="182" y="218" width="12" height="34" rx="4" fill="${poloCuello}" stroke="${poloOsc}" stroke-width="1"/>
    <circle cx="188" cy="230" r="2.2" fill="#a6c61a"/>
    <circle cx="188" cy="242" r="2.2" fill="#a6c61a"/>
    <!-- Cuello polo con ribete verde lima USS -->
    <path d="M155 196 L168 222 L187 219 L167 192 Z" fill="${poloCuello}" stroke="${poloOsc}" stroke-width="1"/>
    <path d="M221 196 L208 222 L189 219 L209 192 Z" fill="${poloCuello}" stroke="${poloOsc}" stroke-width="1"/>
    <path d="M156 196 L168 220" stroke="#a6c61a" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M220 196 L208 220" stroke="#a6c61a" stroke-width="2.4" stroke-linecap="round"/>

    <!-- Logo oficial USS Centro de Informática en pecho izquierdo (lado derecho de la pantalla) -->
    <g transform="translate(216 230)">
      <text x="0" y="13" font-family="Inter, system-ui, sans-serif" font-weight="900" font-size="16" letter-spacing="-0.5" fill="${logoCol}">USS</text>
      <text x="36" y="6.5" font-family="Inter, system-ui, sans-serif" font-weight="500" font-size="6.4" fill="${logoSub}">Centro de</text>
      <text x="36" y="13.5" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="6.7" fill="${logoCol}">Informática</text>
      <rect x="0" y="16.5" width="33" height="2.4" rx="1.2" fill="#a6c61a"/>
    </g>
  </g>

  <!-- Cabeza articulada (pivote en base del cuello) -->
  <g id="${uid}-cabeza">
    ${peloAtras}
    <!-- Cuello -->
    <path d="M170 174 L170 206 Q188 218 206 206 L206 174 Z" fill="${pielOsc}"/>
    <ellipse cx="188" cy="184" rx="19" ry="9" fill="#000" opacity=".12"/>
    <!-- Orejas -->
    <ellipse cx="139" cy="126" rx="7" ry="12" fill="${pielOsc}"/>
    <ellipse cx="237" cy="126" rx="7" ry="12" fill="${pielOsc}"/>
    <!-- Rostro -->
    <path d="M141 114 C141 74 162 58 188 58 C214 58 235 74 235 114 C235 152 216 184 188 184 C160 184 141 152 141 114 Z" fill="url(#${uid}-cara)"/>
    <!-- Rubor suave natural -->
    <ellipse cx="158" cy="139" rx="11" ry="6" fill="#d97566" opacity=".14"/>
    <ellipse cx="218" cy="139" rx="11" ry="6" fill="#d97566" opacity=".14"/>
    ${detalleRostro}

    <!-- Cejas expresivas -->
    <g id="${uid}-cejas">
      <path d="M154 109 Q167 104 179 109" stroke="${pelo}" stroke-width="${mujer ? '2.8' : '3.6'}" stroke-linecap="round" fill="none"/>
      <path d="M197 109 Q209 104 222 109" stroke="${pelo}" stroke-width="${mujer ? '2.8' : '3.6'}" stroke-linecap="round" fill="none"/>
    </g>

    <!-- Ojos con mirada viva y parpadeo orgánico -->
    <g id="${uid}-ojos">
      <ellipse cx="167" cy="122" rx="10.5" ry="7.6" fill="#fbfbfc"/>
      <ellipse cx="209" cy="122" rx="10.5" ry="7.6" fill="#fbfbfc"/>
      <g clip-path="url(#${uid}-clip-oi)">
        <g id="${uid}-pup-i">
          <circle cx="167" cy="122" r="5.3" fill="#3a281d"/>
          <circle cx="167" cy="122" r="2.7" fill="#120d0a"/>
          <circle cx="169" cy="120" r="1.7" fill="#ffffff"/>
          <circle cx="165.4" cy="123.6" r="0.8" fill="#ffffff" opacity=".7"/>
        </g>
        <rect id="${uid}-parp-i" x="154" y="112" width="26" height="0" fill="${piel}"/>
      </g>
      <g clip-path="url(#${uid}-clip-od)">
        <g id="${uid}-pup-d">
          <circle cx="209" cy="122" r="5.3" fill="#3a281d"/>
          <circle cx="209" cy="122" r="2.7" fill="#120d0a"/>
          <circle cx="211" cy="120" r="1.7" fill="#ffffff"/>
          <circle cx="207.4" cy="123.6" r="0.8" fill="#ffffff" opacity=".7"/>
        </g>
        <rect id="${uid}-parp-d" x="196" y="112" width="26" height="0" fill="${piel}"/>
      </g>
      <!-- Pestañas superiores -->
      <path d="M156 121 Q167 113 178 121" stroke="${pelo}" stroke-width="${mujer ? '2.3' : '1.7'}" stroke-linecap="round" fill="none"/>
      <path d="M198 121 Q209 113 220 121" stroke="${pelo}" stroke-width="${mujer ? '2.3' : '1.7'}" stroke-linecap="round" fill="none"/>
    </g>

    <!-- Nariz -->
    <path d="M188 124 L185 140 Q188 143 193 140" stroke="${pielOsc}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>

    <!-- Boca articulada multi-visema -->
    <g id="${uid}-boca-grp">
      <!-- Sonrisa cerrada en reposo -->
      <path id="${uid}-sonrisa" d="M172 155 Q188 164 204 155" stroke="${labio}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <!-- Boca abierta articulada al hablar -->
      <g id="${uid}-abierta" opacity="0">
        <path id="${uid}-cavidad" d="M174 156 Q188 153 202 156 Q188 168 174 156 Z" fill="#5e2426"/>
        <g clip-path="url(#${uid}-clip-boca)">
          <rect id="${uid}-dientes" x="172" y="152" width="32" height="5.5" rx="2" fill="#ffffff"/>
          <ellipse id="${uid}-lengua" cx="188" cy="167" rx="10" ry="5" fill="#d97272"/>
        </g>
        <path id="${uid}-labio" d="M174 156 Q188 153 202 156 Q188 168 174 156 Z" fill="none" stroke="${labio}" stroke-width="2.4" stroke-linejoin="round"/>
      </g>
      <path id="${uid}-menton" d="M182 172 Q188 175 194 172" stroke="${pielOsc}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".65"/>
    </g>

    ${peloFrente}
  </g>

  <!-- Ecualizador de voz discreto abajo a la derecha -->
  <g id="${uid}-voz" transform="translate(329 246)" opacity=".26">
    <rect x="0" y="0" width="36" height="24" rx="7" fill="#0c0e12" fill-opacity=".68" stroke="#a6c61a" stroke-opacity=".35"/>
    <rect class="vbar" x="7" y="15" width="3.2" height="4" rx="1.6" fill="#a6c61a"/>
    <rect class="vbar" x="13.5" y="15" width="3.2" height="4" rx="1.6" fill="#a6c61a"/>
    <rect class="vbar" x="20" y="15" width="3.2" height="4" rx="1.6" fill="#a6c61a"/>
    <rect class="vbar" x="26.5" y="15" width="3.2" height="4" rx="1.6" fill="#a6c61a"/>
  </g>
</svg>`;

  const g = id => cont.querySelector(`#${uid}-${id}`);
  const torso = g('torso');
  const cabeza = g('cabeza');
  const cejas = g('cejas');
  const pupI = g('pup-i');
  const pupD = g('pup-d');
  const parpI = g('parp-i');
  const parpD = g('parp-d');
  const sonrisa = g('sonrisa');
  const abierta = g('abierta');
  const cavidad = g('cavidad');
  const labioPath = g('labio');
  const bocaClip = g('boca-clip-path');
  const lengua = g('lengua');
  const menton = g('menton');
  const voz = g('voz');
  const barras = Array.from(cont.querySelectorAll('.vbar'));

  return {
    tipo: `docente-anim-${genero}`,
    listo: Promise.resolve(),
    actualizar(t, nivel, hablando) {
      const n = Math.max(0, Math.min(1, Number(nivel) || 0));

      // 1. Parpadeo orgánico (incluye parpadeo doble ocasional)
      const p = parpadeoNatural(t);
      const hParp = (p * 19).toFixed(2);
      parpI.setAttribute('height', hParp);
      parpD.setAttribute('height', hParp);

      // 2. Mirada viva (micro-movimiento natural hacia cámara y diapositiva)
      const mx = Math.sin(t * 0.52) * 1.9 + Math.sin(t * 0.19 + 0.7) * 1.1 - (hablando ? 0.5 : 0);
      const my = Math.sin(t * 0.38 + 0.4) * 0.85;
      const trPup = `translate(${mx.toFixed(2)} ${my.toFixed(2)})`;
      pupI.setAttribute('transform', trPup);
      pupD.setAttribute('transform', trPup);

      // 3. Cejas expresivas al enfatizar
      const subeCeja = hablando ? -(n * 2.8 + Math.max(0, Math.sin(t * 2.7)) * n * 1.4) : Math.sin(t * 0.6) * 0.4;
      cejas.setAttribute('transform', `translate(0 ${subeCeja.toFixed(2)})`);

      // 4. Boca articulada multi-visema sincronizada con nivel + ritmo silábico
      const activo = hablando && n > 0.045;
      if (!activo) {
        sonrisa.setAttribute('opacity', '1');
        abierta.setAttribute('opacity', '0');
        menton.setAttribute('transform', 'translate(0 0)');
      } else {
        sonrisa.setAttribute('opacity', '0');
        abierta.setAttribute('opacity', '1');
        const silaba = 0.55 + 0.45 * Math.sin(t * 15.2 + Math.sin(t * 4.8) * 1.4);
        const redondeo = 0.5 + 0.5 * Math.sin(t * 6.7 + 1.2); // alterna entre A/E (ancha) y O/U (estrecha)
        const abrir = Math.max(2.5, Math.min(15.5, (n * 14.5 + 2.2) * (0.62 + silaba * 0.52)));
        const ancho = 11.5 + (1 - redondeo * 0.38) * 5.2;
        const ySup = 154.5 - abrir * 0.12;
        const yInf = 156.5 + abrir;
        const x1 = (188 - ancho).toFixed(2);
        const x2 = (188 + ancho).toFixed(2);
        const d = `M${x1} 156 Q188 ${ySup.toFixed(2)} ${x2} 156 Q188 ${yInf.toFixed(2)} ${x1} 156 Z`;
        cavidad.setAttribute('d', d);
        labioPath.setAttribute('d', d);
        bocaClip.setAttribute('d', d);
        lengua.setAttribute('cy', (yInf - 1.5).toFixed(2));
        menton.setAttribute('transform', `translate(0 ${(abrir * 0.16).toFixed(2)})`);
      }

      // 5. Cabeza y respiración natural del torso
      const giro = Math.sin(t * 0.95) * 1.8 + (hablando ? Math.sin(t * 4.2) * n * 2.1 : 0);
      const cabY = Math.sin(t * 1.6) * 1.1 - (hablando ? n * 1.8 : 0);
      cabeza.setAttribute('transform', `translate(0 ${cabY.toFixed(2)}) rotate(${giro.toFixed(2)} 188 198)`);
      torso.setAttribute('transform', `translate(0 ${(Math.sin(t * 1.25 + 0.6) * 1.1).toFixed(2)})`);

      // 6. Ecualizador de voz verde lima
      voz.setAttribute('opacity', hablando ? '0.96' : '0.24');
      barras.forEach((b, k) => {
        const fase = 0.45 + 0.55 * Math.abs(Math.sin(t * (7.2 + k * 2.15) + k * 1.25));
        const h = hablando ? 4 + Math.min(1, n * fase * 1.35) * 11 : 4;
        b.setAttribute('height', h.toFixed(1));
        b.setAttribute('y', (19 - h).toFixed(1));
      });
    },
  };
}

// ---------------------------------------------------------------- avatar fotográfico USS (o foto propia)
function crearAvatarFisico(cont, fotoUrl) {
  cont.innerHTML = `
<div class="av-fisico" style="position:relative;width:100%;height:100%;overflow:hidden;background:#16181d;">
  <img class="av-foto" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 22%;transform-origin:50% 35%;will-change:transform;">
  <div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(to top,rgba(10,12,16,.52) 0%,rgba(10,12,16,0) 40%);"></div>
  <div class="av-voz" aria-hidden="true" style="position:absolute;right:11px;bottom:11px;display:flex;align-items:flex-end;gap:3px;height:24px;padding:5px 7px;border-radius:7px;background:rgba(12,14,18,.68);border:1px solid rgba(166,198,26,.34);opacity:.26;pointer-events:none;">
    <i style="display:block;width:3px;height:4px;border-radius:2px;background:#a6c61a;"></i>
    <i style="display:block;width:3px;height:4px;border-radius:2px;background:#a6c61a;"></i>
    <i style="display:block;width:3px;height:4px;border-radius:2px;background:#a6c61a;"></i>
    <i style="display:block;width:3px;height:4px;border-radius:2px;background:#a6c61a;"></i>
  </div>
</div>`;

  const img = cont.querySelector('.av-foto');
  const voz = cont.querySelector('.av-voz');
  const barras = Array.from(cont.querySelectorAll('.av-voz i'));
  let respaldo = null;

  const listo = new Promise(resolve => {
    img.onload = () => {
      if (img.decode) img.decode().catch(() => { }).finally(resolve);
      else resolve();
    };
    img.onerror = () => {
      respaldo = crearDocenteAnimado(cont, 'hombre');
      resolve();
    };
    img.src = fotoUrl;
  });

  return {
    tipo: 'fisico',
    listo,
    actualizar(t, nivel, hablando) {
      if (respaldo) return respaldo.actualizar(t, nivel, hablando);
      const n = Math.max(0, Math.min(1, Number(nivel) || 0));
      const escala = 1.022 + Math.sin(t * 1.15) * 0.006 + (hablando ? n * 0.011 : 0);
      const ty = Math.sin(t * 0.85) * 1.3 - (hablando ? n * 1.6 : 0);
      const tx = Math.sin(t * 0.45 + 0.8) * 1.0;
      img.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${escala.toFixed(4)})`;

      voz.style.opacity = hablando ? '0.96' : '0.24';
      barras.forEach((b, k) => {
        const fase = 0.45 + 0.55 * Math.abs(Math.sin(t * (7.2 + k * 2.15) + k * 1.25));
        const h = hablando ? 4 + Math.min(1, n * fase * 1.35) * 11 : 4;
        b.style.height = `${h.toFixed(1)}px`;
      });
    },
  };
}

// ---------------------------------------------------------------- robot animado clásico (SIPANCITOBOT)
function crearRobotSvg(cont) {
  cont.innerHTML = `
<svg viewBox="0 0 376 282" xmlns="${NS}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <radialGradient id="rb-fondo" cx="50%" cy="35%" r="80%">
      <stop offset="0" stop-color="#4b40e6"/><stop offset=".55" stop-color="#2a2394"/><stop offset="1" stop-color="#120f38"/>
    </radialGradient>
    <linearGradient id="rb-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d5d8e8"/>
    </linearGradient>
    <linearGradient id="rb-visor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#211d4a"/><stop offset="1" stop-color="#110f2b"/>
    </linearGradient>
    <pattern id="rb-puntos" width="18" height="18" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.3" fill="#ffffff"/>
    </pattern>
    <filter id="rb-brillo" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="3.2" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="rb-sombra" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#05041a" flood-opacity=".55"/>
    </filter>
  </defs>

  <rect width="376" height="282" fill="url(#rb-fondo)"/>
  <rect width="376" height="282" fill="url(#rb-puntos)" opacity=".10"/>
  <circle cx="318" cy="46" r="96" fill="#a6c61a" opacity=".13"/>
  <circle cx="40" cy="262" r="80" fill="#7f74ff" opacity=".18"/>

  <g id="rb-todo" filter="url(#rb-sombra)">
    <!-- cuerpo -->
    <rect x="96" y="214" width="184" height="110" rx="50" fill="url(#rb-metal)"/>
    <circle cx="188" cy="246" r="9" fill="#191636"/>
    <circle cx="188" cy="246" r="4.5" fill="#b6e21f" filter="url(#rb-brillo)"/>
    <rect x="171" y="194" width="34" height="26" rx="7" fill="#c3c7da"/>

    <!-- cabeza -->
    <g id="rb-cabeza">
      <line x1="188" y1="62" x2="188" y2="36" stroke="#c3c7da" stroke-width="5" stroke-linecap="round"/>
      <circle id="rb-antena" cx="188" cy="30" r="9" fill="#b6e21f" filter="url(#rb-brillo)"/>
      <rect x="100" y="108" width="17" height="44" rx="7" fill="#a6c61a"/>
      <rect x="259" y="108" width="17" height="44" rx="7" fill="#a6c61a"/>
      <rect x="113" y="60" width="150" height="138" rx="42" fill="url(#rb-metal)"/>
      <text x="188" y="78" text-anchor="middle" font-family="Inter, sans-serif" font-weight="900" font-size="12" fill="#3e32d4" letter-spacing="1.5">USS</text>
      <rect x="128" y="84" width="120" height="94" rx="28" fill="url(#rb-visor)"/>
      <path d="M140 96 Q150 90 166 90" stroke="#ffffff" stroke-opacity=".18" stroke-width="5" stroke-linecap="round" fill="none"/>
      <g id="rb-ojos" filter="url(#rb-brillo)">
        <ellipse id="rb-ojo1" cx="164" cy="119" rx="12.5" ry="15" fill="#b6e21f"/>
        <ellipse id="rb-ojo2" cx="212" cy="119" rx="12.5" ry="15" fill="#b6e21f"/>
      </g>
      <path id="rb-sonrisa" d="M170 151 Q188 163 206 151" stroke="#b6e21f" stroke-width="5" stroke-linecap="round" fill="none" filter="url(#rb-brillo)"/>
      <rect id="rb-boca" x="166" y="146" width="44" height="6" rx="3" fill="#b6e21f" filter="url(#rb-brillo)"/>
    </g>
  </g>
</svg>`;

  const g = id => cont.querySelector('#' + id);
  const cabeza = g('rb-cabeza');
  const todo = g('rb-todo');
  const ojos = g('rb-ojos');
  const ojo1 = g('rb-ojo1');
  const ojo2 = g('rb-ojo2');
  const boca = g('rb-boca');
  const sonrisa = g('rb-sonrisa');
  const antena = g('rb-antena');

  return {
    tipo: 'robot',
    listo: Promise.resolve(),
    actualizar(t, nivel, hablando) {
      const parpado = parpadeo(t);
      const ry = Math.max(1.6, 15 * (1 - parpado));
      ojo1.setAttribute('ry', ry.toFixed(2));
      ojo2.setAttribute('ry', ry.toFixed(2));
      const mirar = Math.sin(t * 0.55) * 3 + Math.sin(t * 0.21 + 1) * 2;
      ojos.setAttribute('transform', `translate(${mirar.toFixed(2)} ${(Math.sin(t * 0.4) * 1.2).toFixed(2)})`);

      const abierto = hablando && nivel > 0.04;
      const h = 5 + nivel * 24;
      boca.setAttribute('height', h.toFixed(2));
      boca.setAttribute('y', (146 - nivel * 4).toFixed(2));
      boca.setAttribute('rx', Math.min(h / 2, 11).toFixed(2));
      boca.setAttribute('opacity', abierto ? '1' : '0');
      sonrisa.setAttribute('opacity', abierto ? '0' : '1');

      const giro = Math.sin(t * 1.1) * 2.2 + (hablando ? Math.sin(t * 6.3) * nivel * 2.2 : 0);
      const sube = Math.sin(t * 2.0) * 1.6 - nivel * 2.5;
      cabeza.setAttribute('transform', `translate(0 ${sube.toFixed(2)}) rotate(${giro.toFixed(2)} 188 198)`);
      todo.setAttribute('transform', `translate(12 ${(Math.sin(t * 1.0 + 0.5) * 1.2).toFixed(2)})`);
      antena.setAttribute('r', (8.5 + (hablando ? nivel * 3.5 : Math.sin(t * 3) * 0.8)).toFixed(2));
    },
  };
}

// parpadeo cada ~3.4 s con un desfase pseudoaleatorio fijo (0 = abierto, 1 = cerrado)
function parpadeo(t) {
  const periodo = 3.4;
  const k = Math.floor(t / periodo);
  const azar = Math.abs(Math.sin(k * 91.7 + 3.1) * 43758.5453) % 1;
  const inicio = k * periodo + 0.4 + azar * 1.8;
  const d = t - inicio;
  return d >= 0 && d < 0.18 ? Math.sin((d / 0.18) * Math.PI) : 0;
}

// parpadeo humano orgánico (con doble parpadeo ocasional cada 4 ciclos)
function parpadeoNatural(t) {
  const periodo = 3.3;
  const k = Math.floor(t / periodo);
  const azar = Math.abs(Math.sin(k * 73.1 + 1.9) * 43758.5453) % 1;
  const inicio = k * periodo + 0.45 + azar * 1.75;
  const d1 = t - inicio;
  if (d1 >= 0 && d1 < 0.17) return Math.sin((d1 / 0.17) * Math.PI);
  if (k % 4 === 2) {
    const d2 = t - (inicio + 0.28);
    if (d2 >= 0 && d2 < 0.15) return Math.sin((d2 / 0.15) * Math.PI);
  }
  return 0;
}
