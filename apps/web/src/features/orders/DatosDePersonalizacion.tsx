import type { OrderLineDto } from '@calc3d/shared';

/**
 * Los datos de los campos, uno por línea y con su nombre. Un enlace se puede tocar solo si
 * es http(s): lo escribió un cliente y React no frena un `javascript:`.
 */
export function DatosDePersonalizacion({ datos }: { datos?: OrderLineDto['customFields'] }) {
  if (!datos?.length) return null;
  return (
    <>
      {datos.map((d) => (
        <span key={d.campo} className="block break-words text-xs text-muted-foreground">
          {d.campo}:{' '}
          {/^https?:\/\//i.test(d.valor) ? (
            <a href={d.valor} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">
              {d.valor}
            </a>
          ) : (
            d.valor
          )}
        </span>
      ))}
    </>
  );
}
