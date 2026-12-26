import {
  aplicarPrecios,
  camposPublicables,
  descripcionDeLinea,
  diasDeProduccion,
  preciosDeEncargo,
  renglonesDeLinea,
  type OrderLine,
  type OrderLineDto,
  type PrecioDeLineaDeEncargo,
  type ProductoParaEncargo,
} from '@calc3d/shared';
import type { StoreProduct } from '@/features/store/api';
import { todayKey } from '@/lib/today';

/**
 * Puente entre la ficha de la tienda del panel (`StoreProduct`, con el dinero en
 * `string` porque Prisma manda los Decimal así) y lo que el motor de encargos de
 * `shared` necesita (`ProductoParaEncargo`, con números).
 *
 * Las reglas (tramos, recargos, plazos) NO viven acá: están en
 * `shared/calc/encargo-desde-producto.ts`. Esto solo traduce tipos.
 */
export function aProductoParaEncargo(p: StoreProduct): ProductoParaEncargo {
  return {
    id: p.id,
    name: p.name,
    priceUsd: Number(p.priceUsd),
    minQty: p.minQty,
    leadTimeDays: p.leadTimeDays,
    priceTiers: p.priceTiers,
    custom: p.custom,
    customRequired: p.customRequired ?? false,
    customFields: camposPublicables({ custom: true, customFields: p.customFields }),
    optionGroups: p.optionGroups.map((g) => ({
      name: g.name,
      required: g.required,
      options: g.options.map((o) => ({
        value: o.value,
        priceDeltaUsd: Number(o.priceDeltaUsd),
        leadTimeDays: o.leadTimeDays,
      })),
    })),
  };
}

/**
 * El costo de HOY por unidad de cada ficha (`recost.costNow`, el mismo que usa la
 * alerta de rentabilidad y el que el servidor congela al guardar). `null` = ficha
 * sin costeo. Sirve para el aviso de margen de una línea NUEVA, antes de guardar.
 */
export function costosDeHoy(productos: StoreProduct[]): Record<string, number | null> {
  return Object.fromEntries(productos.map((p) => [p.id, p.recost?.costNow ?? null]));
}

/**
 * El DTO admite `unit: null` y el motor no: para preguntarle al motor se pasa
 * `undefined`. Solo para leer — las líneas que se guardan conservan su forma.
 */
export const aLineaDelMotor = (l: OrderLineDto): OrderLine => ({ ...l, unit: l.unit ?? undefined });

export const preciosDeLineas = (
  lineas: OrderLineDto[],
  productos: ProductoParaEncargo[],
): PrecioDeLineaDeEncargo[] => preciosDeEncargo(lineas.map(aLineaDelMotor), productos);

/** La línea SIN sus campos: esos van aparte, uno por renglón. */
export const descripcionDeLineaDto = (l: OrderLineDto): string =>
  descripcionDeLinea({ ...aLineaDelMotor(l), customFields: undefined });

/** La descripción y, debajo, cada campo con su nombre. */
export const renglonesDeLineaDto = (l: OrderLineDto): string[] => renglonesDeLinea(aLineaDelMotor(l));

/**
 * `aplicarPrecios` sobre las líneas del formulario: solo cambia el `unitPrice` de las
 * que el motor recalcula y deja el resto del objeto tal cual (no convierte `unit`,
 * no agrega claves). Quién decide QUÉ se recalcula es el formulario que lo llama:
 * «Nuevo encargo» recalcula todo; la edición, solo los productos tocados.
 */
export function recalcularPrecios(
  lineas: OrderLineDto[],
  productos: ProductoParaEncargo[],
  recalcular: Set<string> | 'todos',
): OrderLineDto[] {
  const nuevas = aplicarPrecios(lineas.map(aLineaDelMotor), productos, recalcular);
  return lineas.map((l, i) => (nuevas[i].unitPrice === l.unitPrice ? l : { ...l, unitPrice: nuevas[i].unitPrice }));
}

/** El mayor plazo de producción entre todas las líneas de producto; `null` si ninguna dice. */
export function plazoDelEncargo(lineas: OrderLineDto[], productos: ProductoParaEncargo[]): number | null {
  let mayor: number | null = null;
  for (const l of lineas) {
    const p = l.productId ? productos.find((x) => x.id === l.productId) : undefined;
    if (!p) continue;
    const dias = diasDeProduccion(aLineaDelMotor(l), p);
    if (dias !== null && (mayor === null || dias > mayor)) mayor = dias;
  }
  return mayor;
}

/** Hoy + `dias`, en la zona del usuario, como `AAAA-MM-DD` (el valor de un `<input type="date">`). */
export function hoyMasDias(dias: number, base = new Date()): string {
  return todayKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias));
}
