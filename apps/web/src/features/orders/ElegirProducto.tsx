import { useState } from 'react';
import {
  exigePersonalizacion,
  faltaPersonalizacion,
  type OrderLineDto,
  type OrderLineOption,
  type ProductoParaEncargo,
} from '@calc3d/shared';
import { Button, Field, FieldGrid, NumberInput, Select, Textarea } from '@/components/ui';
import { Dialog } from '@/components/overlays';
import { useMoney } from '@/features/settings/useSettings';

/** Tope de la nota de personalización: el mismo que valida el contrato (`OrderLineSchema`). */
const LARGO_DE_NOTA = 500;

export interface EleccionDeProducto {
  options: OrderLineOption[];
  customNote: string | null;
  quantity: number;
}

/** Los grupos obligatorios que se quedaron sin valor. Avisa, no bloquea (spec §6.4). */
export function gruposObligatoriosSinElegir(
  producto: ProductoParaEncargo,
  options: OrderLineOption[] | undefined,
): string[] {
  return producto.optionGroups
    .filter((g) => g.required && !(options ?? []).some((o) => o.grupo === g.name))
    .map((g) => g.name);
}

/**
 * Diálogo para elegir las opciones de UNA ficha de la tienda: un desplegable por grupo
 * (con su recargo y su plazo a la vista, como en la vitrina), la nota de personalización
 * y —al agregar— la cantidad.
 *
 * Decisiones:
 * - **Diálogo propio y no desplegables dentro de la línea**: una ficha puede tener varios
 *   grupos y una nota libre; en la fila de la tabla no entran sin romper las columnas del
 *   editor, y en el teléfono serían cuatro controles más por artículo.
 * - **Una opción obligatoria sin elegir NO bloquea**: el encargo es del dueño y puede
 *   cargarlo antes de saberlo (el servidor tampoco lo rechaza). Se avisa acá y en la línea.
 * - Las opciones salen **en el orden de los grupos de la ficha**: es el orden en que
 *   `descripcionDeLinea` las escribe en el detalle, la nota de entrega y el WhatsApp.
 */
