// Sonidos de las transiciones (como los «whoosh» de CapCut), sintetizados aqui mismo: sin descargar archivos ni
// pagar licencias, y siempre iguales en cada render (ruido con semilla fija). 48 kHz mono, 16 bits.
// - pistaEfectos(): una pista del largo de la clase con un sonido en cada cambio de diapositiva.
// - sonidoWav(): un sonido suelto, para escucharlo en la web.
import fs from 'node:fs';

export const TASA = 48000;
const VOLUMEN = 0.2; // bajo la voz: se oye, pero no tapa lo que dice el docente

// ruido blanco con semilla (siempre el mismo)
function ruido(semilla) {
  let x = semilla >>> 0 || 1;
  return () => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return (x / 4294967295) * 2 - 1;
  };
}

// filtro pasa-banda (state variable) con la frecuencia central que cambia en el tiempo
function pasaBanda(muestras, frecuencia, q = 0.7) {
  let bajo = 0;
  let banda = 0;
  return muestras.map((v, i) => {
    const f = 2 * Math.sin(Math.PI * Math.min(0.45, frecuencia(i / TASA) / TASA));
    const alto = v - bajo - q * banda;
    banda += f * alto;
    bajo += f * banda;
    return banda;
  });
}

const curva = (a, b, x) => a + (b - a) * x;
const normalizar = (m, pico) => {
  const max = m.reduce((x, v) => Math.max(x, Math.abs(v)), 1e-9);
  return m.map(v => (v / max) * pico);
};

// Woosh: ruido que pasa de grave a agudo y vuelve, con el pico justo en el cambio de diapositiva.
// largo y antes en segundos; antes = cuanto suena antes del cambio.
function woosh({ largo = 0.8, antes = 0.45, desde = 350, hasta = 2600, semilla = 7, temblor = 0 } = {}) {
  const n = Math.round(largo * TASA);
  const r = ruido(semilla);
  const base = Array.from({ length: n }, () => r());
  const pico = antes / largo;
  const filtrado = pasaBanda(base, t => {
    const x = t / largo;
    return x < pico ? curva(desde, hasta, (x / pico) ** 1.6) : curva(hasta, desde * 1.4, ((x - pico) / (1 - pico)) ** 0.8);
  }, 0.55);
  const env = filtrado.map((v, i) => {
    const x = i / n;
    const e = x < pico ? (x / pico) ** 2.2 : (1 - (x - pico) / (1 - pico)) ** 1.8;
    const t = temblor ? 0.6 + 0.4 * Math.sin(2 * Math.PI * temblor * (i / TASA)) : 1;
    return v * e * t;
  });
  return { muestras: normalizar(env, VOLUMEN), antes };
}

// Destello: un brillo que sube y unas campanitas suaves al cambiar
function destello() {
  const largo = 1.1;
  const antes = 0.25;
  const n = Math.round(largo * TASA);
  const r = ruido(11);
  const brillo = pasaBanda(Array.from({ length: n }, () => r()), () => 5200, 0.4);
  const notas = [1568, 2093, 2637, 3136];
  const m = brillo.map((v, i) => {
    const t = i / TASA;
    const subida = t < antes ? (t / antes) ** 2 : Math.exp(-(t - antes) * 7);
    let campana = 0;
    if (t >= antes) notas.forEach((f, k) => { campana += Math.sin(2 * Math.PI * f * (t - antes)) * Math.exp(-(t - antes) * (4 + k * 1.5)) / (k + 1.5); });
    return v * subida * 0.5 + campana * 0.6;
  });
  return { muestras: normalizar(m, VOLUMEN * 0.8), antes };
}

// Glitch: chasquidos digitales entrecortados
function glitch() {
  const largo = 0.42;
  const antes = 0.2;
  const n = Math.round(largo * TASA);
  const r = ruido(23);
  const tramos = [[0, 0.05, 880], [0.07, 0.11, 1320], [0.13, 0.16, 660], [0.2, 0.26, 990], [0.29, 0.31, 1760], [0.34, 0.4, 740]];
  const m = Array.from({ length: n }, (_, i) => {
    const t = i / TASA;
    const tr = tramos.find(([a, b]) => t >= a && t < b);
    if (!tr) return 0;
    const cuadrada = Math.sign(Math.sin(2 * Math.PI * tr[2] * t));
    const triturado = Math.round(r() * 3) / 3;
    return cuadrada * 0.6 + triturado * 0.4;
  });
  return { muestras: normalizar(m, VOLUMEN * 0.7), antes };
}

// El sonido de cada transicion
export function sonidoDe(tipo) {
  switch (tipo) {
    case 'zoom': return woosh({ largo: 0.8, antes: 0.42, desde: 300, hasta: 3000, semilla: 5 });
    case 'empuje': return woosh({ largo: 0.7, antes: 0.3, desde: 500, hasta: 2400, semilla: 9 });
    case 'barrido': return woosh({ largo: 0.95, antes: 0.34, desde: 400, hasta: 3400, semilla: 13 });
    case 'circulo': return woosh({ largo: 0.85, antes: 0.2, desde: 250, hasta: 1800, semilla: 17 });
    case 'giro': return woosh({ largo: 0.9, antes: 0.42, desde: 300, hasta: 2200, semilla: 19, temblor: 14 });
    case 'destello': return destello();
    case 'glitch': return glitch();
    default: return woosh({ largo: 0.75, antes: 0.4, desde: 350, hasta: 2000, semilla: 3 });
  }
}

function wav(muestras) {
  const datos = Buffer.alloc(muestras.length * 2);
  muestras.forEach((v, i) => datos.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + datos.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(TASA, 24); h.writeUInt32LE(TASA * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(datos.length, 40);
  return Buffer.concat([h, datos]);
}

// Un sonido suelto en WAV (para «escuchar» en la web)
export function sonidoWav(tipo) {
  return wav(sonidoDe(tipo).muestras);
}

// Pista del largo de la clase con un sonido en cada momento [{ t, tipo }]. Devuelve la ruta escrita.
export function pistaEfectos(momentos, total, destino) {
  const pista = new Float32Array(Math.ceil((total + 1) * TASA));
  for (const { t, tipo } of momentos) {
    const { muestras, antes } = sonidoDe(tipo);
    const ini = Math.round((t - antes) * TASA);
    muestras.forEach((v, i) => {
      const k = ini + i;
      if (k >= 0 && k < pista.length) pista[k] += v;
    });
  }
  fs.writeFileSync(destino, wav(Array.from(pista)));
  return destino;
}
