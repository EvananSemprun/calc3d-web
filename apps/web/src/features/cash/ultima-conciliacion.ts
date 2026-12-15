import { daysBetween } from '@calc3d/shared';
import type { CashSummary } from './api';

/**
 * CUÁL ES LA ÚLTIMA CONCILIACIÓN, Y QUÉ DECIR DE ELLA. Lo usan Caja y el Dashboard.
 *
 * ⚠️ «La última» es la CONFIRMADA más reciente, dé lo que dé. Hasta el 2026-12-14
 * el Dashboard buscaba la primera confirmada EN CONTRA de todo el historial, así
 * que un faltante de septiembre seguía siendo «la última» con la de noviembre
 * cuadrada. Un borrador todavía no afirma nada y una anulada dejó de afirmarlo.
 */

type Conciliacion = Pick<CashSummary['reconciliations'][number], 'date' | 'status' | 'kind' | 'confirmedAt'>;

/** Cada cuánto toca conciliar, en días. `NONE` = el dueño no quiere recordatorio. */
const CADA: Record<string, number> = { WEEKLY: 7, BIWEEKLY: 14, MONTHLY: 30 };

/** La fecha manda; con dos del mismo día, la que se confirmó después. */
const clave = (c: Conciliacion) => `${c.date.slice(0, 10)} ${c.confirmedAt ?? ''}`;

export function ultimaConfirmada<T extends Conciliacion>(conciliaciones: readonly T[]): T | null {
  return conciliaciones
    .filter((c) => c.status === 'CONFIRMED')
    .reduce<T | null>((ultima, c) => (ultima && clave(ultima) >= clave(c) ? ultima : c), null);
}

/**
 * Si ya pasó el momento de conciliar, según la frecuencia configurada.
 * `dias: null` = nunca se concilió.
 *
 * ⚠️ `hoy` lo calcula quien llama, en hora LOCAL (`todayKey()`): en UTC, desde
 * las 20:00 de Venezuela la app cree que ya es mañana.
 *
 * Es un recordatorio, no una regla: conciliar cualquier día sigue estando bien.
 */
export function recordatorioDeConciliacion(
  conciliaciones: readonly Conciliacion[],
  frecuencia: string,
  hoy: string,
): { dias: number | null } | null {
  const cada = CADA[frecuencia];
  if (!cada) return null;
  const ultima = ultimaConfirmada(conciliaciones);
  if (!ultima) return { dias: null };
  const dias = daysBetween(ultima.date.slice(0, 10), hoy);
  return dias >= cada ? { dias } : null;
}

/** `17/11`, o `17/11/2025` si no es de este año. Es un día guardado: se lee en UTC. */
function diaCorto(iso: string, hoy: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return anio === hoy.slice(0, 4) ? `${dia}/${mes}` : `${dia}/${mes}/${anio}`;
}

/**
 * El pie de «Saldo en caja». `null` = no hay ninguna confirmada.
 *
 * El faltante va primero: el recordatorio no puede tapar que falta plata.
 */
export function textoDeLaUltimaConciliacion(
  conciliaciones: readonly Conciliacion[],
  frecuencia: string,
  hoy: string,
): string | null {
  const ultima = ultimaConfirmada(conciliaciones);
  if (!ultima) return null;
  const dia = diaCorto(ultima.date, hoy);
  if (ultima.kind === 'SHORT') return `la última conciliación dio de MENOS (${dia})`;

  const toca = recordatorioDeConciliacion(conciliaciones, frecuencia, hoy);
  if (toca) return `te toca conciliar: la última fue hace ${toca.dias} días (${dia})`;

  return ultima.kind === 'SQUARE'
    ? `la última conciliación cuadró (${dia})`
    : `la última conciliación dio de más (${dia})`;
}
