import { describe, expect, it } from 'vitest';
import type { OrderLineDto, ProductoParaEncargo } from '@calc3d/shared';
import { renglonesDeWhatsApp } from './whatsapp';

const money = (n: number) => `$${String(n).replace('.', ',')}`;

const ARBOL: ProductoParaEncargo = {
  id: 'arb',
  name: 'Árbol de Navidad',
  priceUsd: 10,
  minQty: 1,
  leadTimeDays: 2,
  priceTiers: [{ minQty: 5, unitPriceUsd: 8 }],
  custom: false,
  customRequired: false,
  optionGroups: [
    { name: 'Tamaño', required: false, options: [{ value: 'Grande', priceDeltaUsd: 2, leadTimeDays: null }] },
  ],
};

const linea = (extra: Partial<OrderLineDto> = {}): OrderLineDto => ({
  description: 'Árbol de Navidad',
  quantity: 3,
  unit: 'u',
  unitPrice: 8,
  productId: 'arb',
  options: [],
  priceMode: 'SUGERIDO',
  ...extra,
});

describe('renglonesDeWhatsApp', () => {
  it('cada dato de personalización va en su línea, con su nombre', () => {
    const l = linea({ quantity: 1, unitPrice: 10, customFields: [{ campo: 'Iniciales', valor: 'Y y J' }, { campo: 'Color', valor: 'Rojo' }] });
    expect(renglonesDeWhatsApp([l], [ARBOL], money)).toEqual([
      '• 1 u Árbol de Navidad',
      '   Iniciales: Y y J',
      '   Color: Rojo',
    ]);
  });

  it('con tramo: nombre ENTERO de la ficha, cantidad total, precio del tramo y ahorro contra la lista', () => {
    const r = renglonesDeWhatsApp([linea(), linea()], [ARBOL], money);
    expect(r).toContain('   ↳ Árbol de Navidad: 6 u a $8 c/u (precio al mayor desde 5) — ahorras $2 c/u');
  });

  it('el ahorro se mide contra la lista CON los recargos de las opciones de la línea', () => {
    // Lista = 10 + 2 (Grande) = 12; el tramo fijo 8 + 2 = 10 → ahorra 2 contra 12.
    const grande = linea({ options: [{ grupo: 'Tamaño', valor: 'Grande' }], unitPrice: 10, quantity: 6 });
    const r = renglonesDeWhatsApp([grande], [ARBOL], money);
    expect(r.join('\n')).toContain('Árbol de Navidad: 6 u a $10 c/u (precio al mayor desde 5) — ahorras $2 c/u');
  });

  it('el tramo se dice UNA vez por producto aunque haya varias líneas con el mismo precio', () => {
    const r = renglonesDeWhatsApp([linea(), linea(), linea()], [ARBOL], money);
    expect(r.filter((x) => x.includes('precio al mayor'))).toHaveLength(1);
    expect(r.filter((x) => x.startsWith('•'))).toHaveLength(3);
  });

  it('una línea ESPECIAL no afirma «precio al mayor» sobre un precio escrito a mano', () => {
    const r = renglonesDeWhatsApp([linea({ priceMode: 'ESPECIAL', unitPrice: 7, quantity: 6 })], [ARBOL], money);
    // 6 unidades SÍ caen en el tramo de 5: lo que lo calla es el precio escrito a mano.
    expect(r).toHaveLength(1);
    expect(r.join('\n')).not.toContain('precio al mayor');
  });

  it('sin tramo aplicable (menos de la cantidad mínima) no hay frase de tramo', () => {
    const r = renglonesDeWhatsApp([linea({ quantity: 2, unitPrice: 10 })], [ARBOL], money);
    expect(r.join('\n')).not.toContain('precio al mayor');
  });

  it('sin las fichas cargadas las líneas salen igual, sin frase de tramo', () => {
    const r = renglonesDeWhatsApp([linea(), linea()], undefined, money);
    expect(r).toHaveLength(2);
    expect(r.join('\n')).not.toContain('precio al mayor');
  });

  it('una línea SUGERIDO con precio viejo (no es el sugerido de hoy) no afirma «precio al mayor»', () => {
    // 6 u caen en el tramo de 5 ($8), pero la línea quedó cobrando $9 de antes.
    const r = renglonesDeWhatsApp([linea({ quantity: 6, unitPrice: 9 })], [ARBOL], money);
    expect(r.join('\n')).not.toContain('precio al mayor');
  });

  it('el precio se compara a 4 decimales: 8.00001 cuenta como el sugerido', () => {
    const r = renglonesDeWhatsApp([linea({ quantity: 6, unitPrice: 8.00001 })], [ARBOL], money);
    expect(r.join('\n')).toContain('precio al mayor desde 5');
  });

  it('una SUGERIDO + una ESPECIAL del mismo producto: la frase cuenta SOLO las unidades a ese precio', () => {
    const r = renglonesDeWhatsApp(
      [linea(), linea({ priceMode: 'ESPECIAL', unitPrice: 7 })],
      [ARBOL],
      money,
    );
    const frases = r.filter((x) => x.includes('precio al mayor'));
    expect(frases).toEqual([
      '   ↳ Árbol de Navidad: 3 u a $8 c/u (precio al mayor desde 5, por llevar 6 en total) — ahorras $2 c/u',
    ]);
  });

  it('dos precios distintos del mismo producto: una frase por precio, cada una con SUS unidades', () => {
    const grande = linea({ options: [{ grupo: 'Tamaño', valor: 'Grande' }], unitPrice: 10, quantity: 2 });
    const r = renglonesDeWhatsApp([linea({ quantity: 4 }), grande], [ARBOL], money);
    const frases = r.filter((x) => x.includes('precio al mayor'));
    expect(frases).toEqual([
      '   ↳ Árbol de Navidad: 4 u a $8 c/u (precio al mayor desde 5, por llevar 6 en total) — ahorras $2 c/u',
      '   ↳ Árbol de Navidad: 2 u a $10 c/u (precio al mayor desde 5, por llevar 6 en total) — ahorras $2 c/u',
    ]);
    expect(frases.some((x) => x.includes('6 u a'))).toBe(false);
  });
});
