import {
  cambiosDeFicha,
  productosTocados,
  type CambioDeFicha,
  type OrderLineDto,
  type ProductoParaEncargo,
} from '@calc3d/shared';
import { aLineaDelMotor, recalcularPrecios } from './producto-para-encargo';

/**
 * EDITAR UN ENCARGO YA CREADO (spec «encargos desde productos» §6.2.1).
 *
 * Las líneas son POSICIONALES (no tienen id), así que para saber «cómo estaba esta línea
 * al abrir la edición» cada línea existente lleva una marca con su versión original. La
 * marca es una clave `Symbol`:
 * - **viaja sola**: el editor cambia una línea con `{ ...l, ...cambio }` y quita con
 *   `filter`, y los dos conservan las claves `Symbol`; una línea AGREGADA no la tiene, que
 *   es justo el `undefined` que pide `cambiosDeFicha`;
 * - **no puede salir por la red aunque alguien se olvide de quitarla**: `JSON.stringify`
 *   ignora las claves `Symbol`. Igual se quita antes de guardar (`sinMarca`), para que el
 *   `PATCH` lleve exactamente las claves de la línea.
 * Se descartó un arreglo paralelo de «líneas anteriores»: habría que adivinar desde
 * afuera si el editor agregó, quitó o cambió (recibe la lista entera) y mantener dos
 * arreglos alineados. Y un `WeakMap` por objeto se pierde con cada `{ ...l }`.
 */
const ORIGINAL: unique symbol = Symbol('linea-original');

export type LineaEnEdicion = OrderLineDto & { [ORIGINAL]?: OrderLineDto };

/** Las líneas guardadas, cada una marcada con su versión original. */
export const marcarOriginales = (lineas: OrderLineDto[]): LineaEnEdicion[] =>
  lineas.map((l) => ({ ...l, [ORIGINAL]: l }));

/** Cómo estaba la línea al abrir la edición; `undefined` si se agregó en esta edición. */
export const lineaOriginal = (l: LineaEnEdicion): OrderLineDto | undefined => l[ORIGINAL];

/** La línea tal como se manda al servidor: sin la marca, con su `unitCost` intacto. */
export function sinMarca(l: LineaEnEdicion): OrderLineDto {
  const linea: LineaEnEdicion = { ...l };
  delete linea[ORIGINAL];
  return linea;
}

const motor = (lineas: OrderLineDto[]) => lineas.map(aLineaDelMotor);

/**
 * Cada cambio de líneas en la edición pasa por acá (opción 1 del dueño):
 * - se recalculan SOLO las líneas SUGERIDO de los productos TOCADOS respecto de lo
 *   guardado (cantidad, opciones, agregar o quitar una línea de ese producto);
 * - un producto que deja de estar tocado (25 → 75 → 25) vuelve a su precio GUARDADO en
 *   sus líneas SUGERIDO que ya existían: si no, se quedaría con el tramo de 75 sin que
 *   la cantidad lo justifique y sin aviso (la ficha no cambió).
 *   Solo en esa transición: un precio que el dueño escribe no cambia la huella del
 *   producto, así que no se le pisa.
 * Las ESPECIAL y las sueltas nunca se tocan.
 */
export function recalcularEdicion(
  guardadas: OrderLineDto[],
  previas: LineaEnEdicion[],
  nuevas: LineaEnEdicion[],
  productos: ProductoParaEncargo[],
): LineaEnEdicion[] {
  const tocados = productosTocados(motor(guardadas), motor(nuevas));
  const antesTocados = productosTocados(motor(guardadas), motor(previas));
  const conPrecios = recalcularPrecios(nuevas, productos, tocados) as LineaEnEdicion[];
  return conPrecios.map((l) => {
    const original = lineaOriginal(l);
    const vuelveAlGuardado =
      !!l.productId &&
      antesTocados.has(l.productId) &&
      !tocados.has(l.productId) &&
      l.priceMode === 'SUGERIDO' &&
      original?.priceMode === 'SUGERIDO' &&
      original.unitPrice !== l.unitPrice;
    return vuelveAlGuardado && original ? { ...l, unitPrice: original.unitPrice } : l;
  });
}

/** Las líneas que ya existían y cambiaron de precio PORQUE LA FICHA CAMBIÓ. */
export const cambiosDeFichaEnEdicion = (
  guardadas: OrderLineDto[],
  lineas: LineaEnEdicion[],
  productos: ProductoParaEncargo[],
): CambioDeFicha[] =>
  cambiosDeFicha(
    motor(guardadas),
    motor(lineas),
    lineas.map((l) => {
      const original = lineaOriginal(l);
      return original ? aLineaDelMotor(original) : undefined;
    }),
    productos,
  );

/** «Mantener el precio del encargo»: esas líneas vuelven a su precio anterior como ESPECIAL. */
export function mantenerPrecios(lineas: LineaEnEdicion[], cambios: CambioDeFicha[]): LineaEnEdicion[] {
  const indices = new Set(cambios.map((c) => c.indice));
  return lineas.map((l, i) => {
    const original = lineaOriginal(l);
    return indices.has(i) && original ? { ...l, unitPrice: original.unitPrice, priceMode: 'ESPECIAL' } : l;
  });
}
