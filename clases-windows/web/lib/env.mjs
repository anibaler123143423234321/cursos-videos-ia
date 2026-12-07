import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RAIZ = path.resolve(WEB, '..');
export const PUBLICO = path.join(WEB, 'publico');
export const CLASES = path.join(RAIZ, 'clases');
export const ENV_F = path.join(RAIZ, '.env');

export const AJUSTES = {
  ELEVENLABS_API_KEY: { secreto: true }, ELEVENLABS_VOICE_ID: {}, ANTHROPIC_API_KEY: { secreto: true }, CLAUDE_MODELO: {},
  IA_GRATIS_URL: {}, IA_GRATIS_KEY: { secreto: true }, IA_GRATIS_KEYS_RESPALDO: { secreto: true }, IA_GRATIS_MODELO: {}, VOZ: {}, VOZ_SISTEMA: {}, WEB_CLAVE: { secreto: true },
  IA_VISION_URL: {}, IA_VISION_KEY: { secreto: true }, IA_VISION_MODELO: {},
  AZURE_SPEECH_KEY: { secreto: true }, AZURE_SPEECH_REGION: {}, AZURE_VOZ: {},
  PIPER_VOZ: {}, VOZ_LOCAL_URL: {}, VOZ_LOCAL_VOZ: {},
  VOICESTUDIO_PERFIL: {}, VOICESTUDIO_MOTOR: {}, VOICESTUDIO_URL: {},
  HF_TOKEN: { secreto: true }, VOZ_CLONADA_VOZ: {}, VOZ_CLONADA_LIMITE: {}, VOZ_CLONADA_SPACE: {}, VOZ_CLONADA_EXPRESION: {},
  DRIVE_CARPETA_ID: {}, DRIVE_CARPETA: {}, DRIVE_RUTA_LOCAL: {},
  META_APP_ID: {}, META_APP_SECRET: { secreto: true }, META_VERSION: {}, TIKTOK_CLIENT_KEY: {}, TIKTOK_CLIENT_SECRET: { secreto: true },
  TIKTOK_PRIVACIDAD: {}, YOUTUBE_PRIVACIDAD: {},
  CLOUDFLARE_ACCOUNT_ID: {}, CLOUDFLARE_API_TOKEN: { secreto: true }, CLOUDFLARE_IMAGEN_MODELO: {},
  IA_IMAGEN_URL: {}, IA_IMAGEN_KEY: { secreto: true }, IA_IMAGEN_MODELO: {}, HF_IMAGEN_SPACE: {},
};

export const enmascarar = v => (v ? `${'•'.repeat(6)}${String(v).slice(-4)}` : '');

export function leerEnv() {
  const env = {};
  if (!fs.existsSync(ENV_F)) return env;
  for (const linea of fs.readFileSync(ENV_F, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !/^\s*#/.test(linea)) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

export function guardarEnv(cambios) {
  const lineas = fs.existsSync(ENV_F) ? fs.readFileSync(ENV_F, 'utf8').replace(/^﻿/, '').split(/\r?\n/) : [];
  const pendientes = { ...cambios };
  const nuevas = lineas.map(l => {
    const m = l.match(/^\s*([A-Za-z0-9_]+)\s*=/);
    if (m && !/^\s*#/.test(l) && m[1] in pendientes) {
      const v = pendientes[m[1]];
      delete pendientes[m[1]];
      return `${m[1]}=${v}`;
    }
    return l;
  });
  for (const [k, v] of Object.entries(pendientes)) nuevas.push(`${k}=${v}`);
  fs.writeFileSync(ENV_F, nuevas.join(os.EOL).replace(/(\r?\n)*$/, os.EOL));
}

export function inicializarConfigWeb() {
  const env = leerEnv();
  if (!env.WEB_CLAVE) {
    env.WEB_CLAVE = crypto.randomBytes(5).toString('hex');
    guardarEnv({ WEB_CLAVE: env.WEB_CLAVE });
    console.log(`[i] Se creo una clave para la web y se guardo en .env (WEB_CLAVE): ${env.WEB_CLAVE}`);
  }
  return { env, puerto: parseInt(process.env.WEB_PUERTO || env.WEB_PUERTO || '8080', 10) };
}
