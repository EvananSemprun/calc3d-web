import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import {
  LineChart as LineIcon,
  AlarmClock,
  AlertTriangle,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileClock,
  Gauge,
  HandCoins,
  Megaphone,
  PackageX,
  X,
} from 'lucide-react';
import {
  breakEvenProgress,
  conteoDeStockPendiente,
  monthKey,
  monthStart,
  equilibrioYCompromiso,
  lecturaDeHorasPendiente,
  cashChain,
  cashChainCuts,
  facturasAtrasadas,
  fixedCostsTotal,
  monthlyLoanPayments,
  campaignHealth,
  repartoPorCanal,
  avisosDeEncargos,
  repartoDePagadores,
  textoDeReparto,
  type CanalDeIngreso,
  type CashChain,
} from '@calc3d/shared';
import { paraEquilibrio, useLoans, useLoansOverview } from '@/features/loans/api';
import { useGoalForMonth } from '@/features/goals/api';
import { ClientesNuevosDialog } from '@/features/goals/ClientesNuevosDialog';
import { useEquipmentRecovery } from '@/features/equipment/api';
import { useCash, useCashBalanceAt } from '@/features/cash/api';
import { textoDeLaUltimaConciliacion } from '@/features/cash/ultima-conciliacion';
import { ingresosPorMes } from '@/features/finance/ingresos-por-mes';
import { currentMonthKey, formatStoredDay, labelMes, todayKey } from '@/lib/today';
import { Card, CardContent, CardHeader, CardTitle, ProgressBar, Select, Stat, TableSkeleton } from '@/components/ui';
import { usePersistentState } from '@/lib/usePersistentState';
import { cn } from '@/lib/utils';
import { NumberTicker } from '@/components/effects';
import { useMoney, useSettings } from '@/features/settings/useSettings';
import { useOrderPayments, useOrders } from '@/features/orders/api';
import { useCampaigns, isCampaignVigente } from '@/features/campaigns/api';
import { OnboardingChecklist } from '@/components/OnboardingChecklist';
import {
  DateRangePicker,
  rangoDeAnio,
  rangoDeMes,
  useDateRange,
  type RangePreset,
} from '@/features/finance/DateRange';
import { storeProductsBelowMargin, useStoreProducts } from '@/features/store/api';
import { usePurchaseInvoices } from '@/features/purchases/api';
import { useLastClosedStockMonth } from '@/features/filament/api';
import { usePrinterUsage } from '@/features/equipment/usage';
import {
  LINK_KIND_LABELS,
  expenseLink,
  useExpenses,
  useResultadoDeOperacion,
  useSales,
} from '@/features/finance/api';
import { NotasDelResultado } from '@/features/finance/NotasDelResultado';
import { textoDeLaBrecha } from '@/features/finance/brecha-de-gastos';

/** Canal de los gráficos: todo, solo mostrador o solo abonos de encargos. */
type Canal = 'ALL' | 'COUNTER' | 'ORDERS';

/**
 * Cómo se nombra el periodo DENTRO de la cadena de caja ("venías con $X ·
 * **este mes** −$30.39 · te queda $Z"). No se reusan las etiquetas del
 * `DateRangePicker` ("Este mes", "Rango de fechas"): ahí son el nombre de una
 * opción de menú y acá tienen que leerse en medio de una frase.
 *
 * `ALL` está por completitud del `Record`: con "Todo" no hay un "antes" y la
 * cadena no se dibuja.
 */
const PERIODO_EN_CADENA: Record<RangePreset, string> = {
  TODAY: 'hoy',
  YESTERDAY: 'ayer',
  WEEK: 'esta semana',
  MONTH: 'este mes',
  YEAR: 'este año',
  DAY: 'ese día',
  RANGE: 'en el rango',
  ALL: 'en total',
};

/**
 * Las etiquetas de la dona "Mostrador vs encargo".
 *
 * ⚠️ **No son `SALE_KIND_LABELS`**, que llama al `kind: 'ENCARGO'` "Encargo
 * anterior" porque en la tabla de Ventas eso es exactamente lo que son: las 25
 * filas semanales importadas del Excel. Acá el tramo incluye además los abonos
 * cobrados en el periodo, así que "anterior" sería falso: son los encargos, a
 * secas. Dos pantallas, dos verdades distintas sobre el mismo `kind`.
 */
const CANAL_LABELS: Record<CanalDeIngreso, string> = {
  COUNTER: 'Mostrador',
  ENCARGO: 'Encargos',
};

const GOLD = '#FFC300';
const BLUE = '#3b82c4';
const GREEN = '#22c55e';
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const tooltipStyle = {
  background: 'hsl(var(--popover))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 10,
  color: 'hsl(var(--popover-foreground))',
  fontSize: 12,
};

