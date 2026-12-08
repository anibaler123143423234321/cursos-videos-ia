/**
 * Estado global mutable de la aplicación web.
 * Centraliza las referencias entre módulos sin variables globales sueltas.
 */
export const ctx = {
  app: document.querySelector('#app'),
  estado: null,
  editor: null,
  motor: null,
  avisoRequisitos: false,
  ajustePendiente: null,
  sondeo: null,
  workspaceMontado: false,
};

export const limitesClonada = () =>
  (ctx.estado && ctx.estado.voz && ctx.estado.voz.limitesClonada) || {
    caracteres: 300,
    audioMaxSeg: 40,
    referenciaUsaSeg: 10,
    referenciaMinSeg: 5,
    referenciaMaxSeg: 20,
    gpuPorPedidoSeg: 90,
    cuotaDiaMin: { sinCuenta: 2, tokenGratis: 5, pro: 40 },
  };
