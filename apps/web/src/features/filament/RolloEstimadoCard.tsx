import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  FieldGrid,
  NumberInput,
  TableSkeleton,
} from '@/components/ui';
import { notify } from '@/components/toast';
import { api, apiErrorMessage } from '@/lib/api';
import { useSettings } from '@/features/settings/useSettings';

/** Fracción guardada → porcentaje entero para la pantalla (0.15 × 100 da 15.000000000000002). */
const aPorcentaje = (fraccion: number) => Math.round(fraccion * 100);
const valido = (pct: number) => pct >= 0 && pct <= 100;

/**
 * CUÁNTO VALE UN ROLLO EMPEZADO QUE NADIE PESÓ (fase 2 del conteo rápido, 2026-12-01).
 *
 * Una fracción del rollo por casilla: en uso 50 % y por acabarse 15 % de fábrica
 * (decisión del dueño). La pantalla trabaja en PORCENTAJE y el servidor guarda
 * FRACCIÓN: la conversión vive acá y en ningún otro lado, y un valor fuera de 0-100
 * no se deja guardar (el servidor lo rechazaría igual).
 *
 * ⚠️ El estimado se CONGELA en gramos al cerrar el mes: cambiar esto mueve solo los
 * cierres futuros (o un mes que se reabre y se vuelve a cerrar).
 */
export function RolloEstimadoCard() {
  const { data, isLoading } = useSettings();
  const qc = useQueryClient();
  const [enUso, setEnUso] = useState(50);
  const [porAcabarse, setPorAcabarse] = useState(15);

  useEffect(() => {
    if (!data) return;
    setEnUso(aPorcentaje(data.filamentoEstimadoEnUso ?? 0.5));
    setPorAcabarse(aPorcentaje(data.filamentoEstimadoPorAcabarse ?? 0.15));
  }, [data]);

  const guardar = useMutation({
    mutationFn: () =>
      api.patch('/settings', {
        filamentoEstimadoEnUso: enUso / 100,
        filamentoEstimadoPorAcabarse: porAcabarse / 100,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings'] });
      notify.success('Estimado del rollo guardado');
    },
    onError: (e) => notify.error(apiErrorMessage(e)),
  });

  const listo = valido(enUso) && valido(porAcabarse);
  // Sin los datos no se dibujan los campos: lo que se tipeara antes lo pisaría la carga.
  if (isLoading) return <TableSkeleton rows={2} />;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rollo empezado sin pesar</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Si al contar el mes no pesas un rollo empezado, se valúa con esta parte de un rollo lleno.
          El peso, si está, manda.
        </p>
        <FieldGrid min="11rem">
          <Field label="En uso (% del rollo)">
            <NumberInput value={enUso} onChange={setEnUso} min={0} max={100} step={1} />
          </Field>
          <Field label="Por acabarse (% del rollo)">
            <NumberInput value={porAcabarse} onChange={setPorAcabarse} min={0} max={100} step={1} />
          </Field>
        </FieldGrid>
        {!listo && <p className="text-xs text-destructive">Cada porcentaje va de 0 a 100.</p>}
        <p className="text-xs text-muted-foreground">
          Se congela al cerrar: un mes ya cerrado no cambia. Para aplicarlo a uno cerrado, reábrelo
          y vuelve a cerrarlo.
        </p>
        <div className="flex justify-end">
          <Button accion="settings.manage" variant="accent" onClick={() => guardar.mutate()} disabled={!listo || guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
