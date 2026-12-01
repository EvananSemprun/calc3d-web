import { describe, expect, it } from 'vitest';
import type { StockCountRow } from '@calc3d/shared';
import { cambiosFrenteAlAnterior, fichasDelConteoRapido, partesDeRespuesta } from './respuestas';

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
const ANTES = { sealed: 2, inUse: 1, running: 0 };

describe('partesDeRespuesta', () => {
  it('igual copia previous', () => {
    expect(partesDeRespuesta('igual', fila('a', { previous: ANTES }))).toEqual(ANTES);
  });
  it('igual sin previous da 0 (no inventa)', () => {
    expect(partesDeRespuesta('igual', fila('a'))).toEqual({ sealed: 0, inUse: 0, running: 0 });
  });
  it('igual-mas-recibidos suma received a sealed', () => {
    expect(partesDeRespuesta('igual-mas-recibidos', fila('a', { previous: ANTES, received: 3 }))).toEqual({
      sealed: 5,
      inUse: 1,
      running: 0,
    });
  });
  it('cero da todo 0', () => {
    expect(partesDeRespuesta('cero', fila('a', { previous: ANTES }))).toEqual({ sealed: 0, inUse: 0, running: 0 });
  });
  it.each([
    ['uno-sellado', { sealed: 1, inUse: 0, running: 0 }],
    ['uno-en-uso', { sealed: 0, inUse: 1, running: 0 }],
    ['uno-por-acabarse', { sealed: 0, inUse: 0, running: 1 }],
  ] as const)('%s deja esa casilla en 1 y el resto en 0', (r, esperado) => {
    expect(partesDeRespuesta(r, fila('a', { previous: ANTES }))).toEqual(esperado);
  });
});

describe('fichasDelConteoRapido', () => {
  it('saca DISCONTINUED, SOLO_PEDIDO_ESPECIAL y las agotadas', () => {
    const filas = [
      fila('ok'),
      fila('d', { status: 'DISCONTINUED' }),
      fila('s', { status: 'SOLO_PEDIDO_ESPECIAL' }),
      fila('x', { exhausted: true }),
    ];
    expect(fichasDelConteoRapido(filas).map((f) => f.materialId)).toEqual(['ok']);
  });
  it('ordena como la tabla: por tipo + color, y dentro de un color en el orden que vienen', () => {
    const filas = [
      fila('negro-2', { color: 'Negro' }),
      fila('blanco', { color: 'Blanco' }),
      fila('negro-1', { color: 'Negro' }),
      fila('amarillo', { color: 'Amarillo' }),
    ];
    expect(fichasDelConteoRapido(filas).map((f) => f.materialId)).toEqual(['amarillo', 'blanco', 'negro-2', 'negro-1']);
  });
});

describe('cambiosFrenteAlAnterior', () => {
  it('omite las iguales y trata previous null como 0', () => {
    const filas = [fila('igual', { previous: ANTES }), fila('cambio', { previous: ANTES }), fila('nueva')];
    const draft = {
      igual: ANTES,
      cambio: { sealed: 1, inUse: 1, running: 0 },
      nueva: { sealed: 1, inUse: 0, running: 0 },
    };
    const cambios = cambiosFrenteAlAnterior(filas, draft);
    expect(cambios.map((c) => c.fila.materialId)).toEqual(['cambio', 'nueva']);
    expect(cambios[1].antes).toBeNull();
  });
  it('una ficha sin escribir cuenta como 0 y sin previous no es un cambio', () => {
    expect(cambiosFrenteAlAnterior([fila('a')], {})).toEqual([]);
  });
});
