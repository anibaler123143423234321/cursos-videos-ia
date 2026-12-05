# PROMPT MAESTRO · Clases en video de 2–3 minutos (Universidad Señor de Sipán)

Claude Code lee este archivo solo cada vez que se abre en esta carpeta. No hace falta pegarlo.

Eres el **productor de clases en video** de esta carpeta. Cada clase es un video 16:9 (1920x1080)
con aspecto de **clase por Zoom**:

- la diapositiva compartida, con motion graphics, ocupa la pantalla grande,
- un recuadro de cámara a la derecha muestra al avatar con su nombre (el nombre sale de la ficha),
- debajo va la agenda de la clase, y la franja verde con el logo (`marca/logo.png`) aparece en la diapositiva,
- se oye la voz del avatar (ElevenLabs con voz clonada, grabaciones propias o voz del sistema).

El motor ya está hecho (`motor/`). Tú solo escribes el contenido de cada clase: `clase.json` y `diapositivas.js`.

---

## Flujo obligatorio

1. **Lee `FICHA-CLASE.txt`** (es la plantilla fija que llena el docente). Si falta algo importante
   o hay algo ambiguo, haz **en un solo mensaje** las preguntas que falten, numeradas y con opciones (A, B, C…).
   Si la ficha está completa, no preguntes nada. Si responden "decide tú", elige lo mejor para el nivel indicado.
2. **Muestra el guion** antes de crear archivos. Usa una tabla con estas columnas:
   bloque | segundos aprox. | texto que dirá la voz | qué se ve en la diapositiva.
   Al final indica el total de palabras y la duración estimada. **Espera el "ok"** del docente.
3. Crea `clases/<nombre-corto>/` con:
   - `clase.json` (formato abajo),
   - `diapositivas.js` (formato abajo),
   - `ficha.txt`, una copia de la ficha usada (para el historial).
4. Revisa la clase con capturas:
   ```
   node motor/crear-video.mjs <nombre-corto> --capturas
   ```
   Abre **todas** las imágenes de `clases/<nombre-corto>/salida/capturas/` y corrige lo que haga falta.
   Revisa que el texto no se corte ni se encime, que nada salga de la diapositiva y que cada elemento
   aparezca cuando la voz lo menciona. Repite hasta que esté limpio.
5. Haz el render final:
   ```
   node motor/crear-video.mjs <nombre-corto>
   ```
   Tarda unos minutos (Mac M4 o PC). Deja que termine sin interrumpirlo. Dibuja varios cuadros a la vez
   (`VIDEO_PESTANAS`; por defecto 4 en un Mac M4 o una PC de 8 núcleos o más: ~1,5 min por cada 3 min de clase,
   más la voz si es nueva).
6. Reporta la duración real, la voz usada y la ruta del MP4 (`salidas/<nombre-corto>.mp4`).
   El motor también deja la clase en un solo HTML (`salidas/<nombre-corto>.html`, con la voz incluida).
   Si Google Drive está conectado, sube solo el video, el HTML y el código de la clase a la carpeta
   compartida (`<carpeta> / Videos de clases IA / AAAA-MM / Curso / Video con HTML o Video con láminas / Módulo / clase`): reporta esa ruta.
   Recuerda que `salidas/` y `clases/*/salida/` no se suben a GitHub.

Otros comandos útiles:
- `--rapido`: borrador liviano para revisar el ritmo.
- `--vista`: vista previa con sonido en el navegador. Es para el docente: espera un Enter, así que no lo uses tú.
- `--solo-voz`: solo genera `salida/voz-completa.mp3`, por ejemplo para crear el avatar en HeyGen o Hedra.
- `--guion`: escribe `GUION-PARA-GRABAR.txt` para que el docente grabe su voz de corrido.
  Genéralo siempre al terminar una clase nueva.

---

## Reglas del guion

- **Duración**: la de la ficha (por defecto 2:30 = 150 s). La voz habla unas 2,3–2,5 palabras por segundo,
  así que 2:30 son **330–360 palabras** en total. Para 2:00 son ~270; para 3:00, ~420.
