import { useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { STORE_MAX_CUSTOM_FIELDS } from '@calc3d/shared';
import { Badge, Button, Field, FieldGrid, Input, NumberInput, Select, Switch, Textarea } from '@/components/ui';
import { cn } from '@/lib/utils';
import { moveItem } from './api';
import { ColoresEditor } from './ColoresEditor';
import {
  cambiarTipo,
  campoVacio,
  opcionesElegibles,
  renglones,
  type CampoEnEdicion,
  type GrupoConClaves,
  type TipoEnEdicion,
} from './campos-en-edicion';
import { ReorderControls } from './ReorderControls';

/** La tienda reconoce estos productos por el texto de la opción: «Hasta 6 nombres». */
const PIDE_NOMBRES = /\d+\s+nombres?\b/i;

const TIPOS: Record<TipoEnEdicion, string> = {
  TEXT: 'Texto corto',
  LINK: 'Enlace',
  LIST: 'Lista de opciones',
  COLOR: 'Color',
};

function resumenDeTipo(c: CampoEnEdicion): string {
  if (c.type === 'LIST') {
    const n = renglones(c.opciones).length;
    return `Lista · ${n} ${n === 1 ? 'opción' : 'opciones'}`;
  }
  if (c.type === 'COLOR') {
    const n = c.colores.filter((x) => x.nombre.trim()).length;
    return `Color · ${n} ${n === 1 ? 'opción' : 'opciones'}`;
  }
  return c.type === 'TEXT' && c.maxLength > 0 ? `Texto · hasta ${c.maxLength}` : TIPOS[c.type];
}

/**
 * Los campos que el cliente completa en la tienda en lugar del cuadro único. Cerrados
 * muestran su resumen; se abre uno a la vez, para poder ordenar la lista de un vistazo.
 */
export function CamposEditor({
  campos,
  grupos,
  onChange,
}: {
  campos: CampoEnEdicion[];
  grupos: GrupoConClaves[];
  onChange: (c: CampoEnEdicion[]) => void;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const elegibles = opcionesElegibles(grupos);
  const set = (id: string, patch: Partial<CampoEnEdicion>) =>
    onChange(campos.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const agregar = () => {
    const nuevo = campoVacio();
    onChange([...campos, nuevo]);
    setAbierto(nuevo.id);
  };

  return (
    <section className="space-y-3 rounded-lg border border-border p-3" aria-labelledby="campos-titulo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="campos-titulo" className="text-sm font-semibold">
          Campos de personalización
        </h3>
        <Button
          accion="store.product.update"
          variant="outline"
          size="sm"
          disabled={campos.length >= STORE_MAX_CUSTOM_FIELDS}
          onClick={agregar}
        >
          <Plus className="h-4 w-4" /> Agregar campo
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {campos.length
          ? 'La tienda muestra estos campos en lugar del cuadro único.'
          : 'Sin campos, la tienda muestra un solo cuadro de texto, como siempre.'}
      </p>
      {campos.length > 0 && grupos.some((g) => g.options.some((o) => PIDE_NOMBRES.test(o.value))) && (
        <p className="rounded-md border border-warning/50 bg-warning/10 px-2 py-1.5 text-xs font-medium text-warning">
          Este producto pide nombres. Con campos, la tienda deja de contar los nombres que
          escribe el cliente.
        </p>
      )}

      {campos.map((c, i) => {
        const nombre = c.label.trim() || `sin nombre ${i + 1}`;
        const depende = elegibles.find((o) => o.clave === c.soloPara);
        const perdida = !!c.soloPara && !depende;
        const esAbierto = abierto === c.id;
        return (
          <div key={c.id} className="rounded-md border border-border">
            <div className="flex flex-wrap items-center gap-2 p-2">
              <button
                type="button"
                aria-expanded={esAbierto}
                aria-label={`Editar el campo ${nombre}`}
                className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-2 gap-y-1 text-left text-sm"
                onClick={() => setAbierto(esAbierto ? null : c.id)}
              >
                <ChevronDown
                  className={cn('h-4 w-4 shrink-0 transition-transform', !esAbierto && '-rotate-90')}
                />
                <span className="font-medium">{c.label.trim() || 'Campo nuevo'}</span>
                <span className="text-xs text-muted-foreground">{resumenDeTipo(c)}</span>
                <Badge variant="outline">{c.required ? 'Obligatorio' : 'Opcional'}</Badge>
                {depende && <Badge variant="outline">Solo con {depende.value}</Badge>}
                {perdida && <Badge variant="warning">Falta su opción</Badge>}
              </button>
              <ReorderControls
                index={i}
                total={campos.length}
                itemLabel={nombre}
                onMove={(to) => onChange(moveItem(campos, i, to))}
              />
            </div>

            {esAbierto && (
              <div className="space-y-3 border-t border-border p-3">
                <FieldGrid min="12rem">
                  <Field label="Nombre del campo">
                    <Input
                      maxLength={40}
                      placeholder="Inicial izquierda"
                      value={c.label}
                      onChange={(e) => set(c.id, { label: e.target.value })}
                    />
                  </Field>
                  <Field label="Tipo de campo">
                    <Select
                      value={c.type}
                      onChange={(e) => set(c.id, cambiarTipo(c, e.target.value as TipoEnEdicion))}
                    >
                      {Object.entries(TIPOS).map(([valor, texto]) => (
                        <option key={valor} value={valor}>
                          {texto}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {c.type === 'TEXT' && (
                    <Field label="Máximo de caracteres">
                      <NumberInput
                        value={c.maxLength}
                        onChange={(v) => set(c.id, { maxLength: v })}
                        min={1}
                        max={200}
                        step={1}
                      />
                    </Field>
                  )}
                  <Field label="Ejemplo de ayuda">
                    <Input
                      maxLength={120}
                      placeholder="Ej.: Y"
                      value={c.hint}
                      onChange={(e) => set(c.id, { hint: e.target.value })}
                    />
                  </Field>
                  <Field
                    label="Solo para esta opción"
                    error={perdida ? 'La opción que tenía ya no existe: elige otra.' : undefined}
                  >
                    <Select
                      value={perdida ? '' : c.soloPara || 'siempre'}
                      onChange={(e) =>
                        set(c.id, { soloPara: e.target.value === 'siempre' ? '' : e.target.value })
                      }
                    >
                      {perdida && <option value="">Elige…</option>}
                      <option value="siempre">Siempre</option>
                      {elegibles.map((o) => (
                        <option key={o.clave} value={o.clave}>
                          {`${o.group}: ${o.value}`}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </FieldGrid>
                {c.type === 'COLOR' && (
                  <ColoresEditor colores={c.colores} onChange={(colores) => set(c.id, { colores })} />
                )}
                {c.type === 'LIST' && (
                  <Field label="Opciones de la lista" hint="Una por renglón, en el orden en que se muestran.">
                    <Textarea
                      className="min-h-28"
                      placeholder={'Rojo\nBlanco'}
                      value={c.opciones}
                      onChange={(e) => set(c.id, { opciones: e.target.value })}
                    />
                  </Field>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Switch
                    checked={c.required}
                    onChange={(v) => set(c.id, { required: v })}
                    label="Campo obligatorio"
                  />
                  <Button
                    accion="store.product.update"
                    variant="outline"
                    size="sm"
                    aria-label={`Quitar el campo ${nombre}`}
                    onClick={() => onChange(campos.filter((x) => x.id !== c.id))}
                  >
                    <Trash2 className="h-4 w-4" /> Quitar campo
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
