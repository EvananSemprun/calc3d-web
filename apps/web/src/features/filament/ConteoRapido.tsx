import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, PackagePlus, SkipForward } from 'lucide-react';
import {
  ETIQUETA_DE_ESTADO,
  entraEnConteo,
  previousMonth,
  stockTotal,
  type StockCountRow,
  type TipoDeCarrete,
} from '@calc3d/shared';
import { Button, Card, CardContent, Input, TableSkeleton } from '@/components/ui';
import { useConfirm } from '@/components/overlays';
import { notify } from '@/components/toast';
import { apiErrorMessage } from '@/lib/api';
import { plural } from '@/lib/plural';
import { currentMonthKey } from '@/lib/today';
import {
  useCloseStockMonth,
  useFilamentMonthStatus,
  useFilamentStock,
  useSetMaterialStatus,
  useTiposDeCarrete,
} from '@/features/filament/api';
import {
  CERO,
  armarCierre,
  borrarBorrador,
  claveDeBorrador,
  guardarBorrador,
  leerBorrador,
  partesDe,
  type Partes,
} from './borrador';
import { Contador } from './Contador';
import { Muestra } from './Muestra';
import { PesoDelRollo } from './PesoDelRollo';
import { contarSinPesar, sembrarPesos, type Casilla, type PesoEscrito, type PesosEscritos } from './peso';
import { cambiosFrenteAlAnterior, fichasDelConteoRapido, partesDeRespuesta, type Respuesta } from './respuestas';
import { SugerirDescontinuar } from './SugerirDescontinuar';

/**
 * CONTAR UNA POR UNA (2026-11-30, pedido del dueño). El 30/11 cerró noviembre
 * respondiendo ficha por ficha en un cuestionario aparte porque la grilla de casillas
 * es incómoda en el teléfono, que es donde está parado frente al estante. Esta pantalla
 * es ese cuestionario: una ficha a la vez, botones de un toque.
 *
 * ⚠️ NO es un segundo conteo: escribe el MISMO borrador que la tabla
 * (`filament:stock:draft:AAAA-MM`, ver `borrador.ts`) y cierra con el MISMO cuerpo
 * (`armarCierre`). Se puede empezar en una pantalla y seguir en la otra.
 */

const SIN_FILAS: StockCountRow[] = [];
const SIN_CARRETES: TipoDeCarrete[] = [];
const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `'2026-10'` → `'octubre'`. */
function nombreDelMes(month: string): string {
  const [a, m] = month.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString('es-VE', { month: 'long', timeZone: 'UTC' });
}

/** `'2026-11-30'` → `'30/11'`. */
const diaCorto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** `{sealed: 1, running: 2}` → `'1 sin abrir · 2 por acabarse'`; todo en 0 → `'0 rollos'`. */
function describirPartes(p: Partes): string {
  const partes = [
    p.sealed > 0 && `${p.sealed} sin abrir`,
    p.inUse > 0 && `${p.inUse} en uso`,
    p.running > 0 && `${p.running} por acabarse`,
  ].filter(Boolean);
  return partes.length ? partes.join(' · ') : '0 rollos';
}

const CASILLAS: { clave: keyof Partes; etiqueta: string }[] = [
  { clave: 'sealed', etiqueta: 'Sin abrir' },
  { clave: 'inUse', etiqueta: 'En uso' },
  { clave: 'running', etiqueta: 'Por acabarse' },
];
const ABIERTAS: { clave: Casilla; etiqueta: string }[] = [
  { clave: 'inUse', etiqueta: 'En uso' },
  { clave: 'running', etiqueta: 'Por acabarse' },
];

const ENLACE = 'text-sm font-medium text-brand-yellow-ink underline-offset-2 hover:underline';