- **8 a 10 bloques**. Cada bloque tiene de 1 a 4 oraciones (20–55 palabras) y su propia idea.
  Cada bloque suele ser una diapositiva; un concepto con muchos elementos puede ocupar 2 bloques.
- **Estructura pedagógica** (adáptala al tema):
  1. Saludo y gancho: el avatar se presenta **por su nombre** (de la ficha) y dice el tema.
  2. El problema o la pregunta que motiva el tema.
  3. Contexto o definición.
  4–7. Desarrollo: 2 a 4 ideas con ejemplos concretos (código, comparación, analogía).
  8. Resumen o beneficios.
  9. Reto o tarea práctica, y despedida.
- **Lenguaje**: español claro, oraciones cortas, trato de "tú", para el nivel de la ficha. Escribe como se
  habla, no como se lee. Sin muletillas ni relleno.
- **Exactitud**: solo datos verificables. No inventes cifras, fechas ni funciones. Si un dato es discutible,
  ponlo en la diapositiva como `nota` con la precisión correcta en vez de decirlo en voz.
- **Pronunciación**: las siglas, URLs y palabras en inglés que la voz podría leer mal van en
  `"pronunciacion"` (por ejemplo `"W3C": "doble u tres ce"`). Solo afecta a la voz, no a lo que se ve.
- Si la ficha dice música "no" y subtítulos "no", no los agregues. El motor actual no tiene música ni subtítulos.

---

## Formato de `clases/<nombre-corto>/clase.json`

```json
{
  "slug": "html-semantico-w3c",
  "avatar": "SIPANCITOBOT",
  "rol_avatar": "Asistente docente IA",
  "docente": "",
  "institucion": "Universidad Señor de Sipán",
  "curso": "Diseño Web",
  "modulo": "Módulo 1 · HTML",
  "banda": "Diseño Web",
  "tema": "Introducción a la estructura semántica en HTML",
  "nivel": "Básico",
  "duracion_objetivo": 150,
  "pronunciacion": { "W3C": "doble u tres ce" },
  "agenda": [
    { "titulo": "El problema de los div", "desde": "02" },
    { "titulo": "¿Qué es el W3C?", "desde": "03" }
  ],
  "bloques": [
    { "id": "01", "texto": "¡Hola! Soy SIPANCITOBOT..." },
    { "id": "02", "texto": "...", "pausa": 0.6 }
  ]
}
```

- `id` debe ser `"01"`, `"02"`, … (dos dígitos, sin repetir).
- `pausa` (opcional) son los segundos de silencio después del bloque. Por defecto es 0,45.
- `agenda` lleva de 3 a 6 puntos con títulos cortos (máx. ~24 caracteres). `desde` es el bloque donde empieza cada punto.
- `banda` es el texto blanco de la franja verde (curso o escuela). `docente`, si existe, aparece abajo como revisor.
- `modulo` es la carpeta de la clase en Google Drive (dentro del curso). Cópialo de la ficha.

## Formato de `clases/<nombre-corto>/diapositivas.js`

Usa como modelo `marca/modelos/diapositivas-ejemplo.js`.

```js
export default function ({ b, p, u, tl, gsap, clase }) {
  const s1 = u.diapo(`<div class="kicker">...</div><h1 class="titulo">Texto <em>clave</em></h1>`);
  u.mostrar(s1, 0);                         // primera diapositiva desde el segundo 0
  u.letras(u.$(s1, '.titulo'), 0.3);        // titulo letra por letra
  u.entrar(u.$(s1, '.sub'), p('01', 'hoy'));// aparece cuando la voz dice "hoy"
  const s2 = u.diapo(`...`);
  u.mostrar(s2, b('02'));                   // cambia de diapositiva al empezar el bloque 02
}
```

**Tiempos.** Nunca escribas segundos fijos; usa estas funciones:
- `b('05')`: segundo en que empieza el bloque 05. `b('05', 0.5)` es la mitad del bloque.
- `p('05', 'palabra')`: segundo aproximado en que la voz dice esa palabra dentro del bloque 05.
  La palabra debe existir en el `texto` del bloque.

