import { $, titulo, obtenerPlantillaHtml } from './core/dom.js';
import { ico } from './core/iconos.js';
import { ctx } from './core/estado.js';
import { aviso } from './core/ui.js';
import { detenerDictado } from './core/dictado.js';
import { registrarManejador401 } from './api/http.js';
import { comprobarEstado, cerrarSesionApi } from './api/sistema.api.js';
import { faltanRequisitos, abrirRequisitos } from './componentes/requisitos.js';
import { mostrarLogin } from './vistas/login.js';
import { vistaLista } from './vistas/clases.js';
import { vistaProyecto } from './vistas/proyecto.js';
import { vistaNueva } from './vistas/nueva-clase.js';
import { vistaAnuncio } from './vistas/anuncio.js';
import { vistaAjustes } from './vistas/ajustes.js';
import { vistaEditor, guardar } from './vistas/editor/index.js';
import { pausar } from './vistas/editor/reproductor.js';

/**
 * Punto de entrada de la interfaz web: enrutador hash, espacio de trabajo y sesión.
 */
let montandoPromise = null;

async function montarWorkspace() {
  if (ctx.workspaceMontado) return;
  if (!montandoPromise) {
    montandoPromise = (async () => {
      const html = await obtenerPlantillaHtml('workspace');
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      document.body.append(...tmp.childNodes);
      ctx.app = $('#app');
      const salirBtn = $('#salir');
      if (salirBtn) {
        salirBtn.onclick = async () => {
          await cerrarSesionApi().catch(() => {});
          mostrarLogin(true, { desmontarWorkspace, onAutenticado: ir });
        };
      }
      ctx.workspaceMontado = true;
    })().finally(() => {
      montandoPromise = null;
    });
  }
  await montandoPromise;
}

function desmontarWorkspace() {
  if (!ctx.workspaceMontado) return;
  ['#barra', '#app', '#avisos', 'body > .saltar'].forEach(sel => {
    const el = $(sel);
    if (el) el.remove();
  });
  ctx.app = null;
  ctx.workspaceMontado = false;
}

function pintarLateral(h) {
  const estado = ctx.estado;
  document.body.classList.add('con-sesion');
  if ($('#barra')) $('#barra').hidden = false;
  const pathBase = h.split('?')[0];
  const actual = pathBase.startsWith('/clase/') || pathBase.startsWith('/proyecto/') ? '/' : pathBase;
  $('#menu').innerHTML = [
    ['/', 'clases', 'Proyectos y clases'],
    ['/nueva', 'mas', 'Nueva clase'],
    ['/anuncio', 'anuncio', 'Video anuncio'],
    ['/ajustes', 'ajustes', 'Ajustes'],
  ]
    .map(([r, i, n]) => `<a class="menu-item ${r === actual ? 'activo' : ''}" href="#${r}" ${r === actual ? 'aria-current="page"' : ''}>${ico(i, 18)}<span>${n}</span></a>`)
    .join('');
  const listaServ = [
    ['IA de guion', !!(estado.ia.gratis || estado.ia.claude)],
    ['Imágenes IA', !!(estado.imagenes && (estado.imagenes.cloudflare || estado.imagenes.openai))],
    ['Voz gratis', !!(estado.voz.local || estado.voz.voicestudio || estado.voz.clonada)],
    ['Voz neural', !!(estado.voz.azure || estado.voz.elevenlabs)],
    ['Google Drive', !!estado.drive.conectado],
  ];
  const activos = listaServ.filter(x => x[1]).length;
  const resEl = $('#servicios-resumen');
  if (resEl) resEl.textContent = `${activos}/${listaServ.length} listos`;
  $('#servicios').innerHTML = listaServ
    .map(([n, ok]) => `<li><a href="#/ajustes"><i class="punto ${ok ? 'on' : ''}"></i><span class="serv-nom">${n}</span><span class="serv-est ${ok ? 'ok' : ''}">${ok ? 'Listo' : 'Pendiente'}</span></a></li>`)
    .join('');
  $('#salir').innerHTML = `${ico('salir', 18)}<span>Salir</span>`;
  const faltan = faltanRequisitos();
  const bReq = $('#requisitos');
  if (bReq) {
    bReq.hidden = !faltan.length;
    bReq.innerHTML = `${ico('alerta', 18)}<span>${faltan.length === 1 ? 'Falta 1 paso obligatorio' : `Faltan ${faltan.length} pasos obligatorios`}</span>`;
    bReq.title = 'Ver lo que falta para crear videos';
    bReq.onclick = () =>
      abrirRequisitos({
        onActualizarLateral: pintarLateral,
        onIrAjustes: () => {
          if (location.hash === '#/ajustes') ir();
          else location.hash = '#/ajustes';
        },
      });
  }
}

