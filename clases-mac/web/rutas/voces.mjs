import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { estadoVS, crearPerfilVS, hablarVS, abrirVS, instalarMotorVS, vocesVS, audioVozVS } from '../../motor/voz-voicestudio.mjs';
import { sonidoWav } from '../../motor/efectos-sonido.mjs';
import { hayReferencia, rutaReferencia, guardarReferencia, sesionClonada, LIMITES as LIMITES_CLONADA, revisarToken, VOCES_SPACE, vozDeClase, planClonada, generoAvatar, buscarFfmpeg } from '../../motor/voz-clonada.mjs';
import { RAIZ, leerEnv, guardarEnv } from '../lib/env.mjs';
import { json, leerJson, enviarArchivo, texto } from '../lib/http.mjs';
import { dirClase } from '../lib/clases.mjs';

const SONIDOS = {};
const VOCES_AZURE_ES = [
  { id: 'es-PE-CamilaNeural', nombre: 'Camila · Perú (Mujer)', acento: 'Perú' },
  { id: 'es-PE-AlexNeural', nombre: 'Alex · Perú (Hombre)', acento: 'Perú' },
  { id: 'es-MX-DaliaNeural', nombre: 'Dalia · México (Mujer)', acento: 'México' },
  { id: 'es-MX-JorgeNeural', nombre: 'Jorge · México (Hombre)', acento: 'México' },
  { id: 'es-CO-SalomeNeural', nombre: 'Salomé · Colombia (Mujer)', acento: 'Colombia' },
  { id: 'es-CO-GonzaloNeural', nombre: 'Gonzalo · Colombia (Hombre)', acento: 'Colombia' },
  { id: 'es-AR-ElenaNeural', nombre: 'Elena · Argentina (Mujer)', acento: 'Argentina' },
  { id: 'es-ES-ElviraNeural', nombre: 'Elvira · España (Mujer)', acento: 'España' },
  { id: 'es-ES-AlvaroNeural', nombre: 'Álvaro · España (Hombre)', acento: 'España' },
];

function vocesPiperDisponibles() {
  const dir = path.join(RAIZ, 'voces');
  if (!fs.existsSync(dir)) return [];
  const nombres = {
    'es_MX-claude-high': 'Claude · Mujer (expresiva)',
    'es_MX-ald-medium': 'Ald · Hombre (clara)',
  };
  return fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.onnx'))
    .map(f => {
      const id = f.slice(0, -5);
      return { id, nombre: nombres[id] || id };
    });
}

