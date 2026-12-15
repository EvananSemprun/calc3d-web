import { describe, expect, it } from 'vitest';
import { recordatorioDeConciliacion, textoDeLaUltimaConciliacion, ultimaConfirmada } from './ultima-conciliacion';

/**
 * LA ÚLTIMA CONCILIACIÓN ES LA CONFIRMADA MÁS RECIENTE (2026-12-14).
 *
 * El pie de «Saldo en caja» buscaba la primera confirmada EN CONTRA de todo el
 * historial: con la del 17/11 cuadrada seguía diciendo que «la última» había
 * dado de menos, por una de septiembre.
 */
const c = (
  date: string,
  kind: 'SQUARE' | 'SHORT' | 'FAVOR',
  status: 'DRAFT' | 'CONFIRMED' | 'VOID' = 'CONFIRMED',
  confirmedAt: string | null = `${date}T15:00:00.000Z`,
) => ({ date: `${date}T00:00:00.000Z`, kind, status, confirmedAt });

const HOY = '2026-12-14';
const HISTORIAL = [c('2026-11-17', 'SQUARE'), c('2026-09-21', 'SHORT')];

describe('ultimaConfirmada', () => {
  it('ignora anuladas y borradores más nuevos', () => {
    const lista = [c('2026-12-10', 'SHORT', 'VOID'), c('2026-12-12', 'SHORT', 'DRAFT'), ...HISTORIAL];
    expect(ultimaConfirmada(lista)?.date).toContain('2026-11-17');
  });

  it('no depende del orden de la lista', () => {
    expect(ultimaConfirmada([...HISTORIAL].reverse())?.date).toContain('2026-11-17');
  });

  it('dos del mismo día: gana la confirmada más tarde', () => {
    const lista = [
      c('2026-11-17', 'SHORT', 'CONFIRMED', '2026-11-17T14:00:00.000Z'),
      c('2026-11-17', 'SQUARE', 'CONFIRMED', '2026-11-17T20:00:00.000Z'),
    ];
    expect(ultimaConfirmada(lista)?.kind).toBe('SQUARE');
    expect(ultimaConfirmada([...lista].reverse())?.kind).toBe('SQUARE');
  });

  it('sin ninguna confirmada, null', () => {
    expect(ultimaConfirmada([c('2026-12-10', 'SHORT', 'VOID')])).toBeNull();
  });
});

describe('textoDeLaUltimaConciliacion', () => {
  it('la última cuadró: no habla de un faltante viejo', () => {
    expect(textoDeLaUltimaConciliacion(HISTORIAL, 'NONE', HOY)).toBe('la última conciliación cuadró (17/11)');
  });

  it('la última dio de menos: lo dice, con su día', () => {
    expect(textoDeLaUltimaConciliacion([c('2026-12-10', 'SHORT'), ...HISTORIAL], 'NONE', HOY)).toBe(
      'la última conciliación dio de MENOS (10/12)',
    );
  });

  it('la última dio de más', () => {
    expect(textoDeLaUltimaConciliacion([c('2026-12-10', 'FAVOR')], 'NONE', HOY)).toBe(
      'la última conciliación dio de más (10/12)',
    );
  });

  it('pasada la frecuencia configurada, pide conciliar', () => {
    expect(textoDeLaUltimaConciliacion(HISTORIAL, 'WEEKLY', HOY)).toBe(
      'te toca conciliar: la última fue hace 27 días (17/11)',
    );
    // 27 días todavía no son un mes.
    expect(textoDeLaUltimaConciliacion(HISTORIAL, 'MONTHLY', HOY)).toContain('cuadró');
  });

  it('un faltante no se tapa con el recordatorio', () => {
    expect(textoDeLaUltimaConciliacion([c('2026-11-17', 'SHORT')], 'WEEKLY', HOY)).toContain('dio de MENOS');
  });

  it('de otro año, dice el año', () => {
    expect(textoDeLaUltimaConciliacion([c('2025-12-30', 'SQUARE')], 'NONE', '2026-01-05')).toContain('(30/12/2025)');
  });

  it('sin ninguna confirmada no afirma nada', () => {
    expect(textoDeLaUltimaConciliacion([], 'WEEKLY', HOY)).toBeNull();
  });
});

describe('recordatorioDeConciliacion (el aviso de Caja)', () => {
  it('avisa el día exacto en que se cumple, y no antes', () => {
    const lista = [c('2026-12-07', 'SQUARE')];
    expect(recordatorioDeConciliacion(lista, 'WEEKLY', '2026-12-13')).toBeNull();
    expect(recordatorioDeConciliacion(lista, 'WEEKLY', HOY)).toEqual({ dias: 7 });
  });

  it('sin recordatorio configurado no avisa; sin conciliaciones, dias null', () => {
    expect(recordatorioDeConciliacion(HISTORIAL, 'NONE', HOY)).toBeNull();
    expect(recordatorioDeConciliacion([], 'WEEKLY', HOY)).toEqual({ dias: null });
  });
});
