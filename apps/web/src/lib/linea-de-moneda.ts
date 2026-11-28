/**
 * La «línea de moneda» de un abono: lo que se pagó de verdad en otra moneda y
 * a qué tasa. Ej.: `Bs 14.116,32 a 1.432`.
 *
 * ⚠️ **Se muestra `amountForeign`, JAMÁS USD × tasa.** El USD se guarda recortado
 * a 4 decimales y se deriva dividiendo, así que recalcular los bolívares desde
 * él da otra cifra (9,86 × 1.432 = 14.119,52 donde se entregaron 14.116,32). El
 * número del recibo es `amountForeign`; sin él (abono en USD, o anterior a que
 * se guardara) **no hay línea** en vez de una inventada.
 *
 * Los `Decimal` de Prisma llegan como texto: se aceptan los dos.
 */

const LOCALE = 'es-VE';

export interface AbonoEnMoneda {
  amountForeign?: number | string | null;
  rate?: number | string | null;
  currencyCode?: string | null;
}

const aNumero = (v: number | string | null | undefined): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** `VES` se rotula «Bs»; el resto, con su código. Sin moneda dicha: bolívares. */
const rotulo = (code?: string | null) => (!code || code === 'VES' ? 'Bs' : code);

export function lineaDeMoneda(p: AbonoEnMoneda): string | null {
  const pagado = aNumero(p.amountForeign);
  if (pagado == null) return null;

  const monto = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pagado);
  const base = `${rotulo(p.currencyCode)} ${monto}`;

  const tasa = aNumero(p.rate);
  if (tasa == null) return base;
  // La tasa lleva los decimales que tenga, no los dos del dinero.
  const tasaTexto = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(tasa);
  return `${base} a ${tasaTexto}`;
}
