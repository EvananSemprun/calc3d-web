import type { ResultadoDeOperacion } from '@calc3d/shared';
import { describe, expect, it } from 'vitest';
import { textoDeLaBrecha } from './brecha-de-gastos';

/**
 * LA BRECHA ENTRE «GASTOS» Y EL RESULTADO, EN LAS DOS DIRECCIONES.
 *
 * El pie se dibujaba solo con `filamentoEnEstante > 0`: con el estante NEGATIVO
 * desaparecía y la brecha quedaba al revés sin que nada la explicara. El signo
 * negativo no tenía un solo test.
 */

const money = (n: number) => `$${n.toFixed(2)}`;

const base: ResultadoDeOperacion = {
  ingresos: 500,
  gastosOperativos: 179,
  utilidad: 321,
  filamentoEnEstante: 21,
  mesesCompletos: ['2026-09', '2026-10'],
  tramosSueltos: false,
  mesesSinContar: [],
  compradoSinContar: 0,
  ultimoCierre: '2026-10',
  mesesConConsumoNegativo: [],
  ajustePorMedicion: 0,
};

describe('textoDeLaBrecha', () => {
  it('estante POSITIVO con el rango entero contado: dice que ese filamento sigue en el estante', () => {
    const t = textoDeLaBrecha(base, money);
    expect(t).toContain('«Gastos» incluye $21.00');
    expect(t).toContain('sigue en el estante');
    expect(t).toContain('hasta que se consuma');
  });

  it('estante NEGATIVO: dice que el resultado resta MÁS, y no desaparece', () => {
    const t = textoDeLaBrecha({ ...base, filamentoEnEstante: -40 }, money);
    expect(t).not.toBeNull();
    expect(t).toContain('resta $40.00 MÁS que «Gastos»');
    expect(t).toContain('se había comprado antes');
    // No puede decir lo contrario de lo que pasó.
    expect(t).not.toContain('sigue en el estante');
  });

  it('estante en 0: no dice nada (el silencio es el caso normal)', () => {
    expect(textoDeLaBrecha({ ...base, filamentoEnEstante: 0 }, money)).toBeNull();
  });

  /**
   * ⚠️ DOS COSAS DISTINTAS EN UN SOLO NÚMERO (2026-12-14). El pie decía «$486.91…
   * de ese tramo no hay conteo cerrado», y solo $214.00 eran de diciembre: los
   * otros $272.91 ya estaban contados y seguían en el estante.
   */
  it('separa lo comprado sin conteo de lo que quedó al último cierre', () => {
    const t = textoDeLaBrecha(
      {
        ...base,
        filamentoEnEstante: 486.91,
        compradoSinContar: 214,
        mesesSinContar: ['2026-12'],
        mesesCompletos: ['2026-08', '2026-09', '2026-10', '2026-11'],
        ultimoCierre: '2026-11',
      },
      money,
    );
    expect(t).toBe(
      '«Gastos» incluye $486.91 de filamento que acá no se resta: $214.00 comprados en diciembre ' +
        '(todavía sin conteo) + $272.91 comprados hasta noviembre que no se han consumido',
    );
  });

  it('con meses de dos años distintos, dice el año', () => {
    const t = textoDeLaBrecha(
      {
        ...base,
        filamentoEnEstante: 50,
        compradoSinContar: 20,
        mesesSinContar: ['2027-01'],
        mesesCompletos: ['2026-12'],
        ultimoCierre: '2026-12',
      },
      money,
    );
    expect(t).toContain('$20.00 comprados en enero de 2027 (todavía sin conteo)');
    expect(t).toContain('$30.00 comprados hasta diciembre de 2026 que no se han consumido');
  });

  it('solo el mes abierto: no inventa una segunda parte', () => {
    const t = textoDeLaBrecha(
      {
        ...base,
        filamentoEnEstante: 214,
        compradoSinContar: 214,
        mesesSinContar: ['2026-12'],
        mesesCompletos: [],
        ultimoCierre: '2026-11',
      },
      money,
    );
    expect(t).toBe(
      '«Gastos» incluye $214.00 de filamento que acá no se resta: $214.00 comprados en diciembre (todavía sin conteo)',
    );
  });

  /** El mes contado consumió MÁS de lo que se compró en el tramo: esa parte resta. */
  it('si lo contado consumió más de lo comprado, la segunda parte va restando', () => {
    const t = textoDeLaBrecha(
      {
        ...base,
        filamentoEnEstante: 164,
        compradoSinContar: 214,
        mesesSinContar: ['2026-12'],
        mesesCompletos: ['2026-11'],
        ultimoCierre: '2026-11',
      },
      money,
    );
    expect(t).toContain('$214.00 comprados en diciembre (todavía sin conteo) − $50.00');
    expect(t).not.toContain('no se han consumido');
  });

  /** Una semana de un mes YA cerrado: tiene conteo, lo que falta es el resto del mes. */
  it('un mes ya contado pero incompleto en el rango no dice «todavía sin conteo»', () => {
    const t = textoDeLaBrecha(
      {
        ...base,
        filamentoEnEstante: 20,
        compradoSinContar: 20,
        mesesSinContar: ['2026-11'],
        mesesCompletos: [],
        ultimoCierre: '2026-11',
      },
      money,
    );
    expect(t).toContain('$20.00 comprados en noviembre (el conteo es del mes entero)');
    expect(t).not.toContain('todavía sin conteo');
  });

  it('un tramo sin contar con estante NEGATIVO sigue diciendo la dirección, que es lo que importa', () => {
    const t = textoDeLaBrecha({ ...base, filamentoEnEstante: -15, mesesSinContar: ['2026-10'] }, money);
    expect(t).toContain('resta $15.00 MÁS que «Gastos»');
  });

  it('no se decide con `tramosSueltos` sino con la LISTA: un bool en true sin meses no cambia el texto', () => {
    // ⚠️ Misma regla que `NotasDelResultado`: se DECIDE con el mismo dato con el que se REDACTA.
    const t = textoDeLaBrecha({ ...base, tramosSueltos: true, mesesSinContar: [] }, money);
    expect(t).toContain('sigue en el estante');
  });
});
