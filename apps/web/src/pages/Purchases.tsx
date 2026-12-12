import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  DIAS_PARA_ANULAR_SIN_CONFIRMAR,
  MENSAJE_ENVIO_CON_ALGO_RECIBIDO,
  OPCIONES_DE_RECARGA,
  PurchaseInvoiceLineSchema,
  anulacionNecesitaConfirmacion,
  precioNetoConDescuento,
  codigoDeCompra,
  facturasAtrasadas,
  recargaDesdeValor,
  saldoAFavorPorProveedor,
  type FacturaAtrasada,
  type NuevoTipo,
  type SaldoAFavorDeProveedor,
  type SuggestedPurchaseLine,
  type TipoDeDescuento,
} from '@calc3d/shared';
import { AlertTriangle, FileText, PackageCheck, Plus, Trash2, Undo2 } from 'lucide-react';
import { SiPuede } from '@/auth/permisos';
import { Combobox } from '@/components/Combobox';
import { LineaDeMoneda } from '@/components/LineaDeMoneda';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Field,
  FieldGrid,
  Input,
  NumberInput,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { Dialog, useConfirm } from '@/components/overlays';
import {
  AvisoDeConciliacion,
  useAvisoDeConciliacion,
  useBorrarConAvisoDeConciliacion,
} from '@/features/cash/aviso-de-conciliacion';
import { notify } from '@/components/toast';
import { api, apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useMoney } from '@/features/settings/useSettings';
import { todayKey } from '@/lib/today';
import { useCashAccounts, useCounterparties } from '@/features/cash/api';
import { useContacts } from '@/features/contacts/api';
import {
  ETIQUETA_MERCADERIA,
  ETIQUETA_NUEVO,
  nombreDeLinea,
  ETIQUETA_PAGO,
  useAddInvoicePayment,
  useCreateInvoice,
  useDeleteInvoice,
  usePurchaseInvoices,
  useReceiveLine,
  useSetExtraCharges,
  useUnreceiveLine,
  useVoidInvoice,
  useVoidInvoicePayment,
  type InvoiceLine,
  type PurchaseInvoice,
} from '@/features/purchases/api';
import { avisoDePrecio, preciosRealesDeLaLinea } from '@/features/purchases/precio-real';
import { avisoDeAbono } from '@/features/purchases/aviso-de-abono';
import {
  PARAM_VISTA,
  clasificarFacturas,
  vistaDesdeParam,
  type Vista,
} from '@/features/purchases/pestanas';
import { PanelDeFacturas, PestanasDeFacturas } from '@/features/purchases/PestanasDeFacturas';
import {
  CampoDeEnvio,
  SIN_ENVIO,
  envioADto,
  useUsdDelEnvio,
  type ValorDeEnvio,
} from '@/features/purchases/CampoDeEnvio';
import { useExchangeRates } from '@/features/settings/useExchangeRates';
import {
  FormularioDePago,
  estimarUsd,
  pagaEnMoneda,
  type ValorDePago,
} from '@/features/pagos/FormularioDePago';

const hoyIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-VE', { timeZone: 'UTC' });

