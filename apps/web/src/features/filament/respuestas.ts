// LAS RESPUESTAS DE UN TOQUE del modo «Contar una por una» (2026-11-30). Puro: la
// pantalla (`ConteoRapido.tsx`) solo dibuja botones y escribe en el borrador.
//
// Cada respuesta fija el estado COMPLETO de la ficha (las tres casillas), no suma: «1 en
// uso» quiere decir «hay exactamente un rollo y está en uso».
import { entraEnConteo, type StockCountRow } from '@calc3d/shared';
import { CERO, type Partes } from './borrador';

export type Respuesta =
  | 'igual'
  | 'igual-mas-recibidos'
  | 'cero'
  | 'uno-sellado'
  | 'uno-en-uso'
  | 'uno-por-acabarse';

/**
 * Las casillas que deja una respuesta.
 *
 * ⚠️ «Igual» copia CANTIDADES, nunca el peso: un peso es la medición de ese día y
 * arrastrarlo valoraría como medido un rollo que ya se gastó (decisión del 2026-11-30).
 * Por eso esta función no sabe de pesos.
 */
export function partesDeRespuesta(r: Respuesta, fila: StockCountRow): Partes {
  const antes = fila.previous ?? CERO;
  switch (r) {
    case 'igual':
      return { ...antes };
    case 'igual-mas-recibidos':
      // Lo que entró es un rollo sellado: va a «Sin abrir», como «Usar N sin abrir».
      return { ...antes, sealed: antes.sealed + (fila.received ?? 0) };
    case 'cero':
      return { ...CERO };
    case 'uno-sellado':
      return { ...CERO, sealed: 1 };
    case 'uno-en-uso':
      return { ...CERO, inUse: 1 };
    case 'uno-por-acabarse':
      return { ...CERO, running: 1 };
    default: {
      const nunca: never = r;
      throw new Error(`Respuesta sin decidir: ${String(nunca)}`);
    }
  }
}

/** Tipo + color: la misma clave con la que la tabla agrupa sus tarjetas. */
const claveDeColor = (f: StockCountRow) => [f.type, f.color].filter(Boolean).join(' ') || f.name;

/**
 * Las fichas que tienen tarjeta, en el orden de la tabla (agrupadas por tipo + color).
 * Quedan fuera las que no entran en el conteo (descontinuadas, solo pedido especial) y
 * las agotadas: se cierran en 0 igual que en la tabla, y la pregunta final («¿Hay algún
 * rollo que no esté en la lista?») deja traerlas de vuelta.
 */
export function fichasDelConteoRapido(filas: StockCountRow[]): StockCountRow[] {
  // `sort` es estable: dentro de un color se conserva el orden en que vienen, como la tabla.
  return filas
    .filter((f) => entraEnConteo(f.status) && !f.exhausted)
    .sort((a, b) => claveDeColor(a).localeCompare(claveDeColor(b), 'es'));
}

export interface Cambio {
  fila: StockCountRow;
  /** Cómo cerró el mes anterior; null = no estaba en ese conteo (o el mes no está cerrado). */
  antes: Partes | null;
  ahora: Partes;
}

const iguales = (a: Partes, b: Partes) => a.sealed === b.sealed && a.inUse === b.inUse && a.running === b.running;

/** Las fichas cuyo conteo de ahora es distinto del cierre anterior, para el resumen. */
export function cambiosFrenteAlAnterior(filas: StockCountRow[], draft: Record<string, Partes>): Cambio[] {
  return filas
    .map((fila) => ({ fila, antes: fila.previous, ahora: draft[fila.materialId] ?? CERO }))
    .filter((c) => !iguales(c.antes ?? CERO, c.ahora));
}
