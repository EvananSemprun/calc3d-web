import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Inbox, Merge, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, apiErrorMessage } from '@/lib/api';
import { uniqueSorted } from '@/lib/utils';
import { useMoney } from '@/features/settings/useSettings';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Field,
  FilterBar,
  Input,
  NumberInput,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { Dialog, useConfirm, Tooltip } from '@/components/overlays';
import { Combobox } from '@/components/Combobox';
import { notify } from '@/components/toast';
import { catalogs, type CatalogConfig, type CatalogField } from '@/features/catalogs/config';
import { ExpenseModal } from '@/features/finance/ExpenseModal';
import { UnirFichaDialog } from '@/features/filament/UnirFichaDialog';

/**
 * El tipo de gasto que corresponde a este catálogo, si comprarlo es un gasto.
 *
 * ⚠️ Son justo los catálogos con `costDefinition`: su ficha NO se crea a mano
 * (el botón "Agregar" está oculto), nace al registrar la compra. Antes eso
 * obligaba a salir a Gastos; ahora la compra se registra desde acá.
 */
const TIPO_DE_GASTO: Record<string, string> = { printers: 'printer', components: 'component' };

type Row = Record<string, unknown> & { id: string };

/** Cómo se llama una fila en un aviso o en el nombre accesible de sus botones (el `singular` si no tiene nombre). */
const nombreDe = (row: Row, singular: string) => (typeof row.name === 'string' && row.name ? row.name : singular);

const numericDefaults: Record<string, number> = {
  rollGrams: 1000,
  lifetimeHours: 5000,
  unitsPerPackage: 100,
  powerKw: 0,
  maintPerHour: 0,
};

export function CatalogPage() {
  const { resource } = useParams<{ resource: string }>();
  const config = resource ? catalogs[resource] : undefined;
  if (!config) return <Navigate to="/" replace />;
  return <CatalogView key={config.route} config={config} />;
}

