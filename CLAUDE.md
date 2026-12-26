# CLAUDE.md — Calc3D Web (Frontend)

Frontend de Calc3D (Calculadora de Precios para Impresión 3D). Repo pnpm que
contiene `apps/web` (React + Vite + TS) + una **copia** de `packages/shared`.
Idioma de UI/errores y respuestas: **español**.

## shared (copia)

La **fuente de verdad** del paquete `packages/shared` (motor de cálculo puro con
decimal.js + contratos Zod) vive en el repo **calc3d-api**. Aquí hay una **copia**
sincronizable. Antes de tocar el motor o los contratos: **edítalos en calc3d-api**,
y luego trae los cambios con `pnpm sync:shared` (copia shared desde calc3d-api) +
`pnpm test:shared`. **No edites `packages/shared` directamente en este repo**: se
sobrescribe al sincronizar. El front consume el build **ESM** (`dist/esm`) que
Vite importa.

⚠️ **`shared` no es solo el motor: también guarda LA LISTA DE FORMAS DEL VOSEO**
(`packages/shared/src/idioma.ts`, `IMPERATIVOS_DE_VOSEO`, desde shared 0.73.2).
Los dos guardianes de idioma —el de este repo y el de la API— declaraban cada
uno que su lista «es IDÉNTICA en los dos repos (copiada, no importada)» y **nada
lo comprobaba**: coincidían de casualidad (74 formas), y el día que una sumara
una forma el otro repo perdía cobertura con todo en verde. La lista es del
IDIOMA, no del corpus, así que vive en el único artefacto que `sync:shared` ya
mantiene idéntico. `src/idioma.spec.ts` la importa de `@calc3d/shared` y la
re-exporta como `FORMAS_DE_VOSEO`; **`PALABRAS_PERMITIDAS` se queda acá**,
porque esa sí depende del corpus de este repo. El archivo de la lista está
**exento del barrido** (se denunciaría a sí mismo) y es el único exento además
del propio spec, con un test que lo fija.

⚠️ **Al verificar algo de `shared` por mutación desde este repo: los specs
importan del BUILD, no del `src`.** Vaciar una lista en el fuente y correr los
tests da **verde** si no se recompila — el parche está en disco y el artefacto
bajo prueba es el viejo. Hay que `pnpm --filter @calc3d/shared build` entre el
parche y la corrida, y la mutación tiene que **compilar**: si el build falla, el
`dist` se queda con la versión buena y pasa lo mismo.

> ⚠️ **Si cambia la FORMA de una respuesta de la API, se despliega primero la
> API y después el panel.** Se despliegan por separado: un panel nuevo leyendo
> la respuesta vieja se cae al dibujar. Pasó en desarrollo el 2026-09-13 con la
> reposición por color (shared 0.11.0): la pantalla se actualizó en caliente,
> React Query conservaba el resumen viejo sin `brands` y `RestockCard` rompió en
> `g.brands.length`. En local se arregla recargando; en producción no.

## Estructura
- `apps/web` — React + Vite + TS. Tailwind + primitivas propias (`components/ui.tsx`),
  TanStack Query, React Hook Form + Zod, axios con interceptor JWT. **App de un solo
  dueño**: hay login (sin registro público), pero **sin planes/billing/panel admin,
  sin verificación de email ni gestión de equipo** (todo eso se quitó con la capa SaaS).
  - **Sistema visual de marca** — paleta ESTRICTA de 5 colores (tokens en
    `index.css`, claro/oscuro; `brand.*` en `tailwind.config.js`):
    `#000814` (fondo), `#001D3D` (tarjetas), `#003566` (azul primario/bordes),
    `#FFC300` (oro/acento), `#FFD60A` (oro hover, `brand-yellow-hover`). El texto
    usa blanco/gris por legibilidad; rojo/verde/ámbar solo para
    error/éxito/advertencia (ver "Rojo vs ámbar en los avisos"). Fuentes:
    Bricolage Grotesque (display), Hanken Grotesk (texto), JetBrains Mono (cifras).
    Concepto visual: **"panel de precisión"** (oro sobre navy profundo, malla de
    gradiente + textura blueprint, superficies *glass*, profundidad por glow).
    Oro legible: token `--brand-yellow-ink` (claro = oro profundo, oscuro = oro
    brillante idéntico); usar `text-brand-yellow-ink` para texto dorado,
    `bg-brand-yellow` solo para rellenos/acentos.
  - **Capa de efectos / motion** — dependencia `motion` (Framer Motion) +
    `components/effects.tsx`: `NumberTicker` (cifras que ruedan, para KPIs en
    vivo y montos), `Reveal` (entrada con stagger), `SpotlightCard`, `BeamBorder`
    (haz de oro, SOLO para el precio elegido / CTA héroe), `GridPattern`,
    `GoldText`. ⚠️ `BeamBorder` ya no se usa (2026-09-13): en el precio de la
    calculadora el haz asomaba corrido en las esquinas y se reemplazó por un
    borde dorado fijo. Todo respeta `prefers-reduced-motion` (guard JS `useReducedMotion`
    + media query en `index.css`). Utilidades CSS: `.glass`, `.surface-grid`,
    `.text-gold-sheen`; tokens nuevos en `tailwind.config.js` (animaciones
    `shimmer`/`shine`/`glow-pulse`, sombras `glow-sm`/`glow-lg`/`glow-blue`,
    `bg-grid-pattern`/`bg-gold-sheen`). La paleta sigue ESTRICTA: los efectos solo
    explotan los 5 colores de marca, no agregan colores. Las pantallas de auth
    usan `components/AuthShell.tsx` (split panel de marca + form glass).
  - **Fondo animado** — `components/AnimatedBackground.tsx`: campo de partículas
    canvas-2D (navy + destellos oro, líneas tenues estilo blueprint), **sin
    WebGL** a propósito (no castigar el móvil). Se reduce solo en móvil (menos
    partículas, sin líneas), se apaga con `prefers-reduced-motion` y se pausa con
    la pestaña oculta. Montado en `AppLayout` y `AuthShell` (`fixed inset-0 -z-10`).
  - **UI / navegación** — sidebar con grupos en ACORDEÓN (`AppLayout`, desde el
    2026-09-14, decisión del dueño): abrir un grupo cierra el que estaba abierto y
    tocar el abierto lo cierra. El grupo de la página actual se abre solo (también
    al llegar por el buscador o un enlace), y el último abierto se recuerda en
    localStorage `nav-open-group` (la clave vieja `nav-collapsed` ya no se usa).
    **Reorganizado el 2026-10-02**: Finanzas tenía 11 de los 23 ítems, con tres
    que no son dinero. Quedó con Dashboard · Mostrador · Gastos · Encargos ·
    Por cobrar · Caja · Deuda · Metas, y nacieron **OPERACIONES** (Producción),
    **MARKETING** (Publicidad) y **TIENDA** (Tienda · Bandeja, que es trabajo
    entrante y no un catálogo). **Definiciones → CATÁLOGOS**, que es lo que
    tiene adentro y coincide con las rutas `/catalogs/*`.
    ⚠️ **El badge de la Bandeja BURBUJEA al encabezado cuando el grupo está
    cerrado** (`GroupPendingBadge`). Con el acordeón de uno a la vez, "Tienda"
    va a estar cerrado casi siempre y el contador quedaría invisible — y un
    contador que no se ve no avisa de nada, que es justo lo que esa bandeja
    necesita porque se llena sola.
  - **Barras de filtros: SIEMPRE `FilterBar`** (`components/ui.tsx`, desde el
    2026-09-14, decisión del dueño). Toda lista con filtros —las que existen y las
    que se hagan— los pone dentro de `<FilterBar>`, NUNCA en un `flex-wrap` suelto
    con anchos fijos: en el teléfono quedaba un control por fila, cada uno de un
    ancho distinto. En el teléfono es una grilla `auto-fit` de ~9rem por columna
    (dos por fila); desde `sm`, en línea. Reglas: cada control con
    `w-full sm:w-XX`; el buscador, un control que quede solo en su fila y el
    `DateRangePicker` (envuelto en `<div className="col-span-full sm:col-span-1">`)
    van con `col-span-full`. `DateRangePicker` ya ocupa el ancho disponible hasta
    `sm`. Si la fila también lleva `Stat` de totales, van en
    `grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto`. Usan `FilterBar`:
    Catálogos, Ventas, Gastos, Compras de filamento, Publicidad y Stock del mes.
  - **KPIs que no se cortan** (2026-09-14) — la cifra de `Stat` escala con el ancho
    de SU tarjeta (`container-type: inline-size` + `font-size: clamp(1.125rem,
    13cqi, 1.875rem)`), no con la ventana: con `text-2xl` fijo, "$103.56" se cortaba
    en una tarjeta de media pantalla de teléfono. No volver a ponerle un tamaño fijo.
  - **Gráficos con nombres largos: barras HORIZONTALES** (`CampaignCharts`,
    2026-09-14) — el nombre va a la izquierda en un renglón (tick propio: el de
    Recharts parte el texto al ancho del eje), cortado a 16 letras con el nombre
    entero en el tooltip, y el alto crece con las filas. En vertical los nombres
    se inclinaban y se encimaban en el teléfono. Un texto de opción de filtro
    tiene que entrar en media fila de teléfono: "Plataforma: todas", no "Todas las
    plataformas".

### Generador 3D: un ítem del menú que NO navega (2026-12-01)

El generador de archivos `.3mf` es un **servicio aparte** (repo privado
`calc3d-generador`, Python). El panel solo lo abre: ítem «Generador 3D» en
Operaciones, junto a Producción. Spec:
`calc3d-api/docs/superpowers/specs/2026-12-01-generador-3d-en-el-ecosistema-design.md`.

- **Es el único ítem del menú que es un `<button>` y no un `NavLink`**: lleva
  `onSelect` en `navGroups` (su `to: '#generador-3d'` es solo la clave) y
  `NavItem` lo dibuja como botón, con `aria-label` «… (se abre en otra pestaña)».
- `features/generator/abrirGenerador.ts` pide un pase a `POST /generator/pass` y
  carga la URL en una pestaña nueva. **El panel no le manda su token al
  generador**, y el pase no se guarda en ningún lado.
- ⚠️ **La pestaña se abre ANTES de pedir el pase**, en el mismo clic
  (`window.open('', '_blank')`), y la URL se le carga después. Al revés, el
  navegador la trata como ventana emergente y la bloquea: el clic no hace nada y
  no hay error en ningún lado. Si igual la bloquea, avisa y **no gasta un pase**.
- ⚠️ No se usa `noopener` (con él `window.open` devuelve `null`): se pone
  `opener = null` a mano antes de navegar.
- Sin `GENERATOR_URL` en la API, el endpoint responde 503 y el toast muestra su
  mensaje.
- Tests: `features/generator/abrirGenerador.spec.ts` (7) y
  `components/AppLayout.generador.spec.tsx` (6, el CABLEADO; exporta
  `SidebarContent` para eso). Por mutación, quitar la llamada del `onClick`
  tumba 1 de pantalla y ninguno de función.
- ⚠️ **Verificarlo en el panel del escritorio de Claude no se puede con un clic
  propio**: ese panel bloquea toda pestaña que no abra el usuario. El 2026-12-01
  se verificó el resto del flujo cargando el pase a mano en la pestaña del
  generador (sesión creada, pase borrado de la barra, `.3mf` generado). **El clic
  que abre la pestaña lo tiene que probar una persona.**
- ⚠️ Con el grupo «Operaciones» CERRADO el botón sigue en el DOM pero recortado
  (como todos los ítems de un grupo cerrado): un clic automatizado por
  coordenadas le pega a otra cosa. Abrir el grupo primero.

### Fechas: guardar en UTC, preguntar "qué día es hoy" en LOCAL

Las dos cosas conviven en el proyecto y confundirlas ya rompió dos pantallas.

- **Guardar y formatear** una fecha ya guardada (entrega, conteo del mes) va en
  **UTC**: se almacenan a medianoche UTC, y formatearlas en la zona local
  imprimía el día ANTERIOR (`documents/document-format.ts` en la API).
- **Preguntar qué día es hoy** va en la zona **LOCAL**, con
  `todayKey()` / `currentMonthKey()` de `lib/today.ts`.

⚠️ **`new Date().toISOString().slice(0, 10)` NO es "hoy"**: es hoy en UTC. En
Venezuela (UTC−4) eso significa que **desde las 20:00 la app cree que ya es
mañana**. Se detectó el 2026-09-07 en el calendario, que marcaba el 8 siendo las
20:45 del 7, y estaba en SIETE lugares: el calendario, la fecha por defecto de
un abono y de un pago de préstamo (quedaban fechados al día siguiente), el mes
en curso del Dashboard y de Metas (el último día del mes saltaban al siguiente),
la fecha de una campaña nueva y el nombre del archivo del reporte.

⚠️ **El backend ya NO acepta un día que no existe en NINGÚN campo de fecha**
(shared 0.41.0 las ocho puertas de dinero, 0.42.0 las tres que faltaban:
`startDate`/`endDate` de campaña, `startDate`/`nextDueDate`/`closedAt` de
préstamo y `deliveryDate` de un encargo). `'2026-02-30'` devuelve **400** con
"Ese día no existe en el calendario" en vez de guardarse corrido al 2 de marzo.
**El panel no hubo que tocarlo**: ya mandaba `AAAA-MM-DD` o `null` en todos
(`<Input type="date">`, `todayKey()` o `.slice(0, 10)`). Lo que esto implica
para una pantalla nueva: un campo de fecha va con `<Input type="date">` y se
manda `valor || null` si es opcional — **nunca** un `''` ni un ISO con hora,
porque los dos los rechaza el servidor. `null`/ausente sí, en los opcionales.
⚠️ Y cuidado con una excepción: `startDate` de campaña y `date` de las puertas
de dinero son **obligatorios**, así que vaciar ese input manda `''` y la
petición falla con 400 — el formulario tiene que exigirlo antes de enviar.

### El rango de un mes: `rangoDeMes`, y nunca el día 31 a mano

El Dashboard armaba el rango del mes en curso como
`{ from: `${mes}-01`, to: `${mes}-31` }`. **El 31 no existe en cinco meses del
año**, y la API hace `new Date(`${to}T23:59:59.999Z`)`: en febrero ese tope se
corría al **3 de marzo**, así que la tarjeta del punto de equilibrio venía
contando hasta tres días del mes siguiente como ingresos "del mes" — con un
número que seguía siendo plausible, que es por lo que nadie lo vio.

- Un rango de mes se arma **siempre** con `rangoDeMes(mes)` de
  `features/finance/DateRange.tsx` (el día 0 del mes siguiente es el último
  del mes pedido). **El preset "Este mes" usa esa misma función**: con dos
  definiciones, el día que una cambie el Dashboard y el filtro dirían cosas
  distintas sobre "este mes".
- ⚠️ **Desde shared 0.47.0 esto ya no es solo un número mal contado: es un
  400.** `RangoQuerySchema` valida el calendario en `?from&to` de `/sales`,
  `/expenses`, `/orders/payments` y `/filament/purchases`. Un `-31` inventado
  tumba la tarjeta en vez de pasar inadvertido.
- Los cuatro constructores de params del panel **filtran por verdad**
  (`if (range.from) p.from = range.from`), así que con el preset "Todo" el
  parámetro no viaja: eso es lo que se midió antes de apretar el servidor, y
  es por lo que el schema acepta "sin rango" pero no un día inventado. Un
  filtro nuevo manda **`AAAA-MM-DD` o nada** — nunca `''` ni un ISO con hora.
- Tests: `features/finance/rango-de-mes.spec.ts` (6, con el barrido de los 24
  meses de un año común y uno bisiesto). Por mutación, devolver el día 1 del
  mes siguiente tumba 5 de 6 — el que aguanta es justo el del barrido, porque
  el 1º **sí** existe en el calendario: para eso está el test de "el último
  día del mes, no el primero del siguiente".

### Regla de overlays (IMPORTANTE)
- **NO usar `AnimatePresence` para overlays con hijo condicional; renderizar
  condicional directo.** Un hijo directo SIN `key` NO se desmonta al cerrar (el
  overlay se queda abierto). Se resuelve con **render condicional directo**
  (`if (!open) return null`) conservando la animación de entrada. Afectó a
  `CommandPalette` y al **drawer móvil de `AppLayout`** (backdrop y X no cerraban).

### Regla de `sticky` y `overflow` en el layout (IMPORTANTE)

El header del panel (`AppLayout.tsx`) está declarado `sticky top-0` desde el
split del repo y **no se pegó nunca, en ninguna pantalla**: se iba con la página
al scrollear. Arreglado el 2026-10-05.

- **`overflow` distinto de `visible` en UN eje hace que el otro compute `auto`**,
  y eso convierte al elemento en **contenedor de scroll**. Un `sticky`
  descendiente se ancla a ESE contenedor, no al viewport. Como `<main>` es
  `min-h-screen` y crece con el contenido, **nunca scrollea él mismo** (el que
  scrollea es el documento), así que el header se iba con la página.
- **La solución es `overflow-x-clip`, no `overflow-x-hidden`.** `clip` recorta
  igual pero **no crea scrollport**, así que el `sticky` vuelve a anclarse al
  viewport.
- ⚠️ **`clip` obliga a poner `min-w-0` a mano.** Era `hidden` quien le suprimía
  al flex item su `min-width: auto`; `clip` no lo hace. Sin `min-w-0`, `<main>`
  crece hasta el ancho intrínseco de su contenido (medido: **512 px en /cash y
  481 en /loans** con viewport de 375) y el desborde que antes se recortaba pasa
  a ser **scroll horizontal de toda la página**. Es el error fácil de cometer al
  "arreglar" esto.
- ⚠️ **Ese `overflow-x` SÍ está tapando desborde real**: `/loans` tiene una tabla
  con `min-w-[26rem]` (416 px) y `/settings` botones que llegan a 528 px, con
  viewport de 375. No lo saques "porque no hace falta".
- **Piso de navegador**: `overflow: clip` es Chrome/Edge 90+, Firefox 81+,
  **Safari 16+** (2022). En Safari viejo la declaración se descarta y esas dos
  pantallas scrollean de lado; se degrada, no se rompe. No hay `browserslist`
  declarado en el repo.
- ⚠️ **Para medir scroll hay que forzar `behavior: 'instant'`.** `index.css` pone
  `html { scroll-behavior: smooth }`, y un `window.scrollTo(0, N)` seguido de una
  lectura inmediata devuelve **`scrollY: 0`** — parece que la página no scrollea
  y no es cierto. Perdí dos mediciones así.
- **El panel del escritorio de Claude no scrollea nunca** (renderiza a altura
  completa) y sus capturas salen en negro a tamaño móvil: esto se verifica con
  un Chrome real (Playwright), no con el pane.
- Verificado tras el arreglo en **17 rutas a 375×812 y 9 a 1440×900**: cero
  desborde horizontal, header pegado en las 14 que scrollean, y la sidebar
  (`sticky h-screen`, que sí funcionaba) sin cambios.

### Primitivas y patrones UX (`components/ui.tsx`, `overlays.tsx`)
- **`Select` de marca** — sobre `@radix-ui/react-select` (popup propio temable;
  adiós a la lista nativa del SO que rompía el oscuro). Es **drop-in** del
  `<select>` nativo (acepta `value`/`onChange(e.target.value)` + hijos `<option>`);
  Radix prohíbe `value=""`, se mapea a un centinela interno. En forms RHF usar
  `Controller` (no `register`).
- **`NumberInput`** — campo numérico con buffer de texto (arranca vacío en 0, se
  puede borrar). Úsalo para TODO input numérico; en formularios RHF (catálogos) se
  integra con `Controller`.
- **`Textarea`** — área de texto de marca (2026-11-10). Existe por la misma
  razón que `NumberInput`: el único `<textarea>` suelto del panel (la
  descripción de una ficha de la tienda) vivía dentro de un `Field` y **no tenía
  nombre accesible**, porque un `<textarea>` crudo no sabe nada del contexto.
  Úsala para TODA área de texto.
- ⚠️ **Los tres campos de texto (`Input`, `NumberInput`, `Textarea`) toman el
  nombre de su `Field`**, igual que los desplegables: ver «Nombre accesible» en
  la sección de Compras. Un control CRUDO (`<input>` a mano, como el de
  `ProductionCard`) tiene que llamar a `useEtiquetaDeCampo()` él mismo.
- **`Combobox`** (`components/Combobox.tsx`) — select con búsqueda + "Crear «X»",
  SIN deps nuevas (dropdown propio con outside-click). La marca, tipo y color del
  **filamento** lo usan; las opciones viven en una lista administrada aparte
  (backend `catalog-options`). En `config.ts` el campo es `type:'combobox'` +
  `optionsKind`. A11y: navegación por flechas + `aria-activedescendant` + roles.
- **`ProgressBar`** — la barra de avance del proyecto (`value` 0..1, `tone`
  gold/success/danger). ⚠️ Su riel lleva **borde**, no solo fondo: con
  `bg-muted` queda del mismo color que la tarjeta en oscuro (los dos son navy)
  y una barra en **0 % no se ve nada**, con lo que la fila parece rota en vez de
  "todavía en cero". Pasaba en las impresoras sin reponer y en los meses futuros
  de Metas. Usarla siempre en vez de escribir el div a mano.
- **`FieldGrid`** — la grilla de TODO formulario con campos lado a lado (desde
  el 2026-09-13, en las 19 grillas de la app). Pone tantas columnas como entren
  con un ancho mínimo por campo y baja el que no cabe: mira el ancho
  DISPONIBLE, no la ventana. **No usar `grid-cols-2` ni `sm:`/`lg:grid-cols-N`
  para campos.** Dos fallas que reemplazó:
  - Los modales usaban `grid-cols-2` **sin breakpoint**: en un teléfono, dos
    columnas de ~150 px con las etiquetas partidas.
  - En la calculadora `lg:grid-cols-4` se activaba aunque el formulario
    compartiera el ancho con el panel del precio.
  El `min` va según la etiqueta MÁS LARGA de esa grilla, con su "Obligatorio":
  **`11rem` en un modal** (`Dialog` es `max-w-md`; así entran dos columnas en PC
  y una en el teléfono) y el default de `15rem` en una página. Las etiquetas
  de `Field` no se parten, y si igual no entran se cortan con "…" y el texto
  completo va en el `title`. Un campo a todo el ancho va en un div
  `col-span-full` — **nunca `col-span-2`**: con una sola columna crea una
  columna fantasma y desborda.
- **`Checkbox`: el foco se dibuja en la CAJA** (2026-10-11). El `input` va
  `peer sr-only` —mide 1px y está recortado, así que su anillo de foco no se
  ve— y la caja es un `<span>` al lado: el foco visible sale de una regla
  **`peer-focus-visible:`** sobre ese span. Hasta ese día no existía y navegando
  por teclado **no se veía dónde estaba el foco** en ninguna de las 7 casillas,
  incluido el «Recuérdame» del login.
  - El anillo es **el mismo de `Button`** (`ring-2 ring-ring` + `ring-offset-2
    ring-offset-background`), no uno propio: un checkbox enfocado tiene que
    verse como cualquier otro control enfocado. Con offset y no pegado al borde
    —como los campos de texto— porque la caja mide 20px y marcada se rellena de
    azul: ahí dentro el anillo se perdería.
  - ⚠️ **`peer-*` compila a un selector de hermano (`~`) y no mira hacia
    atrás**: si el input se envuelve en un div o se manda después del span, el
    anillo se apaga **sin que nada falle**. Lo fija
    `components/Checkbox.foco.spec.tsx` (lo único que jsdom puede ver de esto).
- **Skeletons** — `Skeleton`/`TableSkeleton`/`PageSkeleton` (ya NO queda texto
  "Cargando…") y `EmptyState` (ícono + descripción + acción/CTA). Úsalos en listas.
- **Dialog** — limita el alto a `100dvh` y scrollea el cuerpo (los modales no se
  salen de pantalla). Modales con `<form onSubmit>` + botón `type="submit"` dan
  **Enter=Guardar**; el primer input lleva `autoFocus`.
- **Encargos = TRES pestañas en la URL** (2026-10-02): `/orders` (Lista),
  `/orders/calendario` y `/orders/por-cobrar`. Las tres leen `useOrders()`: son
  vistas del MISMO dato, no pantallas hermanas. `/calendar` y `/receivables`
  quedan como redirect. El **filtro de fecha vive solo en Lista**, con selector
  entrega/creación y un aviso clickeable para los encargos **sin fecha de
  entrega** (ocultarlos en silencio es perder justo el pedido que más fácil se
  olvida). Las líneas de artículo van SIEMPRE con
  `features/orders/OrderLinesEditor` (encabezados una vez en escritorio,
  bloques con etiqueta en móvil, `aria-label` por input, subtotal y total en
  vivo): antes eran dos `spinbutton` sin nombre y se creaba un encargo sin ver
  cuánto sumaba. Lo usan "Nuevo encargo" y "Editar artículos" del detalle.
- **Encargo = pedido (2026-09-14, shared 0.16.0)** — la pantalla `/orders` se
  llama **Encargos** en todo el panel (menú, títulos, botones, Dashboard,
  Calendario, Por cobrar, Campañas, Producción, bandeja de la tienda). Ventas es
  SOLO mostrador: el formulario ya no tiene "Tipo" y la API rechaza `ENCARGO`. Su
  tarjeta "Cobrado de encargos" = abonos del periodo + ventas ENCARGO viejas
  ("Encargo anterior": historial semanal del Excel, sin detalle). No volver a
  ofrecer "encargo" como tipo de venta: se contaba dos veces con el pedido.
- **Filtros = SELECTS, no buscador de texto** (decisión del dueño, 2026-09-14). Las
  listas filtran con `Select` sobre valores cerrados (Pedidos: Estado/Cliente;
  Contactos: Tipo/Ciudad; Catálogo: Nombre; Tienda: Categoría/Estado; Compras de
  filamento: Filamento/Proveedor; Gastos: Tipo/Proveedor **+ dos casillas**;
  Stock: Color/Marca/Tipo/Estado). Opciones con
  `uniqueSorted` (`lib/utils.ts`) y siempre un **valor "seguro"**: si lo guardado ya
  no existe, cae a "todos" (si no, select en blanco y lista vacía). **Única
  excepción: Contactos** lleva `SearchInput` solo por nombre y teléfono (por
  dígitos), además de Tipo/Ciudad — en un directorio se busca a alguien puntual.
  En el resto de las listas no reintroducir buscadores de texto.
- **Ordenar / recordar filtros / móvil** — `SortHeader` (cabecera `<th>` ordenable); hooks `lib/useSortable.ts`
  (orden client-side por `keyof T`, texto locale es+numeric) y
  `lib/usePersistentState.ts` (useState espejado a localStorage). El filtro de fechas
  `useDateRange(initial, persistKey?)` + `DateRangePicker` viven en
  `features/finance/DateRange.tsx` (usan `usePersistentState` para recordar el rango).
  Patrón **tabla↔tarjetas**:
  `<div className="hidden md:block">` con la tabla + `<div className="md:hidden
  divide-y">` con tarjetas apiladas. **Detección de duplicados** al crear por nombre.
- **`CommandPalette`** (`components/CommandPalette.tsx`) — **buscador global
  ⌘/Ctrl-K** (montado en `AppLayout` + `CommandPaletteButton` en el header).
  Client-side sobre listas ya cacheadas (fetch PEREZOSO: queries `['clients']/
  ['orders']/['quotes']/['products']/['campaigns']` sólo corren al abrir por 1.ª
  vez, reusando caché de TanStack); filtra sin acentos (`normalize('NFD')`), navega
  al resultado. Teclado: flechas + Enter + Esc; roles `combobox`/`listbox`/`option`.
- **`OnboardingChecklist`** — checklist de primeros pasos en el Dashboard, DERIVADO
  de datos reales (material/impresora/presupuesto/venta-o-pedido), descartable
  (localStorage `onboarding-hidden`), desaparece solo al completar los 4.
- **Descarga autenticada** reutilizable: `downloadFile()` en `lib/api.ts` (token en
  header, blob — nunca en URL).
- **Tema claro/oscuro**: `theme/ThemeProvider.tsx` (estado + clase en `<html>`) +
  `components/ThemeToggle.tsx` (botón). Los tokens de marca traen valores claro/oscuro.
- **Toasts**: `components/toast.tsx` monta un `Toaster` sobre **`sonner`**; úsalo para
  notificaciones de éxito/error (no `alert()` nativo).
- **Contraste (auditoría AA)**: única falla histórica = `--success` claro sobre
  blanco (4.09:1) → se oscureció a `152 55% 32%` (5.01:1). El resto pasa AA.

#### El aviso de conciliación era un CALLEJÓN SIN SALIDA (2026-11-17, shared 0.102.0)

El servidor corta con **400** toda operación que mueva el saldo con fecha igual
o anterior a una conciliación de caja (ver el `CLAUDE.md` de la API, «CARGAR CON
FECHA VIEJA…»). Es un candado **BLANDO**: el cliente reintenta con
`confirmoConciliacion`. **El panel nunca implementó esa otra mitad.**

Medido antes del arreglo: `confirmoConciliacion` aparecía en **0 archivos** de
`apps/web/src`. Las puertas hacían `catch { notify.error(apiErrorMessage(e)) }`,
así que salía un toast que decía «vuelve a intentarlo confirmando» y **no había
con qué**: reintentar daba el mismo toast y el movimiento no se guardaba nunca.
Caso real del dueño: abono del encargo #56, $11, del 16/11, con una conciliación
confirmada de ese mismo día.

- **UNA sola definición: `features/cash/aviso-de-conciliacion.tsx`.** Dos formas,
  porque hay dos clases de puerta:
  - `useAvisoDeConciliacion` + `<AvisoDeConciliacion>` — para los FORMULARIOS: la
    píldora ámbar con el texto del servidor y **«Guardar igual»**, dentro del
    mismo diálogo. El formulario sigue editable (cambiar la fecha a una posterior
    es la otra salida legítima).
  - `useBorrarConAvisoDeConciliacion` — para BORRADOS y ANULACIONES, que ya
    cerraron su `confirm()` y no tienen diálogo donde poner la píldora: contesta
    con una **SEGUNDA confirmación** («Borrar igual» / «Dejarlo así»). Sin ella
    esas puertas eran el mismo callejón con otro disfraz.
- ⚠️ **El texto es del SERVIDOR**, no se reescribe acá: lo escribe
  `mensajeDeConciliacionAfectada` en `shared` y es el único que sabe qué
  conciliaciones y en qué estado. Hay un test de código que lo exige.
- ⚠️ **El 400 se reconoce por la clave `conciliacionesAfectadas`, NO por el
  texto** (el mensaje está escrito para una persona y cambiarlo no debe apagar el
  botón). Esa clave la definen `cuerpoDeAvisoDeConciliacion` /
  `leerAvisoDeConciliacion` de `shared`, las dos mitades en el mismo archivo.
- ⚠️ **El flag viaja en el CUERPO al crear o editar y en la QUERY al borrar**
  (un DELETE no lleva cuerpo; la API lo valida con
  `ConfirmoConciliacionQuerySchema`). Mandarlo en el lugar equivocado deja al
  servidor sin verlo: el 400 vuelve y «Guardar igual» parece roto.
- ⚠️ **Va en ÁMBAR y en PÍLDORA** (ver «Rojo vs ámbar»): es un hecho LEGÍTIMO que
  se puede guardar, y varias de estas puertas tienen cifras en oro al lado —el
  ámbar y el oro miden **1.04:1** entre ellos—, así que el borde y el fondo lo
  separan por FORMA. Medido en Chrome: `rgb(147,95,6)` con borde de 1px y fondo
  al 10 %, o sea que las clases **sí se emiten** (la trampa de `Goals.tsx`).
- ⚠️ **La píldora va ARRIBA de la fila de botones, nunca DENTRO.** En
  `ExpenseModal` quedó dentro del `flex` y se metió **entre «Cancelar» y
  «Guardar», encimándolos**. Ningún test de jsdom lo ve: se encontró con una
  captura en un Chrome real.
- **Las puertas son 13**, y **tres las encontró el guardián de código, no la
  revisión a mano**: corregir quién pagó un gasto (`PATCH /expenses/:id` desde el
  desplegable de la tabla) y corregir y borrar una compra de filamento
  (`EditarCompra`). ⚠️ **Recibir una línea de factura NO pasa por el candado** —la
  plata ya se contó al abonar— y por eso no lleva el flag.

| Puerta | Pantalla | Forma |
|---|---|---|
| Abono de encargo (crear / borrar) | `OrderDetail` | píldora / 2.ª confirmación |
| Venta de mostrador (crear, corregir / borrar) | `Sales` | píldora / 2.ª confirmación |
| Gasto suelto (crear / borrar) | `ExpenseModal`, `Expenses` | píldora / 2.ª confirmación |
| Compra de filamento o insumo (crear) | `ExpenseModal` (`with-definition`) | píldora |
| Compra de filamento (corregir / borrar) | `EditarCompra` | píldora / 2.ª confirmación |
| Quién pagó un gasto | `Expenses` (desplegable de la fila) | 2.ª confirmación |
| Abono de compra | `Purchases` | píldora |
| Anular factura / anular abono de compra | `Purchases` | 2.ª confirmación |
| Pago de préstamo | `Loans` | píldora |
| Movimiento de caja (anotar / borrar) | `Cash` | píldora / 2.ª confirmación |

- **Tests**: `features/cash/aviso-de-conciliacion.spec.tsx` (7, la pieza única,
  las dos formas), los de cableado por pantalla
  (`OrderDetail.conciliacion`, `ExpenseModal.conciliacion`,
  `puertas-de-conciliacion`) y el **guardián de código**
  `features/cash/conciliacion-puertas.codigo.spec.ts` (4).
- ⚠️ **El guardián tiene DOS mitades y la segunda faltaba, con el test verde.**
  La primera mira las llamadas `api.post/patch/delete` a una ruta vigilada. Pero
  las puertas de react-query no llaman a `api.*` en la pantalla: llaman a
  `algo.mutateAsync(...)`, y el `api.*` vive en `features/<x>/api.ts`, **donde el
  flag SÍ aparece** —está en la firma del hook—. Medido por mutación: cambiar la
  llamada de Caja por `borrarMovimiento.mutateAsync({ id: m.id })` compilaba,
  pasaba el lint y dejaba los otros tests en verde. La segunda mitad exige que
  quien llame a un hook que ACEPTA el flag se lo pase.
- ⚠️ **No correr `prettier --write` sobre `src` entero.** El repo tiene
  `printWidth: 100` pero el código commiteado NO está formateado con él: una
  pasada global reformatea **~110 archivos** que no tienen nada que ver con el
  cambio y vuelve el diff irrevisable. Formatear solo lo que se toca, a mano.

#### Rojo vs ámbar en los avisos (2026-10-11, decisión del dueño)

Había **dos clases de aviso pintadas del mismo rojo**: el que frena y el que
solo advierte. Con el mismo color para las dos cosas, **el color no informa
nada** — si el rojo aparece también cuando podés seguir, deja de querer decir
"pará".

