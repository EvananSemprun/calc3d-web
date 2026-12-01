import { Minus, Plus } from 'lucide-react';
import { NumberInput } from '@/components/ui';
import { cn } from '@/lib/utils';

/**
 * Una casilla con − / +: contar rollos es sumar de a uno, y con botones grandes
 * no hace falta apuntar al campo (en el teléfono, sobre todo). Debajo, lo que
 * tenía esa MISMA casilla el mes anterior.
 */
export function Contador({
  etiqueta,
  ficha,
  value,
  antes,
  mesCorto,
  disabled,
  onChange,
}: {
  etiqueta: string;
  ficha: string;
  value: number;
  antes: number | null;
  mesCorto: string;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  const boton =
    'grid h-9 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-brand-blue/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30';
  return (
    <div className="min-w-0">
      <div className="mb-1 truncate text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {etiqueta}
      </div>
      <div
        className={cn(
          'flex items-center rounded-lg border border-border/60 bg-background/60',
          value > 0 && 'border-brand-blue-bright/50',
        )}
      >
        {!disabled && (
          <button
            type="button"
            className={boton}
            disabled={value <= 0}
            onClick={() => onChange(value - 1)}
            aria-label={`Restar uno · ${etiqueta} · ${ficha}`}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        )}
        <NumberInput
          className="h-9 min-w-0 flex-1 border-0 bg-transparent px-0 text-center font-semibold tabular-nums shadow-none focus-visible:ring-0"
          min={0}
          value={value}
          disabled={disabled}
          onChange={(n) => onChange(Math.max(0, Math.round(n)))}
          aria-label={`${etiqueta} · ${ficha}`}
          placeholder="0"
        />
        {!disabled && (
          <button
            type="button"
            className={boton}
            onClick={() => onChange(value + 1)}
            aria-label={`Sumar uno · ${etiqueta} · ${ficha}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {antes !== null && (
        <div className="mt-1 text-center text-[11px] tabular-nums text-muted-foreground">
          {mesCorto} {antes}
        </div>
      )}
    </div>
  );
}