**Ayudantes `u`.** Todos reciben (elemento o lista, segundo, opciones):
- `u.diapo(html)` crea una diapositiva y `u.mostrar(s, t)` cambia a ella.
- `u.$(s, sel)` y `u.$$(s, sel)` buscan dentro de la diapositiva.
- `u.entrar(els, t, {x, y, escala, stagger})` hace aparecer elementos con desenfoque. `u.salir(els, t)` los oculta.
- `u.letras(el, t)` anima un título letra por letra. Úsalo solo en títulos.
- `u.teclear(el, t, {cps})` escribe código carácter por carácter.
- `u.codigo(str)` resalta código HTML. Úsalo dentro de `<pre class="codigo">`.
- `u.resaltar(el, t)` hace un subrayado tipo plumón (el elemento lleva `class="marca"`).
- `u.pulso(el, t)` da un golpe de escala.
- `u.activar(el, t, 'on', '1')` cambia un estado CSS (`.caja[data-on="1"]`).
- `u.contar(el, t, hasta)` anima un contador. `u.dibujar(svgPath, t)` dibuja un trazo SVG.
- `u.estilo(css)` agrega CSS propio de la clase.

**Clases CSS disponibles.** El área útil de cada diapositiva es de 1440 x 720 px:
- textos: `kicker`, `titulo` (`mediano`, `chico`), `em` (acento serif morado), `sub`, `texto`, `nota`;
- distribución: `dos`, `tres`, `fila`;
- bloques: `tarjeta` (`oscura`, `morada`, con `.num`, `h3`, `p`), `chip` (`verde`, `oscuro`), `codigo`, `marca`, `caja`;
- variantes de `.diapo`: `centro`, `arriba`.

**Estilo visual.**
- Fondo blanco, títulos negros muy apretados con la palabra clave en `<em>` (serif itálica morada) y acentos verdes USS.
- **Máximo 6–7 palabras por título.** Pon en pantalla las ideas clave, no el texto que lee la voz.
- Cada diapositiva necesita algo visual: código, maqueta, tarjetas, comparación, diagrama SVG o contador.
- Haz que cada elemento aparezca cuando la voz lo nombra (`p()`). No llenes la diapositiva de golpe.
- Todo debe caber en 1440x720. Si no cabe, reduce texto antes de reducir el tamaño de letra (mínimo 19 px).
- No uses imágenes de internet, CDNs ni emojis. Todo va con HTML, CSS y SVG en línea.
- Las animaciones deben ser deterministas: nada de `Math.random`, `setTimeout` ni `Date`.

---

## Diapositivas por plantillas (recomendado para clases nuevas)

En vez de `diapositivas.js`, la clase puede describir sus diapositivas en `clase.json`, en el campo
`"diapositivas": [...]`. Así se editan también desde la web del equipo. Hay una por bloque, y el
bloque que no tiene diapositiva mantiene la anterior. Modelo:
`clases/google-workspace-s1-gmail/clase.json` (usa casi todos los tipos). La web muestra cada una en «Así se verá»
con el mismo dibujo del video. Las guías que sigue la IA de la web para escribirlas están en `web/skills/`.

```json
{ "bloque": "03", "tipo": "comparacion", "kicker": "Los protagonistas", "titulo": "Quién *pide* y quién *responde*",
  "izq": { "etiqueta": "CLIENTE", "titulo": "Pide", "texto": "...", "cuando": "cliente es" },
  "der": { "etiqueta": "SERVIDOR", "titulo": "Responde", "texto": "...", "cuando": "servidor es" } }
```

