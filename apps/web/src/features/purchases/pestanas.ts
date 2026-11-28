import type { PurchaseInvoice } from './api';

/**
 * LAS PESTAÑAS DE COMPRAS (2026-11-28): Por pagar · Pagadas · Anuladas.
 *
 * ⚠️ Clasifica con lo que la factura YA trae derivado del servidor —`saldo`,
 * `porRecibir`, `voidedAt`— y no vuelve a sumar abonos: una segunda cuenta del
 * saldo es la forma segura de que la pestaña y la tarjeta digan cosas distintas.
 *
 * - **Anuladas**: `voidedAt`. Manda sobre todo lo demás: una anulada con saldo
 *   no se debe.
 * - **Por pagar**: saldo > 0 (sin abonar o abonada en parte).
 * - **Pagadas**: saldo ≤ 0, incluidas las pagadas de más. ⚠️ Las que todavía no
 *   llegaron completas van PRIMERO y se cuentan aparte: pagaste y esperas la
 *   mercadería, que es justo lo que no se puede perder de vista al archivarla.
 */
export type FacturaClasificable = Pick<PurchaseInvoice, 'id' | 'saldo' | 'porRecibir' | 'voidedAt'>;

export interface FacturasPorPestana<T extends FacturaClasificable> {
  porPagar: T[];
  pagadas: T[];
  anuladas: T[];
  /** Cuántas de `pagadas` todavía esperan mercadería. */
  pagadasSinLlegar: number;
}

const faltaLlegar = (f: FacturaClasificable) => f.porRecibir > 0;

export function clasificarFacturas<T extends FacturaClasificable>(
  facturas: readonly T[],
): FacturasPorPestana<T> {
  const porPagar: T[] = [];
  const pagadasSinLlegar: T[] = [];
  const pagadasCompletas: T[] = [];
  const anuladas: T[] = [];

  for (const f of facturas) {
    if (f.voidedAt != null) anuladas.push(f);
    else if (f.saldo > 0) porPagar.push(f);
    else if (faltaLlegar(f)) pagadasSinLlegar.push(f);
    else pagadasCompletas.push(f);
  }

  return {
    porPagar,
    pagadas: [...pagadasSinLlegar, ...pagadasCompletas],
    anuladas,
    pagadasSinLlegar: pagadasSinLlegar.length,
  };
}

/** Las vistas tal como viajan en la URL (`?vista=pagadas`). */
export const VISTAS = ['por-pagar', 'pagadas', 'anuladas'] as const;
export type Vista = (typeof VISTAS)[number];

/** El nombre del parámetro de búsqueda que guarda la pestaña. */
export const PARAM_VISTA = 'vista';

/** Sin parámetro, o con uno que no existe, se abre en Por pagar. */
export const vistaDesdeParam = (valor: string | null): Vista =>
  (VISTAS as readonly string[]).includes(valor ?? '') ? (valor as Vista) : 'por-pagar';
