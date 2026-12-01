import { afterEach, describe, expect, it } from 'vitest';
import type { StockCountRow, TipoDeCarrete } from '@calc3d/shared';
import { armarCierre, guardarBorrador, leerBorrador } from './borrador';

const fila = (materialId: string, extra: Partial<StockCountRow> = {}): StockCountRow => ({
  materialId,
  name: materialId,
  type: 'PLA',
  brand: 'X',
  color: 'Negro',
  status: 'ACTIVE',
  sealed: 0,
  inUse: 0,
  running: 0,
  total: 0,
  needsBrandCheck: false,
  counted: false,
  canDelete: false,
  exhausted: false,
  previous: null,
  carretesPrevios: null,
  gramosPrevios: null,
  pesosGuardados: { inUse: null, running: null },
  received: null,
  lastRollPrice: null,
  ...extra,
});
const CARRETES: TipoDeCarrete[] = [{ id: 'c1', nombre: 'Plástico', gramos: 200 }] as TipoDeCarrete[];
const CLAVE = 'filament:stock:draft:2026-11';

afterEach(() => localStorage.clear());

describe('armarCierre', () => {
  it('manda una fila por ficha, también las que no se tocaron, en 0', () => {
    const counts = armarCierre([fila('a'), fila('b')], { a: { sealed: 2, inUse: 1, running: 0 } }, {}, CARRETES);
    expect(counts).toEqual([
      { materialId: 'a', sealed: 2, inUse: 1, running: 0 },
      { materialId: 'b', sealed: 0, inUse: 0, running: 0 },
    ]);
  });

  it('solo manda el peso de una casilla escrita', () => {
    const counts = armarCierre(
      [fila('a')],
      { a: { sealed: 0, inUse: 1, running: 1 } },
      { a: { inUse: { balanza: 800, carrete: 'c1' } } },
      CARRETES,
    );
    expect(counts[0]).toEqual({
      materialId: 'a',
      sealed: 0,
      inUse: 1,
      running: 1,
      inUsePeso: { pesoBalanza: 800, carreteTipoId: 'c1' },
    });
    expect(counts[0]).not.toHaveProperty('runningPeso');
  });
});

describe('el borrador del mes', () => {
  it('un borrador viejo sin respondidas se lee igual', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ reopenedAt: null, valores: { a: { sealed: 1, inUse: 0, running: 0 } } }));
    const b = leerBorrador(CLAVE, null);
    expect(b?.valores.a.sealed).toBe(1);
    expect(b?.respondidas).toBeUndefined();
  });

  it('guardar sin respondidas conserva las que ya había', () => {
    guardarBorrador(CLAVE, {}, {}, null, ['a', 'b']);
    guardarBorrador(CLAVE, { a: { sealed: 3, inUse: 0, running: 0 } }, {}, null);
    const b = leerBorrador(CLAVE, null);
    expect(b?.respondidas).toEqual(['a', 'b']);
    expect(b?.valores.a.sealed).toBe(3);
  });

  it('un borrador de otra reapertura se descarta', () => {
    guardarBorrador(CLAVE, { a: { sealed: 1, inUse: 0, running: 0 } }, {}, '2026-11-01T00:00:00Z');
    expect(leerBorrador(CLAVE, '2026-11-20T00:00:00Z')).toBeNull();
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });
});