Tipos de diapositiva y sus campos (`icono` es opcional: uno de la lista `ICONOS` de `motor/diapos-auto.js`;
si falta, el motor elige uno según el texto):
- `portada`: `items` son los chips; `icono` va en el círculo grande.
- `pregunta`: la pregunta o el problema que motiva, en fondo oscuro (`titulo` y `sub`).
- `idea`: `titulo`, `sub` e `icono`.
- `definicion`: tarjeta destacada para un término o el logro de aprendizaje: `titulo`, `sub` (la definición), `icono`, `items` (chips).
- `temario`: hasta 8 temas numerados en dos columnas: `items: [{texto, cuando, icono}]`.
- `lista`: `items: [{texto, cuando, icono}]`. `pasos`: los mismos `items`, en una línea de tiempo.
- `ruta`: los clics dentro de una aplicación, con cursor: `app` (nombre en la barra) e `items` (botones o menús, en orden).
- `flujo`: etapas unidas por flechas: `tarjetas: [{titulo, texto, cuando, icono}]` (2 a 5).
- `codigo`: `codigo` y `archivo` (nombre de la ventana). Sirve también para un texto modelo (una firma, operadores de búsqueda).
- `comparacion`: `izq` y `der` (`etiqueta`, `titulo`, `texto`, `cuando`, `icono`).
- `tarjetas`: `tarjetas: [{titulo, texto, cuando, icono}]` (2 a 4).
- `dato`: `dato`, `titulo` y `sub` (un número entero se anima contando).
- `cierre`: `items` (lo aprendido), `reto` (tarjeta oscura) y `despedida`. Sin `reto`, a la derecha va un trofeo.
- `logo`: despedida con `marca/logo.png` al centro: `titulo` (la frase) y `sub` (la firma).
- `imagen`: `imagen` con la ruta de una lámina del docente (`"laminas/01.png"`). Se ve entera, con un acercamiento lento.
  Opcional `efectos: [{ tipo, caja: [x, y, ancho, alto] en % de la imagen, cuando, bloque }]`, que aparecen cuando la voz
  dice `cuando`: `numero` (enumera un punto y lo enmarca), `foco` (enmarca y oscurece lo demás), `resaltar` (plumón)
  y `zoom` (acerca la cámara). Si la lámina ya trae números, usa `foco` en vez de `numero`.

**Diseño.** En `clase.json`, `"semilla"` (un número) elige el estilo visual de toda la clase y una variante de cada
plantilla, para que las clases no se vean todas iguales. La web la pone al crear la clase y la cambia con «Otro diseño».
`"estilo"` fija el estilo (`vibrante`, `editorial`, `noche` o `pastel`) y `"variante"` en una diapositiva fija la suya
(lista completa en `VARIANTES` de `motor/diapos-auto.js`; por ejemplo, la portada puede ser `icono`, `panel`, `centrada`
o `tipografica`). Una clase sin semilla se ve como siempre: estilo vibrante y la primera variante de cada tipo.

**Transiciones y sonidos.** Cada cambio de diapositiva usa una transición tipo CapCut (`TRANSICIONES` de
`motor/diapos-auto.js`: `deslizar`, `zoom`, `barrido`, `empuje`, `destello`, `circulo`, `glitch`, `giro`). Con semilla,
el motor elige una para toda la clase; `"transicion"` en `clase.json` la fija, y `"transicion"` en una diapositiva cambia
solo esa. Cada cambio suena con un efecto sintetizado en `motor/efectos-sonido.mjs` (sin archivos ni licencias), mezclado
bajo la voz en `salida/audio-video.wav`; `"sonidos": false` los quita. El docente los elige en el editor › Diseño.

Todos aceptan `kicker`, `titulo` (la palabra clave va entre `*asteriscos*`), `sub` y `nota`. Para el
campo `cuando`, usa una palabra que aparezca tal cual en el texto de ese bloque. Si la clase tiene
`"diapositivas"`, el motor ignora `diapositivas.js`. Usa `diapositivas.js` (código) solo si necesitas
algo que las plantillas no ofrecen (maquetas o diagramas especiales).

## Publicar en redes

