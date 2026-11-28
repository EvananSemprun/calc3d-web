import { lineaDeMoneda, type AbonoEnMoneda } from '@/lib/linea-de-moneda';

/**
 * Lo que se pagó en otra moneda y la tasa, junto al monto en USD de un abono.
 * UNA sola pieza para Compras y Encargos: con dos, el día que una cambie el
 * formato las dos pantallas dirían distinto el mismo pago.
 *
 * No dibuja nada si el abono no trae `amountForeign` (ver `lineaDeMoneda`).
 * El nombre de la tasa (`currencyLabel`) va en el `title`: es lo que la
 * identifica cuando conviven dos tasas de la misma moneda (BCV y paralelo).
 */
export function LineaDeMoneda({
  abono,
  className,
}: {
  abono: AbonoEnMoneda & { currencyLabel?: string | null };
  className?: string;
}) {
  const texto = lineaDeMoneda(abono);
  if (!texto) return null;
  return (
    <span className={className} title={abono.currencyLabel ?? undefined}>
      {texto}
    </span>
  );
}
