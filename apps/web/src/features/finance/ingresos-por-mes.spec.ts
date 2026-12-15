import { describe, expect, it } from 'vitest';
import { ingresosPorMes } from './ingresos-por-mes';

/**
 * Las barras de «Ingresos por mes» ponían los totales semanales del Excel
 * (`ENCARGO`) del lado de mostrador. Se prueba acá porque Recharts no dibuja en
 * jsdom: las barras no se pueden leer desde un test de pantalla.
 */
describe('ingresosPorMes', () => {
  const meses = ingresosPorMes(
    [
      { date: '2026-08-03T00:00:00.000Z', amount: 100, kind: 'ENCARGO' },
      { date: '2026-08-04T00:00:00.000Z', amount: 20, kind: 'COUNTER' },
      { date: '2026-12-01T00:00:00.000Z', amount: 6, kind: 'COUNTER' },
    ],
    [{ date: '2026-08-31T00:00:00.000Z', amount: 30 }],
  );

  it('el histórico del Excel va a encargos, junto con los abonos', () => {
    expect(meses[7]).toEqual({ mostrador: 20, encargos: 130, total: 150 });
  });

  it('cada fila cae en su mes, y los vacíos quedan en cero', () => {
    expect(meses).toHaveLength(12);
    expect(meses[11]).toEqual({ mostrador: 6, encargos: 0, total: 6 });
    expect(meses[8]).toEqual({ mostrador: 0, encargos: 0, total: 0 });
  });
});
