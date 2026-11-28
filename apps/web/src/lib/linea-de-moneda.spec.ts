import { describe, expect, it } from 'vitest';
import { lineaDeMoneda } from './linea-de-moneda';

/**
 * LA LÍNEA EN BOLÍVARES DE UN ABONO: lo que se pagó de verdad, y la tasa.
 *
 * Caso real (C-0009): USD 9,86 pagados con Bs 14.116,32 a 1.432. Recalcular
 * USD × tasa da 14.119,52: Bs 3,20 más de lo que se entregó.
 */
describe('lineaDeMoneda', () => {
  it('con lo pagado en moneda local: «Bs 14.116,32 a 1.432»', () => {
    expect(lineaDeMoneda({ amountForeign: 14116.32, rate: 1432, currencyCode: 'VES' })).toBe(
      'Bs 14.116,32 a 1.432',
    );
  });

  it('los montos llegan como texto desde Prisma (Decimal) y se leen igual', () => {
    expect(lineaDeMoneda({ amountForeign: '14116.32', rate: '1432', currencyCode: 'VES' })).toBe(
      'Bs 14.116,32 a 1.432',
    );
  });

  it('la tasa lleva los decimales que tenga', () => {
    expect(lineaDeMoneda({ amountForeign: 1900, rate: 1432.5, currencyCode: 'VES' })).toBe(
      'Bs 1.900,00 a 1.432,5',
    );
  });

  it('otra moneda se rotula con su código', () => {
    expect(lineaDeMoneda({ amountForeign: 50, rate: 0.92, currencyCode: 'EUR' })).toBe(
      'EUR 50,00 a 0,92',
    );
  });

  it('sin amountForeign NO hay línea: nunca se recalcula USD × tasa', () => {
    expect(lineaDeMoneda({ amountForeign: null, rate: 1432, currencyCode: 'VES' })).toBeNull();
    expect(lineaDeMoneda({ rate: 1432, currencyCode: 'VES' })).toBeNull();
    expect(lineaDeMoneda({ amountForeign: undefined, rate: '1432' })).toBeNull();
  });

  it('sin moneda declarada, se asume bolívares (los abonos viejos solo traían la tasa)', () => {
    expect(lineaDeMoneda({ amountForeign: 100, rate: 1432 })).toBe('Bs 100,00 a 1.432');
  });

  it('sin tasa legible, dice lo pagado y no inventa la tasa', () => {
    expect(lineaDeMoneda({ amountForeign: 100, rate: null, currencyCode: 'VES' })).toBe(
      'Bs 100,00',
    );
  });
});