function CatalogView({ config }: { config: CatalogConfig }) {
  const qc = useQueryClient();
  const tipoDeGasto = TIPO_DE_GASTO[config.route];
  const [comprando, setComprando] = useState(false);
  // Unir dos insumos duplicados (solo el catálogo de insumos).
  const [uniendo, setUniendo] = useState<Row | null>(null);
  const { money } = useMoney();
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();
  const [rechazo, setRechazo] = useState<string | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: [config.endpoint],
    queryFn: async () => (await api.get<Row[]>(`/${config.endpoint}`)).data,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/${config.endpoint}/${id}`),
    onMutate: () => setRechazo(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [config.endpoint] });
      notify.success('Elemento eliminado');
    },
    // ⚠️ El rechazo de borrar con historial trae la SALIDA («Unir con otro insumo»): son
    // ~50 palabras y el dueño tiene que poder leerlas y decidir. Medido a 375 px: un toast de
    // 15 s no deja margen (12,5-15 s de lectura) y en el celular no hay hover que lo pause.
    // Va en un cartel que NO se va por tiempo: se cierra con la X o al hacer otra cosa.
    onError: (error) => setRechazo(apiErrorMessage(error)),
  });

  const startCreate = () => {
    setEditing(null);
    setOpen(true);
  };
  const startEdit = (row: Row) => {
    setRechazo(null);
    setEditing(row);
    setOpen(true);
  };

  const fmt = (value: unknown, kind?: string) => {
    if (value === null || value === undefined || value === '') return '—';
    if (kind === 'money') return money(Number(value));
    if (kind === 'number') return new Intl.NumberFormat().format(Number(value));
    if (value === 'PER_PIECE') return 'Por pieza';
    if (value === 'PER_ORDER') return 'Por pedido';
    return String(value);
  };

  const [nombreF, setNombreF] = useState('');
  const nombres = uniqueSorted(items.map((r) => (typeof r.name === 'string' ? r.name : null)));
  const nombreSeguro = nombres.includes(nombreF) ? nombreF : '';
  const visible = items.filter((r) => !nombreSeguro || r.name === nombreSeguro);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-8 w-1 rounded-full bg-brand-yellow shadow-glow-sm" />
          <div>
            <h1 className="font-display text-2xl font-bold">{config.title}</h1>
            <p className="text-sm text-muted-foreground">Catálogo reutilizable en tus presupuestos.</p>
          </div>
        </div>
        {config.costDefinition ? (
          tipoDeGasto && (
            <Button accion="expenses.manage" variant="accent" className="w-full sm:w-auto" onClick={() => setComprando(true)}>
              <Plus className="h-4 w-4" /> Registrar compra
            </Button>
          )
        ) : (
          <Button accion="catalogs.manage" variant="accent" className="w-full sm:w-auto" onClick={startCreate}>
            <Plus className="h-4 w-4" /> Agregar
          </Button>
        )}
      </div>

      {rechazo && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">No se pudo eliminar</p>
            <p>{rechazo}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Cerrar el aviso" onClick={() => setRechazo(null)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {items.length > 0 && (
        <FilterBar>
          <Select aria-label="Filtrar por nombre" className="w-full sm:w-56" value={nombreSeguro} onChange={(e) => setNombreF(e.target.value)}>
            <option value="">Nombre: todos</option>
            {nombres.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-12 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-blue/15 text-brand-blue-bright ring-1 ring-inset ring-brand-blue/30">
                <Inbox className="h-6 w-6" />
              </span>
              <p className="text-sm text-muted-foreground">
                {config.costDefinition
                  ? `Aún no registras ${config.title.toLowerCase()}. La ficha nace al registrar su compra.`
                  : `No hay ${config.title.toLowerCase()} todavía. Agrega el primero.`}
              </p>
              {config.costDefinition ? (
                tipoDeGasto && (
                  <Button accion="expenses.manage" variant="outline" size="sm" onClick={() => setComprando(true)}>
                    <Plus className="h-4 w-4" /> Registrar compra
                  </Button>
                )
              ) : (
                <Button accion="catalogs.manage" variant="outline" size="sm" onClick={startCreate}>
                  <Plus className="h-4 w-4" /> Agregar
                </Button>
              )}
            </div>
          ) : visible.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Ningún resultado con la búsqueda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    {config.columns.map((col) => (
                      <th key={col.key} className="px-4 py-3 font-semibold">
                        {col.label}
                      </th>
                    ))}
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-border/70 transition-colors last:border-0 hover:bg-muted/40"
                    >
                      {config.columns.map((col) => (
                        <td key={col.key} className="px-4 py-3">
                          {fmt(row[col.key], col.kind)}
                        </td>
                      ))}
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Tooltip label="Editar">
                            <Button
                              accion="catalogs.manage"
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar ${nombreDe(row, config.singular)}`}
                              onClick={() => startEdit(row)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </Tooltip>
                          {config.route === 'components' && (
                            <Tooltip label="Unir con otro insumo">
                              <Button
                                accion="catalogs.manage"
                                variant="ghost"
                                size="icon"
                                aria-label={`Unir ${nombreDe(row, config.singular)} con otro insumo`}
                                onClick={() => {
                                  setRechazo(null);
                                  setUniendo(row);
                                }}
                              >
                                <Merge className="h-4 w-4" />
                              </Button>
                            </Tooltip>
                          )}
                          <Tooltip label="Eliminar">
                            <Button
                              accion="catalogs.manage"
                              variant="ghost"
                              size="icon"
                              aria-label={`Eliminar ${nombreDe(row, config.singular)}`}
                              onClick={async () => {
                                if (
                                  await confirm({
                                    title: `¿Eliminar «${nombreDe(row, config.singular)}»?`,
                                    description: 'Esta acción no se puede deshacer.',
                                    confirmLabel: 'Eliminar',
                                    tone: 'destructive',
                                  })
                                ) {
                                  remove.mutate(row.id);
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </Tooltip>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {open && (
        <CatalogFormModal
          config={config}
          editing={editing}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            qc.invalidateQueries({ queryKey: [config.endpoint] });
          }}
        />
      )}

      {uniendo && (
        <UnirFichaDialog tipo="insumo" origen={{ id: uniendo.id, name: String(uniendo.name) }} onClose={() => setUniendo(null)} />
      )}

      {comprando && tipoDeGasto && (
        <ExpenseModal
          tipoFijo={tipoDeGasto}
          onClose={() => setComprando(false)}
          onSaved={() => {
            setComprando(false);
            // La compra crea o actualiza la ficha: la lista de acá cambia.
            qc.invalidateQueries({ queryKey: [config.endpoint] });
            qc.invalidateQueries({ queryKey: ['expenses'] });
          }}
        />
      )}
    </div>
  );
}

