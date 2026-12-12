import { useEffect, useState } from 'react';
import { Archive } from 'lucide-react';
import { usePuede } from '@/auth/permisos';
import { Button, Card, CardContent, Checkbox } from '@/components/ui';
import { notify } from '@/components/toast';
import { apiErrorMessage } from '@/lib/api';
import { plural } from '@/lib/plural';
import { useFilamentSummary, useSetMaterialStatusBatch } from '@/features/filament/api';

/**
 * SUGERIR DESCONTINUAR LAS FICHAS SIN USO (2026-11-30). Al cerrar noviembre «Hay que
 * reponer» marcaba 34 colores y la mayoría eran fichas viejas que ya no se compran.
 *
 * ⚠️ Quién entra lo decide el SERVIDOR (`summary.sinUso`, con `fichasSinUso` de shared):
 * acá no se recalcula nada. Las casillas nacen marcadas porque es lo que se sugiere, pero
 * nada se escribe hasta tocar el botón. Con la lista vacía no se dibuja nada: un aviso que
 * aparece sin tener nada que decir enseña a ignorarlo.
 */
export function SugerirDescontinuar({ month }: { month: string }) {
  const { data: resumen } = useFilamentSummary(month);
  const puede = usePuede('catalogs.manage');
  const lote = useSetMaterialStatusBatch();
  const sinUso = resumen?.sinUso ?? [];
  const [desmarcadas, setDesmarcadas] = useState<Set<string>>(new Set());
  // Cambiar de mes es otra sugerencia: lo desmarcado del mes anterior no aplica.
  useEffect(() => setDesmarcadas(new Set()), [month]);

  if (sinUso.length === 0 || !puede) return null;
  const elegidas = sinUso.filter((f) => !desmarcadas.has(f.materialId));

  const alternar = (id: string, marcada: boolean) => {
    const next = new Set(desmarcadas);
    if (marcada) next.delete(id);
    else next.add(id);
    setDesmarcadas(next);
  };
  const descontinuar = () =>
    lote.mutate(
      { ids: elegidas.map((f) => f.materialId), status: 'DISCONTINUED' },
      {
        onSuccess: () =>
          notify.success(plural(elegidas.length, 'ficha descontinuada', 'fichas descontinuadas')),
        onError: (e) => notify.error('No se pudieron descontinuar', apiErrorMessage(e)),
      },
    );

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start gap-2">
          <Archive className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <p className="font-medium">
              Estas {plural(sinUso.length, 'ficha no se usa', 'fichas no se usan')} desde hace 3 meses.
              ¿Descontinuarlas?
            </p>
            <p className="text-sm text-muted-foreground">
              No tienen rollos y no se compraron en los últimos 3 meses. Una descontinuada sale de
              «Hay que reponer» y del conteo; se puede reactivar cuando quieras.
            </p>
          </div>
        </div>
        <ul className="space-y-2">
          {sinUso.map((f) => (
            <li key={f.materialId}>
              <Checkbox
                checked={!desmarcadas.has(f.materialId)}
                onChange={(v) => alternar(f.materialId, v)}
                label={[f.name, f.brand].filter(Boolean).join(' · ')}
              />
            </li>
          ))}
        </ul>
        <Button variant="outline" disabled={elegidas.length === 0 || lote.isPending} onClick={descontinuar}>
          Descontinuar ({elegidas.length})
        </Button>
      </CardContent>
    </Card>
  );
}