function pythonPiper(env) {
  const cand = [
    env.PIPER_PYTHON,
    path.join(RAIZ, 'voces', 'venv', process.platform === 'win32' ? 'Scripts' : 'bin', process.platform === 'win32' ? 'python.exe' : 'python'),
    'python3',
    'python',
  ].filter(Boolean);
  for (const p of cand) {
    const r = spawnSync(p, ['-m', 'piper', '--help'], { encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return p;
  }
  return null;
}

export async function manejarRutasVoces(req, res, url, { actualizarEnv }) {
  const p = url.pathname;

  if (p === '/api/voz-clonada/referencia') {
    if (req.method === 'GET') return enviarArchivo(req, res, rutaReferencia(RAIZ));
    if (req.method === 'DELETE') { fs.rmSync(rutaReferencia(RAIZ), { force: true }); return json(res, 200, { ok: true }); }
    if (req.method === 'PUT') {
      const ext = String(url.searchParams.get('ext') || 'webm').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'webm';
      const tmp = path.join(RAIZ, 'voces', `referencia.subida.${ext}`);
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      const partes = [];
      let tam = 0;
      await new Promise((resolve, reject) => {
        req.on('data', d => { tam += d.length; if (tam > 60 << 20) { req.destroy(); reject(new Error('La grabación pesa más de 60 MB: sube solo 10 a 20 segundos')); } else partes.push(d); });
        req.on('end', resolve);
        req.on('error', reject);
      });
      fs.writeFileSync(tmp, Buffer.concat(partes));
      try {
        return json(res, 200, { ok: true, segundos: guardarReferencia(RAIZ, tmp, leerEnv()) });
      } catch (e) {
        return json(res, 400, { error: texto(e) });
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    }
  }
  if (p === '/api/voz-clonada/token' && req.method === 'GET') return json(res, 200, await revisarToken(leerEnv().HF_TOKEN));
  if (p === '/api/voz-clonada/plan' && req.method === 'GET') {
    const slug = String(url.searchParams.get('clase') || '');
    const f = path.join(dirClase(slug), 'clase.json');
    if (!/^[\w-]+$/.test(slug) || !fs.existsSync(f)) return json(res, 404, { error: 'No existe esa clase' });
    const clase = JSON.parse(fs.readFileSync(f, 'utf8'));
    const plan = planClonada(RAIZ, clase, path.join(dirClase(slug), 'salida', 'voz'), leerEnv());
    return json(res, 200, { ...plan, genero: generoAvatar(clase), nombreVoz: VOCES_SPACE[plan.voz] ? VOCES_SPACE[plan.voz].nombre : 'Tu voz clonada' });
  }
  if (p === '/api/voz-clonada/probar' && req.method === 'POST') {
    const datos = await leerJson(req);
    const frase = String(datos.texto || '').replace(/\s+/g, ' ').trim();
    const env = leerEnv();
    const voz = datos.voz in VOCES_SPACE || datos.voz === 'propia' ? datos.voz : vozDeClase({ ...env, VOZ_CLONADA_VOZ: datos.voz || env.VOZ_CLONADA_VOZ }, {});
    if (!frase) return json(res, 400, { error: 'Escribe una frase para probar' });
    if (frase.length > LIMITES_CLONADA.caracteres) return json(res, 400, { error: `El proveedor acepta como máximo ${LIMITES_CLONADA.caracteres} caracteres por pedido: tu frase tiene ${frase.length}` });
    if (voz === 'propia' && !hayReferencia(RAIZ)) return json(res, 400, { error: 'Primero sube o graba tu voz de referencia, o prueba una voz del Space' });
    let wav;
    try { wav = await (await sesionClonada(RAIZ, env, voz))(frase); } catch (e) { return json(res, 502, { error: texto(e) }); }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="voz-clonada-prueba.wav"' });
    return res.end(wav);
  }
  if (p === '/api/voicestudio/estado' && req.method === 'GET') return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  if (p === '/api/voicestudio/abrir' && req.method === 'POST') {
    try { await abrirVS(leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  }
  if (p === '/api/voicestudio/instalar-motor' && req.method === 'POST') {
    try { await instalarMotorVS(leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    return json(res, 200, await estadoVS(RAIZ, leerEnv()));
  }
  if (p === '/api/voicestudio/perfil' && req.method === 'POST') {
    let id;
    try { id = await crearPerfilVS(RAIZ, leerEnv()); } catch (e) { return json(res, 502, { error: texto(e) }); }
    guardarEnv({ VOICESTUDIO_PERFIL: id });
    actualizarEnv();
    return json(res, 200, { ok: true, perfil: id });
  }
  if (p === '/api/voicestudio/voces' && req.method === 'GET') {
    try { return json(res, 200, { voces: await vocesVS(leerEnv()), actual: leerEnv().VOICESTUDIO_PERFIL || '' }); }
    catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  const mVozVS = p.match(/^\/api\/voicestudio\/voces\/([\w-]+)\/audio$/);
  if (mVozVS && req.method === 'GET') {
    try {
      const a = await audioVozVS(leerEnv(), mVozVS[1]);
      res.writeHead(200, { 'Content-Type': a.tipo, 'Content-Length': a.datos.length, 'Cache-Control': 'no-store' });
      return res.end(a.datos);
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/voicestudio/usar' && req.method === 'POST') {
    const { id } = await leerJson(req);
    try {
      const v = (await vocesVS(leerEnv())).find(x => x.id === String(id || ''));
      if (!v) return json(res, 400, { error: 'Esa voz ya no está en VoiceStudio' });
      guardarEnv({ VOICESTUDIO_PERFIL: v.id });
      actualizarEnv();
      return json(res, 200, { ok: true, voz: v });
    } catch (e) { return json(res, 502, { error: texto(e) }); }
  }
  if (p === '/api/voicestudio/probar' && req.method === 'POST') {
    const frase = String((await leerJson(req)).texto || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!frase) return json(res, 400, { error: 'Escribe una frase para probar' });
    let wav;
    try { wav = await hablarVS(leerEnv(), frase); } catch (e) { return json(res, 502, { error: texto(e) }); }
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="mi-voz-prueba.wav"' });
    return res.end(wav);
  }
  if (p === '/api/voz/catalogo' && req.method === 'GET') {
    const env = leerEnv();
    return json(res, 200, {
      azure: VOCES_AZURE_ES,
      azureActual: env.AZURE_VOZ || 'es-PE-CamilaNeural',
      piper: vocesPiperDisponibles(),
      piperActual: env.PIPER_VOZ || 'es_MX-claude-high',
      hf: [
        ...Object.entries(VOCES_SPACE).map(([id, v]) => ({ id, nombre: v.nombre })),
        ...(hayReferencia(RAIZ) ? [{ id: 'propia', nombre: 'Tu voz clonada (referencia)' }] : []),
      ],
      hfActual: env.VOZ_CLONADA_VOZ || 'mujer',
    });
  }
  if (p === '/api/voz/probar' && req.method === 'POST') {
    const datos = await leerJson(req);
    const env = leerEnv();
    const prov = String(datos.proveedor || 'auto').toLowerCase();
    const frase = String(datos.texto || '').replace(/\s+/g, ' ').trim().slice(0, 320)
      || '¡Hola! Así suena mi voz para los videos de Centros Empresariales de la Universidad Señor de Sipán.';
    try {
      if (prov === 'azure') {
        const clave = env.AZURE_SPEECH_KEY;
        const region = String(env.AZURE_SPEECH_REGION || '').trim().toLowerCase();
        if (!clave || !region) return json(res, 400, { error: 'Falta configurar Azure en Ajustes' });
        const voz = String(datos.voz || env.AZURE_VOZ || 'es-PE-CamilaNeural').trim();
        const idioma = (/^[a-z]{2}-[A-Z]{2}/.exec(voz) || ['es-PE'])[0];
        const vel = env.AZURE_VOZ_VELOCIDAD || '0%';
        const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${idioma}"><voice name="${xml(voz)}"><prosody rate="${xml(vel)}">${xml(frase)}</prosody></voice></speak>`;
        const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
          method: 'POST',
          headers: { 'Ocp-Apim-Subscription-Key': clave, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-48khz-192kbitrate-mono-mp3', 'User-Agent': 'clases-video-uss' },
          body: ssml,
        });
        if (!r.ok) return json(res, 502, { error: `Azure respondió HTTP ${r.status}` });
        const buf = Buffer.from(await r.arrayBuffer());
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
        return res.end(buf);
      }
      if (prov === 'local') {
        const vozId = String(datos.voz || env.PIPER_VOZ || 'es_MX-claude-high').replace(/[^a-zA-Z0-9_-]/g, '');
        const modelo = path.join(RAIZ, 'voces', `${vozId}.onnx`);
        const py = pythonPiper(env);
        const ffmpeg = buscarFfmpeg(env);
        if (!py || !fs.existsSync(modelo)) return json(res, 400, { error: `No está instalada la voz Piper ${vozId}` });
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-prueba-'));
        try {
          const txtF = path.join(tmpDir, 't.txt');
          const rawWav = path.join(tmpDir, 'raw.wav');
          const fxWav = path.join(tmpDir, 'fx.wav');
          fs.writeFileSync(txtF, frase);
          const r = spawnSync(py, ['-m', 'piper', '-m', modelo, '--data-dir', path.join(RAIZ, 'voces'), '-f', rawWav, '--input-file', txtF, '--length-scale', '0.86', '--noise-scale', '0.7', '--noise-w-scale', '0.8', '--sentence-silence', '0.1'], { encoding: 'utf8', windowsHide: true });
          if (r.status !== 0 || !fs.existsSync(rawWav)) return json(res, 502, { error: `Piper falló: ${r.stderr || r.status}` });
          let salida = rawWav;
          if (ffmpeg) {
            const f = spawnSync(ffmpeg, ['-v', 'error', '-y', '-i', rawWav, '-af', 'asetrate=22050*1.06,aresample=22050,atempo=1/1.06,equalizer=f=3000:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=5:release=80', fxWav], { encoding: 'utf8', windowsHide: true });
            if (f.status === 0 && fs.existsSync(fxWav)) salida = fxWav;
          }
          const wav = fs.readFileSync(salida);
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store' });
          return res.end(wav);
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      }
      if (prov === 'clonada') {
        const voz = datos.voz in VOCES_SPACE || datos.voz === 'propia' ? datos.voz : vozDeClase(env, {});
        if (voz === 'propia' && !hayReferencia(RAIZ)) return json(res, 400, { error: 'Primero graba o sube tu voz de referencia en Ajustes' });
        const wav = await (await sesionClonada(RAIZ, env, voz))(frase);
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store' });
        return res.end(wav);
      }
      if (prov === 'voicestudio') {
        const wav = await hablarVS(env, frase);
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store' });
        return res.end(wav);
      }
      if (prov === 'elevenlabs') {
        const clave = env.ELEVENLABS_API_KEY;
        const voiceId = String(datos.voz || env.ELEVENLABS_VOICE_ID || '').trim();
        if (!clave || !voiceId) return json(res, 400, { error: 'Falta API key o Voice ID de ElevenLabs' });
        const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
          method: 'POST',
          headers: { 'xi-api-key': clave, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          body: JSON.stringify({ text: frase, model_id: env.ELEVENLABS_MODELO || 'eleven_multilingual_v2' }),
        });
        if (!r.ok) return json(res, 502, { error: `ElevenLabs respondió HTTP ${r.status}` });
        const buf = Buffer.from(await r.arrayBuffer());
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
        return res.end(buf);
      }
      if (prov === 'sistema') {
        if (process.platform !== 'darwin') return json(res, 400, { error: 'La vista previa del sistema solo está disponible en macOS' });
        const ffmpeg = buscarFfmpeg(env);
        if (!ffmpeg) return json(res, 400, { error: 'Falta ffmpeg' });
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-sys-'));
        try {
          const aiff = path.join(tmpDir, 's.aiff');
          const wavF = path.join(tmpDir, 's.wav');
          const r = spawnSync('say', ['-o', aiff, frase], { encoding: 'utf8' });
          if (r.status !== 0 || !fs.existsSync(aiff)) return json(res, 502, { error: 'No se pudo usar la voz del sistema' });
          spawnSync(ffmpeg, ['-v', 'error', '-y', '-i', aiff, '-ar', '22050', '-ac', '1', wavF], { encoding: 'utf8' });
          const wav = fs.readFileSync(wavF);
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store' });
          return res.end(wav);
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      }
      return json(res, 400, { error: 'Elige un proveedor concreto (Azure, Piper, Hugging Face, etc.) para escuchar la muestra' });
    } catch (e) {
      return json(res, 502, { error: texto(e) });
    }
  }
  const mSonido = p.match(/^\/api\/sonido\/(deslizar|zoom|barrido|empuje|destello|circulo|glitch|giro)$/);
  if (mSonido && req.method === 'GET') {
    const wav = SONIDOS[mSonido[1]] || (SONIDOS[mSonido[1]] = sonidoWav(mSonido[1]));
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(wav);
  }
  return false;
}