export function ConteoRapido() {
  const [searchParams] = useSearchParams();
  const mesPedido = searchParams.get('mes');
  // El mes se VALIDA antes de usarlo, como en `StockTab`: un `?mes=cualquiera` haría
  // responder 400 a la API y la pantalla se abriría en un error.
  const month = mesPedido && MES_RE.test(mesPedido) ? mesPedido : currentMonthKey();
  const mes = nombreDelMes(month);
  const mesAnterior = nombreDelMes(previousMonth(month));

  const stockQuery = useFilamentStock(month);
  const filas = stockQuery.data ?? SIN_FILAS;
  const { data: estado } = useFilamentMonthStatus(month);
  // Para no decir «no estaba en ese conteo» cuando lo que pasa es que el mes anterior
  // todavía no se cerró (revisión final, 2026-12-01).
  const { data: estadoAnterior } = useFilamentMonthStatus(previousMonth(month));
  const { data: carretesData, isError: carretesFallo } = useTiposDeCarrete();
  const carretes = carretesData ?? SIN_CARRETES;
  const cerrar = useCloseStockMonth();
  const reactivar = useSetMaterialStatus();
  const confirm = useConfirm();
  const clave = claveDeBorrador(month);

  const [draft, setDraft] = useState<Record<string, Partes>>({});
  const [pesos, setPesos] = useState<PesosEscritos>({});
  const [respondidas, setRespondidas] = useState<string[]>([]);
  const [listo, setListo] = useState(false);
  const [indice, setIndice] = useState(0);
  // «Otro…»: las tres cantidades a mano, antes de confirmarlas con «Listo».
  const [otro, setOtro] = useState<Partes | null>(null);
  // Los pesos de «Otro…» viven aparte hasta «Listo» (revisión final): escritos directo en
  // `pesos`, «Cancelar» los dejaba y el próximo toque los guardaba y el cierre los congelaba.
  const [pesosOtro, setPesosOtro] = useState<PesosEscritos>({});
  // Fichas traídas de vuelta con «¿Hay algún rollo que no esté en la lista?»: se suman al
  // final AUNQUE el refresco las siga mostrando fuera del conteo, para no perder la tarjeta.
  const [extras, setExtras] = useState<string[]>([]);
  const [fase, setFase] = useState<'pregunta' | 'eligiendo' | 'resumen'>('pregunta');
  const [busqueda, setBusqueda] = useState('');
  // Recién cerrado DESDE ACÁ: manda sobre «el mes ya está cerrado», que es lo que dice el
  // estado apenas se refresca, y deja ver la sugerencia de descontinuar.
  const [cerradoAqui, setCerradoAqui] = useState(false);

  // El borrador arranca igual que en la tabla: lo de este navegador o, si no hay, lo
  // que tiene la base (un mes reabierto trae sus números y sus pesos).
  useEffect(() => {
    if (!estado || !stockQuery.data || cerradoAqui) return;
    const guardado = estado.closed ? null : leerBorrador(clave, estado.reopenedAt);
    setDraft(guardado?.valores ?? Object.fromEntries(stockQuery.data.map((f) => [f.materialId, partesDe(f)])));
    setPesos(guardado?.pesos ?? sembrarPesos(stockQuery.data));
    setRespondidas(guardado?.respondidas ?? []);
    setListo(true);
  }, [clave, estado, stockQuery.data, cerradoAqui]);

  const tarjetas = useMemo(() => {
    // Lo traído de vuelta queda AL FINAL aunque el refresco ya lo devuelva ACTIVE: si se
    // reordenara en su lugar, el índice quedaría apuntando a otra tarjeta (revisión final).
    const base = fichasDelConteoRapido(filas).filter((f) => !extras.includes(f.materialId));
    const ya = new Set(base.map((f) => f.materialId));
    const sumadas = extras
      .filter((id) => !ya.has(id))
      .map((id) => filas.find((f) => f.materialId === id))
      .filter((f): f is StockCountRow => !!f);
    return [...base, ...sumadas];
  }, [filas, extras]);
  const actual = tarjetas[indice] as StockCountRow | undefined;

  if (!listo || !estado) return <TableSkeleton rows={4} />;

  if (cerradoAqui) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Card>
          <CardContent className="space-y-2 p-5">
            <p className="flex items-center gap-2 font-medium text-success">
              <Check className="h-5 w-5" aria-hidden />
              <span>Listo: {mes} cerrado.</span>
            </p>
            <Link to={`/filament/stock?mes=${month}`} className={ENLACE}>
              Ver el stock del mes
            </Link>
          </CardContent>
        </Card>
        <SugerirDescontinuar month={month} />
      </div>
    );
  }

  if (estado.closed) {
    return (
      <Card>
        <CardContent className="space-y-3 p-5">
          <p className="font-medium">El conteo de {mes} ya está cerrado.</p>
          <p className="text-sm text-muted-foreground">Para corregirlo hay que reabrir el mes desde la tabla.</p>
          <Link to={`/filament/stock?mes=${month}`} className={`inline-block ${ENLACE}`}>
            Ver el stock del mes
          </Link>
        </CardContent>
      </Card>
    );
  }

  const guardar = (id: string, partes: Partes, nuevosPesos: PesosEscritos) => {
    const nextDraft = { ...draft, [id]: partes };
    const nextResp = respondidas.includes(id) ? respondidas : [...respondidas, id];
    setDraft(nextDraft);
    setPesos(nuevosPesos);
    setRespondidas(nextResp);
    guardarBorrador(clave, nextDraft, nuevosPesos, estado.reopenedAt, nextResp);
    setOtro(null);
    setIndice((i) => i + 1);
  };
  const responder = (f: StockCountRow, r: Respuesta) => guardar(f.materialId, partesDeRespuesta(r, f), pesos);
  const setPeso = (id: string, casilla: Casilla, patch: Partial<PesoEscrito>) => {
    const previo = pesosOtro[id]?.[casilla] ?? { balanza: 0, carrete: '' };
    setPesosOtro({ ...pesosOtro, [id]: { ...pesosOtro[id], [casilla]: { ...previo, ...patch } } });
  };
  const irA = (i: number) => {
    setOtro(null);
    setFase('pregunta');
    setIndice(Math.max(0, i));
  };
  const traerDeVuelta = (f: StockCountRow) => {
    // Una descontinuada o «solo pedido especial» vuelve a ACTIVE: si tiene rollos, se
    // maneja. Una agotada ya es ACTIVE y solo se suma.
    if (!entraEnConteo(f.status)) {
      reactivar.mutate(
        { id: f.materialId, status: 'ACTIVE' },
        { onError: (e) => notify.error('No se pudo reactivar la ficha', apiErrorMessage(e)) },
      );
    }
    setExtras([...extras, f.materialId]);
    setBusqueda('');
    irA(tarjetas.length);
  };
  const cerrarMes = async () => {
    const counts = armarCierre(filas, draft, pesos, carretes);
    const rollos = counts.reduce((s, c) => s + stockTotal(c), 0);
    const sinPesar = contarSinPesar(filas, (f) => draft[f.materialId] ?? CERO, pesos, carretes);
    const ok = await confirm({
      title: `¿Cerrar ${mes}?`,
      description:
        `Vas a cerrar ${mes} con ${plural(rollos, 'rollo', 'rollos')}. Las fichas que no anotaste quedan como están en el borrador (vacío = 0).` +
        (sinPesar > 0
          ? ` ${plural(sinPesar, 'rollo empezado sin pesar va', 'rollos empezados sin pesar van')} con su valor estimado en el inventario.`
          : '') +
        ' Después solo se corrige reabriendo el mes.',
      confirmLabel: 'Guardar y cerrar',
    });
    if (!ok) return;
    cerrar.mutate(
      { month, counts },
      {
        onSuccess: () => {
          borrarBorrador(clave);
          setCerradoAqui(true);
          notify.success(`Stock de ${mes} cerrado`);
        },
        // El borrador NO se borra: si el cierre falla, lo contado sigue ahí.
        onError: (e) => notify.error('No se pudo cerrar el mes', apiErrorMessage(e)),
      },
    );
  };

  const encabezado = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">
        Contando <span className="font-semibold text-foreground">{mes}</span>
      </p>
      <Link to={`/filament/stock?mes=${month}`} className={ENLACE}>
        Ver en la tabla
      </Link>
    </div>
  );

  if (!actual) {
    const fuera = filas
      .filter((f) => !tarjetas.some((t) => t.materialId === f.materialId))
      .filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(busqueda.trim().toLowerCase()));
    return (
      <div className="mx-auto max-w-md space-y-4">
        {encabezado}
        {fase === 'resumen' ? (
          <Resumen
            mes={mes}
            tarjetas={tarjetas}
            filas={filas}
            draft={draft}
            respondidas={respondidas}
            puedeCerrar={estado.canClose && !cerrar.isPending}
            cerrarDesde={estado.closableFrom}
            onIrA={irA}
            onCerrar={cerrarMes}
          />
        ) : fase === 'eligiendo' ? (
          <Card>
            <CardContent className="space-y-3 p-5">
              <p className="font-medium">¿Cuál es?</p>
              <Input
                aria-label="Buscar ficha"
                placeholder="Buscar por nombre o marca"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {fuera.map((f) => (
                  <li key={f.materialId}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => traerDeVuelta(f)}
                    >
                      <Muestra color={f.color} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{f.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[f.brand, entraEnConteo(f.status) ? 'Se acabó el mes pasado' : ETIQUETA_DE_ESTADO[f.status]]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {fuera.length === 0 && <p className="text-sm text-muted-foreground">No hay otras fichas con ese nombre.</p>}
              <Button variant="ghost" onClick={() => setFase('pregunta')}>
                <ArrowLeft className="h-4 w-4" /> Volver
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="space-y-3 p-5">
              <p className="font-medium">¿Hay algún rollo que no esté en la lista?</p>
              <div className="grid gap-2">
                <Button size="lg" variant="accent" onClick={() => setFase('resumen')}>
                  No, seguir
                </Button>
                <Button size="lg" variant="outline" onClick={() => setFase('eligiendo')}>
                  Sí, falta uno
                </Button>
              </div>
              <Link to="/filament/compras" className={`flex items-center gap-2 ${ENLACE}`}>
                <PackagePlus className="h-4 w-4" aria-hidden />
                Es un filamento nuevo: regístralo como compra
              </Link>
              <Button variant="ghost" onClick={() => irA(tarjetas.length - 1)}>
                <ArrowLeft className="h-4 w-4" /> Atrás
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  const anotado = draft[actual.materialId] ?? CERO;
  const yaAnotado = respondidas.includes(actual.materialId) || stockTotal(anotado) > 0;
  const recibidos = actual.received ?? 0;
  const botones: { r: Respuesta; texto: string }[] = [
    ...(actual.previous ? [{ r: 'igual' as const, texto: 'Igual que el mes pasado' }] : []),
    ...(actual.previous && recibidos > 0
      ? [{ r: 'igual-mas-recibidos' as const, texto: `Igual + ${recibidos} sin abrir que entraron` }]
      : []),
    { r: 'cero', texto: 'Se acabó (0)' },
    { r: 'uno-sellado', texto: '1 sin abrir' },
    { r: 'uno-en-uso', texto: '1 en uso' },
    { r: 'uno-por-acabarse', texto: '1 por acabarse' },
  ];

  return (
    <div className="mx-auto max-w-md space-y-4">
      {encabezado}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <Muestra color={actual.color} />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-bold leading-tight">{actual.name}</h2>
              <p className="text-sm text-muted-foreground">{actual.brand ?? 'Sin marca'}</p>
            </div>
            <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
              {indice + 1} de {tarjetas.length}
            </span>
          </div>

          <div className="space-y-1 text-sm">
            <p>
              {actual.previous
                ? `Cerró ${mesAnterior}: ${describirPartes(actual.previous)}`
                : estadoAnterior && !estadoAnterior.closed
                  ? `${mesAnterior.charAt(0).toUpperCase()}${mesAnterior.slice(1)} no está cerrado: no hay con qué comparar.`
                  : `Sin dato de ${mesAnterior}: no estaba en ese conteo.`}
            </p>
            {ABIERTAS.map(({ clave: c, etiqueta }) => {
              const g = actual.gramosPrevios?.[c];
              return g != null ? (
                <p key={c} className="text-muted-foreground">
                  Pesado el mes pasado: {g} g ({etiqueta.toLowerCase()}). Es referencia: no se copia.
                </p>
              ) : null;
            })}
            {recibidos > 0 && (
              <p className="text-muted-foreground">
                Entraron {recibidos} {recibidos === 1 ? 'rollo' : 'rollos'} este mes (compras recibidas).
              </p>
            )}
            {yaAnotado && (
              <p className="flex items-center gap-1 font-medium text-success">
                <Check className="h-4 w-4" aria-hidden />
                <span>Anotado: {describirPartes(anotado)}</span>
              </p>
            )}
          </div>

          {otro ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {CASILLAS.map(({ clave: c, etiqueta }) => (
                  <Contador
                    key={c}
                    etiqueta={etiqueta}
                    ficha={actual.name}
                    value={otro[c]}
                    antes={null}
                    mesCorto=""
                    disabled={false}
                    onChange={(n) => setOtro({ ...otro, [c]: n })}
                  />
                ))}
              </div>
              {ABIERTAS.map(({ clave: c, etiqueta }) => (
                <PesoDelRollo
                  key={c}
                  etiqueta={etiqueta}
                  ficha={actual.name}
                  rollos={otro[c]}
                  escrito={pesosOtro[actual.materialId]?.[c]}
                  previo={actual.carretesPrevios?.[c]}
                  carretes={carretes}
                  carretesFallo={carretesFallo}
                  disabled={false}
                  onChange={(patch) => setPeso(actual.materialId, c, patch)}
                />
              ))}
              <div className="flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setOtro(null)}>
                  Cancelar
                </Button>
                <Button variant="accent" className="flex-1" onClick={() => guardar(actual.materialId, otro, pesosOtro)}>
                  Listo
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              {botones.map(({ r, texto }) => (
                <Button
                  key={r}
                  size="lg"
                  variant={r === 'igual' || r === 'igual-mas-recibidos' ? 'accent' : 'outline'}
                  className="w-full justify-center"
                  onClick={() => responder(actual, r)}
                >
                  {texto}
                </Button>
              ))}
              <Button size="lg" variant="outline" className="w-full" onClick={() => {
                  setOtro({ ...anotado });
                  setPesosOtro(pesos);
                }}>
                Otro…
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between gap-2">
        <Button variant="ghost" disabled={indice === 0} onClick={() => irA(indice - 1)}>
          <ArrowLeft className="h-4 w-4" /> Atrás
        </Button>
        <Button variant="ghost" onClick={() => irA(indice + 1)}>
          Saltar <SkipForward className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** EL RESUMEN antes de cerrar: solo lo que cambió frente al mes anterior. */
function Resumen({
  mes,
  tarjetas,
  filas,
  draft,
  respondidas,
  puedeCerrar,
  cerrarDesde,
  onIrA,
  onCerrar,
}: {
  mes: string;
  tarjetas: StockCountRow[];
  filas: StockCountRow[];
  draft: Record<string, Partes>;
  respondidas: string[];
  puedeCerrar: boolean;
  cerrarDesde: string;
  onIrA: (i: number) => void;
  onCerrar: () => void;
}) {
  const cambios = cambiosFrenteAlAnterior(filas, draft);
  const conTarjeta = new Set(tarjetas.map((t) => t.materialId));
  const sinCambios = tarjetas.length - cambios.filter((c) => conTarjeta.has(c.fila.materialId)).length;
  const sinResponder = tarjetas.filter((t) => !respondidas.includes(t.materialId));
  return (
    <section aria-label="Resumen del conteo">
      <Card>
        <CardContent className="space-y-4 p-5">
          <p className="font-medium">Así queda {mes}</p>
          {cambios.length > 0 ? (
            <ul className="space-y-2">
              {cambios.map((c) => (
                <li key={c.fila.materialId} className="flex items-start gap-3">
                  <Muestra color={c.fila.color} />
                  <div className="min-w-0">
                    <p className="font-medium">{c.fila.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {describirPartes(c.antes ?? CERO)} → {describirPartes(c.ahora)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nada cambió frente al mes pasado.</p>
          )}
          {sinCambios > 0 && <p className="text-sm text-muted-foreground">{sinCambios} sin cambios</p>}
          {sinResponder.length > 0 && (
            <div className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm text-warning">
              <p>
                {plural(sinResponder.length, 'ficha sin responder', 'fichas sin responder')}: se guardan como están
                en el borrador.
              </p>
              <button
                type="button"
                className="mt-1 font-medium underline underline-offset-2"
                onClick={() => onIrA(tarjetas.indexOf(sinResponder[0]))}
              >
                Ir a la primera
              </button>
            </div>
          )}
          <Button variant="accent" size="lg" className="w-full" disabled={!puedeCerrar} onClick={onCerrar}>
            Guardar y cerrar
          </Button>
          {!puedeCerrar && cerrarDesde && (
            <p className="text-sm text-muted-foreground">
              Se puede cerrar desde el {diaCorto(cerrarDesde)}: el borrador queda guardado.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