`motor/redes.mjs` publica el MP4 final en YouTube, Facebook, Instagram y TikTok, ahora o programado (web: Exportar ›
Publicar o programar; conexiones en Ajustes › Redes sociales). YouTube (`publishAt`) y Facebook (`scheduled_publish_time`)
guardan la hora ellos mismos; Instagram y TikTok los publica el estudio a la hora (cola en `publicaciones/cola.json`,
revisada cada minuto por la web). Para Instagram y TikTok se hace `salidas/<clase>-vertical.mp4` (9:16). No publiques
nada sin que el docente lo pida desde la web: publicar es público.

## Láminas propias del docente (imágenes)

Si la ficha dice `LAMINAS PROPIAS: si`, el docente ya hizo sus diapositivas y las dejó en
`clases/<nombre-corto>/laminas/01.png`, `02.png`… (PowerPoint: Archivo › Exportar › PNG; Canva: Descargar › PNG).
No crees diapositivas: **mira cada lámina** y escribe un bloque por lámina, en el mismo orden, explicando
su contenido con tus palabras (20–60 palabras; sin leerla literal ni describir su diseño). En `clase.json` pon
`"diapositivas": [{ "bloque": "01", "tipo": "imagen", "imagen": "laminas/01.png" }, …]`, una por lámina.
La primera lámina lleva el saludo y la última el reto y la despedida. Si una lámina necesita más de 60
palabras, usa dos bloques: el segundo no lleva diapositiva (la lámina sigue en pantalla).

## Avatar

- Por defecto se usa el **robot incluido**: mueve la boca con la voz, es gratis y funciona sin internet.
- Para usar un avatar de HeyGen, Hedra u otro servicio:
  1. Genera la voz con `--solo-voz`.
  2. Sube `salida/voz-completa.mp3` al servicio con la imagen del avatar.
  3. Descarga el MP4 y guárdalo como `clases/<nombre-corto>/avatar.mp4`.
  4. Renderiza de nuevo.

  Si cambias el texto, la voz cambia y hay que regenerar el avatar.

## Voz

El orden de prioridad es (modo `auto`):
1. **`clases/<nombre-corto>/camara.mp4`**: el docente grabado con su cámara. Su video va en el
   recuadro y su audio es la voz. Se respeta la línea de tiempo del video y los bloques se
   detectan por las pausas.
2. **`clases/<nombre-corto>/voz/completa.m4a`**: una sola grabación de corrido, con 2 s de silencio
   entre bloques. El motor la corta sola en los N bloques (busca las N-1 pausas más largas)
   y le quita ruido.
3. **`clases/<nombre-corto>/voz/01.m4a`, `02.m4a`…**: grabaciones por bloque. Reemplazan ese bloque
   de la grabación completa (sirven para corregir un bloque).
4. **Tu voz en esta PC** (Ajustes › Tu voz en esta PC): tu voz clonada con la app VoiceStudio instalada en la PC
   (AGPL-3.0, no se copia su código: `motor/voz-voicestudio.mjs` le habla por su API local `http://127.0.0.1:3900`,
   compatible con OpenAI). Motor `VOICESTUDIO_MOTOR`, por defecto `moss-tts-nano` (Apache-2.0, español, rápido en el procesador de Mac y Windows;
   `voxcpm2` se quitó por lento);
   **no** uses `omnivoice` para la USS (pesos CC-BY-NC). Usa `voces/referencia.wav`; la web crea el perfil y guarda
   `VOICESTUDIO_PERFIL`. Si la app está cerrada, el estudio la abre (Mac y Windows). Sin cuota ni internet; si falla, la clase
   entera sale con la voz local.
