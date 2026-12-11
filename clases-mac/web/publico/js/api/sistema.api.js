import { api, subirBinario, pedirBlobAudio } from './http.js';

/**
 * Endpoints AJAX de sesión, estado del sistema, ajustes, voces, Drive y redes sociales.
 */
export async function comprobarEstado() {
  const r = await fetch('/api/estado');
  if (!r.ok) return null;
  return r.json();
}

export const obtenerEstado = ({ revisar = false } = {}) =>
  api(revisar ? '/api/estado?revisar=1' : '/api/estado');

export const iniciarSesion = clave =>
  api('/api/login', { method: 'POST', body: JSON.stringify({ clave }) });

export const cerrarSesionApi = () =>
  api('/api/salir', { method: 'POST' });

export const obtenerAjustes = () => api('/api/ajustes');

export const guardarAjustes = datos =>
  api('/api/ajustes', { method: 'POST', body: JSON.stringify(datos) });

// --- Voz Hugging Face
export const planVozClonada = slug =>
  api(`/api/voz-clonada/plan?clase=${encodeURIComponent(slug)}`);

export const tokenVozClonada = () => api('/api/voz-clonada/token');

export const eliminarReferenciaVoz = () =>
  api('/api/voz-clonada/referencia', { method: 'DELETE' });

export const subirReferenciaVoz = (blob, ext) =>
  subirBinario(`/api/voz-clonada/referencia?ext=${encodeURIComponent(ext)}`, blob);

export const probarVozClonada = ({ texto, voz }) =>
  pedirBlobAudio('/api/voz-clonada/probar', { texto, voz });

// --- VoiceStudio local
export const estadoVoiceStudio = () => api('/api/voicestudio/estado');
export const abrirVoiceStudio = () => api('/api/voicestudio/abrir', { method: 'POST' });
export const instalarMotorVoiceStudio = () => api('/api/voicestudio/instalar-motor', { method: 'POST' });
export const crearPerfilVoiceStudio = () => api('/api/voicestudio/perfil', { method: 'POST' });
export const listarVocesVoiceStudio = () => api('/api/voicestudio/voces');
export const usarVozVoiceStudio = id =>
  api('/api/voicestudio/usar', { method: 'POST', body: JSON.stringify({ id }) });
export const probarVozVoiceStudio = texto =>
  pedirBlobAudio('/api/voicestudio/probar', { texto });

// --- Catálogo y vista previa de voces
export const catalogoVoces = () => api('/api/voz/catalogo');
export const probarVoz = ({ proveedor, voz, texto }) =>
  pedirBlobAudio('/api/voz/probar', { proveedor, voz, texto });

// --- Google Drive
export const guardarClienteDrive = json =>
  api('/api/drive/cliente', { method: 'POST', body: JSON.stringify({ json }) });
export const conectarDrive = () => api('/api/drive/conectar', { method: 'POST' });

// --- Redes sociales y publicaciones
export const estadoRedes = () => api('/api/redes/estado');
export const conectarRed = red => api(`/api/redes/${red}/conectar`, { method: 'POST' });
export const buscarPaginasMeta = token =>
  api('/api/redes/meta/paginas', { method: 'POST', body: JSON.stringify({ token }) });
export const elegirPaginaMeta = id =>
  api('/api/redes/meta/pagina', { method: 'POST', body: JSON.stringify({ id }) });

export const listarPublicaciones = slug =>
  api(`/api/publicaciones?slug=${encodeURIComponent(slug)}`);
export const accionPublicacion = (id, acc, red) =>
  api(`/api/publicaciones/${id}/${acc}`, { method: 'POST', body: JSON.stringify({ red }) });
export const crearPublicacion = cuerpo =>
  api('/api/publicaciones', { method: 'POST', body: JSON.stringify(cuerpo) });
