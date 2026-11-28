import { describe, expect, it } from 'vitest';
import { formatPrecioUnitario } from './precio-unitario';

/**
 * EL PRECIO POR UNIDAD NO SE REDONDEA A CENTAVOS.
 *
 * `unitPrice` es Decimal(12,4): una argolla a $0,0986 con el formato de dinero
 * normal se veía $0,10, o sea 1,4 % más cara en pantalla de lo que costó.
 */
describe('formatPrecioUnitario', () => {
  it('menor a $1: hasta 4 decimales, sin ceros de relleno inútiles', () => {
    expect(formatPrecioUnitario(0.0986)).toBe('$0.0986');
    expect(formatPrecioUnitario(0.125)).toBe('$0.125');
    expect(formatPrecioUnitario(0.5)).toBe('$0.50');
    expect(formatPrecioUnitario(0.1)).toBe('$0.10');
  });

  it('desde $1: dos decimales, como cualquier monto', () => {
    expect(formatPrecioUnitario(1)).toBe('$1.00');
    expect(formatPrecioUnitario(7.5)).toBe('$7.50');
    expect(formatPrecioUnitario(12.3456)).toBe('$12.35');
  });

  it('el 0 se ve como dinero normal', () => {
    expect(formatPrecioUnitario(0)).toBe('$0.00');
  });

  it('respeta la moneda y el locale del panel', () => {
    expect(formatPrecioUnitario(0.0986, 'USD', 'es-VE')).toMatch(/0,0986/);
  });
});
