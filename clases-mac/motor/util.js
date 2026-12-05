// Ayudantes para escribir diapositivas.js sin pelear con GSAP.
// Regla de oro: el estado inicial se fija con gsap.set al construir y la linea de tiempo solo
// anima HACIA el estado final. Asi cada cuadro es identico en cada render.

export function crearUtil({ tl, gsap, escena }) {
  let actual = null;

  const lista = x => {
    if (!x) return [];
    if (typeof x === 'string') return Array.from(escena.querySelectorAll(x));
    if (x instanceof Element) return [x];
    return Array.from(x);
  };

  const u = {
    // Crea una diapositiva (oculta). Devuelve el <section>.
    diapo(html, { clase = '' } = {}) {
      const s = document.createElement('section');
      s.className = `diapo ${clase}`.trim();
      s.innerHTML = html;
      escena.appendChild(s);
      gsap.set(s, { autoAlpha: 0 });
      return s;
    },

    // Cambia a la diapositiva s en el segundo t con una transicion al estilo de los editores de video (CapCut):
    // deslizar (la de siempre), zoom, barrido, empuje, destello, circulo, glitch o giro. Todas son deterministas y
    // terminan con la anterior oculta. Devuelve s.
    mostrar(s, t, tipo = 'deslizar') {
      const prev = actual;
      actual = s;
      if (!prev) {
        tl.to(s, { autoAlpha: 1, duration: 0.01 }, t);
        return s;
      }
      const t0 = Math.max(0, t - 0.4);
      const ocultar = (en) => tl.set(prev, { autoAlpha: 0 }, en);
      // capa de color o de luz encima de las diapositivas (una por transicion)
      const capa = (fondo) => {
        const c = document.createElement('div');
        c.className = 'transicion-capa';
        c.style.cssText = `position:absolute;inset:0;z-index:50;pointer-events:none;background:${fondo}`;
        escena.appendChild(c);
        return c;
      };
      if (tipo === 'zoom') {
        tl.to(prev, { scale: 1.18, filter: 'blur(14px)', autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, t0);
        gsap.set(s, { scale: 0.86, filter: 'blur(14px)' });
        tl.to(s, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out' }, t - 0.05);
      } else if (tipo === 'empuje') {
        const a = Math.max(0, t - 0.28);
        tl.to(prev, { xPercent: -100, filter: 'blur(6px)', duration: 0.5, ease: 'power3.inOut' }, a);
        ocultar(a + 0.5);
        gsap.set(s, { xPercent: 100, filter: 'blur(6px)' });
        tl.set(s, { autoAlpha: 1 }, a);
        tl.to(s, { xPercent: 0, filter: 'blur(0px)', duration: 0.5, ease: 'power3.inOut' }, a);
      } else if (tipo === 'barrido') {
        const c = capa('linear-gradient(90deg, var(--verde, #a6c61a) 0%, var(--verde-osc, #5b6e00) 100%)');
        gsap.set(c, { scaleX: 0, transformOrigin: '0% 50%' });
        tl.to(c, { scaleX: 1, duration: 0.32, ease: 'power2.in' }, t - 0.32);
        ocultar(t);
        tl.set(s, { autoAlpha: 1 }, t);
        tl.set(c, { transformOrigin: '100% 50%' }, t);
        tl.to(c, { scaleX: 0, duration: 0.42, ease: 'power2.out' }, t + 0.02);
      } else if (tipo === 'destello') {
        const c = capa('radial-gradient(circle at 50% 45%, #fff 0%, #fffbe8 55%, rgba(255,248,220,.9) 100%)');
        gsap.set(c, { autoAlpha: 0 });
        tl.to(c, { autoAlpha: 1, duration: 0.16, ease: 'power1.in' }, t - 0.16);
        ocultar(t);
        gsap.set(s, { scale: 1.05 });
        tl.set(s, { autoAlpha: 1 }, t);
        tl.to(s, { scale: 1, duration: 0.7, ease: 'power2.out' }, t);
        tl.to(c, { autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, t + 0.02);
      } else if (tipo === 'circulo') {
        gsap.set(s, { clipPath: 'circle(0% at 50% 50%)' });
        tl.set(s, { autoAlpha: 1 }, t - 0.1);
        tl.to(s, { clipPath: 'circle(75% at 50% 50%)', duration: 0.6, ease: 'power2.inOut' }, t - 0.1);
        tl.set(s, { clipPath: 'none' }, t + 0.5);
        ocultar(t + 0.5);
      } else if (tipo === 'glitch') {
        const rgb = 'drop-shadow(8px 0 0 rgba(255,0,90,.75)) drop-shadow(-8px 0 0 rgba(0,220,255,.75))';
        const sin = 'drop-shadow(0px 0 0 rgba(255,0,90,0)) drop-shadow(0px 0 0 rgba(0,220,255,0))';
        tl.set(prev, { filter: rgb }, t - 0.2);
        [[16, -3], [-12, 2], [20, -1], [-6, 0]].forEach(([x, sk], i) => tl.set(prev, { x, skewX: sk }, t - 0.2 + i * 0.05));
        ocultar(t);
        tl.set(prev, { x: 0, skewX: 0, filter: 'none' }, t);
        gsap.set(s, { filter: rgb });
        tl.set(s, { autoAlpha: 1 }, t);
        [[-14, 2], [10, -2], [-5, 1], [0, 0]].forEach(([x, sk], i) => tl.set(s, { x, skewX: sk }, t + i * 0.05));
        tl.to(s, { filter: sin, duration: 0.2, ease: 'none' }, t + 0.2);
        tl.set(s, { filter: 'none' }, t + 0.4);
      } else if (tipo === 'giro') {
        tl.to(prev, { rotation: -10, scale: 0.78, autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, t0);
        gsap.set(s, { rotation: 10, scale: 1.25 });
        tl.to(s, { autoAlpha: 1, rotation: 0, scale: 1, duration: 0.65, ease: 'back.out(1.3)' }, t - 0.05);
      } else {
        // deslizar: la anterior sale por la izquierda y la nueva entra desde la derecha
        tl.to(prev, { autoAlpha: 0, x: -70, duration: 0.45, ease: 'power2.in' }, Math.max(0, t - 0.45));
        gsap.set(s, { x: 70 });
        tl.to(s, { autoAlpha: 1, x: 0, duration: 0.65, ease: 'power3.out' }, t);
      }
      return s;
    },

    // Busca dentro de una diapositiva.
    $(s, sel) { return s.querySelector(sel); },
    $$(s, sel) { return Array.from(s.querySelectorAll(sel)); },

    // Aparece subiendo y enfocando (uno tras otro si son varios).
    entrar(objetivo, t, { y = 34, x = 0, escala = 1, stagger = 0.12, dur = 0.7, desenfoque = 8 } = {}) {
      const els = lista(objetivo);
      gsap.set(els, { autoAlpha: 0, y, x, scale: escala, filter: `blur(${desenfoque}px)` });
      tl.to(els, { autoAlpha: 1, y: 0, x: 0, scale: 1, filter: 'blur(0px)', duration: dur, stagger, ease: 'power3.out' }, t);
      return t + dur + stagger * (els.length - 1);
    },

    // Desaparece.
    salir(objetivo, t, { dur = 0.4, y = -18 } = {}) {
      tl.to(lista(objetivo), { autoAlpha: 0, y, duration: dur, ease: 'power2.in' }, t);
    },

    // Titulo letra por letra, subiendo desde una mascara (respeta <em> y otras etiquetas).
    letras(objetivo, t, { stagger = 0.022, dur = 0.8 } = {}) {
      const letras = lista(objetivo).flatMap(partirLetras);
      gsap.set(letras, { yPercent: 115, opacity: 0, filter: 'blur(6px)' });
      tl.to(letras, { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: dur, stagger, ease: 'power4.out' }, t);
      return t + dur + stagger * letras.length;
    },

    // Escribe caracter por caracter (ideal para .codigo). Devuelve el segundo en que termina.
    teclear(objetivo, t, { cps = 45 } = {}) {
      const cars = lista(objetivo).flatMap(partirCaracteres);
      gsap.set(cars, { opacity: 0 });
      tl.to(cars, { opacity: 1, duration: 0.01, stagger: 1 / cps, ease: 'none' }, t);
      return t + cars.length / cps;
    },

    // Subrayado tipo resaltador en elementos con class="marca".
    resaltar(objetivo, t, { dur = 0.6 } = {}) {
      const els = lista(objetivo);
      gsap.set(els, { backgroundSize: '0% 100%' });
      tl.to(els, { backgroundSize: '100% 100%', duration: dur, ease: 'power2.inOut' }, t);
    },

    // Pequeno "golpe" de escala para llamar la atencion.
    pulso(objetivo, t, { escala = 1.07 } = {}) {
      tl.to(lista(objetivo), { scale: escala, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' }, t);
    },

    // Activa un estado CSS: pone data-<nombre>="1" en el segundo t (ej.: .caja[data-on="1"]).
    activar(objetivo, t, nombre = 'on', valor = '1') {
      tl.set(lista(objetivo), { attr: { [`data-${nombre}`]: valor } }, t);
    },

    // Contador numerico.
    contar(objetivo, t, hasta, { desde = 0, dur = 1.2, decimales = 0, sufijo = '' } = {}) {
      lista(objetivo).forEach(el => {
        const o = { v: desde };
        el.textContent = desde.toFixed(decimales) + sufijo;
        tl.to(o, { v: hasta, duration: dur, ease: 'power2.out', onUpdate: () => { el.textContent = o.v.toFixed(decimales) + sufijo; } }, t);
      });
    },

    // Dibuja trazos SVG (path, line, rect...).
    dibujar(objetivo, t, { dur = 0.8 } = {}) {
      lista(objetivo).forEach(el => {
        const largo = el.getTotalLength ? el.getTotalLength() : 1000;
        gsap.set(el, { strokeDasharray: largo, strokeDashoffset: largo });
        tl.to(el, { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' }, t);
      });
    },

    // CSS propio de la clase.
    estilo(css) {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    },

    // Resalta codigo HTML: u.codigo(`<header>...</header>`) -> HTML con colores para .codigo
    codigo(src) {
      const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return src.replace(/^\n/, '').replace(/\s+$/, '')
        .split(/(<!--[\s\S]*?-->|<\/?[A-Za-z][^>]*>)/g)
        .map(parte => {
          if (!parte) return '';
          if (parte.startsWith('<!--')) return `<span class="c-com">${esc(parte)}</span>`;
          const m = parte.match(/^<(\/?)([A-Za-z][\w-]*)([\s\S]*?)(\/?)>$/);
          if (!m) return esc(parte);
          const attrs = m[3].replace(/([\w:-]+)(?:(=)("[^"]*"|'[^']*'|[^\s"']+))?/g, (_, n, eq, v) =>
            `<span class="c-atr">${n}</span>${eq ? `<span class="c-sig">=</span><span class="c-val">${esc(v)}</span>` : ''}`);
          return `<span class="c-sig">&lt;${m[1]}</span><span class="c-tag">${m[2]}</span>${attrs}<span class="c-sig">${m[4]}&gt;</span>`;
        })
        .join('');
    },
  };
  return u;
}

function textos(el) {
  const nodos = [];
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) nodos.push(w.currentNode);
  return nodos;
}

function partirLetras(el) {
  const letras = [];
  for (const n of textos(el)) {
    const frag = document.createDocumentFragment();
    for (const parte of n.textContent.split(/(\s+)/)) {
      if (!parte) continue;
      if (/^\s+$/.test(parte)) { frag.appendChild(document.createTextNode(parte)); continue; }
      const m = document.createElement('span');
      m.className = 'u-mascara';
      for (const c of parte) {
        const s = document.createElement('span');
        s.className = 'u-letra';
        s.textContent = c;
        m.appendChild(s);
        letras.push(s);
      }
      frag.appendChild(m);
    }
    n.parentNode.replaceChild(frag, n);
  }
  return letras;
}

function partirCaracteres(el) {
  const cars = [];
  for (const n of textos(el)) {
    const frag = document.createDocumentFragment();
    for (const c of n.textContent) {
      const s = document.createElement('span');
      s.textContent = c;
      frag.appendChild(s);
      if (c.trim()) cars.push(s);
      else frag.lastChild.className = 'u-esp';
    }
    n.parentNode.replaceChild(frag, n);
  }
  return cars;
}