- **`destructive` (rojo) = te FRENA o algo YA está mal.** El servidor va a
  rechazar lo que estás por guardar y el botón queda apagado (`SIN_SALDO` del
  diálogo de abonar, las líneas sin precio de una factura nueva), o es un
  hecho consumado: un fetch que falló, un `apiErrorMessage`, un descuadre
  entre el detalle y su línea, plata que falta en la cuenta.
- **`warning` (ámbar) = se puede guardar, pero mirá esto.** La operación es
  legítima y se registra igual (abonar de más, el saldo a favor que salta de
  una factura a otra, un contador de horas que retrocede, la atribución
  opcional del faltante de caja), o ya ocurrió y **no fue un error** (pagaste
  de más, sacaste más de lo que pusiste).
- **Un HECHO CONSUMADO y LEGÍTIMO también va en ámbar** (decisión del dueño,
  2026-10-11). Que algo ya haya pasado no lo vuelve rojo: lo que decide es si
  **fue un error**. Pagar de más genera saldo a favor —una función que la app
  soporta a propósito— y sacar más de lo que pusiste es retirar ganancia.
  Ninguna de las dos es una falla, así que van en ámbar aunque no haya nada
  que guardar. Rojo queda para el hecho consumado que **sí** es un error: un
  fetch que falló, un descuadre, plata que falta sin explicación.
- ⚠️ **Una CIFRA en rojo NO entra en esta regla y no se toca**: un saldo
  negativo, un markup bajo cero, un descuadre. Ahí el rojo ya significa otra
  cosa ("está en negativo"), no "bloquea". Tampoco entran los íconos de borrar,
  los `variant="destructive"` ni los `tone: 'destructive'` de las
  confirmaciones de borrado. La frontera con el punto anterior es el TEXTO: una
  frase ("Pagaste $15,00 de más") es un aviso aunque viva en un renglón de
  cifras; un monto pelado es un dato.
- ⚠️ **EL ÁMBAR Y EL ORO DE MARCA SON EL MISMO COLOR, y eso ya rompió un
  aviso.** `--brand-yellow-ink` claro es `40 100% 30%` y `--warning` claro es
  `38 92% 30%`: medidos en pantalla, `rgb(153,102,0)` contra `rgb(147,95,6)`
  — **1.04:1 entre ellos**, o sea indistinguibles. En el renglón de totales de
  Compras, "Pagaste $X de más" en ámbar **se fundía con la cifra de `Falta`**,
  que va en oro justo antes; en rojo se distinguía. Por eso ese aviso va en
  **píldora** (borde + fondo), que lo separa por FORMA y no por tono. **Antes
  de poner `text-warning` suelto, mirá si hay oro de marca cerca**: si lo hay,
  el color solo no alcanza.
- ⚠️ **Dos excepciones DOCUMENTADAS que se quedan en rojo aunque no frenen**, y
  no son descuidos: el estado `LOW` de la calculadora (`ResultPanel`, ver "La
  calculadora") y el precio bajo el costo de una ficha de la tienda. Las dos por
  la misma razón: bajar el precio sin darse cuenta es el error que más caro
  sale, y un aviso tibio es justo lo que un panel bonito esconde.
- El token y sus contrastes medidos viven en `apps/web/src/index.css`, al lado
  de `--success`. ⚠️ **El ámbar hay que oscurecerlo**: `amber-600` (#d97706), el
  que la app venía usando a mano en ~20 lugares, da **3.18:1** sobre blanco y no
  pasa AA como texto. `--warning` claro es `38 92% 30%` (5.40:1 sobre la
  tarjeta, 4.72:1 sobre `bg-warning/10`) y oscuro `38 95% 56%`, con
  `--warning-foreground` navy —no blanco— porque sobre un ámbar brillante el
  blanco da 1.9:1.
- ⚠️ **El token llegó tarde: `pages/Goals.tsx` ya usaba `border-warning/50
  bg-warning/10 text-warning` para su aviso de temporada, y `warning` NO estaba
  registrado en `tailwind.config.js`.** Tailwind no genera una clase de un color
  que no existe, así que esas tres clases **no se emitían** y el aviso salía
  **sin color ninguno** — sin borde, sin fondo y en el gris del texto normal.
  Nada fallaba: ni el build, ni los tipos, ni los tests (jsdom no aplica CSS).
  Medido comparando el CSS generado con el `tailwind.config.js` de HEAD contra
  el nuevo. Es el modo de fallar de esta familia de cambios: **si agregás una
  clase de color, verificá que salga en el CSS compilado**, no que compile.
- ⚠️ **Los `amber-*` sueltos de Tailwind siguen ahí** (Dashboard, Purchases,
  Store, CampaignDetail, `Badge variant="warning"`): no se migraron en este
  cambio y **no pasan AA como texto en claro**. Lo nuevo va con el token; si
  tocás uno de esos, pasalo a `warning` de paso.

### La calculadora (UNA pantalla, `features/calculator/`)

> Reescrita el **2026-09-06** (shared **0.7.0**) siguiendo la hoja "Costeo" del
> Excel de Banano Lab. Antes era un wizard de 5 pasos; ya no existe.
> Spec: `calc3d-api/docs/superpowers/specs/2026-09-06-calculadora-una-pantalla-design.md`.

- **Archivos**: `CalculatorProvider` (estado + cálculo en vivo `POST /calc`),
  `CalculatorScreen` (layout), `sections.tsx` (las 8 secciones de entrada, en el
  orden del Excel; "Luz" se separó de "Máquina"), `ResultPanel` (el precio y su semáforo), `analysis.tsx`
  (comparador de redondeos, mayoreo, producción), `parts.tsx` (bloques
  reutilizables). **`Wizard.tsx` y `steps/` fueron eliminados.**
- **Layout** (cambió el 2026-09-13): formulario ARRIBA y a todo el ancho, el
  panel de precio DEBAJO; en móvil el precio sigue ARRIBA del formulario.
  Después: redondeos, mayoreo y producción. Antes el precio iba en una columna
  `sticky` a la derecha, que no servía —con el cobro en bolívares y el desglose
  el panel mide más que la pantalla— y dejaba cada campo de ~150 px.
- **Grillas de campos: `FieldGrid`** (`components/ui.tsx`), no
  `sm:`/`lg:grid-cols-N`. Pone tantas columnas como entren con un mínimo por
  campo (15rem) y baja el que no cabe; las etiquetas no se parten, así que los
  inputs de una fila quedan alineados. `Field` fija además el alto de la fila de
  la etiqueta: la insignia "Obligatorio" la hacía ~5 px más alta que la del
  campo vecino. Un control que no es input (el interruptor de la luz) va dentro
  de un `Field` con un contenedor `h-10`, el alto de un input.
- **Datos OBLIGATORIOS del trabajo** (los da el laminador, no los catálogos):
  unidades, **gramos de la tanda**, precio del rollo y horas de impresión. Van con
  `RequiredTag` + `REQUIRED_INPUT`, y `missing` (del provider) bloquea guardar.
- **La impresora NO se puede apagar; la LUZ sí, y arranca apagada**
  (2026-09-13). Sin máquina no hay pieza, así que desgaste y horas de la tanda
  cuentan siempre: el interruptor que la quitaba del cálculo se eliminó. La
  electricidad es su propia sección ("Luz", con el consumo en kW y la tarifa)
  y solo se cobra si se activa. El contrato de `shared`
  sigue aceptando `printer` opcional (se edita en `calc3d-api`), pero la
  calculadora lo manda siempre.
- **Un solo margen objetivo** y **un solo precio final**, editable a mano. El
  semáforo (`price.status` → `PRICE_STATUS_LABEL`, ambos de shared) marca
  PIERDES DINERO / Margen bajo / Por debajo de tu objetivo / OK. **No
  re-implementar esos umbrales en la UI**: vienen del motor.
- **Mayoreo por DESCUENTO** (`discountPct`), no por margen. Cada tramo muestra el
  margen real que deja.
- **Mayoreo que se lee solo** (2026-09-13, shared 0.10.0): la tabla muestra cada
  tramo como RANGO ("De 5 a 9 u", "25 u o más"), ordenado, con los avisos de
  `tierRanges` — desde 1 (baja el precio de lista sin que se note), cantidad
  repetida, o un descuento que no mejora al anterior. **"Sugerir"** llama a
  `suggestTiers(c.input)`: el mayor descuento entero que deja el margen en el
  piso o arriba, en tres escalones desde una tanda completa (o 5 u). Si ya hay
  tramos pide confirmación; está deshabilitado mientras falten datos del
  trabajo. "+ Tramo" nunca nace "desde 1": arranca después del último.
- **El panel juzga el precio COBRADO, no el de lista**: el semáforo usa
  `order.status`/`order.marginReal`, y cuando `order.fromTier` es true muestra el
  precio de lista tachado → el del tramo. Es el mismo número que sale en la
  cotización del cliente; esa coherencia es el punto.
- **Bajo el piso de margen (`LOW`) va en ROJO**, no en ámbar, con un aviso al
  lado. No bloquea la venta: bajar el precio sin darse cuenta es el error que más
  caro sale, y un aviso tibio es justo lo que un panel bonito esconde. El piso se
  edita en Configuración (`minMarginPct`).
- **La UI usa porcentajes y el provider guarda fracciones** (margen, merma,
  descuentos): la conversión `/100` vive en `sections.tsx` y `analysis.tsx`.
- ⚠️ **Un documento guardado antes de 0.7.0 no tiene `result.price`.**
  `ResultPanel` lo detecta y muestra un aviso; sin ese guard, `QuoteDetail` se
  cae con pantalla en blanco. No se recalcula el snapshot: es el precio que se le
  cotizó al cliente ese día.
- ⚠️ **Los breakpoints de Tailwind miran el VIEWPORT, no el contenedor.** Un
  `sm:grid-cols-2` se activa aunque el contenedor sea angosto y trunca las
  etiquetas. Por eso el formulario usa `FieldGrid` y `ResultPanel` reparte sus
  tarjetas con `repeat(auto-fit, minmax(…))` (28rem: la tabla de bolívares
  necesita 440 px), las dos cosas atadas al ancho disponible.
- **EL FILAMENTO SE COTIZA POR TIPO, NO POR COLOR** (2026-10-10, decisión del
  dueño, shared 0.43.0). Al abrir la calculadora el precio del rollo **ya está
  puesto**: es el promedio del tipo que más se compra (el PLA), y el campo lleva
  debajo el renglón que dice qué significa ese número.
  - **Por qué**: medido en producción, el PLA tiene 47 fichas y casi todas valen
    20 — el color no compraba precisión. Entre tipos sí (PLA PURE 13 contra PLA
    SILK 22,84).
  - **Son DOS desplegables sobre UN solo estado** (`c.filamentSource`, en el
    provider): "Elegir un tipo…" y "…o un color exacto". ⚠️ Elegir en uno
    **vacía el otro por construcción** (cada select muestra `filamentSource`
    solo si la clave es de su grupo), así que no hay dos controles que puedan
    contradecirse. El `Select` de la casa **ignora `<optgroup>`** —solo mira los
    `option` directos—, que es por lo que no es un único control agrupado.
  - **Escribir el precio o los gramos a mano suelta la opción** (`pickFilament('')`):
    si no, el renglón seguiría diciendo "promedio del PLA" sobre un número que
    no lo es.
  - ⚠️ **`filamentSource` vive FUERA de `filament`**: ese objeto se manda tal
    cual como `input.filament` en cada `POST /calc` y se guarda en el
    presupuesto, así que un campo de más viajaría en todas las peticiones.
  - ⚠️ **La siembra inicial corre UNA sola vez** (ref `sembrado`) y solo si el
    dueño no tocó nada: sin ese candado, recargar los catálogos le pisaría el
    precio que acabó de escribir.
  - El nombre que queda es **`"PLA (promedio)"`**, no `"PLA"`: ese nombre viaja
    al presupuesto y a la cotización del cliente, y "PLA" a secas afirmaría un
    rollo concreto que nadie eligió.
  - ⚠️ **Acá no se calcula ningún promedio**: lo deriva el servidor
    (`GET /filament/type-prices` → `useCatalogData().filamentTypes`). La
    pantalla solo arma opciones y elige. El renglón menciona **el rollo
    regalado** a propósito: su exclusión es invisible, y sin decirla el promedio
    se lee como un error de cuentas.
  - ⚠️ **El renglón dice la VENTANA, y lo dice DISTINTO cuando el número viene
    de afuera** (2026-10-10, shared 0.46.0). El servidor promedia los últimos 6
    meses (`MESES_DE_LA_VENTANA`, que el texto lee de shared en vez de escribir
    "6" a mano) y marca con `stale` + `lastPurchase` al tipo que no tuvo
    compras dentro. Los dos textos de `textoDeOrigen`:
    - Dentro: *"Promedio de PLA de los últimos 6 meses, sobre 47 rollos
      comprados. El rollo regalado no cuenta."*
    - Afuera: *"ABS no se compra desde enero de 2026: es el precio de esa
      última compra, no un promedio de los últimos 6 meses."* (sin fecha de la
      última compra, no se inventa el mes). **No puede decir "promedio"**: un
      tipo que no se compra hace rato no se presenta como precio de hoy.
  - ⚠️ **Y LA ETIQUETA DEL DESPLEGABLE dice lo mismo** (2026-10-10,
    `etiquetaDeTipo`). Seguía diciendo `ABS — promedio $15.00 · 2 rollos`:
    afirmaba un promedio de algo que es **una sola compra vieja**, y lo
    afirmaba **ANTES de elegir** — justo cuando el dueño decide. El renglón de
    abajo llega tarde: corrige algo que ya se leyó. Los dos textos:
    - Dentro: `PLA — promedio $20.26 · 47 rollos`.
    - Afuera: `ABS — $15.00 de su última compra (enero de 2026)`, y
      `ASA — $30.00 de su última compra` sin fecha (no se inventa el mes, igual
      que el renglón).
    - ⚠️ **Los ROLLOS también salen.** Con `stale`, `preciosPorTipo` se apoya
      en `ultima()`, o sea en UNA compra: "2 rollos" al lado de "promedio"
      sugiere una muestra que no existe. De ese número lo que importa es **de
      cuándo es**.
    - ⚠️ **El `name` NO cambia: sigue siendo `"ABS (promedio)"`.** Ese nombre
      viaja al presupuesto y a la cotización del CLIENTE, donde "(promedio)"
      distingue el precio derivado de una ficha concreta; "ABS (última
      compra)" no significa nada para quien la recibe.
    - Tests: 5 en `materialOptions.spec.ts` (con el hermano alcanzable del que
      sí está dentro de la ventana, y uno que exige que la etiqueta y el
      renglón nombren el MISMO mes) + 1 en `Filamento.pantalla.spec.tsx`, que
      lee las **opciones** (`getAllByRole('option')`) y no cualquier texto: el
      trigger de Radix repite la etiqueta elegida y un `getByText` la contaría
      dos veces. Medido por mutación: ignorar `stale` tumba 4 y omitir el mes
      tumba 3; y **dibujar `o.name` en vez de `o.label`** —la mutación de
      CABLEADO— tumba 2, **las dos de pantalla y ninguna de función pura**.
  - ⚠️ **La ficha SIN PRECIO sigue en la lista, marcada, y al elegirla la
    pantalla AVISA** (2026-10-10). `PLA Creality Azul oscuro` aparece en $0.00
    porque fue un **regalo**: su compra en $0 es verdadera y se queda.
    Esconderla taparía un dato que hay que ver, así que la etiqueta dice
    *"— sin precio: su compra fue en $0"* (en el TEXTO y no en un color: el
    desplegable no dibuja estilos por opción en todos los navegadores) y al
    elegirla sale un `role="alert"` ámbar que dice que el material va GRATIS y
    que hay que escribir el precio a mano.
    - ⚠️ **El criterio es `rollPrice <= 0` ("no tiene precio"), NO "es
      barato"**: el PLA PURE a $13 contra el PLA a $20 es un precio real y
      legítimo — es justo el dato que hace que cotizar por tipo valga la pena.
      El test *"una ficha BARATA de verdad NO se marca"* está para que nadie
      lo convierta después en un filtro de atípicos. Un `rollPrice` ilegible
      (`''`, texto) también cuenta como sin precio: `Number('')` da 0 y
      cotizaría gratis igual.
  - Tests: `features/calculator/materialOptions.spec.ts` (34, vitest) —
    `opcionesDeFilamento`, `buscarOpcion`, `textoDeOrigen`, `avisoSinPrecio` y
    las reglas viejas de `quotableMaterials`/`materialLabel`, que **no se
    perdieron**: las descontinuadas siguen sin ofrecerse y las que cerraron en 0
    van al final — más `features/calculator/Filamento.pantalla.spec.tsx` (5,
    jsdom) para el CABLEADO: que el renglón salga del mismo `PrecioPorTipo` que
    puso el número en el campo y que el aviso se dibuje al elegir el regalo.
    Medido por mutación: pasarle `[]` a `textoDeOrigen` desde la pantalla tumba
    5 tests y dejar de preguntar por el aviso, 1 — **ninguno de los dos lo
    atrapaban los tests de función pura**.
  - ⚠️ **La clave de caché del promedio cuelga del prefijo `filament-purchases`**
    (`['filament-purchases','type-prices']`, no `['filament/type-prices']`). El
    promedio SALE de las compras, así que todo lo que las cambia tiene que
    invalidarlo: registrar una compra en Gastos (`ExpenseModal`), corregirla o
    borrarla (`EditarCompra`), recibir una línea de factura
    (`useInvoiceMutation`) y corregir el tipo de una ficha
    (`useInvalidarFichas`). Esos cuatro lugares **ya** invalidan
    `['filament-purchases']` y React Query invalida **por prefijo**, así que
    queda cubierto sin sumar una clave más a cuatro listas — que es
    exactamente como se quedan viejos los números en este panel. Con una clave
    propia, registrar una compra dejaba la calculadora cotizando con el
    promedio anterior hasta volver a montar la pantalla.
  - ⚠️ **Dos `if` de guarda se escribieron y se borraron el mismo día** porque
    ninguna mutación los tumbaba (código muerto, como el `if (guardado ===
    TODOS)` de `tipoSeguro`): `if (!key) return undefined` en `buscarOpcion` y
    `if (!key) return A_MANO` en `textoDeOrigen`. Los dos caen por el camino
    normal al mismo valor. Los tests se quedaron.
- El formulario se alimenta de los catálogos guardados vía
  `features/calculator/useCatalogData.ts`. Al elegir un insumo del catálogo, el
  costo unitario es `packagePrice / unitsPerPackage` (el catálogo guarda el
  PAQUETE). Desde la calculadora se guarda un **presupuesto** (`SaveQuoteModal`)
  o un **producto** (`SaveProductModal`). `ProductDetail` reusa `ResultPanel`
  para el recosteo en vivo.

#### ⚠️ Guardar un producto CONVIERTE el precio (2026-11-08, shared 0.71.0)

El modal prellenaba el campo de la tienda con `price.final` **tal cual**. La
calculadora trabaja en **USDT** (el dólar real con el que se compra el
filamento) y el campo de la ficha se lee como **dólar BCV**, que vale menos:
cada pieza se publicaba ~12 % **más barata de lo costeado**, en silencio.

- El campo propone ahora el **precio de vitrina**, con
  `useUsdt().paraPublicar(precioUsdt)` → `precioParaPublicar` de shared.
- ⚠️ **El redondeo va DESPUÉS de convertir.** Es el precio que el CLIENTE ve el
  que tiene que quedar redondo, no el de costeo: $1,50 USDT → $1,71 BCV → con
  «hacia arriba a 0,50» queda **$2,00**. Redondeando antes, $1,50 se queda en
  $1,50 y se publica $1,71, que no es redondo para nadie.
- ⚠️ **Lo que entra se recalcula sobre el precio YA redondeado**, no es el que
  se costeó: el redondeo hacia arriba agrega plata y el dueño tiene que verla.
- ⚠️ **Las tasas llegan por una consulta aparte**, así que el primer render
  puede no tenerlas y el precio nacería sin convertir. Se re-propone hasta que
  el dueño TOQUE el campo (`tocado`); a partir de ahí manda él.
- **Sin alguna de las dos tasas NO convierte y lo dice.** Publicar barato sin
  avisar es exactamente el bug que esto cierra.
- La conversión es `enBcv`, el inverso de `enUsdt`, y hay un test en shared que
  la **ancla al `adjustedBaseUsd`** de `computeChargeEquivalents` —la tabla
  «precio a cotizar» que el dueño ya mira—: si divergen, la app diría dos
  precios distintos para la misma pieza en dos pantallas.
- Test de pantalla: `SaveProductModal.conversion.spec.tsx`. La conversión pura
  seguiría verde con el modal copiando el número; volver al código viejo tumba 3.

### Control de filamento (`pages/Filament.tsx`, `features/filament/`)

> Los dos controles que el dueño llevaba en su Excel: la hoja "Inventario"
> (compras) y "Stock mensual" (conteo físico). Spec:
> `calc3d-api/docs/superpowers/specs/2026-09-07-control-de-filamento-design.md`.

- **Categoría propia del menú, "Filamento"** (2026-09-13), con TRES páginas y
  su propia dirección: **Stock del mes** (`/filament/stock`), **Compras**
  (`/filament/compras`) y **Análisis** (`/filament/analisis`). **Materiales ya no
  tiene página** (2026-09-14): `/catalogs/materials` redirige a Stock. Antes eran pestañas de una
  sola página en Definiciones: no se podía enlazar a una ni volver con "atrás".
  `/filament` sola redirige a Stock, para no romper enlaces viejos. Las tres
  comparten encabezado (`FilamentShell` en `pages/Filament.tsx`) y reusan los
  componentes de `features/filament/` (`StockTab`/`PurchasesTab`/`AnalysisTab`,
  que conservan el nombre). Vive aparte de Catálogos (alta de fichas) y de
  Gastos (dinero que sale): acá se responde "cuánto me cuesta el filamento y
  cuánto me queda".
- **Compras** (`PurchasesTab`): los `Expense` con `materialId`, con **costo por
  rollo y por gramo derivados por el SERVIDOR** (`GET /filament/purchases`). El
  costo por gramo se muestra con **4 decimales**: son centavos, y con 2 todo se
  vería como "$0.02". Filtro por fechas (`useDateRange`, preset `ALL`), búsqueda
  sin acentos y KPIs que se recalculan sobre lo FILTRADO.
- El alta de una compra sigue estando en **Gastos** (tipo "Filamento"): esta
  pantalla es de lectura y análisis. Al registrarla, el backend actualiza solo el
  `rollPrice` del material — "la última compra manda".
- **Stock del mes** (`StockTab`): conteo MANUAL al cierre de mes. Filas agrupadas
  por **tipo + color** (como la hoja), con una fila por MARCA dentro de cada grupo.
  Tres casillas (Sin abrir / En uso / Por acabarse) y el total derivado.
  **Filtros** (2026-09-14): selects de Color (acotado al Tipo elegido), Marca, Tipo
  y Estado (arranca en **Todas**; `filament:stock:color|brand|type|status`). Un
  valor guardado que ya no existe cae a "todos". ⚠️ Solo cambian lo que
  SE VE: cerrar el mes guarda TODAS las fichas. Con fichas ocultas hay aviso
  ("Se ven X de Y… Quitar filtros") y la confirmación de cierre lo repite; no
  arrancar en "Activas": una descontinuada con rollos se cerraría en 0 sin verla.
  La cabecera de cada color suma TODAS sus marcas aunque el filtro oculte
  algunas ("1 de 3 marca(s)").
- **En el conteo solo salen las fichas que HAY** (2026-10-01, decisión del
  dueño, shared 0.18.0): las que tenían rollos al cierre del mes anterior o se
  compraron en este. `exhausted` en `GET /filament/stock` = el mes ANTERIOR
  (CERRADO) no la tenía —en 0 **o fuera de su conteo**: 11 fichas importadas
  con compras del 31/08 nunca entraron al cierre de agosto—, no se compró en
  este y no tiene rollos anotados. Se esconden con un aviso "N ficha(s) se acabaron en … Mostrarlas"
  (`verAgotadas`, no persistente); una a la que se le escriben rollos en el
  borrador no se esconde. Al cerrar se guardan igual, en 0, y la confirmación
  lo dice. Comprarla en Gastos la hace volver.
- **Una TARJETA por ficha** (2026-10-01, pedido del dueño: con filas sueltas
  "se pierde" y se escribía en una creyendo que era otra). Grilla `auto-fill`
  de ~20rem: cada tarjeta lleva muestra del color (`Muestra`/`ACABADOS`, un
  DATO como los pines de Contactos, no paleta de marca), "PLA Amarillo" y la
  marca debajo, el total grande y tres `Contador` con − / + y, debajo de CADA
  casilla, lo que tenía el mes anterior ("sep. 1"). La tarjeta donde se escribe
  se ilumina en oro (`focus-within`). "· cambió" solo aparece con dato (mes
  cerrado o algo cargado): antes de contar, todo vale 0 y sería ruido. Con
  varias marcas del mismo color, cada tarjeta dice el total del color.
