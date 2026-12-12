import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  Coins,
  ChevronRight,
  HelpCircle,
  Lock,
  LockOpen,
  PackageCheck,
  ShoppingCart,
} from 'lucide-react';
import {
  BUSINESS_TIME_ZONE,
  ETIQUETA_DE_ESTADO,
  entraEnConteo,
  entraEnReposicion,
  monthKey,
  monthStart,
  previousMonth,
  stockTotal,
  suggestRestockLines,
  type PronosticoDeColor,
  type RestockGroup,
  type StockCountRow,
  type TipoDeCarrete,
  type ValorDelInventario,
  type SuggestedPurchaseLine,
} from '@calc3d/shared';
import { SiPuede, usePuede } from '@/auth/permisos';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  CardContent,
  FilterBar,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { useConfirm } from '@/components/overlays';
import { useMoney } from '@/features/settings/useSettings';
import { notify } from '@/components/toast';
import { apiErrorMessage } from '@/lib/api';
import { plural } from '@/lib/plural';
import { currentMonthKey } from '@/lib/today';
import { usePersistentState } from '@/lib/usePersistentState';
import { cn, uniqueSorted } from '@/lib/utils';
import {
  useCloseStockMonth,
  useFilamentMonthStatus,
  useFilamentStock,
  useFilamentSummary,
  useReopenStockMonth,
  useSetMaterialStatusBatch,
  useTiposDeCarrete,
} from '@/features/filament/api';
import {
  contarSinPesar,
  sembrarPesos,
  type Casilla,
  type PesoEscrito,
  type PesosEscritos,
} from '@/features/filament/peso';
import { FichaDialog } from '@/features/filament/FichaDialog';
import {
  CERO,
  armarCierre,
  borrarBorrador,
  claveDeBorrador,
  guardarBorrador,
  leerBorrador,
  partesDe,
  type Partes,
} from '@/features/filament/borrador';
import { Contador } from '@/features/filament/Contador';
import { Muestra } from '@/features/filament/Muestra';
import { PesoDelRollo } from '@/features/filament/PesoDelRollo';
import { SugerirDescontinuar } from '@/features/filament/SugerirDescontinuar';

// Arreglo estable: si `data` viene undefined (cargando o con error), el default
// `= []` del destructuring crearía un arreglo NUEVO en cada render y el efecto
// de más abajo (que depende de `filas`) entraría en bucle de renders.
const SIN_FILAS: StockCountRow[] = [];
// Idem para los tipos de carrete: un `[]` nuevo por render rompería los `useMemo`.
const SIN_CARRETES: TipoDeCarrete[] = [];

/**
 * STOCK AL CIERRE DE MES — la hoja "Stock mensual" del Excel.
 *
 * El conteo es un ACTO DE CIERRE (decisión del dueño, 2026-09-13): el último día
 * del mes (o después) se llenan las casillas y se toca "Guardar y cerrar". Hasta
 * entonces lo escrito vive en un borrador del navegador; después el mes queda de
 * solo lectura y se corrige reabriéndolo. El bloqueo REAL está en el servidor.
 *
 * Casillas vacías = no hay, como en el Excel: al cerrar, lo que no se marcó es 0.
 * Las filas se agrupan por color, con una fila por marca.
 */
