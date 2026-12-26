import { Plus, X } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { moveItem } from './api';
import { colorNuevo, renombrarColor, type ColorEnEdicion } from './campos-en-edicion';
import { ReorderControls } from './ReorderControls';

/** El tope de opciones que admite un campo. */
const MAXIMO = 40;

/** Las opciones de un campo «Color»: el nombre y su muestra, una por fila. */
export function ColoresEditor({
  colores,
  onChange,
}: {
  colores: ColorEnEdicion[];
  onChange: (c: ColorEnEdicion[]) => void;
}) {
  const set = (clave: string, cambio: (c: ColorEnEdicion) => ColorEnEdicion) =>
    onChange(colores.map((c) => (c.clave === clave ? cambio(c) : c)));

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Colores</legend>
      <p className="text-xs text-muted-foreground">
        Al escribir un color conocido, su tono se pone solo. Puedes cambiarlo tocando la muestra.
      </p>
      {colores.map((c, i) => {
        const nombre = c.nombre.trim() || `color ${i + 1}`;
        return (
          <div key={c.clave} className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              aria-label={`Tono de ${nombre}`}
              className="h-9 w-12 cursor-pointer rounded-md border border-input bg-background"
              value={c.tono ?? '#000000'}
              onChange={(e) => set(c.clave, (x) => ({ ...x, tono: e.target.value, aMano: true }))}
            />
            <Input
              className="min-w-0 flex-1 basis-32"
              maxLength={60}
              placeholder="Rojo"
              aria-label={`Nombre del color ${i + 1}`}
              value={c.nombre}
              onChange={(e) => set(c.clave, (x) => renombrarColor(x, e.target.value))}
            />
            {c.tono ? (
              <button
                type="button"
                className="text-xs text-muted-foreground underline"
                aria-label={`Quitar el tono de ${nombre}`}
                onClick={() => set(c.clave, (x) => ({ ...x, tono: null, aMano: true }))}
              >
                sin tono
              </button>
            ) : (
              c.nombre.trim() && <span className="text-xs text-warning">Falta el tono</span>
            )}
            <ReorderControls
              index={i}
              total={colores.length}
              itemLabel={nombre}
              onMove={(to) => onChange(moveItem(colores, i, to))}
            />
            <button
              type="button"
              aria-label={`Quitar ${nombre}`}
              className="ml-auto text-muted-foreground hover:text-destructive"
              onClick={() => onChange(colores.filter((x) => x.clave !== c.clave))}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
      <Button
        accion="store.product.update"
        variant="outline"
        size="sm"
        disabled={colores.length >= MAXIMO}
        onClick={() => onChange([...colores, colorNuevo()])}
      >
        <Plus className="h-4 w-4" /> Agregar color
      </Button>
    </fieldset>
  );
}
