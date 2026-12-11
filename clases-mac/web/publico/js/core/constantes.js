/**
 * Constantes de dominio compartidas en el estudio.
 */
export const NOMBRE_RED = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};

export const TIPOS = [
  ['', '— Sigue la diapositiva anterior —'],
  ['portada', 'Portada'],
  ['pregunta', 'Pregunta (fondo oscuro)'],
  ['idea', 'Idea clave'],
  ['definicion', 'Definición o logro'],
  ['temario', 'Temario'],
  ['lista', 'Lista'],
  ['pasos', 'Pasos en línea'],
  ['ruta', 'Clics en una app'],
  ['flujo', 'Flujo con flechas'],
  ['codigo', 'Código o texto modelo'],
  ['comparacion', 'Comparación'],
  ['tarjetas', 'Tarjetas'],
  ['dato', 'Dato grande'],
  ['cierre', 'Cierre y reto'],
  ['logo', 'Despedida con logo'],
  ['imagen', 'Lámina (imagen)'],
];

export const TRABAJOS = {
  voz: { nombre: 'Vista previa con voz', icono: 'volumen', desc: 'Escucha la clase en el navegador', dura: '≈ 1 min' },
  capturas: { nombre: 'Revisar diapositivas', icono: 'imagen', desc: 'Fotos de cada diapositiva', dura: '≈ 1 min' },
  borrador: { nombre: 'Borrador rápido', icono: 'ojo', desc: 'Video liviano para ver el ritmo', dura: '2–3 min' },
  video: { nombre: 'Video final', icono: 'pelicula', desc: 'MP4 en alta calidad, 1920 × 1080', dura: '5–8 min' },
  drive: { nombre: 'Subir a Google Drive', icono: 'subir', desc: 'Video y código a la carpeta compartida', dura: '≈ 1 min' },
  hyperframes: { nombre: 'Video animado', icono: 'pelicula', desc: 'Láminas animadas en MP4', dura: '≈ 1 min por minuto' },
};

export const VOCES = {
  auto: 'Automática',
  voicestudio: 'Tu voz (esta PC)',
  clonada: 'Voz Hugging Face',
  local: 'Voz local gratis',
  azure: 'Azure',
  elevenlabs: 'ElevenLabs',
  grabacion: 'Tu grabación',
  sistema: 'Del sistema',
};

export const ESTADO_TRABAJO = {
  'en-cola': 'En cola',
  trabajando: 'En curso',
  listo: 'Listo',
  error: 'Error',
};

export const OBJETIVO_PALABRAS = {
  '0:45': 108,
  '1:00': 144,
  '1:30': 216,
  '2:00': 270,
  '2:30': 345,
  '3:00': 420,
};

export const PALABRAS_POR_SEG = 2.4;
export const PAUSA_BLOQUE = 0.45;
export const INICIO_VOZ = 0.8;

export const PANELES = [
  ['plantillas', 'capas', 'Plantillas', 'Plantillas de diapositiva'],
  ['diseno', 'paleta', 'Diseño', 'Diseño de la clase'],
  ['guion', 'texto', 'Guion', 'Guion completo'],
  ['voz', 'mic', 'Voz', 'Voz y audio'],
  ['avatar', 'usuario', 'Avatar', 'Avatar y cámara'],
  ['imagenes', 'imagen', 'Medios', 'Imágenes y avatar animado'],
  ['agenda', 'lista', 'Agenda', 'Agenda y pronunciación'],
  ['datos', 'lapiz', 'Datos', 'Datos de la clase'],
];

export const PANEL_EXPORTAR = ['exportar', 'pelicula', 'Exportar', 'Exportar el video'];

export const APPS_URL_SUG = [
  [/\bgmail\b/i, 'https://mail.google.com'],
  [/\b(google )?drive\b/i, 'https://drive.google.com'],
  [/google docs|documentos de google/i, 'https://docs.google.com'],
  [/google sheets|hojas de c[aá]lculo/i, 'https://docs.google.com/spreadsheets'],
  [/google slides|presentaciones de google/i, 'https://docs.google.com/presentation'],
  [/google meet/i, 'https://meet.google.com'],
  [/google calendar|calendario de google/i, 'https://calendar.google.com'],
  [/\bgemini\b/i, 'https://gemini.google.com/app'],
  [/\bcanva\b/i, 'https://www.canva.com'],
];

export const AVATARES_CATALOGO = [
  { id: 'docente-anim-hombre', grupo: 'animado', nombre: 'Docente USS (Animado)', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Boca, ojos y polo USS', img: '' },
  { id: 'docente-anim-mujer', grupo: 'animado', nombre: 'Docente USS Mujer', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Boca, ojos y polo USS', img: '' },
  { id: 'robot', grupo: 'animado', nombre: 'SIPANCITOBOT', etq: 'SIPANCITOBOT', rol: 'Asistente docente IA', desc: 'Robot animado clásico', img: '' },
  { id: 'docente-hombre', grupo: 'foto', nombre: 'Foto · Docente USS', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Retrato con polo USS', img: '/marca/avatares/docente-hombre.jpg' },
  { id: 'docente-mujer', grupo: 'foto', nombre: 'Foto · Docente Mujer', etq: 'Docente USS', rol: 'Centro de Informática USS', desc: 'Retrato con logo USS', img: '/marca/avatares/docente-mujer.jpg' },
];
