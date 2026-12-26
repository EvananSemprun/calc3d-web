import { useState, type ReactNode } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  diasDeProduccion,
  camposQueFaltan,
  faltaPersonalizacion,
  orderTotal,
  type OrderLineDto,
  type PrecioDeLineaDeEncargo,
  type ProductoParaEncargo,
} from '@calc3d/shared';
import { Badge, Button, Input, NumberInput } from '@/components/ui';
import { useMoney, useSettings } from '@/features/settings/useSettings';
import { useUsdt } from '@/features/settings/useUsdt';
import { DatosDePersonalizacion } from './DatosDePersonalizacion';
import { ElegirProducto, gruposObligatoriosSinElegir } from './ElegirProducto';
import { aLineaDelMotor, descripcionDeLineaDto, preciosDeLineas } from './producto-para-encargo';

/** Línea nueva en blanco (la unidad por defecto del pedido es la pieza). */
export const EMPTY_ORDER_LINE: OrderLineDto = {
  description: '',
  quantity: 1,
  unit: 'u',
  unitPrice: 0,
};

/** Compara precios a 4 decimales, la precisión del motor: 1,7 y 1,70000001 son el mismo. */
const mismoPrecio = (a: number, b: number) => Math.round(a * 10000) === Math.round(b * 10000);

/**
 * EDITOR DE ARTÍCULOS de un encargo — el mismo en todos los formularios que
 * tienen líneas de pedido.
 *
 * Tres cosas que antes no estaban:
 * - **Los inputs se anuncian.** Cantidad y precio eran dos `spinbutton` sin
 *   etiqueta, sin placeholder y sin `aria-label`: un lector de pantalla decía
 *   "spinbutton, spinbutton". Ahora cada uno dice qué es y de qué artículo.
 * - **Los encabezados van UNA vez** en escritorio (`Descripción · Cant. ·
 *   Precio · Subtotal`). Debajo de 640 px se apilan, y ahí un encabezado de
 *   columna no significa nada: cada artículo pasa a ser un bloque con sus
 *   propias etiquetas visibles (duplican el `aria-label`, así que van
 *   `aria-hidden` para que no se anuncien dos veces).
 * - **Subtotal por línea y TOTAL en vivo.** Antes se creaba un encargo sin ver
 *   cuánto sumaba.
 *
 * **Líneas de producto** (2026-11-28, spec «encargos desde productos» §6.5), solo si
 * se pasa `productos`: debajo de cada una sale el texto que se va a leer en los
 * documentos, el tramo aplicado o la insignia «precio especial», los avisos y los
 * días de producción.
 *
 * ⚠️ **Este editor NO recalcula precios.** Emite las líneas cambiadas y el formulario
 * decide qué recalcular con `recalcularPrecios` («Nuevo encargo» todo; la edición,
 * solo los productos tocados). Lo único que decide acá es el `priceMode`: escribir un
 * precio distinto del sugerido lo vuelve `ESPECIAL`, «Usar el sugerido» lo vuelve
 * `SUGERIDO`.
 */