export async function ir() {
  detenerDictado();
  if (ctx.editor && ctx.editor.reproduciendo) pausar();
  if (ctx.editor && ctx.editor.sucio) {
    try {
      await guardar(true);
    } catch {
      /* se avisa al guardar */
    }
  }
  clearTimeout(ctx.sondeo);
  const rawHash = location.hash.replace(/^#/, '');
  const h = rawHash.startsWith('/') ? rawHash : '/';
  const [ruta, queryStr = ''] = h.split('?');
  const params = new URLSearchParams(queryStr);
  try {
    const est = await comprobarEstado();
    if (!est) {
      mostrarLogin(false, { desmontarWorkspace, onAutenticado: ir });
      return;
    }
    ctx.estado = est;
  } catch {
    mostrarLogin(false, { desmontarWorkspace, onAutenticado: ir });
    return;
  }
  await montarWorkspace();
  pintarLateral(h);
  if (!ctx.avisoRequisitos && faltanRequisitos().length) {
    ctx.avisoRequisitos = true;
    abrirRequisitos({
      onActualizarLateral: pintarLateral,
      onIrAjustes: () => {
        if (location.hash === '#/ajustes') ir();
        else location.hash = '#/ajustes';
      },
    });
  }
  document.body.classList.toggle('en-editor', ruta.startsWith('/clase/'));
  window.scrollTo(0, 0);
  try {
    titulo(ruta === '/nueva' ? 'Nueva clase' : ruta === '/anuncio' ? 'Video anuncio' : ruta === '/ajustes' ? 'Ajustes' : ruta === '/' ? 'Proyectos y clases' : ruta.startsWith('/proyecto/') ? 'Proyecto' : 'Editor');
    if (ruta === '/') return await vistaLista();
    if (ruta === '/nueva') return await vistaNueva({ proyectoId: params.get('proyecto') || '', planNum: Number(params.get('plan')) || 0 });
    if (ruta === '/anuncio') return await vistaAnuncio();
    if (ruta === '/ajustes') return await vistaAjustes({ onActualizarLateral: pintarLateral });
    const mp = /^\/proyecto\/([a-z0-9-]+)$/.exec(ruta);
    if (mp) return await vistaProyecto(mp[1]);
    const m = /^\/clase\/([a-z0-9-]+)$/.exec(ruta);
    if (m) return await vistaEditor(m[1]);
    location.hash = '#/';
  } catch (e) {
    aviso(e.message, true);
  }
}

registrarManejador401(() => mostrarLogin(false, { desmontarWorkspace, onAutenticado: ir }));

window.addEventListener('hashchange', () => {
  if (document.body.classList.contains('con-sesion') || location.hash.startsWith('#/')) ir();
});

window.addEventListener('beforeunload', e => {
  if (ctx.editor && ctx.editor.sucio) {
    e.preventDefault();
    e.returnValue = '';
  }
});

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && ctx.editor && $('#b-guardar')) {
    e.preventDefault();
    guardar().catch(err => aviso(err.message, true));
  }
});

ir();
