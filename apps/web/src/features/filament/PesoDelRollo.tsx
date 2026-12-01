import type { TipoDeCarrete } from '@calc3d/shared';
import { NumberInput, Select } from '@/components/ui';
import { cn } from '@/lib/utils';
import { SIN_CARRETE, carreteEfectivo, leerCasilla, type LecturaDeCasilla, type PesoEscrito } from './peso';

/** Qué dice la previa debajo de la casilla del peso. Solo texto: el cálculo es de `leerCasilla`. */
function textoDeLectura(l: LecturaDeCasilla): { texto: string; tono: 'ok' | 'aviso' } | null {
  if (l.estado === 'sin-rollos') return null;
  if (l.estado === 'pesado') return { texto: `Quedan ${l.gramos} g de filamento.`, tono: 'ok' };
  if (l.motivo === 'bajo-el-carrete')
    return {
      texto:
        'La balanza marca menos que el carrete: revisa el carrete elegido. Así queda sin pesar y cuenta con su valor estimado.',
      tono: 'aviso',
    };
  if (l.motivo === 'sin-carrete')
    return {
      texto: 'Sin pesar: elige en qué carrete está para restarlo. Mientras, cuenta con su valor estimado.',
      tono: 'aviso',
    };
  return { texto: 'Sin pesar: cuenta con su valor estimado.', tono: 'aviso' };
}

/**
 * EL PESO DE UN ROLLO EMPEZADO. Se pesa en la balanza y se resta el carrete: lo
 * que queda es el filamento. Sin peso, o sin carrete, el rollo queda marcado «sin
 * pesar» y va con su valor ESTIMADO (fase 2, 2026-12-01: una fracción del rollo según
 * la casilla, que el servidor congela al cerrar). El peso, si está, manda.
 *
 * ⚠️ El carrete viene preseleccionado SOLO si el mes pasado se pesó esa misma
 * ficha con uno (`previo`). No se deduce de la compra: «con carrete» / «recarga»
 * casi nunca está dicho, y rellenarlo con una suposición es lo que esta
 * pantalla viene a sacar. La primera vez se elige a mano.
 *
 * Los gramos que se muestran son una PREVIA para que un carrete equivocado se
 * note al escribir: no viajan ni se guardan; el número final lo calcula el servidor.
 */
export function PesoDelRollo({
  etiqueta,
  ficha,
  rollos,
  escrito,
  previo,
  carretes,
  carretesFallo,
  disabled,
  onChange,
}: {
  etiqueta: string;
  ficha: string;
  rollos: number;
  escrito: PesoEscrito | undefined;
  previo: string | null | undefined;
  carretes: readonly TipoDeCarrete[];
  carretesFallo: boolean;
  disabled: boolean;
  onChange: (patch: Partial<PesoEscrito>) => void;
}) {
  if (rollos <= 0) return null;
  const lectura = leerCasilla(rollos, escrito, previo, carretes);
  const mensaje = textoDeLectura(lectura);
  const hayBalanza = (escrito?.balanza ?? 0) > 0;
  return (
    <div className="mt-3 space-y-1.5 rounded-lg border border-border/40 bg-background/40 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Peso en balanza (g) · {etiqueta}
        </span>
        <NumberInput
          aria-label={`Peso en balanza (g) · ${etiqueta} · ${ficha}`}
          className="h-8 w-24 text-right tabular-nums"
          min={0}
          step={1}
          value={escrito?.balanza ?? 0}
          disabled={disabled}
          // Entero: la columna es Int. Redondear acá (y no solo al cerrar) hace que la previa
          // diga lo mismo que se va a guardar.
          onChange={(n) => onChange({ balanza: Math.max(0, Math.round(n)) })}
        />
      </div>
      {hayBalanza && (
        <Select
          aria-label={`¿En qué carrete está? · ${etiqueta} · ${ficha}`}
          value={carreteEfectivo(escrito, previo, carretes)}
          disabled={disabled}
          onChange={(e) => onChange({ carrete: e.target.value })}
        >
          <option value="">¿En qué carrete está?</option>
          {carretes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre} · {t.gramos} g
            </option>
          ))}
          <option value={SIN_CARRETE}>Sin carrete</option>
        </Select>
      )}
      {hayBalanza && carretes.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {carretesFallo
            ? 'No se pudieron cargar los tipos de carrete.'
            : 'Aún no registraste ningún tipo de carrete: se agregan en Configuración → Filamento.'}
        </p>
      )}
      {rollos > 1 && (
        <p className="text-xs text-muted-foreground">
          Hay {rollos} rollos aquí y la balanza pesa uno: los demás cuentan sin pesar.
        </p>
      )}
      {mensaje && (
        <p
          className={cn(
            'text-xs',
            mensaje.tono === 'ok' ? 'font-medium text-success' : 'text-brand-yellow-ink',
          )}
        >
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}

