// Abre el Chromium de Playwright para dibujar los videos y las láminas.
// Si Playwright no tiene su navegador descargado (pasa al actualizarlo), usa el Google Chrome
// o el Microsoft Edge instalados en la PC, sin descargar nada.
const FALTA = /Executable doesn't exist|playwright install/i;
let canal; // el que funcionó la primera vez (undefined = el de Playwright): las ventanas siguientes van directo

async function lanzarConRespaldo(fn) {
  const { chromium } = await import('playwright');
  if (canal) return fn(chromium, { channel: canal });
  try {
    return await fn(chromium, {});
  } catch (e) {
    if (!FALTA.test(String((e && e.message) || e))) throw e;
    for (const channel of ['chrome', 'msedge']) {
      try {
        const res = await fn(chromium, { channel });
        console.log(`[i] Playwright no tiene su navegador descargado: se usa ${channel === 'chrome' ? 'Google Chrome' : 'Microsoft Edge'}.`);
        canal = channel;
        return res;
      } catch { /* prueba el siguiente */ }
    }
    throw new Error('Falta el navegador que dibuja el video. Instala Google Chrome o vuelve a abrir INSTALAR-TODO.');
  }
}

export const abrirNavegador = (opciones = {}) => lanzarConRespaldo((chromium, extra) => chromium.launch({ ...opciones, ...extra }));
export const abrirPerfilNavegador = (dir, opciones = {}) => lanzarConRespaldo((chromium, extra) => chromium.launchPersistentContext(dir, { ...opciones, ...extra }));

// ¿Hay con qué dibujar el video? Lo revisa sin abrir nada (para el aviso de la web): primero el Chromium
// de Playwright y, si falta, Google Chrome o Microsoft Edge instalados. Devuelve 'playwright', 'chrome', 'msedge' o null.
export async function navegadorDisponible() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const os = await import('node:os');
  try {
    const { chromium } = await import('playwright');
    const exe = chromium.executablePath();
    if (exe && fs.existsSync(exe)) return 'playwright';
  } catch { /* sin Playwright: lo instala INSTALAR-TODO */ }
  const env = process.env;
  const casa = os.homedir();
  const dirs = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
  const rutas = process.platform === 'darwin'
    ? [['chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      ['chrome', path.join(casa, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')],
      ['msedge', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']]
    : process.platform === 'win32'
      ? [...dirs.map(d => ['chrome', path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')]),
        ...dirs.map(d => ['msedge', path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')])]
      : [['chrome', '/usr/bin/google-chrome'], ['chrome', '/usr/bin/google-chrome-stable'], ['msedge', '/usr/bin/microsoft-edge']];
  const hallado = rutas.find(([, r]) => fs.existsSync(r));
  return hallado ? hallado[0] : null;
}