/** "hace 1 día" / "hace 12 días". En días y nada más: sin redondeos a semanas. */
const haceCuanto = (dias: number) => `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;

/** El color del estado: lo que falta plata o mercadería se ve, lo cerrado no grita. */
const tonoPago = (p: PurchaseInvoice['status']['pago']) =>
  p === 'PAGADA' ? 'success' : p === 'PAGADA_DE_MAS' ? 'warning' : 'brand';
const tonoMercaderia = (m: PurchaseInvoice['status']['mercaderia']) =>
  m === 'RECIBIDA' ? 'success' : 'brand';

/** Lo que dice cada pestaña cuando no tiene nada. */
const VACIO_POR_VISTA: Record<Vista, string> = {
  'por-pagar': 'No tienes facturas por pagar.',
  pagadas: 'No tienes facturas pagadas.',
  anuladas: 'No tienes facturas anuladas.',
};

/**
 * FACTURAS Y ENCARGOS DE COMPRA — filamento e impresoras.
 *
 * ⚠️ **Los abonos son la plata; la recepción es la mercadería.** La pantalla
 * los muestra como DOS estados separados a propósito: una factura puede estar
 * pagada entera y sin llegar, que es lo normal cuando encargas algo.
 */
export function PurchasesPage() {
  const { money } = useMoney();
  const { data: facturas = [], isLoading } = usePurchaseInvoices();
  const [creando, setCreando] = useState<{ propuesta?: SuggestedPurchaseLine[] } | null>(null);

  // "Armar pedido con lo que falta" (Stock del mes) llega acá por el estado de
  // la navegación: la propuesta la calcula `suggestRestockLines` allá y esta
  // pantalla solo abre su diálogo ya cargado.
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const propuesta = (state as { propuesta?: SuggestedPurchaseLine[] } | null)?.propuesta;
  useEffect(() => {
    if (!propuesta?.length) return;
    setCreando({ propuesta });
    // ⚠️ El estado se limpia en el acto: si quedara, recargar la página o
    // volver atrás reabriría el diálogo con una propuesta vieja —de un cierre
    // de stock que ya no es el último— y el dueño cargaría un pedido fantasma.
    // La búsqueda (`?vista=`) se conserva: limpiar el estado no cambia de pestaña.
    navigate({ pathname, search }, { replace: true, state: null });
  }, [propuesta, pathname, search, navigate]);

  /**
   * LA PESTAÑA vive en la URL (`?vista=pagadas`): el botón «atrás» funciona y el
   * enlace se puede compartir. Por pagar es la de siempre y no ensucia la URL.
   */
  const [params, setParams] = useSearchParams();
  const vista = vistaDesdeParam(params.get(PARAM_VISTA));
  const elegirVista = (v: Vista) =>
    setParams(
      (prev) => {
        const sig = new URLSearchParams(prev);
        if (v === 'por-pagar') sig.delete(PARAM_VISTA);
        else sig.set(PARAM_VISTA, v);
        return sig;
      },
      { replace: true },
    );
  const porPestana = useMemo(() => clasificarFacturas(facturas), [facturas]);
  const enVista =
    vista === 'pagadas'
      ? porPestana.pagadas
      : vista === 'anuladas'
        ? porPestana.anuladas
        : porPestana.porPagar;

  const pendientePagar = facturas
    .filter((f) => !f.voidedAt)
    .reduce((s, f) => s + f.saldo, 0);
  const pendienteRecibir = facturas.filter((f) => !f.voidedAt && f.porRecibir > 0).length;

  /**
   * LO QUE NO LLEGÓ. `expectedAt` se guardaba desde el día uno y nadie lo
   * miraba: encargabas algo para el martes, no llegaba, y la pantalla lo
   * mostraba igual que al resto.
   *
   * ⚠️ El "hoy" se calcula ACÁ, en día LOCAL (`todayKey`), y entra como
   * parámetro: el motor es puro y no decide husos. Quién está atrasada y
   * quién no lo decide UNA función, la misma que cuenta el aviso del
   * Dashboard, así que las dos pantallas no pueden decir cosas distintas.
   */
  const atrasadas = useMemo(
    () => new Map(facturasAtrasadas(facturas, todayKey()).map((a) => [a.id, a])),
    [facturas],
  );

  /**
   * EL SALDO A FAVOR DE CADA PROVEEDOR, derivado de **estas mismas facturas**.
   *
   * ⚠️ No hay endpoint nuevo y no tiene que haberlo: cada factura ya viene con
   * su `aFavorDisponible`, y el rollup lo hace la MISMA función pura que usa el
   * servidor. Una consulta aparte sería una segunda cuenta para el mismo
   * número, y el día que una cambie la tarjeta y el modal dirían distinto.
   */
  const saldos = useMemo(() => {
    const porProveedor = new Map<string, SaldoAFavorDeProveedor>();
    for (const g of saldoAFavorPorProveedor(
      facturas.map((f) => ({
        id: f.id,
        supplierId: f.supplier?.id ?? null,
        supplierName: f.supplier?.name ?? null,
        voidedAt: f.voidedAt,
        aFavor: f.aFavor,
        aFavorDisponible: f.aFavorDisponible,
      })),
    )) {
      porProveedor.set(g.supplierId, g);
    }
    return porProveedor;
  }, [facturas]);

  /** Las facturas por id, para poder nombrar la que presta el saldo. */
  const porId = useMemo(() => new Map(facturas.map((f) => [f.id, f])), [facturas]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-8 w-1 rounded-full bg-brand-yellow shadow-glow-sm" />
          <div>
            <h1 className="font-display text-2xl font-bold">Compras</h1>
            <p className="text-sm text-muted-foreground">
              Lo que pediste, lo que abonaste y lo que falta llegar.
            </p>
          </div>
        </div>
        <Button accion="purchases.manage" variant="accent" className="w-full sm:w-auto" onClick={() => setCreando({})}>
          <Plus className="h-4 w-4" /> Nueva factura
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Falta pagar</p>
            <p className="font-display text-2xl font-bold tabular-nums">{money(pendientePagar)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Facturas esperando mercadería
            </p>
            <p className="font-display text-2xl font-bold tabular-nums">{pendienteRecibir}</p>
          </CardContent>
        </Card>
        {/* La tarjeta se pinta SIEMPRE, aunque diga 0: un cero dicho es la
            respuesta a "¿se me atrasó algo?". Si solo apareciera cuando hay
            atrasos, no habría forma de distinguir "nada atrasado" de "esta
            pantalla no lo mira", que es justo el estado del que viene. */}
        <Card className={atrasadas.size > 0 ? 'border-amber-500/50 bg-amber-500/5' : undefined}>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              No llegaron cuando dijeron
            </p>
            <p
              className={cn(
                'font-display text-2xl font-bold tabular-nums',
                atrasadas.size > 0 && 'text-amber-600 dark:text-amber-400',
              )}
            >
              {atrasadas.size}
            </p>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : facturas.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Sin facturas de compra"
          description="Carga un encargo cuando lo pidas: puedes abonarlo antes de que llegue, y meterlo al inventario cuando llegue."
        />
      ) : (
        <div className="space-y-3">
          <PestanasDeFacturas
            activa={vista}
            onCambiar={elegirVista}
            pestanas={[
              { vista: 'por-pagar', etiqueta: 'Por pagar', conteo: porPestana.porPagar.length },
              {
                vista: 'pagadas',
                etiqueta: 'Pagadas',
                conteo: porPestana.pagadas.length,
                aviso:
                  porPestana.pagadasSinLlegar > 0
                    ? `${porPestana.pagadasSinLlegar} sin llegar`
                    : undefined,
              },
              { vista: 'anuladas', etiqueta: 'Anuladas', conteo: porPestana.anuladas.length },
            ]}
          />
          <PanelDeFacturas vista={vista}>
            {enVista.length === 0 ? (
              <EmptyState icon={FileText} description={VACIO_POR_VISTA[vista]} />
            ) : (
              <ul className="space-y-3">
                {enVista.map((f) => (
                  <FacturaCard
                    key={f.id}
                    factura={f}
                    atraso={atrasadas.get(f.id) ?? null}
                    saldo={f.supplier ? (saldos.get(f.supplier.id) ?? null) : null}
                    facturaPorId={porId}
                  />
                ))}
              </ul>
            )}
          </PanelDeFacturas>
        </div>
      )}

      {creando && (
        <NuevaFactura propuesta={creando.propuesta} onClose={() => setCreando(null)} />
      )}
    </div>
  );
}

function FacturaCard({
  factura: f,
  atraso,
  saldo,
  facturaPorId,
}: {
  factura: PurchaseInvoice;
  /** `null` si ya llegó, si no se prometió fecha, o si el día no pasó todavía. */
  atraso: FacturaAtrasada | null;
  /**
   * Lo que este proveedor te debe y de qué facturas sale. `null` si la factura
   * no tiene proveedor anotado: sin nombre no hay cómo saber que es la misma
   * persona, así que ese saldo no se puede usar.
   */
  saldo: SaldoAFavorDeProveedor | null;
  /** Para nombrar por su fecha la factura que presta el saldo. */
  facturaPorId: Map<string, PurchaseInvoice>;
}) {
  const { money, unitMoney } = useMoney();
  const confirm = useConfirm();
  const anular = useVoidInvoice();
  const anularConAviso = useBorrarConAvisoDeConciliacion();
  const borrar = useDeleteInvoice();
  const deshacer = useUnreceiveLine();
  const [abonando, setAbonando] = useState(false);
  const [editandoEnvio, setEditandoEnvio] = useState(false);
  const [recibiendo, setRecibiendo] = useState<InvoiceLine | null>(null);

  const anulada = f.voidedAt != null;
  const sinHistorial = f.payments.length === 0 && f.recibido === 0;

  /**
   * ⚠️ PASADOS 3 DÍAS DESDE QUE SE CARGÓ, el texto cambia y hay que escribir
   * el motivo (2026-11-07). No lo impide —el error que se descubre al cuarto
   * día es real— pero deja de ser un click más, y el motivo queda guardado en
   * `voidReason` para poder reconstruir qué pasó.
   *
   * La regla la decide `anulacionNecesitaConfirmacion` de shared, la MISMA
   * que aplica el servidor: escrita acá, el botón y el backend se separarían
   * el día que el plazo cambie. Y el servidor igual rechaza sin la marca, así
   * que esto es la explicación, no el candado.
   */
  const fueraDePlazo = anulacionNecesitaConfirmacion(f.createdAt ?? '', new Date());

  const pedirAnular = async () => {
    const ok = await confirm({
      title: '¿Anular esta factura?',
      description: fueraDePlazo
        ? `Esta compra se cargó hace más de ${DIAS_PARA_ANULAR_SIN_CONFIRMAR} días: anularla ahora cambia números que ya diste por buenos. Queda marcada como anulada y sus abonos salen de la Caja.`
        : 'Queda en la lista marcada como anulada y sus abonos salen de la Caja.',
      confirmLabel: fueraDePlazo ? 'Anular igual' : 'Anular',
      tone: 'destructive',
    });
    if (!ok) return;
    // ⚠️ El OTRO candado blando: anular una factura mueve los abonos de la Caja,
    // así que si cae dentro de una conciliación el servidor contesta 400. Se
    // responde con una SEGUNDA confirmación, no con un toast sin salida.
    await anularConAviso({
      enviar: (confirmoConciliacion) =>
        anular.mutateAsync({
          id: f.id,
          reason: 'Anulada desde la pantalla',
          confirmoFueraDePlazo: fueraDePlazo,
          confirmoConciliacion,
        }),
      alGuardar: () => notify.success('Factura anulada'),
      etiqueta: 'Anular igual',
    });
  };

  /**
   * ⚠️ La confirmación dice QUÉ va a pasar, en palabras del dueño: un "¿estás
   * seguro?" pelado no deja decidir. Y aclara las dos cosas que NO pasan —la
   * plata no se mueve y la ficha se queda—, porque las dos son lo que uno
   * teme al apretar.
   */
  const pedirDeshacer = async (l: InvoiceLine) => {
    const queEs = nombreDeLinea(l) ?? 'esta línea';
    const ok = await confirm({
      title: `¿Deshacer la recepción de ${queEs}?`,
      description:
        'Lo último que entró de esta línea vuelve atrás: sale del inventario y su compra se borra de Gastos. ' +
        'La plata NO se mueve (lo que salió fueron los abonos de la factura) y la ficha del catálogo se queda, ' +
        'porque puede estar usada en una cotización o un encargo.',
      confirmLabel: 'Deshacer recepción',
      tone: 'destructive',
    });
    if (!ok) return;
    deshacer.mutate(
      { id: f.id, lineId: l.id },
      {
        onSuccess: () => notify.success('Recepción deshecha'),
        onError: (e) => notify.error(apiErrorMessage(e)),
      },
    );
  };

  const pedirBorrar = async () => {
    const ok = await confirm({
      title: '¿Borrar esta factura?',
      description: 'No tiene abonos ni mercadería recibida, así que no deja rastro.',
      confirmLabel: 'Borrar',
      tone: 'destructive',
    });
    if (ok) borrar.mutate(f.id, { onError: (e) => notify.error(apiErrorMessage(e)) });
  };

  return (
    <li>
      <Card className={cn(anulada && 'opacity-60', atraso && 'border-amber-500/50 bg-amber-500/5')}>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {/* ⚠️ El CÓDIGO PROPIO primero: es la identidad de la compra acá
                  adentro. El número del proveedor va abajo y DICE que es suyo:
                  antes era lo único que había y una compra sin papel quedaba
                  sin nombre. */}
              <p className="font-semibold">
                <span className="font-mono">{codigoDeCompra(f.code)}</span>
                {' · '}
                {f.supplier?.name ?? 'Sin proveedor'}
              </p>
              <p className="text-xs text-muted-foreground">
                {fecha(f.date)}
                {f.reference && ` · N.º del proveedor: ${f.reference}`}
                {/* Con la factura atrasada el día lo dice el renglón de abajo, que
                    además dice hace cuánto: repetirlo acá como "llega" es la misma
                    fecha dos veces y en el tiempo verbal equivocado. */}
                {f.expectedAt && !atraso && ` · llega ${fecha(f.expectedAt)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {anulada ? (
                <Badge variant="outline">Anulada</Badge>
              ) : (
                <>
                  <Badge variant={tonoPago(f.status.pago)}>{ETIQUETA_PAGO[f.status.pago]}</Badge>
                  <Badge variant={tonoMercaderia(f.status.mercaderia)}>
                    {ETIQUETA_MERCADERIA[f.status.mercaderia]}
                  </Badge>
                  {atraso && <Badge variant="warning">Atrasada</Badge>}
                </>
              )}
            </div>
          </div>

          {/* ⚠️ Dice HACE CUÁNTO y CUÁNTO falta, no solo que está atrasada: con
              un "revisa esta factura" a secas hay que abrirla para saber si
              son dos días o tres semanas, y un aviso que obliga a investigar se
              deja para después. */}
          {atraso && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
              <AlertTriangle
                aria-hidden
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              />
              <span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  No llegó: la esperabas {haceCuanto(atraso.diasDeAtraso)}.
                </span>{' '}
                <span className="text-muted-foreground">
                  Quedó para el {fecha(atraso.expectedAt)} y faltan {atraso.porRecibir}{' '}
                  {atraso.porRecibir === 1 ? 'unidad' : 'unidades'}. Pregunta al proveedor
                  antes de volver a encargar.
                </span>
              </span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span>
              Total <strong className="tabular-nums">{money(f.total)}</strong>
            </span>
            <span className="text-muted-foreground">
              Abonado <span className="tabular-nums">{money(f.pagado)}</span>
            </span>
            <span>
              Falta <strong className="tabular-nums text-brand-yellow-ink">{money(f.saldo)}</strong>
            </span>
            {/* ÁMBAR y no rojo: pagar de más NO es un error. Genera saldo a
                favor, que es una función que la app soporta a propósito (se
                usa desde "Abonar"). Es un hecho consumado y legítimo: "mira
                esto", no "algo se rompió".
                ⚠️ **Y va en PÍLDORA, no en texto suelto como los otros avisos
                ámbar.** Medido en pantalla el 2026-10-11: en este renglón el
                vecino de al lado es `Falta` con `text-brand-yellow-ink`, que
                en claro es `rgb(153,102,0)` contra el `rgb(147,95,6)` del
                ámbar — el MISMO color a simple vista (1.04:1 entre los dos).
                En texto suelto la frase se fundía con la cifra de `Falta` y
                el aviso desaparecía; en rojo se distinguía. El borde y el
                fondo lo separan por FORMA y no por tono, así que el aviso se
                ve sin volver al rojo (que diría "algo se rompió") y sin
                tocar el oro de marca. Si algún día se pinta de ámbar otra
                cosa de este renglón, revisar esto. */}
            {f.aFavor > 0 && (
              <span className="rounded-md border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs text-warning">
                Pagaste {money(f.aFavor)} de más
                {/* ⚠️ Lo pagado de más es un HECHO y no se mueve; lo que importa
                    para actuar es cuánto QUEDA. Decir solo el primero ofrece
                    plata que tal vez ya se usó. */}
                {f.aFavorDisponible !== f.aFavor &&
                  ` · quedan ${money(f.aFavorDisponible)} sin usar`}
              </span>
            )}
          </div>

          {/* EL ENVÍO / OTROS CARGOS: ya está DENTRO del total de arriba; se dice
              aparte para que el total no parezca no cuadrar con las líneas. */}
          {!anulada && (
            <LineaDeEnvio factura={f} onEditar={() => setEditandoEnvio(true)} />
          )}
          {editandoEnvio && <EditarEnvio factura={f} onClose={() => setEditandoEnvio(false)} />}

          {/* ⚠️ **CUÁNTO TE DEBE ESTE PROVEEDOR**, de todas sus facturas, y la
              puerta para usarlo. Sin esto el saldo a favor existe en la base y
              no hay desde dónde gastarlo: el dueño tendría que acordarse de que
              una factura vieja quedó pagada de más. */}
          {!anulada && saldo && saldo.disponible > 0 && (
            <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-sm">
              <strong>{saldo.supplierName} te debe {money(saldo.disponible)}</strong> de facturas
              que pagaste de más.{' '}
              <span className="text-muted-foreground">
                {f.saldo > 0
                  ? 'Puedes usarlo al abonar esta factura: en “Abonar”, elige tomarlo del saldo a favor.'
                  : 'Úsalo al abonar otra factura de este proveedor: la plata ya salió, así que no vuelve a mover la caja.'}
              </span>
            </p>
          )}

          <ul className="space-y-1 rounded-xl border border-border/70 p-2 text-sm">
            {f.lines.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  {nombreDeLinea(l)}
                  {/* ⚠️ Decir QUÉ va a nacer: el nombre no alcanza, y era justo
                      la pregunta que la pantalla no hacía. */}
                  {l.nombreNuevo &&
                    l.nuevoTipo &&
                    !l.materialName &&
                    !l.printerName &&
                    !l.componentName && (
                    <Badge variant="outline" className="ml-1.5">
                      {ETIQUETA_NUEVO[l.nuevoTipo]}
                    </Badge>
                  )}
                  <span className="text-muted-foreground">
                    {' '}
                    · {l.quantity} × {unitMoney(l.unitPrice)}
                    {/* El precio de arriba es el NETO; de dónde sale se dice al
                        lado, para que «$20» no parezca un error de una factura
                        que dice «$25». */}
                    {l.listPrice != null && l.discountType && l.discountValue != null && (
                      <span className="ml-1 whitespace-nowrap text-xs">
                        (lista {unitMoney(l.listPrice)} −{' '}
                        {l.discountType === 'PERCENT'
                          ? `${l.discountValue} %`
                          : unitMoney(l.discountValue)}
                        )
                      </span>
                    )}
                  </span>
                  {/* ⚠️ EL PRECIO QUE TE COBRARON, cuando no es el que pediste.
                      Cambia el total de la factura: sin decirlo, el número de
                      arriba se mueve y nadie sabe por qué. Las entregas que
                      llegaron a lo pactado no se repiten acá. */}
                  {preciosRealesDeLaLinea(l).map((r) => (
                    <span
                      key={r.unitPrice}
                      className="ml-1.5 whitespace-nowrap text-xs text-brand-yellow-ink"
                      title="El proveedor te cobró otro precio al entregar. El total de la factura usa este."
                    >
                      · te cobraron {r.quantity} × {unitMoney(r.unitPrice)}
                    </span>
                  ))}
                </span>
                <span className="flex items-center gap-2">
                  <span
                    className={
                      l.porRecibir > 0 ? 'text-xs text-brand-yellow-ink' : 'text-xs text-muted-foreground'
                    }
                  >
                    {l.porRecibir > 0 ? `faltan ${l.porRecibir}` : 'completa'}
                  </span>
                  {!anulada && l.porRecibir > 0 && (
                    <Button accion="purchases.manage" variant="outline" size="sm" onClick={() => setRecibiendo(l)}>
                      <PackageCheck className="h-4 w-4" /> Recibir
                    </Button>
                  )}
                  {/* ⚠️ LA SALIDA. Sin esto, una línea recibida por error no se
                      podía corregir por ninguna puerta: el gasto no se toca
                      desde Gastos y la factura no se puede editar ni anular. */}
                  {!anulada && l.received > 0 && (
                    <Button
                      accion="purchases.manage"
                      variant="ghost"
                      size="sm"
                      disabled={deshacer.isPending}
                      onClick={() => pedirDeshacer(l)}
                    >
                      <Undo2 className="h-4 w-4" /> Deshacer recepción
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>

          {f.payments.length > 0 && <Abonos factura={f} />}

          {!anulada && (
            <div className="flex flex-wrap justify-end gap-2">
              {sinHistorial ? (
                <Button accion="purchases.manage" variant="ghost" size="sm" onClick={pedirBorrar}>
                  <Trash2 className="h-4 w-4" /> Borrar
                </Button>
              ) : (
                <Button accion="purchases.manage" variant="ghost" size="sm" onClick={pedirAnular}>
                  Anular
                </Button>
              )}
              <Button accion="purchases.manage" variant="accent" size="sm" onClick={() => setAbonando(true)}>
                Abonar
              </Button>
            </div>
          )}
          {anulada && f.voidReason && (
            <p className="text-xs text-muted-foreground">Anulada: {f.voidReason}</p>
          )}
        </CardContent>
      </Card>

      {abonando && (
        <Abonar
          factura={f}
          saldo={saldo}
          facturaPorId={facturaPorId}
          onClose={() => setAbonando(false)}
        />
      )}
      {recibiendo && (
        <Recibir factura={f} linea={recibiendo} onClose={() => setRecibiendo(null)} />
      )}
    </li>
  );
}

function Abonos({ factura: f }: { factura: PurchaseInvoice }) {
  const { money } = useMoney();
  const confirm = useConfirm();
  const anular = useVoidInvoicePayment();
  const anularConAviso = useBorrarConAvisoDeConciliacion();

  /** Mismo plazo que la factura, contado desde que se cargó ESTE abono. */
  const pedirAnular = async (id: string, monto: number, cargadoEl: string | null) => {
    const fueraDePlazo = anulacionNecesitaConfirmacion(cargadoEl ?? '', new Date());
    const ok = await confirm({
      title: `¿Anular el abono de ${money(monto)}?`,
      description: fueraDePlazo
        ? `Este abono se cargó hace más de ${DIAS_PARA_ANULAR_SIN_CONFIRMAR} días: anularlo ahora mueve la Caja de un período que ya diste por cerrado. Queda tachado en el historial, no se borra.`
        : 'Queda tachado en el historial y la plata vuelve a la Caja. No se borra.',
      confirmLabel: fueraDePlazo ? 'Anular igual' : 'Anular',
      tone: 'destructive',
    });
    if (!ok) return;
    // ⚠️ Mismo criterio que anular la factura: el candado de conciliación es
    // otro candado y lo contesta una SEGUNDA confirmación.
    await anularConAviso({
      enviar: (confirmoConciliacion) =>
        anular.mutateAsync({
          id: f.id,
          paymentId: id,
          reason: 'Anulado desde la pantalla',
          confirmoFueraDePlazo: fueraDePlazo,
          confirmoConciliacion,
        }),
      etiqueta: 'Anular igual',
    });
  };

  return (
    <ul className="space-y-1 text-xs">
      {f.payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-2">
          <span className={p.voidedAt ? 'tabular-nums line-through opacity-60' : 'tabular-nums'}>
            {money(p.amount)}
          </span>
          {/* ⚠️ Lo que se pagó de verdad en Bs y la tasa, nunca USD × tasa. */}
          <LineaDeMoneda
            abono={p}
            className={
              p.voidedAt ? 'tabular-nums line-through opacity-60' : 'tabular-nums text-muted-foreground'
            }
          />
          <span className="text-muted-foreground">{fecha(p.date)}</span>
          {/* ⚠️ Un abono tomado del saldo NO salió de ninguna cuenta. Decir "la
              caja" ahí sería contar la misma plata dos veces en el renglón que
              se lee para saber de dónde salió. */}
          <Badge variant="outline">
            {p.tomadoDeFacturaId ? 'Del saldo a favor' : (p.counterparty?.name ?? 'La caja')}
          </Badge>
          {p.voidedAt ? (
            <Badge variant="outline">Anulado</Badge>
          ) : (
            <SiPuede accion="purchases.manage"><button
              type="button"
              className="text-destructive underline-offset-2 hover:underline"
              onClick={() => pedirAnular(p.id, p.amount, p.createdAt)}
            >
              anular
            </button></SiPuede>
          )}
        </li>
      ))}
    </ul>
  );
}

function Abonar({
  factura: f,
  saldo,
  facturaPorId,
  onClose,
}: {
  factura: PurchaseInvoice;
  saldo: SaldoAFavorDeProveedor | null;
  facturaPorId: Map<string, PurchaseInvoice>;
  onClose: () => void;
}) {
  const { money } = useMoney();
  const { data: contrapartes = [] } = useCounterparties();
  const { data: cuentas = [] } = useCashAccounts();
  const { data: tasasData } = useExchangeRates();
  const abonar = useAddInvoicePayment();
  const conciliacion = useAvisoDeConciliacion();
  /**
   * El formulario de pago es compartido (`features/pagos`). `accountId` en
   * `''` = sin decir de qué cuenta salió (no se inventa una por defecto).
   */
  const [valor, setValor] = useState<ValorDePago>({
    date: hoyIso(),
    amount: f.saldo,
    currencyLabel: '',
    amountForeign: 0,
    counterpartyId: '',
    accountId: '',
    refundable: true,
    note: '',
  });
  const cambiar = (cambio: Partial<ValorDePago>) => setValor((v) => ({ ...v, ...cambio }));
  const { amount, note } = valor;
  /** `''` = con plata. Si no, la factura de la que sale el saldo a favor. */
  const [tomadoDe, setTomadoDe] = useState('');

  /**
   * ⚠️ **Una factura no se paga con su propio saldo a favor**: subiría lo
   * pagado sin que entrara plata, financiado por su propio sobrepago. El
   * servidor lo rechaza igual; sacarlo de la lista evita ofrecer un error.
   */
  const origenes = (saldo?.facturas ?? [])
    .filter((o) => o.id !== f.id)
    .map((o) => ({
      ...o,
      // La factura siempre está en el mapa (el saldo salió de esa misma lista),
      // pero sin fecha el renglón diría "Invalid Date" en vez de fallar fuerte.
      etiqueta: facturaPorId.has(o.id)
        ? `la factura del ${fecha(facturaPorId.get(o.id)!.date)}`
        : 'otra factura',
    }));
  const origen = origenes.find((o) => o.id === tomadoDe) ?? null;
  const conSaldo = origen != null;

  /**
   * Al elegir el saldo, el monto se recorta a lo que de verdad hay: el default
   * es lo que falta de ESTA factura, que puede ser más. Dejarlo en rojo
   * esperando que el dueño lo corrija a mano es ofrecerle un error.
   */
  const elegirOrigen = (id: string) => {
    setTomadoDe(id);
    const elegido = origenes.find((o) => o.id === id);
    // ⚠️ El saldo a favor es en USD: el contrato PROHÍBE la moneda con él, así
    // que elegirlo apaga la que hubiera elegido antes.
    cambiar({
      currencyLabel: '',
      amountForeign: 0,
      amount: elegido
        ? Math.min(f.saldo > 0 ? f.saldo : elegido.disponible, elegido.disponible)
        : f.saldo,
    });
  };

  const enMoneda = pagaEnMoneda(valor, conSaldo);
  const tasaElegida = (tasasData?.rates ?? []).find((r) => r.label === valor.currencyLabel);
  const usdEstimado = enMoneda ? estimarUsd(valor.amountForeign, tasaElegida?.rate) : null;
  /** Lo que se compara contra el saldo: el USD, o su estimación si se paga en otra moneda. */
  const montoUsd = enMoneda ? (usdEstimado ?? 0) : amount;

  /**
   * QUÉ AVISAR SOBRE EL MONTO — una sola decisión, pura y testeada
   * (`features/purchases/aviso-de-abono.ts`).
   *
   * ⚠️ Eran TRES condiciones independientes escritas en el JSX, y una
   * combinación no caía en ninguna: tomar del saldo a favor **más de lo que
   * esta factura debe**. Es legítimo —la plata ni se pierde ni se inventa— pero
   * el saldo SALTA de una factura a la otra, y eso pasaba en silencio.
   */
  const aviso = avisoDeAbono({
    monto: montoUsd,
    falta: f.saldo,
    // `null` = con plata. No es lo mismo que un origen con 0 disponible.
    disponible: origen ? origen.disponible : null,
  });

  /**
   * ⚠️ El aviso de conciliación va DENTRO del diálogo, con «Guardar igual» (ver
   * `features/cash/aviso-de-conciliacion`). Un abono tomado del SALDO A FAVOR
   * no pasa por el candado —no mueve la caja—, así que ahí el flag viaja y el
   * servidor no lo mira: no hace falta un caso aparte.
   *
   * `mutateAsync` y no `mutate`: el hook necesita la promesa para reconocer el
   * 400 y poder reenviar lo mismo con la confirmación.
   */
  const guardar = () =>
    conciliacion.intentar({
      enviar: (confirmoConciliacion) =>
        abonar.mutateAsync({
          confirmoConciliacion,
          id: f.id,
          date: valor.date,
          // ⚠️ EN OTRA MONEDA viaja SOLO el par {currencyLabel, amountForeign}: ni
          // la tasa ni un `amount` calculado acá. El servidor busca la tasa por el
          // nombre y deriva el USD; si viajaran, el cliente elegiría cuánto vale
          // lo que pagó.
          ...(enMoneda
            ? { currencyLabel: valor.currencyLabel, amountForeign: valor.amountForeign }
            : { amount }),
          // ⚠️ Un abono tomado del saldo no lo paga nadie: mandar contraparte
          // junto con el origen es 400 (el schema lo rechaza), y con razón —la
          // Caja le quedaría debiendo plata que no puso.
          counterpartyId: conSaldo ? null : valor.counterpartyId || null,
          // «¿Se te devuelve?» solo significa algo con contraparte.
          ...(!conSaldo && valor.counterpartyId ? { refundable: valor.refundable } : {}),
          // ⚠️ Mismo criterio: con el saldo a favor no salió de ninguna cuenta
          // (el schema lo rechaza con 400).
          accountId: conSaldo ? null : valor.accountId || null,
          note: note.trim() || null,
          tomadoDeFacturaId: tomadoDe || null,
        }),
      alGuardar: () => {
        notify.success(conSaldo ? 'Abonado con el saldo a favor' : 'Abono registrado');
        onClose();
      },
    });

  return (
    <Dialog open onOpenChange={(a) => !a && onClose()} title="Abonar a la factura">
      <div className="space-y-3">
        <FormularioDePago
          valor={valor}
          onChange={cambiar}
          contrapartes={contrapartes}
          cuentas={cuentas}
          soloUsd={conSaldo}
          hintMonto={
            conSaldo
              ? `Falta ${money(f.saldo)} · hay ${money(origen.disponible)} a favor`
              : `Falta ${money(f.saldo)}`
          }
          ranuraDeOrigen={
            /* ⚠️ **CON QUÉ SE PAGA**, y son dos cosas distintas: plata que sale
               ahora, o el saldo a favor —plata que YA salió cuando se pagó de
               más—. Solo aparece si el proveedor tiene saldo: un desplegable
               con una sola opción es ruido. */
            origenes.length > 0 && (
              <Field
                label="¿Con qué lo pagas?"
                hint={`${saldo?.supplierName} te debe ${money(saldo?.disponible ?? 0)}.`}
              >
                <Select value={tomadoDe} onChange={(e) => elegirOrigen(e.target.value)}>
                  <option value="">Con plata</option>
                  {origenes.map((o) => (
                    <option key={o.id} value={o.id}>
                      Del saldo a favor de {o.etiqueta} ({money(o.disponible)})
                    </option>
                  ))}
                </Select>
              </Field>
            )
          }
        />
        {/* ⚠️ Lo que hay que decir no es "se usa el saldo": es que **la caja no
            se mueve**. Un abono que baja la deuda sin bajar el saldo se lee como
            un error si nadie explica por qué. */}
        {conSaldo && (
          <p className="rounded-lg border border-border/70 bg-muted/30 p-2 text-xs">
            Esto <strong>no mueve la caja</strong>: esa plata ya salió cuando pagaste esa factura de
            más. Baja lo que le debes a {saldo?.supplierName} y baja su saldo a favor.
          </p>
        )}
        {/* Lo único que NO se puede: el servidor lo rechaza igual. Es el aviso
            que además apaga el botón. */}
        {aviso?.clase === 'SIN_SALDO' && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs">
            Esa factura tiene {money(aviso.disponible)} de saldo a favor y estás usando{' '}
            {money(aviso.tomado)}. Baja el monto o abónalo con plata.
          </p>
        )}
        {/* ÁMBAR, no rojo: se guarda igual. El rojo de arriba es el único que
            frena (ver la regla en `index.css`). */}
        {aviso?.clase === 'PAGA_DE_MAS' && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs">
            Estás abonando {money(aviso.deMas)} más de lo que falta. Se registra igual —la plata
            salió— y queda marcado como pagado de más.
          </p>
        )}
        {/* ⚠️ **EL SALDO QUE SALTA DE UNA FACTURA A LA OTRA.** Tomas $15 de
            saldo y los aplicas donde debes $5: paga los $5 y los $10 quedan a
            favor en ESTA factura. Se puede —la plata ni se pierde ni se
            inventa— y por eso NO bloquea; lo que no puede pasar es que ocurra
            sin que el dueño vea cuánto va a quedar a favor en la factura nueva.
            Mismo estilo que el aviso de "pagado de más" de arriba, que también
            es legítimo y también deja guardar: los dos van en ÁMBAR, que es
            justo lo que los distingue del de `SIN_SALDO`. */}
        {aviso?.clase === 'SALDO_QUE_SALTA' && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-xs">
            {aviso.yaEstabaPaga ? (
              <>
                Esta factura ya está paga, así que los {money(aviso.quedaAFavor)} que tomes quedan
                enteros a favor en ELLA.
              </>
            ) : (
              <>
                Estás tomando {money(aviso.tomado)} y a esta factura le faltan{' '}
                {money(aviso.falta)}: los {money(aviso.quedaAFavor)} de diferencia quedan a favor en
                ESTA factura.
              </>
            )}{' '}
            Se registra igual —no se pierde nada, el saldo pasa de una factura a la otra— pero vas a
            tener que volver a usarlo desde acá. Baja el monto si no era eso lo que querías.
          </p>
        )}
        <AvisoDeConciliacion
          aviso={conciliacion.aviso}
          confirmando={conciliacion.confirmando}
          onConfirmar={conciliacion.confirmar}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="accent"
            onClick={guardar}
            // ⚠️ El ÚNICO aviso que bloquea es `SIN_SALDO`: los otros dos son
            // operaciones legítimas y apagar el botón las convertiría en una
            // guarda que corta.
            disabled={
              abonar.isPending ||
              (enMoneda ? valor.amountForeign <= 0 : amount <= 0) ||
              aviso?.clase === 'SIN_SALDO'
            }
          >
            {abonar.isPending ? 'Guardando…' : conSaldo ? 'Usar el saldo' : 'Abonar'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Recibir({
  factura: f,
  linea: l,
  onClose,
}: {
  factura: PurchaseInvoice;
  linea: InvoiceLine;
  onClose: () => void;
}) {
  const { money, unitMoney } = useMoney();
  const recibir = useReceiveLine();
  const [quantity, setQuantity] = useState(l.porRecibir);
  const [date, setDate] = useState(hoyIso());
  const [rollGrams, setRollGrams] = useState(1000);
  /**
   * EL PRECIO QUE TE COBRARON. Arranca en el que pediste, que es el caso normal.
   *
   * ⚠️ `number | null` y **sin `NumberInput`**: ese mapea el campo vacío a 0, y
   * entonces borrar el precio registraría la entrega **como si te la hubieran
   * regalado** —y 0 es un precio válido de verdad, así que nada lo frenaría—.
   * Vacío significa "no informo nada": no viaja en el cuerpo y el servidor usa
   * el de la línea.
   */
  const [precio, setPrecio] = useState<number | null>(l.unitPrice);
  /** Lo que se va a cobrar de verdad: sin precio informado, el pedido. */
  const precioEfectivo = precio ?? l.unitPrice;
  /** La parte del envío por unidad: el servidor la suma al monto de la compra. */
  const envioPorUnidad = l.cargoPorUnidad ?? 0;
  const aviso = avisoDePrecio(l.unitPrice, precio, quantity);
  /**
   * ⚠️ Los gramos son del ROLLO: solo se preguntan si lo que nace es filamento.
   * Una impresora nace con el precio de la compra y nada más; sus horas de vida
   * y su consumo se corrigen desde el catálogo.
   */
  const fichaNueva = l.materialId == null && l.printerId == null && l.componentId == null;
  const nacerollo = fichaNueva && l.nuevoTipo === 'MATERIAL';

  const guardar = () =>
    recibir.mutate(
      {
        id: f.id,
        lineId: l.id,
        quantity,
        date,
        // Vacío = no se informa nada y manda el de la línea.
        ...(precio != null ? { unitPrice: precio } : {}),
        ...(nacerollo ? { rollGrams } : {}),
      },
      {
        onSuccess: () => {
          notify.success(quantity === l.porRecibir ? 'Llegó completa' : `Entraron ${quantity}`);
          onClose();
        },
        onError: (e) => notify.error(apiErrorMessage(e)),
      },
    );

  return (
    <Dialog open onOpenChange={(a) => !a && onClose()} title="Recibir mercadería">
      <div className="space-y-3">
        <p className="text-sm">
          <strong>{nombreDeLinea(l)}</strong>
          {fichaNueva && l.nuevoTipo && (
            <Badge variant="outline" className="ml-1.5">
              {ETIQUETA_NUEVO[l.nuevoTipo]}
            </Badge>
          )}
          <span className="text-muted-foreground">
            {' '}
            · pediste {l.quantity}, ya llegaron {l.received}
          </span>
        </p>
        <FieldGrid>
          <Field label="¿Cuántos llegaron?" required hint={`Faltan ${l.porRecibir}`}>
            <NumberInput
              value={quantity}
              onChange={(n) => setQuantity(Math.max(1, Math.min(Math.floor(n), l.porRecibir)))}
            />
          </Field>
          <Field label="Fecha" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field
            label="¿A cuánto te lo cobraron? (USD)"
            hint={`Pediste a ${unitMoney(l.unitPrice)} por unidad. Si llegó a ese precio, déjalo así.${
              envioPorUnidad > 0
                ? ` Encima va ${unitMoney(envioPorUnidad)} por unidad del envío de la factura.`
                : ''
            }`}
          >
            {/* ⚠️ Acá NO va `NumberInput`: mapea el campo vacío a 0 y la entrega
                quedaría registrada como regalada. Vacío = no informo nada. */}
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder={String(l.unitPrice)}
              value={precio ?? ''}
              onChange={(e) => {
                const t = e.target.value;
                if (t.trim() === '') return setPrecio(null);
                const n = Number(t);
                if (!Number.isNaN(n)) setPrecio(Math.max(0, n));
              }}
            />
          </Field>
        </FieldGrid>
        {/* ⚠️ EL AVISO. Un precio distinto cambia el TOTAL de la factura, así que
            no puede pasar en silencio: el dueño tiene que poder decidir antes de
            guardar si se equivocó de tecla o si el proveedor le cobró otra cosa. */}
        {aviso && (
          <p className="rounded-lg border border-brand-yellow/50 bg-brand-yellow/10 p-2 text-xs">
            <strong className="text-brand-yellow-ink">
              Te {aviso.masCaro ? 'cobraron más' : 'cobraron menos'} de lo que pediste:{' '}
              {unitMoney(Math.abs(aviso.porUnidad))} {aviso.masCaro ? 'más' : 'menos'} por unidad.
            </strong>{' '}
            Esta entrega {aviso.masCaro ? 'suma' : 'resta'} {money(Math.abs(aviso.enEstaEntrega))} al
            total de la factura. La línea sigue pidiendo a {unitMoney(l.unitPrice)}: lo que falta llegar
            se cuenta a ese precio.
          </p>
        )}
        {nacerollo && (
          <Field
            label="Gramos del rollo"
            hint="La ficha se crea ahora. Marca, tipo y color los corriges después desde Stock del mes."
          >
            <NumberInput value={rollGrams} onChange={(n) => setRollGrams(Math.max(1, Math.floor(n)))} />
          </Field>
        )}
        {fichaNueva && l.nuevoTipo === 'PRINTER' && (
          <p className="rounded-lg border border-border/70 bg-background/30 p-2 text-xs text-muted-foreground">
            La impresora se crea ahora con el precio de la compra. Las horas de vida útil y el
            consumo los corriges después desde Catálogos → Impresoras.
          </p>
        )}
        <p className="rounded-lg border border-border/70 bg-background/30 p-2 text-xs text-muted-foreground">
          Entra al inventario como una compra de{' '}
          <strong>{money(quantity * (precioEfectivo + envioPorUnidad))}</strong>
          {envioPorUnidad > 0 && ' (con su parte del envío)'}. La plata ya se contó al abonar: el
          saldo de la Caja no se mueve.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="accent" onClick={guardar} disabled={recibir.isPending || quantity <= 0}>
            {recibir.isPending ? 'Guardando…' : 'Recibir'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

type Borrador = {
  tipo: 'material' | 'printer' | 'component' | 'nuevo';
  id: string;
  nombre: string;
  /** Solo cuenta con `tipo: 'nuevo'`: qué ficha va a nacer al recibir. */
  nuevoTipo: NuevoTipo;
  quantity: number;
  /**
   * `null` = EN BLANCO, y el formulario lo pide antes de dejar guardar.
   *
   * ⚠️ No es lo mismo que 0: una propuesta armada con lo que falta deja en
   * blanco el precio de la ficha que nunca se compró, porque proponer 0 sería
   * cargar la compra como si el rollo fuera gratis.
   */
  unitPrice: number | null;
  /**
   * EL DESCUENTO por unidad, sobre `unitPrice` (que entonces es el precio de
   * LISTA). `null` o 0 = sin descuento. El neto lo calcula el servidor; acá se
   * muestra con la MISMA función (`precioNetoConDescuento`).
   */
  descuentoTipo: TipoDeDescuento;
  descuento: number | null;
  /**
   * RECARGA o CON CARRETE, como lo dice la factura.
   *
   * ⚠️ **Arranca VACÍO, y es la única oportunidad de ponerlo.** El gasto nace
   * al recibir y después no se puede corregir ni desde Gastos ni desde Compras
   * de filamento. Aun así no se preselecciona nada: `''` se guarda como `null`
   * ("el proveedor no lo dijo"), y elegir por el dueño sería afirmar lo que
   * nadie afirmó — el `DEFAULT 'BUSINESS'` de `paidBy` otra vez.
   */
  refill: string;
  /**
   * MARCA, TIPO Y COLOR de la ficha de filamento que va a nacer.
   *
   * ⚠️ **El tipo es OBLIGATORIO** (lo exige el contrato) porque una ficha sin
   * tipo queda FUERA del precio de cotización: `preciosPorTipo` la saltea y la
   * calculadora cotiza sin contar lo que costó ese rollo, sin avisar. Marca y
   * color son opcionales: vacíos no rompen ninguna cuenta.
   */
  marca: string;
  tipoFilamento: string;
  color: string;
};

const LINEA_VACIA: Borrador = {
  tipo: 'material',
  id: '',
  nombre: '',
  nuevoTipo: 'MATERIAL',
  quantity: 1,
  unitPrice: 0,
  descuentoTipo: 'AMOUNT',
  descuento: null,
  refill: '',
  marca: '',
  tipoFilamento: '',
  color: '',
};

/** ¿La línea lleva descuento? Vacío o 0 no es un descuento. */
const conDescuento = (l: Borrador) => l.descuento != null && l.descuento !== 0;

/**
 * El NETO por unidad que se va a guardar. Es solo para MOSTRARLO: el que manda
 * lo calcula el servidor con la misma función de shared.
 */
const netoDeBorrador = (l: Borrador): number | null => {
  if (l.unitPrice == null) return null;
  if (!conDescuento(l)) return l.unitPrice;
  return precioNetoConDescuento(l.unitPrice, l.descuentoTipo, l.descuento ?? 0);
};

/**
 * Qué está mal en el descuento, con el MISMO texto que daría el servidor.
 *
 * ⚠️ No se reescriben las reglas acá: se le pregunta al contrato
 * (`PurchaseInvoiceLineSchema`) con una línea mínima. Con las reglas copiadas,
 * el día que una cambie el botón dejaría guardar algo que el servidor rechaza.
 */
const problemaDeDescuento = (l: Borrador): string | null => {
  if (!conDescuento(l) || l.unitPrice == null) return null;
  const r = PurchaseInvoiceLineSchema.safeParse({
    materialId: 'x',
    quantity: 1,
    listPrice: l.unitPrice,
    discountType: l.descuentoTipo,
    discountValue: l.descuento,
  });
  if (r.success) return null;
  const delDescuento = r.error.issues.find((i) => i.path[0] === 'discountValue');
  return (delDescuento ?? r.error.issues[0]).message;
};

/**
 * La propuesta de "armar el pedido con lo que falta" (Stock del mes) traducida
 * a líneas del formulario. La decide `suggestRestockLines` en shared; acá solo
 * se cambia de forma.
 */
const borradoresDePropuesta = (lineas: SuggestedPurchaseLine[]): Borrador[] =>
  lineas.map((l) => ({
    tipo: 'material' as const,
    id: l.materialId,
    nombre: '',
    nuevoTipo: 'MATERIAL' as const,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    descuentoTipo: 'AMOUNT' as const,
    descuento: null,
    // La propuesta la arma el stock, no el proveedor: nadie dijo todavía si
    // va a venir con carrete. Y sus líneas son fichas del catálogo, que ya
    // tienen marca, tipo y color: estos campos no van.
    refill: '',
    marca: '',
    tipoFilamento: '',
    color: '',
  }));

function NuevaFactura({
  onClose,
  propuesta,
}: {
  onClose: () => void;
  /**
   * El pedido armado con lo que falta (Stock del mes). Vacío o ausente = una
   * factura nueva en blanco, como siempre.
   */
  propuesta?: SuggestedPurchaseLine[];
}) {
  const { money } = useMoney();
  const crear = useCreateInvoice();
  const { data: contactos = [] } = useContacts();
  const proveedores = contactos.filter((c) => c.type === 'SUPPLIER');
  const { data: materiales = [] } = useQuery({
    queryKey: ['materials'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/materials')).data,
  });
  const { data: impresoras = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/printers')).data,
  });
  const { data: insumos = [] } = useQuery({
    queryKey: ['components'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/components')).data,
  });

  const [date, setDate] = useState(hoyIso());
  const [expectedAt, setExpectedAt] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [reference, setReference] = useState('');
  const [envio, setEnvio] = useState<ValorDeEnvio>(SIN_ENVIO);
  const usdDelEnvio = useUsdDelEnvio(envio);
  const [lineas, setLineas] = useState<Borrador[]>(() =>
    propuesta?.length ? borradoresDePropuesta(propuesta) : [{ ...LINEA_VACIA }],
  );
  const esPropuesta = !!propuesta?.length;
  const faltantes = propuesta?.filter((l) => l.status === 'OUT') ?? [];
  const porAcabarse = propuesta?.filter((l) => l.status === 'LOW') ?? [];
  const sinPrecio = lineas.filter((l) => l.unitPrice == null).length;

  const cambiar = (i: number, cambio: Partial<Borrador>) =>
    setLineas((ls) => ls.map((l, n) => (n === i ? { ...l, ...cambio } : l)));

  const total =
    lineas.reduce((s, l) => s + l.quantity * (netoDeBorrador(l) ?? 0), 0) + usdDelEnvio;
  const completa = (l: Borrador) =>
    l.quantity > 0 &&
    l.unitPrice != null &&
    l.unitPrice >= 0 &&
    problemaDeDescuento(l) == null &&
    (l.tipo === 'nuevo' ? !!l.nombre.trim() : !!l.id) &&
    // ⚠️ El botón se apaga ANTES de que el servidor rechace: el contrato exige
    // el tipo para un filamento nuevo, y un 400 después de llenar nueve líneas
    // es la peor forma de enterarse.
    (l.tipo === 'nuevo' && l.nuevoTipo === 'MATERIAL' ? !!l.tipoFilamento.trim() : true);
  const sePuede = !!date && lineas.length > 0 && lineas.every(completa);

  const guardar = () =>
    crear.mutate(
      {
        date,
        expectedAt: expectedAt || null,
        supplierId: supplierId || null,
        reference: reference.trim() || null,
        // En otra moneda viaja lo pagado y el nombre de la tasa: el USD lo
        // calcula el servidor.
        ...envioADto(envio),
        lines: lineas.map((l) => ({
          materialId: l.tipo === 'material' ? l.id : null,
          printerId: l.tipo === 'printer' ? l.id : null,
          componentId: l.tipo === 'component' ? l.id : null,
          nombreNuevo: l.tipo === 'nuevo' ? l.nombre.trim() : null,
          // ⚠️ El contrato lo EXIGE con `nombreNuevo` y lo PROHÍBE sin él.
          nuevoTipo: l.tipo === 'nuevo' ? l.nuevoTipo : null,
          // ⚠️ Solo para un FILAMENTO nuevo: el contrato los prohíbe en una
          // línea del catálogo (contradecirían a la ficha que ya existe) y no
          // tienen sentido en una impresora ni en un insumo.
          ...(l.tipo === 'nuevo' && l.nuevoTipo === 'MATERIAL'
            ? {
                nuevoTipoFilamento: l.tipoFilamento.trim() || null,
                nuevaMarca: l.marca.trim() || null,
                nuevoColor: l.color.trim() || null,
              }
            : {}),
          quantity: l.quantity,
          // `sePuede` ya exigió que ninguna esté en blanco. ⚠️ Con descuento
          // viaja la LISTA y el descuento, NO un neto: el neto lo calcula el
          // servidor y uno mandado desde acá se ignoraría igual.
          ...(conDescuento(l)
            ? { listPrice: l.unitPrice ?? 0, discountType: l.descuentoTipo, discountValue: l.descuento ?? 0 }
            : { unitPrice: l.unitPrice ?? 0 }),
          isRefill: recargaDesdeValor(l.refill),
        })),
      },
      {
        onSuccess: () => {
          notify.success('Factura cargada');
          onClose();
        },
        onError: (e) => notify.error(apiErrorMessage(e)),
      },
    );

  return (
    <Dialog
      open
      onOpenChange={(a) => !a && onClose()}
      title={esPropuesta ? 'Pedido con lo que falta' : 'Nueva factura de compra'}
      className="max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-3">
        {esPropuesta && (
          /* ⚠️ Es una PROPUESTA: hasta que no se toque Guardar no se escribe
             nada. Decirlo acá es lo que la vuelve usable sin miedo. */
          <p className="rounded-lg border border-brand-blue/40 bg-brand-blue/5 p-2 text-sm">
            Se armó con el último cierre de stock: por color, lo que te falta para un mes según
            lo que gastas (mínimo un rollo), y al último precio que
            pagaste.
            <span className="mt-1 block text-xs text-muted-foreground">
              {faltantes.length > 0 &&
                `Sin rollos: ${faltantes.map((l) => l.label).join(', ')}. `}
              {porAcabarse.length > 0 &&
                `Por acabarse: ${porAcabarse.map((l) => l.label).join(', ')}. `}
              Saca las líneas que no quieras y cambia las cantidades: nada se guarda hasta que
              toques Guardar.
            </span>
          </p>
        )}
        <FieldGrid>
          <Field label="Fecha de la factura" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="¿Cuándo llega? (opcional)">
            <Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
          </Field>
        </FieldGrid>
        <FieldGrid>
          <Field label="Proveedor (opcional)">
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Sin proveedor</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          {/* ⚠️ `Field` NO asocia su <label> con el control: sin `aria-label`
              explícito el campo no tiene nombre accesible y el test no lo halla. */}
          <Field label="N.º del proveedor (opcional)">
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="El de su factura o recibo: A-001, 0014…"
            />
          </Field>
        </FieldGrid>

        <div className="space-y-2">
          <p className="text-sm font-semibold">Qué pediste</p>
          {lineas.map((l, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-border/70 p-2">
              <FieldGrid>
                <Field label="Qué es">
                  <Select
                    value={l.tipo}
                    onChange={(e) =>
                      cambiar(i, {
                        tipo: e.target.value as Borrador['tipo'],
                        id: '',
                        nombre: '',
                        nuevoTipo: 'MATERIAL',
                      })
                    }
                  >
                    <option value="material">Filamento del catálogo</option>
                    <option value="printer">Impresora del catálogo</option>
                    <option value="component">Insumo del catálogo</option>
                    <option value="nuevo">Algo que todavía no tienes</option>
                  </Select>
                </Field>
                {l.tipo === 'nuevo' ? (
                  /* ⚠️ La pregunta que faltaba. Sin ella la recepción creaba
                     siempre un filamento, y una impresora nueva —que por
                     definición no está en el catálogo— nacía como rollo. */
                  <Field label="¿Filamento, impresora o insumo?" required>
                    <Select
                      value={l.nuevoTipo}
                      onChange={(e) => cambiar(i, { nuevoTipo: e.target.value as NuevoTipo })}
                    >
                      <option value="MATERIAL">Un filamento</option>
                      <option value="PRINTER">Una impresora</option>
                      {/* ⚠️ Entró el 2026-10-20 con una placa de impresión de
                          $40 en una factura real. Sin esta opción había que
                          dejarla fuera —y la deuda con el proveedor quedaba $40
                          corta— o cargarla como filamento, que mete un "rollo"
                          de $40 en el precio por tipo de la calculadora. */}
                      <option value="COMPONENT">Un insumo (placa, boquilla, empaque)</option>
                    </Select>
                  </Field>
                ) : (
                  <Field
                    label={
                      l.tipo === 'material' ? 'Filamento' : l.tipo === 'printer' ? 'Impresora' : 'Insumo'
                    }
                    required
                  >
                    <Select
                      value={l.id}
                      onChange={(e) => cambiar(i, { id: e.target.value })}
                    >
                      <option value="">Elegir…</option>
                      {(l.tipo === 'material'
                        ? materiales
                        : l.tipo === 'printer'
                          ? impresoras
                          : insumos
                      ).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </FieldGrid>
              {l.tipo === 'nuevo' && (
                <Field
                  label="Nombre"
                  required
                  hint={
                    l.nuevoTipo === 'PRINTER'
                      ? 'La impresora se crea cuando llegue, con el precio de la compra.'
                      : l.nuevoTipo === 'COMPONENT'
                        ? 'El insumo se crea cuando llegue. Queda como gasto por pedido: si de verdad se gasta en cada pieza, cámbialo desde su catálogo.'
                        : 'La ficha del filamento se crea cuando llegue.'
                  }
                >
                  <Input
                    value={l.nombre}
                    onChange={(e) => cambiar(i, { nombre: e.target.value })}
                  />
                </Field>
              )}
              {/* ⚠️ Solo para un FILAMENTO nuevo. El TIPO es obligatorio: sin
                  él la ficha nace muda y queda fuera del precio de cotización
                  —`preciosPorTipo` la saltea—, así que la calculadora cotizaría
                  sin contar lo que costó ese rollo, sin avisar. Marca y color
                  son opcionales. */}
              {l.tipo === 'nuevo' && l.nuevoTipo === 'MATERIAL' && (
                <FieldGrid>
                  <Field label="Tipo" required hint="Sin esto la calculadora no puede cotizarlo.">
                    <Combobox
                      kind="MATERIAL_TYPE"
                      placeholder="Elegir o escribir el tipo…"
                      value={l.tipoFilamento}
                      onChange={(v) => cambiar(i, { tipoFilamento: v })}
                    />
                  </Field>
                  <Field label="Marca (opcional)">
                    <Combobox
                      kind="MATERIAL_BRAND"
                      placeholder="Elegir o escribir la marca…"
                      value={l.marca}
                      onChange={(v) => cambiar(i, { marca: v })}
                    />
                  </Field>
                  <Field label="Color (opcional)">
                    <Combobox
                      kind="MATERIAL_COLOR"
                      placeholder="Elegir o escribir el color…"
                      value={l.color}
                      onChange={(v) => cambiar(i, { color: v })}
                    />
                  </Field>
                </FieldGrid>
              )}
              <FieldGrid>
                <Field label="Cantidad" required>
                  <NumberInput
                    value={l.quantity}
                    onChange={(n) => cambiar(i, { quantity: Math.max(1, Math.floor(n)) })}
                  />
                </Field>
                <Field
                  label="Precio de lista por unidad (USD)"
                  required
                  hint={
                    l.unitPrice == null
                      ? 'No hay compra previa de esta ficha: pon lo que te va a costar.'
                      : undefined
                  }
                >
                  {/* ⚠️ Acá NO va `NumberInput`: ese mapea el campo vacío a 0, y
                      entonces vaciar el precio de una línea propuesta la dejaría
                      en $0 —guardable, y cargada como si el rollo fuera gratis—
                      en vez de volver a pedirlo. Vacío tiene que seguir siendo
                      vacío, que es lo que bloquea el botón Guardar. */}
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    placeholder="0"
                    value={l.unitPrice ?? ''}
                    onChange={(e) => {
                      const t = e.target.value;
                      if (t.trim() === '') return cambiar(i, { unitPrice: null });
                      const n = Number(t);
                      if (!Number.isNaN(n)) cambiar(i, { unitPrice: Math.max(0, n) });
                    }}
                  />
                </Field>
              </FieldGrid>
              <FieldGrid min="11rem">
                <Field label="Descuento en">
                  <Select
                    value={l.descuentoTipo}
                    onChange={(e) => cambiar(i, { descuentoTipo: e.target.value as TipoDeDescuento })}
                  >
                    <option value="AMOUNT">$</option>
                    <option value="PERCENT">%</option>
                  </Select>
                </Field>
                <Field
                  label="Descuento por unidad"
                  hint={l.descuentoTipo === 'PERCENT' ? 'En %: 20 es 20 %.' : 'En USD, por unidad.'}
                >
                  {/* Vacío = sin descuento. Como el precio, no usa `NumberInput`:
                      vacío y 0 dicen lo mismo acá, pero un negativo tiene que
                      llegar a la validación y no recortarse en silencio. */}
                  <Input
                    type="number"
                    inputMode="decimal"
                    placeholder="0"
                    value={l.descuento ?? ''}
                    onChange={(e) => {
                      const t = e.target.value;
                      if (t.trim() === '') return cambiar(i, { descuento: null });
                      const n = Number(t);
                      if (!Number.isNaN(n)) cambiar(i, { descuento: n });
                    }}
                  />
                </Field>
              </FieldGrid>
              {conDescuento(l) &&
                (problemaDeDescuento(l) ? (
                  <p className="text-xs text-destructive">{problemaDeDescuento(l)}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Neto: <strong className="tabular-nums">{money(netoDeBorrador(l) ?? 0)}</strong> por
                    unidad. Es lo que cuesta y lo que entra al inventario.
                  </p>
                ))}
              {(l.tipo === 'material' || (l.tipo === 'nuevo' && l.nuevoTipo === 'MATERIAL')) && (
                <Field
                  label="¿Recarga o con carrete?"
                  hint="Lo dice la factura. Es la ÚNICA vez que se puede poner: al recibir ya no se corrige."
                >
                  <Select
                    value={l.refill}
                    onChange={(e) => cambiar(i, { refill: e.target.value })}
                  >
                    {/* ⚠️ "No lo dice" viene puesto y NO es un olvido: se guarda
                        como `null`. Preseleccionar "Con carrete" porque es lo
                        más común haría que toda línea que el dueño no mire
                        afirme algo que el proveedor no dijo. */}
                    <option value="">No lo dice</option>
                    {OPCIONES_DE_RECARGA.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {lineas.length > 1 && (
                <div className="flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLineas((ls) => ls.filter((_, n) => n !== i))}
                  >
                    <Trash2 className="h-4 w-4" /> Quitar
                  </Button>
                </div>
              )}
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setLineas((ls) => [...ls, { ...LINEA_VACIA }])}>
            <Plus className="h-4 w-4" /> Otra línea
          </Button>
        </div>

        <CampoDeEnvio valor={envio} onChange={setEnvio} />

        <p className="rounded-lg border border-border/70 bg-background/30 p-2 text-sm">
          Total de la factura: <strong className="tabular-nums">{money(total)}</strong>
          {usdDelEnvio > 0 && (
            <span className="block text-xs text-muted-foreground">
              Incluye {money(usdDelEnvio)} de envío
              {envio.moneda !== '' && ' (estimado con la tasa de hoy)'}.
            </span>
          )}
          <span className="block text-xs text-muted-foreground">
            Cargarla no mueve la Caja. El saldo baja cuando abonas.
          </span>
          {sinPrecio > 0 && (
            /* El total de arriba cuenta esas líneas como 0, así que decir por
               qué no cierra es parte del aviso. */
            <span className="block text-xs text-destructive">
              {sinPrecio === 1
                ? 'Falta el precio de una línea: no hay compra previa de esa ficha.'
                : `Faltan los precios de ${sinPrecio} líneas: no hay compras previas de esas fichas.`}
            </span>
          )}
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="accent" onClick={guardar} disabled={crear.isPending || !sePuede}>
            {crear.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * EL ENVÍO DE UNA FACTURA en su tarjeta: cuánto es (y en qué moneda se pagó) y
 * la puerta para fijarlo o cambiarlo.
 *
 * ⚠️ **Con algo ya recibido la puerta se APAGA con el MISMO texto del 409 del
 * servidor** (`MENSAJE_ENVIO_CON_ALGO_RECIBIDO`, de shared): el envío ya está
 * repartido en el costo de lo que entró, y un cargo nuevo va como gasto aparte.
 */
function LineaDeEnvio({ factura: f, onEditar }: { factura: PurchaseInvoice; onEditar: () => void }) {
  const { money } = useMoney();
  const recibido = f.lines.some((l) => l.received > 0);
  const envio = f.extraCharges ?? 0;
  // Sin envío y con algo recibido no hay nada que mostrar ni que hacer.
  if (envio <= 0 && recibido) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {envio > 0 && (
        <span>
          Envío / otros cargos <strong className="tabular-nums">{money(envio)}</strong>
          {/* Lo pagado en otra moneda se dice IGUAL que un abono («Bs 5.142,00 a 857»):
              la misma pieza, o la tarjeta muestra el mismo hecho de dos formas. */}
          {f.extraChargesForeign != null && (
            <span className="text-xs text-muted-foreground">
              {' · '}
              <LineaDeMoneda
                abono={{
                  amountForeign: f.extraChargesForeign,
                  rate: f.extraChargesRate,
                  currencyCode: f.extraChargesCurrencyCode,
                  currencyLabel: f.extraChargesCurrencyLabel,
                }}
              />
            </span>
          )}
          <span className="text-xs text-muted-foreground"> · ya está en el total</span>
        </span>
      )}
      <Button
        accion="purchases.manage"
        variant="ghost"
        size="sm"
        disabled={recibido}
        title={recibido ? MENSAJE_ENVIO_CON_ALGO_RECIBIDO : undefined}
        onClick={onEditar}
      >
        {envio > 0 ? 'Cambiar envío' : 'Agregar envío'}
      </Button>
      {recibido && <span className="text-xs text-muted-foreground">{MENSAJE_ENVIO_CON_ALGO_RECIBIDO}</span>}
    </div>
  );
}

/** Fijar, cambiar o quitar el envío de una factura sin nada recibido. */
function EditarEnvio({ factura: f, onClose }: { factura: PurchaseInvoice; onClose: () => void }) {
  const fijar = useSetExtraCharges();
  const [valor, setValor] = useState<ValorDeEnvio>(() =>
    f.extraChargesForeign != null && f.extraChargesCurrencyLabel
      ? { moneda: f.extraChargesCurrencyLabel, monto: f.extraChargesForeign }
      : { moneda: '', monto: f.extraCharges ?? null },
  );
  const recibido = f.lines.some((l) => l.received > 0);

  const guardar = () =>
    fijar.mutate(
      { id: f.id, ...envioADto(valor) },
      {
        onSuccess: () => {
          notify.success('Envío guardado');
          onClose();
        },
        onError: (e) => notify.error(apiErrorMessage(e)),
      },
    );

  return (
    <Dialog open onOpenChange={(a) => !a && onClose()} title="Envío / otros cargos">
      <div className="space-y-3">
        <CampoDeEnvio
          valor={valor}
          onChange={setValor}
          bloqueado={recibido ? MENSAJE_ENVIO_CON_ALGO_RECIBIDO : null}
        />
        <p className="text-xs text-muted-foreground">
          Se suma al total y al saldo de la factura, y al recibir sube el costo por unidad de cada
          línea según lo que vale. Déjalo vacío para quitarlo.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="accent" onClick={guardar} disabled={fijar.isPending || recibido}>
            {fijar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