export function ElegirProducto({
  producto,
  inicial,
  conCantidad,
  onAceptar,
  onCerrar,
}: {
  producto: ProductoParaEncargo;
  inicial?: { options?: OrderLineOption[]; customNote?: string | null; quantity?: number };
  /** Al agregar se pide la cantidad; al cambiar opciones de una línea, la cantidad se edita en la línea. */
  conCantidad: boolean;
  onAceptar: (eleccion: EleccionDeProducto) => void;
  onCerrar: () => void;
}) {
  const { money } = useMoney();
  const [elegidas, setElegidas] = useState<Record<string, string>>(() =>
    Object.fromEntries((inicial?.options ?? []).map((o) => [o.grupo, o.valor])),
  );
  const [nota, setNota] = useState(inicial?.customNote ?? '');
  const [cantidad, setCantidad] = useState(inicial?.quantity ?? Math.max(1, producto.minQty));

  const options: OrderLineOption[] = producto.optionGroups
    .filter((g) => elegidas[g.name])
    .map((g) => ({ grupo: g.name, valor: elegidas[g.name] }));
  const faltan = gruposObligatoriosSinElegir(producto, options);

  const etiquetaDeOpcion = (o: { value: string; priceDeltaUsd: number; leadTimeDays: number | null }) => {
    const extras = [
      o.priceDeltaUsd !== 0 ? `${o.priceDeltaUsd > 0 ? '+' : '−'}${money(Math.abs(o.priceDeltaUsd))}` : null,
      o.leadTimeDays !== null ? `${o.leadTimeDays} ${o.leadTimeDays === 1 ? 'día' : 'días'}` : null,
    ].filter(Boolean);
    return extras.length ? `${o.value} (${extras.join(' · ')})` : o.value;
  };

  /** Al agregar, 0 piezas no es un artículo: el botón se apaga y Enter tampoco agrega. */
  const cantidadValida = !conCantidad || cantidad >= 1;

  const aceptar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cantidadValida) return;
    const limpia = nota.trim();
    onAceptar({ options, customNote: limpia ? limpia : null, quantity: cantidad });
  };

  return (
    <Dialog
      open
      onOpenChange={(abierto) => !abierto && onCerrar()}
      title={conCantidad ? `Agregar «${producto.name}»` : `Opciones de «${producto.name}»`}
      description={`Precio de lista ${money(producto.priceUsd)} c/u. El precio por cantidad se calcula en la línea.`}
    >
      <form onSubmit={aceptar} className="space-y-4">
        <FieldGrid min="11rem" className="gap-3">
          {producto.optionGroups.map((g) => (
            <Field key={g.name} label={g.name} required={g.required}>
              <Select
                value={elegidas[g.name] ?? ''}
                onChange={(e) => setElegidas((prev) => ({ ...prev, [g.name]: e.target.value }))}
              >
                <option value="">{g.required ? 'Elige…' : 'Sin elegir'}</option>
                {g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {etiquetaDeOpcion(o)}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
          {conCantidad && (
            <Field
              label="Cantidad"
              hint={producto.minQty > 1 ? `Pedido mínimo: ${producto.minQty}.` : undefined}
            >
              <NumberInput value={cantidad} onChange={setCantidad} min={1} step={1} />
            </Field>
          )}
          <div className="col-span-full">
            <Field
              label="Personalización"
              required={exigePersonalizacion(producto)}
              hint="Nombre, texto o detalle que lleva la pieza. Sale entre comillas en la nota y el WhatsApp."
            >
              <Textarea
                className="min-h-16"
                maxLength={LARGO_DE_NOTA}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
            </Field>
          </div>
        </FieldGrid>

        {faltan.length > 0 && (
          <p className="rounded-md border border-warning/50 bg-warning/10 px-2 py-1.5 text-xs font-medium text-warning">
            Falta elegir: {faltan.join(', ')}. Puedes agregarlo igual y elegirlo después.
          </p>
        )}

        {faltaPersonalizacion({ customNote: nota }, producto) && (
          <p className="rounded-md border border-warning/50 bg-warning/10 px-2 py-1.5 text-xs font-medium text-warning">
            Falta la personalización. Puedes agregarlo igual y escribirla después.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={!cantidadValida}>
            {conCantidad ? 'Agregar' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * El «+ Desde productos…» de un formulario de encargo: elegir la ficha abre
 * `ElegirProducto` y, al aceptar, entrega UNA línea `SUGERIDO` lista para sumar.
 * El precio que trae es el de lista; quien la recibe recalcula con `aplicarPrecios`
 * (la decisión de QUÉ recalcular es del formulario, no de acá).
 *
 * ⚠️ La línea nace SIN la clave `unitCost`: ausente significa «servidor, congélalo».
 */
export function AgregarDesdeProductos({
  productos,
  onAgregar,
}: {
  productos: ProductoParaEncargo[];
  onAgregar: (linea: OrderLineDto) => void;
}) {
  const { money } = useMoney();
  const [elegido, setElegido] = useState<ProductoParaEncargo | null>(null);
  if (productos.length === 0) return null;

  return (
    <>
      <div className="w-52">
        <Select
          value=""
          onChange={(e) => setElegido(productos.find((p) => p.id === e.target.value) ?? null)}
          aria-label="Agregar desde productos"
        >
          <option value="">+ Desde productos…</option>
          {productos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {money(p.priceUsd)}
            </option>
          ))}
        </Select>
      </div>
      {elegido && (
        <ElegirProducto
          producto={elegido}
          conCantidad
          onCerrar={() => setElegido(null)}
          onAceptar={({ options, customNote, quantity }) => {
            onAgregar({
              description: elegido.name,
              quantity,
              unit: 'u',
              unitPrice: elegido.priceUsd,
              productId: elegido.id,
              options,
              customNote,
              priceMode: 'SUGERIDO',
            });
            setElegido(null);
          }}
        />
      )}
    </>
  );
}
