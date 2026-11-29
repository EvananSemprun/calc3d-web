import { costoDelEncargo, type OrderLineDto } from '@calc3d/shared';
import { Stat } from '@/components/ui';
import { useMoney } from '@/features/settings/useSettings';
import { useUsdt } from '@/features/settings/useUsdt';
import { aLineaDelMotor } from './producto-para-encargo';

/**
 * Costo, lo que entra, ganancia y margen de un encargo (spec «encargos desde productos»
 * §6.5). Solo cuentan las líneas con costo congelado (`unitCost` numérico); las de
 * producto sin costeo se dicen aparte y las sueltas no cuentan en ningún lado.
 *
 * ⚠️ El costo es USDT y el precio del encargo está en dólares BCV, que valen menos:
 * «lo que entra» y el margen se miden en USDT con `useUsdt().margen` (el mismo motor de
 * la alerta de rentabilidad), **a la tasa de HOY** (decisión: la brecha que se abre ES la
 * erosión que hay que ver). Sin alguna de las dos tasas los números son NOMINALES y la
 * pantalla lo dice: un margen inflado rotulado «real» es el error que esto vino a cerrar.
 *
 * Sin ninguna línea con costo el bloque no se dibuja.
 */
export function BloqueDeCosto({ lineas }: { lineas: OrderLineDto[] }) {
  const { money, percent } = useMoney();
  const usdt = useUsdt();

  const { costo, lineasConCosto, lineasSinCosto } = costoDelEncargo(lineas.map(aLineaDelMotor));
  if (lineasConCosto === 0) return null;

  // Lo cobrado por las MISMAS líneas que tienen costo: si no, la ganancia restaría el
  // costo de unas contra el ingreso de todas.
  const ingreso = lineas
    .filter((l) => typeof l.unitCost === 'number')
    .reduce((s, l) => s + l.quantity * l.unitPrice, 0);

  const margen = usdt.margen(ingreso, costo);
  const convertido = margen?.convertido === true;
  const entra = convertido ? margen.precioUsdt : ingreso;
  const ganancia = entra - costo;
  const nota = convertido ? 'en USDT, a la tasa de hoy' : 'nominal, sin tasas';

  return (
    <section aria-label="Costo y ganancia" className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Costo" value={money(costo)} />
        <Stat label="Lo que entra" value={money(entra)} sub={nota} />
        <Stat
          label="Ganancia"
          value={money(ganancia)}
          accent={ganancia > 0 ? 'success' : ganancia < 0 ? 'danger' : 'plain'}
          sub={nota}
        />
        <Stat
          label={convertido ? 'Margen real' : 'Margen'}
          accent={ganancia < 0 ? 'danger' : 'plain'}
          value={margen ? percent(margen.real, 0) : '—'}
          sub={margen ? (convertido ? 'real (USDT), a la tasa de hoy' : 'nominal, sin tasas') : 'sin costo'}
        />
      </div>
      {lineasSinCosto > 0 && (
        <p className="text-xs text-muted-foreground">
          {lineasSinCosto === 1
            ? '1 línea sin costeo, no cuenta.'
            : `${lineasSinCosto} líneas sin costeo, no cuentan.`}
        </p>
      )}
    </section>
  );
}
