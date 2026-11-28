import { describe, expect, it } from 'vitest';
import { clasificarFacturas, vistaDesdeParam, type FacturaClasificable } from './pestanas';

/**
 * LAS PESTAÑAS DE COMPRAS: en cuál cae cada factura.
 *
 * ⚠️ La regla mira lo que la factura YA trae del servidor (`saldo`, `porRecibir`,
 * `voidedAt`); no vuelve a sumar abonos. Una segunda cuenta del saldo es la
 * forma segura de que la pestaña y la tarjeta digan cosas distintas.
 */
const factura = (id: string, over: Partial<FacturaClasificable> = {}): FacturaClasificable => ({
  id,
  saldo: 0,
  porRecibir: 0,
  voidedAt: null,
  ...over,
});

const ids = (fs: FacturaClasificable[]) => fs.map((f) => f.id);

describe('clasificarFacturas', () => {
  it('con saldo > 0 va a Por pagar (sin abonar o abonada en parte)', () => {
    const r = clasificarFacturas([factura('a', { saldo: 50 }), factura('b', { saldo: 0.01 })]);
    expect(ids(r.porPagar)).toEqual(['a', 'b']);
    expect(r.pagadas).toEqual([]);
    expect(r.anuladas).toEqual([]);
  });

  it('con saldo = 0 va a Pagadas', () => {
    const r = clasificarFacturas([factura('a', { saldo: 0 })]);
    expect(ids(r.pagadas)).toEqual(['a']);
    expect(r.porPagar).toEqual([]);
  });

  it('pagada de más (saldo negativo o cero con plata a favor) también va a Pagadas', () => {
    const r = clasificarFacturas([factura('a', { saldo: -15 })]);
    expect(ids(r.pagadas)).toEqual(['a']);
  });

  it('una anulada va a Anuladas aunque tenga saldo o le falte llegar', () => {
    const r = clasificarFacturas([
      factura('a', { voidedAt: '2026-11-20T00:00:00.000Z', saldo: 80, porRecibir: 3 }),
      factura('b', { voidedAt: '2026-11-21T00:00:00.000Z', saldo: 0 }),
    ]);
    expect(ids(r.anuladas)).toEqual(['a', 'b']);
    expect(r.porPagar).toEqual([]);
    expect(r.pagadas).toEqual([]);
    expect(r.pagadasSinLlegar).toBe(0);
  });

  it('dentro de Pagadas, las que no llegaron completas van PRIMERO y se cuentan', () => {
    const r = clasificarFacturas([
      factura('llego', { saldo: 0, porRecibir: 0 }),
      factura('falta', { saldo: 0, porRecibir: 2 }),
      factura('llego2', { saldo: -5, porRecibir: 0 }),
      factura('falta2', { saldo: 0, porRecibir: 1 }),
    ]);
    // El orden de llegada se respeta dentro de cada grupo.
    expect(ids(r.pagadas)).toEqual(['falta', 'falta2', 'llego', 'llego2']);
    expect(r.pagadasSinLlegar).toBe(2);
  });

  it('lo que falta llegar de una factura POR PAGAR no cuenta para el aviso de Pagadas', () => {
    const r = clasificarFacturas([factura('a', { saldo: 10, porRecibir: 4 })]);
    expect(r.pagadasSinLlegar).toBe(0);
  });

  it('no muta la lista que recibe', () => {
    const lista = [factura('x', { saldo: 0 }), factura('y', { saldo: 0, porRecibir: 1 })];
    clasificarFacturas(lista);
    expect(ids(lista)).toEqual(['x', 'y']);
  });
});

describe('vistaDesdeParam', () => {
  it('sin parámetro, o con uno desconocido, abre en Por pagar', () => {
    expect(vistaDesdeParam(null)).toBe('por-pagar');
    expect(vistaDesdeParam('cualquiera')).toBe('por-pagar');
  });

  it('respeta las tres vistas válidas', () => {
    expect(vistaDesdeParam('por-pagar')).toBe('por-pagar');
    expect(vistaDesdeParam('pagadas')).toBe('pagadas');
    expect(vistaDesdeParam('anuladas')).toBe('anuladas');
  });
});
