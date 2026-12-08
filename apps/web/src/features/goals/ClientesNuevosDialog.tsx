import { Dialog } from '@/components/overlays';
import { Skeleton } from '@/components/ui';
import { formatoDiaVenta } from '@/features/finance/sales-view';
import { useNewClients } from './api';

/**
 * La lista detrás del número «Clientes nuevos» de la meta del mes.
 *
 * Cuenta el mes en que el cliente LLEGÓ —su primer encargo creado o su primera
 * venta de mostrador—, no el de su primera entrega, y lo dice: si no, ver en
 * diciembre a alguien que se entrega en diciembre y no está en la lista parece
 * un error.
 */
export function ClientesNuevosDialog({
  month,
  open,
  onOpenChange,
}: {
  month: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, isLoading, isError } = useNewClients(month, open);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Clientes nuevos de este mes"
      description="Cuenta el mes en que llegó cada cliente (su primer encargo creado o su primera venta de mostrador), no el de la entrega."
    >
      {isLoading && <Skeleton className="h-24 w-full" />}
      {isError && <p className="text-sm text-destructive">No se pudo cargar la lista.</p>}
      {data && data.clients.length === 0 && (
        <p className="text-sm text-muted-foreground">Todavía no llegó ningún cliente nuevo este mes.</p>
      )}
      {data && data.clients.length > 0 && (
        <ul className="divide-y divide-border/70">
          {data.clients.map((c) => (
            <li key={c.clientId} className="flex items-baseline justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="text-xs text-muted-foreground">
                  {c.orderCode != null ? `Encargo #${c.orderCode}` : 'Venta de mostrador'}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                llegó el {formatoDiaVenta(c.day)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
