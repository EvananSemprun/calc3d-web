import { Field, FieldGrid, Input, Select } from '@/components/ui';
import { useExchangeRates } from '@/features/settings/useExchangeRates';
import { estimarUsd } from '@/features/pagos/FormularioDePago';

/**
 * EL ENVÍO / OTROS CARGOS de una factura de compra (fase 3, tarea 6, 2026-11-28),
 * en USD o en otra moneda con su tasa — igual que un abono.
 *
 * ⚠️ **En otra moneda viaja lo pagado en ella y el NOMBRE de la tasa, no un
 * USD**: el servidor resuelve la tasa vigente y calcula el USD (y descarta uno
 * que llegue). El USD que se ve acá es una estimación con la tasa de hoy.
 */
export interface ValorDeEnvio {
  /** `''` = USD. Si no, el NOMBRE de la tasa. */
  moneda: string;
  /** `null` = sin envío. En USD o en la moneda elegida. */
  monto: number | null;
}

export const SIN_ENVIO: ValorDeEnvio = { moneda: '', monto: null };

/** Lo que viaja al servidor. Sin monto (o en 0) = sin envío. */
export function envioADto(v: ValorDeEnvio) {
  if (v.monto == null || v.monto <= 0) return { extraCharges: null };
  return v.moneda === ''
    ? { extraCharges: v.monto }
    : { extraChargesCurrencyLabel: v.moneda, extraChargesForeign: v.monto };
}

/** El envío en USD para mostrar el total en vivo (estimado si es otra moneda). */
export function useUsdDelEnvio(v: ValorDeEnvio): number {
  const { data } = useExchangeRates();
  if (v.monto == null || v.monto <= 0) return 0;
  if (v.moneda === '') return v.monto;
  const tasa = data?.rates.find((r) => r.label === v.moneda);
  return estimarUsd(v.monto, tasa?.rate) ?? 0;
}

export function CampoDeEnvio({
  valor,
  onChange,
  bloqueado,
}: {
  valor: ValorDeEnvio;
  onChange: (v: ValorDeEnvio) => void;
  /**
   * El motivo por el que NO se puede tocar (algo ya recibido). Es el MISMO texto
   * que el 409 del servidor: viene de shared.
   */
  bloqueado?: string | null;
}) {
  const { data } = useExchangeRates();
  const tasas = data?.rates ?? [];
  const tasa = tasas.find((r) => r.label === valor.moneda) ?? null;
  const usd = valor.moneda !== '' && valor.monto ? estimarUsd(valor.monto, tasa?.rate) : null;

  return (
    <div className="space-y-1">
      <FieldGrid min="11rem">
        {tasas.length > 0 && (
          <Field label="Moneda del envío">
            <Select
              value={valor.moneda}
              disabled={!!bloqueado}
              // ⚠️ Cambiar de moneda VACÍA el monto: 500 Bs no son 500 USD, y
              // dejar el número quieto subía la factura sin que nadie lo tipeara.
              onChange={(e) => onChange({ moneda: e.target.value, monto: null })}
            >
              <option value="">Dólares (USD)</option>
              {tasas.map((r) => (
                <option key={r.label} value={r.label}>
                  {r.label} ({r.currencyCode})
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field
          label="Envío / otros cargos"
          hint={
            bloqueado
              ? undefined
              : 'Se reparte entre las líneas según lo que vale cada una y sube su costo por unidad.'
          }
        >
          {/* Vacío = sin envío; no usa `NumberInput` para que vacío siga vacío. */}
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            placeholder="0"
            disabled={!!bloqueado}
            value={valor.monto ?? ''}
            onChange={(e) => {
              const t = e.target.value;
              if (t.trim() === '') return onChange({ ...valor, monto: null });
              const n = Number(t);
              if (!Number.isNaN(n)) onChange({ ...valor, monto: n });
            }}
          />
        </Field>
      </FieldGrid>
      {bloqueado && <p className="text-xs text-muted-foreground">{bloqueado}</p>}
      {!bloqueado && valor.moneda !== '' && tasa && (
        <p className="text-xs text-muted-foreground">
          {usd == null
            ? 'Escribe lo pagado en esa moneda.'
            : `≈ USD ${usd} con la tasa de hoy (${tasa.rate} ${tasa.currencyCode} por USD). Al guardar se usa la vigente del servidor.`}
        </p>
      )}
    </div>
  );
}