- **Lo que ENTRÓ este mes se OFRECE al contar** (2026-10-10, shared 0.48.0):
  cada tarjeta con `received` muestra *"Entraron 2 rollos (compras recibidas en
  octubre) · sugerencia, no conteo"* y un botón **"Usar 2 sin abrir"**.
  - ⚠️ **SUGIERE, NO ESCRIBE**: la casilla arranca **vacía** y el número pasa
    solo si el dueño toca el botón. Es la decisión del dueño y la razón está en
    el código: con el conteo precargado se termina **confirmando un número en
    vez de mirando el estante**, y el conteo deja de medir nada.
  - ⚠️ **Va a "Sin abrir"**: un rollo que acaba de llegar está sellado.
  - ⚠️ Una ficha **sin recepciones no ofrece nada, y no ofrece 0**: `received`
    viene `null` del servidor justo para eso (0 es un conteo válido).
  - Con el mes CERRADO el dato se sigue viendo pero el botón no: no hay nada
    que escribir. Mismo criterio que el "Igual que agosto" de abajo.
  - Tests: `features/filament/StockTab.sugerencia.spec.tsx` (jsdom, 5). Medido
    por mutación: que el borrador NAZCA con lo recibido tumba 1 (el de "sugiere,
    no escribe"), dibujarla sin recepciones tumba 1 y mandarla a "En uso"
    tumba 1 — **ninguno lo atrapan los tests de función pura**.
  - ⚠️ **CONVIVE con "Copiar todo {mes anterior}" a propósito** (decisión del
    dueño, 2026-10-10). **No es un descuido: no lo "arregles".** Son dos
    atajos distintos y los dos sirven — "Igual que agosto" / "Copiar todo
    agosto" parte de **cómo cerró el mes pasado**, y "Usar N sin abrir" parte
    de **lo que entró este mes**; según la ficha, uno de los dos es el número
    que el dueño quiere de arranque.
    - **El riesgo que se aceptó**, dicho completo: dos atajos en la misma
      tarjeta invitan a **completar el conteo sin mirar el estante**, y el
      valor del conteo es justamente que alguien miró. Con los dos a un toque,
      cerrar el mes entero sin levantar la vista es más fácil que antes.
    - Lo que acota el riesgo es que **ninguno de los dos escribe solo**: los
      dos son botones y la casilla arranca vacía. Si algún día uno se
      precarga, este riesgo deja de estar acotado.
- **Cómo cerró el mes anterior** (2026-10-01, decisión del dueño): `previous`
  en `GET /filament/stock` (null si ese mes no está cerrado). Cada marca muestra
  "Agosto: 1 por acabarse" con un botón **"Igual que agosto"**, y hay un
  **"Copiar todo agosto"** (pide confirmación si ya hay casillas llenas). ⚠️ Se
  COPIA a pedido, NO se precarga: precargado, una ficha que no se miró se
  cerraría con el número viejo como si se hubiera contado.
- **El PESO de los rollos empezados** (2026-11-16, shared 0.97.0, tarea 6 de
  «filamento como inventario»): cada casilla «En uso» / «Por acabarse» con rollos
  lleva «Peso en balanza (g)» y, al escribirlo, «¿En qué carrete está?»
  (`PesoDelRollo` en `StockTab.tsx`; la lógica pura en `features/filament/peso.ts`).
  - ⚠️ **Nada se estima**: sin balanza, sin carrete, o balanza por debajo del
    carrete = «sin pesar», vale 0 y se marca antes de cerrar. Una casilla pesa UN
    rollo (como el servidor); si hay dos, el otro cuenta sin pesar.
  - ⚠️ **No hay preselección por tipo de compra.** El tipo de carrete es
    `{id, nombre, gramos}`: sin marca ni «reutilizable», y `isRefill` es null en
    58 de 71 compras. La ÚNICA preselección es `carretesPrevios` (lo que se
    eligió el mes pasado para esa ficha y casilla, de la misma fila que
    `previous`). Una preselección vacía no es un error.
  - Los gramos de la casilla son una PREVIA derivada: no viajan ni se guardan.
  - ⚠️ **En el cierre solo viaja el peso de una casilla que se TOCÓ**: sin la
    clave el servidor conserva lo guardado (reabrir y re-cerrar no borra pesos).
    Los pesos viven en el mismo borrador de localStorage que el conteo.
  - El botón de cerrar AVISA cuántos quedan sin pesar y NO bloquea (hoy 18 de 26
    rollos empezados están sin pesar). Tras cerrar, el dato final es
    `estado.rollosSinPesar`; son dos fuentes distintas a propósito.
  - ⚠️ **Un mes REABIERTO muestra lo ya pesado**: `pesosGuardados` (shared 0.98.0)
    siembra el borrador con la balanza y el carrete de cada casilla; sin eso salían en
    blanco y el aviso contaba como sin pesar rollos pesados. Re-enviar lo sembrado no
    mueve el mes (el servidor conserva el peso congelado si balanza y tipo son iguales).
    «Sin carrete» guardado se siembra explícito; el id guardado viaja tal cual aunque los
    tipos no hayan cargado.
  - ⚠️ **UN solo número de «sin pesar» por pantalla**: `ValorCard` recibe
    `estado.rollosSinPesar` por prop; no lee `valor.rollosSinPesar` (otro cálculo del servidor).
  - Tests: `StockTab.peso.spec.tsx` (23). Los dos tests del plan sobre «carrete
    de esa marca / reutilizable» se cayeron por lo de arriba.
- **El mes se CIERRA, no se guarda casilla por casilla** (2026-09-13, shared
  0.13.0). Lo escrito vive en un borrador del navegador
  (`filament:stock:draft:AAAA-MM`) hasta tocar **"Guardar y cerrar"**, que manda
  todas las fichas juntas (`POST /filament/stock/close`). Sin ningún rollo
  cargado, la confirmación avisa en tono destructivo que queda TODO en 0. Si el
  cierre falla, el borrador NO se borra; si el mes YA está cerrado (se pudo
  cerrar desde otro dispositivo), el borrador de ese mes se descarta y al
  reabrir se ve lo guardado en la base, no un borrador viejo. Un mes cerrado
  queda de solo lectura y se corrige con **"Reabrir mes"** (con confirmación).
  El botón se habilita desde el último día del mes en hora de Venezuela
  (`canCloseMonth`), pero el límite REAL está en el servidor. Un mes abierto no
  muestra total, consumo ni reposición. Spec:
  `calc3d-api/docs/superpowers/specs/2026-09-13-cierre-mensual-stock-design.md`.
- ⚠️ **Casillas vacías = no hay** (2026-09-13, decisión del dueño, como se lee el
  Excel): al cerrar, lo que no se marcó queda en 0. `counted` es "el mes está
  CERRADO"; un mes abierto (nunca cerrado o reabierto) es "sin dato" y su total
  no se pinta en rojo. Por eso no hay aviso de "X de Y colores".
- La **lista de reposición va POR TIPO + COLOR, no por marca** (2026-09-13,
  shared 0.11.0): la marca cambia de un mes a otro, el color es lo que se maneja.
  Tres columnas (`RestockCard` en `StockTab.tsx`), cada una de más comprado a
  menos: **Sin rollos** (rojo), **Por acabarse** (ámbar) y **Conviene reponer**
  (los colores comprados MÁS que el promedio por color, con 1 rollo o menos —
  decisión del dueño). La tarjeta "Hay que reponer" cuenta solo las dos
  primeras y anuncia las sugeridas aparte. Los descontinuados nunca entran.
  Se descontinúan desde la ficha (tocando la marca en Stock del mes).
- **"Armar pedido con lo que falta"** (2026-10-10, shared 0.38.0) — el botón de
  la `RestockCard` que cierra el circuito stock → pedido: navega a Compras
  (`/compras`) y abre el diálogo de la factura nueva **ya cargado**. Quién entra
  lo decide `suggestRestockLines` de shared sobre la **misma** `resumen.restock`
  que la tarjeta está mostrando (acá no se clasifica nada); el JSX solo cambia
  de forma y navega.
  - ⚠️ **Una línea por COLOR, no por ficha**, con una ficha activa del grupo
    (gana la que ya se compró alguna vez). En la base real 10 de 34 colores
    tienen más de una ficha activa y el PLA Negro tiene CUATRO marcas: por
    ficha, el pedido pedía negro cuatro veces.
  - ⚠️ Solo **Sin rollos** y **Por acabarse**. "Conviene reponer" queda afuera:
    no es un faltante.
  - ⚠️ **Es una PROPUESTA**: el diálogo lo dice, se pueden sacar líneas y
    cambiar cantidades, y **nada se escribe hasta Guardar**.
  - ⚠️ La ficha **sin compra previa** (o con `rollPrice` en 0 — hay una real,
    importada del Excel con monto 0) entra con el precio **en blanco**, y
    `Borrador.unitPrice` es `number | null` para poder representarlo: el botón
    Guardar se bloquea y el aviso dice cuántas faltan. **Ese campo NO usa
    `NumberInput`**, que mapea el campo vacío a 0 — con él, vaciar el precio
    dejaba la línea en $0 y guardable, o sea cargada como si el rollo fuera
    gratis.
  - ⚠️ La propuesta viaja en el **estado de la navegación** y se **limpia en el
    acto** (`navigate(pathname, { replace: true, state: null })`): si quedara,
    recargar o volver atrás reabriría el diálogo con una propuesta vieja.
- Los **rollos por identificar** (`needsBrandCheck`, los que vinieron del Excel sin
  marca) se listan aparte; el aviso se apaga al CERRAR el mes (el cierre escribe
  `needsBrandCheck: false` en todas las fichas), no al contarlos a mano.
- **Análisis** (`AnalysisTab`): la parte de la hoja "Resumen" que mira las
  compras — rollos e inversión **por marca** (con costo promedio por rollo y
  participación), **colores más comprados** y reparto por material. Usa el helper
  puro `groupPurchases` de shared sobre las MISMAS compras que la pestaña de al
  lado; no hay endpoint propio, para que los totales no puedan discrepar.
- **La tabla mes a mes** (`ConsumoPorMes`, arriba de «por marca» en Análisis,
  2026-11-16, shared 0.100.0): compras, inventario al cierre y consumo de cada
  mes, de TODA la historia (no sigue el rango de fechas). ⚠️ **Acá no se calcula
  nada**: las filas salen de `GET /filament/consumo` y lo que «sigue en el
  estante» es el `filamentoEnEstante` de `/expenses/resultado` (el mismo dato
  del Dashboard). ⚠️ **El ajuste por medición va en su PROPIA fila**, nunca
  sumado al consumo, y cuando no es 0 dice «No es plata nueva» y qué pasó con los
  rollos. ⚠️ **Desde shared 0.101.0 el ajuste es un CRÉDITO PENDIENTE** (ver el
  `CLAUDE.md` de la API) y las frases viejas **decían lo que NO pasó**: «volvieron a
  «sin pesar»» contaba rollos que **se terminaron**, «pasaron de «sin pesar» a
  pesado» contaba rollos **recién abiertos de un sellado** (que hoy ni generan
  ajuste) y «sin que se haya comprado ni gastado nada… no lo leas como un
  consumo» afirmaba, de un rollo que SÍ se consumió, lo contrario. Hoy el texto
  sale de `rollosConCreditoNuevo` / `rollosConCreditoLiberado` (los contadores
  también se renombraron: `rollosSinPesar` además **chocaba de nombre** con el de
  `ValorDelInventario`, que significa otra cosa).
  - ⚠️ **NO dice «por primera vez»**: el crédito puede nacer **más de una vez** para el
    mismo rollo (se pesa, queda un mes sin pesar, se vuelve a pesar — el camino 3 de la
    tabla de historias de `shared`). «Por primera vez» era falso desde el segundo ciclo.
  - ⚠️ **La enumeración del ajuste negativo nombra «pasó a «por acabarse»»**, y es el
    caso FRECUENTE: `running` es, por el esquema, «menos de un cuarto», así que **todo
    rollo migra ahí al vaciarse** y el crédito de su casilla vieja se libera entero.
    Sin nombrarlo, el texto mandaba a buscar un rollo terminado que sigue en el estante. ⚠️ **El mes abierto no inventa consumo**: dice cuánto se
  compró y que sigue en el estante (consumo e inventario en «—»). La clave de
  caché cuelga de `filament-summary`, que ya invalidan el cierre/reapertura y
  las compras. Test: `AnalysisTab.consumo.spec.tsx` (13; por mutación, sumar el
  ajuste al consumo tumba 1, que el abierto muestre consumo tumba 1 y **volver a la
  redacción vieja tumba 3**). El caso que **ningún spec cubría** y ahora sí: un mes
  con ajuste NEGATIVO porque un rollo pesado se terminó.
- **CONTAR UNA POR UNA** (`/filament/stock/rapido?mes=AAAA-MM`, 2026-11-30, shared 0.109.0):
  el mismo conteo de a una ficha por vez, para el teléfono. El dueño cerró noviembre
  respondiendo un cuestionario aparte porque la grilla es incómoda frente al estante.
  Spec: `calc3d-api/docs/superpowers/specs/2026-11-30-conteo-rapido-filamento-design.md`.
  - ⚠️ **NO es un segundo conteo**: escribe el MISMO borrador que la tabla y cierra con el
    MISMO cuerpo. Los dos salieron de `StockTab.tsx` a `features/filament/borrador.ts`
    (`leerBorrador`/`guardarBorrador`/`armarCierre`); `Muestra`, `Contador` y
    `PesoDelRollo` también tienen archivo propio. El borrador ganó `respondidas?` (las
    fichas ya respondidas en el modo rápido); sin pasarlo, `guardarBorrador` CONSERVA las que
    había, o tocar una casilla de la tabla borraría el avance del modo rápido.
  - Botones de un toque (`respuestas.ts`, puro): «Igual que el mes pasado», «Igual + N sin
    abrir que entraron», «Se acabó (0)», «1 sin abrir / en uso / por acabarse» y «Otro…»
    (los `Contador` + el peso). Cada uno fija el estado COMPLETO de la ficha.
  - ⚠️ **«Igual» copia CANTIDADES, nunca el peso** (decisión del dueño): el peso del mes
    pasado se MUESTRA (`gramosPrevios`) como referencia. Mutación: copiarlo tumba 1.
  - Salta las agotadas, descontinuadas y «solo pedido especial», en el orden de la tabla.
    Al final, «¿Hay algún rollo que no esté en la lista?» deja REACTIVAR una de esas
    (`PATCH /materials/:id/status` → ACTIVE) o ir a Compras: ⚠️ **no existe un alta de
    ficha suelta** (nacen al registrar una compra o recibir una factura).
  - El resumen muestra solo lo que cambió (`cambiosFrenteAlAnterior`) y avisa en ámbar las
    fichas sin responder. «Guardar y cerrar» manda `armarCierre(filas…)` con TODAS las fichas
    (mutación: mandar solo las que tuvieron tarjeta tumba 1). Tras cerrar,
    `SugerirDescontinuar` (también al pie del mes cerrado en la tabla) ofrece descontinuar
    `summary.sinUso` con casillas marcadas y el lote existente.
  - Entradas: «Contar en modo rápido» en el mes abierto de la tabla y el recordatorio del
    Dashboard, que ahora enlaza al modo rápido y desde el ÚLTIMO día del mes dice «Te toca
    contar el filamento de …» (`alCierre`).
  - ⚠️ El guardián de tuteo marca «podrás» (-ás): se escribe «Se puede cerrar desde…».
  - ⚠️ **Lo que corrigió la revisión final (2026-12-01)**, cada uno con su test:
    - Los pesos de «Otro…» viven en `pesosOtro` hasta «Listo»: escritos directo en `pesos`,
      «Cancelar» los dejaba y el próximo toque los guardaba (y el cierre los congelaba).
    - Lo traído de vuelta queda AL FINAL aunque el refresco lo devuelva ACTIVE; si se
      reordenaba en su lugar, el índice quedaba apuntando a OTRA ficha.
    - Con el mes anterior sin cerrar la tarjeta dice «Octubre no está cerrado», no «no estaba
      en ese conteo».
    - El recordatorio del Dashboard: el descarte del último día tiene clave propia
      (`AAAA-MM:cierre`), o callar el «te toca» del 30 escondía el atraso del 1 todo el mes; y
      con VARIOS meses sin cerrar enlaza al MÁS VIEJO (cerrar el nuevo primero apagaba el aviso
      y el viejo no se pedía nunca).
  - Verificado a 390×844 en local: contar con botones y con «Otro…» + peso, ver los mismos
    números en la tabla, resumen. **El cierre real no se probó en el navegador** (escribiría
    en la base local del dueño): lo cubre el test del cuerpo de `armarCierre`.
- **ROLLOS ABIERTOS ESTIMADOS (fase 2, 2026-12-01, shared 0.110.0)**: un rollo empezado que
  nadie pesó ya NO vale $0. El servidor lo estima (en uso 50 %, por acabarse 15 %) y CONGELA
  los gramos al cerrar; acá no se calcula nada. Ver el `CLAUDE.md` de la API.
  - **Configuración → Filamento → «Rollo empezado sin pesar»** (`RolloEstimadoCard`): la
    pantalla trabaja en % y manda FRACCIÓN (`/100`); fuera de 0-100 no guarda. ⚠️ Los campos
    no se dibujan hasta que cargan los ajustes: la carga pisaba lo tipeado antes (lo cazó el test).
  - `ValorCard` muestra **Sellados · Abiertos pesados · Abiertos estimados** y dice «al
    promedio de lo que pagaste» (decía «última compra», que era falso). No escribe el %: el mes
    se valuó con el de SU cierre.
  - ⚠️ **Un cierre VIEJO (anterior a la fase 2) tiene sus abiertos en $0**, y decir «van con
    su valor estimado» sobre él es mentir (se vio en septiembre, local). `conEstimado(valor)`
    (`abiertosEstimados > 0`) decide el texto del encabezado y de la tarjeta: con estimado,
    «van con su valor estimado»; sin él, «valen $0 … reábrelo y vuelve a cerrarlo».
  - Los textos de «sin pesar» (`PesoDelRollo`, botón de cerrar, confirmaciones) pasaron de
    «vale 0» a «cuenta con su valor estimado».
  - Análisis: el ajuste ya no dice «se pesó» (el re-cierre de noviembre ESTIMA 20 rollos):
    «cambió cómo se valúa» / «con una corrección pendiente gastó parte de su valor».
  - ⚠️ `Dashboard.resultado.spec.tsx` falla a veces con la suite entera en paralelo (el
    `NumberTicker` no llega a `$200.00`); aislado pasa siempre. Preexistente.
  - Revisión final: el encabezado del mes cerrado solo afirma «estimado» o «$0» con el resumen
    DEL MES CERRADO (`resumen.complete`); y un ajuste positivo sin correcciones nuevas (liberar
    una negativa) dice «consumo que un estimado alto había escondido», no «vuelve al
    inventario». Anotado: con casillas mezcladas (una estimada, otra en 0 % o sin precio) el
    texto dice «van con su valor estimado» para todas.
- **REPOSICIÓN SEGÚN EL CONSUMO (fase 3, 2026-12-01, shared 0.111.0)**: cada color de la
  lista trae `pronostico` del servidor y `RestockCard` dice «~3 rollos/mes · te quedan 1,6 ·
  alcanza para ~16 días» (más «(según N meses)» si son menos de 3). Con pronóstico se calla el
  «te quedan N» en rollos enteros (dos números para lo mismo). Agotado: no dice «te quedan» y,
  si además no hubo consumo, no dice nada («sin consumo» se leía como «no lo usas»). El pie
  explica que «rollos/mes» no coincide con «Consumidos en el mes» (rollos enteros).
  - El pedido (aquí y en el diálogo de Compras) ya no dice «a un rollo»: «lo que te falta para
    un mes de consumo (mínimo un rollo)». La cantidad y el orden los decide `suggestRestockLines`.
  - Tests: `StockTab.reposicion.spec.tsx`. ⚠️ Al escribir specs con regex desde Python, la secuencia barra invertida + b
    en un string normal es un BACKSPACE invisible: el test pasaba sin probar nada.
  - **La lista es un ACORDEÓN, cerrada por defecto** (pedido del dueño, 2026-12-01): con
    30-40 colores empujaba todo lo demás hacia abajo. Cerrada muestra los tres conteos
    (`ul` «Resumen de la lista») y el botón «Armar pedido con lo que falta», que funciona
    igual; el título es el botón (`aria-expanded` + `aria-controls` → `#reposicion-detalle`).
    En los tests, `cargar()` la abre y `cargarCerrada()` no: los que leen el detalle usan
    el primero. Mutación «arranca abierta» → 7 rojos. Commit `d26821e`.
- ⚠️ `capitalize` de Tailwind pone mayúscula en CADA palabra ("Septiembre De
  2026"): para un mes en español va `first-letter:uppercase`.

### Dashboard + finanzas (`pages/Dashboard.tsx`, `Sales.tsx`, `Expenses.tsx`; `features/finance/`)
- KPIs (ventas, gastos, **resultado de la operación**, ticket), la **cadena de
  caja** ("venías con … te queda …", ver abajo), recuperación de inversión y 4
  gráficos **Recharts** tematizados a la marca. Filtro de fechas reutilizable
  `useDateRange`/`DateRangePicker` con presets (Hoy, Ayer, Semana, Mes, Año, Rango,
  Día, Todo). El Dashboard se **lazy-loadea** en `App.tsx` (Recharts en chunk
  aparte, ~380 KB). Los montos se agregan en el cliente desde las listas filtradas.
- **Punto de equilibrio en TRES niveles** (2026-09-07): la tarjeta muestra "no
  perder" / "además pagar la cuota" / "además reservar para equipos", con el
  avance del periodo contra cada uno (`breakEvenLevels` de shared). Son
  MENSUALES: se comparan con el rango "Mes". Un nivel **se oculta** si no
  aplica (sin préstamos no hay nivel 2). Los costos fijos, el margen de
  contribución y la reserva se editan en **Configuración → Costos fijos**; la
  **cuota NO se edita ahí**: sale sola de los préstamos abiertos.
  - ⚠️ **"Además debés $X de facturas de compra" va AL LADO, no adentro**
    (2026-10-10, shared 0.40.0). La tarjeta cierra con esa nota cuando hay
    facturas con saldo, y el texto dice explícitamente que es **un compromiso
    puntual y no un costo mensual** y que **no está sumado arriba**. No es
    adorno: una factura se paga una vez, y si entrara entre los costos fijos el
    equilibrio saltaría cada vez que llega una compra grande, justo el número
    con el que se ponen precios. El cálculo es `equilibrioYCompromiso` de shared
    —los niveles salen de ahí ya calculados SIN el compromiso, el JSX no suma
    nada— y el monto es `totals.comprometido` (fase B: lo pedido y no recibido; `totals.proveedores` ya es solo la mercadería recibida sin pagar) de `useLoansOverview()`, el **mismo
    endpoint** que dibuja la pantalla Deuda. Lo pagado de más no se resta.
    Estilo: la misma nota en caja gris que usa Deuda para "pagado de más", a
    propósito — es la misma idea ("este número no está en el de arriba").
    Regresión en shared: `breakeven-compromiso.spec.ts`.
- **Metas** (`pages/Goals.tsx`, `features/goals/api.ts`, en Finanzas): metas
  mensuales de ventas, encargos y clientes nuevos. **Solo se cargan las metas**;
  el cumplimiento lo deriva el servidor. El Dashboard muestra la del **mes en
  curso** (no la del rango del filtro: una meta mensual solo significa algo
  contra su mes). La barra se recorta al 100 % pero el número no: pasarse de la
  meta es información.
  - **El número de clientes nuevos del Dashboard se TOCA y abre la lista**
    (2026-12-08, shared 0.114.0): `features/goals/ClientesNuevosDialog.tsx`,
    con nombre, «Encargo #N» o «Venta de mostrador» y «llegó el dd/mm/aaaa».
    Se pide **solo al abrir** (`useNewClients(mes, open)` →
    `GET /goals/new-clients`) y del mes EN CURSO, como la tarjeta. El diálogo
    dice cómo se cuenta (por llegada, no por entrega; ver el `CLAUDE.md` de la
    API). Test: `pages/Dashboard.clientes-nuevos.spec.tsx` (3). Mutaciones:
    pedir siempre **1**, no abrir el diálogo **2**. ⚠️ En la base LOCAL
    diciembre tiene 0 clientes: para verlo lleno se reescribió la petición a
    septiembre en el navegador (14 filas = el conteo de septiembre).
  - **Selector de mes y "Sugerir metas"** (2026-10-07, shared 0.25.0).
  - ⚠️ **Sugerir NO guarda.** Rellena el formulario y nada se escribe hasta
    "Guardar". El endpoint (`GET /goals/suggestion`) es de solo lectura y hay un
    test que recorre el mock exigiendo que en ese camino no exista ni un método
    de escritura. El hook es **lazy**: cero peticiones hasta tocar el botón.
  - ⚠️ **La explicación NOMBRA los meses usados**, no solo los cuenta. La base
    son los últimos 3 completos que existen **hoy**, no los 3 anteriores al mes
    elegido: el dueño carga con meses de anticipación y los previos a enero
    todavía no terminaron. Cargando enero puede estar sugiriendo sobre
    julio-septiembre — defendible solo si se ve.
  - **Tres estados de mes**, decididos en hora local con `currentMonthKey()`:
    **futuro** muestra la meta y "Aún no empezó" (sin porcentaje ni barra: un
    0 % al lado de una meta de $450 se lee como un fracaso que no ocurrió),
    **en curso** muestra el avance parcial rotulado, **cerrado** como siempre.
  - Un mes **sin meta** igual muestra su resultado, con "Sin meta definida".
    Para eso existe `GET /goals/actuals`, aparte de `GET /goals?month=`:
    ⚠️ **esa devuelve `null` sin meta y el Dashboard cuenta con eso** para no
    dibujar su tarjeta.
  - El aviso de temporada va **arriba de Guardar**, y cuando no hay un año de
    historial lo dice: *que no haya aviso no quiere decir que no pase*. El
    primer mes medible es febrero 2027.
- **Deuda** (`pages/Loans.tsx`, `features/loans/api.ts`, en Finanzas): préstamos
  con sus pagos, saldo y avance **derivados por el servidor**. Un pago de
  préstamo NO es un gasto y por eso esta pantalla vive fuera del ledger: el
  equipo ya está ahí como inversión.
  - **Muestra LAS TRES DEUDAS** (la tercera, 2026-10-10): lo que le debés al
    **prestamista**, lo que el negocio le debe a la **contraparte** (obligación
    por obligación) y lo que le debés a los **proveedores**. Caja muestra el
    resumen por fuente; acá se ve **cuál** gasto concreto sigue sin devolverse.
    ⚠️ Las tres las deriva el servidor y salen de los MISMOS servicios que usan
    Caja y Compras: si esta pantalla recalculara, el día que un filtro cambie
    dirían cosas distintas.
  - ⚠️ **El total de arriba es la suma de los tres bloques y lo suma el
    SERVIDOR** (`totals` de `GET /loans/overview`). `TotalDeLaPantalla` dibuja
    el total **con sus tres sumandos a la vista**, y cada bloque muestra el
    mismo número que el servidor usó para sumar (el del prestamista salía de un
    `reduce` local y pasó a `totals.prestamista`). **No volver a sumar acá**:
    con dos caminos al mismo número, un total que no cuadra con lo que tiene
    debajo se lee como la verdad, porque nadie suma a ojo.
  - **Proveedores** (`DeudaConProveedores`): una fila por proveedor con lo que
    le debés y cuántas facturas suyas están sin pagar, con enlace a
    **`/compras`**. ⚠️ **Acá no se gestiona nada** —abonar, recibir y anular
    viven en Compras— o habría dos puertas para la misma escritura.
    - ⚠️ **El SALDO A FAVOR se muestra APARTE y se dice que no se descuenta
      solo.** Restarlo del total diría que debés menos de lo que debés mientras
      esa plata sigue en poder del proveedor. Es un cartel al pie del bloque, no
      un número metido en la suma.
      - ⚠️ Desde el saldo a favor (2026-10-10, shared 0.45.0) la columna se
        llama **"Tiene a favor"** y es lo **DISPONIBLE**, no lo que se pagó de
        más alguna vez: el servidor ya le resta lo aplicado. Y el cartel dice
        **qué hacer** —usarlo abonando una factura de ese mismo proveedor y
        eligiendo *tomarlo del saldo a favor*, en Compras—: antes informaba una
        plata atrapada sin salida.
    - Una factura **sin proveedor anotado** aparece igual, como "Sin proveedor
      anotado" en gris: esconderla por no tener nombre sería perder plata que se
      debe.
    - El agrupado, la regla de la factura anulada, la del abono anulado y la de
      no compensar viven en la API (`deuda-por-proveedor.ts` +
      `loans.service.spec.ts`, 36 tests entre las dos suites). Acá quedó solo el
      JSX. (Se escribió cuando `apps/web` todavía no tenía runner; hoy lo tiene,
      pero la lógica sigue bien donde está: es del servidor.)
    - **`useInvoiceMutation`** (`features/purchases/api.ts`) **sí invalida
      `['loans']`** desde el 2026-10-10: abonar una factura refresca este
      bloque, aunque Deuda esté abierta en otra pestaña.
      ⚠️ Esta línea estuvo **tres horas diciendo lo contrario** después de que
      el código se arreglara, y en ese rato **dos agentes la reportaron como
      pendiente** y casi la "arreglan" de nuevo. Una doc que describe un defecto
      ya cerrado cuesta más que no tener doc: manda a trabajar sobre algo que no
      existe. Al cerrar un pendiente anotado acá, **borrarlo en el mismo commit**.
  - **CERRAR Y REABRIR un préstamo** (2026-10-10) — el botón que le faltaba a
    la pantalla: `useUpdateLoan` existía **exportado y sin usar**, así que un
    préstamo saldado no se podía cerrar y **su cuota seguía pesando en el nivel
    2 del punto de equilibrio para siempre**. Manda `closedAt: todayKey()` al
    cerrar y `closedAt: null` al reabrir (día pelado: el servidor rechaza un ISO
    con hora), las dos con confirmación.
    - ⚠️ **Con saldo pendiente el botón está A LA VISTA pero APAGADO**, con el
      motivo y el monto en el `title`. Esconderlo dejaría al dueño adivinando
      por qué no puede cerrar un préstamo que ya no piensa pagar; el servidor
      además lo rechaza con 409, y un botón que parece disponible y falla al
      tocarlo enseña a desconfiar de la pantalla.
    - ⚠️ **Por qué se impide y no se avisa**: cerrar debiendo saca la cuota del
      nivel 2 (`monthlyLoanPayments` filtra por `!closedAt`) y el saldo del
      `lenderBalance` de Caja, pero NO lo saca de `totals.prestamista` de esta
      misma pantalla — Caja diría $0 y Deuda $750 sobre la misma plata. El
      bloqueo es lo que mantiene las dos de acuerdo.
    - La insignia distingue **Cerrado** de **Pagado**: el saldo en 0 ya decía
      "Pagado" y no es lo mismo que haber dejado de contar la cuota.
    - Tests: `features/loans/equilibrio-al-cerrar.spec.ts` (5, el efecto en el
      equilibrio por el camino real `paraEquilibrio` → shared) y
      `pages/Loans.cerrar.spec.tsx` (5, el CABLEADO: que el botón mande el
      `PATCH` y que el que debe no lo tenga habilitado). Medido por mutación:
      dejar de pasar `closedAt` en `paraEquilibrio` tumba 3, habilitar el botón
      siempre tumba 1 y mandar `null` en vez de la fecha tumba 1.
  - **"Faltan X" son DOS lecturas**, al ritmo objetivo y al real. Una sola miente
    con pagos irregulares, que es el caso real.
  - **Anular reemplaza a borrar**: el pago queda tachado en el historial con su
    motivo y el saldo vuelve a subir.
  - Que un pago personal **genere deuda se pregunta**: la casilla aparece solo
    cuando lo puso una persona, no la caja.
  - ⚠️ **Quién paga una cuota NO es el acreedor del préstamo.** Las 4 cuotas
    históricas las puso el **propietario**, no el prestamista. Una versión del
    puente resolvía el nombre contra `loan.counterparty` y las cuatro filas
    pasaron a decir "Una contraparte" apenas el backfill llenó
    `counterpartyId`. Hoy el **nombre viaja CON el pago** (`p.counterparty`):
    buscarlo por separado ya se leyó mal una vez. `null` = la caja.
    **Con `counterpartyId` nulo el bug no se veía**: apareció recién al correr
    el backfill contra la base local, no en los tests.
  - ⚠️ **El Dashboard y esta pantalla pasan los préstamos por `paraEquilibrio()`**
    antes de `monthlyLoanPayments`: la cuota viene en SU frecuencia y hay que
    normalizarla. Pasar el préstamo crudo contaría una cuota semanal de $50 como
    $50 al mes.
- **Caja** (`pages/Cash.tsx`, `features/cash/api.ts`, en Finanzas; rediseñada el
  2026-10-05, shared 0.21.0): saldo del negocio, lo que se le debe a la
  contraparte y al prestamista, las **conciliaciones** y los movimientos de
  plata pura. Todo lo DERIVA el servidor; las mutaciones devuelven el resumen y
  se guardan directo en la caché `['cash']`. ⚠️ Las compras que paga la
  contraparte NO se cargan acá: van en **Gastos** con **"¿Quién lo pagó?"**
  (la contraparte, también editable desde la columna "Pagó"), y las cuotas en
  **Deuda** con el mismo campo. Categoría de gasto: **Diseño**.
  - ⚠️ **La cuenta es COMPARTIDA: son CUATRO números, no dos.** Esperado del
    negocio · total de la cuenta · personal declarado · real del negocio
    (`total − personal`). **Nunca** se compara el total contra el esperado. Lo
    personal **lo declara el dueño**; el sistema no puede saberlo (su plata
    entra y sale por fuera). Se sugiere el de la conciliación anterior.
  - **Conciliar es en DOS pasos**: "Guardar borrador" y, viendo las cuatro
    líneas y el reparto, "Confirmar". El diálogo no se cierra al guardar, o el
    paso de previsualización nunca se vería.
  - ⚠️ **El reparto NO se calcula en el front**: viene en `reconciliation.plan`,
    que el servidor arma por el mismo camino que `confirm()`. Deducirlo de
    `obligations` (sin filtro de fecha, contraparte por defecto) mostraría
    deudas que el servidor va a ignorar al conciliar una fecha pasada.
  - **Elegir la deuda destino del faltante** (fase 4, 2026-10-06, shared
    0.24.0): un `Select` en el diálogo, con "La más antigua (automático)" por
    defecto. Lo alimenta **`useShortfallPlan`** (`features/cash/api.ts`), que
    pega a `GET /cash/reconciliations/:id/plan?targetSource&targetSourceId`.
    - ⚠️ **Las opciones salen de `obligations` de ESE endpoint, nunca de
      `summary().obligations`.** Es el mismo bug de la fase 1 corrido a la
      lista de opciones: la del resumen viene sin filtro de fecha y con la
      contraparte por defecto de la organización, así que ofrecería deudas que
      confirmar rechaza con un 400.
    - ⚠️ **Si va a atribuir lo decide el servidor** (`willAttribute`), no una
      copia de la regla en el front. Mientras esa consulta no responda, el
      botón **Confirmar va deshabilitado**: confirmar a ciegas mandaría
      `attributeShortfall: false` y saltearía la atribución en silencio.
    - El endpoint es **caro** (arma el ledger entero): la consulta solo corre
      con el diálogo abierto y con un borrador, lleva la deuda elegida en la
      `queryKey` con `staleTime` de 60 s —volver a una elección reciente no
      pide nada— y **se apaga mientras se confirma**, porque si no la
      invalidación de `useCashMutation` dispara una previsualización de un
      borrador que acaba de dejar de serlo y el servidor la rechaza con un 400.
    - ⚠️ **`useCashMutation` también invalida `['cash','shortfall-plan']`**, por
      lo mismo que invalida `breakdown`: corregir un borrador NO cambia su id,
      así que sin eso quedaría en pantalla el reparto del total anterior.
    - El texto de la opción por defecto **sigue a `applicationOrder`** ("La más
      reciente" con `NEWEST_FIRST`): fijarlo en "la más antigua" nombraría
      justo la deuda contraria a la que cobra primero.
    - ⚠️ Con opciones tan largas, el popup del `Select` **sobresale ~9 px del
      viewport a 375** (el primitivo no le pone `collisionPadding`). Medido: el
      texto y el tilde de la opción elegida se ven enteros y la página no
      scrollea de lado, así que se dejó; si alguna vez hay que arreglarlo, va
      en el primitivo, no en esta pantalla.
  - La atribución automática del faltante está **apagada por defecto** y es por
    cuenta; una diferencia **a favor no ofrece nada**. Anular revierte el ajuste
    y deja la fila tachada en el historial.
  - **Nombres dinámicos en TODO el panel** (fase 2, 2026-10-05): `grep -rn
    "Vanan" apps/web/src` da **vacío**. `PAID_BY_LABELS` pasó a ser la función
    `paidByLabels(nombre)` — con una constante volvía el nombre propio al
    código — y en 2026-10-09 se borró del todo: los nombres salen ahora de la
    contraparte de cada fila. El del dueño sale de **`useOwnerName()`**
    (`features/cash/api.ts`), que lee `useCounterparties()`: ⚠️ **no uses
    `useCash()` para esto**, ese resumen trae el ledger entero, las obligaciones
    y todas las conciliaciones. Es un hook: va en el cuerpo del componente,
    nunca dentro de un `map` ni un callback.
  - **Configuración → Caja** (sección propia, no bajo "Moneda": las tasas son
    presentación y esto es quién pone la plata). Dos tarjetas en
    `features/cash/`: `CounterpartiesCard` (contrapartes, con sus 409 del
    servidor mostrados tal cual vía `apiErrorMessage`) y `CashAccountsCard`
    (cuentas + reglas de conciliación).
    - ⚠️ La casilla de **atribución automática** escala a ámbar con icono
      cuando se enciende: el riesgo se vuelve real justo ahí, y una advertencia
      gris constante se lee como pie de página.
    - ⚠️ El selector de contraparte **incluye la inactiva que ya tiene atada la
      cuenta**. Filtrando solo activas, editar una cuenta vieja mostraría el
      select en blanco y guardar le cambiaría la contraparte sin que nadie lo
      pida.
    - ⚠️ **No hay hook compartido para guardar settings**: cada tarjeta arma su
      `useMutation` con `api.patch('/settings', ...)` e invalida `['settings']`.
    - El límite de multicuenta va **al pie de la tarjeta**, no escondido: solo se
      concilia la cuenta principal.
  - **Se lee en el teléfono y cada línea se abre** (fase 3, 2026-10-05, shared
    0.23.0). Las tres tablas de Caja tienen **tarjetas bajo `sm` y tabla desde
    `sm`**.
    - ⚠️ **Lo que no se puede duplicar es la LÓGICA, no el markup.** Cada
      tarjeta arma primero un array de filas **ya resueltas** —`money()` ya
      llamado, decisiones ya tomadas, handlers ya cerrados sobre su dato— y lo
      mapea dos veces con JSX tonto. Nada de `hidden sm:block` con dos árboles
      escritos a mano, y nada de conmutar con `matchMedia` (salto de hidratación
      y JS para algo que resuelve el CSS).
    - **"De dónde sale el saldo" es desplegable**: `GET /cash/breakdown/:cat`
      vía `useCashBreakdown`, **lazy** (`enabled: category != null`) y **una
      sola categoría abierta por vez**. El pie de cada lista muestra el total
      del detalle: si alguna vez no coincide con la línea, el dueño lo ve.
    - ⚠️ **`useCashMutation` NO invalida: pisa la caché con
      `setQueryData(['cash'], data)`.** Por eso hay que invalidar
      `['cash','breakdown']` ahí explícitamente, o el detalle queda viejo
      mientras la línea de arriba ya cambió. Las mutaciones que sí hacen
      `invalidateQueries(['cash'])` **no** necesitan nada: React Query invalida
      por prefijo.
    - ⚠️ **El `total` del endpoint viene SIN signo** (los `amount` son
      positivos; el signo lo pone `CASH_SIGN` del motor). La línea y el detalle
      salen **los dos** de `CASH_SIGN`: los literales `-b.expenses`,
      `-b.filament`… murieron, eran una segunda fuente de signos conviviendo
      con el motor.
    - Una categoría en 0 **no se dibuja** (filtro preexistente), así que toda
      categoría que se puede abrir vale ≠ 0 y **un detalle vacío es siempre un
      BUG**: se dice con esas palabras, no con un "sin movimientos"
      tranquilizador.
    - ⚠️ **Las líneas son ONCE desde la fase B** (2026-11-10): `CashCategory`
      ganó `consumables` y `supplierAdvances`. **Acá no hubo que tocar nada más que
      `etiquetasSaldo`**: las filas se recorren desde `CASH_SIGN`, que es la
      única lista, y una categoría nueva aparece sola — pero su etiqueta en
      español es obligatoria (`Record<CashCategory, string>` no compila sin
      ella).
    - ⚠️ **`services` y `advertising` NO existen todavía**, y no es un olvido:
      una categoría de Caja se agrega **con lo que la llena** (fase (c)).
      `services` llegó a estar y se sacó el mismo día. Si hace falta una línea
      nueva, el cambio en el panel es **una etiqueta**; lo que hay que tener
      resuelto es el productor.
    - ⚠️ **Las dos etiquetas nuevas dicen más de lo que parece, y hay un test
      que las fija** (`pages/Cash.etiquetas.spec.tsx`): «Insumos comprados **por
      factura**» porque un insumo cargado como gasto directo cae en «Gastos
      generales» (asimetría con el filamento, deuda conocida de la fase (c)), y
      «Anticipos a proveedores (**pagado por encima de lo recibido**)» porque
      son tres puertas —lo que no llegó, la factura pagada de más y la recibida
      a un precio menor al pedido—, no solo «sin recibir». Hasta ese test el
      panel no tenía ni una aserción sobre esos textos: la única guarda era que
      `Record<CashCategory, string>` no compila sin ellos.
    - Badge **"Importado"** solo donde `source === 'EXCEL_IMPORT'`.
      `MIGRATION` y `RECONCILIATION` no son importaciones y una insignia de más
      vuelve ruido a todas.
    - "Ajustada con $X" enlaza al `OwnerMovement` que la ajustó
      (`#mov-{id}` + `scroll-mt-24` + realce con `:target`).

> ⚠️ **Verificar Caja en local es difícil y el modo honesto está acotado.** Los
> datos locales **no tienen** ninguna conciliación ajustada, ninguna fila
> `EXCEL_IMPORT` ni ningún retiro parcialmente aplicado, y **varias de las once
> categorías valen 0**, así que no se dibujan. Para medir esos casos: inyectar
> el dato **en el render** con un bloque temporal, medir, revertir y confirmar
> con `grep`. **Nunca escribirlo en la base del dueño.**
>
> ⚠️ **El panel del escritorio de Claude no scrollea** (renderiza a altura
> completa) y las capturas del pane salen en negro a tamaño móvil. Para medir
> scroll o sacar una captura hace falta un Chrome real. Medir el **DOM**, no la
> foto.
- **Producción** (`pages/Production.tsx`): dos mediciones que se cargan en dos
  lugares, y no da lo mismo:
  - **Horas** → `ReadingsCard` en esa misma pantalla: una lectura por mes con
    lo que MARCA el contador de cada máquina, igual que el conteo de rollos.
    NO se suman las horas de los pedidos, porque también se imprime fuera del
    negocio y eso gasta vida útil. Guarda al salir del campo (`onBlur`) y avisa
    en rojo si el número es MENOR que el del mes anterior (un contador no baja).
  - **Fallos** → `features/orders/ProductionCard.tsx`, en el detalle del pedido.
  ⚠️ Esa tarjeta usa un input propio y NO `NumberInput`: el valor de
  `NumberInput` es `number` y el vacío colapsa a 0, pero acá **vacío significa
  "sin medir" y 0 significa "sin fallas"**. Confundirlos llenaría la tasa real
  de ceros que nadie midió. Lo mismo vale para la lectura: sin lectura,
  `lifeUsed` es **null**, no 0 %.
- **Reposición de equipos** (`features/equipment/api.ts`): tarjeta por máquina
  (repuesto / falta / %), con el reparto en cascada por orden de compra. Lo
  calcula el SERVIDOR sobre toda la historia: **no depende del filtro de
  fechas**. Reemplazó a la tarjeta "Recuperación de la inversión", que sí
  dependía del rango y por eso mostraba un negocio distinto según lo elegido.
- ⚠️ **La UTILIDAD se mide contra los gastos OPERATIVOS**, no contra todo lo
  que salió (`agg.gastosOperativos` = gastos − inversión). Comprar una impresora
  no es perder ese dinero: es inversión que el negocio devuelve, y es la misma
  definición que usa Reposición de equipos. Restándola, el KPI contaba las
  máquinas como gasto mientras el texto de esa tarjeta, en la MISMA pantalla,
  decía "las impresoras no son gasto: son inversión". El KPI "Gastos" muestra el
  operativo y anuncia la inversión aparte en su renglón de apoyo, para que la
  resta se pueda seguir a ojo. Lo mismo en **Gastos** (`pages/Expenses.tsx`):
  el total incluye la inversión y la tarjeta "De inversión" es un
  SUBCONJUNTO, no un segundo monto — sin decirlo, se leen como dos cubetas que
  se suman.
- ⚠️ **En Gastos los tres KPIs se calculan sobre LO QUE SE VE** (2026-10-10),
  la misma regla que ya seguía Ventas. La tabla mostraba `visibleRows` y los
  totales sumaban `rows`: con el filtro de proveedor puesto se veían 2 gastos y
  un "Total del periodo" que seguía siendo el de los 87. Los deriva
  `totalesGastos(visibleRows)`, pura y exportada (`pages/Expenses.tsx`).
  - ⚠️ **La ETIQUETA cambia con el número**: con filtros puestos dice "Total de
    lo que se ve" y su pie, "N de M gastos"; además un renglón nombra los
    filtros activos y ofrece "Quitar filtros". Dejar el cartel "Total del
    periodo" sobre un número filtrado es cambiar una mentira por otra.
  - **Las opciones del filtro de proveedor salen de las FILAS CARGADAS**, no del
    directorio entero (el patrón de `PurchasesTab`), así que no se puede elegir
    un proveedor que deje la tabla vacía; se agrupan por **id** y no por nombre,
    y el select **no se dibuja** si ninguna fila del rango tiene proveedor.
  - **El vacío distingue los dos casos**: "sin gastos en este periodo" vs
    "ninguno de los M pasa el filtro", y en el segundo el botón es "Quitar
    filtros" y no "Registrar gasto" — mandaría a cargar un gasto que ya existe.
  - ⚠️ Los textos de los filtros viven en `TIPOS_DE_GASTO` y `CASILLAS`, dos
    listas que alimentan los controles **y** el renglón de filtros: con el texto
    escrito dos veces, renombrar una opción deja al aviso diciendo el nombre
    viejo. El renglón lo arma `etiquetasDeFiltro(tipo, casillas, proveedor)`,
    pura y con test, y **tiene que nombrar las casillas**: un recorte que cambia
    el total sin nombrarse es un número que cambió solo.
  - **LO QUE DERIVA ESTA PANTALLA VIVE EN `features/finance/expenses-view.ts`**
    (2026-10-10), como Ventas con `sales-view.ts`: `TIPOS_DE_GASTO`, `CASILLAS`,
    `TODOS`, `tipoSeguro`, `pasaTipo`, `pasaCasillas`, `etiquetasDeFiltro`,
    `totalesGastos`, `filaDeGasto` y los tipos `FilaGasto` y `Casillas`. La
    pantalla se queda con el JSX, los hooks y las mutaciones.
    ⚠️ No es prolijidad: mientras vivían dentro de `pages/Expenses.tsx`, su spec
    las importaba DESDE la pantalla y arrastraba React, React Query y axios para
    probar una suma — un import roto en cualquier rincón de la pantalla tumbaba
    el test de una función intacta y el fallo señalaba al lugar equivocado.
    `matchesType` era un closure de 9 ramas **sin un solo test**: salió tal cual
    como `pasaTipo(filtro, gasto)` y hoy son siete, todas cubiertas.
  - ⚠️ **UN DESPLEGABLE DE TIPO + DOS CASILLAS COMBINABLES** (2026-10-11,
    decisión del dueño). Hasta esa fecha el desplegable tenía NUEVE opciones y
    mezclaba **tres ejes distintos**: recursos (*qué compraste*: Impresoras ·
    Filamentos · Insumos), categorías (*de qué clase es*: Mantenimiento ·
    Publicidad · Diseño · General) y dos **transversales** que no son tipos de
    gasto — `investment` es *cómo se cuenta* (lo que el negocio devuelve) y
    `owner` es *quién pagó*. Cruzaban con todas las demás: una impresora que
    puso el dueño salía en "Impresoras", en "Inversión" **y** en "Los puso una
    persona", y con filtros que se solapan **las partes no suman el total** —
    que acá es un número de plata.
    - **El desplegable quedó con los SIETE tipos de verdad, mutuamente
      excluyentes**: cada gasto cae en uno y solo uno. `investment` y `owner`
      SALIERON de la lista.
    - **Al lado, dos casillas** (`CASILLAS`, `pasaCasillas`): **«Solo
      inversión»** y **«Solo lo que puso una persona»**. Se combinan entre sí
      **y** con el tipo, con un Y: así se puede pedir "filamentos que puso
      Evanan", que con un solo desplegable era imposible.
    - ⚠️ **Esto REVIRTIÓ la exclusión de la inversión en "General"** que se
      había decidido esa misma mañana (y que tenía su test puesto para que no
      pasara en silencio — hizo su trabajo justo acá). Con nueve opciones, una
      inversión sin ficha enlazada salía en "General" y en "Inversión" a la vez.
      Con siete tipos disjuntos, esa exclusión dejaría un **agujero**: una
      inversión que no es impresora, ni filamento, ni insumo —una herramienta,
      un mueble— no caería en NINGÚN tipo y las partes volverían a no sumar el
      total, ahora por el otro lado. La decisión anterior era correcta para
      nueve opciones; en siete, estorba. El test dice las tres vueltas y por
      qué: `expenses-view.spec.ts`, *"general INCLUYE la inversión…"*.
    - ⚠️ **Una opción nueva del desplegable tiene que ser DISJUNTA de las otras
      seis.** Si cruza con alguna, el lugar es una casilla.
  - **LOS CUATRO FILTROS SE RECUERDAN** (2026-10-10, las casillas el 2026-10-11):
    `usePersistentState` con `expenses:tipo`, `expenses:proveedor`,
    `expenses:solo-inversion` y `expenses:solo-persona`, como el resto del panel
    (el rango de fechas de esta pantalla ya lo hacía, con `daterange:expenses:*`).
    Los dos de valor cerrado pasan por su **valor seguro** antes de usarse.
    - ⚠️ **Las casillas NO llevan valor seguro, y no es un olvido**: un booleano
      no tiene valores imposibles. `usePersistentState` ya cae al inicial si el
      JSON no parsea, y un JSON válido pero raro se lee por verdad (`0`/`null`/
      `""` → sin marcar; `1`/`"x"` → marcada). Lo peor que puede pasar es abrir
      con una casilla marcada, y eso **se ve**: la casilla aparece tildada y el
      renglón de filtros la nombra. Es exactamente lo que NO pasaba con el tipo.
    - ⚠️ **Un `expenses:tipo` viejo con `'investment'`/`'owner'` existe de
      verdad** (fueron opciones hasta esa mañana) y cae a "todos" por
      `tipoSeguro`, sin caso especial. Con test de la función y de la pantalla.
    - ⚠️ **El de tipo no lo tenía, y persistir sin eso es el bug.** En un
      `useState` arrancaba siempre en "todos" y un valor imposible no podía
      existir; guardado en localStorage sí puede —una opción retirada o
      renombrada, un valor de una versión anterior— y el filtro queda apuntando
      a algo que no existe. Lo cierra `tipoSeguro` (pura, con test), que cae a
      "todos" igual que el de proveedor.
    - ⚠️ **QUÉ SE ROMPE SIN `tipoSeguro`, y NO es lo que decía acá** (medido por
      mutación el 2026-10-11): **la tabla no se vacía**. El respaldo de
      `pasaTipo` es *mostrar* (`default: true`), así que un valor que no está en
      su `switch` deja pasar todo igual — quitarle el `tipoSeguro(…)` al
      cableado de la pantalla **no tumbaba ni un test**. Lo que queda roto es el
      **control**: el `Select` no encuentra opción con ese valor y el trigger se
      queda **en blanco**, un filtro del que no se puede saber qué filtra. Hay
      un test de pantalla que lee el TEXTO del desplegable. La red de la tabla
      sigue haciendo falta por si alguien agrega una rama a `pasaTipo` sin
      agregar su opción a `TIPOS_DE_GASTO`.
    - El test de `tipoSeguro` **recorre TODA la lista** `TIPOS_DE_GASTO`: una
      opción nueva que se olvide de la función rompe el test en vez de dejar el
      desplegable en blanco.
    - ⚠️ **`CASILLAS` tiene su propio inventario desde el 2026-10-11**
      (`describe('inventario de CASILLAS')`), que antes no existía: una tercera
      clave sin su rama en `pasaCasillas` **no rompía nada**, la casilla se
      dibujaba, se marcaba y la lista no se movía. Lo mide por
      **COMPORTAMIENTO**: con esa casilla marcada, que algún gasto pase y
      alguno NO —que exista una propiedad con ese nombre no prueba que filtre,
      con la rama vacía está igual— y que su etiqueta salga en
      `etiquetasDeFiltro`, más que los dos textos sean distintos. El precio:
      una casilla nueva necesita además un candidato que su rama rechace, y si
      falta el test se pone rojo pidiéndolo.
    - ⚠️ `TODOS` (= `'ALL'`) es el centinela de "no filtrar" de **los dos**
      filtros de valor cerrado, en una constante. Es un valor y no la ausencia
      de uno porque el `Select` de marca prohíbe `value=""`.
    - ⚠️ No hay caso especial para `TODOS` dentro de `tipoSeguro`: no está en la
      lista, cae por el camino normal y el respaldo **es ese mismo valor**. Un
      `if (guardado === TODOS) return TODOS` arriba sería **código muerto** —
      devuelve lo mismo y ninguna mutación puede tumbarlo—; se escribió y se
      borró el mismo día.
  - **LAS DOS CASILLAS VAN JUNTAS EN UN `col-span-full`** (2026-10-11). Con
    cuatro controles en la barra (periodo, tipo, proveedor y las dos casillas),
    a 375 px `FilterBar` es una grilla `auto-fit minmax(9rem, 1fr)` que da **dos
    columnas de ~166 px**: ahí "Solo lo que puso una persona" se partiría en
    tres renglones. Las dos casillas van en **un** contenedor
    `col-span-full sm:col-span-1` con `flex-wrap`, así que se reparten la fila
    entera y, si no entran las dos, la segunda baja — el mismo criterio que el
    `DateRangePicker`. Queda: periodo / tipo + proveedor / casillas.
  - **TARJETAS EN EL TELÉFONO** (2026-10-10): era la última lista de finanzas sin
    ellas. Medido ese día: a 375 px la tabla medía **884 px dentro de un
    contenedor de 341**, o sea el 39 % de la fila a la vista y el resto de
    costado. Patrón de la casa: `hidden md:block` para la tabla,
    `md:hidden divide-y` para las tarjetas.
    - ⚠️ **Lo que no se duplica es la LÓGICA.** Hay **UN** array de filas ya
      resueltas (`filaDeGasto`, pura y con tests: día recortado, etiqueta,
      monto ya pasado por `money()`, duración ya armada, `deFactura`,
      `pagadorId`) que las dos presentaciones mapean con JSX tonto, y los cuatro
      controles —`EtiquetaDeTipo`, `MarcaDeFactura`, `SelectorDePagador`,
      `BotonBorrar`— existen **una sola vez**. Con dos árboles escritos a mano,
      el día que cambie una columna se arregla uno y se olvida el otro; acá lo
      que se olvidaría es justo lo que cuida la plata: la fila **de factura** va
      **sin tacho** y con el pagador **`disabled`**, porque la API rechaza las
      dos cosas con un 400.
    - ⚠️ En la fila resuelta, **ausencia y cero son cosas distintas**:
      `cantidad` es `string | null` y el guion lo pone cada presentación (la
      tabla tiene que llenar la celda; la tarjeta no dibuja la línea). Con
      `quantity || …` una compra de **0 rollos** dejaría de verse. Tiene test.
- ⚠️ **El punto de equilibrio se compara contra los INGRESOS** (`agg.ingresos`
  = ventas + abonos de pedidos), no contra `agg.ventas`. Con solo las ventas de
  mostrador, la tarjeta decía "vendiste $5,00 · 3 %" mientras la de Metas, justo
  debajo, decía "$68,50 · 27 %": dos números distintos para lo mismo en la misma
  pantalla.
- **Alertas proactivas**: `ProfitabilityAlert` (productos por debajo del margen
  mínimo → `/products`), `CampaignAlert` (campañas `LOSS`/`AT_RISK` con inversión
  > 0 **y VIGENTES** → `/campaigns`; ver abajo), **`AtrasoDeCompraAlert`**
  (facturas de compra que no llegaron cuando dijeron → `/compras`, 2026-10-10) y
  **`StockCountAlert`** (falta contar el stock del mes anterior →
  `/filament/stock?mes=…`, 2026-10-10).
  ⚠️ **Las cuatro comparten UNA caja, `AvisoDelDashboard`** (`Link` ámbar,
  ícono, número en negrita, detalle apagado al lado y un botón de descartar
  opcional): con cuatro cajas escritas a mano, la que se toque queda distinta y
  en esta pantalla eso significa que ninguna se distingue del contenido. El
  botón de descartar va **fuera del `Link`**, como hermano: anidado, tocarlo
  navegaría además de descartar (y un `<button>` dentro de un `<a>` tampoco es
  HTML válido). ⚠️ Y **ninguna calcula**: el atraso lo decide
  `facturasAtrasadas` de shared, la MISMA función que destaca las facturas en
  Compras, y el conteo pendiente, `conteoDeStockPendiente`, las dos con
  `todayKey()` como "hoy". Si el Dashboard contara por su cuenta, el día que la
  regla cambie el aviso diría "3" y la pantalla a la que lleva mostraría 2.
  ⚠️ **No todas se dibujan igual desde el 2026-10-10**: las tres que exigen una
  ACCIÓN van a la vista y los dos recordatorios descartables
  (`StockCountAlert`/`LecturaDeHorasAlert`, hoy hooks) van colapsados en un
  renglón — ver "Los recordatorios van en UN renglón que se despliega".

#### Los recordatorios que SE PUEDEN CALLAR (Fase 6, 2026-10-10)

> ⚠️ **El riesgo de esta familia de avisos es el RUIDO.** Uno que aparece
> siempre deja de verse, y cuando eso pasa también deja de verse el que
> importaba. Por eso los dos nuevos **se descartan** y ninguno aparece si no hay
> nada que hacer.

- **`StockCountAlert`** — *"Falta contar el stock de septiembre de 2026."*
  Aparece cuando **empezó un mes nuevo y el anterior quedó sin cerrar**, desde
  el día 1. ⚠️ **Va en el Dashboard y no en Stock del mes** (decisión del
  dueño): el mes pasado no contó porque **no entró** a esa pantalla, así que un
  aviso que viviera ahí llega tarde por definición.
  - Lo decide `conteoDeStockPendiente(ultimoMesCerrado, hoy)` de shared, sobre
    `GET /filament/stock/last-closed`. Las tres puertas que lo apagan están
    probadas ahí: el mes anterior ya cerrado, **ningún mes cerrado todavía** (un
    negocio que arranca no tiene nada que contar) y el cierre adelantado.
  - ⚠️ **El enlace lleva el mes pendiente** (`?mes=2026-09`, que `StockTab`
    lee y valida): sin eso abre el mes EN CURSO —que todavía no se puede
    cerrar— y hay que volver con la flecha, fricción justo en la acción que el
    aviso viene a pedir.
- **`LecturaDeHorasAlert`** — *"Hace 51 días que no anotás las horas de tus
  impresoras."* / *"Nunca anotaste las horas de tus impresoras."* → `/production`.
  Lo decide `lecturaDeHorasPendiente(maquinas, hoy)` de shared sobre
  `GET /printers/usage`; sin impresoras cargadas no aparece.
  - ⚠️ **Sin ninguna lectura NO puede decir "hace N días"**: dice otra cosa.
  - El umbral es `DIAS_SIN_LECTURA = 35`, justificado en el código: la lectura
    es MENSUAL y se anota al cierre, así que durante todo el mes siguiente
    todavía está a tiempo (31 días como máximo) y un umbral de 30 molestaría sin
    que nada esté atrasado.
- ⚠️ **El descarte se guarda con el MES**, no con `descartado: true`
  (`dashboard:aviso-conteo` y `dashboard:aviso-lecturas`, **una clave por
  aviso**): así dura **hasta que el mes cambie**. Si volviera al recargar sería
  ruido; si no volviera nunca, sería un aviso perdido. Los dos extremos están
  testeados.
- ⚠️ **Las DOS claves del descarte tienen que ser distintas, y el test que lo
  fija NO es el obvio.** Con la clave copiada, callar un aviso callaría al otro;
  pero los dos guardan meses distintos (el del conteo, el mes pendiente; el de
  las lecturas, el mes en curso), así que el caso donde coinciden es **un mes
  después**: callar las lecturas en noviembre guarda `'2026-11'` y en diciembre
  el conteo pendiente ES noviembre, con lo que ese aviso aparecería **ya callado
  sin que nadie lo callara**. El primer test que escribí pasaba igual con las
  claves pisadas; lo destapó la mutación y el que lo mata es el de dos pasos.
- ⚠️ **Eran CINCO avisos posibles y apilados no entraban en un teléfono.**
  Cada caja mide ~68 px más 20 de separación: los cinco juntos son ~440 px de un
  viewport de 844, o sea los KPIs abajo del pliegue (con el encabezado, el
  filtro de fechas y el checklist de onboarding todavía arriba). **Resuelto el
  2026-10-10 colapsando los dos recordatorios** — ver abajo.

#### Los recordatorios van en UN renglón que se despliega (2026-10-10)

> Decisión del dueño: **los tres avisos que exigen ACCIÓN se quedan a la
> vista** (margen, campaña floja, compra atrasada: son plata que se está
> perdiendo) y **los dos RECORDATORIOS descartables se colapsan** en un solo
> renglón. Vive en `RecordatoriosDelDashboard` (`pages/Dashboard.tsx`).

- **El renglón:** `2 recordatorios` en negrita + `conteo de stock y lecturas de
  horas` apagado al lado (cortado con "…" y el texto entero en el `title`: tiene
  que ser UN renglón, que es su razón de existir) + chevron. Desplegado, debajo
  salen las dos cajas ámbar **con sus textos y enlaces intactos**.
- ⚠️ **El detalle se DERIVA de los recordatorios** (un campo `resumen` por
  recordatorio, unidos con `listaEnEspanol`), no de un texto escrito a mano:
  así el tercero que se sume queda nombrado solo. Y **"2 recordatorios" a secas
  no alcanzaba**: una caja cerrada sin etiqueta no se abre todos los días.
- ⚠️ **Con CERO no se dibuja NADA** (ni un renglón que diga "0").
- ⚠️ **Con UNO SOLO tampoco hay renglón: va el aviso, directo.** Un renglón que
  dice "1 recordatorio" mide lo mismo que el aviso que esconde —no recupera ni
  un píxel— y encima pide un toque para leer algo que ya cabía. El colapso
  existe por el ALTO, así que donde no hay alto que ganar no hay colapso. Al
  descartar uno de los dos, el renglón se va y queda el otro a la vista.
- ⚠️ **El renglón NO es ámbar**, es gris con borde. Si compitiera por la misma
  atención que los tres de arriba habríamos bajado el alto sin bajar el ruido.
  (En oscuro, `bg-muted` sin borde es del mismo navy que la tarjeta y la fila se
  ve rota — misma trampa que `ProgressBar`.)
- ⚠️ **Los dos recordatorios son HOOKS, no componentes**
  (`useRecordatorioDeConteo` / `useRecordatorioDeLecturas`, devuelven
  `Recordatorio | null`). Como componentes decidían adentro si aparecían, así
  que desde afuera **no se podía saber cuántos hay** — que es justo lo que el
  renglón necesita. El descarte **no cambió**: cada uno sigue con su clave y su
  misma trampa de los dos meses.
- **Desplegado/colapsado es de la SESIÓN** (`React.useState`): nace cerrado en
  cada carga, que es el estado que recupera el alto, y no toca `localStorage`,
  así que no puede chocar con las dos claves del descarte.
- **Alto recuperado** (razonado sobre las medidas de arriba, no medido en
  navegador): los dos recordatorios pasan de 2 × (68 + 20) = 176 px a un
  renglón de ~40 px + 20 de separación → **~116 px** menos con los cinco
  encendidos.
- Tests: 8 en `pages/Dashboard.avisos.spec.tsx`. Medido por mutación: borrar la
  guarda de cero tumba 1, colapsar también al único tumba 9, y **meter uno de
  los tres de acción dentro del grupo tumba 1** (el test que los exige a la
  vista con el renglón cerrado — sin él, el día que alguien decida que la
  compra atrasada "también se puede descartar", la plata deja de avisar).
  ⚠️ **El test de "callar uno no calla al otro" había que escribirlo DOS
  veces**, una por cada orden: callando solo el primero, el cableado que le
  manda a todos el `onDescartar` del primero pasa inadvertido.
- ⚠️ **Lo que NINGÚN test distingue** (sabido y aceptado): cablear el detalle a
  mano en vez de derivarlo de los `resumen`. Con exactamente dos
  recordatorios los dos caminos dan el mismo texto, así que no hay nada que
  medir hasta que exista un tercero. La derivación se defiende con el
  comentario, no con un test.
- ⚠️ `listaEnEspanol` va **sin `if` de guarda**: la rama de "una sola parte" es
  inalcanzable (el renglón solo existe con dos o más) y ninguna mutación la
  tumbaba. `Intl.ListFormat` haría esto sin código, pero sus **tipos piden
  subir el `lib` del `tsconfig` de ES2020 a ES2021** para toda la app: es una
  decisión de proyecto, no algo para colar en un cambio de alto del Dashboard.

#### Ventas → «Ventas de mostrador» (2026-10-02)

Renombre **solo de front**: el `kind` de la base y la API no se tocan (la API ya
rechaza crear `ENCARGO`). Lo demás:
- ⚠️ **Las 25 ventas `ENCARGO` se ocultan tras el interruptor «Ver histórico
  importado»** (`sales:ver-historico`, apagado por defecto), o el título mentiría
  sobre 25 de las filas. **Los tres KPIs (Total vendido · Cantidad · Ticket
  promedio) se calculan sobre LO QUE SE VE**: si no, la tabla mostraría 97 filas
  y el total sumaría 122, y el ticket volvería a dividir entre 25 "ventas" que
  son semanas enteras. La columna "Tipo" solo aparece cuando hay histórico a la
  vista de verdad. Se fue el KPI «Cobrado de encargos»: mezclaba dos flujos y
  contradecía el título (ese dato vive en el Dashboard y en Encargos).
- **Sin columna «Cliente»** (casi siempre vacía): el cliente va debajo de la
  nota cuando existe, en tabla y en tarjetas.
- **Dos vistas sobre los MISMOS datos** (`sales:vista`): **Registros** (la tabla)
  y **Resumen semanal** (semanas lunes→domingo, mejor día en oro, día sin ventas
  con borde punteado y un tercer estado para los días fuera del rango — que no
  son "sin ventas"). ⚠️ **No existe el dato de "días que no se trabajó"** (en el
  Excel se pintaba a mano), así que el promedio se calcula **por día con venta**
  y la pantalla lo dice: dividir entre 30 días cuando se trabajaron 20 da un
  número que no significa nada.
- Filtros `Select` de Cliente, Canal y Campaña (`sales:cliente|canal|campana`),
  con valor seguro. ⚠️ **Solo se dibujan cuando hay algo que elegir**: hoy las
  122 ventas tienen `clientId`/`originChannel`/`campaignId` en null, así que no
  se ven hasta que se carguen ventas con esos datos.
- ⚠️ **`formatStoredDay` de `lib/today.ts` da `30/9/2026`, no `30/09/2026`**
  (`es-VE` sin `2-digit`). Ventas usa `formatoDiaVenta` de
  `features/finance/sales-view.ts`, con la MISMA regla UTC y dos dígitos.
  Unificarlos cambiaría la fecha en todas las pantallas que ya usan el otro.
- ⚠️ **`SaleRow` (en `features/finance/api.ts`) miente por omisión**: no declara
  `originChannel` ni `campaignId` aunque la API los manda siempre. Está
  extendido en `sales-view.ts` (`SaleRowFull`); conviene moverlo al tipo base.

#### La CADENA de caja (2026-10-10, shared 0.35.0)

Reemplaza las dos tarjetas que se contradecían. Con el filtro en "Este mes" el
Dashboard mostraba juntas **"Resultado de caja −61.20"** y **"Saldo en caja
102.83"**; el dueño leyó la primera como un saldo y se creyó en rojo teniendo
$102.83. Y ese −61.20 **no era plata**: ignoraba los $50 que puso de su
bolsillo, los $29.19 que se le devolvieron y contaba el Cyan por los $25 que
cuesta en vez de los $15 que salieron. Octubre, en caja, fue **−30.39**: venía
con 133.22 y le quedaban 102.83.

- **La cadena** (`CadenaDeCaja`, arriba de las tarjetas de Caja): "venías con $X
  · este mes $Y · te queda $Z", con **UNA sola definición, la de Caja**.
  - ⚠️ **Los tres cierran: `Z = X + Y`**, porque el del medio lo **DERIVA**
    `cashChain(antes, ahora)` de shared (saldo al final − saldo al principio).
    **No calcularlo por otro camino**: dos caminos distintos es exactamente cómo
    nació este bug, y no cierran el día que uno cambia.
  - ⚠️ **QUÉ DOS SALDOS PEDIR lo decide `cashChainCuts(from, to, todayKey())`**
    de shared (0.37.0, 2026-10-10), no el JSX. Los dos extremos son el MISMO
    `businessCash` con otra fecha de corte, así que se piden los dos con
    `useCashBalanceAt(...)` → `GET /cash/balance?at=`. Acá no hay con qué
    reconstruirlos (el saldo de Caja es de toda la historia y las listas traen
    solo el rango).
  - ⚠️ **Z era el saldo de HOY, siempre, y con un rango pasado la cadena
    mentía** (arreglado el 2026-10-10): elegías septiembre y el tramo del medio
    **se comía octubre entero**. La razón que se había dado para no arreglarlo
    —"Z tiene que dar el mismo número que la tarjeta Saldo en caja"— no se
    sostenía: pedir el saldo al final del rango no es otra definición de saldo.
    - Rango **ABIERTO** (termina hoy o después): `end: null` → el saldo de hoy,
      **no el de su `to`** (el 31 de octubre todavía no llegó). La pantalla
      normal no cambia de aspecto, no paga una consulta de más y su extremo
      derecho es al centavo el de la tarjeta de al lado.
    - Rango **CERRADO** (`to < hoy`): corta en su `to` y `closed: true`.
      ⚠️ **La palabra acompaña al número**: dice **"cerró con"**, agrega el día
      (`al 30/9/2026`) y **"hoy en caja $X"**. "Te queda" sobre el saldo del 30
      de septiembre afirma que esa plata está ahora en la cuenta.
    - La tarjeta **"Saldo en caja" no se toca**: sigue siendo el saldo de hoy.
      Son dos números distintos a propósito y cada uno dice cuál es.
    - ⚠️ **Mientras el saldo al cierre viaja, la cadena NO se dibuja** con el de
      hoy de relleno: ese relleno ES la mentira que se cerró, y además
      parpadearía de un número al otro.
  - ⚠️ Las fechas de corte van en **UTC** (`previousDay`, dentro de
    `cashChainCuts`) y el "hoy" en **LOCAL** (`todayKey()`): son las dos clases
    de fecha del proyecto, y cambiar una por la otra corre la cadena un día.
  - ⚠️ **Con el filtro en "Todo" —o un rango sin inicio— la cadena NO se
    dibuja**: no hay un "antes", los cortes vienen en null y
    `cashChain(null, …)` devuelve `null`. Se muestra solo el saldo.
  - ⚠️ **`useCashMutation` invalida también `['cash','balance']`**, por lo mismo
    que invalida `breakdown`: el resumen se pisa con `setQueryData`, así que
    nada refresca esa clave sola y la cadena quedaría con el "venías con" viejo.
- **«Resultado de caja» → «Resultado de la operación»**, y su pie dice qué
  **NO** incluye (aportes, devoluciones, cuotas del préstamo). La cuenta no
  cambió: sigue respondiendo "¿el taller se paga solo?". Lo que cambió es que ya
  no se hace pasar por caja.
- ⚠️ **El color de ALARMA es del SALDO, no del mes.** `Stat` ganó
  `accent="danger"` y lo usa el saldo cuando es negativo. Un mes en contra con
  plata en la cuenta no es una emergencia, y pintarlo igual que un saldo vacío
  enseña a ignorar el color.
- Toda la lógica de la cadena vive en funciones puras de shared (`cashChain`,
  `cashChainCuts`, `previousDay`, `isCalendarDay`) y en la API, que sí se
  testean; acá solo quedó el armado del JSX y la elección de la palabra a partir
  de `closed`. (Se mudó a shared porque `apps/web` no tenía runner; desde el
  2026-10-10 lo tiene, pero esas funciones son del motor y se quedan ahí.)

#### Cambios del 2026-10-02 (hay que conocerlos antes de tocar el Dashboard)

- ⚠️ **"Utilidad" se llamó «Resultado de caja»** (hoy «Resultado de la
  operación», ver arriba) y "Vendiste $X" pasó a
  "Ingresos cobrados". **Ningún número cambió**: la cuenta incluye abonos de
  encargos todavía no entregados, cuyo costo se registra después, así que es un
  resultado de CAJA y no una ganancia contable. Se evaluó pasar la app a
  devengado y se descartó (toca Dashboard, Encargos, Caja, Por cobrar,
  equilibrio, Metas, Reposición y el Excel, para corregir una distorsión chica
  con los montos actuales). Si algún día se hace, ese es el alcance real.
- ⚠️ **El punto de equilibrio mira SIEMPRE el mes en curso**, con sus propias
  consultas (`rangoDelMes`), no el filtro de arriba. Los tres niveles son
  mensuales y con "Todo" seleccionado la tarjeta decía que lo habías cumplido al
  400 %. Es la misma regla que ya seguía Metas.
- ⚠️ **Las 25 ventas `kind: 'ENCARGO'` NO entran en los gráficos por DÍA ni en el
  ticket promedio.** Son totales SEMANALES importados del Excel y están **todas
  fechadas el lunes** (la hoja no registraba el día): el lunes parecía el mejor
  día del negocio por $1.323 que son 25 semanas enteras, y el ticket promedio
  dividía entre 25 "ventas" de ~$53. Sí cuentan en los totales de plata y en el
  bloque **mensual**, donde una semana cae dentro de un mes. El gráfico lo dice
  al pie (`ChartCard` acepta `footnote`): un dato excluido en silencio es peor
  que uno mal dibujado.
- **Gráficos por CANAL**: "Ingresos por día" e "Ingresos por día de la semana"
  son barras **apiladas** (Mostrador oro / Encargos azul) y hay **UN solo
  selector de canal** para toda la sección (`dashboard:canal`) — con un control
  por gráfico se puede terminar comparando dos tarjetas filtradas distinto.
- **"Gasto por tipo de recurso" excluye la inversión**, igual que el KPI: con
  ella, la misma pantalla usaba dos definiciones de "gasto" y una impresora de
  $600 dominaba el gráfico mientras el KPI afirmaba que no era gasto.
- ⚠️ **La dona "Mostrador vs encargo" se colorea por la CLAVE (`kind`), no por
  la etiqueta.** Comparaba `entry.name === 'Encargo'` y la etiqueta pasó a ser
  "Encargo anterior" el 2026-09-14: la condición dejó de dar verdadera y los dos
  segmentos salían del mismo color, sin fallar ni avisar. El texto cambia cuando
  cambia el negocio; la clave no.
- ⚠️ **La dona la reparte `repartoPorCanal` de shared** (2026-10-10, shared
  0.36.0), no un `Map` sobre `Sale.kind`. **Encargos = ventas `ENCARGO` + los
  ABONOS del periodo; mostrador = ventas `COUNTER`**, así que su total es
  exactamente los KPIs "Ventas" + "Cobrado de encargos" de la misma pantalla.
  - Armada solo con `Sale.kind` era **ciega a los encargos**: las 25 ventas
    `ENCARGO` son el histórico semanal del Excel y se cortan el 2026-08-24;
    desde que la app manda, un encargo cobra **abonos**, no ventas. Con el
    filtro en octubre decía **100 % mostrador** ($26.75) mientras entraban
    $114.05 en 4 abonos: faltaba el **81 %** justo en el gráfico cuyo único
    trabajo es comparar los dos canales, y afirmaba lo contrario de la verdad.
    `byDay`, `byWeekday` y el KPI ya usaban `paymentRows`; la dona quedó afuera.
  - ⚠️ **Los abonos NO se convierten en `Sale` ni se suman dos veces**: entran
    una sola vez, del lado de encargos. El doble conteo es lo que la app evita a
    propósito desde shared 0.16.0.
  - ⚠️ **Sus etiquetas NO son `SALE_KIND_LABELS`** (`CANAL_LABELS`, local): ahí
    `ENCARGO` es "Encargo anterior", correcto en la tabla de Ventas y **falso**
    en la dona, donde el tramo ya incluye los abonos de hoy.
  - ⚠️ **La dona NO sigue al selector de canal, y lo dice en su pie.** Filtrada
    a un canal, una dona de dos tramos solo puede decir "100 %" — justo la
    mentira que se acaba de arreglar. El selector sí filtra bien los otros dos
    gráficos: sus series `encargos` salen de `paymentRows`, así que "Solo
    encargos" muestra los abonos (no hacía falta tocarlo).
  - ⚠️ **Sus dos colores son los MISMOS que los de los otros tres gráficos por
    canal** (mostrador oro / encargos azul). Venían al revés: en la misma
    pantalla el oro significaba mostrador en las barras y encargos en la dona.
  - El reparto vive en shared (`channels.ts`, 8 tests con números a mano,
    incluido "un mes solo con abonos no puede dar 100 % mostrador") y acá quedó
    solo el JSX.
- **`AnnualIncome` — "Ingresos por mes"** (la tabla del Excel del dueño): bloque
  al final con **su propio selector de año** (derivado de los datos) y, como
  Metas/equilibrio/Reposición, **no responde al filtro de arriba**. Tabla con los
  12 meses (los que no llegaron, marcados) ordenable por mes o por monto, y
  barras apiladas por canal + línea del total. ⚠️ **La línea se corta en el mes
  actual**: dibujar noviembre y diciembre en $0 la desploma y se lee como un
  derrumbe, cuando esos meses todavía no pasaron.
- ⚠️ **`CampaignAlert` avisa SOLO de campañas vigentes** (`isCampaignVigente`).
  Avisaba de campañas terminadas el 23/09 pidiendo "revisalas antes de seguir
  invirtiendo": pedir una acción imposible enseña a ignorar el aviso. El estado
  que se MUESTRA en la lista y el detalle también es el derivado
  (`campaignDisplayStatus`), porque nada mueve el `status` guardado a FINISHED
  cuando pasa la fecha de fin.

#### El mes en curso BRILLA (2026-11-16, pedido del dueño)

La tarjeta se puede ordenar por monto, así que el mes en curso cae en cualquier
posición y había que buscarlo leyendo los doce. Ahora se marca en los TRES
lugares, todos desde **una sola** función (`esMesActual`): la columna del
gráfico con un halo dorado, su etiqueta del eje X en negrita y oro, y la fila de
la tabla con fondo tenue y «(este mes)».

- ⚠️ **Solo cuando el año elegido es el actual.** En 2025 no hay «este mes», y
  pintar noviembre ahí afirmaría que estás parado en un mes que ya pasó. Es la
  regla que cuida el test, porque resaltar noviembre es lo fácil.
- ⚠️ `mesActual` sale de `new Date().getMonth()`, hora **LOCAL** — la clase de
  fecha correcta para «qué mes es hoy» (ver la sección de fechas).
- ⚠️ **EL BRILLO ES UN FILTRO DE SVG EN `<defs>`, NO UN `style`.** Dos trampas,
  y la segunda no falla nunca: (1) la barra es un `<path>` de SVG, así que una
  `shadow-*` de Tailwind no la pinta; (2) **Recharts DESCARTA el `style` de un
  `<Cell>`** — medido en el navegador, al `<path>` solo le reenvía `fill` y
  `name`—, así que el `drop-shadow` de CSS **no llegaba** y la barra salía igual
  que las otras once **con todo en verde**. El atributo `filter` sí viaja. La
  región del filtro se agranda (`x="-75%" … width="250%"`) o el halo queda
  recortado al borde de la barra.
- ⚠️ **Esto NO se puede medir en jsdom**: Recharts no dibuja dentro de un
  `ResponsiveContainer` de tamaño 0. El test (`Dashboard.mes-actual.spec.tsx`,
  4) cubre la TABLA y la regla del año; la barra y la fila comparten
  `esMesActual`, así que romperla pone esos tests en rojo. El halo en sí se
  verificó en el navegador y no tiene red.
- ⚠️ **Y medirlo tiene DOS trampas más, las dos ya pagadas:** el panel del
  escritorio de Claude con el pane **oculto** no corre `requestAnimationFrame`,
  así que las barras de Recharts **nunca montan su `<path>`** y se lee como «el
  gráfico está roto» (hay que medir con un Chrome real, Playwright); y en la
  base LOCAL octubre y noviembre valen **$0,00** —es la copia del 1/10— así que
  el mes en curso **no tiene barra que brillar**. Se midió apuntando el resalte
  a un mes con datos con un parche temporal, y revirtiendo después.

#### Avisos de encargos (2026-10-12, shared 0.52.0)

Cuatro recordatorios nuevos, todos en el **renglón plegado** junto al conteo
de stock y las lecturas de horas: entregas pasadas de fecha, encargos
entregados sin cobrar, entregas de los próximos días y cotizaciones sin
respuesta. Las reglas y los dos umbrales viven en `shared/calc/encargos.ts`
(ver el CLAUDE.md de la API para de dónde salen los números); el hook
`useRecordatoriosDeEncargos` solo arma los textos.

- ⚠️ **Devuelve una LISTA, no un recordatorio.** Son cuatro clases con cuatro
  acciones distintas —apurar, cobrar, preparar, insistir— y el dueño puede
  querer callar una sin callar las otras. El renglón las cuenta y las nombra
  desde su `resumen`, así que sumar una quinta no obliga a tocarlo.
- ⚠️ **El descarte NO dura hasta fin de mes, a diferencia de los otros dos.**
  Conteo y lecturas son tareas MENSUALES; un encargo vencido es una fila
  concreta. Si se callara por un mes, el que se venza mañana quedaría tapado
  por el descarte de hoy. Se guarda contra **la lista de códigos afectados**:
  callás lo que ves, y en cuanto entra otro el aviso vuelve. Hay un test para
  cada mitad de esa frase.
- ⚠️ **El amontonamiento es el riesgo de esta pantalla**, y ahora pueden ser
  **seis** recordatorios. Lo único que impide que tapen el Dashboard es que se
  plieguen en un renglón, así que eso tiene su propio test: plegados, ninguno
  de los seis dibuja su texto ni su botón de callar; desplegados, aparecen los
  seis con el suyo.
- ⚠️ Al escribir tests sobre el renglón desplegado, usar el texto del **título
  de la tarjeta** y no un patrón suelto: el renglón sigue dibujado y nombra lo
  mismo, así que `getByText(/próximos días/)` encuentra dos y el test se cae
  por ambiguo.
- Tests: 12 nuevos en `Dashboard.avisos.spec.tsx`. Por mutación, desenganchar
  los avisos del renglón tumba 8 y pasarle el día equivocado tumba 7.

#### El anillo de foco: uno solo para toda la app (2026-10-11)

`Switch`, el botón de limpiar de `SearchInput` y `SortHeader` usaban el
**contorno por defecto del navegador**. No era foco invisible —se veía algo—
pero eran los únicos lugares donde se dibujaba distinto, y eso enseña a no
mirarlo. Ahora los tres llevan el mismo anillo que `Button` y `Checkbox`
(`ring-2 ring-ring` + `ring-offset-2 ring-offset-background`).

⚠️ **El anillo del Checkbox en claro + marcada NO se cambió, y hay números
detrás.** Se veía como el más flojo de los cuatro estados, así que se midió el
contraste antes de tocarlo:

| | ratio |
|---|---|
| CLARO · anillo vs **fondo** (su color adyacente real) | **7.78** |
| OSCURO · anillo vs tarjeta | **10.42** |
| CLARO · anillo vs caja marcada | 1.52 |
| OSCURO · anillo vs caja marcada | 1.69 |

El mínimo de WCAG 1.4.11 para un elemento no textual es **3.0**, y el color
adyacente al anillo **es el fondo**, no la caja: `ring-offset-2` mete 2px de
fondo entre los dos. Por eso los dos temas pasan holgados. Las dos
alternativas que se evaluaron (anillo dorado en claro, anillo azul más claro)
**empeoraban** lo que sí importa — 7.78 → 4.72 y 4.20 — a cambio de subir de
1.52 a 2.5/2.8 un número que ni siquiera aplica. Oscuro "se ve mejor" por
diferencia de TONO (dorado contra azul), que el ratio de contraste no mide.
**No tocar sin volver a medir.**

⚠️ Verificación: jsdom no aplica CSS, así que los tests de
`Checkbox.foco.spec.tsx` fijan la **precondición DOM** (que sigan siendo
`<button>` con nombre y **dentro del orden de tabulación**) y el anillo se
comprueba a mano en el navegador. Y ojo con dos trampas que ya mordieron acá:
`.focus()` entra igual en un elemento con `tabIndex={-1}` —una mutación así no
tumbaba ningún test hasta que se agregó la comprobación del `tabIndex`— y
**leer `getComputedStyle` mientras corre una transición devuelve el valor
viejo**: en la pasada de este cambio la lectura decía que la casilla seguía en
colores claros estando en tema oscuro, y la captura mostraba el anillo dorado
perfecto. Creerle a la captura.

#### De dónde salió la plata de un gasto (2026-10-11, shared 0.50.0)

Dos lecturas del MISMO hecho, con **una sola definición** en
`shared/calc/pagador.ts`: la línea chica bajo el proveedor en Filamento →
Compras (`notaDePagador`) y el pie del KPI de Gastos del Dashboard
(`repartoDePagadores` + `textoDeReparto`), que es ese mismo hecho sumado.

Nació de una lectura equivocada del dueño, y conviene recordarla: vio
«GASTOS $202.00» y entendió que la caja había soltado $202. Había soltado
$142 — $50 los puso él de su bolsillo y $10 del Cyan seguían sin pagarse.
El KPI no estaba mal; estaba **mal acompañado**.

- El pie **gana el renglón** cuando tiene algo que decir y devuelve `null`
  cuando la caja pagó todo: ahí el `sub` se queda con su if de tres ramas.
  **El silencio es el caso normal** — si todas las filas gritan, ninguna se ve.
- Muestra los tres números para que se vea de un vistazo que suman el total, y
  **omite el que sea cero**. `caja` es el RESIDUO (`total − bolsillo − sin
  pagar`), así que cierra por construcción contra `agg.gastosOperativos`.
- Se le pasan las **mismas filas que suma el KPI** (sin la inversión en
  equipos). Meter la inversión rompe el cierre: hay un test que lo caza.
- ⚠️ **El saldo de una factura NO se reparte entre sus líneas en Compras**: ahí
  se dice entero y se aclara que es de la factura («Faltan $40.00 de la
  factura entera (4 líneas)»). En el pie sí se prorratea, y está escrito como
  **convención**, igual que `filamentShare` en `cash.ts`.
- ⚠️ **Lo que el pie todavía NO dice**: quién puso la plata de los ABONOS de
  una factura (`PurchaseInvoicePayment.counterpartyId`). Si el dueño abona una
  factura de su bolsillo, hoy eso se lee como «de la caja». Es un hueco
  conocido, no un olvido.
- ⚠️ Para medir los KPIs renderizados hay que **traer la pestaña al frente**:
  con `NumberTicker` sin compositar la animación se congela y los cuatro
  números se leen bajos en la misma proporción (mostró $43.93 donde había
  $217.00). Ya hizo creer dos veces que había una regresión.
- Tests: `pages/Dashboard.gastos.spec.tsx` (4) y
  `features/filament/PurchasesTab.pagador.spec.tsx` (6). Por mutación, borrar
  cualquiera de los dos pies del JSX tumba tests **de pantalla y ninguno de
  función pura**: la prueba de que los de cableado hacían falta.

#### Los abonos también dicen de dónde salieron (2026-10-11, shared 0.51.0)

Hasta la 0.50.0, todo lo abonado a una factura se contaba como **de la caja**.
El diálogo de Abonar deja elegir otra cosa desde que existe, así que bastaba un
abono de bolsillo para que el pie dijera que esa plata la había puesto el
negocio. Ahora hay cuatro procedencias: la caja, el bolsillo de alguien, el
saldo a favor del proveedor y el prestamista.

- El pie del Dashboard las nombra a todas y **omite la que sea cero, incluida la
  caja**: el mes que el negocio no ponga un peso, "$0.00 de la caja" sería lo
  primero que se lee.
- La fila de Compras, en cambio, **con varios orígenes dice solo el total**
  («$30.00 no salió de la caja»). Esa frase vive en una celda de tabla y el
  detalle completo la parte en tres renglones; el desglose se mira en Compras,
  que es adonde ibas a ir igual.
- ⚠️ **Una factura SALDADA puede igual tener algo que decir.** Antes devolvía
  `null` —no falta plata— y la fila se callaba justo cuando lo que tenía para
  contar era que la había pagado otro.
- ⚠️ **Lo del prestamista NO es bolsillo** y no lleva "el negocio se lo debe":
  esa deuda ya vive en el saldo del préstamo.
- **Medido a 375 px** con la hoja de estilos compilada: el caso realista (3
  pedazos) ocupa **3 renglones** y el peor caso (los 5) ocupa **5**, sin
  desborde horizontal; las tarjetas hermanas se estiran parejo. Si algún día
  hay que acortarlo, la conversación es qué se agrupa, no achicar la letra.
- ⚠️ **Tres de las cuatro procedencias no existen en los datos reales** (hay 1
  factura y 1 abono, de la caja), así que los tests son la única evidencia:
  `Dashboard.gastos.spec.tsx` (9) y `PurchasesTab.pagador.spec.tsx` (12). Por
  mutación, borrar el pie del JSX tumba 8 y borrar la nota de la fila tumba 9.
- `CounterpartyKind` en `features/cash/api.ts` es ahora un **alias de
  `PayerKind`**, no una lista propia: eran dos declaraciones idénticas del
  mismo enum y, al coincidir estructuralmente, TypeScript no habría dicho nada
  el día que se agregara un tipo en una sola de las dos.

#### El rango de un año sale de `rangoDeMes` (2026-10-11)

`AnnualIncome` lo armaba a mano (`${anio}-01-01` .. `${anio}-12-31`). **No
estaba mal** —diciembre siempre tiene 31 días— y por eso era peligroso:
funciona, así que invita a copiarlo para "el rango de marzo", donde el 31 no
existe. Es el camino por el que el punto de equilibrio terminó contando tres
días de marzo como ingresos de febrero.

Ahora hay `rangoDeAnio(anio)` en `features/finance/DateRange.tsx`, construido
sobre `rangoDeMes`: **una sola definición** de dónde empieza y dónde termina un
periodo en el panel. Tests en `rango-de-mes.spec.ts`.

### Multi-moneda / Bs (front)
- `useMoney()` (en `features/settings/useSettings.ts`) expone `moneyAlt` (tasa default
  vigente), `moneyAtRate`/`moneyInRate` y `rates`; `frozenFromSnapshot()`
  (`features/settings/useExchangeRates.ts`) extrae la tasa congelada de un documento;
  `CurrencyPicker` (features/settings) en los modales de crear presupuesto/pedido/
  producto; Config → Moneda administra las tasas con nombre; `RateBadge` muestra la
  default; `OrderDetail`/`QuoteDetail` usan la tasa CONGELADA del documento (no la ambiental).
- **Cobro protegido** (`features/calculator/ChargeEquivalentsCard.tsx` en
  `ResultPanel`): **en vivo** (consulta tasas con `useExchangeRates({enabled:true})`
  — NO depende de `defaultRateLabel`) y **solo en cálculo vivo** (gate
  `frozenRate === undefined`, así NO aparece en documentos congelados como
  QuoteDetail; sí en la calculadora y el recosteo de ProductDetail).
- **Bs en vivo vs congelado**: hook `useDocRate(snapshot, {frozen})`
  (`useExchangeRates.ts`) resuelve la tasa VIGENTE por label; si `frozen` o la
  moneda ya no existe, cae a la congelada del snapshot; null si el doc es solo USD.
  Presupuestos siempre en vivo; pedidos con banner "Bs en vivo" vs "Bs cerrados el
  <fecha>"; cada abono muestra su equivalente Bs con su tasa histórica. El botón
  "Emitir nota de entrega" dispara `POST /orders/:id/settle`.

### Documentos del negocio (nota de entrega y cotización)
- Ambos PDF los arma el backend con **un solo formato** (ver `documents/` en
  `calc3d-api`); el front solo descarga el blob y le pone nombre de archivo.
- Los dos PDF viven en pantallas distintas y no hay que confundirlos:
  **"Cotización"** en el detalle del PEDIDO es lo que SE LE MANDA AL CLIENTE, y
  **"Desglose interno"** en la ficha del catálogo trae costos, márgenes y
  mayoreo — es de uso propio.
- **Logo del negocio** (`features/settings/BusinessLogo.tsx`, en Configuración →
  Negocio): PNG/JPEG hasta 1 MB, se sube como data URL a `PUT /settings/logo`. La
  vista previa se pide como **blob** (`GET /settings/logo` exige sesión, así que un
  `<img src>` directo a la API no sirve) y su object URL se revoca al desmontar.
  `GET /settings` solo trae `hasLogo`, nunca los bytes.
- **Nombre del negocio**: campo `businessName` del mismo formulario; el backend lo
  escribe en la organización. Encabeza y firma ambos documentos.

### Tienda (catálogo público, panel)
- **`pages/Store.tsx` + `pages/StoreProductDetail.tsx`, `features/store/api.ts`.**
  Es el catálogo ÚNICO desde 2026-09-07: la ficha guarda lo que ve el cliente
  (fotos, descripción, opciones, visibilidad, enlace) **y** su costeo. La
  pantalla "Productos" y su modelo se eliminaron; la calculadora guarda acá.
- **Dos formas de cargar**: desde la **calculadora** ("Guardar producto", que
  manda el `CalcInput` y el backend calcula el costo) o a mano ("Nuevo
  producto", sin costeo — para un servicio o algo que no se imprime). Nace
  siempre **oculta**: registrar no es publicar.
- **Sin stock**: se produce bajo pedido, así que el campo es "días de producción".
  Las opciones (color/tamaño) van sin combinatoria, con recargo por opción.
- **Fotos**: subida en dos pasos (`uploadStoreImage` en `features/store/api.ts`) —
  se pide una URL firmada y el archivo va DIRECTO al bucket con `fetch` a pelo (esa
  URL no lleva ni debe llevar la sesión), y recién después se confirma contra la
  API. Si el servidor no tiene credenciales, `GET /store/status` devuelve
  `storageReady: false` y la UI lo avisa en vez de fallar al subir.
- **Categorías** (`features/store/StoreCategoriesModal.tsx`): crear, renombrar y
  borrar, con dos entradas al MISMO gestor — botón "Categorías" en la vitrina y
  "Gestionar" al lado del selector de la ficha (para no salir del producto que
  estás editando). Borrar NO borra productos: el aviso dice cuántos quedan sin
  categoría. El enlace público se deriva del nombre en el backend.
- **Reordenar** (`features/store/ReorderControls.tsx`): botones de mover, NO arrastrar
  y soltar — el arrastre nativo de HTML5 no anda en pantallas táctiles y una
  librería de DnD sería dependencia nueva para algo secundario. Sirve para la
  vitrina y para las fotos (la primera es la PORTADA, con su insignia y su botón
  "Usar como portada"). Los controles están **siempre visibles en móvil** y
  aparecen al pasar el mouse en escritorio: si dependieran del hover serían
  invisibles justo en el dispositivo por el que se descartó el arrastre. Con
  búsqueda o filtro activos se ocultan y se explica por qué: "mover antes" sobre
  una lista filtrada movría respecto a lo que se ve, no a la vitrina real.
  El backend fija la posición por el ÍNDICE, así que se manda la lista completa.
- **Margen bajo costo**: si la ficha está enlazada a un costeo y el precio queda
  por debajo, la tarjeta y la ficha lo marcan en rojo con cuánto se pierde por
  unidad. Sin enlace de costeo simplemente no hay margen que mostrar.

#### ⚠️ El margen se mide en USDT (2026-11-08, shared 0.70.0)

El costo está en **USDT** y el precio de la tienda en **dólares BCV**, que valen
menos. Dividir uno por el otro inflaba el margen: el llavero decía 582 % donde
el real es 498 %.

- Sale de **`useUsdt().margen(precio, costo)`**, que usa `productStatus` — el
  **MISMO** motor con el que el servidor decide la alerta de rentabilidad. Con
  dos cuentas, la pantalla podría decir que el producto está bien mientras el
  recosteo lo marca en rojo.
- La ficha muestra **«Lo que entra»**, el **margen real (USDT)** como principal y
  el **nominal (BCV)** como referencia.
- ⚠️ **El aviso de vender bajo costo ahora caza el caso que importa**: en BCV
  parece que ganás y en USDT no. Con el margen nominal ese caso no se veía.
- ⚠️ **Sin alguna de las dos tasas el margen se declara NOMINAL** en vez de
  mentir (`convertido: false`). Un margen inflado rotulado «real» es peor que no
  mostrarlo.
- Test de pantalla: `Store.margen-usdt.spec.tsx`. Por mutación, pintar el
  nominal da **«margen 582% en USDT»** — la función pura sigue verde.

#### ⚠️ El editor de tramos trabaja en PRECIOS (2026-11-08, shared 0.72.0)

El campo pedía un **%** y lo cortaba a enteros con `Math.round(t.discountPct *
100)`. Dos problemas, y el segundo es plata:

1. Con el descuento en porcentaje **no se puede llegar a un precio redondo**: de
   $1,50 un 27 % da $1,0950.
2. Una ficha con **26,6 %** guardado —`identificadores-para-lapices` lo tiene—
   quedaba en **27 %** al tocar cualquier otra cosa de la ficha. Un precio que
   cambia sin que nadie lo pida, en un producto a la venta.

- Ahora se escribe «desde 10 u: **$1,25**» y debajo sale el descuento derivado
  (`descuentoDeTramo`, que **no se guarda**: hay un número, no dos).
- ⚠️ **Un tramo VIEJO se abre con SU precio**, calculado del % guardado contra el
  precio de lista. Lo que se cobra no cambia en ese momento; a partir de ahí el
  dueño lo puede dejar redondo. Si se abriera en 0, guardar pisaría el precio de
  un producto publicado — **es el test que protege eso**, y la mutación que lo
  rompe tumba exactamente ese.
- No deja guardar un tramo **sin precio** ni uno que **suba** el precio de lista.
- Tests: `StoreProductDetail.tramos.spec.tsx`.

#### Trabajos entregados (2026-12-19, shared 0.117.0)

`pages/StoreTrabajos.tsx` + `features/store/trabajos-api.ts`, ruta `/store/trabajos`,
ítem «Trabajos entregados» del grupo Tienda. Es la vitrina de piezas reales ya
entregadas que la tienda muestra en la portada y en `/impresion-3d/` (ver el
`CLAUDE.md` de la API, «TRABAJOS ENTREGADOS»). Calcada de los banners: foto en dos
pasos, `ReorderControls`, formulario en `Dialog`.

- ⚠️ **El interruptor de la tarjeta manda el trabajo ENTERO** (`dtoDe`): el contrato
  no admite parciales, y un `PATCH` con solo `{ visible }` da 400.
- **El producto es opcional** («Sin producto»). Con producto, «Quiero uno así» abre su
  ficha; sin producto —o con uno en borrador, que el desplegable marca «(borrador)»—
  la tienda abre la cotización a medida. La tarjeta dice cuál de las dos pasa.
- La foto y el título se validan **antes** de subir (si no, queda un objeto huérfano
  en R2). «Para quién» va sin datos personales y la frase solo con permiso del
  cliente: lo dice el formulario, el servidor no lo puede validar.
- `useUpdateStoreTrabajo` recibe el id **en la llamada** (`{ id, dto }`), no en el
  hook: la tarjeta y el formulario usan la misma mutación.
- Tests: `pages/StoreTrabajos.spec.tsx` (10, incluido el Lector sin acciones).
  Mutaciones en rojo el 2026-12-19, una prueba cada una: interruptor sin invertir,
  sin exigir foto, título sin recortar, producto que no viaja, quitar producto
  mandando `''`, mover sin reordenar, acciones y orden sin permiso, borrador sin
  marcar, sin el aviso de permiso y «Nuevo trabajo» sin permiso.

#### Personalización obligatoria (2026-12-25, shared 0.118.0)

- En la ficha, debajo de «Se puede personalizar», aparecen **«Personalización obligatoria»**
  y **«Texto de ayuda del cuadro»**, solo con esa opción encendida. Apagarla guarda
  `customRequired: false`.
- Al armar un encargo desde productos **avisa y no bloquea** (`faltaPersonalizacion` de
  shared), en el diálogo y en la línea: igual que una opción obligatoria sin elegir.
- Tests: `StoreProductDetail.personalizacion.spec.tsx` y `Orders.desde-productos.spec.tsx`.

#### Campos de personalización y foto por producto (2026-12-25, shared 0.119.0)

- `features/store/CamposEditor.tsx` + `campos-en-edicion.ts`, dentro de la ficha y solo con
  «Se puede personalizar». Con algún campo se ESCONDEN «Personalización obligatoria» y el
  texto de ayuda; se siguen guardando.
- ⚠️ **«Solo para esta opción» apunta a la `clave` local de la opción, no a su nombre.** Por
  eso `OpcionEdit` lleva `clave`: renombrar la opción no desconecta el campo y borrarla
  frena el guardado. El nombre se resuelve en `aGuardar`.
- **Tipo «Color» (2026-12-26, shared 0.120.0):** solo existe en la edición; se guarda como
  `LIST` + `swatches`. `ColoresEditor` completa el tono por el nombre (`tonoDeColor`) hasta
  que el dueño lo toca a mano. La `Muestra` de los filamentos usa la misma tabla y solo
  guarda acá los acabados con degradado.
- Encargo desde productos: `ElegirProducto` pide los campos, avisa los que faltan y no
  bloquea. Los datos que la línea ya traía y la ficha dejó de pedir se conservan.
- Un valor se vuelve enlace solo si es `http(s)` (`DatosDePersonalizacion`): lo escribió un
  cliente.
- Tests: `StoreProductDetail.campos.spec.tsx`, `Orders.desde-productos.spec.tsx`.

#### Texto de promoción (2026-11-29, shared 0.108.0)

Cada ficha guarda un texto para mandar por WhatsApp (`promoText`, **privado**: la
API pública no lo devuelve) con datos que se rellenan al copiar: `{nombre}`,
`{precio}`, `{tramos}`, `{enlace}`. La regla vive en `shared`
(`rellenarTextoPromo` / `avisosDeTextoPromo`); acá no se rellena nada a mano.

- **Ficha** (`features/store/TextoPromo.tsx`, bajo «Descripción»): el texto
  BASE se guarda con la ficha (vacío → `null`), botones que insertan cada dato
  en el cursor, avisos en **ámbar y en píldora** (no frenan) y una **vista
  previa editable** con «Copiar». ⚠️ Lo retocado en la vista previa **NO se
  guarda** y vuelve a rellenarse si cambia la base (el retoque se ata a la base
  de la que salió, sin efecto). La vista previa usa los valores del formulario
  al vuelo (nombre, precio, tramos, slug derivado).
- **Publicar sin entrar a la ficha (2026-12-01)**: la insignia «Publicado/Borrador»
  de la tarjeta pasó a ser un `Switch` (**hermano del `Link`**, como «Copiar texto»;
  dentro abriría la ficha) que manda **solo** `{ visible }` por el `PATCH` parcial.
  `Switch` ganó `ariaLabel`, `disabled` y `className` (opcionales). Con una categoría
  elegida en el filtro aparecen **«Publicar todo (n)» / «Ocultar todo (n)»**: actúan
  sobre ella y sus hijas (`categoriaConSusHijas`, la MISMA del servidor, también para
  filtrar), ignoran el filtro de estado y confirman diciendo cuántos cambian. ⚠️
  Prender publica también los borradores a propósito (decisión del dueño, ver el
  `CLAUDE.md` de la API). Tests: `pages/Store.publicar.spec.tsx` (11).
- ⚠️ **`grid gap-5 lg:grid-cols-2` SIN `grid-cols-1` desborda en el teléfono**
  (2026-12-01): la única columna implícita es `auto` y crece hasta el ancho mínimo
  de su contenido. En la calculadora, la tabla de redondeos (`min-w-[22rem]`) dejaba
  las tarjetas laterales en 393 px dentro de 358, cortadas por el `overflow-x-clip`
  del `main`, aunque la tabla ya tenía su `overflow-x-auto`. Las seis cuadrículas con
  ese patrón llevan ahora `grid-cols-1` (`minmax(0, 1fr)`). ⚠️ **Medir el ancho con un
  teléfono EMULADO** (`isMobile: true`): achicar una ventana de escritorio a 390 da
  `innerWidth` 433 y un desborde falso en todas las pantallas.
- **Tres datos más (2026-12-02, shared 0.113.0)**: `{opciones}`, `{dias}` y `{tramos}` en
  lista (ver el `CLAUDE.md` de la API). El menú «Insertar» los muestra solos porque
  recorre `DATOS_DE_PROMO`; lo único que pide el panel es su texto en `QUE_ES`
  (`Record<…>`: sin él no compila). ⚠️ **`paraPromo` tiene que pasar `leadTimeDays` y
  `optionGroups`**: sin eso `{opciones}` se copia vacío y `{dias}` dice «Entrega a
  convenir» de una ficha que sí tiene días, sin ningún error. Lo fija
  `Store.copiar-promo.spec.tsx` («las opciones y los días LLEGAN al texto copiado»);
  quitar cualquiera de los dos tumba ese test y ninguno de función pura. ⚠️ Un precio
  entero sale ahora sin decimales (`$10`, no `$10,00`).
- **Tarjeta de Tienda**: botón «Copiar texto» solo si hay texto, **hermano del
  `Link`** (dentro, tocarlo abriría la ficha), **SIEMPRE visible, también en
  escritorio** (a diferencia de `ReorderControls`): es la acción repetida que pidió
  el dueño, y `sm:` mide el ancho, no si hay mouse — en una tableta táctil quedaba
  invisible. Arriba a la derecha, lejos de las insignias de la izquierda. Copia con `copiarTextoPromo` (`features/store/copiar-texto-promo.ts`):
  `navigator.clipboard.writeText` + «Texto copiado» / «No se pudo copiar el texto».
- `{enlace}` = `URL_DE_LA_TIENDA` (`lib/tienda.ts`): `VITE_STORE_URL` opcional,
  por defecto `https://bananolab-3d.com`.
- ⚠️ `maxLength` solo frena el TECLEO: un dato insertado con los botones podía pasar
  los 2000 y el guardado fallaba. Si no entra, no se inserta y se avisa.
- Tests: `Store.copiar-promo.spec.tsx` (3) y `StoreProductDetail.promo.spec.tsx` (9).
  Por mutación, meter el botón dentro del `Link` compila y tumba el de «no abre
  la ficha».

### Bandeja de la tienda (`pages/StoreRequests.tsx`, `features/store/requests-api.ts`)
- Los pedidos y consultas que llegan de la tienda pública **NO entran a Pedidos**:
  caen en `/store/requests`. Cualquiera con la dirección de la tienda puede
  escribir ahí, así que nada toca la operación ni el CRM hasta que el dueño
  confirma. **Confirmar** crea el contacto (o lo enlaza por teléfono) y el pedido,
  y navega a él; **descartar** solo deja constancia de que se vio.
- Los precios de las líneas los calculó el **servidor** y no son editables desde
  la bandeja: si algo está mal, se corrige en el pedido ya creado.
- El menú lleva un **contador de pendientes** (`useStoreRequestsPending`, refetch
  cada 60 s). La bandeja se llena SOLA —la escribe un visitante, no el dueño—;
  sin un aviso a la vista un pedido puede quedarse días sin que nadie lo mire.
- Confirmar invalida también `['orders']` y `['contacts']`: acaba de crear
  registros en las dos listas.

### CRM + mapa (Fase 5)
- **Contactos/CRM** (`pages/Contacts.tsx`+`ContactDetail.tsx`, `features/contacts/api.ts`):
  colores por tipo en `CONTACT_TYPE` (oro/azul/verde/rojo, SOLO para diferenciar
  pines — la paleta de marca sigue estricta en el resto). El nav movió "Clientes"
  al grupo **Directorio** como "Contactos".
- **Editar desde la lista**: cada fila de Contactos tiene su lápiz, que abre el
  mismo `ContactModal` que el detalle. Antes solo se podía editar entrando al
  contacto, y desde la lista únicamente crear uno nuevo.
- ⚠️ **Los pedidos NO se borran desde la lista** (decisión del dueño,
  2026-09-07): un tacho al lado de cada fila se toca sin querer. El endpoint
  `DELETE /orders/:id` sigue existiendo y la acción vive solo en el DETALLE del
  pedido, con confirmación.
- **Mapa interactivo** (`components/LeafletMap.tsx`, `pages/ContactsMap.tsx`):
  **Leaflet + OSM** (deps `leaflet`+`react-leaflet`). **Sin geocodificación**: la
  ubicación se fija haciendo **click en el mapa** (`LocationPicker`, marcador
  arrastrable) → guarda lat/lng. `PointsMap` pinta todos los contactos ubicados con
  capas activables por tipo. Íconos vía `L.divIcon` SVG de color (evita el bug de
  íconos rotos con bundlers). Las 3 páginas del CRM se **lazy-loadean** (Leaflet
  ~157 KB en chunk aparte). A11y: `role=application`+`aria-label` en contenedores,
  `title`/`alt` en pines.
- **Reporte en Excel**: Configuración → Datos → "Descargar reporte en Excel"
  (`GET /reports/excel.xlsx`, descarga autenticada). Es el libro que reemplazó
  al `bananolab.xlsx` que el dueño llevaba a mano: los datos se cargan en la
  app y el Excel es su salida.
- **Respaldo / plantillas**: Configuración → Datos (descarga autenticada vía axios
  `responseType:'blob'`; botones de respaldo y de sembrar plantillas).

### Catálogos + registro de gastos (front)
- **Catálogos** (`pages/Catalog.tsx`): página CRUD **genérica dirigida por
  `features/catalogs/config.ts`** (define los campos por catálogo: materiales,
  impresoras, componentes/insumos, proveedores). Los combobox de marca/tipo/color del
  filamento se renderizan aquí vía `Controller`. Alta con **detección de duplicados**
  por nombre.
- **Registro dinámico de gastos** (`features/finance/ExpenseModal.tsx`, usado por
  `pages/Expenses.tsx`): un modal elige el **tipo** y, si mapea
  a catálogo, deja **reusar** un item existente o **crearlo inline** (reusa
  `features/catalogs/config.ts`) → crea catálogo + gasto enlazado en una acción. Check
  "usar como precio de referencia" → `PATCH` PARCIAL al item (**no en Filamento**: el
  precio del rollo sale de monto ÷ rollos, lo fija el servidor, y el formulario de
  ficha nueva no pide precio; en su lugar se ve "El precio del rollo para cotizar
  queda en $X"). El tipo **Publicidad** con
  "pagué en bolívares" elige una tasa VES + monto Bs y guarda `amount` en USD base
  (= Bs ÷ tasa) + `rate`/`currencyCode='VES'` para presentación.
  - **Cada compra se registra EN SU ÁREA** (2026-10-09): el filamento en
    `/filament/compras`, la impresora y el insumo en su catálogo. Antes había
    que salir a Gastos y volver a decir de qué era — un dato que la pantalla de
    la que venías ya sabía. El modal vive en `features/finance/ExpenseModal.tsx`
    justamente para poder abrirse desde las tres; con `tipoFijo` el selector de
    tipo **no se dibuja** y el título dice "Registrar compra de X".
  - ⚠️ **`zona` en `EXPENSE_TYPES` y el desplegable de Gastos son un PAR.** El
    tipo que tiene `zona` NO se ofrece en Gastos (`TIPOS_SIN_ZONA`), porque
    habría dos caminos para lo mismo. Si agregás un botón en una pantalla
    nueva, marcá su tipo con `zona`; si sacás el botón, sacá la marca, o **el
    tipo se queda sin ninguna puerta**. Hoy Gastos ofrece solo Mantenimiento,
    General, Diseño y Publicidad.
  - En los catálogos con `costDefinition` (impresoras, insumos) **no hay botón
    "Agregar"**: la ficha nace al registrar la compra. Ese botón es ahora
    "Registrar compra" y abre el mismo modal, en vez de mandarte a Gastos.
- **Compras** (`pages/Purchases.tsx`, `features/purchases/api.ts`, en Finanzas,
  2026-10-09): facturas y encargos de **filamento e impresoras**. Lo que
  pediste, lo que abonaste y lo que falta llegar. Está al lado de "Por cobrar"
  a propósito: es su espejo — lo que VOS debés.
  - ⚠️ **Son DOS estados, no uno**, y la tarjeta muestra los dos: una factura
    puede estar *Pagada* y *Sin llegar*, que es lo normal cuando encargás algo.
    Un solo "estado" tendría que elegir cuál de las dos verdades contar.
  - ⚠️ **LO QUE NO LLEGÓ** (2026-10-10, shared 0.39.0): una factura con fecha
    esperada **pasada** y mercadería pendiente se destaca —borde ámbar,
    insignia *Atrasada*— y **dice hace cuánto**: *"No llegó: la esperabas hace
    12 días. Quedó para el 28/9 y faltan 2 unidades."* Antes `expectedAt` se
    guardaba y nadie lo miraba.
    - El atraso lo calcula **`facturasAtrasadas(facturas, todayKey())`** de
      shared, no la pantalla; el "hoy" se arma acá en día **LOCAL** y entra
      como parámetro (el motor es puro y no decide husos).
    - ⚠️ **Dice hace cuánto y cuánto falta, no solo que está atrasada**: con un
      "revisá esta factura" a secas hay que abrirla para saber si son dos días
      o tres semanas, y un aviso que obliga a investigar se deja para después.
    - ⚠️ La tercera tarjeta de resumen ("No llegaron cuando dijeron") **se
      pinta siempre, aunque diga 0**: un cero dicho es la respuesta a "¿se me
      atrasó algo?". Si solo apareciera con atrasos, no habría forma de
      distinguir "nada atrasado" de "esta pantalla no lo mira", que es justo el
      estado del que viene.
    - Con la factura atrasada, el subtítulo **deja de repetir** `· llega X`: es
      la misma fecha dos veces y en el tiempo verbal equivocado.
  - ⚠️ **Cargar la factura NO mueve la Caja; abonar SÍ.** El formulario lo dice
    en el pie. Y al recibir, el diálogo aclara que *la plata ya se contó al
    abonar*: si no, el dueño vería entrar mercadería y esperaría que el saldo
    bajara otra vez.
  - Una línea puede ser **algo que todavía no tenés**: la ficha se crea al
    recibirla, con el precio de la compra. ⚠️ **El formulario pregunta si es
    filamento o impresora** (`nuevoTipo`, shared 0.34.0) y la lista de líneas
    dice qué va a nacer. Hasta el 2026-10-10 no lo preguntaba y la recepción
    creaba **siempre** un filamento: encargar una impresora nueva —que por
    definición NO está en el catálogo, o sea el caso normal— dejaba un rollo
    llamado "Impresora A2". Los **gramos del rollo solo se piden si lo que nace
    es filamento**; para una impresora el diálogo avisa que las horas de vida y
    el consumo se corrigen desde Catálogos → Impresoras. El contrato Zod exige
    el tipo con `nombreNuevo` y lo prohíbe sin él, así que mandar la línea sin
    elegir es un 400.
  - **Recepción parcial**: pediste 10, llegaron 6, la línea queda esperando 4.
    El campo se recorta solo a lo que falta.
  - ⚠️ **EL PRECIO QUE TE COBRARON** (2026-10-10, shared 0.44.0). El diálogo de
    recibir pregunta **"¿a cuánto te lo cobraron?"**, con el precio pedido ya
    puesto, y **avisa cuando difiere**: *"Te cobraron más de lo que pediste:
    $0,50 más por unidad. Esta entrega suma $3,00 al total de la factura."* En la
    lista, la línea muestra *"· te cobraron 6 × $7,50"* al lado de lo pedido.
    - ⚠️ **No es adorno: cambia el TOTAL de la factura** (de $70 a $73 en el caso
      del spec). Un número de plata que se mueve sin que la pantalla diga por qué
      miente de la peor manera, la que nadie nota.
    - ⚠️ **Ese campo NO usa `NumberInput`**, que mapea el campo vacío a 0: con él,
      borrar el precio registraría la entrega **como si te la hubieran regalado**
      —y 0 es un precio válido de verdad, así que nada lo frenaría—. Es
      `number | null` con `<Input type="number">`, y **vacío significa "no informo
      nada"**: no viaja en el cuerpo y el servidor usa el de la línea. Misma
      trampa que en el precio de las líneas propuestas.
    - **La línea sigue pidiendo a lo pactado** y el diálogo lo dice: lo que falta
      llegar se cuenta a ese precio. El monto de la compra que se previsualiza usa
      el precio informado.
    - ⚠️ **Acá no se calcula el total**: lo deriva el servidor
      (`invoiceTotals` con las `recepciones` de cada línea). La pantalla solo
      decide **qué decir**, con dos funciones puras en
      `features/purchases/precio-real.ts` —`avisoDePrecio` (antes de guardar) y
      `preciosRealesDeLaLinea` (después)— y sus **14 tests de vitest**.
      `preciosRealesDeLaLinea` **calla las entregas que llegaron a lo pactado**:
      repetir el mismo número al lado del pedido es ruido que entrena a no leer.
    - ⚠️ Las dos comparan **redondeando a 4 decimales**, la precisión del motor:
      un precio que vuelve de la base como 7,4999999 es el mismo $7,50 y el
      cartel aparecería siempre.
    - **No hay clave de caché nueva**: `useReceiveLine` ya pasa por
      `useInvoiceMutation`.
  - Abonar de más **no se bloquea** —esa plata salió— pero se avisa antes de
    guardar y la factura queda marcada como *Pagada de más*.
  - ⚠️ **USAR EL SALDO A FAVOR DEL PROVEEDOR** (2026-10-10, shared 0.45.0).
    Pagaste $100 de una factura de $85: esos $15 son plata tuya que el proveedor
    te debe. Hasta acá la pantalla los **mostraba y no se podían usar**.
    - **Dónde se ve cuánto hay:** en la tarjeta de cada factura de ese
      proveedor, en caja gris — *"StratoFill te debe $15,00 de facturas que
      pagaste de más"* — con la instrucción de qué hacer, distinta según si esa
      factura tiene saldo pendiente o no. Y en la línea de totales, cuando ya se
      usó parte: *"Pagaste $15,00 de más · quedan $9,00 sin usar"*.
    - **Cómo se usa:** en **Abonar**, el campo *"¿Con qué lo pagás?"* ofrece
      *"Con plata"* o *"Del saldo a favor de la factura del 05/10 ($15,00)"*.
      Solo aparece si el proveedor tiene saldo: un desplegable con una sola
      opción es ruido.
    - ⚠️ **Lo que el modal tiene que decir no es "se usa el saldo": es que la
      CAJA NO SE MUEVE.** Un abono que baja la deuda sin bajar el saldo se lee
      como un error si nadie explica por qué.
    - ⚠️ Con el saldo elegido, el campo **"¿Quién lo pagó?" desaparece**: nadie
      puso plata. Mostrarlo invitaría a mandar un dato que el servidor rechaza
      —y con razón: la Caja le quedaría debiendo a quien no puso nada—.
    - Al elegir el origen, el **monto se recorta** a lo que de verdad hay
      (`min(lo que falta, lo disponible)`): el default es lo que falta de esa
      factura, que puede ser más, y dejarlo en rojo esperando que el dueño lo
      corrija es ofrecerle un error. Igual se avisa y el botón se apaga si lo
      sube a mano.
    - **La factura que se está abonando no aparece como origen**: una factura no
      se paga con su propio saldo a favor. El servidor lo rechaza igual;
      sacarla de la lista evita ofrecer un error.
    - ⚠️ **EL SALDO QUE SALTA DE UNA FACTURA A LA OTRA** (2026-10-10, decisión
      del dueño). Tomás $15 de saldo y los aplicás a una factura donde debés $5:
      paga los $5 y **los otros $10 quedan a favor en la factura nueva**. Se
      puede —la plata ni se pierde ni se inventa— **pero no sin decirlo**: antes
      de confirmar, el diálogo dice cuánto va a quedar a favor en esta factura.
      - ⚠️ **NO es una guarda que corte**: el botón sigue habilitado y el aviso
        usa el mismo estilo que el de "pagado de más", que también es legítimo y
        también deja guardar. El único que apaga el botón sigue siendo el de
        tomar más de lo DISPONIBLE, que el servidor rechaza igual — y **gana**
        sobre este, porque hablar de lo que va a quedar a favor cuando el monto
        no existe es hablar de una plata que no hay.
      - Texto: *"Estás tomando $15,00 y a esta factura le faltan $5,00: los
        $10,00 de diferencia quedan a favor en ESTA factura. Se registra igual
        —no se pierde nada, el saldo pasa de una factura a la otra— pero vas a
        tener que volver a usarlo desde acá. Bajá el monto si no era eso lo que
        querías."*
      - ⚠️ **Una factura YA PAGA tiene su propia frase** (*"Esta factura ya está
        paga, así que los $15,00 que tomes quedan enteros a favor en ELLA"*).
        Es el único camino donde el aviso sale **sin que nadie suba el monto**:
        no hay "lo que falta" para proponer, así que el formulario propone lo
        disponible y el saldo salta entero. Con la frase general diría "le
        faltan $0,00", que se lee como un error de la pantalla.
      - ⚠️ **Por qué pasaba en silencio**: los tres avisos del monto eran tres
        condiciones INDEPENDIENTES en el JSX y esta combinación no caía en
        ninguna. Ahora la decisión es **UNA función pura**,
        `avisoDeAbono` (`features/purchases/aviso-de-abono.ts`, **11 tests**), y
        el JSX solo dibuja lo que devuelve. Compara **al centavo**, la precisión
        del motor: sin eso, un residuo de coma flotante (2,9 − 2,7 =
        0,2000000000000002) mostraba el cartel en un abono exacto.
      - ⚠️ Y va con su **test de pantalla** (`pages/Purchases.abonar.spec.tsx`,
        6 tests): una función pura sin test de cableado prueba la mitad —ya pasó
        con `pasaTipo` en Gastos—. Prueban que el diálogo la llame con los tres
        números correctos, que el default sea silencioso y que el botón **no**
        se apague.
      - ⚠️ **Nombre accesible: lo da el `Field`, y vale para TODOS los controles**
        (2026-11-10). `Field` publica el id de su etiqueta (`useId` + contexto) y
        el control lo toma como `aria-labelledby`: un control DENTRO de un
        `Field` ya nace con nombre (un `<label>` hermano sin `htmlFor` no
        etiqueta a nadie, y menos a un `<button>`). **Orden del nombre:
        `aria-label` propio, después la etiqueta del `Field`.** Lo que sigue
        necesitando `aria-label` propio es todo control **FUERA** de un `Field`
        (filtros de `FilterBar`, selectores sueltos), y su texto dice qué filtra
        o elige («Filtrar por estado»), no el tipo de control.
        - ⚠️ **EL MECANISMO NACIÓ A MEDIAS: solo lo consumían `Select` y
          `Combobox`, y los 136 campos de TEXTO seguían sin nombre.** Medido en
          `/login`: «Correo» y «Contraseña» daban `aria-label: null`,
          `aria-labelledby: null`, `labels: []`. Y el guardián se llamaba «todo
          **desplegable** tiene nombre accesible», así que nada se ponía rojo y
          la suite verde se leía como «los formularios tienen nombre» — el modo
          de falla de la casa, esta vez en el **ALCANCE** del test y no en su
          aserción. Hoy lo consumen `Input` (y con él `NumberInput` y
          `Textarea`, que lo dibujan), `Select`, `SelectBuscable` y `Combobox`.
        - ⚠️ **`MiniField`** (la variante compacta de la calculadora) arrastraba
          el mismo defecto y sus tres campos de «Insumos» se leían sin nombre.
          Los dos envoltorios publican el ámbito con **`AmbitoDeCampo`**, una
          sola definición: con dos providers escritos a mano, el día que el
          contexto gane un campo se actualiza uno y se olvida el otro.
        - ⚠️ **En el `Combobox` el `placeholder` le GANABA a la etiqueta**
          (`useEtiquetaDeCampo(ariaLabel ?? placeholderProp)`): en los tres
          combobox de una factura nueva el lector decía «Elegir o escribir el
          tipo…» en vez de «Tipo», y se perdía el «(opcional)». Encima el
          `Select` hacía lo contrario, así que los dos desplegables de la casa
          no coincidían. **La etiqueta visible manda sobre una pista**; el
          placeholder queda como respaldo solo cuando no hay `Field`.
          ⚠️ El test que lo habría cazado se llamaba «un `Combobox` **sin
          placeholder**…»: el caso quedó afuera **por el nombre del test**, el
          mismo recorte que escondió seis formas de voseo.
        - ⚠️ **`required` del `Field` ahora llega al control** (`aria-required`):
          dibujaba la insignia «Obligatorio» y para un lector de pantalla el
          campo era opcional.
        - ⚠️ **Los 26 `aria-label` que duplicaban la etiqueta de su campo se
          BORRARON.** Eran parches viejos que **se descartaban en silencio**, y
          el arreglo del nombre los RESUCITÓ: ahora GANAN sobre la etiqueta
          visible y van a quedar viejos el día que alguien edite el `label` —
          el mismo caso que el `CLAUDE.md` global ya dejó escrito para los
          `comboboxProps` sueltos de Mantine. Medido antes de borrar: los 26
          eran el ÚNICO control de su campo, así que no se borró ninguno que
          hiciera falta. **La excepción es un campo con DOS controles**: ahí los
          dos heredarían el mismo nombre y el `aria-label` es lo que los
          distingue. Hay un test que lo exige con esa excepción.
        - Lo exige `components/nombre-accesible.codigo.spec.ts` (21 tests),
          que recorre los fuentes. Dos cambios en cómo mide:
          - ⚠️ **La exención es por ETIQUETA, no por archivo.** Antes se
            saltaba `ui.tsx` y `Combobox.tsx` **enteros**, o sea que era ciego
            justo donde se escribe el control siguiente. Un uso queda exento si
            su etiqueta trae el nombre (en sus cuatro grafías) o si reenvía
            **`{...props}`** — delegación: el nombre lo pone quien la llama, y
            ese llamador se revisa en SU uso. La cláusula del spread es
            LITERAL: un `{...register('x')}` de RHF no exime.
          - ⚠️ **Y hay un test de BALANCE de `<Field>`**: uno sin cerrar
            extiende su rango hasta el final del archivo, así que todo control
            posterior pasaría como «dentro de un Field» y **el guardián se
            apagaría solo**. Hoy el balance está parejo en los 28 archivos.
        - Tests de DOM: `components/nombre-accesible.spec.tsx` (25). Por
          mutación: que `Input` deje de tomar el nombre tumba 4; que el
          placeholder le vuelva a ganar a la etiqueta tumba 2 (uno de pantalla
          y uno de `Purchases`); dejar un control suelto sin `aria-label` tumba
          1 en el guardián por código; y un `<Select>` sin nombre DENTRO de
          `ui.tsx` —el archivo que estaba excluido— tumba 1.
    - En la lista de abonos, el que salió del saldo lleva la insignia **"Del
      saldo a favor"** en vez de "La caja": decir "la caja" ahí contaría la
      misma plata dos veces en el renglón que se lee para saber de dónde salió.
    - ⚠️ **No hay endpoint nuevo ni clave de caché nueva.** Cada factura ya
      viaja con su `aFavorDisponible`, y el rollup por proveedor lo hace la
      MISMA función pura que usa el servidor (`saldoAFavorPorProveedor`), en un
      `useMemo` sobre las facturas ya cargadas. Una consulta aparte sería una
      segunda cuenta para el mismo número, y el día que una cambie la tarjeta y
      el modal dirían distinto.
  - **Una compra de filamento se CORRIGE desde su lista** (2026-10-09,
    `features/filament/EditarCompra.tsx`): el lápiz en la tabla, la tarjeta
    entera en el teléfono. Se puede cambiar todo, incluso a qué ficha se le
    cargó, y borrarla. ⚠️ **El precio del rollo lo recalcula el SERVIDOR** a
    partir de la última compra; la pantalla solo muestra en cuánto queda ESTA.
    Si lo decidiera el formulario, corregir una compra vieja pisaría el precio
    con uno viejo.
    - ⚠️ **La que nació de una FACTURA no se corrige ni se borra**
      (2026-10-10, shared 0.33.0): la API la rechaza con un 400 porque su monto
      es el espejo de la línea recibida. La fila lo dice (`fromInvoice` → marca
      "de factura" con tooltip "se corrige en Compras"), la tabla no muestra el
      lápiz y la tarjeta del teléfono va `disabled`. Lo mismo en **Gastos**
      (`pages/Expenses.tsx`, por `purchaseInvoiceLineId` de `ExpenseRow`): sin
      tacho y con el `Select` de "quién pagó" apagado — **ese select manda un
      PATCH en cada cambio**, así que vivo solo sabría tirar 400. `EditarCompra`
      conserva una red: si igual se lo abre, explica y no deja guardar.
      ⚠️ **Y la salida está en Compras**: ese tooltip no manda a una puerta
      cerrada desde que existe "Deshacer recepción" (ver abajo).
  - ⚠️ **"Deshacer recepción"** (2026-10-10, por línea con algo recibido): la
    salida del callejón que dejó la guarda de arriba. Hasta acá una línea
    recibida por error no se podía corregir por **ninguna** puerta y los
    mensajes se mandaban unos a otros en círculo.
    - La confirmación dice **qué pasa y qué NO**: lo último que entró sale del
      inventario y su compra se borra, pero la **plata no se mueve** (lo que
      salió fueron los abonos) y la **ficha del catálogo se queda**, porque
      puede estar usada en una cotización o un encargo. Las dos cosas que no
      pasan son justo las que uno teme al apretar, y un "¿estás seguro?" pelado
      no deja decidir.
    - ⚠️ **`useUnreceiveLine` comparte `useInvoiceMutation` con
      `useReceiveLine`**: invalida las MISMAS claves (caja, gastos, materiales,
      stock, compras de filamento, facturas). Si limpiara menos, la pantalla
      quedaría mostrando el rollo en el inventario y el gasto en la lista
      después de borrarlos.
    - Va **sin cuerpo**: no hay nada que elegir, se revierte exactamente la
      recepción que se hizo. Un `quantity` del cliente podría no coincidir con
      ninguna recepción real.
  - **Proveedores: una sola puerta, la del directorio** (2026-10-09). Había una
    página `/catalogs/providers` con su propia tabla de dos campos, y además el
    tipo "Proveedor" de Contactos, que guarda teléfono, RIF, ciudad y mapa. Se
    fue la página: la ruta **redirige a `/contacts`** (podía estar en
    favoritos) y el campo "Proveedor (opcional)" del gasto lista los contactos
    con `type === 'SUPPLIER'`. Mezclar los clientes haría crecer ese
    desplegable sin control.
  - La opción **"Otro (escribirlo)…"** abre un campo de texto y manda
    `providerName`: el servidor crea el contacto al guardar. Es el mismo
    principio que el alta inline de la ficha de filamento — no cortarte el
    formulario para mandarte a otra pantalla. **Se manda el id O el nombre,
    nunca los dos**: el servidor prioriza el id y el nombre escrito se
    perdería sin avisar.
  - **"¿Quién lo pagó?" son CONTRAPARTES, no un enum** (2026-10-08, shared
    0.26.0): la columna de la tabla y el campo del formulario listan las
    contrapartes reales (`useCounterparties()`), con `''` = la caja. Ya no hay
    una opción "El préstamo" suelta: si lo puso un prestamista, se elige al
    prestamista. El filtro dejó de ser "Pagados por X" y pasó a **"Los puso una
    persona"**, porque ahora incluye al prestamista y no solo al dueño.
  - Entre el 08 y el 10 de octubre hubo un puente, `contraparteDe()`, que
    deducía quién pagó cuando `counterparty` venía nulo: sin él, los gastos que
    el dueño había puesto de su bolsillo aparecían como "la caja del negocio",
    **exactamente al revés** de lo que decían. **Ya no está**: con el enum
    borrado, `counterparty` nulo significa la caja y punto.
  - ⚠️ **El `Select` de `components/ui.tsx` no pasaba `aria-label` al trigger de
    Radix.** Siete llamadas lo mandaban y se perdía en silencio —no estaba
    declarado en las props, así que el objeto desestructurado lo descartaba— y
    el lector de pantalla leía solo el valor. Arreglado el 2026-10-08; se ve con
    `document.querySelectorAll('[aria-label]')` en una pantalla con desplegables.
  - **El `Select` trae BUSCADOR solo si la lista es larga** (2026-10-09,
    `MINIMO_PARA_BUSCAR = 8`). Debajo de eso un campo de texto arriba de cuatro
    opciones estorba; arriba, encontrar un filamento entre 53 a fuerza de
    scroll es el problema real. No hay que pedirlo en cada llamada: sale solo.
    Busca **sin acentos y sin mayúsculas** (`senora nandu` encuentra `Señora
    Ñandú`) y aplana el `label`, que es un `ReactNode`: sin aplanarlo, una
    opción con formato no coincidiría NUNCA y el buscador la escondería.
  - ⚠️ **LA VARIANTE CON BUSCADOR YA NO ES UN RADIX SELECT** (2026-11-07,
    `SelectBuscable` en `components/ui.tsx`). Radix Select **no es un
    combobox**: maneja el foco él y lo devuelve a la lista cada vez que cambia
    el conjunto de opciones MONTADAS. Al escribir una letra la lista se filtra,
    la opción resaltada se desmonta y Radix se lleva el foco del buscador — en
    un teléfono eso es **el teclado virtual cerrándose**, y había que volver a
    tocar el campo letra por letra.
    - **Medido a 390×844 antes de tocar nada**: antes de escribir, el foco
      estaba en `INPUT | Buscar en la lista`; después de UNA tecla, en el
      `div` del contenido de Radix. Después del cambio, el foco sigue en el
      input tras 4 teclas seguidas y la lista no se mueve (`top` clavado en 466
      en 6 mediciones mientras filtraba de 13 a 2 opciones).
    - Los dos parches que había —enfocar en el siguiente tick al montar e
      ignorar 600 ms de cierres espurios por `resize`— tapaban la APERTURA, no
      el re-render de cada tecla, que es donde estaba el bug. Los dos se
      fueron, y con ellos `esTactil()`.
    - ⚠️ **DÓNDE SE DIBUJA LA LISTA SON DOS REGLAS OPUESTAS, y elegir una sola
      para toda la app es cómo este bug vuelve.** En una PÁGINA cuelga de
      `body` (las `Card` traen `overflow` y la recortarían); dentro de un
      MODAL cuelga **del modal**
      (`closest('[role="dialog"],[role="alertdialog"]')`). Lo segundo
      está medido: con el diálogo abierto, un `focus()` sobre un input colgado
      de `body` produce un `focusin` en el BOTÓN del select — el focus trap de
      Radix Dialog devuelve el foco a su ámbito, que es el mismo bug por la
      otra puerta. El cuerpo del modal scrollea pero su contenedor no recorta,
      así que ahí se ve entera igual.
      ⚠️ **El selector lleva `alertdialog` TAMBIÉN** (2026-11-10): el
      `AlertDialog` de Radix —el del `ConfirmProvider`— **no** declara
      `role="dialog"`. Con el selector corto, el día que entre un desplegable
      ahí su Escape queda cubierto (el registro no mira el rol) pero la lista se
      portalea a `document.body`, **fuera de la trampa de foco**: el mismo bug
      medido acá arriba, por la otra puerta. El «nace cubierto» del
      `AlertDialog` era cierto a medias hasta ese día.
    - ⚠️ El contenido del diálogo tiene `transform`, y eso hace que `fixed` se
      mida contra ÉL: por eso dentro de un modal se posiciona en `absolute` con
      las coordenadas pasadas a su sistema.
    - ⚠️ `abrir()` **MIDE ANTES de abrir**: el portal solo se monta cuando ya
      hay medidas, así que abriendo primero el efecto que enfoca corría con el
      input todavía sin existir. Medido: el buscador existía en el DOM y no
      recibía las teclas.
    - ⚠️ La opción se elige en **`onMouseDown`**, no en `onClick`: el click
      llega DESPUÉS del blur y para entonces el cierre por «clic afuera» ya se
      comió la elección.
    - ⚠️ **EL ESCAPE CIERRA LA LISTA, NO EL MODAL — Y `stopPropagation()` NO
      PUEDE HACER ESO** (arreglado el 2026-11-10; hasta esa fecha esta línea
      afirmaba lo contrario y había un `stopPropagation()` puesto acá, con un
      comentario que nombraba este mismo bug). Quien escucha el Escape de un
      `Dialog` es el `DismissableLayer` interno de Radix, en `document` y en
      fase de **captura**; React engancha sus `onKeyDown` en el contenedor raíz
      y en fase de **burbuja**, o sea DESPUÉS. Frenar la propagación no cancela
      un listener que **ya corrió**: el modal se cerraba primero y la lista
      después, y perdías el formulario entero. (`Combobox` ni lo intentaba:
      hacía `setOpen(false)` a secas.)
      - ⚠️ **Y SU TEST ERA UN VERDE FALSO.** `Select.spec.tsx` montaba un
        `<div role="dialog" onKeyDown={...}>` —un handler de React, en burbuja,
        lo único que `stopPropagation` sí frena—, así que afirmaba que la regla
        se cumplía **usando el único montaje donde el bug no se reproduce**. Un
        test de overlay que no monta el overlay de verdad no mide nada.
      - **El arreglo va donde Radix escucha**: lo único que mira antes de
        cerrarse es `event.defaultPrevented` **después** de llamar a
        `onEscapeKeyDown`. El `Dialog` pasa ese callback y hace
        `preventDefault()` cuando tiene un desplegable abierto adentro. El
        registro vive en **`components/capas-del-modal.ts`** (contexto +
        `useCapaDescartable`), y lo llaman `SelectBuscable` y `Combobox`
        mientras su lista está abierta. Un desplegable nuevo con lista propia
        tiene que llamarlo también.
      - ⚠️ **Está en su propio archivo por un CICLO**: `overlays.tsx` ya
        importa de `ui.tsx`, así que poner el contexto ahí dejaría a `ui.tsx`
        importando de `overlays.tsx`.
      - ⚠️ **Es una PILA, no un booleano.** Con dos desplegables abiertos, un
        booleano se apaga al cerrar el primero y el Escape que cierra el
        segundo vuelve a llevarse el formulario: el mismo bug, más difícil de
        ver a mano.
      - ⚠️ **El `Dialog` además CIERRA la capa**, no solo previene. Si el foco
        se fue de la lista (un Tab: el `Combobox` no se cierra al perder el
        foco), su `onKeyDown` no corre y el Escape no haría **nada**. Llamar
        dos veces a su cierre es inofensivo.
      - ⚠️ **Un modal anidado monta su propio ámbito**, así que su lista no se
        mezcla con la del modal de abajo (Radix llama `onEscapeKeyDown` solo en
        la capa más alta).
      - **El `AlertDialog` del `ConfirmProvider` lleva el MISMO registro**, y
        los dos overlays comparten el cableado en **`useCapasDelModal()`** en
        vez de copiar el handler. Hoy ese contenido es título, descripción y dos
        botones, así que **ningún test de comportamiento puede ejercerlo**: no
        hay dónde poner un desplegable adentro. Va puesto igual porque la
        alternativa era anotarlo acá como pendiente, y el día que ese contenido
        acepte un `Select` el Escape se llevaría la confirmación entera por una
        puerta que ya sabíamos abierta.
      - `preventDefault()` **sí se queda** en el `onKeyDown` de la lista: la
        tecla la consumió ella, y un Escape sin consumir cancela cargas y sale
        de pantalla completa en el navegador.
      - ⚠️ **EL GUARDIÁN QUE LO SOSTIENE: `capas-del-modal.codigo.spec.ts`.**
        Un desplegable nuevo **no puede acordarse** de llamar al hook, así que
        el conjunto se DERIVA de los fuentes en vez de enumerarlo. Tres clases,
        y la tercera es la que cierra el agujero:
        - `role="listbox"` + `aria-haspopup="listbox"` = una lista que se abre
          **sobre otro contenido** → tiene que llamar a `useCapaDescartable`.
        - `role="listbox"` + `aria-modal` = el componente **ES** la capa de
          arriba (`CommandPalette`) → NO registra: su Escape lo cierra a él.
        - `role="listbox"` y nada más → **rojo**, sin clasificar.
        ⚠️ **`role="listbox"` a secas NO servía como señal**: medido, da TRES
        archivos y uno (`CommandPalette`) no es un desplegable — exigirle
        registrar es marcar algo que no es el problema, que es cómo se apaga un
        guardián. Y `aria-haspopup` SOLO tampoco, porque olvidárselo dejaría al
        guardián callado: para eso está la tercera clase.
        ⚠️ **SE CUENTAN LOS DISPARADORES, no se pregunta si hay alguno**
        (2026-11-10). La primera versión decidía por archivo
        (`REGISTRA.test(src)`), y como `ui.tsx` ya contenía UN
        `useCapaDescartable(` **pasaba por tener uno, tuviera los que tuviera**:
        el guardián era ciego justo en el archivo donde se escribiría el
        desplegable siguiente. Ahora se exige que la cantidad de
        `aria-haspopup="listbox"` sea igual a la de llamadas al hook.
        El mismo archivo exige que **todo overlay de Radix con trampa de foco**
        (los `*Primitive.Content` de un paquete `*dialog`, derivados del
        `import`; el `Tooltip` queda afuera porque no atrapa el foco) pase
        `onEscapeKeyDown={capas.alEscape}` y publique el registro. Es lo único
        que cubre al `AlertDialog`, y hace que un tercer overlay nazca cubierto.
        Por mutación: un desplegable que olvida registrar tumba 1; **un TERCER
        disparador en `ui.tsx` sin su hook**, 1 (con la regla vieja daba verde);
        una lista sin declarar qué es, 2; el `AlertDialog` sin el handler, 1; y
        sin publicar el registro, 1.
        ⚠️ Su `DEFINICION` **no filtra nada hoy** y se deja escrita a propósito:
        el barrido mira solo `.tsx` y la definición del hook vive en un `.ts`.
        El día que se mueva a un `.tsx`, su `export function` entraría como un
        uso.
      - El recorrido de fuentes y el recorte de la etiqueta JSX viven en
        **`src/test/jsx-estatico.ts`**, compartidos con el guardián de nombres
        accesibles (importar un spec desde otro registraría sus `describe` dos
        veces).
    - **La rama de Radix se queda para las listas cortas** (< 8 opciones), que
      es lo que Radix hace bien: una lista sin campo de texto.
    - Tests: `components/Select.spec.tsx` (7). jsdom **no reproduce** el robo
      de foco —por eso el test viejo daba verde con el bug puesto—, así que lo
      que amarran es la ESTRUCTURA que lo hace imposible: que no haya un
      `[data-radix-popper-content-wrapper]`, y las dos reglas de dónde cuelga
      la lista. Por mutación: colgarla siempre de `body` tumba 1 y pasar la
      elección a `onClick` tumba 1. Del Escape queda acá solo la mitad de
      PÁGINA (sin modal detrás, la lista es la única que puede cerrarse); el
      modal lo mide **`components/Escape.spec.tsx`** (7), que monta el
      `Dialog` **real** — es lo único que reproduce el bug. Por mutación:
      quitarle el `preventDefault` al `Dialog` tumba 5; prevenir sin cerrar la
      capa, 1 (el del foco afuera); la pila en FIFO, 1; el registro sin
      limpiarse al cerrar, 2 (ahí el modal queda imposible de cerrar con el
      teclado, el bug opuesto); y que cada desplegable deje de anotarse, 3
      cada uno.
      **Verificado además en un Chrome real** el 2026-11-10, en «Registrar
      compra» de `/filament/compras`, a 1280×900 y a 375×812: el primer Escape
      cierra la lista y deja el diálogo abierto con el foco adentro, el segundo
      cierra el diálogo. ⚠️ Lo que sigue **sin** verificar es un teléfono
      FÍSICO con teclado virtual, que ninguna emulación cubre: es un límite
      conocido, no un pendiente.
  - ⚠️ **`bg-popover` NO EXISTÍA como utilidad de Tailwind** (arreglado el
    2026-11-07). Las variables `--popover`/`--popover-foreground` están en
    `index.css` desde siempre y **nadie las mapeó en `tailwind.config.js`**:
    la clase no generaba ninguna regla y el desplegable tenía el fondo
    **transparente** (`rgba(0,0,0,0)`, medido). Sobre la página oscura el
    `backdrop-blur` lo disimulaba; dentro de un modal se leía el formulario a
    través de la lista. Es la misma familia que el `warning` que no estaba
    registrado y dejaba el aviso de Metas sin color: **si agregás una clase de
    color, verificá que salga en el CSS compilado**, no que compile.
    ⚠️ Y el cambio de `tailwind.config.js` **necesita reiniciar el dev server**:
    con HMR el CSS seguía sin la regla y parecía que el arreglo no servía.
  - ⚠️ **La lista se salía de la pantalla en el teléfono**: tenía `min-w` del
    trigger pero ningún `max-w`, así que crecía con la opción más larga (medido:
    431 px de lista en 375 de ancho). Ahora se acota al ancho disponible que
    calcula Radix, con `collisionPadding`.
- **La ficha de un filamento vive en Stock del mes** (2026-09-14, shared 0.15.0;
  antes era la página Materiales, que se quitó por decisión del dueño). Tocar la
  marca de una fila abre `FichaDialog` (`features/filament/FichaDialog.tsx`):
  **corregir nombre, color, marca y tipo** (`PATCH /materials/:id`; `<form>` con
  Enter=Guardar y `autoFocus`). ⚠️ Marca y tipo entraron el 2026-10-09
  revirtiendo la decisión del 2026-09-14: sin ellos, un rollo cargado como "PLA
  mate" que era otra cosa no tenía arreglo. **Gramos y precio siguen fuera**:
  los gramos reescriben el costo por gramo de todas sus compras pasadas.
  Corregir marca o tipo **reagrupa el análisis**, que sale de
  `filament-purchases` y ya está en la lista que se invalida. También:
  **Descontinuar / Reactivar** con confirmación (`PATCH /materials/:id/status`) y
  **Borrar** solo si `canDelete` (sin compras ni conteos; si no, la API da 409).
  Cada acción invalida `materials`, `filament-stock`, `filament-summary` y
  `filament-purchases`; cerrar o reabrir un mes también invalida `materials`. La
  **calculadora no ofrece** descontinuadas y pone **al final** las que cerraron el
  último mes en 0 sin compra posterior, con "— 0 al cierre de agosto"
  (`outAtLastClose`, `quotableMaterials`/`materialLabel` en
  `features/calculator/materialOptions.ts`; lo ya cotizado no cambia: se copian
  precio y gramos). En **Gastos** las descontinuadas siguen visibles con
  "(descontinuado)" y **registrar una compra con rollos la reactiva** (lo hace el
  servidor). `features/catalogs/config.ts` conserva `materials` SOLO para el alta de
  ficha en Gastos (sin `rollPrice`, `columns: []`). Spec:
  `calc3d-api/docs/superpowers/specs/2026-09-14-quitar-pagina-materiales-design.md`.

### Cotizar a un cliente (ya NO hay Presupuestos)

La pantalla de Presupuestos se eliminó el 2026-09-07: **cotizar es el primer
estado de un pedido**. Se crea el pedido en estado "Cotizado" y desde su detalle
se baja el botón **"Cotización"** (`GET /orders/:id/cotizacion.pdf`) — el
documento con logo, precios y SIN costos que se le manda al cliente.

El **desglose interno** (costos, márgenes, mayoreo) vive ahora en la ficha del
catálogo, y solo aparece si tiene costeo: ⚠️ **ese PDF no se le manda al
cliente**, publica la ganancia del negocio.
### Publicidad / ROI (Fase 1, front)
- **Campañas** (`pages/Campaigns.tsx` + `CampaignDetail.tsx`, `features/campaigns/`):
  el backend deriva el gasto real de los `Expense` enlazados. La lista tiene **filtros
  persistentes** (plataforma/estado/búsqueda), **orden por columna** (`useSortable`),
  **semáforo por fila** (`campaignHealth` → Badge) y **gráficos**
  `features/campaigns/CampaignCharts.tsx` (Recharts, lazy-load: inversión vs vendido por
  campaña y por plataforma). `CampaignDetail` muestra **banner de recomendación**
  (`campaignRecommendation` + `REC_META`), ticket promedio y vista por período.
- **Atribución**: `features/campaigns/AttributionPicker.tsx` en los modales de crear
  venta/pedido (canal + campaña; se arrastra al convertir cotización→venta) y en
  el **detalle del encargo** (`OrderDetail`, tarjeta "¿De dónde vino?"), que
  parchea `originChannel`/`campaignId` al cambiar —como Estado y Fecha de entrega—
  porque no hay un modal de "editar encargo" (el botón "Editar" es solo artículos).
  El backend ya aceptaba, escribía y devolvía los dos campos en `PATCH`/`GET
  /orders/:id`; esto fue solo front (tipo `Order` + la tarjeta).
- **Lo que reportó la plataforma** (`CampaignDetail`): alcance, conversaciones y
  visitas al perfil, con el **costo por conversación** derivado. Se cargan en el
  formulario de la campaña. Es lo único que mide una campaña que todavía no
  generó venta atribuida: ahí el ROAS es 0× y no dice nada.
- **Export**: "Exportar CSV" en `Campaigns.tsx` y "PDF" en `CampaignDetail`
  (`GET /campaigns/export.csv`, `/campaigns/:id/report.pdf`), descarga autenticada vía
  `downloadFile()`. **Alerta proactiva** `CampaignAlert` en el Dashboard (campañas
  `LOSS`/`AT_RISK` con inversión > 0 → `/campaigns`).

### Roles en el panel (2026-12-11, `auth/permisos.tsx`)

- El mapa es el de `shared` (`puede(rol, accion)`), el mismo con el que la API niega.
  Esconder un botón es comodidad: **la seguridad la pone la API**.
- **Un botón que escribe lleva `accion`**: `<Button accion="orders.delete">` no se dibuja
  sin permiso. Para lo que no es un `Button`, `<SiPuede accion sino?>`; para decidir en
  código, `usePuede(accion)`; para dejar un formulario a la vista pero sin tocar,
  `<BloqueEditable editable>`.
- ⚠️ **Rol desconocido o sesión sin rol = Lector.** Nunca al revés.
- Configuración → **Usuarios, Accesos y Actividad** (`features/{usuarios,accesos,actividad}`)
  solo aparecen para el Dueño. Las demás secciones se ven sin poder tocarlas, salvo
  Cuenta y Datos (descargar es leer).
- **En los tests la sesión es el Dueño**; `comoRol('READER')` (`test/rol.ts`) la cambia
  hasta que termina el test. Una pantalla nueva con escrituras se suma a la tabla de
  `pages/administracion.roles.spec.tsx`.
- `lib/momento.ts` formatea un INSTANTE con hora de Venezuela (no un día de negocio).

### Auth / seguridad (front)
- `lib/api.ts`: interceptor que ante 401 llama `/auth/refresh` UNA vez (single-flight
  con `refreshPromise`) y reintenta; `AuthContext` hace logout server-side. **No hay
  registro público** (`AuthContext` solo expone `login`).
- **Dónde viven los tokens lo decide «Recuérdame»** (2026-10-02,
  `lib/auth-storage.ts`): marcado (default) → `localStorage`, la sesión sobrevive
  a cerrar el navegador; desmarcado → `sessionStorage`, muere al cerrarlo.
  ⚠️ **`getToken`/`getRefreshToken` consultan LOS DOS almacenes y `clearTokens`
  limpia LOS DOS siempre**; al guardar, el almacén que NO corresponde se borra.
  Si solo se mirara el que dice la preferencia, desmarcar dejaría el token viejo
  en `localStorage` y la sesión no moriría: la casilla parecería andar y no
  andaría. La preferencia (`calc3d_recordarme`) y el último correo con login
  exitoso (`calc3d_ultimo_correo`, **nunca la contraseña**) van siempre en
  `localStorage`. Todo acceso va envuelto en `try/catch`: en modo privado lanza.
  `clearToken` pasó a llamarse **`clearTokens`**.
- **Fallos de red** (`lib/network-errors.ts`, puro): el cartel distingue sin
  conexión (`navigator.onLine`), corte por tiempo (`ECONNABORTED`/`ERR_CANCELED`)
  y "el servidor no responde", y solo en `import.meta.env.DEV` menciona levantar
  el backend — ese texto se le mostraba al usuario final en Pages, donde no puede
  correr nada. Antes de mostrarlo se **reintenta 2 veces (1 s y 3 s)**, y ⚠️ **solo
  los GET**: reintentar un POST/PATCH/PUT/DELETE que se cortó sin respuesta puede
  duplicar un cobro o un alta. Tampoco se reintenta si hubo respuesta (un 400 o un
  500 no mejora repitiendo).
- Páginas de auth: `Login` / `ForgotPassword` / `ResetPassword`, sobre
  `components/AuthShell.tsx` (split panel de marca + form glass). El `Login` tiene
  ojo para ver la contraseña (`type="button"` — si no, Enter lo dispararía en vez
  de enviar el formulario —, `aria-label` que alterna + `aria-pressed`, y el cursor
  se conserva al alternar).

## Comandos (desde la raíz de este repo)
- `pnpm install`
- `pnpm sync:shared` — trae `packages/shared/src` desde calc3d-api (fuente de verdad).
  **Solo copia `src`**: recompilá `shared` después (el `postinstall`/build regenera
  `dist/esm`, que es lo que importa Vite) y verificá con `pnpm test:shared`.
- `pnpm test:shared` — tests del motor (tras sincronizar).
- `pnpm dev` — levanta el panel en **5180** (fijado en `vite.config.ts` con
  `strictPort`). Un solo puerto para la web: el 5173 se retiró el 2026-09-09.
- `pnpm -r build` / `pnpm -r lint` / `pnpm -r test`
- `pnpm --filter @calc3d/web test` — **los tests de `apps/web`** (vitest).

## Tests de `apps/web` (vitest, desde el 2026-10-10)

> 🪝 **Hooks de git (2026-10-19)**: `.githooks/` está versionado y hay que
> activarlo **una vez por clon** con `git config core.hooksPath .githooks`.
> `pre-commit` bloquea secretos (instantáneo); `pre-push` corre esta suite
> (~37 s, la más lenta de los tres repos). El detalle y por qué el guard nació
> roto, en el `CLAUDE.md` de `calc3d-api`.

> 📖 **El MÉTODO —qué se prueba, cómo se verifica que un test sirve, y cómo se
> respalda / migra / revisa producción— vive en el `CLAUDE.md` de `calc3d-api`,
> secciones «Cómo se prueba acá» y «Respaldar, migrar y revisar producción».**
> Acá queda solo lo propio de este paquete.

### ⚠️ Los dos topes anidados (2026-10-19)

Un test de pantalla tiene **dos** límites de tiempo y hay que mover los **dos**,
con **interior < exterior**:

| | Dónde | Hoy |
|---|---|---|
| interior: cuánto espera un `findBy*` | `asyncUtilTimeout` en `src/test/setup-dom.ts` | 5 s |
| exterior: cuánto dura el test | `testTimeout` del proyecto `dom` en `vitest.config.ts` | 20 s |

Las dos formas de romperlo se vieron el mismo día: con el interior en 1 s (el
default) dos o tres specs fallaban **al azar** con "no encuentro el elemento" —
pasaban 3 de 3 corridos solos y caían con la suite completa—; subiendo solo el
interior a 5 s, con el exterior también en 5, pasaron a fallar **siempre tres**
con "Test timed out". Subir solo el exterior **no cambió nada**.

⚠️ **Una suite inestable es peor que una roja**: enseña a volver a correrla
hasta que pase. Al tocar esto, **5 corridas completas seguidas en verde** antes
de darlo por arreglado.


Hasta ese día este paquete **no tenía runner**: `vitest` figuraba en
`devDependencies`, instalado y sin configurar, y por eso toda la lógica que
hiciera falta probar se mudaba a `packages/shared` aunque no tuviera nada que
ver con el motor de cálculo. Lo pagamos en cada pantalla (la cadena de caja, el
reparto por canal, los totales de Gastos).

- Script `test` = `vitest run`; configuración en **`apps/web/vitest.config.ts`**,
  aparte de `vite.config.ts` a propósito (ese lleva el proxy del dev server, que
  no hace falta para los tests). Lo único compartido es el alias `@`: tiene que
  decir lo mismo en los dos archivos. El plugin de React tampoco se usa:
  `tsconfig.json` declara `jsx: "react-jsx"` y el esbuild de Vite ya transforma
  el JSX con eso.
- Los specs van **junto a su fuente**, como en shared.
  `describe`/`it`/`expect` se **importan de `vitest`** (sin globals, así no hay
  que declarar tipos en `tsconfig.json`). Ojo: `include: ["src"]` del tsconfig
  significa que `tsc --noEmit` del build **también revisa los specs**.
- `pnpm -r test` desde la raíz corre los dos paquetes: jest en `packages/shared`
  y vitest en `apps/web`.
- **DOS entornos, elegidos por la EXTENSIÓN del archivo** (`test.projects`,
  desde el 2026-10-10):

  | Archivo | Proyecto | Entorno | Para qué |
  |---|---|---|---|
  | `*.spec.ts` | `node` | `node` | funciones puras (derivaciones, filtros, totales) |
  | `*.spec.tsx` | `dom` | `jsdom` | componentes renderizados (testing-library) |

  Correr uno solo: `pnpm --filter @calc3d/web test -- --project dom`. El patrón
  es la extensión y **no una lista de rutas** porque una lista hay que acordarse
  de actualizarla: un spec de componente nuevo que no estuviera en ella correría
  en `node`, fallaría con "document is not defined", y la tentación sería mandar
  TODO a jsdom. Al revés también importa: un spec puro en jsdom levanta un DOM
  entero por archivo para no usarlo, y los puros son los que conviene que sigan
  siendo instantáneos.
- **Dependencias de los tests de componente** (aprobadas por el dueño el
  2026-10-10): `jsdom`, `@testing-library/react` y `@testing-library/jest-dom`,
  devDependencies de `apps/web`. El setup (`src/test/setup-dom.ts`, solo lo
  carga el proyecto `dom`) monta los matchers de jest-dom, un `cleanup`
  explícito —con `globals` apagado el auto-cleanup de testing-library **no se
  registra**, y sin él cada `render` deja su árbol en el mismo `document` y un
  `getAllBy…` cuenta también las filas del test anterior— y dobles de
  `matchMedia` (lo consulta la capa de motion) y `ResizeObserver`, que jsdom no
  trae.
- ⚠️ **En jsdom NO hay CSS: las dos presentaciones se dibujan a la vez.** El
  patrón tabla↔tarjetas de este panel (`hidden md:block` + `md:hidden`) no
  esconde nada en un test, así que **cada control aparece DOS veces**. Lejos de
  ser un estorbo es la mitad del valor: el riesgo real de ese patrón es arreglar
  una presentación y olvidarse de la otra, así que los conteos van **exactos**
  (`toHaveLength(2)`), nunca `toBeTruthy()`.
- **Qué mockear en un test de pantalla: `@/lib/api` y nada más.** Con los hooks
  mockeados el test pasa aunque la derivación de cada fila mienta; mockeando el
  cliente axios, los hooks de React Query, los componentes y las derivaciones
  son los de verdad. La pantalla se envuelve en `QueryClientProvider` (con
  `retry: false`) y en `TooltipProvider`, igual que `AppLayout`. Dos trampas:
  `vi.mock` se evalúa **antes** del cuerpo del archivo (los dobles van en
  `vi.hoisted`), y React Query **rechaza `undefined`** como dato de una
  consulta, así que el doble devuelve `null` para lo que no interesa.
- ⚠️ **Un filtro persistido se siembra en `localStorage` antes de montar**, y se
  limpia en el `beforeEach`: sin limpiar, un tipo elegido en un test deja la
  lista vacía en el siguiente y los `queryAllBy…` dan 0 por el motivo
  equivocado.
- Qué hay hoy: **166 tests en 13 archivos** (2026-10-11). ⚠️ **El total sale del
  runner** (`pnpm --filter @calc3d/web test`), y la lista de abajo dice PARA QUÉ
  es cada archivo sin repetir su conteo: la versión anterior de esta línea
  afirmaba "101 en 7 archivos" con 123 en 10 y tres archivos sin nombrar — un
  número escrito a mano envejece sin que nada falle.
  - `features/finance/expenses-view.spec.ts` — `totalesGastos`, `tipoSeguro`,
    `filaDeGasto`, `pasaTipo`, `pasaCasillas` y `etiquetasDeFiltro`.
  - `pages/Expenses.pantalla.spec.tsx` (jsdom, el primer test de componente) —
    la fila de factura sin tacho y con el pagador apagado, el filtro de tipo
    guardado (incluido uno **retirado**, que cae a "todos" y deja el desplegable
    diciendo "Todos los tipos") y las dos casillas: que recorten, que se
    combinen entre sí y con el tipo, que el renglón las nombre y que "Quitar
    filtros" las desmarque.
  - `features/calculator/materialOptions.spec.ts` — el selector de filamento por
    tipo, la ventana de 6 meses y la ficha sin precio, más
    `features/calculator/Filamento.pantalla.spec.tsx` (jsdom) para su cableado.
  - `features/purchases/precio-real.spec.ts` — el aviso de que el proveedor te
    cobró otro precio.
  - `features/purchases/aviso-de-abono.spec.ts` — qué avisar sobre el monto de
    un abono, los tres casos, más `pages/Purchases.abonar.spec.tsx` (jsdom) para
    su cableado en el diálogo "Abonar".
  - `features/finance/rango-de-mes.spec.ts` — `rangoDeMes` y el barrido de los
    24 meses.
  - `features/loans/equilibrio-al-cerrar.spec.ts` + `pages/Loans.cerrar.spec.tsx`
    (jsdom) — cerrar un préstamo y su efecto en el punto de equilibrio.
  - `pages/Dashboard.avisos.spec.tsx` (jsdom) — los avisos del Dashboard
    renderizados: cuándo aparecen, cuándo NO y que el descarte dure hasta que
    cambie el mes.
  - `features/filament/StockTab.sugerencia.spec.tsx` (jsdom) — que lo recibido
    en el mes se SUGIERA y no se escriba.
  - `components/Checkbox.foco.spec.tsx` (jsdom) — la precondición del foco
    visible del `Checkbox`. ⚠️ **No prueba que el anillo se vea** (jsdom no
    aplica CSS): fija que el elemento que recibe el foco sea el `peer` y hermano
    ANTERIOR de la caja, que es lo que el selector de Tailwind necesita.
  - ⚠️ `Dashboard.avisos.spec.tsx` cubre los DOS recordatorios de la Fase 6 y
    que sus descartes sean independientes.
- ⚠️ **Una ausencia medida antes de que lleguen los datos no prueba nada.**
  `Dashboard.avisos.spec.tsx` monta con una **puerta**: todas las respuestas de
  `api.get` esperan a que el test la abra, y `cargar()` la abre y espera el
  cartel "Sin datos en este periodo" (que depende de `/sales` y `/expenses`,
  las dos últimas en responder). Sin eso, cada test de "no avisa" pasaba porque
  la consulta todavía viajaba: **lo destapó una mutación** que borraba la guarda
  de "ningún mes cerrado todavía" y no tumbaba un solo test de pantalla.
- ⚠️ **Un `Select` de Radix se abre en jsdom con `fireEvent.keyDown(trigger,
  { key: 'Enter' })` y se elige con `fireEvent.click` sobre el texto de la
  opción.** No hace falta `user-event` ni shims de pointer capture; lo que sí
  hace falta es el `ResizeObserver` que ya está en `setup-dom.ts`. Las opciones
  **no existen en el DOM hasta abrirlo** (van en un portal), así que un
  `getByText` de una opción sin abrir el desplegable falla siempre.
- ⚠️ **Nueve ramas testeadas no prueban que alguien las llame bien.** El test
  del filtro de tipo en la pantalla existe porque una mutación lo pidió: con
  `pasaTipo` probada rama por rama, cambiar la llamada de la pantalla a
  `pasaTipo(TODOS, e)` —o sea, dejar de filtrar— **no tumbaba ni un test**. Al
  extraer un closure a función pura, el cableado necesita su propio test.
- ⚠️ **Y una mutación que tumba MENOS de lo esperado es un hallazgo, no
  suerte** (2026-10-11): quitarle el `tipoSeguro(…)` al cableado de Gastos no
  tumbaba nada, porque el `default: true` de `pasaTipo` ya mostraba todo. El
  comentario de la función afirmaba que sin ella *"la tabla se abre vacía"*, y
  era falso: lo que se rompe es el **desplegable**, que queda en blanco. Se
  estaba creyendo proteger la propiedad equivocada; hoy hay un test que lee el
  texto del `Select` y el comentario dice lo que de verdad pasa.

## Valor del filamento en Stock del mes (2026-11-01, shared 0.62.0)

`ValorCard` en `StockTab.tsx` muestra cuánto vale en dinero el filamento que
queda. **La decisión y los límites están en el `CLAUDE.md` de `calc3d-api`**
("Cuánto vale el filamento que queda"); acá solo lo que afecta a la pantalla:

- Va **dentro** del bloque `resumen?.complete`: con el mes abierto no se muestra
  plata, porque el conteo está a medio hacer. Hay test que lo fija.
- Muestra siempre **el desglose y el rango**, no un número pelado: es una
  estimación (el conteo no sabe gramos) y tiene que leerse como tal.
- ⚠️ El texto de cada `<p>` va como **hijo directo**, sin `<span>` en medio:
  `getByText` solo mira los nodos de texto directos, y partirlo con un `<span>`
  deja el test sin poder encontrarlo.
- ⚠️ En `StockTab.valor.spec.tsx` la carga se espera con `findByText` de algo
  que solo existe con los datos ya cargados. Con dos `act` sueltos era una
  carrera: el primer test veía el esqueleto y los `queryByText(...).not`
  **pasaban sin que se renderizara nada** — verde falso de manual.

## Cabeceras de seguridad: `apps/web/public/_headers` (2026-11-05)

Hasta la auditoría del 2026-11-05 el panel mandaba **solo las dos que pone
Cloudflare por su cuenta** (`referrer-policy` y `x-content-type-options`).
Medido con `curl -I` contra el sitio publicado, no supuesto.

- Va en **`apps/web/public/`** y no en la raíz del repo: Pages lo lee desde la
  raíz de lo PUBLICADO, y Vite copia `public/` tal cual a `dist/`.
- Agrega HSTS, `X-Frame-Options: DENY` (que nadie ponga el panel en un iframe
  suyo y le robe los clics) y `Permissions-Policy`.
- ⚠️ **No lleva Content-Security-Policy, a propósito.** Un CSP para esta app
  tiene que listar las fuentes de Google, la API de Railway en `connect-src` y
  lo que inyecte Vite en el build; mal puesto **no avisa**, deja la pantalla en
  blanco. Merece su propio trabajo, con la app abierta y la consola al lado.
- La tienda tiene el suyo en `calc3d-landing/public/_headers`, que **ya
  existía** y solo ganó HSTS.

### El CSP va en REPORT-ONLY hasta verificarlo (2026-11-05)

El archivo declara `Content-Security-Policy-Report-Only`, no el activo.
**Report-Only no bloquea nada**: el navegador solo escribe las violaciones en
la consola. Un CSP activo mal armado deja la pantalla en blanco, y este panel
se usa todos los días — así que primero se mira y después se aprieta.

**Para pasarlo a activo**: navegar el panel entero con la consola abierta
(dashboard, calculadora, compras, tienda, contactos con su mapa), comprobar que
no aparece ni una violación, y renombrar la cabecera a `Content-Security-Policy`.

- ⚠️ **`script-src` lleva el HASH del único script inline** (el que aplica el
  tema antes del primer render), no `'unsafe-inline'`. Con `unsafe-inline` el
  CSP no protege de un XSS, que es el 90 % de su valor: sería teatro.
  - Verificado que **Vite copia ese script tal cual** (el hash del fuente y el
    del `dist` coinciden), que es lo que permite medirlo sin build.
  - ⚠️ **El hash se queda viejo sin avisar**: tocar una palabra de ese script
    hace que el navegador lo bloquee y el tema vuelva a parpadear, sin que
    falle el build ni ningún otro test. Lo vigila
    **`src/test/csp-hash.spec.ts`**; la mutación de cambiar un comentario del
    script tumba 1.
- ⚠️ **`img-src` admite cualquier `https:` a propósito**: las fotos salen de
  R2 y su dominio es `R2_PUBLIC_URL`, una variable que este repo no conoce.
  Restringirlo rompe las fotos el día que se configure R2. El estricto es
  **`connect-src`**, que es el que impide mandar datos a otro lado.
- ⚠️ **No se pudo probar localmente contra la API**: el preview del `dist`
  corre en otro puerto y la API solo acepta `localhost:5180` por CORS, así que
  el flujo autenticado no se podía recorrer. Por eso Report-Only y no una
  verificación a medias.
- ⚠️ El test también exige que **las otras cinco cabeceras sigan estando**:
  al reescribir este archivo en la tienda ya se borró un bloque sin querer.

## A qué API le habla el panel

`VITE_API_URL` decide contra qué backend corre el panel.

**En desarrollo va RELATIVO: `/api`** (en `apps/web/.env.local`, que no se
versiona). Con eso el navegador solo habla con el origen del panel y **Vite
reenvía al 3001 por dentro** (el `proxy` de `vite.config.ts`). Dos problemas
desaparecen de una:

- **No hay CORS**: es el mismo origen.
- **El navegador no necesita alcanzar un segundo puerto.** Los navegadores
  embebidos —el del chat de Claude, por ejemplo— cargan el 5180 pero pueden no
  llegar al 3001, y ahí el login falla con *"no se pudo conectar con el
  servidor"* **con el backend perfectamente levantado**.

En producción sí va la URL completa del backend. Ver "Producción en Cloudflare Pages" abajo. El **fallback** de `lib/api.ts`
(`http://localhost:3001/api`) queda de red de seguridad si no hay variable.

⚠️ **Siempre `localhost:5180`, nunca `127.0.0.1:5180`.** Vite escucha en `[::1]`
y el `WEB_ORIGIN` de la API es el origen `http://localhost:5180`; por IP la
página no carga y, si cargara, el login moriría en CORS.

⚠️ **Hasta el 2026-09-09 los tres decían `3000`** —el puerto viejo de la API— y
el `.env.example` también. Arrancar el panel sin `VITE_API_URL` daba *"no se
pudo conectar con el servidor"* en el login **con el backend perfectamente
levantado**, que es el peor tipo de error: el mensaje apunta al lugar
equivocado.

## Producción en Cloudflare Pages (desde 2026-10-01)

El panel vive en **`https://calc3d-web.pages.dev`** (proyecto `calc3d-web` en
Workers y Pages, conectado a este repo, despliega solo en cada push a `main`) y
le habla a la API en **Railway**: `https://calc3d-api-production.up.railway.app/api`
(la API y la base viven en el mismo proyecto de Railway desde el 2026-11-05, antes
la API estaba en Render; detalle en el `CLAUDE.md` de `calc3d-api`).

| Configuración de compilación | Valor |
|---|---|
| Valor preestablecido del marco | Ninguno |
| Comando de compilación | `pnpm install --frozen-lockfile && pnpm --filter @calc3d/web build` |
| Directorio de salida | `apps/web/dist` |
| Directorio raíz | vacío |

| Variable (tipo **Texto**) | Valor |
|---|---|
| `VITE_API_URL` | `https://calc3d-api-production.up.railway.app/api` |
| `NODE_VERSION` | `22.18.0` |
| `PNPM_VERSION` | `11.6.0` |

- ⚠️ **Sin comando de compilación ni directorio de salida, Pages publica el REPO
  TAL CUAL** y lo da por "exitoso": la raíz respondía 404 y en cambio
  `/package.json` y `/README.md` daban 200. Si el sitio da 404 con el deploy en
  verde, mirar esto primero.
- `VITE_API_URL` va como **Texto**, no Secreto: se escribe DENTRO del bundle que
  baja cualquier visitante (no es secreta), y un secreto puede no estar en el
  build — el panel quedaría apuntando al fallback `localhost:3001`.
- ⚠️ **TIENE QUE TERMINAR EN `/api`.** La API monta todo bajo
  `setGlobalPrefix('api')`, así que sin ese sufijo el panel pide `/auth/login` y
  recibe **404 `Cannot POST /auth/login`**. Pasó en la mudanza a Railway
  (2026-11-05). El síntoma engaña: parece un problema de CORS o de que la API no
  anda, pero en la pestaña de red se ve que la respuesta SÍ llegó del servidor
  correcto, con su `Access-Control-Allow-Origin` bien puesto. **Un 404 ahí es la
  ruta, no el CORS.**
- ⚠️ **Cambiar la variable NO alcanza: hay que redesplegar.** Se escribe dentro
  del bundle en tiempo de build. Y para comprobar contra qué API quedó el panel,
  **leer el bundle publicado** y buscar la URL adentro — no mirar la variable en
  el panel de Cloudflare, que puede estar guardada sin haberse compilado.
- `NODE_VERSION`/`PNPM_VERSION`: pnpm 11 exige Node ≥ 22.13 (lo mismo que rompió
  el `Dockerfile` de la API en Render).
- `apps/web/public/_redirects` (`/* /index.html 200`) es el fallback SPA: sin él,
  recargar en `/filament/stock` daría 404.
- Del lado de la API, `WEB_ORIGIN` **en Railway** tiene que ser
  `https://calc3d-web.pages.dev` exacto (sin barra final) o el login muere en CORS.
- Un cambio de configuración en Pages NO se aplica a lo ya publicado: hay que
  "Reintentar implementación".
- ✅ **El arranque en frío ya no aplica**: era del plan free de **Render**, que
  dormía la API a los 15 min (despertarla tardó más de 2 minutos el 2026-10-02).
  Desde la mudanza a **Railway** (2026-11-05) el servicio no se duerme. Lo que
  se hizo para aquello sigue puesto y **no estorba**: `Login.tsx` llama a
  `GET /health` al abrir la página (no toca la base) y, si el login pasa de 6 s,
  explica la espera en vez de un "Entrando…" mudo — sigue siendo mejor UI si
  alguna vez la API tarda. El ping externo cada 10 min (cron-job.org) que se
  había pensado **ya no hace falta**.


## La tanda del 2026-11-07 (diez cambios pedidos por el dueño)

Nueve cambios del panel y uno de contrato, hechos juntos. El del `Select` con
buscador tiene su propia entrada arriba, en «Primitivas y patrones UX».

### El KPI «Dinero entrado por venta» (Dashboard)

- «VENTAS» pasó a **«Ventas de mostrador»**: esa tarjeta nunca contó otra cosa,
  y el rótulo corto invitaba a leerla como el total del negocio.
- La tarjeta nueva **no es una cuenta nueva**: muestra `agg.ingresos`
  (`ventas + abonos`), que es **la misma** que ya alimentaba «Resultado de la
  operación» desde siempre. No hay doble conteo porque un abono no genera un
  `Sale` — la regla de shared 0.16.0.
- ⚠️ **Su pie dice que NO es la caja.** En octubre el dueño ya leyó «Resultado
  de la operación» como un saldo y se creyó en rojo; un rótulo que empieza con
  «Dinero entrado» invita al mismo error y el saldo de verdad está en la fila
  de abajo.
- La fila se partió en **3 + 2** (lo que entra / lo que sale y el resultado).
  En el teléfono la fila va de a dos, así que el total lleva
  `col-span-2 lg:col-span-1` y ocupa el ancho entero en vez de dejar un hueco.
- ⚠️ Al renombrar hubo que tocar **dos textos que nombraban la tarjeta vieja**
  (el pie de la comparación por canal y un comentario). Un rótulo que se
  renombra deja atrás todo lo que lo citaba, y eso no lo marca ningún test.
- ⚠️ **Para medir estos KPI en el navegador hay que traer el panel al frente**:
  con el pane oculto el `NumberTicker` se congela y los cuatro salen en `$0.00`.
  Ya hizo creer tres veces que había una regresión.

### La paleta de búsqueda estaba descuadrada

`CommandPalette` se centraba con la clase `-translate-x-1/2`, pero es un
`motion.div` y **Framer Motion escribe `transform` INLINE** para animar
`y`/`scale`: la clase quedaba pisada y la tarjeta tenía su borde izquierdo
clavado en el 50 % de la pantalla.

- En escritorio solo se veía corrida; en un teléfono se salía por la derecha.
- El arreglo **no es pasarle la `x` a la animación**: centra un contenedor que
  NO se anima y la animación vive adentro, así ninguna animación futura lo
  vuelve a romper.
- Medido a 390×844 después: `izq 20 · der 370` de 390, centrada y entera.

### Guardar un producto se lleva los tramos de mayoreo

Los tramos viajaban dentro del `input` (se guardaban) pero `priceTiers` —el
campo que la TIENDA usa para cobrar— nacía vacío: el mismo dato había que
escribirlo dos veces y, si te olvidabas, la vitrina cobraba precio de lista
para siempre.

- ⚠️ **No es un cast**: la ficha pide cosas que la calculadora no (desde 2
  unidades, cantidades estrictamente crecientes, máximo 8), y mandar la lista
  cruda **hacía rebotar el guardado entero**. Lo traduce
  `tramosParaLaTienda` (shared), con su test de que lo que devuelve SIEMPRE
  pasa `StoreProductCreateSchema`.
- El precio base sigue siendo el **de lista**: el descuento lo aplica la tienda
  por cantidad. Guardar el precio ya descontado y además los tramos
  descontaría dos veces.
- El modal **dice cuántos tramos se lleva**: un dato que viaja en silencio no
  se revisa.

### Venta de mostrador: formulario de tres campos

Cliente, «¿cómo llegó?» y campaña se **plegaron** en un `<details>`; no se
eliminaron. Sin ellos, el ROI por campaña mediría solo lo que entró por
encargo y una campaña que llena el local parecería no rendir.

### Corregir una venta de mostrador

⚠️ **`PATCH /sales/:id` existía desde siempre y el panel no lo usaba.** Lo que
faltaba era la pantalla, no el backend (buscar solo en `apps/web` hizo pensar
lo contrario durante media hora).

- Es **el mismo modal** que registrar, con la venta cargada: con dos, el día
  que se agregue un campo se agrega en uno y se olvida en el otro, y el que
  quede corto sería justo el de corregir.
- ⚠️ **Corregir NO manda `kind`.** Las 25 ventas `ENCARGO` son el histórico
  semanal del Excel; mandarles `'COUNTER'` las convertiría en mostrador y el
  reparto por canal del Dashboard empezaría a contar como mostrador plata que
  entró por encargos. Tiene test, y su hermano alcanzable (crear SÍ lo manda).
- ⚠️ El lápiz de la tabla necesitó **`aria-label` propio**: el `Tooltip` no le
  da nombre accesible, así que sin él no lo encuentra ni un lector de pantalla
  ni un test. En jsdom la tabla y las tarjetas se dibujan las dos, así que el
  test exige **dos** botones: si una presentación pierde el suyo, se cae.

### Abonar en la moneda en que se cobró

El campo «Monto» pide lo que entregó el cliente —dólares o bolívares— y la app
hace la cuenta. Ver el CLAUDE.md de la API para el contrato y el servidor.

- ⚠️ **El USD no se manda**: lo deriva el servidor. El panel calcula el mismo
  número solo para mostrarlo, con la **misma función pura** del motor
  (`usdDesdeMoneda`) y no con una división escrita a mano — si no, lo que se ve
  y lo que se guarda podrían no coincidir.
- La **tasa se precarga con la vigente y se puede pisar**: es el punto del
  cambio. Antes el servidor le pegaba al abono la tasa vigente al guardar, así
  que un cobro a otra tasa quedaba registrado con una que nunca se usó.
- Cambiar de moneda **repone el campo** (tasa vigente y monto convertido):
  dejar los bolívares al volver a USD cargaría miles de dólares con un toque.
- **Pasarse del saldo avisa en ÁMBAR y deja guardar**: con diferencia cambiaria
  es el caso normal, y es justo lo que el cambio vino a permitir.
- ⚠️ Los dos campos llevan **`aria-label`**: `Field` no asocia su `<label>` con
  el control. Misma carencia del primitivo que ya obligó a ponerlos a mano en
  el diálogo de abonar una compra.
- Tests: `pages/OrderDetail.abono.spec.tsx` (8, el CABLEADO). Por mutación,
  mandar el `amount` junto con la moneda tumba 1 — y en producción sería un 400
  del schema, o sea el abono no se registra, con las funciones puras en verde.

### Compras: el candado blando para anular

Pasados **3 días desde que se CARGÓ**, anular una factura o un abono pide un
segundo sí y cambia el texto de la confirmación.

- ⚠️ **Desde la carga (`createdAt`), no desde la fecha del documento.** En los
  datos reales hay una compra del 05/10 con un abono fechado el 02/11: contando
  por el documento, un abono cargado hoy con fecha vieja **nacería fuera de
  plazo** y el plazo no existiría para él. Por eso `serializar()` expone ahora
  `createdAt` en la factura y en cada abono — ese método arma la respuesta
  CAMPO POR CAMPO, así que lo que no se agregue ahí nunca llega al cliente.
- **Es blando a propósito**: el error que se descubre al cuarto día es un caso
  real, y un candado duro en un negocio de una sola persona significa «hay que
  tocar la base a mano».
- ⚠️ La regla la decide `anulacionNecesitaConfirmacion` de **shared**, la misma
  que aplica el servidor: escrita en el panel, el botón y el backend se
  separarían el día que el plazo cambie. Y el servidor rechaza igual sin la
  marca, así que lo del panel es la explicación, no el candado.
- **Abonar con la factura ya paga NO se bloqueó**: pagar de más es como se
  genera el saldo a favor del proveedor, una función que la app soporta a
  propósito. Ya avisaba (`PAGA_DE_MAS` de `avisoDeAbono`) y se dejó así.

### Las tres cartas del encargo

Columna derecha de `/orders/:id`: **Abonos → ¿De dónde vino? → Qué pasó al
imprimirlo**. La última va al final porque casi no se usa (decisión del dueño).
En el teléfono se apilan en ese mismo orden debajo de «Artículos».

### El presupuesto estimado de campaña salió de la app

Se fue del formulario (que es el mismo para crear y editar), del pie
«de $X presup.» del detalle, de la columna del Excel y del renglón del PDF.
**No entraba en ninguna cuenta**: el ROI siempre usó `invested`, que son los
gastos reales. La columna sigue en la base con lo ya cargado; nadie la lee.

### Dos arreglos del entorno de tests que salieron de esta tanda

- **`scrollIntoView` no existe en jsdom** y Radix lo llama al abrir un
  desplegable: sin el doble (ahora en `test/setup-dom.ts`, al lado del de
  `ResizeObserver`), abrir un `Select` en un test revienta con un error del
  ENTORNO que se lee como un fallo del componente.
- ⚠️ **Para elegir una opción de un `Select` en un test, por ROL y no por
  texto**: el trigger de Radix repite la etiqueta elegida, así que
  `findByText` encuentra dos y el test se cae por ambiguo.


## Compras e insumos: nombre, precio unitario y Bs del abono (2026-11-28, fase 1 del plan `2026-11-28-compras-insumos-abonos`)

- **`nombreDeLinea(l)`** (`features/purchases/api.ts`) es la ÚNICA definición del nombre de una línea
  de factura: material, impresora, **insumo del catálogo (`componentName`)** o ficha nueva. Leía cinco
  veces `materialName ?? printerName ?? nombreNuevo` y ninguna miraba `componentName`: la línea de un
  insumo salía sin nombre. Una línea nueva de otro tipo se suma ahí, no en la pantalla.
- ⚠️ **Precio POR UNIDAD ≠ dinero**: `useMoney().unitMoney` / `formatPrecioUnitario` (`lib/precio-unitario.ts`)
  — hasta 4 decimales bajo $1 (mínimo 2), 2 desde $1. `unitPrice` es Decimal(12,4) y con `money()`
  $0,0986 se veía $0,10. Va en todo precio unitario de Compras; **totales y saldos siguen con `money`**.
  Es del panel a propósito (ningún otro repo lo necesita), no está en `shared`.
- ⚠️ **Bs de un abono = `amountForeign`, JAMÁS USD × tasa** (`lib/linea-de-moneda.ts` +
  `components/LineaDeMoneda.tsx`, usados en `Purchases` y `OrderDetail`): `Bs 14.116,32 a 1.432`, con el
  nombre de la tasa en el `title`. El USD se recorta a 4 decimales: 9,86 × 1.432 = 14.119,52, no los
  14.116,32 entregados. Sin `amountForeign` (USD o abono viejo) **no hay línea**. Los `Decimal` de
  Encargos llegan como texto; la función acepta los dos.
  ⚠️ **El ENVÍO pagado en Bs usa la MISMA pieza** (`LineaDeEnvio`, 2026-11-28): decía «VES 5.142 a 857» al lado de abonos que decían «Bs 4,93 a 857». Test en `Purchases.envio.spec.tsx`.
- Tests nuevos: `lib/precio-unitario.spec.ts`, `lib/linea-de-moneda.spec.ts` (puros) y los de cableado
  `pages/Purchases.insumos.spec.tsx`, `Purchases.abono-en-bs.spec.tsx`, `OrderDetail.abono-en-bs.spec.tsx`.
  ⚠️ Un spec de `Purchases` que abra «Deshacer recepción» necesita `ConfirmProvider` por fuera. Y un
  `getByText(/\$0\.25/)` hay que escribirlo con `Edit`: pasarlo por un script de shell se come la barra.
- ⚠️ Esta máquina tarda ~255 s la suite completa (antes 148) y de vez en cuando aparece
  «Timeout terminating forks worker»: el test se reintenta y pasa; no es un fallo.

## Compras: descuento por línea y envío de la factura (2026-11-28, fase 3, shared 0.104.0 y 0.105.0)

Las reglas y la plata viven en la API (ver `calc3d-api/CLAUDE.md`, «Descuento por línea y envío en las facturas de compra»); acá solo se carga y se dibuja.

- **Descuento** (Nueva factura): el precio de la línea se llama ahora **«Precio de lista por unidad (USD)»** y al lado van «Descuento en» ($ / %) y «Descuento por unidad». Debajo, «Neto: $20,00 por unidad» con `precioNetoConDescuento` de shared; el total en vivo usa el neto.
  - ⚠️ **Con descuento viaja `listPrice` + `discountType` + `discountValue`, SIN `unitPrice`**: el neto lo calcula el servidor (y uno mandado se ignoraría igual).
  - ⚠️ **Las reglas no se copian**: `problemaDeDescuento` le pregunta a `PurchaseInvoiceLineSchema` con una línea mínima y muestra su mensaje (% > 100, descuento mayor que la lista). Guardar se apaga con eso.
  - La tarjeta dice `1 × $20.00 (lista $25.00 − $5.00)` o `(lista $25.00 − 20 %)`. No hay pantalla de «corregir factura»: el plan pedía «Nueva factura y edición» y la edición no existe en el panel.
- **Envío / otros cargos** (`features/purchases/CampoDeEnvio.tsx`): monto + «Moneda del envío» (USD o una tasa con nombre). En otra moneda viaja **lo pagado y el nombre de la tasa** (`envioADto`), nunca un USD; el USD que se ve es una estimación (`estimarUsd`). El total en vivo lo suma y dice «Incluye $X de envío».
  - **Al cargar** va en el `POST`; **después** tiene su propia puerta: «Agregar envío» / «Cambiar envío» en la tarjeta (`EditarEnvio` → `useSetExtraCharges` → `PUT /purchase-invoices/:id/extra-charges`).
  - ⚠️ **Con algo recibido el botón se apaga con `MENSAJE_ENVIO_CON_ALGO_RECIBIDO`** (shared), el mismo texto del 409 del servidor: el envío ya está repartido en lo que entró y un cargo nuevo va como gasto aparte.
  - ⚠️ **Las recepciones traen el envío ADENTRO de su precio** (es el costo de lo que entró). `preciosRealesDeLaLinea` resta `cargoPorUnidad` antes de comparar con lo pedido; sin eso, toda entrega de una factura con envío salía como «te cobraron otro precio».
  - El diálogo de Recibir dice «Encima va $0,60 por unidad del envío» y el monto de la compra con envío.
- Tests: `pages/Purchases.descuento.spec.tsx` (8) y `pages/Purchases.envio.spec.tsx` (7). Mutaciones: mandar el neto en vez de la lista **1**, no dibujar el descuento en la tarjeta **2**, el total sin el neto **1**, dejar guardar con el descuento inválido **2**; no restar el envío al comparar precios **1**, el botón del envío habilitado con algo recibido **1**, mandar el USD junto al par en Bs **1**, no mandar el envío al cargar **2**, Recibir sin la parte del envío **1**.
- **Arreglos tras la revisión (2026-11-28, shared 0.106.0)**: `preciosRealesDeLaLinea` compara con **tolerancia** (`TOLERANCIA_DEL_ENVIO` = 0,0005) y no con `===`: `cargoPorUnidad` viaja redondeado a 4 decimales y el precio de la entrega no, así que 3 a $7 con $10 de envío daba 7,0001 y un falso «te cobraron otro precio». ⚠️ Un precio de verdad distinto puede mostrarse con ese mismo centésimo de centavo corrido (7,5001). Y **cambiar la moneda del envío vacía el monto** (`CampoDeEnvio`): 500 Bs no pasan a ser $500. Mutaciones: comparar sin tolerancia **1**, conservar el monto al cambiar de moneda **1**.

## Compras: pestañas Por pagar · Pagadas · Anuladas (2026-11-28)

- `pages/Purchases.tsx` separa las facturas en **tres pestañas** con su conteo: **Por pagar** (`saldo > 0`), **Pagadas** (`saldo ≤ 0`, incluidas las pagadas de más) y **Anuladas** (`voidedAt`, manda sobre todo lo demás). Las tarjetas de resumen de arriba NO cambian: siguen sumando todas las facturas.
- ⚠️ **La clasificación usa lo que la factura ya trae del servidor** (`saldo`, `porRecibir`, `voidedAt`): `clasificarFacturas` en `features/purchases/pestanas.ts`. No vuelve a sumar abonos —una segunda cuenta del saldo es la forma segura de que la pestaña y la tarjeta digan distinto—.
- ⚠️ **Pagada pero sin llegar completa (`porRecibir > 0`) va en Pagadas, PRIMERO**, y la pestaña lo avisa: «Pagadas 2 · 1 sin llegar» (en el teléfono el aviso baja a su renglón).
- **La pestaña vive en la URL**: `?vista=pagadas` / `?vista=anuladas`; Por pagar es el default y **no ensucia la URL** (se borra el parámetro). `vistaDesdeParam` manda cualquier valor desconocido a Por pagar. ⚠️ El `navigate` que limpia la propuesta de «Armar pedido» ahora conserva la búsqueda (`{ pathname, search }`): antes te habría sacado de la pestaña.
- **No había componente de pestañas ARIA** (las de Encargos son `NavLink`, porque cada vista es una ruta): `features/purchases/PestanasDeFacturas.tsx` es el patrón WAI-ARIA a mano (tablist/tab/tabpanel, tabindex itinerante, ←/→/Inicio/Fin con activación automática, foco visible), con el lenguaje visual de `OrdersShell`. No se sumó `@radix-ui/react-tabs` por un solo uso; si aparece un segundo, conviene moverlo a `components/`.
- ⚠️ **Un spec de `Purchases` que use una factura pagada o anulada tiene que montar con `initialEntries={['/compras?vista=pagadas']}`**: la pantalla abre en Por pagar y la tarjeta no se dibuja. Así se arreglaron `Purchases.abonar.spec.tsx` (FAC-0003) y `Purchases.abono-en-bs.spec.tsx`.
- A 390 px, en fila con `shrink-0`, «Anuladas» quedaba cortada (406 px en 356): en el teléfono las tres reparten el ancho (`flex-1`), desde `sm` cada una mide lo suyo.
- Tests: `features/purchases/pestanas.spec.ts` (9) y `pages/Purchases.pestanas.spec.tsx` (10). Mutaciones (todas compilan): anuladas como pagadas **4**, sin el orden de sin-llegar **3**, sin el aviso **1**, el panel sin filtrar **3**, abrir en Pagadas **7**, no escribir la URL **4**, la flecha derecha rota **1**.

## Encargos desde productos: opciones y precio por tramo (2026-11-28, shared 0.107.0)

- «+ Desde productos…» (`AgregarDesdeProductos`, en `features/orders/ElegirProducto.tsx`) abre un **diálogo propio** con un `Select` por grupo de opciones (recargo y plazo en la etiqueta), la cantidad y la personalización (tope 500, el del contrato). Entrega una línea `SUGERIDO` con `productId`, `options` (en el orden de los grupos de la ficha) y `customNote`, **sin la clave `unitCost`** (ausente = el servidor la congela).
- `OrderLinesEditor` con `productos` (y `costos` = `recost.costNow` por ficha) muestra debajo de cada línea de producto `descripcionDeLinea`, «tramo de 50 · USD 1,45» o la insignia «precio especial» + «Usar el sugerido», los días de producción, «Opciones» (reabre el diálogo; conserva `unitCost`) y los avisos: bajo el costo en **rojo**, bajo `productAlertMinMarginPct` en **píldora ámbar** (margen con `useUsdt().margen`; sin tasas dice «nominal»), opción obligatoria sin elegir, `minQty` del producto, producto que ya no existe. Ninguno bloquea.
- ⚠️ **El editor NO recalcula**: solo pone `priceMode` (precio escrito ≠ sugerido → `ESPECIAL`). El formulario recalcula con `recalcularPrecios(lineas, productos, alcance)` (`features/orders/producto-para-encargo.ts`, envoltorio de `aplicarPrecios` que conserva el objeto de la línea). «Nuevo encargo» usa `'todos'`; la edición debe pasar los productos tocados.
- ⚠️ **No pasar `productos=[]` mientras la consulta carga**: cada línea de producto diría «ya no existe». Pasar `undefined`.
- La fecha de entrega vacía se propone como hoy + el mayor plazo (`plazoDelEncargo`, `hoyMasDias` en zona LOCAL); se sigue ajustando mientras la puso la propuesta y se congela en cuanto el dueño la escribe.
- Tests: `pages/Orders.desde-productos.spec.tsx` (7, caso #60). Mutaciones (compilan): el `onChange` del editor sin recalcular tumba **1**; escribir un precio sin marcar `ESPECIAL` tumba **2**.

### Editar artículos de un encargo ya creado (2026-11-28, spec §6.2.1)

- `EditLinesModal` (`pages/OrderDetail.tsx`) usa el mismo editor con «+ Desde productos…» y recalcula con `recalcularEdicion` (`features/orders/editar-lineas.ts`): **solo los productos TOCADOS** (`productosTocados` contra lo guardado). Cambiar la descripción, la fecha (va aparte, en el encabezado) u otro producto no mueve precios.
- ⚠️ **Ir y volver (25 → 75 → 25) devuelve el precio GUARDADO** a las líneas SUGERIDO que ya existían: si no, se quedaban con el tramo intermedio y `cambiosDeFicha` no avisaba (la ficha no cambió). Solo en la transición tocado → no tocado, para no pisar un precio escrito a mano.
- **Cómo se sabe «cómo estaba esta línea»**: las líneas no tienen id, así que cada línea guardada lleva su original bajo una clave `Symbol` (`marcarOriginales`). Sobrevive a `{ ...l, ...cambio }` y a `filter`; una agregada no la tiene (= `undefined` para `cambiosDeFicha`). `JSON.stringify` ignora los `Symbol`, pero igual se quita con `sinMarca` antes del `PATCH`.
- Al guardar, si `cambiosDeFicha` no está vacío sale `AvisoFichaCambiada` (antes → después por línea): «Aplicar precios de hoy» guarda lo recalculado; «Mantener el precio del encargo» vuelve esas líneas a su precio anterior como `ESPECIAL`. Vacío → se guarda directo.
- ⚠️ **El `unitCost` viaja INTACTO** en toda línea existente: el servidor no revalida una línea igual y conserva el costo que le llega; sin la clave lo perdería.
- Una línea de producto **sin `priceMode`** (encargo viejo) se muestra como especial y escribirle un precio la vuelve `ESPECIAL` aunque coincida con el sugerido. «Opciones» sale también en una ficha `custom` sin grupos (para corregir la nota). En «Agregar», cantidad < 1 apaga el botón.
- Tests: `pages/OrderDetail.editar-productos.spec.tsx` (15). Mutaciones (compilan): recalcular con `'todos'` tumba 1; no llamar a `cambiosDeFicha` tumba 2; sin la vuelta al guardado tumba 1.

## Entorno
- Windows / PowerShell: usar su sintaxis (`$env:VAR` no `$VAR`, `$null` no
  `/dev/null`, backtick para continuar línea). Rutas con backslash de Windows.
- pnpm vía `npm install -g pnpm`.
- `.env` reales NO se versionan ni se editan; usar los `.env.example`.

## Seguridad y secretos
- NUNCA modificar archivos `.env` (ni `.env.*`) salvo que se pida explícitamente
  en ese mismo mensaje. Leerlos para entender qué variables existen está bien.
- Nunca exponer valores reales de secretos/credenciales en código, logs ni docs.

## Git
- No hacer commit ni push salvo que se pida.
- No usar flags interactivos (`-i`) ni `--no-verify`.
- Cuando sí se pida commit, usar mensajes limpios y consistentes.

## Lo del 2026-11-08 en la tienda del panel

- **La insignia «Nuevo» ya no se escribe.** Es automática (sale de `publishedAt`, 15 días
  desde que se publica). El campo Insignia la **rechaza** —en el contrato y antes de
  mandar— y su ayuda lo explica. Queda para «Más vendido», «Edición limitada» y demás.
- **Las tarjetas del catálogo son parejas y la foto es CUADRADA** (1254×1254, el formato
  que fijó el dueño). ⚠️ Los tres síntomas que reportó —tarjetas desparejas, controles de
  orden cayendo FUERA de la tarjeta— eran **una sola causa**: el `Link` no llevaba
  `h-full`, así que la tarjeta medía su contenido mientras el contenedor se estiraba al
  alto de la fila. ⚠️ Es el formato del PANEL; la tienda sigue en 4/3 a propósito.
- **Cuánto entra en USDT** (`features/settings/useUsdt.ts`): los precios de la tienda
  están en dólares BCV y en USDT entra menos. Se ve en la tarjeta y como ayuda del campo
  Precio. ⚠️ La tasa BCV se resuelve por su ETIQUETA (`RATE_LABELS.BCV_USD`) porque no
  existe una configuración que diga «los precios están en BCV»: es una convención. Si la
  renombran, el renglón deja de dibujarse — mejor callar que sacar el número de otra tasa.
- **Los tres tipos de banner** se cargan desde la misma pantalla, con un selector de Tipo.
  El de TEXTO esconde la imagen (el contrato la prohíbe) y el de CATEGORIA pide dónde se
  muestra, que **no es lo mismo** que el destino del enlace.
- ⚠️ **Al escribir tests de esa pantalla**: el `Select` de la casa es Radix, no un
  `<select>`. `fireEvent.change` sobre el trigger **no dispara nada** y el test pasa con
  el código roto. Se abre con `Enter` y se clickea la opción (helper `elegirEnSelect` en
  `StoreBanners.spec.tsx`).
- ⚠️ **Un hook después de un `return` temprano rompe la pantalla.** Pasó al cablear el
  USDT en `StoreProductDetail`: quedó debajo de `if (isLoading || !product) return
  <PageSkeleton />` y React tiró «Rendered more hooks than during the previous render»,
  con 6 tests en rojo. Los hooks van ARRIBA de ese return.

#### Unir fichas duplicadas (2026-11-13, shared 0.89.0)

`UnirFichaDialog` (`features/filament/`) se abre desde `FichaDialog` («Unir con otra ficha…», también con historial) y desde la tabla de Insumos. Elegir destino pide la vista previa al servidor y la dibuja ENTERA (`filasDeLaUnion`, una sola lista de filas): compras, líneas de factura, conteos (y cuáles se suman), costeos de la tienda que cambian de nombre, el precio que queda y que unir NO se puede deshacer. El botón solo se habilita con la vista cargada. Filamentos: solo se ofrecen fichas del mismo peso de rollo. Tests: `UnirFicha.spec.tsx`.

⚠️ **Insumos: el diálogo dice también el precio del PAQUETE que queda** (2026-11-28, shared 0.103.0). `UnionVista.paquete` (`{ unidades, antes, despues }`, `null` en filamento) se dibuja como «El paquete de 100 de «Argolla llavero» queda en $9,84 (hoy $9,86).», solo si el precio se recalcula (`deLaUltimaCompra`). Existe porque la API leía la cantidad de una compra de Registrar compra como unidades cuando son **paquetes**, y el paquete de 100 quedaba en **$984**: un costo por unidad de cuatro decimales no deja ver ese error, el precio del paquete sí. La regla de la cantidad según el origen vive en la API/`shared` (ver `calc3d-api/CLAUDE.md`, «La cantidad de una compra de insumo»). Tests: 4 nuevos en `UnirFicha.spec.tsx` (3 de `filasDeLaUnion` + 1 de cableado del diálogo). Mutaciones: no dibujar el paquete **2**, dibujarlo aunque no se recalcule **1**.

#### Tres estados de ficha en el panel (2026-11-13, fase h, shared 0.90.0)

El filtro «Estado» de Stock del mes tiene **cuatro** opciones (todas / Activas / Descontinuadas / Solo pedido especial) y la insignia de cada ficha dice el estado correcto («descontinuado» o «solo pedido especial»). Medido en el navegador con una ficha de prueba: el filtro «Solo pedido especial» mostró exactamente 1 ficha, y al descontinuarla desde ahí salió de ese filtro.

- **Qué botones ofrece `FichaDialog` sale de `accionesDeEstado(estado)`** (shared), no de un `if`: ACTIVE → «Solo pedido especial» y «Descontinuar»; SOLO → «Reactivar» y «Descontinuar» (un paso, sin reactivar primero —eso la devolvía al calculador y a la reposición—); DISCONTINUED → «Reactivar». Cada acción abre su confirmación con el `efecto` en palabras. Verificado: SOLO→DISCONTINUED manda `DISCONTINUED` directo; la confirmación dice «se reactiva sola al registrar una compra con rollos», y es cierto (comprar una descontinuada la dejó ACTIVE y le movió el precio).
- ⚠️ **Nadie compara `estado` contra texto**: se usan `entraEnReposicion` / `entraEnConteo` / `entraEnCalculadora` / `ofreceDescontinuar` de shared. El inventario `src/lib/estado-de-ficha.inventario.spec.ts` cae si alguien escribe `=== 'DISCONTINUED'` en un archivo de producción. (`entraEnCompras` se planeó y se borró: compras ofrece las tres fichas a propósito; volver a comprar es lo que reactiva.)
- **Descontinuar varias**: casilla por ficha («Seleccionar …») + «Descontinuar seleccionadas», y «Descontinuar toda la marca X» cuando hay una marca filtrada. **Las dos confirmaciones ENUMERAN las fichas** («Se van a descontinuar: ZZ Tres (ZZTest), ZZ Uno (ZZTest)»): medido que la selección de 2 cambió exactamente esas 2 y no tocó la tercera. «Toda la marca» ignora los demás filtros pero **lo dice** (solo cuando hay alguna oculta) y solo lista las que están en circulación. La selección se limpia al cambiar cualquier filtro, o se descontinuaría a ciegas lo que ya no se ve.
- ⚠️ **Un aviso tiene que contar lo que se VE** (arreglado el 13/11): «Se ven también las N fichas descontinuadas…» contaba las de TODAS las marcas con una marca filtrada (decía 3 con 1 en pantalla; el mismo defecto que «Total del periodo» sobre una lista filtrada en Gastos). Ahora, con ellas mostradas, cuenta `filasVisibles`; escondidas, cuenta todas (ninguna se ve); y si ninguna coincide con los filtros lo dice en vez de contar 0. Y el plural NO se escribe a mano («ficha(s)»): `lib/plural.ts`. Pendiente de la misma familia, de otra fase: los avisos de «agotadas» de `StockTab` conservan «ficha(s)».
- **Unir**: la vista previa del diálogo dijo «2 compras pasan…», «queda en $15.00 (hoy $25.00)», y lo que pasó después coincidió (compras 57 → 57, rollos 79 → 79, $1554,9082 → $1554,9082; el destino quedó con 3 compras y el mismo costo por rollo en cada una).
- **Borrar con historial**: la ficha con historial NO ofrece «Eliminar» (el diálogo dice «Usa «Descontinuar» o «Unir con otra ficha…»»); el rechazo con salida llega por el 409 de la API y, en **Insumos** (`pages/Catalog.tsx`), como toast.

⚠️ **El rechazo de borrar un insumo con historial NO va en un toast: va en un cartel que no se va por tiempo** (`pages/Catalog.tsx`, `role="alert"`, `destructive`, con X). Medido a 375 px (DOM): el aviso tiene título + 46 palabras (50), mide 343 × 174 px en 812 de alto (entra sin cortarse) y el toast de 15 s desaparecía a los ~15,2 s; leerlo toma 12,5-15 s (200-240 palabras/min) y en el celular no hay hover que lo pause (en escritorio con el mouse encima siguió 28 s). Es el caso del `CLAUDE.md` global: «un aviso que no se puede perder va en un cartel». El cartel se cierra con la X o al hacer otra cosa (borrar de nuevo, editar, unir). Tests (`Catalog.borrar.spec.tsx`): aparece con el mensaje del servidor, no pasa por el toast, sigue pasado un minuto con relojes falsos instalados ANTES de rechazar (con el reloj real el test no vería un `setTimeout` nuevo), y se va con la X y con otra acción. Mutaciones: que se cierre solo tumba 1; que vuelva al toast, 4; sin `role="alert"`, 4. ⚠️ `notify.error` conserva la opción `duration`: **`FichaDialog` la sigue usando** (rechazo de borrar una ficha de filamento, 41 palabras; la UI no ofrece «Eliminar» con historial, así que ese camino solo se alcanza por una carrera). Si algún día se mide que ese también se pierde, pasa al mismo cartel y entonces `duration` se borra.


## El panel no rehace el resultado: su barrido y los verdes falsos (2026-11-16, fase «filamento como inventario», tarea 10)

El resultado del negocio lo calcula el **servidor** (`useResultadoDeOperacion`, `resultado.utilidad`; el filamento resta cuando se **consume**, ver el `CLAUDE.md` de `calc3d-api`). Si una pantalla vuelve a restar `ingresos − gastosOperativos` con las filas de Gastos, cuenta el filamento el día que se compró y la misma pantalla dice dos ganancias distintas: compila y ningún test de función pura lo nota (ya pasó en el Dashboard).

- **Barrido: `src/lib/gasto-operativo.inventario.spec.ts`**, gemelo del de la API. Lee los fuentes y se pone rojo nombrando archivo:línea ante `ingresos - gastos`, `gastos - inversion` o `!r.isInvestment`.
- ⚠️ **NO veía `ventas - gastos`, y «ventas» es EL nombre que usa el código** (2026-11-16). Medido el 15/11: insertar `const utilidadDeLaPantalla = ventas - gastosOperativos;` en `Dashboard.tsx`, justo debajo de la exención y con las dos variables ya en ese ámbito, dejaba el barrido en **VERDE 26/26** — porque `vendid` no matchea «ventas». Se agregó la raíz **`venta`** y cuatro formas más: `ingresos - x - gastos`, `ventas + abonos - gastos`, `ingresos - (gastos + 1)` y la resta con **decimal.js** (`.minus()`), que es su propio patrón. Probado inyectando el caso medido: lo pone rojo con archivo:línea.
- ⚠️ **Y el FIXTURE esquivaba el caso**: la línea era `'const neto = ventas + abonos - gastos;'.replace('ventas + abonos', 'ingresos')`, o sea cambiaba «ventas» por «ingresos» **antes de medir**. Un fixture que evita justo el caso que la guarda cubre es uno de los verdes falsos de esta fase. Hoy entra tal cual.
- ⚠️ **`uso` es OBLIGATORIO en toda exención y hay un test que lo exige**: dos de las tres no lo tenían, o sea que perdonaban el **archivo entero** para ese patrón — incluido un hallazgo que naciera mañana al lado del que se quiso perdonar. Mutación: sacarle el `uso` a una exención tumba 1.
- ⚠️ **CUATRO evasiones más, cerradas el 16/11**, inyectadas en `Dashboard.tsx` compilando y con el barrido en verde: **`.sub()`** (alias EXACTO de `.minus()` en decimal.js — cubrir uno y no el otro es no cubrir nada), **`ventas - comprado`** e **`ingresos - compras`** (el mismo argumento con el que entró `venta`, aplicado al otro operando), **`isInvestment !== true`** y **`neto -= gastos`**, que es su propio patrón porque la raíz no está a la izquierda del `-`. Cada una lo pone rojo con archivo:línea.
- ⚠️ **El `-` EXIGE UN ESPACIO ANTES, y no es cosmética**: al agregar `compra` al operando derecho, el guion de un **kebab-case** entraba como resta (medido en la API: el import `'../common/factura-de-la-compra'` se denunciaba como `factura - compra`). El repo formatea con prettier, así que una resta real siempre lleva sus espacios; una escrita `ingresos-gastos` no se ve y **queda declarado en la cabecera**.
- ⚠️ **La cabecera declaraba un límite que su propio código contradecía**: decía que no ve una resta «con `Decimal`/`minus`» cuando la misma ronda acababa de agregar ese patrón. Una cabecera así es peor que no declarar nada: manda a no buscar donde SÍ hay red, y deja creer que no hay red donde sí la prometió. Corregida.
- ⚠️ **El `uso` mira SOLO lo que queda de SU línea** (antes, 300 caracteres). Acá mordía de verdad: la única exención con `uso` (`gastos - inversion`) **no es de una lectura**, así que un hallazgo escrito ARRIBA del perdonado heredó su permiso por alcanzar a leer el código del vecino. Tiene su test, y volver a los 300 caracteres lo tumba. Las únicas exenciones son **por uso y con su razón escrita**: el desglose de lo GASTADO del Dashboard (`gastosOperativos = gastos - inversion` y sus filtros, que alimentan el KPI «Gastos», no el resultado) y la casilla «Solo inversión» de `expenses-view.ts`. Cada exención tiene que seguir usándose (si no, el test falla). Caja no aplica la regla y no hace esta resta: no necesita exención.
- ⚠️ **Probado rompiéndolo**: volver a poner `const utilidad = ingresos - gastosOperativos` en `Dashboard.tsx` lo pone en rojo (`pages\Dashboard.tsx:188 [resta ingresos - gastos]`), y una pantalla nueva con `ingresos - gastos` también. Un test comprueba además que el barrido VE los usos que ya existen: una regex mal escapada pasaría en verde sin mirar nada (cicatriz de la fase h).
- Si salta y la cuenta es «lo gastado» y no el resultado, agregá la exención con su razón; si es el resultado, **mostralo desde el servidor, no lo rehagas**.

### Verdes falsos que aplican al panel (todos dieron «0 tumbados» y parecían un hallazgo)
**Regla: si una mutación da 0, sospechá primero de la mutación y del fixture, y recién después concluí que falta un test.**
1. **`sed` con continuaciones de línea** en un `.tsx`: el `//` se come el bloque y la mutación queda **comentada**. Insertar con `node`/`python` y **leer el archivo después**.
2. **Un diálogo modal de Radix** esconde el resto de la página del árbol de accesibilidad: `queryByRole` devuelve `null` aunque el elemento siga montado. Va con `{ hidden: true }`.
3. **`useMemo` cuyo argumento se cambia sin tocar sus dependencias**: el memo viejo se sigue usando.
4. **Un fixture al que le falta el caso** que la guarda cubre.
5. **Mutar `shared` sin recompilar**: los specs importan del `dist` viejo (ver arriba, «shared»).
6. **Un fixture SIMÉTRICO** («1 pesado y 1 sin pesar»): invertir los dos contadores no cambia nada. Los fixtures van asimétricos.

7. **Una guarda que el CONTRATO no puede alcanzar.** Borrar el `!r.presente` de `consumoPorMes` (shared) tumba 0, y no es un test que falte: su único productor nunca emite una casilla vacía marcada como pesada. Antes de concluir «falta un test», preguntate si el estado que la guarda cubre **existe**.
8. **Un test que compara solo la SUMA y no la atribución por mes.** Medido: con el defecto del 15/11 puesto, el Σ de consumos del escenario da **el mismo número** y lo que cambia es en qué mes cae más unos ajustes inventados. Los números van clavados **mes a mes**.
Restaurar mutaciones con copia `cp`, **nunca** `git checkout --`.

### Lo que el segundo repaso arregló en el panel (2026-11-16)
- ⚠️ **El KPI «Gastos» y el «Resultado de la operación» estaban pegados con definiciones distintas**: «Gastos» es lo PAGADO (el filamento el día que se compró) y el resultado resta el filamento cuando se CONSUME; con los datos del 16/11 la resta que el pie nombraba daba $49,03 y la tarjeta de al lado decía $505,50. Ahora el pie del resultado lo dice. El barrido sigue eximiendo `gastosOperativos = gastos - inversion` del Dashboard, ahora con esa razón.
- ⚠️ **Y LA BRECHA EXISTE EN LAS DOS DIRECCIONES** (2026-11-16). El pie se dibujaba solo con `filamentoEnEstante > 0`: con el estante **NEGATIVO** —un rango con más consumo que compras, o sea un mes cerrado del pasado en el que se imprimió lo comprado antes— **desaparecía**, y la brecha seguía existiendo **al revés**: el servidor resta MÁS que «Gastos» y el resultado queda por debajo de lo que las dos tarjetas dejan calcular, sin que nada lo explique. El signo negativo no tenía un solo test.
  - El texto lo decide **`textoDeLaBrecha`** (`features/finance/brecha-de-gastos.ts`, pura, 7 tests) y el Dashboard solo lo dibuja. Tres casos: positivo («sigue en el estante»), negativo («el resultado resta $X MÁS que «Gastos»») y **rango PARCIAL**.
  - ⚠️ **En un rango parcial el texto NO puede afirmar «sigue en el estante»**: ahí X son **todas** las compras del tramo porque no hay consumo deducible, no porque el material esté sin usar — pudo haberse impreso entero. Dice «que todavía no se puede descontar», que es lo cierto, y la nota de `mesesSinContar` lo repite dos renglones abajo sin contradecirlo.
  - **Desde el 2026-12-14 ese caso va partido en dos** (shared 0.116.0): «$214.00 comprados en diciembre (todavía sin conteo) + $272.91 comprados hasta noviembre que no se han consumido». ⚠️ No decir «quedaron en el estante»: el inventario al cierre suma además el ajuste por medición ($349.08 en producción). El texto viejo («de ese tramo no hay conteo cerrado») afirmaba eso de los $486.91 enteros. Un mes ya contado que entra a medias en el rango dice «el conteo es del mes entero».
  - ⚠️ **Se decide con la LISTA `mesesSinContar`, no con el bool `tramosSueltos`**: la misma regla que `NotasDelResultado` (decidir con un dato y redactar con otro ya dejó salir una nota con un hueco). Tiene test.
  - ⚠️ **Lo que el texto NO cubre, sabido**: con un mes de consumo negativo (conteo mal tipeado) X puede ser mayor que lo comprado en el rango. Eso ya lo grita la alerta roja de `NotasDelResultado` («el resultado queda inflado»); un segundo cartel sobre la misma plata entrena a no leer ninguno.
  - Tests: `brecha-de-gastos.spec.ts` (7) + 2 de pantalla en `Dashboard.resultado.spec.tsx`. Por mutación, volver a `estante <= 0` tumba 3 y afirmar «sigue en el estante» en un rango parcial tumba 2.
- ⚠️ **La nota del ajuste por medición respeta su SIGNO** (`NotasDelResultado`): positivo = «un rollo que recién se pesó». Antes el `Math.abs` afirmaba «recién se pesó» también para el caso opuesto. Mutación: forzar la rama positiva tumba 1.
- ⚠️ **Y LA REDACCIÓN DEL SIGNO NEGATIVO AFIRMABA LO QUE YA NO PASA, con un test clavándola** (2026-11-16). Decía «rollos que estaban pesados y ya no (se terminaron o quedaron sin pesar)», y con el motor del crédito (shared 0.101.0) la causa **más frecuente** es que el rollo **siga pesado y siga ahí**: solo pesa menos, o migró de «en uso» a «por acabarse». O sea que la afirmación equivocada tenía **red roja** — el peor lugar donde ponerla. Hoy dice que es «valor que ya se había contado como consumo y que los rollos recién gastaron (pesan menos, pasaron a «por acabarse», se terminaron o quedaron sin pesar)». Mutación: volver a la frase vieja tumba 1.
- El barrido del panel reconoce operandos con prefijo y sinónimos (`totalCobrado - totalGastado`, `cobrado - egresos`) y declara arriba, en su cabecera, lo que NO ve.

## Dashboard: un canal, una regla, y cuál es «la última» conciliación (2026-12-14)
- ⚠️ **Todo lo que compare mostrador con encargos sale de `repartoPorCanal`** (shared): tarjetas, dona y las barras de «Ingresos por mes» (`features/finance/ingresos-por-mes.ts`). Las 25 ventas `ENCARGO` son totales semanales del Excel y van a **encargos**. Sumar `sales` a mano las metía en mostrador: con «Todo», $2,174.35 en vez de $851.35. El error era del primer commit del repo, no una regresión.
- ⚠️ **«La última conciliación» es la CONFIRMADA más reciente, dé lo que dé** (`features/cash/ultima-conciliacion.ts`, la usan Caja y el Dashboard). Un `find(CONFIRMED && SHORT)` devuelve el último FALTANTE, que puede ser de hace meses. Orden del pie: faltante → «te toca conciliar» (según `Settings.reconciliationFrequency`) → cuadró / dio de más. `hoy` entra como parámetro.
- Recharts no dibuja en jsdom: lo que alimenta un gráfico se prueba como función pura.
- Regresión: `Dashboard.canales.spec.tsx`, `Dashboard.conciliacion.spec.tsx`, `Dashboard.gastos.spec.tsx`, `Dashboard.resultado.spec.tsx` y los specs puros. Mutaciones: mostrador con el total **2**, encargos solo con abonos **1**, barras sin separar **1**, buscar solo faltantes **10**, contar anuladas **4**, no pasar la frecuencia **1**, no restar lo sin contar **4**.
