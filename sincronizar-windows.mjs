// Deja clases-windows igual a clases-mac: el mismo motor, la misma web y los mismos textos.
// Uso (en la Mac donde se programa):  node sincronizar-windows.mjs          (muestra lo que cambiaría)
//                                     node sincronizar-windows.mjs --hacer  (lo copia)
//
// - motor/, web/ y marca/ se copian tal cual: el código ya funciona en Mac y Windows (process.platform).
// - Los textos con lanzadores (.command) se copian cambiando lo propio de cada sistema (REGLAS). Si una regla ya no
//   encuentra su texto, avisa: hay que revisarla en vez de copiar algo de Mac a Windows.
// - No toca: los lanzadores (.bat / .command), LEEME-WINDOWS.txt y LEEME-MAC.txt (pasos de instalación distintos),
//   clases/, salidas/, voces/, .env ni los permisos guardados.
// - Lo que sobre en Windows (borrado en Mac) va a clases-windows/papelera/, nunca se borra.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(fileURLToPath(import.meta.url));
const MAC = path.join(REPO, 'clases-mac');
const WIN = path.join(REPO, 'clases-windows');
const HACER = process.argv.includes('--hacer');

const CARPETAS = ['motor', 'web', 'marca'];
const IGNORAR = new Set(['.DS_Store', 'node_modules', '.taste-skill']); // .taste-skill: capturas de revisión de diseño
const IGUALES = ['package.json', 'package-lock.json', '.gitignore', 'CLAUDE.md', 'FICHA-CLASE.txt', 'TEXTO-PARA-CLONAR-VOZ.txt'];

// [de Mac, a Windows]: cada par debe aparecer en el texto de Mac
const REGLAS = {
  'LEEME-WEB.txt': [
    ['estudio, por ejemplo tu Mac o la PC de la oficina)', 'estudio, por ejemplo tu PC de la oficina)'],
    ['1. Haz primero los pasos 1 a 3 de LEEME-MAC.txt (instala Homebrew, Node.js, ffmpeg y prueba un video).',
      '1. Haz primero los pasos 1 a 3 de LEEME-WINDOWS.txt (instala Node.js, ffmpeg y prueba un video).'],
    ['2. Doble clic en INICIAR-WEB.command.', '2. Doble clic en INICIAR-WEB.bat.'],
    ['3. Si macOS pregunta si "node" puede aceptar conexiones entrantes, pulsa "Permitir".',
      '3. Si Windows pregunta por el Firewall: marca "Redes privadas" y pulsa "Permitir acceso".'],
    ['doble clic en INSTALAR-VOZ-LOCAL.command en la PC del estudio', 'doble clic en INSTALAR-VOZ-LOCAL.bat en la PC del estudio'],
  ],
  '.env.ejemplo': [
    ['# Piper: doble clic en INSTALAR-VOZ-LOCAL.command', '# Piper: doble clic en INSTALAR-VOZ-LOCAL.bat'],
    ["# Voz del sistema en Mac (opcional). Ver lista con:  say -v '?' | grep es_\n# VOZ_SISTEMA=Paulina",
      '# Velocidad de la voz de Windows (opcional), de -10 a 10:\n# VOZ_SISTEMA_VELOCIDAD=0'],
    ['abre CONECTAR-DRIVE.command una vez', 'abre CONECTAR-DRIVE.bat una vez'],
    ['# DRIVE_RUTA_LOCAL=/Users/tu-usuario/Library/CloudStorage/GoogleDrive-tu-correo@uss.edu.pe/Mi unidad/CINF GEX',
      '# DRIVE_RUTA_LOCAL=G:\\Mi unidad\\CINF GEX'],
  ],
};

const cambios = [];
const avisos = [];
const rel = f => path.relative(REPO, f);

function escribir(destino, contenido) {
  const antes = fs.existsSync(destino) ? fs.readFileSync(destino) : null;
  const nuevo = Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido, 'utf8');
  if (antes && antes.equals(nuevo)) return;
  cambios.push(`${antes ? 'cambia' : 'nuevo '}  ${rel(destino)}`);
  if (!HACER) return;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, nuevo);
}

function aPapelera(f) {
  cambios.push(`sobra   ${rel(f)}  → clases-windows/papelera/`);
  if (!HACER) return;
  const destino = path.join(WIN, 'papelera', `${new Date().toISOString().slice(0, 10)}-sincronizar`, path.relative(WIN, f));
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.renameSync(f, destino);
}

function espejo(origen, destino) {
  const nombres = new Set();
  for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
    if (IGNORAR.has(e.name)) continue;
    nombres.add(e.name);
    const o = path.join(origen, e.name);
    const d = path.join(destino, e.name);
    if (e.isDirectory()) espejo(o, d);
    else if (e.isFile()) escribir(d, fs.readFileSync(o));
  }
  if (!fs.existsSync(destino)) return;
  for (const e of fs.readdirSync(destino, { withFileTypes: true })) {
    if (IGNORAR.has(e.name) || nombres.has(e.name)) continue;
    aPapelera(path.join(destino, e.name));
  }
}

for (const c of CARPETAS) espejo(path.join(MAC, c), path.join(WIN, c));
for (const f of IGUALES) escribir(path.join(WIN, f), fs.readFileSync(path.join(MAC, f)));
for (const [f, reglas] of Object.entries(REGLAS)) {
  let texto = fs.readFileSync(path.join(MAC, f), 'utf8');
  for (const [de, a] of reglas) {
    if (!texto.includes(de)) { avisos.push(`${f}: ya no encuentro «${de.split('\n')[0].slice(0, 70)}…»; revisa esa regla`); continue; }
    texto = texto.split(de).join(a);
  }
  if (/\.command\b|LEEME-MAC|macOS|Homebrew/.test(texto)) avisos.push(`${f}: queda algo de Mac (.command, LEEME-MAC, macOS o Homebrew); agrega una regla`);
  escribir(path.join(WIN, f), texto);
}

console.log(cambios.length ? cambios.join('\n') : 'clases-windows ya está igual a clases-mac.');
if (avisos.length) console.log('\n[!] ' + avisos.join('\n[!] '));
if (!HACER && cambios.length) console.log(`\n${cambios.length} cambios. Para copiarlos: node sincronizar-windows.mjs --hacer`);
if (HACER && cambios.length) console.log(`\n[OK] ${cambios.length} cambios copiados a clases-windows.`);