export function StockTab() {
  const [month, setMonth] = usePersistentState('filament:stock:month', currentMonthKey());

  /**
   * `?mes=2026-09` abre ESE mes (lo usa el aviso del Dashboard que recuerda
   * contar). Sin esto, el aviso de "falta contar septiembre" caía en el mes EN
   * CURSO —que todavía no se puede cerrar— y había que volver con la flecha:
   * fricción justo en la acción que el aviso viene a pedir.
   *
   * ⚠️ El mes se **valida** antes de usarlo: un `?mes=cualquiera` haría que la
   * API responda 400 y la pantalla se abriría en un error. Y el efecto depende
   * SOLO del parámetro, así que después de llegar se puede cambiar de mes a
   * mano sin que lo pise.
   */
  const [searchParams] = useSearchParams();
  const mesPedido = searchParams.get('mes');
  useEffect(() => {
    if (mesPedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesPedido)) setMonth(mesPedido);
  }, [mesPedido]);

  // Consulta cruda (no solo `filas`): en TanStack v5 un refetch en segundo
  // plano que falla deja `isError` en true aunque `data` conserve lo último
  // bueno; distinguir "nunca cargó" de "falló refrescando" evita tapar la
  // grilla con el aviso de error cuando en realidad hay datos para mostrar.
  const stockQuery = useFilamentStock(month);
  const filas = stockQuery.data ?? SIN_FILAS;
  const isLoading = stockQuery.isLoading;
  const stockFallo = stockQuery.isError;
  const { data: resumen } = useFilamentSummary(month);
  const { data: estado, isError: estadoFallo } = useFilamentMonthStatus(month);
  const puedeContar = usePuede('filament.manage');
  const puedeFichas = usePuede('catalogs.manage');
  const cerrar = useCloseStockMonth();
  const reabrir = useReopenStockMonth();
  const descontinuarLote = useSetMaterialStatusBatch();
  const confirm = useConfirm();
  const { data: carretesData, isError: carretesFallo } = useTiposDeCarrete();
  const carretes = carretesData ?? SIN_CARRETES;

  // La ficha abierta en el diálogo (2026-09-14: reemplaza a la página Materiales).
  const [fichaAbierta, setFichaAbierta] = useState<StockCountRow | null>(null);

  const cerrado = !!estado?.closed;
  // Listo para dibujar filas/botón: cargó, no falló ninguna de las dos consultas
  // y el estado del mes llegó. Sin esto, un fallo de red dejaba `filas` en []
  // con `isLoading` en false: el botón de cerrar quedaba habilitado y mandaba
  // un cierre con TODO en cero, borrando de paso el borrador del navegador.
  const listo = !isLoading && !stockFallo && !!estado;
  const claveBorrador = claveDeBorrador(month);

  // Borrador: lo escrito y todavía no cerrado. Arranca con lo guardado en este
  // navegador o, si no hay (o el mes está cerrado), con lo que tiene la base
  // (un mes reabierto trae sus números para corregirlos).
  //
  // Espera a tener `estado` antes de leer localStorage: el borrador guarda con
  // qué reapertura se escribió (`reopenedAt`), y sin `estado` no hay con qué
  // comparar. Un borrador de OTRO dispositivo, escrito antes de que ESTE
  // navegador viera la reapertura vigente, queda desactualizado y se descarta
  // (ver `leerBorrador`) para no pisar correcciones ya guardadas en la base.
  const [draft, setDraft] = useState<Record<string, Partes>>({});
  // Los pesos de los rollos empezados viven al lado del conteo y se guardan en el
  // MISMO borrador: nada se persiste en el servidor antes de cerrar el mes.
  const [pesos, setPesos] = useState<PesosEscritos>({});
  useEffect(() => {
    if (!estado) {
      setDraft(Object.fromEntries(filas.map((f) => [f.materialId, partesDe(f)])));
      setPesos(sembrarPesos(filas));
      return;
    }
    const guardado = !cerrado ? leerBorrador(claveBorrador, estado.reopenedAt) : null;
    setDraft(guardado?.valores ?? Object.fromEntries(filas.map((f) => [f.materialId, partesDe(f)])));
    // Sin borrador: lo ya guardado en el servidor (un mes reabierto trae sus pesos).
    setPesos(guardado?.pesos ?? sembrarPesos(filas));
  }, [claveBorrador, filas, cerrado, estado?.reopenedAt]);

  // Un mes cerrado manda: si quedó un borrador viejo en este navegador (se cerró
  // desde otro lado), se descarta para que al reabrir aparezca lo guardado.
  useEffect(() => {
    if (cerrado) borrarBorrador(claveBorrador);
  }, [cerrado, claveBorrador]);

  // Filtros (2026-09-14): solo cambian lo que SE VE. Cerrar el mes guarda TODAS
  // las fichas, filtradas o no — por eso el Estado arranca en "Todas" y hay aviso.
  const [colorF, setColorF] = usePersistentState('filament:stock:color', '');
  const [marcaF, setMarcaF] = usePersistentState('filament:stock:brand', '');
  const [tipoF, setTipoF] = usePersistentState('filament:stock:type', '');
  const [estadoRaw, setEstadoF] = usePersistentState('filament:stock:status', '');
  // Un valor viejo o raro en localStorage dejaría la grilla vacía y el selector en blanco.
  const estadoF = ESTADOS.includes(estadoRaw) ? estadoRaw : '';

  // Solo salen las que HAY: las que tenían rollos al cierre del mes anterior o
  // se compraron en este (decisión del dueño, 2026-10-01). El resto no sale. Al cerrar quedan en 0, que es lo
  // que son. Una a la que ya se le escribieron rollos nunca se esconde.
  const [verAgotadas, setVerAgotadas] = useState(false);
  const esconderAgotada = (f: StockCountRow) =>
    !verAgotadas && f.exhausted && stockTotal(draft[f.materialId] ?? CERO) === 0;
  const agotadas = useMemo(() => filas.filter((f) => f.exhausted), [filas]);

  // Las fichas FUERA DEL CONTEO (descontinuadas o «solo pedido especial», ver
  // `entraEnConteo`) se esconden de lo que hay que CONTAR con el mismo patrón y el
  // mismo aviso que las agotadas. ⚠️ NO se esconden de lo que se GUARDA: `cerrarMes`
  // sigue mandando TODAS las fichas, porque el cierre es la foto completa del
  // estante y con una afuera el rollo que quede se perdería sin que nadie lo viera.
  // Dos salvedades, las mismas razones que las agotadas: una a la que ya se le
  // escribieron rollos nunca se esconde, y filtrar a propósito por su estado las
  // muestra (si no, ese filtro daría una grilla vacía).
  const [verFueraDeConteo, setVerFueraDeConteo] = useState(false);
  const esconderFueraDeConteo = (f: StockCountRow) =>
    !verFueraDeConteo &&
    !entraEnConteo(f.status) &&
    estadoF !== f.status &&
    stockTotal(draft[f.materialId] ?? CERO) === 0;
  const fueraDeConteo = useMemo(() => filas.filter((f) => !entraEnConteo(f.status)), [filas]);
  const filasBase = useMemo(
    () => filas.filter((f) => !esconderAgotada(f) && !esconderFueraDeConteo(f)),
    [filas, verAgotadas, verFueraDeConteo, estadoF, draft],
  );

  const tipos = useMemo(() => uniqueSorted(filasBase.map((f) => f.type)), [filasBase]);
  // Un valor guardado que ya no existe (cambió de mes, se corrigió la ficha o
  // cambió el Tipo) dejaría el Select en blanco y la grilla vacía, igual que `estadoF`.
  const tipoSeguro = tipos.includes(tipoF) ? tipoF : '';
  // Los colores se acotan al Tipo elegido: con "PETG" no se ofrecen colores que solo hay en PLA.
  const colores = useMemo(
    () => uniqueSorted(filasBase.filter((f) => !tipoSeguro || f.type === tipoSeguro).map((f) => f.color)),
    [filasBase, tipoSeguro],
  );
  const colorSeguro = colores.includes(colorF) ? colorF : '';
  const marcas = useMemo(() => uniqueSorted(filasBase.map((f) => f.brand)), [filasBase]);
  const marcaSegura = marcas.includes(marcaF) ? marcaF : '';
  const filasVisibles = useMemo(
    () =>
      filasBase.filter(
        (f) =>
          (!tipoSeguro || f.type === tipoSeguro) &&
          (!colorSeguro || f.color === colorSeguro) &&
          (!marcaSegura || f.brand === marcaSegura) &&
          (!estadoF || f.status === estadoF),
      ),
    [filasBase, tipoSeguro, colorSeguro, marcaSegura, estadoF],
  );
  // ⚠️ Lo que el aviso CUENTA tiene que coincidir con lo que se ve. Mostradas, son las de
  // `filasVisibles` (con la marca/tipo/color filtrados, las de otras marcas no están en
  // pantalla); escondidas, son todas (ninguna se ve). Contar siempre `fueraDeConteo` decía
  // «Se ven también las 3» con 1 en pantalla.
  const textoFueraDeConteo = (() => {
    const total = fueraDeConteo.length;
    if (!verFueraDeConteo) {
      return `${plural(total, 'ficha descontinuada o solo para pedido especial no se muestra', 'fichas descontinuadas o solo para pedido especial no se muestran')} porque no se ${total === 1 ? 'cuenta' : 'cuentan'}. Al cerrar el mes se guardan igual.`;
    }
    const visibles = filasVisibles.filter((f) => !entraEnConteo(f.status)).length;
    if (visibles === 0) return 'Ninguna ficha descontinuada o solo para pedido especial coincide con los filtros.';
    return `Se ${visibles === 1 ? 've también' : 'ven también'} ${plural(visibles, 'ficha descontinuada o solo para pedido especial', 'fichas descontinuadas o solo para pedido especial')}.`;
  })();
  // SELECCIÓN MÚLTIPLE para descontinuar varias fichas a mano (13/11).
  // ⚠️ Se LIMPIA al cambiar cualquier filtro: si no, quedarían marcadas fichas que
  // ya no se ven y se descontinuaría a ciegas. Además se cruza con lo visible al
  // usarla (`fichasElegidas`), por si el conjunto visible cambia por otro camino
  // (Mostrarlas/Ocultarlas, un refetch).
  const [seleccion, setSeleccion] = useState<string[]>([]);
  useEffect(() => {
    setSeleccion([]);
  }, [colorSeguro, marcaSegura, tipoSeguro, estadoF]);
  const fichasElegidas = filasVisibles.filter(
    (f) => seleccion.includes(f.materialId) && entraEnReposicion(f.status),
  );
  const alternarSeleccion = (id: string, marcada: boolean) =>
    setSeleccion((s) => (marcada ? [...s, id] : s.filter((x) => x !== id)));
  const hayOcultas = filasVisibles.length < filasBase.length;
  const quitarFiltros = () => {
    setColorF('');
    setMarcaF('');
    setTipoF('');
    setEstadoF('');
  };

  const grupos = useMemo(() => agruparPorColor(filasVisibles), [filasVisibles]);
  // El total del encabezado es SIEMPRE de TODAS las marcas de ese color, aunque
  // el filtro oculte alguna: el dueño decide reposición por el total real del
  // color, no por lo que quedó visible.
  const gruposCompletos = useMemo(
    () => new Map(agruparPorColor(filasBase).map((g) => [g.clave, g.filas])),
    [filas],
  );

  // Cerrado: lo guardado, de solo lectura. Abierto: el borrador — así el total
  // de cada grupo (en el encabezado) sigue lo que se está escribiendo en vez
  // de quedarse pegado al valor viejo de la base.
  const valores = (f: StockCountRow): Partes => (cerrado ? partesDe(f) : draft[f.materialId] ?? CERO);

  const set = (id: string, patch: Partial<Partes>) => {
    const next = { ...draft, [id]: { ...(draft[id] ?? CERO), ...patch } };
    setDraft(next);
    // La grilla solo se dibuja con `estado` cargado (ver `listo`/skeleton más
    // abajo), así que acá `estado` ya existe.
    guardarBorrador(claveBorrador, next, pesos, estado?.reopenedAt ?? null);
  };

  /** Escribe el peso de UNA casilla (balanza o carrete); lo demás de esa casilla se conserva. */
  const setPeso = (id: string, casilla: Casilla, patch: Partial<PesoEscrito>) => {
    const actual = pesos[id]?.[casilla] ?? { balanza: 0, carrete: '' };
    const next: PesosEscritos = { ...pesos, [id]: { ...pesos[id], [casilla]: { ...actual, ...patch } } };
    setPesos(next);
    guardarBorrador(claveBorrador, draft, next, estado?.reopenedAt ?? null);
  };

  // Lo del mes anterior, de referencia (2026-10-01, decisión del dueño): se COPIA
  // a pedido, no se precarga — si no, una ficha que no se miró se cerraría con
  // el número viejo como si se hubiera contado.
  const mesAnterior = etiquetaMes(previousMonth(month)).replace(/ de \d{4}$/, '');
  const mesCapital = mesAnterior[0].toUpperCase() + mesAnterior.slice(1);
  const mesCorto = `${mesAnterior.slice(0, 3)}.`;
  const conAnterior = filasBase.filter((f) => f.previous);
  const copiarAnterior = (f: StockCountRow) => f.previous && set(f.materialId, { ...f.previous });

  /**
   * LO QUE ENTRÓ ESTE MES, de referencia para contar (Fase 6, 2026-10-10).
   *
   * ⚠️ **SUGIERE, NO ESCRIBE**, igual que lo del mes anterior y por la misma
   * razón, que es la decisión del dueño: si la app completa el conteo, se
   * termina **confirmando un número en vez de mirando el estante**, y el conteo
   * deja de medir nada. Entonces el número se MUESTRA, se dice de dónde sale, y
   * pasa a la casilla solo si el dueño lo toca.
   *
   * ⚠️ **Va a "Sin abrir"**: un rollo que acaba de llegar está sellado. Y
   * `received` es `null` —no 0— en una ficha sin recepciones, así que acá no
   * hay nada que ofrecer en vez de un cero que se leería como un conteo.
   */
  const mesDelConteo = etiquetaMes(month).replace(/ de \d{4}$/, '');
  const usarRecibidos = (f: StockCountRow) =>
    f.received != null && set(f.materialId, { sealed: f.received });
  const copiarTodo = async () => {
    const hayEscrito = conAnterior.some((f) => stockTotal(draft[f.materialId] ?? CERO) > 0);
    if (hayEscrito) {
      const ok = await confirm({
        title: `¿Copiar todo ${mesAnterior}?`,
        description: `Las casillas que ya llenaste se reemplazan por lo que cerró ${mesAnterior}.`,
        confirmLabel: 'Copiar',
      });
      if (!ok) return;
    }
    const next = { ...draft };
    for (const f of conAnterior) next[f.materialId] = { ...(f.previous as Partes) };
    setDraft(next);
    guardarBorrador(claveBorrador, next, pesos, estado?.reopenedAt ?? null);
    notify.success(`Copiado lo de ${mesAnterior}: corrige lo que cambió`);
  };

  // Rollos empezados sin pesar si se cerrara AHORA, de todas las fichas (el cierre las guarda
  // todas, estén visibles o no). Es un AVISO: cerrar sigue siendo posible, van con su estimado.
  const sinPesar = useMemo(
    () => contarSinPesar(filas, (f) => draft[f.materialId] ?? CERO, pesos, carretes),
    [filas, draft, pesos, carretes],
  );

  const cerrarMes = async () => {
    const counts = armarCierre(filas, draft, pesos, carretes);
    const rollos = counts.reduce((s, c) => s + stockTotal(c), 0);
    const colores = new Set(
      filas.filter((f) => stockTotal(draft[f.materialId] ?? CERO) > 0).map(claveDeColor),
    ).size;
    const mes = etiquetaMes(month);
    const avisoSinPesar =
      sinPesar > 0
        ? ` ${plural(sinPesar, 'rollo empezado sin pesar va', 'rollos empezados sin pesar van')} con su valor estimado en el inventario: pesarlos lo hace exacto.`
        : '';
    const escondidas = filas.filter(esconderAgotada).length;
    const sinMostrar = filas.filter((f) => !esconderAgotada(f) && esconderFueraDeConteo(f)).length;
    const avisoOcultas =
      (hayOcultas ? ' Se guardan TODAS las fichas, también las que ocultan los filtros.' : '') +
      (escondidas > 0 ? ` Las ${escondidas} que no había el mes pasado quedan en 0.` : '') +
      (sinMostrar > 0
        ? ` Se guardan también ${plural(sinMostrar, 'la ficha descontinuada o solo para pedido especial que no se muestra', 'las fichas descontinuadas o solo para pedido especial que no se muestran')}, con 0 rollos.`
        : '');
    const ok = await confirm(
      rollos === 0
        ? {
            title: `¿Cerrar ${mes}?`,
            description: `No cargaste ningún rollo: ${mes} se va a cerrar con TODO en 0. Después solo se corrige reabriendo el mes.${avisoOcultas}`,
            confirmLabel: 'Guardar y cerrar',
            tone: 'destructive',
          }
        : {
            title: `¿Cerrar ${mes}?`,
            description: `Vas a cerrar ${mes} con ${rollos} rollo(s) en ${colores} color(es). Lo que dejaste vacío queda en 0.${avisoSinPesar} Después solo se corrige reabriendo el mes.${avisoOcultas}`,
            confirmLabel: 'Guardar y cerrar',
          },
    );
    if (!ok) return;
    cerrar.mutate(
      { month, counts },
      {
        onSuccess: () => {
          borrarBorrador(claveBorrador);
          notify.success(`Stock de ${mes} cerrado`);
        },
        // El borrador NO se borra: si el cierre falla, lo escrito sigue ahí.
        onError: (e) => notify.error('No se pudo cerrar el mes', apiErrorMessage(e)),
      },
    );
  };

  /**
   * DESCONTINUAR TODA LA MARCA elegida en el filtro (13/11).
   *
   * Toma las fichas de esa marca que hoy se manejan con normalidad
   * (`entraEnReposicion`) de TODAS las filas —no de las que deja ver el resto
   * de los filtros— y las ENUMERA en la confirmación, una por una: un «se van a
   * descontinuar 14» no deja ver que entró una que no correspondía, y deshacerlo
   * es de a una. Las «solo pedido especial» no se tocan: el dueño las puso así a
   * propósito y descontinuarlas las sacaría del calculador.
   */
  const fichasDeLaMarca = marcaSegura
    ? filas.filter((f) => f.brand === marcaSegura && entraEnReposicion(f.status))
    : [];
  const descontinuarMarca = async () => {
    const nombres = fichasDeLaMarca.map((f) => f.name).join(', ');
    // ⚠️ «Toda la marca» ignora los filtros A PROPÓSITO, pero entonces puede llevarse
    // fichas que el dueño no está viendo (filtra PLA y la marca también tiene PETG).
    // Se dice con esas palabras SOLO cuando pasa: un aviso que sale siempre no se lee.
    const visibles = new Set(filasVisibles.map((f) => f.materialId));
    const escondidas = fichasDeLaMarca.filter((f) => !visibles.has(f.materialId));
    const avisoEscondidas =
      escondidas.length > 0
        ? ` ⚠️ ${escondidas.length} de estas no se ven con los filtros puestos: ${escondidas.map((f) => f.name).join(', ')}.`
        : '';
    const ok = await confirm({
      title: `¿Descontinuar toda la marca ${marcaSegura}?`,
      description: `Se van a descontinuar ${fichasDeLaMarca.length === 1 ? 'esta ficha' : `estas ${fichasDeLaMarca.length} fichas`}: ${nombres}. Dejan de aparecer al cotizar, en la reposición y en el conteo.${avisoEscondidas} Sus compras y conteos no se tocan; se reactivan de a una desde su ficha.`,
      confirmLabel: 'Descontinuar',
      tone: 'destructive',
    });
    if (!ok) return;
    descontinuarLote.mutate(
      { ids: fichasDeLaMarca.map((f) => f.materialId), status: 'DISCONTINUED' },
      {
        onSuccess: () => notify.success(`${marcaSegura}: ${plural(fichasDeLaMarca.length, 'ficha descontinuada', 'fichas descontinuadas')}`),
        onError: (e) => notify.error('No se pudo descontinuar la marca', apiErrorMessage(e)),
      },
    );
  };

  /** Descontinuar las fichas marcadas a mano. Enumera igual que la de marca: las eligió una persona, el repaso importa más. */
  const descontinuarElegidas = async () => {
    const lista = fichasElegidas.map((f) => `${f.name} (${f.brand ?? 'Sin marca'})`).join(', ');
    const ok = await confirm({
      title: fichasElegidas.length === 1 ? '¿Descontinuar la ficha elegida?' : `¿Descontinuar las ${fichasElegidas.length} fichas elegidas?`,
      description: `Se van a descontinuar: ${lista}. Dejan de aparecer al cotizar, en la reposición y en el conteo. Sus compras y conteos no se tocan; se reactivan de a una desde su ficha.`,
      confirmLabel: 'Descontinuar',
      tone: 'destructive',
    });
    if (!ok) return;
    descontinuarLote.mutate(
      { ids: fichasElegidas.map((f) => f.materialId), status: 'DISCONTINUED' },
      {
        onSuccess: () => {
          setSeleccion([]);
          notify.success(plural(fichasElegidas.length, 'ficha descontinuada', 'fichas descontinuadas'));
        },
        onError: (e) => notify.error('No se pudieron descontinuar las fichas', apiErrorMessage(e)),
      },
    );
  };

  const reabrirMes = async () => {
    const mes = etiquetaMes(month);
    const ok = await confirm({
      title: `¿Reabrir ${mes}?`,
      description: `Vas a reabrir ${mes} para corregirlo. Mientras esté abierto no cuenta para el resumen ni la reposición.`,
      confirmLabel: 'Reabrir',
    });
    if (!ok) return;
    reabrir.mutate(month, {
      onSuccess: () => notify.success(`${mes} reabierto`),
      onError: (e) => notify.error('No se pudo reabrir el mes', apiErrorMessage(e)),
    });
  };

  const pendientes = filas.filter((f) => f.needsBrandCheck);
  const urgentes = resumen?.restock.filter((g) => g.status !== 'SUGGEST').length ?? 0;
  const sugeridos = resumen?.restock.filter((g) => g.status === 'SUGGEST').length ?? 0;

  // ARMAR EL PEDIDO CON LO QUE FALTA. Quién entra y con qué precio lo decide
  // `suggestRestockLines` en shared, sobre la MISMA lista de reposición que se
  // está viendo acá arriba: acá no se vuelve a clasificar nada, solo se abre
  // el diálogo de Compras ya cargado. Nada se escribe hasta que el dueño guarde.
  const navigate = useNavigate();
  const propuesta: SuggestedPurchaseLine[] = useMemo(
    () =>
      suggestRestockLines(
        resumen?.restock ?? [],
        filas.map((f) => ({
          materialId: f.materialId,
          name: f.name,
          type: f.type,
          color: f.color,
          status: f.status,
          lastRollPrice: f.lastRollPrice,
        })),
      ),
    [resumen?.restock, filas],
  );
  const armarPedido = () => navigate('/compras', { state: { propuesta } });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <MonthPicker month={month} onChange={setMonth} />
          <p className="max-w-md text-sm text-muted-foreground">
            El último día del mes cuenta los rollos, llena las casillas y cierra el mes. Toca una
            marca para corregir o descontinuar su ficha.
          </p>
        </div>

        {estado &&
          (cerrado ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant="outline" className="gap-1 border-success/50 text-success">
                <Lock className="h-3 w-3" aria-hidden />
                Cerrado el {fechaNegocio(estado.closedAt as string)}
              </Badge>
              {estado.reopenedAt && (
                <span className="text-xs text-muted-foreground">
                  reabierto el {fechaNegocio(estado.reopenedAt)}
                </span>
              )}
              {estado.rollosSinPesar > 0 && (
                <span className="text-xs text-brand-yellow-ink">
                  {plural(estado.rollosSinPesar, 'rollo empezado sin pesar', 'rollos empezados sin pesar')}
                  {/* Solo con el resumen DEL MES CERRADO (`complete`): recién cerrado, el que llega
                      primero puede ser el del mes abierto y diría «$0» de un mes estimado. */}
                  {resumen?.complete &&
                    (conEstimado(resumen.valor) ? ': van con su valor estimado' : ': valen $0 (el mes se cerró sin estimarlos)')}
                </span>
              )}
              <Button accion="filament.manage" size="sm" variant="outline" onClick={reabrirMes} disabled={reabrir.isPending}>
                <LockOpen className="h-4 w-4" /> Reabrir mes
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-end gap-1">
              {/* El mismo conteo, de a una ficha (2026-11-30): pensado para el teléfono. */}
              <SiPuede accion="filament.manage">
              <Link
                to={`/filament/stock/rapido?mes=${month}`}
                className="text-sm font-medium text-brand-yellow-ink underline-offset-2 hover:underline"
              >
                Contar en modo rápido
              </Link>
              </SiPuede>
              <Button
                accion="filament.manage"
                variant="accent"
                onClick={cerrarMes}
                disabled={!estado.canClose || cerrar.isPending || !listo || filas.length === 0}
              >
                <Lock className="h-4 w-4" /> Guardar y cerrar {etiquetaMes(month)}
                {sinPesar > 0 && <span className="font-normal opacity-80">· {sinPesar} sin pesar</span>}
              </Button>
              {puedeContar && sinPesar > 0 && (
                <p className="max-w-xs text-right text-xs text-brand-yellow-ink">
                  {plural(sinPesar, 'rollo empezado sin pesar', 'rollos empezados sin pesar')}: van con su valor estimado.
                  Puedes cerrar igual; para que sea exacto, pésalos abajo.
                </p>
              )}
              {puedeContar && !estado.canClose && (
                <p className="text-xs text-muted-foreground">
                  Se puede cerrar desde el {diaLargo(estado.closableFrom)}.
                </p>
              )}
            </div>
          ))}
      </div>

      {cerrado ? (
        // El resumen se pide APARTE del estado y puede llegar antes o después
        // (a propósito). Entre que el estado ya dice "cerrado" y el resumen
        // todavía no se refrescó con el cierre nuevo, `resumen` puede seguir
        // siendo el del mes ABIERTO: `resumen.complete` es la marca de que ese
        // resumen corresponde de verdad a un mes cerrado, no `resumen` a secas.
        resumen?.complete ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Rollos en total" value={String(resumen.totalRolls)} />
              <Metric
                label="Por acabarse"
                value={String(resumen.running)}
                tone={resumen.running > 0 ? 'warn' : undefined}
              />
              <Metric
                label="Consumidos en el mes"
                value={resumen.consumption == null ? 'Sin dato' : String(resumen.consumption)}
                hint={
                  resumen.consumption == null
                    ? `Falta cerrar ${etiquetaMes(previousMonth(month))}`
                    : `Se compraron ${resumen.purchased}`
                }
              />
              <Metric
                label="Hay que reponer"
                value={String(urgentes)}
                hint={sugeridos > 0 ? `+ ${sugeridos} que conviene reponer` : undefined}
                tone={urgentes > 0 ? 'warn' : undefined}
              />
            </div>
            <ValorCard valor={resumen.valor} sinPesar={estado?.rollosSinPesar ?? 0} />
            {resumen.restock.length > 0 && (
              <RestockCard
                grupos={resumen.restock}
                promedio={resumen.averagePurchased}
                propuesta={propuesta}
                onArmarPedido={armarPedido}
              />
            )}
            {/* Mes cerrado: las fichas sin uso, para descontinuarlas (2026-11-30). */}
            <SugerirDescontinuar month={month} />
          </>
        ) : null
      ) : (
        listo && (
          <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            Cuando cierres {etiquetaMes(month)} vas a ver el total, el consumo y la reposición.
          </p>
        )
      )}

      {pendientes.length > 0 && (
        <Card className="border-brand-blue/40">
          <CardContent className="pt-5">
            <h3 className="mb-1 flex items-center gap-2 font-display text-base font-semibold">
              <HelpCircle className="h-4 w-4 text-brand-blue-bright" />
              {pendientes.length} rollo(s) por identificar
            </h3>
            <p className="text-sm text-muted-foreground">
              Vinieron del Excel sin saber de qué marca eran. Al cerrar el mes contándolos de nuevo
              mirando el estante, el aviso se apaga solo.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {pendientes.map((p) => (
                <Badge key={p.materialId} variant="outline">
                  {p.name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {filas.length > 0 && (
        <div className="space-y-2">
          <FilterBar>
            <Select aria-label="Filtrar por color" className="w-full sm:w-48" value={colorSeguro} onChange={(e) => setColorF(e.target.value)}>
              <option value="">Color: todos</option>
              {colores.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select aria-label="Filtrar por marca" className="w-full sm:w-44" value={marcaSegura} onChange={(e) => setMarcaF(e.target.value)}>
              <option value="">Marca: todas</option>
              {marcas.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filtrar por tipo de filamento"
              className="w-full sm:w-40"
              value={tipoSeguro}
              onChange={(e) => setTipoF(e.target.value)}
            >
              <option value="">Tipo: todos</option>
              {tipos.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <Select aria-label="Filtrar por estado de la ficha" className="w-full sm:w-44" value={estadoF} onChange={(e) => setEstadoF(e.target.value)}>
              <option value="">Estado: todas</option>
              <option value="ACTIVE">Activas</option>
              <option value="DISCONTINUED">Descontinuadas</option>
              <option value="SOLO_PEDIDO_ESPECIAL">Solo pedido especial</option>
            </Select>
          </FilterBar>
          {fichasElegidas.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              {plural(fichasElegidas.length, 'ficha seleccionada', 'fichas seleccionadas')}.
              <button
                type="button"
                onClick={descontinuarElegidas}
                disabled={descontinuarLote.isPending}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Descontinuar seleccionadas
              </button>
              <button
                type="button"
                onClick={() => setSeleccion([])}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Limpiar selección
              </button>
            </p>
          )}
          {puedeFichas && fichasDeLaMarca.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {marcaSegura} tiene {plural(fichasDeLaMarca.length, 'ficha', 'fichas')} en circulación.
              <button
                type="button"
                onClick={descontinuarMarca}
                disabled={descontinuarLote.isPending}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Descontinuar toda la marca {marcaSegura}
              </button>
            </p>
          )}
          {hayOcultas && (
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              Se ven {filasVisibles.length} de {filas.length} fichas. Al cerrar el mes se guardan todas,
              también las ocultas.
              <button
                type="button"
                onClick={quitarFiltros}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Quitar filtros
              </button>
            </p>
          )}
          {puedeContar && !cerrado && conAnterior.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              Debajo de cada marca ves cómo cerró {mesAnterior}.
              <button
                type="button"
                onClick={copiarTodo}
                disabled={cerrar.isPending}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Copiar todo {mesAnterior}
              </button>
            </p>
          )}
          {fueraDeConteo.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {textoFueraDeConteo}
              <button
                type="button"
                onClick={() => setVerFueraDeConteo((v) => !v)}
                aria-pressed={verFueraDeConteo}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {verFueraDeConteo ? 'Ocultarlas' : 'Mostrarlas'}
              </button>
            </p>
          )}
          {agotadas.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {verAgotadas
                ? `Se ${agotadas.length === 1 ? 've también' : 'ven también'} ${plural(agotadas.length, 'ficha que no existía', 'fichas que no existían')} al cierre de ${etiquetaMes(previousMonth(month))} y no se compraron en ${etiquetaMes(month)}.`
                : `${plural(agotadas.length, 'ficha no existía', 'fichas no existían')} al cierre de ${etiquetaMes(previousMonth(month))} y no se compraron en ${etiquetaMes(month)}: no se muestran y al cerrar quedan en 0.`}
              <button
                type="button"
                onClick={() => setVerAgotadas((v) => !v)}
                aria-pressed={verAgotadas}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {verAgotadas ? 'Ocultarlas' : 'Mostrarlas'}
              </button>
            </p>
          )}
        </div>
      )}

      {(stockFallo && !stockQuery.data) || (estadoFallo && !estado) ? (
        <p className="text-sm text-destructive">No se pudo cargar el conteo del mes. Recarga la página.</p>
      ) : !stockQuery.data || !estado ? (
        // Esqueleto solo sin datos: si falla un refetch en segundo plano, la grilla
        // sigue a la vista (el botón de cerrar igual queda bloqueado por `listo`).
        <TableSkeleton rows={8} cols={5} />
      ) : (
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 20rem), 1fr))' }}
        >
          {filas.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
              Todavía no hay fichas de filamento: se crean al registrar una compra en Gastos.
            </p>
          )}
          {filas.length > 0 && grupos.length === 0 && (
            <p className="col-span-full rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
              Ninguna ficha coincide con los filtros.
            </p>
          )}
          {grupos.map((g) => {
            const todas = gruposCompletos.get(g.clave) ?? g.filas;
            const rollosDelColor = todas.reduce((s, f) => s + stockTotal(valores(f)), 0);
            const marcas =
              todas.length > g.filas.length
                ? `${g.filas.length} de ${todas.length} marcas`
                : `${todas.length} ${todas.length === 1 ? 'marca' : 'marcas'}`;
            // Una tarjeta por marca, con el color ADENTRO: antes cada color era un
            // panel con filas sueltas del mismo peso y la referencia del mes
            // anterior parecía de la fila de abajo (pedido del dueño, 2026-10-01).
            return g.filas.map((f) => {
                    const p = valores(f);
                    const total = stockTotal(p);
                    const ficha = `${g.clave} ${f.brand ?? 'Sin marca'}`;
                    const editable = puedeContar && !cerrado && !cerrar.isPending;
                    // Antes de contar, todo vale 0 y "cambió" sería ruido en cada tarjeta.
                    const cambio = !!f.previous && (cerrado || total > 0) && stockTotal(f.previous) !== total;
                    return (
                      <article
                        key={f.materialId}
                        aria-label={ficha}
                        className={cn(
                          'rounded-xl border border-border/50 bg-background/50 p-3 transition-[border-color,box-shadow]',
                          // La tarjeta donde estás escribiendo se ilumina: así no
                          // se escribe en una creyendo que es otra.
                          'focus-within:border-brand-yellow/80 focus-within:shadow-glow-sm',
                          total > 0 && 'border-brand-blue-bright/40',
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <Muestra color={f.color} />
                          {puedeFichas && entraEnReposicion(f.status) && (
                            <Checkbox
                              checked={seleccion.includes(f.materialId)}
                              onChange={(v) => alternarSeleccion(f.materialId, v)}
                              label=""
                              ariaLabel={`Seleccionar ${ficha}`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate font-display text-base font-semibold leading-tight">
                              {g.clave}
                            </h3>
                            <div className="flex items-center gap-2">
                              <SiPuede
                                accion="catalogs.manage"
                                sino={
                                  <span className="truncate text-sm text-muted-foreground">
                                    {f.brand ?? 'Sin marca'}
                                  </span>
                                }
                              >
                              <button
                                type="button"
                                onClick={() => setFichaAbierta(f)}
                                aria-label={`Ficha de ${ficha}`}
                                className="truncate rounded text-left text-sm text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-brand-yellow-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {f.brand ?? 'Sin marca'}
                              </button>
                              </SiPuede>
                              {/* La insignia sale con el rótulo de SU estado: antes era un
                                  «descontinuado» fijo y el tercer estado salía sin ninguna. */}
                              {/* NOTA: «¿está en circulación normal?» se contesta con `entraEnReposicion`
                                  y NO con un predicado propio, porque hoy tienen la misma respuesta. Se
                                  separan el día que una ficha ACTIVE deba quedar fuera de la reposición
                                  por una razón de negocio: ahí esta insignia (y el rojo de abajo, y el
                                  «Descontinuar toda la marca») pasan a otro predicado. `FichaDialog` ya no
                                  pregunta esto: usa `accionesDeEstado` (tres estados, switch exhaustivo). */}
                              {!entraEnReposicion(f.status) && (
                                <Badge variant="outline" className="shrink-0 text-[10px]">
                                  {ETIQUETA_DE_ESTADO[f.status].toLowerCase()}
                                </Badge>
                              )}
                              {f.needsBrandCheck && (
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0 text-brand-blue-bright"
                                  role="img"
                                  aria-label="Marca por identificar"
                                />
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div
                              className={cn(
                                'font-display text-xl font-bold leading-none tabular-nums',
                                // Rojo solo en un mes CERRADO: ahí un 0 es "no hay".
                                // Mientras se llena el borrador todavía no es un dato.
                                // Y solo en las fichas que se reponen: una «solo pedido especial» en 0 es lo esperado.
                                cerrado && total === 0 && entraEnReposicion(f.status) && 'text-destructive',
                                total > 0 && p.running > 0 && 'text-brand-yellow-ink',
                                total === 0 && !cerrado && 'text-muted-foreground',
                              )}
                            >
                              {total}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              {total === 1 ? 'rollo' : 'rollos'}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {PARTES.map(({ clave, etiqueta }) => (
                            <Contador
                              key={clave}
                              etiqueta={etiqueta}
                              ficha={ficha}
                              value={p[clave]}
                              antes={f.previous ? f.previous[clave] : null}
                              mesCorto={mesCorto}
                              disabled={!editable}
                              onChange={(n) => set(f.materialId, { [clave]: n })}
                            />
                          ))}
                        </div>

                        {!cerrado &&
                          CASILLAS_ABIERTAS.map(({ clave, etiqueta }) => (
                            <PesoDelRollo
                              key={clave}
                              etiqueta={etiqueta}
                              ficha={ficha}
                              rollos={p[clave]}
                              escrito={pesos[f.materialId]?.[clave]}
                              previo={f.carretesPrevios?.[clave]}
                              carretes={carretes}
                              carretesFallo={carretesFallo}
                              disabled={!editable}
                              onChange={(patch) => setPeso(f.materialId, clave, patch)}
                            />
                          ))}

                        {todas.length > 1 && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {g.clave} entre {marcas}: {rollosDelColor} {rollosDelColor === 1 ? 'rollo' : 'rollos'}
                          </p>
                        )}
                        {f.received != null && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/40 pt-2 text-xs text-muted-foreground">
                            <span>
                              Entraron {f.received} {f.received === 1 ? 'rollo' : 'rollos'}{' '}
                              <span className="text-[11px]">
                                (compras recibidas en {mesDelConteo}) · sugerencia, no conteo
                              </span>
                            </span>
                            {puedeContar && !cerrado && (
                              <button
                                type="button"
                                onClick={() => usarRecibidos(f)}
                                disabled={!editable}
                                aria-label={`Usar ${f.received} sin abrir · ${ficha}`}
                                title={`Sale de las compras recibidas en ${mesDelConteo}. No se escribe solo: el conteo lo haces mirando el estante.`}
                                className="rounded font-medium text-foreground underline underline-offset-4 hover:text-brand-yellow-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                              >
                                Usar {f.received} sin abrir
                              </button>
                            )}
                          </div>
                        )}
                        {f.previous && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/40 pt-2 text-xs text-muted-foreground">
                            <span>
                              {mesCapital}: {describirPartes(f.previous)}
                              {cambio && (
                                <span className="ml-2 font-medium text-brand-yellow-ink">· cambió</span>
                              )}
                            </span>
                            {puedeContar && !cerrado && (
                              <button
                                type="button"
                                onClick={() => copiarAnterior(f)}
                                disabled={!editable}
                                aria-label={`Igual que ${mesAnterior} · ${ficha}`}
                                className="rounded font-medium text-foreground underline underline-offset-4 hover:text-brand-yellow-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                              >
                                Igual que {mesAnterior}
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
            });
          })}
        </div>
      )}

      {fichaAbierta && <FichaDialog fila={fichaAbierta} onClose={() => setFichaAbierta(null)} />}
    </div>
  );
}

/** Valores válidos del filtro de estado: '' = todas. */
const ESTADOS = ['', 'ACTIVE', 'DISCONTINUED', 'SOLO_PEDIDO_ESPECIAL'];


/** `{sealed: 1, running: 2}` → `'1 sin abrir · 2 por acabarse'`; todo en 0 → `'0 rollos'`. */
function describirPartes(p: Partes): string {
  const partes = [
    p.sealed > 0 && `${p.sealed} sin abrir`,
    p.inUse > 0 && `${p.inUse} en uso`,
    p.running > 0 && `${p.running} por acabarse`,
  ].filter(Boolean);
  return partes.length ? partes.join(' · ') : '0 rollos';
}

/** Tipo + color, como las filas de la hoja. */
const claveDeColor = (f: StockCountRow) => [f.type, f.color].filter(Boolean).join(' ') || f.name;

/** Una fecha guardada (ISO) → `'01/09/2026'`, en la zona del negocio. */
function fechaNegocio(iso: string): string {
  return new Date(iso).toLocaleDateString('es-VE', {
    timeZone: BUSINESS_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** `'2026-08-31'` → `'31 de agosto'`. */
function diaLargo(dia: string): string {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** Las tres casillas del conteo, en el orden del estante. */
const PARTES: { clave: keyof Partes; etiqueta: string }[] = [
  { clave: 'sealed', etiqueta: 'Sin abrir' },
  { clave: 'inUse', etiqueta: 'En uso' },
  { clave: 'running', etiqueta: 'Por acabarse' },
];

/** Las dos casillas con rollos empezados: las únicas que se pesan. */
const CASILLAS_ABIERTAS: { clave: Casilla; etiqueta: string }[] = [
  { clave: 'inUse', etiqueta: 'En uso' },
  { clave: 'running', etiqueta: 'Por acabarse' },
];

/**
 * CUÁNTO VALE EL FILAMENTO QUE QUEDA.
 *
 * Un rollo sellado vale su precio entero; uno empezado vale lo que se midió en la
 * balanza, y si nadie lo pesó va con su valor ESTIMADO (fase 2, 2026-12-01, decisión
 * del dueño): una fracción del rollo según la casilla, CONGELADA en gramos al cerrar.
 * La tarjeta lo muestra APARTE de lo medido para que nadie lea un estimado como una
 * balanza, y no escribe el %: el mes se valuó con el de SU cierre, que puede no ser el
 * de Configuración hoy. Nada de rangos «entre piso y techo»: es UN estimado.
 *
 * ⚠️ `sinPesar` llega de `monthStatus.rollosSinPesar` (el mismo número que el
 * encabezado) y NO de `valor.rollosSinPesar`: dos cuentas del mismo dato, de dos
 * cálculos distintos del servidor, es como dos pantallas terminan discrepando.
 *
 * El aviso de `rollosSinPesar` manda a la casilla «Peso en balanza (g)» de cada
 * rollo empezado (existe desde la Tarea 6 y solo se ve con el mes abierto, por
 * eso el aviso dice que hay que reabrirlo).
 *
 * ⚠️ El texto va como hijo DIRECTO de cada <p>, sin <span> en medio: los
 * tests lo buscan con `getByText`, que solo ve los nodos de texto directos.
 */
/**
 * ¿Este mes cerrado tiene sus abiertos sin pesar ESTIMADOS? Un cierre anterior a la fase 2
 * (o con la fracción en 0) los guardó sin estimado y los vale $0: decir «van con su valor
 * estimado» sobre ese mes es mentir (se vio en septiembre, en la base local).
 */
function conEstimado(valor: ValorDelInventario | undefined): boolean {
  return (valor?.abiertosEstimados ?? 0) > 0;
}

function ValorCard({ valor, sinPesar }: { valor: ValorDelInventario; sinPesar: number }) {
  const { money } = useMoney();
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-start gap-3">
          <Coins className="mt-1 h-5 w-5 shrink-0 text-brand-yellow-ink" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Valor del filamento que queda
            </div>
            <div className="font-display text-2xl font-bold tabular-nums">{money(valor.total)}</div>
          </div>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Sellados {money(valor.sellados)} · Abiertos pesados {money(valor.abiertosPesados)} ·
          Abiertos estimados {money(valor.abiertosEstimados)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Al promedio de lo que pagaste por cada filamento. Los rollos empezados que no pesaste van
          con un estimado según la casilla (en uso o por acabarse); el peso, si está, manda.
        </p>
        {sinPesar > 0 &&
          (conEstimado(valor) ? (
            <p className="mt-2 text-xs text-brand-yellow-ink">
              {sinPesar} rollo(s) empezado(s) van con un valor estimado. Si quieres el número exacto,
              reabre el mes y escribe su «Peso en balanza (g)».
            </p>
          ) : (
            <p className="mt-2 text-xs text-brand-yellow-ink">
              {sinPesar} rollo(s) empezado(s) valen $0: este mes se cerró sin estimarlos. Para que
              cuenten, reábrelo y vuelve a cerrarlo, o escribe su «Peso en balanza (g)».
            </p>
          ))}
        {valor.sinPrecio > 0 && (
          <p className="mt-2 text-xs text-brand-yellow-ink">
            {valor.sinPrecio} rollo(s) sin precio: su ficha nunca se compró, así que no entran en el
            total.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'warn';
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div
          className={cn(
            'font-display text-2xl font-bold tabular-nums',
            tone === 'warn' && 'text-brand-yellow-ink',
          )}
        >
          {value}
        </div>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

/** Las tres columnas de la lista de reposición, en el orden de urgencia. */
const COLUMNAS: {
  status: RestockGroup['status'];
  titulo: string;
  vacio: string;
  punto: string;
  texto: string;
}[] = [
  { status: 'OUT', titulo: 'Sin rollos', vacio: 'Ningún color en cero.', punto: 'bg-destructive', texto: 'text-destructive' },
  { status: 'LOW', titulo: 'Por acabarse', vacio: 'Ninguno por acabarse.', punto: 'bg-brand-yellow', texto: 'text-brand-yellow-ink' },
  { status: 'SUGGEST', titulo: 'Conviene reponer', vacio: 'Tus colores más comprados tienen repuesto.', punto: 'bg-brand-blue-bright', texto: 'text-foreground' },
];

/**
 * LISTA DE REPOSICIÓN — por tipo + color, no por marca: la marca cambia de un
 * mes a otro, el color es lo que se maneja. Cada columna va de más comprado a
 * menos, para que arriba quede lo que más se usa.
 */
function RestockCard({
  grupos,
  promedio,
  propuesta,
  onArmarPedido,
}: {
  grupos: RestockGroup[];
  promedio: number;
  /** Las líneas que armó `suggestRestockLines`: vacío = no hay nada urgente. */
  propuesta: SuggestedPurchaseLine[];
  onArmarPedido: () => void;
}) {
  const sinPrecio = propuesta.filter((l) => l.unitPrice == null).length;
  // El pedido cubre un mes de consumo cuando hay pronóstico (fase 3); si no, un rollo.
  const conPronostico = grupos.some((g) => g.status !== 'SUGGEST' && g.pronostico);
  // Acordeón (pedido del dueño, 2026-12-01): con 30-40 colores la lista empujaba todo lo
  // demás hacia abajo. Cerrada muestra los tres conteos, y el pedido se arma igual.
  const [abierta, setAbierta] = useState(false);
  const idRegion = 'reposicion-detalle';
  return (
    <Card className="border-brand-yellow/40">
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-semibold">
              <button
                type="button"
                onClick={() => setAbierta(!abierta)}
                aria-expanded={abierta}
                aria-controls={idRegion}
                className="flex items-center gap-2 rounded-md text-left transition-colors hover:text-brand-yellow-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronRight
                  aria-hidden
                  className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', abierta && 'rotate-90')}
                />
                <PackageCheck className="h-4 w-4 text-brand-yellow-ink" />
                Lista de reposición
              </button>
            </h3>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 pl-6 text-xs" aria-label="Resumen de la lista">
              {COLUMNAS.map((col) => (
                <li key={col.status} className="flex items-center gap-1.5 text-muted-foreground">
                  <span aria-hidden className={cn('h-2 w-2 rounded-full', col.punto)} />
                  {col.titulo}
                  <span className="tabular-nums text-foreground">
                    {grupos.filter((g) => g.status === col.status).length}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {propuesta.length > 0 && (
            <div className="flex flex-col items-end gap-0.5">
              <Button accion="purchases.manage" size="sm" variant="accent" onClick={onArmarPedido}>
                <ShoppingCart className="h-4 w-4" /> Armar pedido con lo que falta
              </Button>
              <p className="max-w-xs text-right text-xs text-muted-foreground">
                {conPronostico
                  ? `${propuesta.length === 1 ? 'Una línea' : `${propuesta.length} líneas`}, con lo que te falta para un mes de consumo (mínimo un rollo) y al último precio que pagaste.`
                  : propuesta.length === 1
                    ? 'Una línea, a un rollo y al último precio que pagaste.'
                    : `${propuesta.length} líneas, a un rollo cada una y al último precio que pagaste.`}
                {sinPrecio > 0 &&
                  (sinPrecio === 1
                    ? ' Una queda sin precio: nunca la compraste.'
                    : ` ${sinPrecio} quedan sin precio: nunca las compraste.`)}
              </p>
            </div>
          )}
        </div>
        {abierta && (
          <div id={idRegion} role="region" aria-label="Detalle de la lista de reposición" className="space-y-4">
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))' }}
            >
              {COLUMNAS.map((col) => {
                const items = grupos.filter((g) => g.status === col.status);
                return (
                  <section key={col.status} className="space-y-2 rounded-xl border border-border/60 bg-background/30 p-3">
                    <h4 className={cn('flex items-center gap-2 text-sm font-semibold', col.texto)}>
                      <span aria-hidden className={cn('h-2 w-2 rounded-full', col.punto)} />
                      {col.titulo}
                      <span className="ml-auto tabular-nums text-muted-foreground">{items.length}</span>
                    </h4>
                    {items.length === 0 ? (
                      <p className="text-xs text-muted-foreground">{col.vacio}</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {items.map((g) => (
                          <li key={g.key} className="rounded-lg bg-card/60 px-2.5 py-1.5">
                            <div className="text-sm font-medium">{g.label}</div>
                            <div className="text-xs text-muted-foreground">
                              {g.purchased > 0
                                ? `Compraste ${g.purchased} ${g.purchased === 1 ? 'rollo' : 'rollos'}`
                                : 'Sin compras registradas'}
                              {g.status !== 'OUT' && !g.pronostico && ` · te ${g.total === 1 ? 'queda 1' : `quedan ${g.total}`}`}
                              {g.brands.length > 0 && ` · ${g.brands.join(', ')}`}
                            </div>
                            {g.pronostico && textoDelPronostico(g.pronostico, g.status === 'OUT') && (
                              <div className="text-xs text-foreground/80">{textoDelPronostico(g.pronostico, g.status === 'OUT')}</div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Por tipo y color, con todas las marcas juntas. «Conviene reponer» son los colores que
              compras más que el promedio ({promedio.toLocaleString('es', { maximumFractionDigits: 1 })}{' '}
              rollos por color, hasta el cierre del mes) y a los que les queda 1 rollo o menos. Los
              colores descontinuados no entran. El pedido se arma solo
              con los dos primeros grupos: lo que conviene reponer lo decides tú. Los «rollos/mes»
              cuentan cada rollo empezado por lo que le queda (en uso, más o menos la mitad), así
              que no coinciden con «Consumidos en el mes», que cuenta rollos enteros.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const unDecimal = (x: number) => x.toLocaleString('es', { maximumFractionDigits: 1 });

/**
 * «~3 rollos/mes · te quedan 1,6 · alcanza para ~16 días» (fase 3). Lleva «~» porque el
 * pronóstico SUBESTIMA (un rollo en uso que no se pesó entre dos cierres aporta 0), y dice
 * con cuántos meses se calculó si son menos de 3. Un color agotado no dice «te quedan».
 * null = no hay nada útil que decir.
 */
function textoDelPronostico(p: PronosticoDeColor, agotado: boolean): string | null {
  const meses = p.meses === 1 ? '1 mes' : `${p.meses} meses`;
  if (p.porMes <= 0) {
    // Agotado y sin consumo: no hubo QUÉ gastar. «Sin consumo» se leería como «no lo
    // usas» (se vio en la base local con el PLA Negro, 8 rollos comprados).
    if (agotado) return null;
    const sin = p.meses === 1 ? 'Sin consumo el último mes' : `Sin consumo en los últimos ${meses}`;
    return `${sin} · te ${p.quedan === 1 ? 'queda' : 'quedan'} ${unDecimal(p.quedan)}`;
  }
  const partes = [`~${unDecimal(p.porMes)} ${p.porMes === 1 ? 'rollo' : 'rollos'}/mes`];
  if (!agotado) {
    partes.push(`te ${p.quedan === 1 ? 'queda' : 'quedan'} ${unDecimal(p.quedan)}`);
    if (p.dias !== null) {
      partes.push(
        p.dias === 0 ? 'alcanza para menos de un día' : `alcanza para ~${p.dias} ${p.dias === 1 ? 'día' : 'días'}`,
      );
    }
  }
  return partes.join(' · ') + (p.meses < 3 ? ` (según ${meses})` : '');
}

/** ‹ Septiembre 2026 › — el conteo es de cierre de mes, se navega de a un mes. */
function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const mover = (delta: number) => {
    const d = monthStart(month);
    d.setUTCMonth(d.getUTCMonth() + delta);
    onChange(monthKey(d));
  };
  const esFuturo = month >= currentMonthKey();

  return (
    <div className="flex w-fit items-center gap-1 rounded-xl border border-border bg-background/40 p-1">
      <button
        type="button"
        onClick={() => mover(-1)}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-brand-blue/15 hover:text-foreground"
        aria-label="Mes anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-[9rem] text-center text-sm font-semibold first-letter:uppercase">
        {etiquetaMes(month)}
      </span>
      <button
        type="button"
        onClick={() => mover(1)}
        disabled={esFuturo}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-brand-blue/15 hover:text-foreground disabled:opacity-40"
        aria-label="Mes siguiente"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

/** `'2026-09'` → `'septiembre de 2026'`, leyendo el mes en UTC. */
function etiquetaMes(month: string): string {
  return monthStart(month).toLocaleDateString('es-VE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

interface Grupo {
  clave: string;
  filas: StockCountRow[];
}

/** Agrupa por tipo + color, como las filas de la hoja. */
function agruparPorColor(filas: StockCountRow[]): Grupo[] {
  const mapa = new Map<string, StockCountRow[]>();
  for (const f of filas) {
    const clave = claveDeColor(f);
    const lista = mapa.get(clave) ?? [];
    lista.push(f);
    mapa.set(clave, lista);
  }
  return [...mapa.entries()]
    .map(([clave, lista]) => ({ clave, filas: lista }))
    .sort((a, b) => a.clave.localeCompare(b.clave, 'es'));
}
