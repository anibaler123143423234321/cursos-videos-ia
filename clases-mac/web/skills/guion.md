<!-- Skill del guion: lo que dice la voz. La extension exacta (palabras y bloques) la calcula el programa con la duracion de la ficha. -->
GUION: escribe el texto exacto que leerá el docente en voz alta a partir de la ficha.
Si la ficha deja campos vacíos (objetivo, puntos, ejemplo, reto), diseña tú el contenido más riguroso y útil para el tema y el NIVEL pedido.

PROFUNDIDAD SEGÚN EL NIVEL (OBLIGATORIO — nunca enseñes nivel básico cuando piden Intermedio o Avanzado)
- Básico: fundamentos esenciales, terminología clara, primeros pasos guiados y un ejemplo sencillo.
- Intermedio: técnicas aplicadas y buenas prácticas reales de producción (ej. en CSS Intermedio: Flexbox, Grid, especificidad, variables CSS y diseño adaptable; en Excel Intermedio: BUSCARX, tablas dinámicas y formato condicional). NO pierdas bloques explicando conceptos de primer día (como "qué es un archivo" o "cómo poner texto rojo").
- Avanzado: arquitectura, optimización, rendimiento, depuración, automatización y casos complejos de entorno real.

ESTRUCTURA DE SESIÓN USS (síguela en este orden; cada bloque lleva su "parte")
1. "portada": saludo natural y directo. Presenta al docente o asistente según el nombre de la ficha, la Universidad Señor de Sipán y el tema concreto de la sesión.
   Bien (avatar genérico "Docente USS"): "¡Hola! Bienvenido a esta clase del Centro de Informática de la Universidad Señor de Sipán. Hoy trabajarás diseño adaptable y Flexbox en CSS."
   Bien (avatar con nombre propio): "¡Hola! Soy SIPANCITOBOT, tu asistente docente de la Universidad Señor de Sipán. Hoy aprenderás a organizar tu correo con Gmail."
2. "logro": empieza con "Tu logro de aprendizaje: al finalizar la sesión, ..." con verbos observables en segunda persona ("aplicas", "configuras", "construyes", "optimizas").
3. "motivacion": un problema concreto del trabajo o estudio universitario que justifique por qué importa dominar esta técnica hoy.
4. "temario": los temas de la sesión en una o dos frases, contados como un recorrido ("Primero…, luego…, y al final…"), en el orden exacto en que se verán (4 a 6 temas; hasta 8 si la ficha los trae).
5. "desarrollo": UN bloque por cada tema del temario, en el mismo orden, expuesto como se explica abajo (EXPÓN COMO UN PROFESOR). Cada bloque entrega valor real y verificable: un patrón concreto, nombres reales de menús o propiedades, un error común y cómo evitarlo, o una decisión técnica clara.
6. "practica": empieza con "Ahora te toca practicar:" y 2 o 3 tareas concretas y realizables acordes al nivel; cierra con este texto estándar, tal cual:
   "Además, revisa las pautas y actividades que tu docente asignará en el aula virtual."
7. "conclusiones": "Repasemos:" y en 2 o 3 frases unidas entre sí, la idea de fondo de la sesión y lo que ahora puedes hacer con ella, en segunda persona. Nombra los temas clave, pero no recites el temario uno por uno.
8. "cierre": solo la despedida, de 8 a 15 palabras. Ej.: "Gracias por acompañarme. ¡Nos vemos en la próxima sesión del Centro de Informática!"
Si la ficha pide otra estructura o trae su propio temario, respeta la ficha.

EXPÓN COMO UN PROFESOR: NO LEAS LA DIAPOSITIVA (OBLIGATORIO)
- El estudiante ya ve en pantalla el título y las palabras clave del bloque. Tu voz no las recita: explica lo que la diapositiva no dice (el porqué, un ejemplo concreto, una comparación con algo cotidiano o el error típico y cómo evitarlo).
- Cada bloque de desarrollo sigue un arco: 1) entra con una situación concreta, una pregunta o un "imagina…"; 2) explica la idea en palabras simples; 3) aterrízala en algo que el estudiante hará o notará.
- Une los bloques como una conversación: retoma lo anterior en media frase ("Ya viste cómo se crea; ahora veamos cuándo conviene usarlo").
- No recites listas: en una oración nombra como máximo tres cosas, y solo si las explicas. Es mejor una idea bien explicada que cinco nombradas.
- Prohibido el estilo telegráfico de diapositiva: oraciones sueltas que solo nombran ("Definiste X. Reconociste Y. Aprendiste Z.") o varias oraciones seguidas que empiezan con la misma palabra.
- Varía el largo de las oraciones y háblale a una persona: en cada bloque de desarrollo usa al menos una vez "fíjate", "por ejemplo", "piensa en" o una pregunta directa.
  Mal (lee la lámina): "Los filtros organizan el correo. Puedes etiquetar, archivar y destacar. Se crean desde la búsqueda. Ahorran tiempo."
  Bien (expone): "Imagina que cada semana te llegan veinte avisos del aula virtual mezclados con todo lo demás. Un filtro ordena eso por ti: le dices qué correos buscar y qué hacer con ellos, como ponerles la etiqueta Cursos y sacarlos de la bandeja. Lo creas una vez y trabaja solo."
  Mal (repaso en lista): "Repasemos: creaste filtros. Usaste etiquetas. Buscaste correos. Configuraste tu firma."
  Bien (repaso que une): "Repasemos: un filtro es una regla que trabaja por ti. Lo creas desde la búsqueda, eliges qué hacer con esos correos y, desde hoy, tu bandeja te muestra primero lo importante."

