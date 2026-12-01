// EL BORRADOR DEL CONTEO DEL MES y el armado del cierre (salieron de `StockTab.tsx` el
// 2026-11-30). Los comparten la pantalla de casillas y el modo «Contar una por una»: los dos
// escriben el MISMO borrador (`filament:stock:draft:AAAA-MM`) y cierran con el MISMO cuerpo,
// así que se puede empezar en una pantalla y seguir en la otra.
import type { StockCountRow, StockMonthCloseDto, TipoDeCarrete } from '@calc3d/shared';
import { pesoParaCerrar, type PesosEscritos } from './peso';

export interface Partes {
  sealed: number;
  inUse: number;
  running: number;
}

export const CERO: Partes = { sealed: 0, inUse: 0, running: 0 };

export const partesDe = (f: StockCountRow): Partes => ({ sealed: f.sealed, inUse: f.inUse, running: f.running });


/** La clave del borrador de un mes en localStorage. */
export const claveDeBorrador = (month: string) => `filament:stock:draft:${month}`;

/**
 * El borrador del mes en este navegador. Además de las casillas, guarda con
 * qué reapertura estaba vigente cuando se escribió (`reopenedAt`): así, si el
 * mes se cerró y reabrió desde OTRO dispositivo mientras este quedaba con la
 * pestaña abierta, el borrador viejo no pisa las correcciones ya guardadas.
 */
export interface Borrador {
  reopenedAt: string | null;
  valores: Record<string, Partes>;
  /** Pesos escritos de los rollos empezados. Ausente en borradores anteriores a esta pantalla. */
  pesos?: PesosEscritos;
  /**
   * Fichas ya respondidas en el modo «Contar una por una» (2026-11-30). Ausente en
   * borradores anteriores o escritos solo desde las casillas: se leen igual.
   */
  respondidas?: string[];
}

function esBorradorNuevo(x: unknown): x is Borrador {
  return (
    !!x &&
    typeof x === 'object' &&
    'valores' in x &&
    'reopenedAt' in x &&
    typeof (x as { valores: unknown }).valores === 'object'
  );
}

/**
 * `reopenedAtVigente` es el `reopenedAt` que devuelve HOY `GET
 * /filament/stock/status` para este mes (null si nunca se reabrió). El
 * borrador solo sirve si coincide con esa marca:
 * - Formato viejo (objeto plano de partes, de antes de este cambio): no hay
 *   forma de saber con qué reapertura se escribió → se descarta.
 * - `reopenedAtVigente` no nulo y distinto del guardado (nulo o de una
 *   reapertura anterior): el mes se reabrió después de este borrador → hay
 *   correcciones más nuevas en la base, no se pisan.
 */
export function leerBorrador(clave: string, reopenedAtVigente: string | null): Borrador | null {
  try {
    const raw = localStorage.getItem(clave);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!esBorradorNuevo(parsed)) {
      localStorage.removeItem(clave);
      return null;
    }
    if (reopenedAtVigente !== null && parsed.reopenedAt !== reopenedAtVigente) {
      localStorage.removeItem(clave);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function guardarBorrador(
  clave: string,
  valores: Record<string, Partes>,
  pesos: PesosEscritos,
  reopenedAt: string | null,
  respondidas?: string[],
) {
  try {
    // Sin `respondidas` (la pantalla de casillas no las conoce) se conservan las que ya
    // había: si no, tocar una casilla borraría el avance del modo rápido.
    const previas = respondidas ?? leerBorrador(clave, reopenedAt)?.respondidas;
    const borrador: Borrador = { reopenedAt, valores, pesos, ...(previas ? { respondidas: previas } : {}) };
    localStorage.setItem(clave, JSON.stringify(borrador));
  } catch {
    // Sin almacenamiento (modo privado, cuota): el borrador queda solo en memoria.
  }
}

export function borrarBorrador(clave: string) {
  try {
    localStorage.removeItem(clave);
  } catch {
    // Idem: no hay nada que borrar.
  }
}


/**
 * El cuerpo de `POST /filament/stock/close`: UNA fila por ficha (también las que no se
 * tocaron, que van en 0: casilla vacía = no hay) y, de cada casilla abierta, el peso SOLO
 * si se escribió (sin la clave el servidor conserva lo guardado).
 */
export function armarCierre(
  filas: StockCountRow[],
  draft: Record<string, Partes>,
  pesos: PesosEscritos,
  carretes: readonly TipoDeCarrete[],
): StockMonthCloseDto['counts'] {
  return filas.map((f) => {
    const partes = draft[f.materialId] ?? CERO;
    const inUsePeso = pesoParaCerrar(pesos[f.materialId]?.inUse, f.carretesPrevios?.inUse, carretes);
    const runningPeso = pesoParaCerrar(pesos[f.materialId]?.running, f.carretesPrevios?.running, carretes);
    return {
      materialId: f.materialId,
      ...partes,
      ...(inUsePeso ? { inUsePeso } : {}),
      ...(runningPeso ? { runningPeso } : {}),
    };
  });
}