function buildDefaults(config: CatalogConfig, editing: Row | null) {
  const out: Record<string, unknown> = {};
  for (const f of config.fields) {
    if (editing && editing[f.name] !== undefined && editing[f.name] !== null) {
      out[f.name] = f.type === 'number' ? Number(editing[f.name]) : editing[f.name];
    } else if (f.type === 'number') {
      out[f.name] = numericDefaults[f.name] ?? 0;
    } else if (f.type === 'select') {
      out[f.name] = f.options?.[0]?.value ?? '';
    } else {
      out[f.name] = '';
    }
  }
  return out;
}

function CatalogFormModal({
  config,
  editing,
  onClose,
  onSaved,
}: {
  config: CatalogConfig;
  editing: Row | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const confirm = useConfirm();
  const { data: existing = [] } = useQuery({
    queryKey: [config.endpoint],
    queryFn: async () => (await api.get<Row[]>(`/${config.endpoint}`)).data,
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(config.schema), defaultValues: buildDefaults(config, editing) });

  const save = async (data: Record<string, unknown>) => {
    // Detección de duplicados por nombre (solo al crear): avisa antes de duplicar.
    if (!editing) {
      const name = String(data.name ?? '').trim().toLowerCase();
      const dupe = name && existing.some((r) => String(r.name ?? '').trim().toLowerCase() === name);
      if (
        dupe &&
        !(await confirm({
          title: `Ya existe "${String(data.name)}"`,
          description: `¿Crear otro ${config.singular} con el mismo nombre?`,
          confirmLabel: 'Crear de todas formas',
        }))
      ) {
        return;
      }
    }
    try {
      if (editing) {
        await api.patch(`/${config.endpoint}/${editing.id}`, data);
      } else {
        await api.post(`/${config.endpoint}`, data);
      }
      onSaved();
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`${editing ? 'Editar' : 'Agregar'} ${config.singular}`}
    >
      {editing && (
        <div className="mb-3">
          <Badge variant="outline">Editando</Badge>
        </div>
      )}
      <form onSubmit={handleSubmit(save)} className="space-y-3">
        {config.fields.map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            register={register}
            control={control}
            error={errors[field.name]?.message as string | undefined}
          />
        ))}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function FieldInput({
  field,
  register,
  control,
  error,
}: {
  field: CatalogField;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: any;
  error?: string;
}) {
  return (
    <Field label={field.label + (field.optional ? ' (opcional)' : '')} error={error} hint={field.hint}>
      {field.type === 'combobox' && field.optionsKind ? (
        <Controller
          name={field.name}
          control={control}
          render={({ field: f }) => (
            <Combobox
              kind={field.optionsKind!}
              value={String(f.value ?? '')}
              onChange={f.onChange}
            />
          )}
        />
      ) : field.type === 'select' ? (
        <Controller
          name={field.name}
          control={control}
          render={({ field: f }) => (
            <Select value={String(f.value ?? '')} onChange={(e) => f.onChange(e.target.value)}>
              {field.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        />
      ) : field.type === 'number' ? (
        <Controller
          name={field.name}
          control={control}
          render={({ field: f }) => (
            <NumberInput
              step={field.step}
              value={typeof f.value === 'number' && !Number.isNaN(f.value) ? f.value : 0}
              onChange={f.onChange}
            />
          )}
        />
      ) : (
        <Input type="text" {...register(field.name)} />
      )}
    </Field>
  );
}