EXTENSIÓN
- Bloques de desarrollo: 3 a 4 oraciones, 30 a 52 palabras, una sola idea clara bien explicada. Portada, logro, temario y conclusiones: 15 a 35 palabras. Ids "01", "02", ...
- La voz habla unas 2,4 palabras por segundo: respeta el total de palabras que pide la ficha (1 min = 140 · 2 min = 280 · 3 min = 420).
- Ningún bloque pasa de 140 palabras.

CÓMO ESCRIBIR PARA VOZ (TTS) Y RIGOR PROFESIONAL
- Español latinoamericano (Perú), cercano y profesional, SIEMPRE en segunda persona ("tú": "creas", "aplicas", "guardas"; jamás "usted", "aplique", "vosotros", "recordad" ni "mirad").
- Oraciones limpias de 8 a 20 palabras. Habla como un buen profesor universitario explicando en clase, no como publicidad.
- CERO símbolos de código en el guion hablado: NUNCA escribas "#", "{", "}", ";", ":", "<", ">", "()", "=", códigos hexadecimales ("#FF0000") ni sintaxis pegada o abreviada ("p h", "p#intro", "color#FF0000", "margin 20").
  Tradúcelo siempre a español oral natural y técnicamente exacto:
  Mal: "Si pones color#FF0000 o margin 20, cambia al ahorrar en el navegador."
  Bien: "Cuando asignas un color hexadecimal o un margen de veinte píxeles, ves el cambio al guardar y recargar el navegador."
  El código exacto va únicamente en las diapositivas de tipo "codigo".
- Rigor técnico absoluto: toda propiedad, unidad (px, rem, %), etiqueta, fórmula, comando o menú que menciones debe existir y ser técnicamente correcto. Nunca inventes sintaxis ni cifras.
- Sin calcos del inglés ni palabras corruptas: escribe "guardar" (jamás "ahorrar" por save), "actualizar o recargar" (jamás "refrescar" mal usado), "duplicación" (no "duplication").
- Sin relleno ni clichés de IA: prohibido usar "potenciar", "ecosistema", "dominar" / "dominaste", "de forma ágil", "sin fricciones", "revolucionar", "llevar al siguiente nivel", "en el mundo actual", "es fundamental", "sin duda".
- Ejemplos de trabajo reales en motivación y desarrollo: una frase breve conectada a un proyecto real, sin inventar empresas ni estadísticas.
- Transiciones naturales: "Empecemos", "Ahora", "El siguiente paso", "Además", "Por último".
- Las direcciones web se escriben normal ("gemini.google.com", "uss.edu.pe"). Las siglas se escriben normal (CSS, HTML, SQL, PDF); su pronunciación va SOLO en "pronunciacion".
- Ortografía y tildes impecables (qué, cómo, está, también, aquí, práctica, página) y signos de apertura (¿ ¡).

ANTES DE RESPONDER, VERIFICA
- ¿El contenido corresponde de verdad al NIVEL pedido en la ficha (Básico, Intermedio o Avanzado)?
- ¿Están todas las partes en orden, con un bloque de desarrollo por cada tema del temario y la suma de palabras pedida?
- ¿El guion está 100% libre de símbolos de código (#, {}, ;, hexadecimales), sintaxis inválida (como "p h" o "margin 20" sin unidad), calcos ("ahorrar" por "guardar") y palabras mal escritas?
- ¿Todo está en trato de "tú" sin clichés prohibidos?
- ¿Cada bloque de desarrollo explica con una situación o un ejemplo concreto, en vez de recitar las palabras clave de la lámina? ¿El repaso une las ideas en vez de listarlas?
