import { repartoPorCanal, type CanalDeIngreso } from '@calc3d/shared';

/**
 * Los doce meses de «Ingresos por mes», por canal.
 *
 * ⚠️ El reparto es de `repartoPorCanal`, la misma regla de las tarjetas y la
 * dona: sumar las ventas a mano acá ponía el histórico semanal del Excel
 * (`ENCARGO`) en la barra de mostrador.
 */
export function ingresosPorMes(
  ventas: readonly { date: string; amount: number; kind: CanalDeIngreso }[],
  abonos: readonly { date: string; amount: number }[],
): { mostrador: number; encargos: number; total: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const delMes = (fila: { date: string }) => Number(fila.date.slice(5, 7)) === i + 1;
    const { mostrador, encargos, total } = repartoPorCanal(ventas.filter(delMes), abonos.filter(delMes));
    return { mostrador, encargos, total };
  });
}