export function DashboardPage() {
  const range = useDateRange('MONTH', 'dashboard');
  const { money, moneyAlt } = useMoney();
  const { data: settings } = useSettings();
  // Canal de los gráficos. Se recuerda como el resto de los filtros de la app.
  const [canal, setCanal] = usePersistentState<Canal>('dashboard:canal', 'ALL');
  const verCanal = (c: Exclude<Canal, 'ALL'>) => canal === 'ALL' || canal === c;
  const sales = useSales(range);
  const expenses = useExpenses(range);
  const payments = useOrderPayments(range);
  // El resultado lo calcula el servidor: acá solo se dibuja.
  const { data: resultado } = useResultadoDeOperacion(range);
  // La brecha con el KPI «Gastos», en las dos direcciones. Decide una función pura.
  const brecha = resultado ? textoDeLaBrecha(resultado, money) : null;

  const loading = sales.isLoading || expenses.isLoading;
  const saleRows = sales.data ?? [];
  const expenseRows = expenses.data ?? [];
  const paymentRows = payments.data ?? [];

  const agg = React.useMemo(() => {
    /**
     * ⚠️ LAS 25 VENTAS `ENCARGO` SON TOTALES SEMANALES DEL EXCEL, no ventas de
     * un día: se importaron **todas fechadas el lunes** porque la hoja no
     * registraba el día (`docs/excel-vs-app.md`). Metidas en un gráfico DIARIO
     * solo pueden mentir: el lunes parecía el mejor día del negocio por $1.323
     * que en realidad son 25 semanas enteras. Y en el ticket promedio contaban
     * como 25 "ventas" de ~$53, inflando el promedio.
     *
     * Se excluyen de todo lo que mira el DÍA (ingresos por día, día de la
     * semana, ticket). NO se excluyen de los totales de plata, que son reales,
     * ni de los gráficos MENSUALES: una semana sí cae dentro de un mes.
     */
    const mostradorRows = saleRows.filter((r) => r.kind === 'COUNTER');
    const historicoRows = saleRows.filter((r) => r.kind === 'ENCARGO');
    const historicoTotal = historicoRows.reduce((s, r) => s + r.amount, 0);

    // Abonos de pedidos: un abono no genera un `Sale`, así que no hay doble
    // conteo. ⚠️ NO es el total de encargos: ese suma además el histórico del
    // Excel y sale de `porCanal`. Acá solo alimenta el pie que lo explica.
    const abonos = paymentRows.reduce((s, r) => s + r.amount, 0);
    const gastos = expenseRows.reduce((s, r) => s + r.amount, 0);
    const inversion = expenseRows.filter((e) => e.isInvestment).reduce((s, r) => s + r.amount, 0);
    // ⚠️ La UTILIDAD se mide contra los gastos OPERATIVOS, no contra todo lo que
    // salió. Comprar una impresora no es perder ese dinero: es inversión que el
    // negocio devuelve, y por eso la tarjeta de Reposición de equipos la excluye
    // (`ganancia acumulada = ingresos − gastos operativos`, definición del dueño).
    // Restándola acá, la misma pantalla decía dos ganancias distintas: el KPI
    // contaba las impresoras como gasto y el texto de abajo afirmaba lo contrario.
    // ⚠️ Esto es lo que SE GASTÓ (alimenta el KPI «Gastos» y su desglose). El
    // «Resultado de la operación» ya NO sale de acá: lo calcula el servidor
    // (`useResultadoDeOperacion`), porque restar acá el filamento el día que se
    // compra era una segunda definición de la ganancia.
    const gastosOperativos = gastos - inversion;

    /**
     * DE DÓNDE SALIÓ LA PLATA DE ESOS GASTOS (2026-10-11, shared 0.50.0).
     *
     * El dueño leyó «GASTOS $202.00» y creyó que la caja había soltado $202.
     * Soltó $142: $50 los puso él de su bolsillo y $10 todavía no se pagaron
     * (el Cyan, factura de StratoFill). El KPI no mentía —dice cuánto se
     * gastó, que es otra pregunta—, pero sin el desglose al lado no hay forma
     * de leerlo bien.
     *
     * ⚠️ **El reparto lo hace `repartoDePagadores` de shared**, la MISMA
     * definición que escribe la línea de cada compra en Filamento → Compras
     * (`notaDePagador`). Acá no se cuenta nada: solo se le pasan las filas.
     * Dos lugares calculando "cuánto de esto pagó la caja" es exactamente el
     * bug que produjo este lío.
     *
     * ⚠️ **Sobre las MISMAS filas que suma el KPI** —las que no son inversión
     * en equipos—, para que las tres partes cierren contra el número de
     * arriba. Un desglose que no cuadra, parado al lado del total, destruye la
     * confianza en los dos números. (`reparto.total` es `gastosOperativos`
     * redondeado al centavo, que es como se muestran los dos.)
     */
    const reparto = repartoDePagadores(
      expenseRows
        .filter((r) => !r.isInvestment)
        .map((r) => ({
          amount: r.amount,
          counterpartyId: r.counterparty?.id ?? null,
          counterpartyName: r.counterparty?.name ?? null,
          // ⚠️ El TIPO, no solo el nombre: lo que puso el prestamista no es un
          // aporte que el negocio le devuelva por acá —esa deuda ya vive en el
          // saldo del préstamo— y contarlo como bolsillo la contaría dos veces.
          counterpartyKind: r.counterparty?.kind ?? null,
          invoice: r.invoice ?? null,
        })),
    );

    /**
     * Ingresos por día, SEPARADOS POR CANAL (2026-10-02). Saber si la plata de
     * un día entró por mostrador o por abonos de encargos dice más que el total
     * solo. Sin el histórico semanal, que no es diario (ver arriba).
     */
    const byDayMap = new Map<string, { mostrador: number; encargos: number }>();
    const atDay = (d: string) => {
      let v = byDayMap.get(d);
      if (!v) {
        v = { mostrador: 0, encargos: 0 };
        byDayMap.set(d, v);
      }
      return v;
    };
    for (const r of mostradorRows) atDay(r.date.slice(0, 10)).mostrador += r.amount;
    for (const r of paymentRows) atDay(r.date.slice(0, 10)).encargos += r.amount;
    const byDay = [...byDayMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([d, v]) => ({
        label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
        mostrador: v.mostrador,
        encargos: v.encargos,
      }));

    /**
     * MOSTRADOR VS ENCARGO. ⚠️ El reparto lo hace `repartoPorCanal` de shared
     * (función pura, con tests): acá solo se le pasan las dos listas.
     *
     * Hasta el 2026-10-10 la dona se armaba SOLO con `Sale.kind` y por eso era
     * ciega a los encargos: con el filtro en octubre decía **100 % mostrador**
     * ($26.75) mientras entraban $114.05 en 4 abonos. Faltaba el 81 % de lo
     * que entró, justo en el gráfico cuyo único trabajo es comparar los dos
     * canales. El resto de la pantalla ya lo sabía (`byDay`, `byWeekday` y el
     * KPI "Cobrado de encargos" usan `paymentRows`); la dona quedó afuera.
     *
     * ⚠️ Los abonos NO se convierten en ventas: entran UNA vez, del lado de
     * encargos.
     *
     * ⚠️ **LAS TARJETAS LEEN ESTE MISMO REPARTO (2026-12-14).** «Ventas de
     * mostrador» sumaba a mano TODAS las ventas y «Cobrado de encargos» solo los
     * abonos: con «Todo», $1,323.00 de totales semanales del Excel figuraban
     * como mostrador ($2,174.35 en vez de $851.35) mientras la dona los ponía en
     * encargos. El total no cambia: solo se mueve de canal.
     */
    const porCanal = repartoPorCanal(saleRows, paymentRows);
    // La etiqueta visible se agrega acá: `shared` no conoce los textos de la UI.
    const tramosCanal = porCanal.tramos.map((t) => ({ ...t, name: CANAL_LABELS[t.kind] }));

    /**
     * Gasto por tipo de recurso. ⚠️ SIN la inversión en equipos: el KPI de
     * arriba ya la excluye (`gastosOperativos`), y tenerla acá hacía que la
     * misma pantalla usara dos definiciones de "gasto" — una impresora de $600
     * dominaba el gráfico mientras el KPI afirmaba que no era gasto. Los
     * equipos tienen su propia tarjeta de Reposición.
     */
    const resMap = new Map<string, number>();
    for (const r of expenseRows) {
      if (r.isInvestment) continue;
      const link = expenseLink(r);
      const label = link ? LINK_KIND_LABELS[link.kind] : 'General';
      resMap.set(label, (resMap.get(label) ?? 0) + r.amount);
    }
    const byResource = [...resMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([recurso, v]) => ({ recurso, gasto: v }));

    // Ventas por día de la semana (lunes primero). Las fechas se guardan como
    // medianoche UTC; el día se deriva del string YYYY-MM-DD con aritmética UTC
    // para que coincida con "Ventas por día" (que usa r.date.slice(0,10)). Con
    // new Date(r.date).getDay() (día LOCAL), al oeste de UTC toda venta date-only
    // caería en el día de semana anterior (el lunes se graficaría como domingo).
    const diaDeLaSemana = (iso: string) => {
      const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
      return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // lunes = 0
    };
    const wdMostrador = Array(7).fill(0) as number[];
    const wdEncargos = Array(7).fill(0) as number[];
    for (const r of mostradorRows) wdMostrador[diaDeLaSemana(r.date)] += r.amount;
    for (const r of paymentRows) wdEncargos[diaDeLaSemana(r.date)] += r.amount;
    const byWeekday = WEEKDAYS.map((d, i) => ({
      dia: d,
      mostrador: wdMostrador[i],
      encargos: wdEncargos[i],
    }));

    return {
      abonos,
      gastos,
      gastosOperativos,
      inversion,
      reparto,
      // Ticket promedio SOLO de mostrador: las 25 filas del histórico son
      // semanas, no ventas, y dividir entre ellas inflaba el promedio.
      ticket: mostradorRows.length ? mostradorRows.reduce((s, r) => s + r.amount, 0) / mostradorRows.length : 0,
      numVentas: mostradorRows.length,
      // Para la nota al pie de los gráficos diarios: cuánto quedó afuera y por qué.
      historicoCount: historicoRows.length,
      historicoTotal,
      byDay,
      porCanal,
      tramosCanal,
      byResource,
      byWeekday,
    };
  }, [saleRows, expenseRows, paymentRows]);

  const hasData = saleRows.length > 0 || expenseRows.length > 0 || paymentRows.length > 0;
  const { data: recovery } = useEquipmentRecovery();
  // Caja y deuda son de TODA la historia: no dependen del filtro de fechas.
  const { data: caja } = useCash();

  /**
   * LA CADENA DE CAJA: "venías con $X · este mes $Y · te queda $Z".
   *
   * ⚠️ Los tres números salen de UNA sola definición, la de Caja — NO de la
   * suma de gastos del KPI de arriba. Hasta el 2026-10-10 la pantalla mostraba
   * juntas "Resultado de caja −61.20" y "Saldo en caja 102.83", y el dueño leyó
   * la primera como un saldo: esa cuenta ignora los aportes de su bolsillo, las
   * devoluciones y las compras a crédito. Octubre, en caja, fue −30.39.
   *
   * ⚠️ El del MEDIO lo DERIVA `cashChain` de los otros dos (saldo al final −
   * saldo al principio), nunca por otro camino: dos caminos distintos es
   * exactamente cómo nació este bug.
   *
   * ⚠️ **LOS DOS EXTREMOS SON EL MISMO `businessCash` CON OTRA FECHA DE CORTE**
   * (arreglado el 2026-10-10, shared 0.37.0). Hasta ese día el de la derecha
   * era el saldo de HOY, siempre, y con un rango pasado la cadena mentía:
   * elegías septiembre y el tramo del medio se comía octubre entero. La razón
   * que se había dado —"Z tiene que dar el mismo número que la tarjeta Saldo en
   * caja"— no se sostenía: pedir el saldo al final del rango no es otra
   * definición de saldo. Qué dos cortes pedir lo decide `cashChainCuts`, que es
   * pura y está testeada; acá no se vuelve a decidir nada.
   *
   * ⚠️ Un rango ABIERTO (el que termina hoy o después) corta en `null`, o sea
   * en el saldo de hoy: su `to` todavía no llegó. Así la pantalla normal no
   * cambia de aspecto ni paga una consulta de más, y el extremo derecho sigue
   * siendo, al centavo, el de la tarjeta de al lado.
   *
   * ⚠️ Las fechas van en UTC (`previousDay`, dentro de `cashChainCuts`) y el
   * "hoy" en LOCAL (`todayKey`): son las dos clases de fecha del proyecto, y
   * cambiar una por la otra corre la cadena un día.
   *
   * Con el filtro en "Todo" —o con un rango sin inicio— no hay un "antes": los
   * cortes vienen en null, no se pide nada y la cadena no se dibuja.
   */
  const cortes = cashChainCuts(range.from, range.to, todayKey());
  const saldoAntes = useCashBalanceAt(cortes.before);
  const saldoAlCierre = useCashBalanceAt(cortes.end);
  /**
   * ⚠️ Mientras el saldo al cierre viaja, la cadena NO se dibuja con el de hoy
   * de relleno: ese relleno "mientras carga" ES la mentira que se vino a
   * cerrar, y además parpadearía de un número al otro.
   */
  const saldoFinal = cortes.end ? saldoAlCierre.data?.balance.balance : caja?.balance.balance;
  const cadena: CashChain | null =
    saldoFinal == null ? null : cashChain(saldoAntes.data?.balance.balance ?? null, saldoFinal);

  // Punto de equilibrio: cuánto hay que vender al mes para cubrir los costos
  // fijos, dado el margen de contribución declarado (Configuración → Costos fijos).
  const fijosMensuales = fixedCostsTotal(settings?.fixedCosts ?? []);
  // La cuota se DERIVA de los préstamos abiertos: no se escribe en Configuración,
  // o el mismo número en dos lugares termina diciendo dos cosas.
  const { data: loans = [] } = useLoans();
  /**
   * LO COMPROMETIDO EN FACTURAS, al lado del equilibrio y NUNCA adentro.
   *
   * ⚠️ Una factura se paga UNA vez. Si entrara entre los costos fijos, el
   * equilibrio saltaría mes a mes —arriba el mes de una compra grande, abajo el
   * siguiente— y dejaría de servir justo para lo que sirve, que es decidir
   * precios. Quien sostiene esa regla es `equilibrioYCompromiso`, que calcula
   * los niveles SIN el compromiso y lo devuelve aparte; acá no se suma nada.
   *
   * El monto es `totals.comprometido` del MISMO endpoint que dibuja la pantalla
   * Deuda: lo pedido y no recibido. ⚠️ **Ya NO es `totals.proveedores`**: esa
   * es solo la mercadería que llegó y no se pagó, y desde la fase B vale 0
   * mientras no llegue nada. Leer el campo viejo haría desaparecer esta línea
   * sin que nadie lo notara. Y lo pagado de más no se resta, igual que allá —
   * pagar de más en una factura no cancela lo que debes en otra.
   */
  const deuda = useLoansOverview();
  const equilibrio = equilibrioYCompromiso({
    fixedMonthly: fijosMensuales,
    marginPct: settings?.breakEvenMarginPct ?? 0,
    loanPayment: monthlyLoanPayments(paraEquilibrio(loans)),
    equipmentReserve: settings?.equipmentReserve ?? 0,
    compromiso: deuda.data?.totals.comprometido ?? 0,
    // Cuántas facturas lo componen. Es un CONTEO, no plata, y sale de SU PROPIA
    // cuenta (`facturasComprometidas`): `facturas` cuenta las que tienen DEUDA,
    // que con todo pedido y nada recibido son 0 — y el aviso diría «$334 en 0
    // facturas». Las dos cuentas ya no son las mismas facturas.
    facturas: deuda.data?.suppliers.facturasComprometidas ?? 0,
  });
  const niveles = equilibrio.niveles;
  const breakEven = niveles.survive;

  // La meta del mes EN CURSO: el filtro de fechas del Dashboard puede estar en
  // cualquier rango, pero una meta mensual solo significa algo contra su mes.
  const mesEnCurso = currentMonthKey();
  const { data: meta } = useGoalForMonth(mesEnCurso);
  const [verClientesNuevos, setVerClientesNuevos] = React.useState(false);

  /**
   * INGRESOS DEL MES EN CURSO, aparte del filtro de arriba.
   *
   * ⚠️ El punto de equilibrio es MENSUAL (costos fijos del mes, cuota del mes,
   * reserva del mes) y hasta el 2026-10-02 se comparaba contra el rango elegido:
   * con "Todo" seleccionado la tarjeta decía que lo habías cumplido al 400 %,
   * que no significa nada. Es el mismo problema que Metas ya resolvió mirando
   * siempre el mes en curso, así que se resuelve igual.
   */
  // ⚠️ `${mesEnCurso}-31` NO sirve: en cinco meses del año ese día no existe y
  // la API lo corría hasta tres días al mes siguiente (hoy lo rechaza con 400).
  const rangoDelMes = rangoDeMes(mesEnCurso);
  const ventasDelMes = useSales(rangoDelMes);
  const abonosDelMes = useOrderPayments(rangoDelMes);
  const ingresosDelMes =
    (ventasDelMes.data ?? []).reduce((s, r) => s + r.amount, 0) +
    (abonosDelMes.data ?? []).reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-8 w-1 rounded-full bg-brand-yellow shadow-glow-sm" />
          <div>
            <h1 className="font-display text-2xl font-bold">Dashboard</h1>
            <p className="text-sm text-muted-foreground">Ventas, gastos y caja de tu taller.</p>
          </div>
        </div>
        <DateRangePicker range={range} />
      </div>

      <OnboardingChecklist />
      {/* LOS TRES QUE EXIGEN UNA ACCIÓN, a la vista y en este orden (decisión
          del dueño): plata que se está perdiendo. Debajo, los recordatorios
          descartables en UN renglón que se despliega — ver
          `RecordatoriosDelDashboard` para por qué. */}
      <ProfitabilityAlert />
      <CampaignAlert />
      <AtrasoDeCompraAlert />
      <RecordatoriosDelDashboard />

      {/* KPIs: arriba la plata que ENTRA, abajo lo que sale y el resultado. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          label="Ventas de mostrador"
          value={<NumberTicker value={agg.porCanal.mostrador} format={money} />}
          accent="yellow"
          sub={`${agg.numVentas} ventas`}
        />
        <Stat
          label="Cobrado de encargos"
          value={<NumberTicker value={agg.porCanal.encargos} format={money} />}
          sub={
            <>
              {agg.historicoCount > 0
                ? `${money(agg.abonos)} en abonos + ${money(agg.historicoTotal)} de ${agg.historicoCount} ${
                    agg.historicoCount === 1 ? 'total semanal' : 'totales semanales'
                  } del Excel`
                : !moneyAlt && 'abonos del periodo'}
              {agg.historicoCount > 0 && moneyAlt && <br />}
              {moneyAlt && `≈ ${moneyAlt(agg.porCanal.encargos)}`}
            </>
          }
        />
        {/*
          ⚠️ El PIE aclara que NO es la caja (2026-11-07). «Resultado de la
          operación» ya se leyó una vez como un saldo y el dueño se creyó en
          rojo; un rótulo que empieza con «Dinero entrado» invita al mismo
          error, y el saldo de verdad está en la fila de abajo.

          Es el total de `repartoPorCanal`, así que siempre es la suma de las dos
          tarjetas de al lado. Un abono no genera una venta: nada se cuenta dos
          veces.
        */}
        <Stat
          label="Dinero entrado por venta"
          value={<NumberTicker value={agg.porCanal.total} format={money} />}
          accent="blue"
          // En el teléfono la fila va de a dos: el total ocupa el ancho entero
          // en vez de dejar un hueco al lado.
          className="col-span-2 lg:col-span-1"
          sub={
            <>
              mostrador + encargos{moneyAlt ? ` · ≈ ${moneyAlt(agg.porCanal.total)}` : ''}
              <br />
              no es el saldo en caja
            </>
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {/*
          ⚠️ EL PIE DICE DE DÓNDE SALIÓ LA PLATA, y GANA el renglón cuando
          tiene algo que decir (2026-10-11). El dueño leyó «GASTOS $202.00» y
          se creyó $202 más pobre de caja: $50 los había puesto él y $10 no
          estaban pagados. Ese dato desplaza a los otros tres pies —la
          inversión, la moneda alterna y "filamento + generales"—, que son
          contexto y no una lectura equivocada del número de arriba.

          Cuando la caja pagó todo, `textoDeReparto` devuelve null y el
          renglón se queda EXACTAMENTE como estaba: el silencio es el caso
          normal, y un pie en todas las tarjetas no se lee en ninguna.
        */}
        <Stat
          label="Gastos"
          value={<NumberTicker value={agg.gastosOperativos} format={money} />}
          sub={
            textoDeReparto(agg.reparto, money) ??
            (agg.inversion > 0
              ? `+ ${money(agg.inversion)} de inversión en equipos`
              : moneyAlt
                ? `≈ ${moneyAlt(agg.gastosOperativos)}`
                : 'filamento + generales')
          }
        />
        {/*
          ⚠️ NI "utilidad" NI "caja" (2026-10-10). No es utilidad porque incluye
          abonos de encargos sin entregar, cuyo costo se registra después
          (2026-10-02). Y NO es caja porque ignora los aportes del dueño, las
          devoluciones que se le hicieron y las cuotas del préstamo: en octubre
          daba −61.20 al lado de un "Saldo en caja" de 102.83, y el dueño leyó
          esta tarjeta como un saldo y se creyó en rojo. La cuenta sigue
          sirviendo —responde "¿el taller se paga solo?"— pero se llama
          «Resultado de la operación» y su pie dice qué deja afuera. La caja de
          verdad es la CADENA de abajo.

          ⚠️ Y el color de ALARMA no vive acá: un mes negativo con plata en la
          cuenta no es una emergencia. El rojo es del saldo.
        */}
        <Stat
          label="Resultado de la operación"
          value={resultado ? <NumberTicker value={resultado.utilidad} format={money} /> : '—'}
          accent={resultado && resultado.utilidad >= 0 ? 'success' : 'plain'}
          sub={
            <>
              cobrado − gastos operativos{resultado && moneyAlt ? ` · ≈ ${moneyAlt(resultado.utilidad)}` : ''}
              <br />
              no incluye aportes, devoluciones ni cuotas del préstamo
              {/*
                ⚠️ LA BRECHA CON LA TARJETA DE AL LADO TIENE QUE DECIRSE, Y EN LAS DOS
                DIRECCIONES. «Gastos» es lo que SE PAGÓ (el filamento el día que se
                compró); el resultado resta el filamento cuando se CONSUME. La diferencia
                es exactamente `filamentoEnEstante`, que ya viaja en el contrato: sin esta
                línea, la resta que el pie nombra no daba lo que las dos tarjetas pegadas
                dejaban ver (el dueño leyó «GASTOS $202» y se creyó $202 más pobre).

                El texto lo decide `textoDeLaBrecha`, que cubre los tres casos (positivo,
                NEGATIVO y rango parcial) y devuelve null cuando no hay brecha: hasta el
                16/11 el pie se dibujaba solo con `> 0` y con el estante negativo
                DESAPARECÍA, dejando la brecha al revés sin explicar.
              */}
              {brecha && (
                <>
                  <br />
                  {brecha}
                </>
              )}
            </>
          }
        />
      </div>
      {/* Lo que el número de arriba no dice solo: qué filamento no entró, el conteo sospechoso y el ajuste. */}
      {resultado && <NotasDelResultado resultado={resultado} money={money} />}

      {caja && (
        <Link
          to="/cash"
          aria-label="Ver la caja"
          className="block space-y-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {cadena && (
            <CadenaDeCaja
              cadena={cadena}
              periodo={PERIODO_EN_CADENA[range.preset]}
              /* Con un periodo ya cerrado, "te queda" es falso: hay que decir
                 con qué día cerró y qué hay HOY en la cuenta. */
              cierre={cortes.closed ? cortes.end : null}
              saldoHoy={caja.balance.balance}
              money={money}
            />
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Saldo en caja"
              value={money(caja.balance.balance)}
              sub={
                textoDeLaUltimaConciliacion(
                  caja.reconciliations,
                  settings?.reconciliationFrequency ?? 'NONE',
                  todayKey(),
                ) ?? 'lo que es del negocio en la cuenta'
              }
              /* ⚠️ ACÁ vive la alarma: un saldo en rojo es que no hay plata. */
              accent={caja.balance.balance < 0 ? 'danger' : 'blue'}
            />
            <Stat
              label={`Le debe a ${caja.counterparty.name}`}
              value={money(caja.financing.owedToOwner)}
            />
            <Stat label="Le debe al prestamista" value={money(caja.financing.owedToLender)} />
            <Stat
              label="Total por devolver"
              value={money(caja.financing.totalOwed)}
              sub="detalle en Caja"
            />
          </div>
        </Link>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <TableSkeleton rows={4} cols={2} />
          </Card>
          <Card>
            <TableSkeleton rows={4} cols={2} />
          </Card>
        </div>
      ) : !hasData ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-blue/15 text-brand-blue-bright ring-1 ring-inset ring-brand-blue/30">
              <LineIcon className="h-6 w-6" />
            </span>
            <p className="text-sm text-muted-foreground">
              Sin datos en este periodo. Registra ventas y gastos para ver tus estadísticas.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {breakEven != null && fijosMensuales > 0 && (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Punto de equilibrio del mes</CardTitle>
                <span className="text-sm text-muted-foreground">
                  Ingresos cobrados este mes: {money(ingresosDelMes)}
                </span>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  {
                    titulo: 'No perder dinero',
                    meta: niveles.survive,
                    detalle: `Cubre ${money(fijosMensuales)} de costos fijos al mes.`,
                  },
                  {
                    titulo: 'Además pagar la cuota',
                    meta: niveles.withDebt,
                    detalle: `Suma ${money(monthlyLoanPayments(paraEquilibrio(loans)))} de préstamos al mes.`,
                    oculto: monthlyLoanPayments(paraEquilibrio(loans)) <= 0,
                  },
                  {
                    titulo: 'Además reservar para equipos',
                    meta: niveles.withReserve,
                    detalle: `Aparta ${money(settings?.equipmentReserve ?? 0)} al mes para reponerlos.`,
                    oculto: (settings?.equipmentReserve ?? 0) <= 0,
                  },
                ]
                  .filter((n) => !n.oculto && n.meta != null)
                  .map((n, i) => {
                    // Los INGRESOS DEL MES EN CURSO (ventas + abonos), no los
                    // del rango elegido: los niveles son mensuales. Y los abonos
                    // cuentan porque también pagan los costos fijos — con solo
                    // las ventas de mostrador, esta tarjeta y la de Metas decían
                    // números distintos para lo mismo ($5,00 contra $68,50).
                    const pct = breakEvenProgress(ingresosDelMes, n.meta) ?? 0;
                    const logrado = ingresosDelMes >= n.meta!;
                    return (
                      <div key={n.titulo}>
                        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span className="font-medium">
                            <span className="mr-1.5 text-muted-foreground">{i + 1}.</span>
                            {n.titulo}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {money(n.meta!)} al mes · {(pct * 100).toFixed(0)} %
                          </span>
                        </div>
                        <ProgressBar value={pct} tone={logrado ? 'success' : 'gold'} />
                        <p className="mt-1 text-xs text-muted-foreground">{n.detalle}</p>
                      </div>
                    );
                  })}
                {/* ⚠️ Lo comprometido va APARTE y el texto tiene que decir POR QUÉ.
                    Si se lee como un costo fijo más, el número de al lado deja de
                    significar lo que dice, aunque la cuenta esté bien. Mismo
                    tratamiento que el "pagado de más" de la pantalla Deuda. */}
                {equilibrio.mostrar && (
                  <p className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
                    Además tienes comprometidos{' '}
                    <strong className="tabular-nums text-foreground">
                      {money(equilibrio.compromiso)}
                    </strong>{' '}
                    en pedidos a proveedores que todavía no llegan
                    {equilibrio.facturas > 0 && (
                      <>
                        {' '}
                        ({equilibrio.facturas}{' '}
                        {equilibrio.facturas === 1 ? 'factura' : 'facturas'})
                      </>
                    )}
                    . <strong>Es un compromiso puntual, no un costo mensual</strong>: se paga
                    una vez y <strong>no está sumado arriba</strong>. Si entrara, el equilibrio
                    saltaría cada vez que llega una compra grande y no serviría para poner
                    precios.{' '}
                    <Link to="/loans" className="text-brand-yellow-ink hover:underline">
                      Ver en Deuda
                    </Link>
                    .
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Con {Math.round((settings?.breakEvenMarginPct ?? 0) * 100)} % de margen de
                  contribución. Los tres números son MENSUALES, así que esta tarjeta mira
                  siempre el mes en curso y no cambia con el filtro de arriba.
                </p>
              </CardContent>
            </Card>
          )}

          {meta && (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Meta de este mes</CardTitle>
                <Link to="/goals" className="text-sm text-brand-yellow-ink hover:underline">
                  Ver todas
                </Link>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                {[
                  { t: 'Ventas', real: money(meta.sales), meta: money(meta.salesTarget), p: meta.salesProgress },
                  { t: 'Encargos', real: String(meta.orders), meta: String(meta.ordersTarget), p: meta.ordersProgress },
                  {
                    t: 'Clientes nuevos',
                    real: String(meta.newClients),
                    meta: String(meta.newClientsTarget),
                    p: meta.newClientsProgress,
                    // El número se toca y abre la lista: quién llegó, con qué
                    // encargo y cuándo.
                    abrir: () => setVerClientesNuevos(true),
                    etiqueta: `Ver los ${meta.newClients} clientes nuevos de este mes`,
                  },
                ].map((r) => (
                  <div key={r.t}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{r.t}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {'abrir' in r ? (
                          <button
                            type="button"
                            onClick={r.abrir}
                            aria-label={r.etiqueta}
                            className="rounded-sm font-medium text-brand-yellow-ink underline decoration-dotted underline-offset-4 hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                          >
                            {r.real}
                          </button>
                        ) : (
                          r.real
                        )}{' '}
                        de {r.meta}
                        {r.p != null && ` · ${(r.p * 100).toFixed(0)} %`}
                      </span>
                    </div>
                    <ProgressBar value={r.p ?? 0} tone={r.p != null && r.p >= 1 ? 'success' : 'gold'} />
                  </div>
                ))}
              </CardContent>
              <ClientesNuevosDialog
                month={mesEnCurso}
                open={verClientesNuevos}
                onOpenChange={setVerClientesNuevos}
              />
            </Card>
          )}

          {recovery && recovery.rows.length > 0 && (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Reposición de los equipos</CardTitle>
                <span className="text-sm text-muted-foreground">
                  {money(recovery.totalRecovered)} de {money(recovery.totalCost)}
                </span>
              </CardHeader>
              <CardContent className="space-y-4">
                {recovery.rows.map((e) => (
                  <div key={e.name}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{e.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {money(e.recovered)} de {money(e.cost)} · faltan {money(e.missing)}
                      </span>
                    </div>
                    <ProgressBar value={e.progress} tone={e.progress >= 1 ? 'success' : 'gold'} />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Las impresoras no son gasto: son inversión que el negocio devuelve con su
                  ganancia. Acumulado de toda la historia ({money(recovery.income)} de ingresos
                  menos {money(recovery.operatingExpenses)} de gastos operativos), sin contar la
                  compra de los equipos ni los pagos del préstamo.{' '}
                  {recovery.accumulatedProfit < 0 && (
                    <strong className="text-destructive">
                      Hoy la ganancia acumulada es {money(recovery.accumulatedProfit)}: hasta que
                      no sea positiva, no hay con qué reponer.
                    </strong>
                  )}
                </p>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-muted-foreground">Gráficos</h2>
            {/* UN solo selector para toda la sección: con un control por gráfico
                se puede terminar comparando dos tarjetas filtradas distinto. */}
            <Select
              className="w-full sm:w-48"
              aria-label="Canal de los gráficos"
              value={canal}
              onChange={(e) => setCanal(e.target.value as Canal)}
            >
              <option value="ALL">Canal: todos</option>
              <option value="COUNTER">Solo mostrador</option>
              <option value="ORDERS">Solo encargos</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard title="Ingresos por día">
              <BarChart data={agg.byDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={40} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} cursor={{ fill: 'hsl(var(--accent) / 0.4)' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {verCanal('COUNTER') && (
                  <Bar dataKey="mostrador" name="Mostrador" stackId="canal" fill={GOLD} radius={verCanal('ORDERS') ? undefined : [4, 4, 0, 0]} />
                )}
                {verCanal('ORDERS') && (
                  <Bar dataKey="encargos" name="Encargos" stackId="canal" fill={BLUE} radius={[4, 4, 0, 0]} />
                )}
              </BarChart>
            </ChartCard>

            <ChartCard
              title="Mostrador vs encargo"
              /* ⚠️ Dice de qué está hecho cada tramo y que NO sigue al selector
                 de canal de arriba: filtrada a un canal, una dona de dos
                 tramos solo puede decir "100 %", que es justo la mentira que
                 esta tarjeta tenía hasta el 2026-10-10. */
              footnote={`Encargos = los ${paymentRows.length} abono(s) cobrado(s) en el periodo${
                agg.historicoCount > 0
                  ? ` más ${agg.historicoCount} total(es) semanal(es) importado(s) del Excel`
                  : ''
              }: un encargo cobra abonos, no genera una venta. El total (${money(
                agg.porCanal.total,
              )}) es la tarjeta "Dinero entrado por venta" de arriba. Compara los dos canales, así que no sigue al selector.`}
            >
              <PieChart>
                <Pie data={agg.tramosCanal} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                  {agg.tramosCanal.map((entry) => (
                    // Se colorea por la CLAVE (`kind`), no por el texto visible.
                    // Comparaba contra 'Encargo' y la etiqueta pasó a ser
                    // 'Encargo anterior' el 2026-09-14: la condición dejó de
                    // dar verdadera y la dona salía toda azul, sin fallar ni
                    // avisar. El texto cambia cuando cambia el negocio; la
                    // clave no.
                    //
                    // ⚠️ El par de colores es el MISMO que el de los otros tres
                    // gráficos por canal (mostrador oro / encargos azul). Venía
                    // al revés, así que en la misma pantalla el oro significaba
                    // mostrador en las barras y encargos en la dona: dos
                    // leyendas opuestas se leen mal incluso con los números
                    // bien.
                    <Cell key={entry.kind} fill={entry.kind === 'COUNTER' ? GOLD : BLUE} stroke="hsl(var(--card))" />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ChartCard>

            <ChartCard title="Gasto por tipo de recurso">
              <BarChart data={agg.byResource} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis type="category" dataKey="recurso" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={90} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} cursor={{ fill: 'hsl(var(--accent) / 0.4)' }} />
                <Bar dataKey="gasto" fill={BLUE} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartCard>

            <ChartCard
              title="Ingresos por día de la semana"
              footnote={
                agg.historicoCount > 0
                  ? `No incluye ${agg.historicoCount} registro(s) del Excel (${money(agg.historicoTotal)}): son totales SEMANALES fechados todos el lunes, no ventas de un día.`
                  : undefined
              }
            >
              <BarChart data={agg.byWeekday}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={40} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} cursor={{ fill: 'hsl(var(--accent) / 0.4)' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {verCanal('COUNTER') && (
                  <Bar dataKey="mostrador" name="Mostrador" stackId="canal" fill={GOLD} radius={verCanal('ORDERS') ? undefined : [4, 4, 0, 0]} />
                )}
                {verCanal('ORDERS') && (
                  <Bar dataKey="encargos" name="Encargos" stackId="canal" fill={BLUE} radius={[4, 4, 0, 0]} />
                )}
              </BarChart>
            </ChartCard>
          </div>
        </>
      )}

      {/* Vista ANUAL: tiene su propio selector de año y NO responde al filtro
          de arriba, igual que Metas, el punto de equilibrio y Reposición. */}
      <AnnualIncome />
    </div>
  );
}

/**
 * LA CADENA DE CAJA: "venías con $X · este mes $Y · te queda $Z".
 *
 * Los tres números CIERRAN (`Z = X + Y`) porque el del medio lo deriva
 * `cashChain` de los otros dos. Es la pieza que faltaba el 2026-10-10: con dos
 * tarjetas sueltas —un resultado del mes y un saldo histórico— no había forma
 * de ver que no hablaban de lo mismo.
 *
 * ⚠️ El del medio NO se pinta de rojo cuando es negativo: un mes en contra con
 * plata en la cuenta no es una emergencia. La alarma es del saldo, que es el
 * único de los tres que lleva color propio (su `Stat` de al lado). Acá el signo
 * se lee en el signo: "+" cuando sube y el "−" que ya trae el monto.
 *
 * ⚠️ **LA PALABRA ACOMPAÑA AL NÚMERO** (2026-10-10). Con un periodo ya CERRADO
 * el extremo derecho es el cierre de ese periodo, no lo que hay hoy: decir "te
 * queda" sobre el saldo del 30 de septiembre es afirmar que esa plata está
 * ahora en la cuenta. Dice "cerró con", con el día, y agrega qué hay hoy — que
 * es el número de la tarjeta de al lado. Son dos números distintos a propósito
 * y cada uno tiene que decir cuál es.
 */
function CadenaDeCaja({
  cadena,
  periodo,
  cierre,
  saldoHoy,
  money,
}: {
  cadena: CashChain;
  periodo: string;
  /** Día en que cerró el periodo, o `null` si sigue abierto (= hasta hoy). */
  cierre: string | null;
  saldoHoy: number;
  money: (n: number) => string;
}) {
  const tramos = [
    { texto: 'venías con', monto: money(cadena.before), fuerte: false },
    { texto: periodo, monto: `${cadena.delta > 0 ? '+' : ''}${money(cadena.delta)}`, fuerte: false },
    { texto: cierre ? 'cerró con' : 'te queda', monto: money(cadena.after), fuerte: true },
  ];

  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-xl border border-border bg-card px-4 py-3 text-sm">
      {tramos.map((t, i) => (
        <React.Fragment key={t.texto}>
          {i > 0 && (
            <span aria-hidden className="text-muted-foreground/60">
              ·
            </span>
          )}
          <span className="text-muted-foreground">{t.texto}</span>
          <span className={cn('tabular font-semibold', t.fuerte && 'font-display text-base')}>
            {t.monto}
          </span>
        </React.Fragment>
      ))}
      {cierre && (
        <span className="text-muted-foreground">
          al {formatStoredDay(cierre)} · hoy en caja{' '}
          <span className="tabular font-semibold text-foreground">{money(saldoHoy)}</span>
        </span>
      )}
    </div>
  );
}

/**
 * LA CAJA DE UN AVISO DEL DASHBOARD — una sola para los cuatro.
 *
 * ⚠️ **No es prolijidad: es la condición para que un aviso se lea como un
 * aviso.** Los tres primeros se escribieron por separado repitiendo las mismas
 * clases, y el cuarto tenía que sumar un botón de descartar: con cuatro cajas
 * escritas a mano, la que se tocara iba a quedar distinta y en esta pantalla
 * eso significa que ninguna de las cuatro se distingue del contenido.
 *
 * ⚠️ **El botón de descartar va FUERA del `Link`**, como hermano y no como
 * hijo: anidado, tocarlo navega además de descartar (un `<button>` dentro de
 * un `<a>` tampoco es HTML válido).
 */
interface PropsDeAviso {
  icono: React.ReactNode;
  to: string;
  /** La parte en negrita: qué pasa, con su número. */
  titulo: React.ReactNode;
  /** El detalle apagado: por qué importa y qué hacer. */
  detalle: React.ReactNode;
  /** Sin esto el aviso no se puede callar (los dos de datos viejos sí se pueden). */
  onDescartar?: () => void;
  descartarLabel?: string;
}

function AvisoDelDashboard({ icono, to, titulo, detalle, onDescartar, descartarLabel }: PropsDeAviso) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 transition-colors hover:bg-amber-500/15">
      <Link to={to} className="flex min-w-0 flex-1 items-center gap-3">
        {icono}
        <div className="min-w-0 flex-1 text-sm">
          <span className="font-semibold text-amber-600 dark:text-amber-400">{titulo}</span>{' '}
          <span className="text-muted-foreground">{detalle}</span>
        </div>
      </Link>
      {onDescartar && (
        <button
          type="button"
          onClick={onDescartar}
          aria-label={descartarLabel}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-amber-600 transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-400"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** Aviso proactivo: productos cuyo margen cayó por debajo del mínimo (devaluación). */
function ProfitabilityAlert() {
  const { data: products } = useStoreProducts();
  const alerts = storeProductsBelowMargin(products);
  if (alerts.length === 0) return null;
  return (
    <AvisoDelDashboard
      to="/store"
      icono={<AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />}
      titulo={
        <>
          {alerts.length} {alerts.length === 1 ? 'producto ya no da' : 'productos ya no dan'} el margen esperado.
        </>
      }
      detalle={
        <>
          Los costos subieron: {alerts.slice(0, 3).map((p) => p.name).join(', ')}
          {alerts.length > 3 ? '…' : ''}. Revísalos y ajusta precios.
        </>
      }
    />
  );
}

/**
 * UN RECORDATORIO ya resuelto: lo que necesita la caja del aviso, más lo que
 * necesita el renglón que los agrupa.
 *
 * ⚠️ **Son HOOKS y no componentes** (2026-10-10). Los dos recordatorios se
 * dibujaban cada uno por su cuenta y decidían adentro si aparecían, así que
 * desde afuera **no se podía saber cuántos hay** — y eso es exactamente lo que
 * el renglón colapsado necesita saber (con uno no se colapsa; con cero no se
 * dibuja nada). Devolver el aviso en vez de dibujarlo deja la decisión de
 * AGRUPAR en un solo lugar, sin que ninguno de los dos sepa del otro.
 */
interface Recordatorio extends PropsDeAviso {
  /** Para el `key` de la lista. */
  clave: string;
  /**
   * De qué es, en minúscula y sin punto, para el renglón colapsado:
   * "conteo de stock". ⚠️ **El renglón lo lee de acá y no de una lista
   * escrita a mano**: con la lista, el tercer recordatorio que se sume
   * quedaría sin nombrar y nadie se enteraría.
   */
  resumen: string;
  /** Un recordatorio SIEMPRE se puede callar: es la mitad de por qué es un recordatorio. */
  onDescartar: () => void;
  descartarLabel: string;
}

/**
 * Recordatorio: empezó un mes nuevo y el conteo del anterior quedó sin cerrar
 * (2026-10-10).
 *
 * ⚠️ **Vive en el Dashboard y no en Stock del mes** (decisión del dueño): el
 * mes pasado no contó porque **no entró** a esa pantalla, así que un aviso que
 * viviera ahí llega tarde por definición.
 *
 * ⚠️ **Acá no se decide nada**: quién avisa es `conteoDeStockPendiente` de
 * shared, con el "hoy" en día LOCAL (`todayKey()`) como parámetro. Las tres
 * puertas que apagan el aviso —el mes anterior cerrado, ningún mes cerrado
 * todavía, el cierre adelantado— están probadas ahí.
 *
 * ⚠️ **El descarte se guarda con el MES PENDIENTE**, no con "descartado:
 * true": así dura hasta que el mes cambie. Si volviera al recargar sería
 * ruido; si no volviera nunca, sería un aviso perdido.
 */
/** `'2026-09'` → `'2026-10'` (en UTC, como el resto de los meses guardados). */
function mesSiguiente(month: string): string {
  const d = monthStart(month);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return monthKey(d);
}

function useRecordatorioDeConteo(): Recordatorio | null {
  const { data } = useLastClosedStockMonth();
  const [descartado, setDescartado] = usePersistentState<string | null>(
    'dashboard:aviso-conteo',
    null,
  );
  // Mientras la consulta viaja no hay nada que decir: con `undefined` el aviso
  // no puede aparecer y tampoco se afirma que no haga falta.
  const pendiente = data ? conteoDeStockPendiente(data.month, todayKey()) : null;
  // ⚠️ El descarte del ÚLTIMO día lleva su propia clave (revisión final, 2026-12-01): el
  // "te toca" del 30 y el "falta contar" del 1 son el MISMO mes, y con una sola clave callar
  // el primero escondía el atraso todo el mes siguiente.
  const claveDescarte = pendiente ? (pendiente.alCierre ? `${pendiente.mes}:cierre` : pendiente.mes) : null;
  if (!pendiente || descartado === claveDescarte) return null;

  const mes = labelMes(pendiente.mes);
  // Con VARIOS meses sin cerrar el enlace va al MÁS VIEJO: cerrar primero el nuevo
  // apagaría el aviso (el "último cerrado" pasaría a ser ese) y el viejo no se pediría nunca.
  const aContar = pendiente.meses > 1 ? mesSiguiente(pendiente.ultimoCerrado) : pendiente.mes;
  return {
    clave: 'conteo',
    resumen: 'conteo de stock',
    // El mes pendiente viaja en el enlace: sin eso la pantalla abre en el mes
    // EN CURSO —que todavía no se puede cerrar— y hay que volver con la flecha.
    // Al modo «Contar una por una» (2026-11-30): es el que se usa en el teléfono.
    to: `/filament/stock/rapido?mes=${aContar}`,
    icono: <ClipboardList className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
    titulo: pendiente.alCierre && pendiente.meses === 1 ? (
      <>Te toca contar el filamento de {mes}.</>
    ) : pendiente.meses === 1 ? (
        <>Falta contar el stock de {mes}.</>
      ) : (
        <>
          Faltan {pendiente.meses} conteos de stock: el último cerrado es{' '}
          {labelMes(pendiente.ultimoCerrado)}.
        </>
      ),
    detalle: pendiente.alCierre && pendiente.meses === 1 ? (
      <>
        Hoy es el último día del mes: ya se puede cerrar. Cuéntalo mirando el estante, de a una ficha.
      </>
    ) : (
      <>
        Ese mes terminó sin el conteo de rollos, así que no se sabe cuánto filamento se consumió ni
        qué hay que reponer. Cuéntalo mirando el estante.
      </>
    ),
    onDescartar: () => setDescartado(claveDescarte),
    descartarLabel: `Descartar el aviso del conteo de ${mes}`,
  };
}

/**
 * Aviso proactivo: campañas en pérdida o en riesgo (la publicidad no rinde).
 *
 * ⚠️ Solo las VIGENTES. Hasta el 2026-10-02 avisaba de campañas terminadas el
 * 23/09 pidiendo "revísalas antes de seguir invirtiendo": una orden imposible
 * de cumplir sobre algo que ya cerró. Pedir una acción que no se puede hacer es
 * peor que no avisar — enseña a ignorar el aviso.
 */
function CampaignAlert() {
  const { data: campaigns } = useCampaigns();
  const alerts = (campaigns ?? []).filter((c) => {
    if (!isCampaignVigente(c)) return false;
    const h = campaignHealth(c.stats);
    return c.stats.invested > 0 && (h === 'LOSS' || h === 'AT_RISK');
  });
  if (alerts.length === 0) return null;
  return (
    <AvisoDelDashboard
      to="/campaigns"
      icono={<Megaphone className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />}
      titulo={
        <>
          {alerts.length} {alerts.length === 1 ? 'campaña no está rindiendo' : 'campañas no están rindiendo'}.
        </>
      }
      detalle={
        <>
          Gastas más de lo que dejan: {alerts.slice(0, 3).map((c) => c.name).join(', ')}
          {alerts.length > 3 ? '…' : ''}. Revísalas antes de seguir invirtiendo.
        </>
      }
    />
  );
}

/**
 * Recordatorio: hace mucho que no se lee el contador de horas de ninguna
 * máquina (2026-10-10).
 *
 * Hay DOS lecturas desde que existe la pantalla de Producción, las dos del
 * mismo mes: no era una pantalla de más, era una pantalla sin aviso. Decisión
 * del dueño: va el recordatorio y la pantalla se queda.
 *
 * ⚠️ **Acá no se decide nada**: avisa `lecturaDeHorasPendiente` de shared, con
 * `todayKey()` como "hoy" y el umbral `DIAS_SIN_LECTURA` justificado allá (no
 * un número suelto en un `if`). Sin impresoras cargadas no aparece.
 *
 * ⚠️ **Sin NINGUNA lectura el aviso dice OTRA cosa**: "hace N días desde la
 * última" no se puede afirmar cuando no hubo una última, y un aviso que miente
 * en su número es peor que no estar.
 */
function useRecordatorioDeLecturas(): Recordatorio | null {
  const { data } = usePrinterUsage();
  const [descartado, setDescartado] = usePersistentState<string | null>(
    'dashboard:aviso-lecturas',
    null,
  );
  const hoy = todayKey();
  const pendiente = data ? lecturaDeHorasPendiente(data.printers, hoy) : null;
  // El descarte dura hasta que cambie el MES, igual que el del conteo: con una
  // bandera no volvería nunca y sería un aviso perdido.
  if (!pendiente || descartado === hoy.slice(0, 7)) return null;

  return {
    clave: 'lecturas',
    resumen: 'lecturas de horas',
    to: '/production',
    icono: <Gauge className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
    titulo:
      pendiente.dias == null ? (
        <>Nunca anotaste las horas de tus impresoras.</>
      ) : (
        <>Hace {pendiente.dias} días que no anotas las horas de tus impresoras.</>
      ),
    detalle: (
      <>
        Sin la lectura del contador no se sabe cuánta vida útil le queda a cada máquina, y el
        desgaste que cobras es un supuesto que nadie contrasta. Se anota una vez por mes.
      </>
    ),
    onDescartar: () => setDescartado(hoy.slice(0, 7)),
    descartarLabel: 'Descartar el aviso de las lecturas de horas',
  };
}

/**
 * `['a', 'b', 'c']` → `"a, b y c"`. El renglón colapsado se lee como una frase.
 *
 * ⚠️ **Sin un `if` de guarda, a propósito.** La primera versión abría con
 * `if (partes.length <= 1) return partes[0] ?? ''`, y esa rama es
 * INALCANZABLE: el renglón solo se dibuja con DOS recordatorios o más, así que
 * nadie la llama nunca con uno. Ninguna mutación la tumbaba — el mismo código
 * muerto que se ve cubierto y que ya apareció siete veces en este repo. El
 * contrato es **dos partes o más**, y el único que llama lo cumple por
 * construcción.
 *
 * (`Intl.ListFormat` haría esto sin código, pero sus tipos piden subir el
 * `lib` del `tsconfig` de ES2020 a ES2021 para toda la app: una decisión de
 * proyecto, no algo para colar en un cambio de alto del Dashboard.)
 */
function listaEnEspanol(partes: string[]): string {
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

const ID_RECORDATORIOS = 'dashboard-recordatorios';

/**
 * LOS RECORDATORIOS, EN UN SOLO RENGLÓN QUE SE DESPLIEGA (2026-10-10, decisión
 * del dueño).
 *
 * ⚠️ **El problema es de ALTO, y está medido**: con los cinco avisos
 * encendidos son ~440 px de un viewport de 844 (cada caja ~68 px más 20 de
 * separación), con el encabezado, el filtro de fechas y el checklist de
 * onboarding todavía arriba: los KPIs quedaban abajo del pliegue. Los tres
 * avisos que exigen una ACCIÓN —margen, campaña floja, compra atrasada— se
 * quedan a la vista; los dos recordatorios descartables se colapsan acá.
 *
 * ⚠️ **Con CERO no se dibuja NADA.** Un renglón que dijera "0 recordatorios"
 * ocupa lo mismo que el aviso que no hay y enseña a ignorar la fila.
 *
 * ⚠️ **Con UNO SOLO tampoco hay renglón: va el aviso, directo.** El renglón
 * mide lo mismo que el aviso que esconde, así que no recupera un píxel y
 * encima pide un toque para leer algo que ya cabía. "1 recordatorio" no dice
 * qué hay que hacer; el aviso sí.
 *
 * ⚠️ **El renglón NO es ámbar.** Los tres de arriba sí, y ahí está la mitad
 * del punto: si este compitiera por la misma atención no habríamos bajado el
 * ruido, solo el alto. Queda en gris con borde (en oscuro, `bg-muted` sin
 * borde es del mismo navy que la tarjeta y la fila se ve rota).
 *
 * ⚠️ **Desplegado/colapsado es de la SESIÓN** (`React.useState`, no
 * `usePersistentState`): nace cerrado en cada carga, que es el estado que
 * recupera el alto. Y no toca `localStorage`, así que no puede chocar con las
 * dos claves del descarte —`dashboard:aviso-conteo` y
 * `dashboard:aviso-lecturas`—, que guardan MESES y ya tienen su propia trampa
 * documentada.
 */
/**
 * Recordatorios de ENCARGOS (2026-10-12): una entrega que se pasó, uno
 * entregado sin cobrar, los que se entregan pronto y una cotización fría.
 *
 * ⚠️ **Acá no se decide nada**: las cuatro listas salen de `avisosDeEncargos`
 * (shared), con `todayKey()` como "hoy" y los dos umbrales justificados allá
 * con los datos reales del negocio, no como números sueltos en un `if`.
 *
 * ⚠️ **El descarte NO dura hasta fin de mes, a diferencia de los otros dos.**
 * Los de conteo y lecturas son tareas MENSUALES: callarlas hasta que cambie el
 * mes es exactamente su ritmo. Un encargo vencido no es una tarea del mes: es
 * una fila concreta. Si se callara por un mes, un encargo nuevo que se venza
 * mañana quedaría tapado por el descarte del de hoy. Por eso el descarte se
 * guarda contra **la lista de encargos afectados**: callas lo que estás
 * viendo, y en cuanto entra otro el aviso vuelve.
 *
 * ⚠️ **Son cuatro recordatorios y no uno.** Cada uno pide una acción distinta
 * —apurar, cobrar, preparar, insistir— y el dueño puede querer callar "se
 * entregan pronto" sin callar "vencidos". El renglón plegado ya los cuenta y
 * los nombra solo; no hay nada que tocar ahí.
 */
function useRecordatoriosDeEncargos(): Recordatorio[] {
  const { data } = useOrders();
  const [descartados, setDescartados] = usePersistentState<Record<string, string>>(
    'dashboard:avisos-encargos',
    {},
  );

  // Mientras la consulta viaja no se afirma nada: ni que hay avisos ni que no.
  const avisos = React.useMemo(
    () =>
      avisosDeEncargos(
        (data ?? []).map((o) => ({
          id: o.id,
          code: o.code,
          status: o.status,
          deliveryDate: o.deliveryDate ? o.deliveryDate.slice(0, 10) : null,
          // ⚠️ El saldo llega DERIVADO por el backend (`orderBalance`): no se
          // recalcula acá ni en shared. Una segunda cuenta del mismo número es
          // el bug que este proyecto viene cazando hace semanas.
          balance: o.balance,
          createdAt: o.createdAt.slice(0, 10),
        })),
        todayKey(),
      ),
    [data],
  );
  if (!data) return [];

  /** `#25, #26` — lo que el dueño dice en voz alta, y también la firma del descarte. */
  const codigos = (lista: { code: number }[]) =>
    lista
      .map((e) => e.code)
      .sort((a, b) => a - b)
      .join(',');

  const armar = (
    clave: string,
    lista: { code: number }[],
    icono: React.ReactNode,
    resumen: string,
    titulo: React.ReactNode,
    detalle: React.ReactNode,
    descartarLabel: string,
  ): Recordatorio | null => {
    if (lista.length === 0) return null;
    const firma = codigos(lista);
    if (descartados[clave] === firma) return null;
    return {
      clave,
      resumen,
      to: '/orders',
      icono,
      titulo,
      detalle,
      onDescartar: () => setDescartados({ ...descartados, [clave]: firma }),
      descartarLabel,
    };
  };

  const lista = (xs: { code: number }[]) => xs.map((e) => `#${e.code}`).join(', ');

  return [
    armar(
      'encargos-vencidos',
      avisos.vencidos,
      <AlarmClock className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
      'entregas pasadas de fecha',
      avisos.vencidos.length === 1 ? (
        <>Al encargo {lista(avisos.vencidos)} se le pasó la fecha de entrega.</>
      ) : (
        <>A {avisos.vencidos.length} encargos se les pasó la fecha: {lista(avisos.vencidos)}.</>
      ),
      <>
        Siguen abiertos y la fecha que les pusiste ya pasó. Si ya los entregaste, lo que falta es
        marcarlos; si no, el cliente lleva esperando más de lo prometido.
      </>,
      'Descartar el aviso de las entregas pasadas de fecha',
    ),
    armar(
      'encargos-sin-cobrar',
      avisos.sinCobrar,
      <HandCoins className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
      'encargos entregados sin cobrar',
      avisos.sinCobrar.length === 1 ? (
        <>Entregaste el encargo {lista(avisos.sinCobrar)} y todavía te deben.</>
      ) : (
        <>
          Hay {avisos.sinCobrar.length} encargos entregados con saldo: {lista(avisos.sinCobrar)}.
        </>
      ),
      <>
        La mercadería ya salió y la plata no entró. Es lo único de esta lista que es plata tuya
        afuera, y la caja no la cuenta hasta que la cobres.
      </>,
      'Descartar el aviso de los encargos entregados sin cobrar',
    ),
    armar(
      'encargos-proximos',
      avisos.proximos,
      <CalendarClock className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
      'entregas de los próximos días',
      avisos.proximos.length === 1 ? (
        <>El encargo {lista(avisos.proximos)} se entrega en los próximos días.</>
      ) : (
        <>
          Se entregan {avisos.proximos.length} encargos en los próximos días:{' '}
          {lista(avisos.proximos)}.
        </>
      ),
      <>
        Todavía están abiertos. No es un problema: es para que no te agarre el día de la entrega
        con la impresora ocupada.
      </>,
      'Descartar el aviso de las entregas próximas',
    ),
    armar(
      'encargos-cotizaciones',
      avisos.cotizacionesFrias,
      <FileClock className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
      'cotizaciones sin respuesta',
      avisos.cotizacionesFrias.length === 1 ? (
        <>La cotización {lista(avisos.cotizacionesFrias)} lleva semanas sin respuesta.</>
      ) : (
        <>
          Hay {avisos.cotizacionesFrias.length} cotizaciones sin respuesta:{' '}
          {lista(avisos.cotizacionesFrias)}.
        </>
      ),
      <>
        Quedaron en cotizado y nadie las movió. O se insiste, o se cancelan: una cotización vieja
        que sigue abierta ensucia la lista de encargos.
      </>,
      'Descartar el aviso de las cotizaciones sin respuesta',
    ),
  ].filter((r): r is Recordatorio => r !== null);
}

function RecordatoriosDelDashboard() {
  // ⚠️ Los dos hooks se llaman SIEMPRE y en este orden: son hooks, no se
  // pueden saltear según cuántos recordatorios haya.
  const conteo = useRecordatorioDeConteo();
  const lecturas = useRecordatorioDeLecturas();
  // ⚠️ Devuelve una LISTA (cuatro clases de aviso de encargos), no uno solo.
  // El renglón los cuenta y los nombra desde su `resumen`, así que sumar una
  // clase nueva no obliga a tocar nada más abajo.
  const encargos = useRecordatoriosDeEncargos();
  const [desplegado, setDesplegado] = React.useState(false);

  const recordatorios = [conteo, lecturas, ...encargos].filter(
    (r): r is Recordatorio => r !== null,
  );

  if (recordatorios.length === 0) return null;
  if (recordatorios.length === 1) return <AvisoDelDashboard {...recordatorios[0]} />;

  const deQueSon = listaEnEspanol(recordatorios.map((r) => r.resumen));
  return (
    <>
      <button
        type="button"
        onClick={() => setDesplegado((v) => !v)}
        aria-expanded={desplegado}
        // Solo cuando existe: un `aria-controls` que apunta a un id que no
        // está en el documento es una referencia rota.
        aria-controls={desplegado ? ID_RECORDATORIOS : undefined}
        className="flex w-full items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="shrink-0 font-semibold">{recordatorios.length} recordatorios</span>
        {/* Dice DE QUÉ son: "2 recordatorios" a secas es una caja cerrada, y
            una caja cerrada no se abre todos los días. Se corta con "…" para
            que el renglón sea UN renglón —que es su razón de existir— y el
            texto entero queda en el `title`. */}
        <span title={deQueSon} className="min-w-0 flex-1 truncate text-muted-foreground">
          {deQueSon}
        </span>
        {desplegado ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
      </button>
      {desplegado && (
        <div id={ID_RECORDATORIOS} className="space-y-5">
          {recordatorios.map((r) => (
            <AvisoDelDashboard key={r.clave} {...r} />
          ))}
        </div>
      )}
    </>
  );
}

/**
 * Aviso proactivo: facturas de compra que no llegaron cuando dijeron.
 *
 * ⚠️ **Usa `AvisoDelDashboard`, como los otros tres**: misma caja ámbar, mismo
 * ícono a la izquierda, el número en negrita y el detalle apagado al lado. Un
 * estilo de cartel propio en la misma pantalla hace que ninguno de los cuatro
 * se lea como un aviso.
 *
 * ⚠️ **El cálculo NO vive acá**: es `facturasAtrasadas` de shared, la misma
 * función que destaca las facturas en Compras. Si el Dashboard contara por su
 * cuenta, el día que una de las dos reglas cambie el aviso diría "3" y la
 * pantalla a la que lleva mostraría 2.
 *
 * ⚠️ El "hoy" se calcula acá, en día LOCAL (`todayKey`), y entra como
 * parámetro.
 */
function AtrasoDeCompraAlert() {
  const { data: facturas } = usePurchaseInvoices();
  const atrasadas = facturasAtrasadas(facturas ?? [], todayKey());
  if (atrasadas.length === 0) return null;

  // Los nombres se repiten si dos facturas son del mismo proveedor: se dice
  // una vez. "Filaven, Filaven" se lee como un error de la app.
  const porId = new Map((facturas ?? []).map((f) => [f.id, f]));
  const proveedores = [
    ...new Set(atrasadas.map((a) => porId.get(a.id)?.supplier?.name ?? 'Sin proveedor')),
  ];
  const peor = atrasadas[0];

  return (
    <AvisoDelDashboard
      to="/compras"
      icono={<PackageX className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />}
      titulo={
        <>
          {atrasadas.length}{' '}
          {atrasadas.length === 1 ? 'compra no llegó' : 'compras no llegaron'} cuando dijeron.
        </>
      }
      detalle={
        <>
          La más vieja la esperabas hace {peor.diasDeAtraso}{' '}
          {peor.diasDeAtraso === 1 ? 'día' : 'días'}: {proveedores.slice(0, 3).join(', ')}
          {proveedores.length > 3 ? '…' : ''}. Revísalas antes de volver a encargar.
        </>
      }
    />
  );
}

function ChartCard({
  title,
  footnote,
  children,
}: {
  title: string;
  /** Qué quedó FUERA del gráfico y por qué. Un dato excluido en silencio es peor que uno mal dibujado. */
  footnote?: string;
  children: React.ReactElement;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
        {footnote && <p className="mt-2 text-xs text-muted-foreground">{footnote}</p>}
      </CardContent>
    </Card>
  );
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/**
 * INGRESOS POR MES — la tabla "Ingresos por mes" del Excel del dueño, con el
 * año como filtro propio.
 *
 * ⚠️ Esta tarjeta NO responde al filtro de fechas de arriba: un año es su
 * propia pregunta. Es la misma regla que ya siguen Metas y el punto de
 * equilibrio (que miran el mes en curso) y Reposición de equipos (toda la
 * historia), por eso va al final y bajo un título que lo anuncia.
 *
 * Acá el histórico semanal del Excel SÍ cuenta: una semana cae dentro de un
 * mes, así que a esta granularidad el dato es válido (a diferencia de los
 * gráficos por día, donde todas esas filas caen falsamente en lunes).
 */
function AnnualIncome() {
  const { money } = useMoney();
  const anioActual = new Date().getFullYear();
  const mesActual = new Date().getMonth(); // 0..11, en día LOCAL
  const [anio, setAnio] = usePersistentState<number>('dashboard:anio', anioActual);
  const [orden, setOrden] = usePersistentState<'MES' | 'MONTO'>('dashboard:anio:orden', 'MES');

  const rango = rangoDeAnio(anio);
  const sales = useSales(rango);
  const payments = useOrderPayments(rango);
  // Para saber qué años ofrecer hace falta mirar TODA la historia, no el año elegido.
  const todasLasVentas = useSales({ from: undefined, to: undefined });

  const anios = React.useMemo(() => {
    const set = new Set<number>([anioActual]);
    for (const v of todasLasVentas.data ?? []) set.add(Number(v.date.slice(0, 4)));
    return [...set].sort((a, b) => b - a);
  }, [todasLasVentas.data, anioActual]);

  const filas = React.useMemo(() => {
    const porMes = ingresosPorMes(sales.data ?? [], payments.data ?? []);
    return MESES.map((mes, i) => ({ mes, indice: i, ...porMes[i] }));
  }, [sales.data, payments.data]);

  const total = filas.reduce((s, f) => s + f.total, 0);
  const ordenadas = orden === 'MES' ? filas : [...filas].sort((a, b) => b.total - a.total);

  /**
   * EL MES EN CURSO SE RESALTA, en la barra y en la fila.
   *
   * ⚠️ Solo cuando el año elegido es el actual: en 2025 no hay "este mes", y
   * pintar noviembre ahí afirmaría que estás parado en un mes que ya pasó.
   *
   * ⚠️ `mesActual` sale de `new Date().getMonth()`, que es hora LOCAL — la
   * clase de fecha correcta para "qué mes es hoy". Con `toISOString()` sería
   * UTC y desde las 20:00 de Caracas el último día del mes resaltaría el
   * siguiente (es el bug que este repo ya documentó en siete lugares).
   *
   * En la TABLA además hace falta: se puede ordenar por monto, así que el mes
   * en curso cae en cualquier posición y sin marca hay que buscarlo leyendo.
   */
  const esMesActual = (indice: number) => anio === anioActual && indice === mesActual;
  /**
   * Glow de marca sobre la columna del mes en curso.
   *
   * ⚠️ **Va como FILTRO de SVG declarado en `<defs>`, no como `style` ni como
   * `shadow-*`.** La barra es un `<path>` de SVG, así que una sombra de caja de
   * Tailwind no la pinta; y medido en el navegador, **Recharts DESCARTA el
   * `style` de un `<Cell>`** (al `<path>` le reenvía `fill` y `name`, nada
   * más), así que un `drop-shadow` de CSS tampoco llegaba: la barra salía
   * igual que las otras once y nada fallaba. El atributo `filter` sí viaja.
   */
  const FILTRO_RESALTE = 'glowMesActual';

  /**
   * El gráfico se corta en el mes ACTUAL. Dibujar noviembre y diciembre en $0
   * hace que la línea se desplome y se lea como un derrumbe del negocio, cuando
   * en realidad esos meses todavía no pasaron. En la TABLA sí se listan los 12
   * (decisión del dueño): ahí un 0 se entiende, en una línea no.
   */
  const datosGrafico = anio === anioActual ? filas.slice(0, mesActual + 1) : filas;

  return (
    <Card>
      <CardHeader className="flex-col items-start gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Ingresos por mes</CardTitle>
          <p className="text-sm text-muted-foreground">
            Año completo, independiente del filtro de arriba. Total {anio}: {money(total)}.
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Select
            className="w-full sm:w-28"
            aria-label="Año"
            value={String(anio)}
            onChange={(e) => setAnio(Number(e.target.value))}
          >
            {anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
          <Select
            className="w-full sm:w-40"
            aria-label="Orden de los meses"
            value={orden}
            onChange={(e) => setOrden(e.target.value as 'MES' | 'MONTO')}
          >
            <option value="MES">Orden: por mes</option>
            <option value="MONTO">Orden: mayor a menor</option>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={datosGrafico}>
              <defs>
                {/* La región del filtro se agranda a propósito: por defecto recorta al
                    borde de la barra y el halo quedaría cortado. */}
                <filter id={FILTRO_RESALTE} x="-75%" y="-75%" width="250%" height="250%">
                  {/* Dos halos encadenados: el segundo toma la salida del primero, así
                      el brillo se nota sobre el navy de la tarjeta sin desdibujar la barra. */}
                  <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor={GOLD} floodOpacity={1} />
                  <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor={GOLD} floodOpacity={0.85} />
                </filter>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="mes"
                // Recharts tipa `x`/`y` como `string | number`: se convierten acá.
                tick={(props: { x?: string | number; y?: string | number; payload: { value: string } }) => {
                  const { x, y, payload } = props;
                  const actual = esMesActual(MESES.indexOf(payload.value));
                  return (
                    <text
                      x={Number(x)}
                      y={Number(y) + 12}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={actual ? 700 : 400}
                      fill={actual ? GOLD : 'hsl(var(--muted-foreground))'}
                    >
                      {payload.value.slice(0, 3)}
                    </text>
                  );
                }}
              />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={40} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} cursor={{ fill: 'hsl(var(--accent) / 0.4)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="mostrador" name="Mostrador" stackId="canal" fill={GOLD}>
                {datosGrafico.map((f) => (
                  <Cell key={f.mes} fill={GOLD} filter={esMesActual(f.indice) ? `url(#${FILTRO_RESALTE})` : undefined} />
                ))}
              </Bar>
              <Bar dataKey="encargos" name="Encargos" stackId="canal" fill={BLUE} radius={[4, 4, 0, 0]}>
                {datosGrafico.map((f) => (
                  <Cell key={f.mes} fill={BLUE} filter={esMesActual(f.indice) ? `url(#${FILTRO_RESALTE})` : undefined} />
                ))}
              </Bar>
              <Line type="monotone" dataKey="total" name="Total" stroke={GREEN} strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 font-semibold">Mes</th>
                <th className="py-2 text-right font-semibold">Ingresos</th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.map((f) => {
                const futuro = anio === anioActual && f.indice > mesActual;
                const actual = esMesActual(f.indice);
                return (
                  <tr
                    key={f.mes}
                    className={cn(
                      'border-b border-border/70 last:border-0',
                      actual && 'bg-brand-yellow/10',
                    )}
                  >
                    <td
                      className={cn(
                        'py-1.5',
                        futuro && 'text-muted-foreground/60',
                        actual && 'font-semibold text-brand-yellow-ink',
                      )}
                    >
                      {f.mes}
                      {futuro && <span className="ml-1.5 text-xs">(no llegó)</span>}
                      {actual && <span className="ml-1.5 text-xs font-normal">(este mes)</span>}
                    </td>
                    <td
                      className={cn(
                        'py-1.5 text-right tabular',
                        f.total === 0 && 'text-muted-foreground',
                        actual && 'font-semibold',
                      )}
                    >
                      {money(f.total)}
                    </td>
                  </tr>
                );
              })}
              <tr className="font-semibold">
                <td className="py-2">Total</td>
                <td className="py-2 text-right tabular">{money(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
