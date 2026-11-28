import { formatMoney } from '@calc3d/shared';

/**
 * Precio POR UNIDAD, para pantalla.
 *
 * `unitPrice` se guarda con 4 decimales (Decimal(12,4)) porque un insumo
 * barato no cuesta centavos redondos: 100 argollas a $0,0986. Con el formato de
 * dinero normal eso se leía $0,10, o sea 1,4 % más caro de lo que costó.
 *
 * - Menor a $1: hasta 4 decimales, con 2 como mínimo (sin ceros de relleno
 *   inútiles: $0,0986, $0,125, $0,50).
 * - Desde $1: 2 decimales, como cualquier monto.
 *
 * Solo para precios unitarios. Totales y saldos siguen con 2 decimales
 * (`money`): ahí el centavo es la unidad.
 */
export function formatPrecioUnitario(amount: number, currency = 'USD', locale = 'en-US'): string {
  if (Math.abs(amount) >= 1) return formatMoney(amount, currency, locale);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}