export function OrderLinesEditor({
  lines,
  onChange,
  currencyLabel,
  extra,
  productos,
  costos,
  bloquearProductos = false,
}: {
  lines: OrderLineDto[];
  onChange: (lines: OrderLineDto[]) => void;
  /** Moneda elegida del documento: muestra el equivalente del total. */
  currencyLabel?: string | null;
  /** Acción propia del formulario al lado del título (p. ej. "+ Desde productos"). */
  extra?: ReactNode;
  /**
   * Las fichas de la tienda YA CARGADAS. Sin esto el editor se porta como antes
   * (líneas sueltas). ⚠️ No pasar `[]` mientras la consulta carga: cada línea de
   * producto diría «este producto ya no existe».
   */
  productos?: ProductoParaEncargo[];
  /** Costo de HOY por unidad de cada ficha (`recost.costNow`), para el aviso de una línea nueva. */
  costos?: Record<string, number | null>;
  /**
   * Las líneas de PRODUCTO no se tocan (las sueltas sí). Es para la edición mientras las
   * fichas cargan: sin ellas el editor no puede recalcular el precio y guardaría el viejo.
   */
  bloquearProductos?: boolean;
}) {
  const { money, unitMoney, moneyInRate, rateByLabel } = useMoney();
  const [opcionesDe, setOpcionesDe] = useState<number | null>(null);

  const setLine = (i: number, patch: Partial<OrderLineDto>) =>
    onChange(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const removeLine = (i: number) => onChange(lines.filter((_, idx) => idx !== i));

  const precios = productos ? preciosDeLineas(lines, productos) : null;
  const productoDe = (l: OrderLineDto) =>
    l.productId && productos ? productos.find((p) => p.id === l.productId) : undefined;

  /**
   * Un precio escrito a mano: igual al sugerido sigue SUGERIDO; distinto, ESPECIAL.
   * ⚠️ Una línea VIEJA de producto (sin `priceMode`) nunca se recalculó: escribirle un
   * precio la vuelve ESPECIAL aunque coincida, para no convertirla en silencio en una
   * línea que de ahí en más se recalcula sola.
   */
  const cambiarPrecio = (i: number, unitPrice: number) => {
    const l = lines[i];
    if (!l.productId || !precios) return setLine(i, { unitPrice });
    const sugerido = precios[i].sugerido;
    const priceMode =
      l.priceMode === 'SUGERIDO' && sugerido !== null && mismoPrecio(unitPrice, sugerido) ? 'SUGERIDO' : 'ESPECIAL';
    setLine(i, { unitPrice, priceMode });
  };

  // El total se calcula con el MISMO helper del motor que usa el backend, para
  // que lo que se ve al crear sea lo que después muestra el encargo.
  // `unit` del DTO admite null y el helper no: solo hacen falta los tres campos.
  const total = orderTotal(
    lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice })),
  );
  const rate = rateByLabel(currencyLabel);

  // Escritorio: descripción elástica + tres columnas angostas + el tacho.
  const cols = 'sm:grid-cols-[minmax(0,1fr)_3.75rem_5rem_4rem_1.5rem]';
  const lineaEnOpciones = opcionesDe !== null ? lines[opcionesDe] : undefined;
  const productoEnOpciones = lineaEnOpciones ? productoDe(lineaEnOpciones) : undefined;

  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-card/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Artículos
        </p>
        {extra}
      </div>

      {/* Encabezados: una sola vez, y solo cuando las columnas existen. */}
      <div
        aria-hidden
        className={`hidden gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid ${cols}`}
      >
        <span>Descripción</span>
        <span className="text-right">Cant.</span>
        <span className="text-right">Precio</span>
        <span className="text-right">Subtotal</span>
        <span />
      </div>

      <div className="space-y-2 sm:space-y-1.5">
        {lines.map((l, i) => {
          const subtotal = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
          const n = i + 1;
          const bloqueada = bloquearProductos && !!l.productId;
          return (
            <div
              key={i}
              className={`grid grid-cols-2 items-end gap-2 rounded-lg border border-border/70 bg-muted/20 p-3 sm:items-center sm:gap-1.5 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 ${cols}`}
            >
              <div className="col-span-2 space-y-1 sm:col-span-1 sm:space-y-0">
                <span aria-hidden className="block text-xs text-muted-foreground sm:hidden">
                  Descripción
                </span>
                <Input
                  placeholder="Descripción"
                  aria-label={`Descripción del artículo ${n}`}
                  disabled={bloqueada}
                  value={l.description}
                  onChange={(e) => setLine(i, { description: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:space-y-0">
                <span aria-hidden className="block text-xs text-muted-foreground sm:hidden">
                  Cantidad
                </span>
                <NumberInput
                  aria-label={`Cantidad del artículo ${n}`}
                  disabled={bloqueada}
                  value={l.quantity}
                  onChange={(v) => setLine(i, { quantity: v })}
                />
              </div>
              <div className="space-y-1 sm:space-y-0">
                <span aria-hidden className="block text-xs text-muted-foreground sm:hidden">
                  Precio
                </span>
                <NumberInput
                  step="0.01"
                  aria-label={`Precio unitario del artículo ${n}`}
                  disabled={bloqueada}
                  value={l.unitPrice}
                  onChange={(v) => cambiarPrecio(i, v)}
                />
              </div>
              <div className="space-y-1 sm:space-y-0">
                <span aria-hidden className="block text-xs text-muted-foreground sm:hidden">
                  Subtotal
                </span>
                {/* Derivado, no editable: cantidad × precio. */}
                <p className="tabular truncate text-sm font-medium sm:text-right" title={money(subtotal)}>
                  {money(subtotal)}
                </p>
              </div>
              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar el artículo ${n}`}
                  disabled={bloqueada}
                  onClick={() => removeLine(i)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
              {precios && l.productId && (
                <DetalleDeProducto
                  linea={l}
                  numero={n}
                  primeraDelProducto={lines.findIndex((x) => x.productId === l.productId) === i}
                  producto={productoDe(l)}
                  precio={precios[i]}
                  costoDeHoy={costos?.[l.productId] ?? null}
                  unitMoney={unitMoney}
                  onUsarSugerido={(sugerido) => setLine(i, { unitPrice: sugerido, priceMode: 'SUGERIDO' })}
                  onCambiarOpciones={() => setOpcionesDe(i)}
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
        <Button variant="outline" size="sm" onClick={() => onChange([...lines, { ...EMPTY_ORDER_LINE }])}>
          <Plus className="h-4 w-4" /> Artículo
        </Button>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Total del encargo
          </p>
          <p className="tabular text-lg font-bold text-brand-yellow-ink">{money(total)}</p>
          {rate && (
            <p className="tabular text-xs text-muted-foreground">
              ≈ {moneyInRate(total, rate.rate, rate.currencyCode)}
            </p>
          )}
        </div>
      </div>

      {opcionesDe !== null && lineaEnOpciones && productoEnOpciones && (
        <ElegirProducto
          producto={productoEnOpciones}
          conCantidad={false}
          inicial={{ options: lineaEnOpciones.options, customNote: lineaEnOpciones.customNote, customFields: lineaEnOpciones.customFields }}
          onCerrar={() => setOpcionesDe(null)}
          onAceptar={({ options, customNote, customFields }) => {
            // Mismo producto: el costo por unidad no depende de las opciones, así
            // que un `unitCost` congelado se conserva.
            setLine(opcionesDe, { options, customNote, customFields });
            setOpcionesDe(null);
          }}
        />
      )}
    </div>
  );
}

/** Píldora ámbar: se puede guardar, pero mira esto. Con borde, porque el total en oro está cerca. */
const AMBAR = 'rounded-md border border-warning/50 bg-warning/10 px-2 py-1 text-xs font-medium text-warning';
/** Rojo: el precio quedó por debajo del costo (excepción documentada en «Rojo vs ámbar»). */
const ROJO = 'rounded-md bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive';

/**
 * Lo que una línea de producto dice debajo de la fila: el texto de los documentos,
 * el precio (tramo o especial), el plazo y los avisos. Ninguno bloquea.
 */
function DetalleDeProducto({
  linea,
  numero,
  primeraDelProducto,
  producto,
  precio,
  costoDeHoy,
  unitMoney,
  onUsarSugerido,
  onCambiarOpciones,
}: {
  linea: OrderLineDto;
  numero: number;
  /** El aviso de `minQty` es del PRODUCTO (suma de sus líneas): va una sola vez. */
  primeraDelProducto: boolean;
  producto: ProductoParaEncargo | undefined;
  precio: PrecioDeLineaDeEncargo;
  costoDeHoy: number | null;
  unitMoney: (n: number) => string;
  onUsarSugerido: (sugerido: number) => void;
  onCambiarOpciones: () => void;
}) {
  const { data: settings } = useSettings();
  const { money, percent } = useMoney();
  const usdt = useUsdt();

  // Costo de la línea: el congelado si lo tiene (también `null` = «sin costeo» congelado);
  // si la clave está AUSENTE es una línea nueva y se mira el costo de hoy de la ficha.
  const costo = linea.unitCost !== undefined ? linea.unitCost : costoDeHoy;
  const margen = usdt.margen(linea.unitPrice, costo);
  const minimo = settings?.productAlertMinMarginPct;
  // Sin `priceMode` (encargo viejo) la línea no se recalcula: se lee como especial (spec §6.1).
  const especial = linea.priceMode !== 'SUGERIDO';
  const conOpciones = (linea.options?.length ?? 0) > 0 || !!linea.customNote?.trim();
  const dias = producto ? diasDeProduccion(aLineaDelMotor(linea), producto) : null;
  const datosQueFaltan = producto ? camposQueFaltan(linea, producto) : [];
  const faltan = producto ? gruposObligatoriosSinElegir(producto, linea.options) : [];

  return (
    <div className="col-span-full space-y-1 pb-1 text-xs">
      {conOpciones && <p className="text-muted-foreground">{descripcionDeLineaDto(linea)}</p>}
      <DatosDePersonalizacion datos={linea.customFields} />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {especial ? (
          <>
            <Badge>precio especial</Badge>
            {precio.sugerido !== null && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-1.5 py-0.5 text-xs underline underline-offset-2"
                onClick={() => onUsarSugerido(precio.sugerido as number)}
              >
                Usar el sugerido ({unitMoney(precio.sugerido)})
              </Button>
            )}
          </>
        ) : (
          precio.tramoDesde !== null &&
          precio.sugerido !== null && (
            <span className="text-muted-foreground">
              {`tramo de ${precio.tramoDesde} · ${unitMoney(precio.sugerido)}`}
            </span>
          )
        )}
        {dias !== null && (
          <span className="text-muted-foreground">
            {`Producción: ${dias} ${dias === 1 ? 'día' : 'días'}`}
          </span>
        )}
        {/* También en una ficha personalizable sin grupos: así se corrige la nota. */}
        {producto && (producto.optionGroups.length > 0 || producto.custom) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-1.5 py-0.5 text-xs"
            aria-label={`Cambiar las opciones del artículo ${numero}`}
            onClick={onCambiarOpciones}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Opciones
          </Button>
        )}
      </div>

      {!producto && (
        <p className={AMBAR}>Este producto ya no existe en la tienda: el precio queda como está.</p>
      )}
      {faltan.length > 0 && <p className={AMBAR}>Falta elegir: {faltan.join(', ')}.</p>}
      {datosQueFaltan.length > 0 && <p className={AMBAR}>Faltan datos: {datosQueFaltan.join(', ')}.</p>}
      {producto && faltaPersonalizacion(linea, producto) && (
        <p className={AMBAR}>Falta la personalización.</p>
      )}
      {producto && primeraDelProducto && precio.cantidadDelProducto < producto.minQty && (
        <p className={AMBAR}>
          El pedido mínimo de {producto.name} es {producto.minQty} (van {precio.cantidadDelProducto}).
        </p>
      )}
      {margen && costo != null && margen.real < 0 ? (
        <p className={ROJO}>
          {margen.convertido && margen.nominal >= 0
            ? `Por debajo del costo en USDT: en BCV parece que ganas, pero entran ${money(margen.precioUsdt)} contra un costo de ${money(costo)}.`
            : `Por debajo del costo${margen.convertido ? '' : ' (nominal, sin tasas)'}: cada unidad pierde ${money(costo - margen.precioUsdt)}.`}
        </p>
      ) : (
        margen &&
        minimo != null &&
        margen.real < minimo && (
          <p className={AMBAR}>
            {`Bajo el margen mínimo: ${percent(margen.real, 0)} ${margen.convertido ? 'real (USDT)' : 'nominal, sin tasas'} contra un mínimo de ${percent(minimo, 0)}.`}
          </p>
        )
      )}
    </div>
  );
}