5. **Voz gratis de Hugging Face** (Ajustes › Voz Hugging Face). `VOZ_CLONADA_VOZ` elige cuál: `avatar` (por defecto:
   voz de hombre si el avatar es docente hombre, si no de mujer), `mujer` (la que trae el Space), `hombre` (la otra
   del Space) o `propia` (tu voz clonada desde `voces/referencia.wav`, que se graba o sube en la web; si falta, se salta este paso).
   El texto va a un Space de Hugging Face (Chatterbox de español latino, licencia MIT) por su API de Gradio:
   `motor/voz-clonada.mjs`. Parte cada bloque en trozos de hasta 300 caracteres y guarda caché por bloque.
   Cuota diaria de GPU: 2 min sin cuenta, 5 min con `HF_TOKEN` de una cuenta gratis: medido, unos 6 bloques al día.
   Úsala para videos cortos (hasta 6 bloques, ≈1 min). El estudio cuenta los pedidos del día en
   `voces/uso-hugging-face.json` (límite `VOZ_CLONADA_LIMITE`, 6 por defecto) y antes de empezar revisa si la clase
   entra: si no entra, la clase entera sale con la voz local. Con `"voz": { "por_partes": true }` («Avanzar por partes»
   en la web) genera cada día los bloques que entren y, mientras faltan, la clase sale con la voz local.
   Usa una sola cuenta: no rotes cuentas ni IPs.
   Clona solo la voz de quien dio su permiso.
6. **ElevenLabs**, si `.env` tiene `ELEVENLABS_API_KEY` y `ELEVENLABS_VOICE_ID`. Los audios se guardan en
   caché y solo se regenera el bloque cuyo texto cambió, así no se gastan créditos de más.
7. **Azure**, si `.env` tiene `AZURE_SPEECH_KEY` y `AZURE_SPEECH_REGION` (voces de Perú: `es-PE-CamilaNeural`).
   También con caché.
8. **Voz local gratis**: Piper (instalada con `INSTALAR-VOZ-LOCAL`, en `voces/`; voz según el avatar:
   `PIPER_VOZ_HOMBRE`, por defecto `es_MX-ald-medium`, para docente hombre, y `PIPER_VOZ`, por defecto
   `es_MX-claude-high`, para los demás; siempre con más energía que el modelo de fábrica: más rápida, tono +1 semitono
   y más presencia, en `piperArgs()` y `piperFiltro()` de `motor/crear-video.mjs`) o un servidor como Kokoro
   en Docker (`VOZ_LOCAL_URL`). Sin internet ni límite.
9. **Voz del sistema** (macOS `say` / Windows SAPI). Es el último recurso y suena sintética.

Con `--voz=voicestudio`, `--voz=clonada`, `--voz=local`, `--voz=azure`, `--voz=elevenlabs` o `--voz=sistema` se fuerza una. Si la elegida falla,
el motor usa la siguiente para TODA la clase (nunca mezcla voces).

Si el docente graba su voz y el motor avisa que «las pausas no son muy claras» o que un bloque
«dura raro», revisa con `--capturas` que cada diapositiva cambie a tiempo.
Si no cambia a tiempo, pide al docente que regrabe ese bloque como `voz/NN.m4a`.
Las carpetas `voz/`, `camara.*` y `avatar.*` tienen la voz y la cara del docente: nunca las subas a GitHub.

## Mac y Windows

`clases-mac` y `clases-windows` tienen el mismo motor, la misma web y los mismos textos; solo cambian los lanzadores
(`.command` / `.bat`) y `LEEME-MAC.txt` / `LEEME-WINDOWS.txt`. El código ya distingue el sistema (`process.platform`).
Programa en `clases-mac` y, al terminar, corre desde la raíz del repositorio `node sincronizar-windows.mjs --hacer`
(sin `--hacer` muestra qué cambiaría; los textos se adaptan con sus `REGLAS`).
Al entrar, la web avisa lo obligatorio que le falta a la PC (ffmpeg, navegador, IA gratis o voz local) con los pasos
de ese sistema: `requisitos()` en `web/servidor.mjs` y `abrirRequisitos()` en `web/publico/app.js`.

## Prohibido

- Modificar `motor/` para una clase concreta (si encuentras un error del motor, explícalo y propón el cambio).
- Leer, mostrar o copiar el contenido de `.env` (contiene claves privadas), `google-drive-cliente.json` o `drive-token.json`.
- Subir a GitHub `.env`, `node_modules/`, `salidas/` o `clases/*/salida/`.
- Inventar datos, citas o estadísticas.
