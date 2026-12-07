import { $, $$, esc, mmss, cargarHtml } from '../core/dom.js';
import { ico, marcaIco } from '../core/iconos.js';
import { ctx, limitesClonada } from '../core/estado.js';
import { NOMBRE_RED } from '../core/constantes.js';
import { aviso } from '../core/ui.js';
import {
  obtenerEstado,
  obtenerAjustes,
  guardarAjustes,
  tokenVozClonada,
  eliminarReferenciaVoz,
  subirReferenciaVoz,
  probarVozClonada,
  estadoVoiceStudio,
  abrirVoiceStudio,
  instalarMotorVoiceStudio,
  crearPerfilVoiceStudio,
  listarVocesVoiceStudio,
  usarVozVoiceStudio,
  probarVozVoiceStudio,
  estadoRedes,
  conectarRed,
  buscarPaginasMeta,
  elegirPaginaMeta,
  guardarClienteDrive,
  conectarDrive,
} from '../api/sistema.api.js';
import { probarCloudflare } from '../api/imagenes.api.js';

/**
 * Vista de Ajustes, comparativas de voces/IA y modales de credenciales.
 */
export async function vistaAjustes({ onActualizarLateral } = {}) {
  ctx.editor = null;
  await cargarHtml('ajustes', ctx.app);
  const a = await obtenerAjustes();
  if (!$('#aj-badges')) return;

  const estado = ctx.estado;
  const dr = estado.drive;
  const rd = estado.redes || {};
  const nRedes = Object.keys(NOMBRE_RED).filter(r => rd[r] && rd[r].conectado).length;

  const campo = (k, nombre, ayuda = '', { secreto = false, mono = false, ph = '' } = {}) =>
    `<label for="aj-${k}">${nombre}</label>
    <input type="${secreto ? 'password' : 'text'}" id="aj-${k}" name="${k}" value="${secreto ? '' : esc(a[k])}" autocomplete="off" spellcheck="false" class="${mono || secreto ? 'mono' : ''}"
      placeholder="${esc(secreto ? (a[k] ? `${a[k]}  (guardada)` : 'Pega aquí tu clave') : ph)}">
    ${ayuda ? `<p class="ayuda" style="margin-top:6px">${ayuda}</p>` : ''}`;

  const pild = (ok, si = 'Configurado', no = 'Sin configurar') =>
    `<span class="pildora ${ok ? 'ok' : ''}"><i class="punto ${ok ? 'on' : ''}"></i>${ok ? si : no}</span>`;

  const recargar = async () => {
    ctx.estado = await obtenerEstado();
    await vistaAjustes({ onActualizarLateral });
    if (onActualizarLateral) onActualizarLateral('/ajustes');
  };

  $('#aj-badges').innerHTML = `
    <span class="ajustes-badge-pill ${estado.voz.clonada || estado.voz.elevenlabs || estado.voz.azure || estado.voz.local ? 'on' : ''}">
      ${ico('mic', 14)} Voz: ${estado.voz.clonada ? (estado.voz.clonadaVoz === 'propia' ? 'Clonada' : 'Hugging Face') : estado.voz.elevenlabs ? 'ElevenLabs' : estado.voz.azure ? 'Azure' : estado.voz.local ? 'Local' : 'Sistema'}
    </span>
    <span class="ajustes-badge-pill ${estado.ia.gratis || estado.ia.claude ? 'on' : ''}">
      ${ico('chispas', 14)} IA: ${estado.ia.vision ? 'Visión Activa' : 'Texto'}
    </span>
    <span class="ajustes-badge-pill ${dr.conectado ? 'on' : ''}">
      ${ico('subir', 14)} Drive: ${dr.conectado ? 'Conectado' : 'Sin conectar'}
    </span>`;

  const L0 = limitesClonada();
  $('#tbody-comp-voces').innerHTML = `
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('audio')}</span><div><b>Tu voz en esta PC</b><small style="display:block;color:var(--gris)">VoiceStudio · MOSS-TTS-Nano</small></div></div></td>
      <td><b>Tu propia voz</b> <span class="badge-tag local">Sin internet</span></td>
      <td>Gratis e ilimitada · rápida, en esta PC</td>
      <td>Clases completas con tu voz</td>
      <td>${pild(estado.voz.voicestudio, 'Voz lista', 'Sin elegir')}</td>
      <td><button type="button" class="boton chico" data-ajuste="voicestudio">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('audio')}</span><div><b>Voz Hugging Face</b><small style="display:block;color:var(--gris)">Chatterbox · español latino</small></div></div></td>
      <td><b>Natural</b> <span class="badge-tag rec">Gratis</span></td>
      <td>Gratis · máx. ${L0.caracteres} caracteres y ${L0.audioMaxSeg} s de audio por pedido · ${L0.cuotaDiaMin.sinCuenta} min de GPU al día sin cuenta, ${L0.cuotaDiaMin.tokenGratis} min con token gratis</td>
      <td>Videos cortos: hasta ${(estado.voz.cupoClonada || {}).limite || 6} bloques al día</td>
      <td>${pild(estado.voz.clonada, estado.voz.clonadaVoz === 'propia' ? 'Tu voz' : estado.voz.clonadaVoz === 'avatar' || !estado.voz.clonadaVoz ? 'Según el avatar' : ((estado.voz.vocesSpace || {})[estado.voz.clonadaVoz] || 'Lista'), 'Sin tu voz')}</td>
      <td><button type="button" class="boton chico" data-ajuste="clonada">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('elevenlabs')}</span><div><b>ElevenLabs</b><small style="display:block;color:var(--gris)">Voz humana clonada</small></div></div></td>
      <td><b>Voz realista</b> <span class="badge-tag pro">Humana</span></td>
      <td>Plan Free (George/Sarah) o Starter ($5/mes)</td>
      <td>Video final institucional de alta gama</td>
      <td>${pild(estado.voz.elevenlabs)}</td>
      <td><button type="button" class="boton chico" data-ajuste="elevenlabs">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('azure')}</span><div><b>Azure Speech</b><small style="display:block;color:var(--gris)">Microsoft Cognitive</small></div></div></td>
      <td><b>Muy natural</b> <span class="badge-tag rec">Acento Perú</span></td>
      <td>Gratis 500k car/mes (~240 clases)</td>
      <td>Producción académica diaria en Perú</td>
      <td>${pild(estado.voz.azure)}</td>
      <td><button type="button" class="boton chico" data-ajuste="azure">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('audio')}</span><div><b>Piper (Voz Local)</b><small style="display:block;color:var(--gris)">Motor local offline</small></div></div></td>
      <td>Sintética clara <span class="badge-tag local">Sin internet</span></td>
      <td>100% Gratis e ilimitada</td>
      <td>Borradores y trabajo sin conexión</td>
      <td>${pild(estado.voz.local, 'Instalada', 'Sin instalar')}</td>
      <td><button type="button" class="boton chico" data-ajuste="piper">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${ico('volumen', 16)}</span><div><b>Voz del Sistema</b><small style="display:block;color:var(--gris)">Voz nativa del equipo</small></div></div></td>
      <td>Robótica básica</td>
      <td>100% Gratis</td>
      <td>Pruebas de emergencia y respaldo</td>
      <td><span class="pildora ok"><i class="punto on"></i>Disponible</span></td>
      <td><button type="button" class="boton chico" data-ajuste="sistema">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>`;

  $('#tbody-comp-ia').innerHTML = `
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('gemini')}</span><div><b>Google Gemini</b><small style="display:block;color:var(--gris)">Flash / AI Studio</small></div></div></td>
      <td><b>Visión multimodal</b> <span class="badge-tag rec">Opción 1</span></td>
      <td>Gratis 1.500 clases/día (AI Studio)</td>
      <td>Lectura de láminas Nano Banana/PDF y efectos de cámara</td>
      <td>${pild(estado.ia.vision)}</td>
      <td><button type="button" class="boton chico" data-ajuste="gemini">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('groq')}</span><div><b>Groq (OpenAI / Qwen)</b><small style="display:block;color:var(--gris)">Inferencia rápida</small></div></div></td>
      <td>Redacción de guion en segundos</td>
      <td>100% Gratis con límites por minuto</td>
      <td>Clases rápidas en HTML animadas</td>
      <td>${pild(estado.ia.gratis)}</td>
      <td><button type="button" class="boton chico" data-ajuste="groq">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('claude')}</span><div><b>Anthropic Claude</b><small style="display:block;color:var(--gris)">Opus 5.5 / Sonnet</small></div></div></td>
      <td>Redacción docente estructurada</td>
      <td>Pago por uso (~$0.30 por clase)</td>
      <td>Syllabus complejos y clases magistrales</td>
      <td>${pild(estado.ia.claude)}</td>
      <td><button type="button" class="boton chico" data-ajuste="claude">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${marcaIco('ollama')}</span><div><b>Ollama (Local)</b><small style="display:block;color:var(--gris)">Modelos en la PC local</small></div></div></td>
      <td>100% privado y sin internet</td>
      <td>100% Gratis (consume CPU/GPU local)</td>
      <td>Trabajo confidencial desconectado</td>
      <td><span class="badge-tag local">Local</span></td>
      <td><button type="button" class="boton chico" data-ajuste="ollama">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>
    <tr>
      <td><div class="comp-serv"><span class="ico-wrap">${ico('imagen', 18)}</span><div><b>Imágenes gratis (Cloudflare FLUX.1)</b><small style="display:block;color:var(--gris)">Fotos reales + capturas web/PC</small></div></div></td>
      <td><b>Fotos reales 16:9</b> <span class="badge-tag rec">Gratis</span></td>
      <td>10,000 Neurons/día gratis (≈ 170 fotos)</td>
      <td>Portadas, escenas reales y capturas</td>
      <td>${pild(estado.imagenes && estado.imagenes.cloudflare, 'Cloudflare listo', 'Usa HF / Capturas')}</td>
      <td><button type="button" class="boton chico" data-ajuste="imagenes">${ico('ajustes', 13)} Ver detalles</button></td>
    </tr>`;

  $('#aj-cards-grid').innerHTML = `
    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('audio')}</span>
        <div>
          <h4>Voz predeterminada</h4>
          <p>Motor asignado automáticamente a las nuevas clases del estudio.</p>
          <div style="margin-top:8px"><span class="pildora ok"><i class="punto on"></i>Activa: <b class="mono" style="margin-left:4px">${esc(a.VOZ || 'auto')}</b></span></div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Configurable por clase</span>
        <button type="button" class="boton chico" data-ajuste="voz_defecto">${ico('ajustes', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('google-drive')}</span>
        <div>
          <h4>Google Drive USS</h4>
          <p>Sincronización y respaldo automático en la nube compartida de la universidad.</p>
          <div style="margin-top:8px">${pild(dr.conectado && dr.carpeta, 'Conectado a USS', dr.conectado ? 'Falta carpeta' : 'Sin conectar')}</div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">${dr.conectado ? 'Sincronización activa' : 'Requiere vincular'}</span>
        <button type="button" class="boton chico ${dr.conectado ? '' : 'prim'}" data-ajuste="drive">${ico('subir', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${marcaIco('youtube')}</span>
        <div>
          <h4>Redes sociales</h4>
          <p>Publica o programa tus clases en YouTube, Facebook, Instagram y TikTok.</p>
          <div class="redes-mini">
            ${Object.keys(NOMBRE_RED).map(r => `<span class="${rd[r] && rd[r].conectado ? '' : 'apagada'}" title="${NOMBRE_RED[r]}: ${rd[r] && rd[r].conectado ? 'conectado' : 'sin conectar'}">${marcaIco(r, NOMBRE_RED[r])}</span>`).join('')}
            ${pild(nRedes > 0, `${nRedes} de 4 conectadas`, 'Sin conectar')}
          </div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Se publica desde cada clase</span>
        <button type="button" class="boton chico ${nRedes ? '' : 'prim'}" data-ajuste="redes">${ico('subir', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${ico('imagen', 20)}</span>
        <div>
          <h4>Imágenes reales y capturas</h4>
          <p>Fotos gratis con Cloudflare FLUX.1, capturas web 1080p, escritorio y stock Wikimedia.</p>
          <div style="margin-top:8px">${pild(estado.imagenes && estado.imagenes.cloudflare, 'Cloudflare FLUX.1 listo', 'Capturas listas · falta Cloudflare')}</div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">≈ 170 fotos gratis/día</span>
        <button type="button" class="boton chico ${estado.imagenes && estado.imagenes.cloudflare ? '' : 'prim'}" data-ajuste="imagenes">${ico('ajustes', 13)} Ver detalles</button>
      </div>
    </div>

    <div class="ajuste-card-mini">
      <div class="ajuste-card-mini-top">
        <span class="ico-wrap">${ico('candado', 20)}</span>
        <div>
          <h4>Seguridad y clave</h4>
          <p>Control de acceso a la plataforma web para docentes y diseñadores del equipo.</p>
          <div style="margin-top:8px"><span class="pildora ok"><i class="punto on"></i>Protegido</span></div>
        </div>
      </div>
      <div class="ajuste-card-mini-footer">
        <span class="muted" style="font-size:12.5px">Mínimo 6 caracteres</span>
        <button type="button" class="boton chico" data-ajuste="seguridad">${ico('candado', 13)} Ver detalles</button>
      </div>
    </div>`;

  const btnVoces = $('#tab-comp-voces');
  const btnIA = $('#tab-comp-ia');
  const boxVoces = $('#box-comp-voces');
  const boxIA = $('#box-comp-ia');
  if (btnVoces && btnIA) {
    btnVoces.onclick = () => {
      btnVoces.classList.add('activo');
      btnIA.classList.remove('activo');
      boxVoces.style.display = '';
      boxIA.style.display = 'none';
    };
    btnIA.onclick = () => {
      btnIA.classList.add('activo');
      btnVoces.classList.remove('activo');
      boxIA.style.display = '';
      boxVoces.style.display = 'none';
    };
  }

  function abrirModalAjuste(id) {
    const d = document.createElement('dialog');
    d.className = 'modal modal-ajustes';

    let tituloModal = '';
    let descripcion = '';
    let cuerpoHtml = '';
    let onRender = () => {};
    const guiaLinks = (tituloGuia, pasos, enlaces = []) => `
      <div style="background:#f5f5f3;border:1px solid var(--linea, #e5e5e3);padding:11px 14px;border-radius:8px;font-size:13px;color:#232323;margin-bottom:12px;line-height:1.5">
        <div style="font-weight:600;margin-bottom:6px">${tituloGuia}</div>
        <ol style="margin:0 0 ${enlaces.length ? '10px' : '0'};padding-left:18px">${pasos.map(p => `<li style="margin:3px 0">${p}</li>`).join('')}</ol>
        ${enlaces.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${enlaces.map(([txt, url, prim]) => `<a class="boton chico${prim ? ' prim' : ''}" href="${url}" target="_blank" rel="noopener">${ico('flecha', 13)} ${txt}</a>`).join('')}</div>` : ''}
      </div>`;

    if (id === 'elevenlabs') {
      tituloModal = `${marcaIco('elevenlabs')} ElevenLabs · Voz humana neural`;
      descripcion =
        'Voz de máxima naturalidad y realismo. Puedes clonar tu propia voz o usar voces oficiales del catálogo. En el plan gratuito (Free), usa los Voice ID predeterminados: <b>JBFqnCBsd6RMkjVDRZzb</b> (George) o <b>EXAVITQu4vr4xnSDxMaL</b> (Sarah).';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo sacar tu API Key de ElevenLabs',
          [
            'Abre ElevenLabs e inicia sesión (cuenta Free o Starter).',
            'Ve a <b>Developers › API Keys</b> y pulsa <b>Create API Key</b> (activa el permiso <code>Text to Speech</code>).',
            'Copia la clave (empieza con <code>sk_</code>) y pégala abajo.',
          ],
          [['Ir a ElevenLabs API Keys', 'https://elevenlabs.io/app/settings/api-keys', true]],
        )}
        ${campo('ELEVENLABS_API_KEY', 'API Key de ElevenLabs', 'Permiso requerido: Text-to-Speech.', { secreto: true })}
        ${campo('ELEVENLABS_VOICE_ID', 'Voice ID por defecto', 'Recomendado para cuenta Free: JBFqnCBsd6RMkjVDRZzb (George). En Starter: tu voz clonada.', { mono: true, ph: 'JBFqnCBsd6RMkjVDRZzb' })}
      `;
    } else if (id === 'clonada') {
      const LEER =
        'Hola, soy docente del Centro de Informática de la Universidad Señor de Sipán. Esta grabación sirve para que el estudio aprenda mi voz. Hablo con calma, con el mismo tono de mis clases, y pronuncio bien cada palabra.';
      tituloModal = `${marcaIco('audio')} Voz gratis · Hugging Face`;
      descripcion =
        'Escribes el texto y el avatar habla con una voz natural de español latino. Usa Chatterbox, un modelo abierto (licencia MIT), en los servidores de Hugging Face: tu PC no hace el trabajo pesado. Empieza con una <b>voz del Space</b>; cuando grabes la tuya, eliges <b>Mi voz clonada</b>. Es gratis con una cuota diaria; si se acaba, la clase entera sale con la voz local.';
      const L = limitesClonada();
      const VS = estado.voz.vocesSpace || { mujer: 'Mujer · México', hombre: 'Hombre · latino' };
      const vozActual = estado.voz.clonadaVoz || 'avatar';
      const C = estado.voz.cupoClonada || { limite: L.bloquesDia || 6, usados: 0, quedan: L.bloquesDia || 6, vuelve: null };
      const hora = ms => {
        const dt = new Date(ms);
        const h = dt.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
        return dt.toDateString() === new Date().toDateString() ? h : `${h} de mañana`;
      };
      const caja = (tit, valor, detalle) => `<div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:10px 12px;background:#fff">
          <small style="display:block;color:var(--gris);font-size:12px">${tit}</small><b style="font-size:19px;letter-spacing:-.01em">${valor}</b>
          <small style="display:block;color:var(--gris);font-size:12px;margin-top:3px;line-height:1.35">${detalle}</small></div>`;
      const opVoz = (valor, icono, nombre, detalle) => `<label class="opcion"><input type="radio" name="VOZ_CLONADA_VOZ" value="${valor}" ${vozActual === valor ? 'checked' : ''}>
          <span class="modo-ico">${ico(icono, 16)}</span><span><b>${nombre}</b><small>${detalle}</small></span></label>`;
      cuerpoHtml = `
        <h4 style="margin:4px 0 8px">Límites del proveedor</h4>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 16px">
          ${caja('Texto por pedido', `${L.caracteres} caracteres`, 'Lo que pase se corta. El estudio parte cada bloque solo.')}
          ${caja('Audio por pedido', `${L.audioMaxSeg} s máximo`, `${L.caracteres} caracteres suelen ser unos 20 s de voz.`)}
          ${caja('Tu voz de referencia', `${L.referenciaMinSeg} a ${L.referenciaMaxSeg} s`, `Solo para tu voz clonada. El modelo usa los primeros ${L.referenciaUsaSeg} s.`)}
          ${caja('GPU gratis al día', `${L.cuotaDiaMin.sinCuenta} · ${L.cuotaDiaMin.tokenGratis} · ${L.cuotaDiaMin.pro} min`, `Sin cuenta · token gratis · PRO. Cada pedido reserva ${L.gpuPorPedidoSeg} s.`)}
        </div>
        <div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:10px 12px;margin:0 0 16px;background:${C.quedan ? '#f6fbef' : '#fdf3f2'}">
          <b>Hoy: ${C.usados} de ${C.limite} bloques usados · ${C.quedan ? `te quedan ${C.quedan}` : 'sin cupo'}</b>${C.vuelve ? ` <span class="ayuda">· vuelve hacia las ${hora(C.vuelve)}</span>` : ''}
          <p class="ayuda" style="margin:4px 0 0">Cuándo usarla: <b>videos cortos de hasta ${C.limite} bloques</b> (≈ 1 min), que terminan en un día. Para clases de 2 a 3 min usa la voz local gratis (Piper) o activa «Avanzar por partes» en la clase.</p>
        </div>
        <h4 style="margin:4px 0 6px">1 · Elige la voz</h4>
        <p class="ayuda" style="margin:0 0 8px">Se usa en todas las clases con esta voz. Si la cambias, la próxima vez que generes una clase se rehace entera con la nueva: nunca se mezclan dos voces.</p>
        <div class="opciones" id="voces-hf">
          ${opVoz('avatar', 'usuario', 'Según el avatar', 'Docente hombre: voz de hombre. Docente mujer, robot o foto: voz de mujer.')}
          ${opVoz('mujer', 'mic', VS.mujer, 'La que trae el Space. Lista para usar.')}
          ${opVoz('hombre', 'mic', VS.hombre, 'La otra voz del Space. Lista para usar.')}
          ${opVoz('propia', 'ondas', 'Mi voz clonada', estado.voz.clonadaPropia ? 'Con tu grabación de referencia.' : 'Primero graba tu voz (paso 3).')}
        </div>
        <h4 style="margin:18px 0 6px">2 · Probar</h4>
        <textarea id="prueba-texto" rows="3" maxlength="${L.caracteres}" style="width:100%">Hola, soy docente del Centro de Informática de la USS. En esta clase vas a aprender a compartir archivos en Google Drive, paso a paso.</textarea>
        <div class="acciones" style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <button type="button" class="boton chico" id="b-probar">${ico('ondas', 14)} Probar esta voz</button>
          <span class="ayuda mono" id="prueba-cuenta"></span>
          <span class="ayuda" id="prueba-estado"></span>
        </div>
        <div id="prueba-res" style="margin-top:8px"></div>
        <details class="plegable" style="margin-top:14px" ${estado.voz.clonadaPropia ? 'open' : ''}>
          <summary>${ico('mic')} 3 · Mi voz clonada <span class="muted">· para después</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            <p class="ayuda" style="margin:0 0 8px">De 10 a ${L.referenciaMaxSeg} segundos hablando (se graba hasta ${L.referenciaMaxSeg} s), en un lugar silencioso y con el micrófono a un palmo. Puedes leer esto. <b>Clona solo tu voz o la de alguien que te dio permiso.</b></p>
            <p style="margin:0 0 10px;padding:10px 14px;border-left:3px solid var(--lima, #9bd21c);background:#f8f8f7;border-radius:6px;font-size:14px;line-height:1.5">${LEER}</p>
            <div id="ref-estado" style="margin-bottom:10px"></div>
            <div class="acciones" style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="boton chico prim" id="b-ref-grabar">${ico('mic', 14)} Grabar con el micrófono</button>
              <label class="boton chico" style="cursor:pointer">${ico('subir', 14)} Subir un audio<input type="file" id="ref-archivo" accept="audio/*,video/*" hidden></label>
            </div>
          </div>
        </details>
        <details class="plegable" style="margin-top:10px">
          <summary>${ico('ajustes')} 4 · Opciones avanzadas <span class="muted">· opcional</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            ${guiaLinks(
              'Cómo crear tu token gratis de Hugging Face',
              [
                'Inicia sesión en Hugging Face y entra al enlace de abajo.',
                'Elige tipo <b>Read</b>, pon un nombre cualquiera y pulsa <b>Create token</b>.',
                'Pulsa <b>Copy</b> (empieza con <code>hf_</code>) y pégalo abajo.',
              ],
              [['Crear Token en Hugging Face', 'https://huggingface.co/settings/tokens/new?tokenType=read', true]],
            )}
            ${campo('HF_TOKEN', 'Token de Hugging Face', 'Opcional y gratis: aumenta tu cuota diaria de GPU (empieza con hf_).', { secreto: true })}
            <p class="ayuda" id="token-estado" style="margin:-2px 0 10px"></p>
            ${campo('VOZ_CLONADA_SPACE', 'Space de Hugging Face', 'Vacío = ResembleAI/Chatterbox-Multilingual-TTS-es-mx-latam (español latino).', { mono: true, ph: 'ResembleAI/Chatterbox-Multilingual-TTS-es-mx-latam' })}
            ${campo('VOZ_CLONADA_EXPRESION', 'Expresividad', '0,5 = natural. Más alto, más emoción (hasta 2).', { mono: true, ph: '0.5' })}
            ${campo('VOZ_CLONADA_LIMITE', 'Bloques de Hugging Face por día', `Vacío = ${L.bloquesDia || 6} (medido con token gratis). Con PRO puedes subirlo.`, { mono: true, ph: String(L.bloquesDia || 6) })}
          </div>
        </details>
      `;
      onRender = () => {
        let cambio = false;
        d.addEventListener('close', () => {
          if (cambio) recargar();
        });
        const radioPropia = $('#voces-hf input[value="propia"]', d);
        const vozMarcada = () => ($('#voces-hf input:checked', d) || {}).value || 'avatar';
        const pintarPropia = () => {
          radioPropia.disabled = !estado.voz.clonadaPropia;
          radioPropia.closest('.opcion').style.opacity = estado.voz.clonadaPropia ? '' : '.55';
          $('small', radioPropia.closest('.opcion')).textContent = estado.voz.clonadaPropia ? 'Con tu grabación de referencia.' : 'Primero graba tu voz (paso 3).';
        };
        $('#voces-hf', d).onchange = async () => {
          const v = vozMarcada();
          try {
            await guardarAjustes({ VOZ_CLONADA_VOZ: v });
            estado.voz.clonadaVoz = v;
            estado.voz.clonada = v !== 'propia' || estado.voz.clonadaPropia;
            cambio = true;
            aviso(`Voz elegida: ${v === 'propia' ? 'tu voz clonada' : v === 'avatar' ? 'según el avatar' : VS[v]}`);
          } catch (err) {
            aviso(err.message, true);
          }
        };
        const pintarRef = () => {
          pintarPropia();
          $('#ref-estado', d).innerHTML = estado.voz.clonadaPropia
            ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls preload="metadata" id="ref-audio" src="/api/voz-clonada/referencia?t=${Date.now()}" style="height:36px"></audio>
                <button type="button" class="boton chico" id="b-ref-quitar">${ico('basura', 14)} Quitar</button><span class="ayuda" id="ref-dur"></span></div>`
            : `<p class="ayuda" style="margin:0">${pild(false, '', 'Todavía no grabaste tu voz')}</p>`;
          const au = $('#ref-audio', d);
          if (au) {
            au.onloadedmetadata = () => {
              const seg = au.duration;
              if (!Number.isFinite(seg)) return;
              $('#ref-dur', d).textContent = `Dura ${seg.toFixed(1).replace('.', ',')} s · el modelo usa los primeros ${Math.min(L.referenciaUsaSeg, Math.floor(seg))} s`;
            };
          }
          const q = $('#b-ref-quitar', d);
          if (q) {
            q.onclick = async () => {
              if (!confirm('¿Quitar tu voz de referencia? Las clases ya generadas no cambian.')) return;
              await eliminarReferenciaVoz();
              estado.voz.clonadaPropia = false;
              cambio = true;
              if (vozMarcada() === 'propia') {
                $('#voces-hf input[value="avatar"]', d).checked = true;
                $('#voces-hf', d).onchange();
              }
              pintarRef();
            };
          }
        };
        const subirRef = async (blob, ext) => {
          aviso('Guardando tu voz…');
          try {
            const j = await subirReferenciaVoz(blob, ext);
            estado.voz.clonadaPropia = true;
            cambio = true;
            pintarRef();
            aviso(`Voz de referencia guardada (${String(j.segundos).replace('.', ',')} s). Elige «Mi voz clonada» y pruébala.`);
          } catch (err) {
            aviso(err.message, true);
          }
        };
        pintarRef();
        tokenVozClonada()
          .then(t => {
            const el = $('#token-estado', d);
            if (!el) return;
            el.innerHTML = t.ok
              ? `${pild(true, `Token válido · cuenta ${esc(t.usuario)}${t.pro ? ' (PRO: 40 min al día)' : ` (gratis: ${L.cuotaDiaMin.tokenGratis} min al día)`}`)}`
              : t.error === 'sin token'
                ? `Sin token: ${L.cuotaDiaMin.sinCuenta} min de GPU al día por tu IP.`
                : `<span style="color:var(--peligro, #c0392b)">Token guardado con problema: ${esc(t.error)}.</span>`;
          })
          .catch(() => {});
        $('#ref-archivo', d).onchange = e => {
          const f = e.target.files[0];
          if (f) subirRef(f, (f.name.split('.').pop() || 'm4a').toLowerCase());
        };
        const bGrabar = $('#b-ref-grabar', d);
        let rec = null;
        bGrabar.onclick = async () => {
          if (rec && rec.state === 'recording') return rec.stop();
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
            return aviso('Desde esta dirección el navegador no deja usar el micrófono. Entra desde la PC del estudio (http://localhost:8080) o sube un audio grabado con el celular.', true);
          }
          let flujo;
          try {
            flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
          } catch {
            return aviso('No hay permiso para usar el micrófono', true);
          }
          const partes = [];
          rec = new MediaRecorder(flujo);
          let seg = 0;
          const reloj = setInterval(() => {
            seg++;
            bGrabar.innerHTML = `${ico('x', 14)} Detener · ${seg} / ${L.referenciaMaxSeg} s`;
          }, 1000);
          const tope = setTimeout(() => {
            if (rec.state === 'recording') rec.stop();
          }, L.referenciaMaxSeg * 1000 + 500);
          rec.ondataavailable = e => {
            if (e.data.size) partes.push(e.data);
          };
          rec.onstop = () => {
            clearInterval(reloj);
            clearTimeout(tope);
            flujo.getTracks().forEach(t => t.stop());
            bGrabar.innerHTML = `${ico('mic', 14)} Grabar otra vez`;
            const tipo = rec.mimeType || 'audio/webm';
            subirRef(new Blob(partes, { type: tipo }), /mp4/.test(tipo) ? 'mp4' : /ogg/.test(tipo) ? 'ogg' : 'webm');
          };
          rec.start();
          bGrabar.innerHTML = `${ico('x', 14)} Detener · 0 / ${L.referenciaMaxSeg} s`;
          aviso(`Grabando: lee el texto con calma. Se detiene sola a los ${L.referenciaMaxSeg} s.`);
        };
        const cuenta = () => {
          const n = $('#prueba-texto', d).value.length;
          const c = $('#prueba-cuenta', d);
          c.textContent = `${n} / ${L.caracteres} caracteres`;
          c.style.color = n >= L.caracteres ? 'var(--peligro, #c0392b)' : '';
        };
        $('#prueba-texto', d).oninput = cuenta;
        cuenta();
        const bProbar = $('#b-probar', d);
        bProbar.onclick = async () => {
          const frase = $('#prueba-texto', d).value.trim();
          const voz = vozMarcada();
          if (!frase) return aviso('Escribe una frase para probar', true);
          if (voz === 'propia' && !estado.voz.clonadaPropia) return aviso('Primero graba o sube tu voz en el paso 3', true);
          bProbar.disabled = true;
          $('#prueba-estado', d).textContent = 'Generando en Hugging Face… (10 a 40 s)';
          try {
            const u = URL.createObjectURL(await probarVozClonada({ texto: frase, voz }));
            $('#prueba-res', d).innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls autoplay src="${u}" style="height:36px"></audio>
              <a class="boton chico" href="${u}" download="voz-hugging-face-${voz}.wav">${ico('descargar', 14)} Descargar</a></div>`;
            $('#prueba-estado', d).textContent = '';
          } catch (err) {
            $('#prueba-estado', d).textContent = '';
            aviso(err.message, true);
          } finally {
            bProbar.disabled = false;
          }
        };
      };
    } else if (id === 'voicestudio') {
      tituloModal = `${marcaIco('audio')} Tu voz en esta PC · VoiceStudio`;
      descripcion =
        'Tu voz clonada, generada en esta PC con <b>VoiceStudio</b> (app gratis y de código abierto) y el modelo <b>MOSS-TTS-Nano</b> (licencia Apache-2.0: sirve para la USS). Sin internet, sin cuota diaria y sin pagar. El estudio abre la app solo cuando la necesita. <b>Clona solo tu voz o la de alguien que te dio permiso.</b>';
      cuerpoHtml = `
        <div id="vs-estado" style="margin:0 0 16px"><span class="ayuda"><span class="anillo-carga"></span> Revisando VoiceStudio…</span></div>
        <h4 style="margin:4px 0 6px">Voz que se clona</h4>
        <p class="ayuda" style="margin:0 0 8px">La voz de VoiceStudio que usan tus clases. Cuando crees la tuya, aparece aquí como «Mi voz (Estudio USS)».</p>
        <div id="vs-voces" style="margin:0 0 16px"><span class="ayuda"><span class="anillo-carga"></span> Cargando las voces…</span></div>
        <h4 style="margin:4px 0 6px">Probar la voz elegida</h4>
        <textarea id="vs-texto" rows="3" style="width:100%;box-sizing:border-box">Hola, soy docente del Centro de Informática de la USS. En esta clase vas a aprender, paso a paso, a usar la inteligencia artificial con criterio.</textarea>
        <div class="acciones" style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><button type="button" class="boton chico" id="vs-probar">${ico('ondas', 14)} Probar mi voz</button><span class="ayuda" id="vs-probar-estado"></span></div>
        <p class="ayuda" style="margin:6px 0 0">La primera prueba después de abrir VoiceStudio tarda un poco más (carga el modelo en memoria). Las siguientes salen en casi lo mismo que dura la frase. No cierres la app mientras genera.</p>
        <div id="vs-res" style="margin-top:8px"></div>
        <details class="plegable" style="margin-top:14px">
          <summary>${ico('ajustes')} Opciones avanzadas <span class="muted">· opcional</span>${ico('abajo')}</summary>
          <div style="padding-top:8px">
            ${campo('VOICESTUDIO_MOTOR', 'Motor de VoiceStudio', 'Vacío = moss-tts-nano (Apache-2.0, rápido, Mac y Windows). No uses omnivoice para la USS: su modelo prohíbe el uso comercial.', { mono: true, ph: 'moss-tts-nano' })}
            ${campo('VOICESTUDIO_URL', 'Dirección de VoiceStudio', 'Vacío = http://127.0.0.1:3900 (la app en esta PC).', { mono: true, ph: 'http://127.0.0.1:3900' })}
          </div>
        </details>
      `;
      onRender = () => {
        let cambio = false;
        let vivo = true;
        d.addEventListener('close', () => {
          vivo = false;
          if (cambio) recargar();
        });
        const caja = $('#vs-estado', d);
        const fila = (ok, txt, extra = '') =>
          `<li style="display:flex;gap:8px;align-items:center;margin:5px 0;flex-wrap:wrap">${ok ? ico('check', 15) : ico('alerta', 15)}<span style="flex:1 1 220px;min-width:0">${txt}</span>${extra}</li>`;
        const pintarGuia = s => {
          const mac = s.sistema === 'darwin';
          const win = s.sistema === 'win32';
          const archivo = mac
            ? s.arquitectura === 'arm64'
              ? 'VoiceStudio-…-mac-arm64.dmg'
              : 'VoiceStudio-…-mac-x64.dmg'
            : win
              ? 'VoiceStudio-…-win-x64.exe'
              : 'el archivo para tu sistema';
          const paso = (n, t) =>
            `<li style="display:flex;gap:10px;margin:0 0 10px"><b style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--lima, #9bd21c);color:#111;display:grid;place-items:center;font-size:12px">${n}</b><span style="line-height:1.5">${t}</span></li>`;
          caja.innerHTML = `<div style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:12px 14px;background:#fdf9ef">
              <p style="margin:0 0 4px;display:flex;gap:6px;align-items:center">${ico('alerta', 15)}<b>VoiceStudio no está instalada en esta PC</b></p>
              <p class="ayuda" style="margin:0 0 12px">Es gratis y la instalas una sola vez. Sigue estos pasos y vuelve aquí.</p>
              ${mac && s.arquitectura !== 'arm64' ? '<p class="ayuda" style="margin:0 0 12px"><b>Ojo:</b> esta Mac tiene chip Intel. VoiceStudio abre, pero no genera la voz bien aquí: usa mejor la voz local gratis (Piper).</p>' : ''}
              ${win ? '<p class="ayuda" style="margin:0 0 12px"><b>Ojo:</b> con tarjeta NVIDIA va rápido; sin ella funciona, pero lento. Para clases largas, la voz local gratis (Piper) es más rápida.</p>' : ''}
              <ol style="list-style:none;padding:0;margin:0">
                ${paso(1, `Descárgala de su página oficial: <a href="${esc(s.descargas)}" target="_blank" rel="noopener">github.com/debpalash/VoiceStudio › Releases</a>. Elige la versión <b>0.5.9 o más nueva</b>, aunque diga «beta» (la 0.5.8 falla con el motor rápido MOSS-TTS-Nano), y el archivo <code>${archivo}</code>${mac ? ' (pide macOS 13.3 o más nuevo)' : ''}.`)}
                ${paso(2, mac ? 'Abre el .dmg y arrastra <b>VoiceStudio</b> a la carpeta Aplicaciones.' : 'Ejecuta el instalador. No está firmado, así que Windows puede decir «Windows protegió su PC». Si lo bajaste de la página oficial y confías en él, pulsa «Más información» y luego «Ejecutar de todas formas»: esa decisión es tuya.')}
                ${paso(3, 'Abre VoiceStudio. La pregunta de estadísticas es tuya (puedes decir «No, gracias»). Luego pulsa <b>«Instalar entorno local»</b>: baja Python y bibliotecas de IA (varios GB; necesita 5 GB libres) y tarda unos minutos.')}
                ${paso(4, 'Vuelve aquí y pulsa <b>«Revisar otra vez»</b>. Después pulsa <b>«Instalar el motor moss-tts-nano»</b> (0,4 GB, licencia Apache-2.0).')}
                ${paso(5, 'Graba tu voz (10 a 20 s) y pulsa <b>«Crear mi voz en VoiceStudio»</b>. Desde ahí, en cada clase eliges «Tu voz (en esta PC)».')}
              </ol>
              <div class="acciones" style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">
                <a class="boton chico prim" href="${esc(s.descargas)}" target="_blank" rel="noopener">${ico('descargar', 14)} Ir a la descarga</a>
                <button type="button" class="boton chico" id="vs-revisar">Revisar otra vez</button>
              </div>
            </div>`;
          $('#vs-revisar', d).onclick = () => {
            caja.innerHTML = '<span class="ayuda"><span class="anillo-carga"></span> Revisando VoiceStudio…</span>';
            pintar();
          };
        };
        const pintar = async () => {
          let s;
          try {
            s = await estadoVoiceStudio();
          } catch (err) {
            caja.innerHTML = `<p class="ayuda">${esc(err.message)}</p>`;
            return;
          }
          if (!vivo) return;
          if (!s.instalada) return pintarGuia(s);
          const motorOk = s.abierta && s.motorListo && s.modeloListo;
          const todo = motorOk && s.referencia && s.perfilExiste;
          const dl = s.descarga;
          const textoMotor =
            s.motorListo && s.modeloListo
              ? `Motor ${esc(s.motorNombre || s.motor)} listo${s.dispositivo === 'mps' ? ' · usa la GPU del Mac' : ''}`
              : dl
                ? `Bajando el modelo ${esc(s.motor)}: ${dl.gb} de ${dl.de} GB${dl.faltaSeg ? ` · faltan unos ${Math.max(1, Math.round(dl.faltaSeg / 60))} min` : ''}`
                : `Falta instalar el motor ${esc(s.motor)}${s.modeloGb ? ` (${s.modeloGb} GB)` : ''} en VoiceStudio`;
          caja.innerHTML = `<ul style="list-style:none;padding:10px 14px;margin:0;border:1px solid var(--linea, #e5e5e3);border-radius:8px;background:${todo ? '#f6fbef' : '#fff'}">
              ${fila(s.abierta, s.abierta ? `VoiceStudio abierta${s.version ? ` (versión ${esc(s.version)})` : ''}` : s.iniciando ? 'VoiceStudio está arrancando…' : 'VoiceStudio está cerrada', s.abierta ? '' : '<button type="button" class="boton chico" id="vs-abrir">Abrir VoiceStudio</button>')}
              ${s.abierta ? fila(s.motorListo && s.modeloListo, textoMotor, s.motorListo && s.modeloListo || dl ? '' : `<button type="button" class="boton chico" id="vs-motor">Instalar el motor ${esc(s.motor)}${s.modeloGb ? ` (${s.modeloGb} GB)` : ''}</button>`) : ''}
              ${fila(s.referencia, s.referencia ? 'Tu grabación está lista (la misma de Voz Hugging Face › Mi voz clonada)' : 'Falta tu grabación: 10 a 20 s de tu voz', s.referencia ? '' : '<button type="button" class="boton chico" id="vs-grabar">Grabar mi voz</button>')}
              ${fila(s.perfilExiste, !s.perfilExiste ? 'Aún no eliges la voz que se clona (abajo)' : s.perfilPropio ? 'Voz en uso: tu voz. Elígela en cada clase con «Tu voz (en esta PC)»' : `Voz en uso: ${esc(s.perfilNombre)}${s.perfilDemo ? ' (la de prueba de VoiceStudio)' : ''}. Cuando grabes la tuya, créala abajo`)}
            </ul>
            <div class="acciones" style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap">
              <button type="button" class="boton chico ${s.perfilExiste ? '' : 'prim'}" id="vs-crear" ${motorOk && s.referencia ? '' : 'disabled'}>${ico('mic', 14)} ${s.perfilPropio ? 'Actualizar mi voz con mi grabación' : 'Crear mi voz en VoiceStudio'}</button>
              <span class="ayuda" id="vs-crear-estado"></span>
            </div>`;
          const bAbrir = $('#vs-abrir', d);
          if (bAbrir) {
            bAbrir.onclick = async () => {
              bAbrir.disabled = true;
              bAbrir.innerHTML = '<span class="anillo-carga"></span> Abriendo… (hasta 1 min)';
              try {
                await abrirVoiceStudio();
              } catch (err) {
                aviso(err.message, true);
              }
              pintar();
            };
          }
          const bMotor = $('#vs-motor', d);
          if (bMotor) {
            bMotor.onclick = async () => {
              bMotor.disabled = true;
              bMotor.innerHTML = '<span class="anillo-carga"></span> Empezando la descarga…';
              try {
                await instalarMotorVoiceStudio();
              } catch (err) {
                aviso(err.message, true);
              }
              pintar();
            };
          }
          const bGrabar = $('#vs-grabar', d);
          if (bGrabar) {
            bGrabar.onclick = () => {
              d.close();
              abrirModalAjuste('clonada');
            };
          }
          const bCrear = $('#vs-crear', d);
          bCrear.onclick = async () => {
            bCrear.disabled = true;
            $('#vs-crear-estado', d).innerHTML = '<span class="anillo-carga"></span> Creando tu voz en VoiceStudio…';
            try {
              await crearPerfilVoiceStudio();
              estado.voz.voicestudio = true;
              cambio = true;
              aviso('Tu voz quedó creada en VoiceStudio');
            } catch (err) {
              aviso(err.message, true);
            }
            pintar();
            pintarVoces();
          };
          if (vivo && (dl || s.iniciando)) setTimeout(() => { if (vivo) pintar(); }, 5000);
        };
        const pintarVoces = async () => {
          const cv = $('#vs-voces', d);
          let r;
          try {
            r = await listarVocesVoiceStudio();
          } catch (err) {
            cv.innerHTML = `<p class="ayuda">Abre VoiceStudio para ver sus voces (${esc(err.message)}).</p>`;
            return;
          }
          if (!vivo) return;
          const nota = v =>
            v.propia
              ? 'Tu grabación'
              : v.demo
                ? 'Voz de prueba de VoiceStudio, grabada en inglés: en español se oye con acento'
                : `Voz de VoiceStudio${v.idioma ? ` · ${esc(v.idioma)}` : ''}`;
          cv.innerHTML = `${r.voces
            .map(
              v => `<label class="opcion"><input type="radio" name="vs-voz" value="${esc(v.id)}" ${r.actual === v.id ? 'checked' : ''}>
              <span class="modo-ico">${ico(v.propia ? 'mic' : 'ondas', 16)}</span><span><b>${esc(v.nombre)}</b><small>${nota(v)}</small></span>
              <button type="button" class="boton chico" data-oir="${esc(v.id)}" style="margin-left:auto">${ico('play', 13)} Original</button></label>`,
            )
            .join('')}
            ${r.voces.some(v => v.propia) ? '' : `<button type="button" class="boton chico" id="vs-grabar-2" style="margin-top:8px">${ico('mic', 14)} Grabar mi voz para clonarla</button>`}`;
          $$('[name="vs-voz"]', cv).forEach(x => {
            x.onchange = async () => {
              try {
                await usarVozVoiceStudio(x.value);
                estado.voz.voicestudio = true;
                cambio = true;
                aviso('Listo: tus clases usarán esta voz');
                pintar();
              } catch (err) {
                aviso(err.message, true);
                pintarVoces();
              }
            };
          });
          $$('[data-oir]', cv).forEach(b => {
            b.onclick = e => {
              e.preventDefault();
              new Audio(`/api/voicestudio/voces/${encodeURIComponent(b.dataset.oir)}/audio`).play().catch(() => aviso('No se pudo reproducir la voz original', true));
            };
          });
          const g = $('#vs-grabar-2', cv);
          if (g) {
            g.onclick = () => {
              d.close();
              abrirModalAjuste('clonada');
            };
          }
        };
        pintar();
        pintarVoces();
        const bProbar = $('#vs-probar', d);
        bProbar.onclick = async () => {
          const frase = $('#vs-texto', d).value.trim();
          if (!frase) return aviso('Escribe una frase para probar', true);
          bProbar.disabled = true;
          const t0 = Date.now();
          const marca = () => {
            $('#vs-probar-estado', d).innerHTML = `<span class="anillo-carga"></span> Generando con tu voz en esta PC… ${mmss((Date.now() - t0) / 1000)}`;
          };
          marca();
          const reloj = setInterval(marca, 500);
          try {
            const u = URL.createObjectURL(await probarVozVoiceStudio(frase));
            $('#vs-res', d).innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><audio controls autoplay src="${u}" style="height:36px"></audio>
              <a class="boton chico" href="${u}" download="mi-voz-prueba.wav">${ico('descargar', 14)} Descargar</a></div>`;
          } catch (err) {
            aviso(err.message, true);
          } finally {
            clearInterval(reloj);
            $('#vs-probar-estado', d).textContent = '';
            bProbar.disabled = false;
          }
        };
      };
    } else if (id === 'redes') {
      tituloModal = `${marcaIco('youtube')} Redes sociales · publicar y programar`;
      descripcion =
        'Publica cada clase en YouTube, Facebook, Instagram y TikTok, ahora o a una hora. Cada red pide una <b>app de desarrollador a tu nombre</b> (gratis): la creas una sola vez con la guía de cada red. Las claves quedan solo en esta PC. <b>YouTube y Facebook</b> guardan la hora ellos mismos; <b>Instagram y TikTok</b> los publica el estudio a la hora, así que esta PC y la web deben estar encendidas.';
      const paso = (n, t) =>
        `<li style="display:flex;gap:10px;margin:0 0 8px"><b style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--lima, #9bd21c);color:#111;display:grid;place-items:center;font-size:12px">${n}</b><span style="line-height:1.5">${t}</span></li>`;
      const guia = pasos =>
        `<details class="plegable" style="margin:8px 0 4px"><summary>${ico('info')} Cómo crear la app, paso a paso ${ico('abajo')}</summary><ol style="list-style:none;padding:8px 0 0;margin:0">${pasos.map((t, k) => paso(k + 1, t)).join('')}</ol></details>`;
      const bloque = (red, nombre, cuerpo) =>
        `<section style="border:1px solid var(--linea, #e5e5e3);border-radius:8px;padding:12px 14px;margin:0 0 12px">
          <h4 style="margin:0 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">${marcaIco(red, nombre)} ${nombre} <span id="rs-${red}" style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"></span></h4>${cuerpo}</section>`;
      cuerpoHtml = `
        ${bloque(
          'youtube',
          'YouTube',
          `
          <p class="ayuda" style="margin:0">Usa el mismo cliente de Google de «Google Drive USS». Sube el video y YouTube lo publica solo a la hora elegida.</p>
          ${guia([
            'En <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud</a>, en el mismo proyecto de Google Drive, activa <b>YouTube Data API v3</b>.',
            'En <b>Pantalla de consentimiento de OAuth</b>: si está en «Prueba», agrega tu correo como usuario de prueba. En «Prueba» el permiso dura 7 días; en «Producción» no vence.',
            'Pulsa <b>Conectar YouTube</b> aquí, en la PC del estudio, y elige la cuenta del canal.',
            '<b>Importante:</b> Google deja en <b>privado</b> los videos que suben los proyectos nuevos sin auditoría. Para que se publiquen solos, pide la auditoría con el <a href="https://support.google.com/youtube/contact/yt_api_form" target="_blank" rel="noopener">formulario de la API de YouTube</a>. Mientras tanto, el video queda privado y lo haces público en YouTube Studio.',
          ])}
          ${campo('YOUTUBE_PRIVACIDAD', 'Al publicar ahora', '<code>public</code>, <code>unlisted</code> (oculto) o <code>private</code>. Vacío = public. Lo programado queda privado hasta la hora.', { mono: true, ph: 'public' })}
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-con-youtube">${ico('der', 14)} Conectar YouTube</button></div>`,
        )}
        ${bloque(
          'facebook',
          'Facebook e Instagram',
          `
          <p class="ayuda" style="margin:0">Una app de Meta conecta tu página de Facebook y la cuenta de Instagram vinculada a ella. Facebook guarda la hora; Instagram lo publica el estudio.</p>
          ${guia([
            'En <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com › Mis apps</a>, crea una app de tipo <b>Empresa</b> (Business).',
            'Agrega los casos de uso para <b>administrar tu página</b> y <b>publicar en Instagram</b>. Tu Instagram debe ser una cuenta profesional (empresa o creador) vinculada a la página.',
            'En la app, <b>Configuración › Básica</b>: copia el <b>ID de la app</b> y la <b>Clave secreta</b> aquí abajo y pulsa <b>Guardar ajustes</b>.',
            'Abre el <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener">Explorador de la API Graph</a>, elige tu app y genera un token de usuario con estos permisos: <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code>, <code>instagram_basic</code>, <code>instagram_content_publish</code> y <code>business_management</code>.',
            'Pega ese token abajo y pulsa <b>Buscar mis páginas</b>. Elige la página: el estudio guarda un permiso de la página que no vence mientras no cambies tu contraseña ni quites el acceso.',
            'Si eres administrador de la app y de la página, publica sin la revisión de Meta. Para páginas de otras personas, Meta pide revisar la app.',
          ])}
          ${campo('META_APP_ID', 'ID de la app de Meta', '', { mono: true, ph: '1234567890' })}
          ${campo('META_APP_SECRET', 'Clave secreta de la app', '', { secreto: true })}
          <label for="rs-meta-token">Token de usuario <span class="muted">· no se guarda</span></label>
          <input type="password" id="rs-meta-token" class="mono" autocomplete="off" spellcheck="false" placeholder="Pega el token del Explorador de la API Graph">
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-meta-buscar">${ico('buscar', 14)} Buscar mis páginas</button></div>
          <div id="rs-meta-paginas" style="margin-top:8px"></div>`,
        )}
        ${bloque(
          'tiktok',
          'TikTok',
          `
          <p class="ayuda" style="margin:0">TikTok no guarda la hora: el estudio publica el video a la hora elegida.</p>
          ${guia([
            'En <a href="https://developers.tiktok.com/apps/" target="_blank" rel="noopener">developers.tiktok.com › Manage apps</a>, crea una app y elige la plataforma <b>Desktop</b>.',
            'Agrega los productos <b>Login Kit</b> y <b>Content Posting API</b>, y activa <b>Direct Post</b>. Permisos: <code>user.info.basic</code> y <code>video.publish</code>.',
            'En Login Kit, como Redirect URI escribe <code>http://127.0.0.1:*/callback/</code> (tal cual, con el asterisco).',
            'Copia el <b>Client key</b> y el <b>Client secret</b> aquí abajo y pulsa <b>Guardar ajustes</b>. Luego abre otra vez esta ventana y pulsa <b>Conectar TikTok</b>.',
            'Mientras TikTok no revise tu app, solo publica en cuentas <b>privadas</b>, como «Solo yo», y hasta 5 cuentas al día. Para publicar en público, envía la app a revisión desde el mismo portal.',
          ])}
          ${campo('TIKTOK_CLIENT_KEY', 'Client key', '', { mono: true })}
          ${campo('TIKTOK_CLIENT_SECRET', 'Client secret', '', { secreto: true })}
          ${campo('TIKTOK_PRIVACIDAD', 'Quién lo ve', '<code>PUBLIC_TO_EVERYONE</code>, <code>MUTUAL_FOLLOW_FRIENDS</code>, <code>FOLLOWER_OF_CREATOR</code> o <code>SELF_ONLY</code>. Si la cuenta no lo permite, se usa SELF_ONLY.', { mono: true, ph: 'PUBLIC_TO_EVERYONE' })}
          <div class="acciones" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="boton chico" id="rs-con-tiktok">${ico('der', 14)} Conectar TikTok</button></div>`,
        )}
      `;
      onRender = () => {
        let vivo = true;
        let cambio = false;
        d.addEventListener('close', () => {
          vivo = false;
          if (cambio) recargar();
        });
        const est = (ok, cuenta, no) => pild(ok, cuenta ? `Conectado · ${esc(cuenta)}` : 'Conectado', no);
        const pintarEstado = async () => {
          let s;
          try {
            s = await estadoRedes();
          } catch {
            return null;
          }
          if (!vivo) return s;
          $('#rs-youtube', d).innerHTML = est(s.youtube.conectado, s.youtube.cuenta, s.youtube.cliente ? 'Sin conectar' : 'Falta el cliente de Google');
          $('#rs-facebook', d).innerHTML = `${est(s.facebook.conectado, s.facebook.cuenta, 'Sin conectar')}${s.facebook.conectado ? est(s.instagram.conectado, s.instagram.cuenta, 'Sin Instagram') : ''}`;
          $('#rs-tiktok', d).innerHTML = est(s.tiktok.conectado, s.tiktok.cuenta, s.tiktok.app ? 'Sin conectar' : 'Falta la app');
          $('#rs-con-youtube', d).disabled = !s.youtube.cliente;
          $('#rs-con-tiktok', d).disabled = !s.tiktok.app;
          return s;
        };
        pintarEstado();
        const conectar = red => async () => {
          const b = $(`#rs-con-${red}`, d);
          const texto0 = b.innerHTML;
          b.disabled = true;
          try {
            const { url } = await conectarRed(red);
            const w = window.open(url, '_blank');
            if (w) w.opener = null;
            else aviso(`Tu navegador bloqueó la ventana: permite las ventanas emergentes de esta página y vuelve a pulsar «Conectar ${NOMBRE_RED[red]}»`, true);
            b.innerHTML = '<span class="anillo-carga"></span> Esperando tu permiso en la otra pestaña…';
            const desde = Date.now();
            const mirar = async () => {
              if (!vivo) return;
              const s = await pintarEstado();
              if (s && s[red].conectado) {
                cambio = true;
                aviso(`${NOMBRE_RED[red]} conectado`);
                b.innerHTML = `${ico('check', 14)} Conectado`;
                return;
              }
              if (Date.now() - desde < 5 * 60e3) setTimeout(mirar, 3000);
              else {
                b.disabled = false;
                b.innerHTML = texto0;
              }
            };
            setTimeout(mirar, 3000);
          } catch (err) {
            aviso(err.message, true);
            b.disabled = false;
            b.innerHTML = texto0;
          }
        };
        $('#rs-con-youtube', d).onclick = conectar('youtube');
        $('#rs-con-tiktok', d).onclick = conectar('tiktok');
        $('#rs-meta-buscar', d).onclick = async () => {
          const caja = $('#rs-meta-paginas', d);
          caja.innerHTML = '<span class="ayuda"><span class="anillo-carga"></span> Buscando tus páginas…</span>';
          try {
            const { paginas } = await buscarPaginasMeta($('#rs-meta-token', d).value);
            $('#rs-meta-token', d).value = '';
            caja.innerHTML = paginas
              .map(
                pg => `<div style="display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap"><b>${esc(pg.nombre)}</b>
              <span class="ayuda">${pg.igUsuario ? `Instagram @${esc(pg.igUsuario)}` : 'sin Instagram vinculado'}</span>
              <button type="button" class="boton chico prim" data-pagina="${esc(pg.id)}" style="margin-left:auto">Usar esta página</button></div>`,
              )
              .join('');
            $$('[data-pagina]', caja).forEach(b => {
              b.onclick = async () => {
                b.disabled = true;
                try {
                  await elegirPaginaMeta(b.dataset.pagina);
                  cambio = true;
                  aviso('Página conectada');
                  caja.innerHTML = '';
                  pintarEstado();
                } catch (err) {
                  aviso(err.message, true);
                  b.disabled = false;
                }
              };
            });
          } catch (err) {
            caja.innerHTML = '';
            aviso(err.message, true);
          }
        };
      };
    } else if (id === 'azure') {
      tituloModal = `${marcaIco('azure')} Microsoft Azure Speech`;
      descripcion =
        'Voces neurales con acento de Perú (<b>es-PE-CamilaNeural</b> y <b>es-PE-AlexNeural</b>). El plan gratuito F0 incluye <b>500.000 caracteres gratis al mes</b> (~240 clases académicas).';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo sacar tu clave gratis de Azure Speech (Plan F0)',
          [
            'Abre el enlace de abajo en Azure Portal y crea un recurso <b>Speech</b> con plan de precios <b>Free F0</b>.',
            'Cuando termine el despliegue, entra al recurso › <b>Keys and Endpoint</b>.',
            'Copia <b>KEY 1</b> y <b>Location/Region</b> (ej. <code>eastus</code>) y pégalos abajo.',
          ],
          [['Crear recurso Speech en Azure', 'https://portal.azure.com/#create/Microsoft.CognitiveServicesSpeechServices', true]],
        )}
        ${campo('AZURE_SPEECH_KEY', 'Clave de Azure (Key 1)', 'En tu recurso Speech › Keys and Endpoint.', { secreto: true })}
        ${campo('AZURE_SPEECH_REGION', 'Región de Azure', 'En minúsculas: eastus, brazilsouth, westeurope…', { mono: true, ph: 'eastus' })}
        ${campo('AZURE_VOZ', 'Voz por defecto', 'Perú: es-PE-CamilaNeural (mujer) o es-PE-AlexNeural (hombre).', { mono: true, ph: 'es-PE-CamilaNeural' })}
      `;
    } else if (id === 'piper') {
      tituloModal = `${marcaIco('audio')} Piper · Voz local gratis (sin red)`;
      descripcion = 'Sintetizador neural que funciona directamente en la PC del estudio. Sin internet, sin límites de caracteres y sin costo.';
      cuerpoHtml = `
        <div style="background:#f3f3f3;padding:10px 14px;border-radius:8px;font-size:13px;color:#232323;margin-bottom:8px">
          Para instalarla en Mac ejecuta <code>./INSTALAR-VOZ-LOCAL.command</code> (en Windows: <code>INSTALAR-VOZ-LOCAL.bat</code>) en la carpeta del estudio.
        </div>
        ${campo('PIPER_VOZ', 'Modelo de voz de Piper', 'Vacío = es_MX-claude-high. Otras: es_MX-ald-medium, es_AR-daniela-high.', { mono: true, ph: 'es_MX-claude-high' })}
        ${campo('VOZ_LOCAL_URL', 'Servidor alternativo (Docker / OpenAI TTS)', 'Opcional. Ej: http://localhost:8880/v1', { mono: true, ph: 'http://localhost:8880/v1' })}
        ${campo('VOZ_LOCAL_VOZ', 'Voz del servidor alternativo', 'Ej: ef_dora o em_alex.', { mono: true, ph: 'ef_dora' })}
      `;
    } else if (id === 'sistema') {
      tituloModal = `${ico('volumen', 18)} Voz del sistema`;
      descripcion =
        'Utiliza el motor nativo de síntesis de voz del sistema operativo. Es gratuita, inmediata y funciona sin conexión, pensada para pruebas de respaldo.';
      cuerpoHtml = `
        <div style="background:#f8f8f7;border:1px solid var(--linea);padding:14px;border-radius:8px;font-size:13px;line-height:1.5">
          <p style="margin:0 0 8px"><b>Estado:</b> Disponible de fábrica en la PC del estudio (no requiere clave ni instalación).</p>
          <p style="margin:0;color:var(--gris)">Si deseas que sea la voz predeterminada para nuevas clases, selecciónala en la tarjeta <b>«Voz predeterminada»</b>.</p>
        </div>
      `;
    } else if (id === 'gemini') {
      tituloModal = `${marcaIco('gemini')} Google Gemini · Visión de láminas`;
      descripcion =
        'Motor multimodal de alta resolución para la <b>Opción 1 (Láminas con imágenes)</b>. Analiza diapositivas de PowerPoint, Canva o Nano Banana y redacta la narración docente sincronizada.';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo sacar tu API Key gratis de Google AI Studio (Gemini)',
          [
            'Entra a Google AI Studio con tu cuenta de Google.',
            'Pulsa <b>Create API Key</b> (o <b>Get API Key</b>) y copia la clave (empieza con <code>AIza</code>).',
            'Pégala abajo y deja la URL de Gemini tal cual.',
          ],
          [['Ir a Google AI Studio (API Keys)', 'https://aistudio.google.com/apikey', true]],
        )}
        ${campo('IA_VISION_URL', 'Dirección del endpoint API', 'Gemini: https://generativelanguage.googleapis.com/v1beta/openai · Groq: https://api.groq.com/openai/v1', { mono: true, ph: 'https://generativelanguage.googleapis.com/v1beta/openai' })}
        ${campo('IA_VISION_KEY', 'API Key de Gemini (Google AI Studio)', 'Gratis hasta 1.500 pedidos/día con cuenta Google.', { secreto: true })}
        ${campo('IA_VISION_MODELO', 'Modelo Multimodal', 'Gemini: gemini-2.5-flash o gemini-2.0-flash · Groq: qwen/qwen3.8-27b', { mono: true, ph: estado.ia.modeloVision || 'gemini-2.5-flash' })}
      `;
    } else if (id === 'groq') {
      tituloModal = `${marcaIco('groq')} Groq / IA gratis · Guion y diapositivas HTML`;
      descripcion = 'Inferencia rápida para redactar guiones docentes y generar diapositivas animadas en HTML sin costo. También admite Google AI Studio (Gemini/Gemma) u Ollama.';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo generar API Keys gratis (y eliminar pausas de 30 s)',
          [
            'Entra a <b>Groq Console › API Keys</b> con tu cuenta de Google, pulsa <b>Create API Key</b>, pon un nombre y copia la clave (<code>gsk_…</code>).',
            '<b>Para crear clases en ~25 s sin pausas:</b> genera otra clave en Groq usando <b>otra cuenta de Google distinta</b> (o la de un compañero; 2 claves en la misma cuenta comparten cuota) y pégala en <b>API Keys de respaldo</b>.',
            '<b>Alternativa gratis (Gemini / Gemma):</b> saca una clave en <b>Google AI Studio</b>, pon URL <code>https://generativelanguage.googleapis.com/v1beta/openai</code> y modelo <code>gemini-2.5-flash</code> o <code>gemma-3-27b-it</code>.',
          ],
          [
            ['Ir a Groq API Keys', 'https://console.groq.com/keys', true],
            ['Ir a Google AI Studio', 'https://aistudio.google.com/apikey', false],
          ],
        )}
        ${campo('IA_GRATIS_URL', 'Dirección de la API', 'Groq: https://api.groq.com/openai/v1 · Google AI Studio: https://generativelanguage.googleapis.com/v1beta/openai · Ollama: http://localhost:11434/v1', { mono: true, ph: 'https://api.groq.com/openai/v1' })}
        ${campo('IA_GRATIS_KEY', 'API Key principal', 'Clave principal de Groq (gsk_…) o Google AI Studio (AIza…).', { secreto: true })}
        ${campo('IA_GRATIS_KEYS_RESPALDO', 'API Keys de respaldo (opcional · elimina pausas de 30 s)', 'Pega 1 o más claves de otras cuentas del mismo proveedor separadas por coma. Cuando una llega al límite por minuto, rota al instante sin pausar.', { secreto: true, ph: 'gsk_clave2,gsk_clave3' })}
        ${campo('IA_GRATIS_MODELO', 'Modelo de Lenguaje', 'Groq: openai/gpt-oss-120b o qwen/qwen3.8-27b · Google AI Studio: gemini-2.5-flash o gemma-3-27b-it', { mono: true, ph: 'openai/gpt-oss-120b' })}
      `;
    } else if (id === 'claude') {
      tituloModal = `${marcaIco('claude')} Anthropic Claude`;
      descripcion = 'Modelo de lenguaje con redacción docente estructurada para asignaturas técnicas y guiones extensos.';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo sacar tu API Key de Anthropic Claude',
          [
            'Entra a Anthropic Console › <b>API Keys</b> (requiere saldo prepago en Billing).',
            'Pulsa <b>Create Key</b> y copia la clave (empieza con <code>sk-ant-</code>).',
            'Pégala abajo y pulsa <b>Guardar ajustes</b>.',
          ],
          [['Ir a Anthropic API Keys', 'https://console.anthropic.com/settings/keys', true]],
        )}
        ${campo('ANTHROPIC_API_KEY', 'API Key de Anthropic', 'Empieza con sk-ant-…', { secreto: true })}
        ${campo('CLAUDE_MODELO', 'Modelo de Claude', 'Vacío = claude-opus-5-5 (máxima calidad). Otras opciones: claude-3-5-sonnet-20241022.', { mono: true, ph: 'claude-opus-5-5' })}
      `;
    } else if (id === 'imagenes') {
      tituloModal = `${ico('imagen', 18)} Generación de imágenes gratis y capturas`;
      descripcion =
        'El estudio incluye gratis <b>captura real de web (Playwright)</b>, <b>captura de pantalla de Windows/Mac</b> y <b>fotos reales en Openverse/Wikimedia</b>. Para generar <b>imágenes IA a medida gratis</b> (~170 al día, sin tarjeta), conecta <b>Cloudflare Workers AI (FLUX.1 schnell)</b>.';
      cuerpoHtml = `
        ${guiaLinks(
          'Pasos gratis en Cloudflare Workers AI (sin tarjeta)',
          [
            'Crea o abre tu cuenta gratis en Cloudflare y entra a <b>AI › Workers AI › Use REST API</b>.',
            'Copia tu <b>Account ID</b> (32 caracteres hexadecimales).',
            'Pulsa <b>Create a Workers AI API Token</b> (debe incluir <code>Workers AI: Read</code> <b>y</b> <code>Workers AI: Edit</code>) y copia el token.',
            'Pega ambos abajo, pulsa <b>Probar conexión Cloudflare</b> y luego <b>Guardar ajustes</b>.',
          ],
          [
            ['Ir a Cloudflare Workers AI', 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai', true],
            ['Ir a Cloudflare API Tokens', 'https://dash.cloudflare.com/profile/api-tokens', false],
          ],
        )}
        ${campo('CLOUDFLARE_ACCOUNT_ID', 'Cloudflare Account ID', '32 caracteres hexadecimales (en Workers AI › Use REST API).', { mono: true })}
        ${campo('CLOUDFLARE_API_TOKEN', 'Cloudflare API Token', 'Token con permisos Workers AI: Read y Edit.', { secreto: true })}
        <div style="display:flex;align-items:center;gap:10px;margin:10px 0 4px;flex-wrap:wrap">
          <button type="button" class="boton chico" id="aj-probar-cf">${ico('chispas', 14)} Probar conexión Cloudflare</button>
          <span class="ayuda" id="aj-cf-msg" style="margin:0">Verifica que tu Account ID y Token generan imágenes FLUX.1.</span>
        </div>
        <div id="aj-cf-prev" style="margin:8px 0 4px"></div>
        <details class="plegable" style="margin-top:10px">
          <summary>${ico('ajustes')} Otros proveedores opcionales (API OpenAI / Hugging Face) ${ico('abajo')}</summary>
          <div style="padding-top:8px">
            ${campo('CLOUDFLARE_IMAGEN_MODELO', 'Modelo de Cloudflare', 'Vacío = @cf/black-forest-labs/flux-1-schnell', { mono: true, ph: '@cf/black-forest-labs/flux-1-schnell' })}
            ${campo('IA_IMAGEN_URL', 'API compatible OpenAI Images (opcional)', 'Ej: https://api.together.xyz/v1 (<a href="https://api.together.xyz/settings/api-keys" target="_blank" rel="noopener">Together API Keys</a>) o servidor local.', { mono: true })}
            ${campo('IA_IMAGEN_KEY', 'API Key de imagen personalizada', '', { secreto: true })}
            ${campo('IA_IMAGEN_MODELO', 'Modelo de imagen personalizado', 'Ej: black-forest-labs/FLUX.1-schnell-Free', { mono: true })}
            ${campo('HF_IMAGEN_SPACE', 'Space de Hugging Face para imágenes', 'Vacío = https://black-forest-labs-flux-1-schnell.hf.space', { mono: true, ph: 'https://black-forest-labs-flux-1-schnell.hf.space' })}
          </div>
        </details>
      `;
      onRender = () => {
        const btn = $('#aj-probar-cf', d);
        const msg = $('#aj-cf-msg', d);
        const prev = $('#aj-cf-prev', d);
        if (!btn) return;
        btn.onclick = async () => {
          btn.disabled = true;
          msg.style.color = '';
          msg.textContent = 'Probando Cloudflare FLUX.1…';
          prev.innerHTML = '';
          try {
            const accountId = ($('#aj-CLOUDFLARE_ACCOUNT_ID', d) || {}).value || '';
            const apiToken = ($('#aj-CLOUDFLARE_API_TOKEN', d) || {}).value || '';
            const modelo = ($('#aj-CLOUDFLARE_IMAGEN_MODELO', d) || {}).value || '';
            const res = await probarCloudflare({ accountId, apiToken, modelo });
            msg.style.color = '#1a7f37';
            msg.textContent = `Listo: ${res.proveedor || 'Cloudflare FLUX.1'} funcionó correctamente. Pulsa «Guardar ajustes» si pegaste claves nuevas.`;
            if (res.dataUrl) prev.innerHTML = `<img src="${res.dataUrl}" alt="Prueba Cloudflare" style="width:180px;height:110px;object-fit:cover;border-radius:8px;border:1px solid var(--linea)">`;
          } catch (err) {
            msg.style.color = '#b91c1c';
            msg.textContent = err.message;
          } finally {
            btn.disabled = false;
          }
        };
      };
    } else if (id === 'ollama') {
      tituloModal = `${marcaIco('ollama')} Ollama · Modelos locales`;
      descripcion = 'Ejecuta modelos LLM abiertos (Gemma, Llama, Qwen) de forma local y privada sin enviar datos a la nube.';
      cuerpoHtml = `
        ${guiaLinks(
          'Cómo usar Ollama en esta PC (sin API key ni internet)',
          [
            'Instala y abre <b>Ollama</b> en tu equipo.',
            'Descarga un modelo en consola, ej.: <code>ollama pull gemma3:12b</code> o <code>ollama pull qwen2.5:14b</code>.',
            'Escribe abajo la dirección local <code>http://localhost:11434/v1</code> y el nombre del modelo.',
          ],
          [
            ['Descargar Ollama', 'https://ollama.com/download', true],
            ['Catálogo de modelos', 'https://ollama.com/library', false],
          ],
        )}
        ${campo('IA_GRATIS_URL', 'Dirección del servidor local de Ollama', 'Por defecto: http://localhost:11434/v1', { mono: true, ph: 'http://localhost:11434/v1' })}
        ${campo('IA_GRATIS_MODELO', 'Nombre del modelo en Ollama', 'Ej: gemma3:12b, qwen2.5:14b, llama3.2', { mono: true, ph: 'gemma3:12b' })}
      `;
    } else if (id === 'voz_defecto') {
      tituloModal = `${marcaIco('audio')} Voz predeterminada de las clases`;
      descripcion = 'Elige el motor de voz con el que se generarán por defecto los videos de las nuevas clases creadas en el estudio.';
      cuerpoHtml = `
        <label for="modal-VOZ">Voz por defecto para nuevas clases</label>
        <select id="modal-VOZ" name="VOZ">
          <option value="auto">Automática gratis primero (Grabación › Tu voz en esta PC › Voz local Piper › Hugging Face › Azure › ElevenLabs › Sistema)</option>
          <option value="voicestudio">Tu voz en esta PC (VoiceStudio, sin internet ni cuota)</option>
          <option value="clonada">Voz gratis de Hugging Face (del Space o tu voz clonada)</option>
          <option value="elevenlabs">ElevenLabs (Voz humana clonada o George / Sarah)</option>
          <option value="azure">Azure Speech (Voces peruanas Camila / Alex)</option>
          <option value="local">Voz local gratis (Piper sin conexión)</option>
          <option value="sistema">Voz del sistema</option>
        </select>
      `;
      onRender = () => {
        const sel = $('#modal-VOZ', d);
        if (sel) sel.value = a.VOZ || 'auto';
      };
    } else if (id === 'drive') {
      tituloModal = `${marcaIco('google-drive')} Google Drive USS · Almacenamiento`;
      descripcion =
        'Sube y organiza automáticamente los videos finales (.mp4) y las láminas interactivas (.html) directamente en la carpeta institucional compartida de Google Drive.';
      cuerpoHtml = `
        ${campo('DRIVE_CARPETA_ID', 'Enlace de la carpeta compartida en Drive', 'Pega el enlace de la carpeta compartida de Google Drive (debes ser Editor).', { mono: true, ph: 'https://drive.google.com/drive/folders/…' })}
        ${campo('DRIVE_CARPETA', 'Subcarpeta interna', 'Vacío = «Videos de clases IA».', { ph: 'Videos de clases IA' })}
        <details class="plegable" ${dr.cliente ? '' : 'open'} style="margin-top:12px">
          <summary>${ico('candado')} 1 · Credenciales OAuth (Google Cloud) ${dr.cliente ? '<span class="muted">· guardado</span>' : ''} ${ico('abajo')}</summary>
          <div style="padding-top:10px">
            ${guiaLinks(
              'Cómo obtener el JSON de OAuth en Google Cloud',
              [
                'Activa <b>Google Drive API</b> en tu proyecto de Google Cloud.',
                'Entra a <b>Credenciales › Crear credenciales › ID de cliente de OAuth</b> tipo <b>App de escritorio</b>.',
                'Descarga el archivo JSON y pega su contenido completo aquí abajo.',
              ],
              [
                ['Activar Google Drive API', 'https://console.cloud.google.com/apis/library/drive.googleapis.com', false],
                ['Ir a Google Cloud Credenciales', 'https://console.cloud.google.com/apis/credentials', true],
              ],
            )}
            <textarea id="modal-drive-json" rows="4" class="mono" spellcheck="false" placeholder='{"installed":{"client_id":"…","client_secret":"…"}}' style="width:100%"></textarea>
            <div class="acciones" style="margin-top:8px">
              <button type="button" class="boton chico" id="b-modal-drive-json">${ico('guardar', 14)} Guardar cliente OAuth</button>
            </div>
          </div>
        </details>
        <div class="acciones" style="margin-top:14px;display:flex;align-items:center;gap:10px">
          <button type="button" class="boton chico ${dr.conectado ? '' : 'prim'}" id="b-modal-drive-conectar" ${dr.cliente && dr.local && dr.modo === 'api' ? '' : 'disabled'}>
            ${ico('flecha', 14)} ${dr.conectado ? '2 · Volver a conectar' : '2 · Conectar Google Drive'}
          </button>
          ${dr.local ? '' : '<span class="ayuda">Se conecta desde la PC del estudio (http://localhost).</span>'}
        </div>
      `;
      onRender = () => {
        const bJson = $('#b-modal-drive-json', d);
        if (bJson) {
          bJson.onclick = async () => {
            try {
              await guardarClienteDrive($('#modal-drive-json', d).value);
              aviso('Cliente de Google guardado correctamente. Ahora pulsa «Conectar Google Drive».');
              await recargar();
              d.close();
            } catch (err) {
              aviso(err.message, true);
            }
          };
        }
        const bCon = $('#b-modal-drive-conectar', d);
        if (bCon) {
          bCon.onclick = async () => {
            try {
              await conectarDrive();
              aviso('Se abrió el navegador de esta PC: inicia sesión con la cuenta de Google autorizada.');
              const fin = Date.now() + 5 * 60 * 1000;
              const mirar = async () => {
                const s = await obtenerEstado().catch(() => null);
                if (!s) return;
                if (s.drive.conectando && Date.now() < fin) return setTimeout(mirar, 3000);
                ctx.estado = s;
                aviso(s.drive.conectado ? 'Google Drive conectado correctamente' : 'No se completó la conexión', !s.drive.conectado);
                await recargar();
                d.close();
              };
              setTimeout(mirar, 3000);
            } catch (err) {
              aviso(err.message, true);
            }
          };
        }
      };
    } else if (id === 'seguridad') {
      tituloModal = `${ico('candado', 18)} Seguridad y Clave del Estudio`;
      descripcion = 'Configura la clave de acceso web para el equipo docente y de diseño multimedia.';
      cuerpoHtml = campo('WEB_CLAVE', 'Nueva clave del equipo', 'Déjala vacía para conservar la actual. Mínimo 6 caracteres.', { secreto: true });
    }

    const esSoloInformativo = id === 'sistema';
    d.innerHTML = `
      <div class="modal-cab">
        <h3>${tituloModal}</h3>
        <button type="button" class="icono-boton modal-cerrar-x" aria-label="Cerrar">${ico('x', 18)}</button>
      </div>
      <form id="f-modal-ajuste">
        <div class="modal-desc-box">${descripcion}</div>
        ${cuerpoHtml}
        <div class="modal-pie">
          <button type="button" class="boton modal-cancelar">Cerrar</button>
          ${esSoloInformativo ? '' : `<button type="submit" class="boton prim">${ico('guardar', 14)} Guardar ajustes</button>`}
        </div>
      </form>
    `;

    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('.modal-cerrar-x', d).onclick = () => d.close();
    $('.modal-cancelar', d).onclick = () => d.close();
    onRender();

    const fm = $('#f-modal-ajuste', d);
    if (fm && !esSoloInformativo) {
      fm.onsubmit = async e => {
        e.preventDefault();
        try {
          const datos = Object.fromEntries(new FormData(e.target));
          await guardarAjustes(datos);
          aviso('Ajustes guardados correctamente');
          d.close();
          await recargar();
        } catch (err) {
          aviso(err.message, true);
        }
      };
    }

    d.showModal();
  }

  ctx.app.querySelectorAll('[data-ajuste]').forEach(btn => {
    btn.onclick = () => abrirModalAjuste(btn.dataset.ajuste);
  });
  if (ctx.ajustePendiente) {
    const id = ctx.ajustePendiente;
    ctx.ajustePendiente = null;
    abrirModalAjuste(id);
  }
}
