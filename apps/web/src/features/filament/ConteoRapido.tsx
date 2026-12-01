import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, SkipForward } from 'lucide-react';
import { previousMonth, stockTotal, type StockCountRow, type TipoDeCarrete } from '@calc3d/shared';
import { Button, Card, CardContent, TableSkeleton } from '@/components/ui';
import { currentMonthKey } from '@/lib/today';
import { cn } from '@/lib/utils';
import { useFilamentMonthStatus, useFilamentStock, useTiposDeCarrete } from '@/features/filament/api';
import { CERO, claveDeBorrador, guardarBorrador, leerBorrador, partesDe, type Partes } from './borrador';
import { Contador } from './Contador';
import { Muestra } from './Muestra';
import { PesoDelRollo } from './PesoDelRollo';
import { sembrarPesos, type Casilla, type PesoEscrito, type PesosEscritos } from './peso';
import { fichasDelConteoRapido, partesDeRespuesta, type Respuesta } from './respuestas';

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
  const { data: carretesData, isError: carretesFallo } = useTiposDeCarrete();
  const carretes = carretesData ?? SIN_CARRETES;
  const clave = claveDeBorrador(month);

  const [draft, setDraft] = useState<Record<string, Partes>>({});
  const [pesos, setPesos] = useState<PesosEscritos>({});
  const [respondidas, setRespondidas] = useState<string[]>([]);
  const [listo, setListo] = useState(false);
  const [indice, setIndice] = useState(0);
  // «Otro…»: las tres cantidades a mano, antes de confirmarlas con «Listo».
  const [otro, setOtro] = useState<Partes | null>(null);

  // El borrador arranca igual que en la tabla: lo de este navegador o, si no hay, lo
  // que tiene la base (un mes reabierto trae sus números y sus pesos).
  useEffect(() => {
    if (!estado || !stockQuery.data) return;
    const guardado = estado.closed ? null : leerBorrador(clave, estado.reopenedAt);
    setDraft(guardado?.valores ?? Object.fromEntries(stockQuery.data.map((f) => [f.materialId, partesDe(f)])));
    setPesos(guardado?.pesos ?? sembrarPesos(stockQuery.data));
    setRespondidas(guardado?.respondidas ?? []);
    setListo(true);
  }, [clave, estado, stockQuery.data]);

  const tarjetas = useMemo(() => fichasDelConteoRapido(filas), [filas]);
  const actual = tarjetas[indice] as StockCountRow | undefined;

  if (!listo || !estado) return <TableSkeleton rows={4} />;

  if (estado.closed) {
    return (
      <Card>
        <CardContent className="space-y-3 p-5">
          <p className="font-medium">El conteo de {mes} ya está cerrado.</p>
          <p className="text-sm text-muted-foreground">
            Para corregirlo hay que reabrir el mes desde la tabla.
          </p>
          <Link
            to={`/filament/stock?mes=${month}`}
            className="inline-block text-sm font-medium text-brand-yellow-ink underline-offset-2 hover:underline"
          >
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
    const previo = pesos[id]?.[casilla] ?? { balanza: 0, carrete: '' };
    setPesos({ ...pesos, [id]: { ...pesos[id], [casilla]: { ...previo, ...patch } } });
  };
  const irA = (i: number) => {
    setOtro(null);
    setIndice(Math.max(0, i));
  };

  const encabezado = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">
        Contando <span className="font-semibold text-foreground">{mes}</span>
      </p>
      <Link to={`/filament/stock?mes=${month}`} className="text-sm text-brand-yellow-ink underline-offset-2 hover:underline">
        Ver en la tabla
      </Link>
    </div>
  );

  if (!actual) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        {encabezado}
        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="font-medium">Terminaste las {tarjetas.length} fichas.</p>
            <Button variant="outline" onClick={() => irA(tarjetas.length - 1)}>
              <ArrowLeft className="h-4 w-4" /> Atrás
            </Button>
          </CardContent>
        </Card>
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
                  escrito={pesos[actual.materialId]?.[c]}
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
                <Button variant="accent" className="flex-1" onClick={() => guardar(actual.materialId, otro, pesos)}>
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
                  className={cn('w-full justify-center')}
                  onClick={() => responder(actual, r)}
                >
                  {texto}
                </Button>
              ))}
              <Button size="lg" variant="outline" className="w-full" onClick={() => setOtro({ ...anotado })}>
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
