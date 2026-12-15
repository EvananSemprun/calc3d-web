import type { ResultadoDeOperacion } from '@calc3d/shared';
import { enEspanol } from '@/lib/lista';
import { labelMes } from '@/lib/today';

/**
 * LA BRECHA ENTRE EL KPI «GASTOS» Y EL «RESULTADO DE LA OPERACIÓN».
 *
 * Son dos definiciones a propósito: «Gastos» es lo que SE PAGÓ (el filamento el
 * día que se compró) y el resultado resta el filamento cuando se CONSUME. La
 * diferencia es exactamente `filamentoEnEstante`, y **tiene que decirse**: sin
 * esa línea, la resta que el pie nombra no da lo que las dos tarjetas pegadas
 * dejan ver (el dueño leyó «GASTOS $202» y se creyó $202 más pobre).
 *
 * ⚠️ **El pie se dibujaba SOLO con `filamentoEnEstante > 0`, y la brecha existe
 * en las DOS direcciones.** `filamentoEnEstante = comprado(rango) −
 * consumo(meses cerrados enteros del rango)`:
 *
 * - **Positivo**: compraste más de lo que consumiste en el rango. El servidor
 *   resta MENOS que «Gastos», y esa plata sigue en el estante.
 * - **NEGATIVO**: un rango con más consumo que compras (un mes cerrado del
 *   pasado en el que imprimiste lo que habías comprado antes). El servidor resta
 *   **MÁS** que «Gastos», así que el resultado queda por DEBAJO de lo que las dos
 *   tarjetas dejan calcular — y hasta el 16/11 el pie **desaparecía** y nada lo
 *   explicaba. El signo negativo no tenía un solo test.
 * - **0**: no hay brecha y no se dice nada. El silencio es el caso normal.
 *
 * ⚠️ **Y en un rango PARCIAL el texto no puede afirmar «sigue en el estante».**
 * Lo comprado en un mes sin contar entra entero porque no hay consumo deducible,
 * no porque el material esté sin usar. Por eso X se parte en dos (2026-12-14):
 * `compradoSinContar`, y el resto: lo comprado hasta el último mes contado menos su
 * consumo. ⚠️ Ese resto NO es lo que vale el estante a ese cierre, que suma además
 * el ajuste por medición (en producción, $272.91 contra $349.08): por eso el texto
 * no dice «quedaron en el estante». Dicho todo junto, el pie afirmaba «no hay conteo cerrado» de
 * $486.91 cuando solo $214.00 eran de diciembre.
 *
 * ⚠️ **Lo que este texto NO cubre, sabido:** con un mes de consumo negativo
 * (conteo mal tipeado) X puede ser mayor que lo comprado en el rango, así que el
 * monto es tan poco confiable como el conteo del que sale. Eso ya lo grita la
 * alerta roja de `NotasDelResultado`, que dice que el resultado está inflado;
 * repetirlo acá sería un segundo cartel sobre la misma plata.
 */
export function textoDeLaBrecha(resultado: ResultadoDeOperacion, money: (n: number) => string): string | null {
  const estante = resultado.filamentoEnEstante;
  if (estante === 0) return null;

  if (estante < 0) {
    return (
      `el resultado resta ${money(-estante)} MÁS que «Gastos»: es filamento que se consumió en este ` +
      'tramo y se había comprado antes, así que no está en lo pagado del tramo'
    );
  }

  // Un tramo sin contar no permite afirmar que el material esté sin usar.
  if (resultado.mesesSinContar.length > 0) {
    return `«Gastos» incluye ${money(estante)} de filamento que acá no se resta: ${partesDelEstante(resultado, money)}`;
  }

  return `«Gastos» incluye ${money(estante)} de filamento que sigue en el estante: acá no se resta hasta que se consuma`;
}

/** `$214.00 comprados en diciembre (todavía sin conteo) + $272.91 comprados hasta…` */
function partesDelEstante(resultado: ResultadoDeOperacion, money: (n: number) => string): string {
  const { filamentoEnEstante, compradoSinContar, mesesSinContar, mesesCompletos, ultimoCierre } = resultado;
  const ultimoContado = mesesCompletos.at(-1);
  // El año solo estorba cuando todos los meses que se nombran son del mismo.
  const nombrados = ultimoContado ? [...mesesSinContar, ultimoContado] : mesesSinContar;
  const unSoloAnio = new Set(nombrados.map((m) => m.slice(0, 4))).size === 1;
  const mes = (m: string) => (unSoloAnio ? labelMes(m).replace(/ de \d{4}$/, '') : labelMes(m));

  const sinContar =
    `${money(compradoSinContar)} comprados en ${enEspanol(mesesSinContar.map(mes))} ` +
    `(${porQueNoCuenta(mesesSinContar, ultimoCierre)})`;

  // Se resta en centavos: 486.91 − 214 en coma flotante no da 272.91 exacto.
  const resto = (Math.round(filamentoEnEstante * 100) - Math.round(compradoSinContar * 100)) / 100;
  if (resto === 0 || !ultimoContado) return sinContar;
  if (resto < 0) {
    return `${sinContar} − ${money(-resto)} de compras anteriores que se consumieron hasta el cierre de ${mes(ultimoContado)}`;
  }
  const sinConsumir = `${money(resto)} comprados hasta ${mes(ultimoContado)} que no se han consumido`;
  return compradoSinContar === 0 ? sinConsumir : `${sinContar} + ${sinConsumir}`;
}

/** Un mes puede estar fuera por no tener conteo, o por entrar a medias en el rango. */
function porQueNoCuenta(meses: string[], ultimoCierre: string | null): string {
  const abiertos = meses.filter((m) => ultimoCierre === null || m > ultimoCierre);
  if (abiertos.length === meses.length) return 'todavía sin conteo';
  if (abiertos.length === 0) return 'el conteo es del mes entero';
  return 'sin un conteo que cubra justo ese tramo';
}
