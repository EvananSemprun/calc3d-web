import type { CambioDeFicha } from '@calc3d/shared';
import { Button } from '@/components/ui';
import { Dialog } from '@/components/overlays';
import { useMoney } from '@/features/settings/useSettings';

/**
 * «La ficha cambió de precio» (spec §6.2.1, agregado del dueño). Sale al GUARDAR una
 * edición si alguna línea que ya existía cambió de precio porque la ficha de la tienda
 * cambió (no por el tramo de la cantidad nueva). Muestra el antes → después de cada una
 * y deja elegir; cerrar el diálogo vuelve a la edición sin guardar nada.
 */
export function AvisoFichaCambiada({
  cambios,
  onAplicar,
  onMantener,
  onCerrar,
}: {
  cambios: CambioDeFicha[];
  onAplicar: () => void;
  onMantener: () => void;
  onCerrar: () => void;
}) {
  const { unitMoney } = useMoney();
  return (
    <Dialog
      open
      onOpenChange={(abierto) => !abierto && onCerrar()}
      title="La ficha cambió de precio"
      description="Desde que se guardó este encargo cambió el precio de la ficha en la tienda. ¿Con qué precio lo guardas?"
    >
      <div className="space-y-4">
        <ul className="space-y-1.5 text-sm">
          {cambios.map((c) => (
            <li
              key={c.indice}
              className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-md border border-border/70 bg-muted/20 px-3 py-2"
            >
              <span className="min-w-0">
                <span className="text-muted-foreground">Artículo {c.indice + 1}: </span>
                {c.descripcion}
              </span>
              <span className="tabular font-medium">{`${unitMoney(c.antes)} → ${unitMoney(c.despues)}`}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Si mantienes el precio, esas líneas quedan como precio especial y no se recalculan solas.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onMantener}>
            Mantener el precio del encargo
          </Button>
          <Button type="button" variant="accent" onClick={onAplicar}>
            Aplicar precios de hoy
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
