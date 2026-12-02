import { useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import {
  avisosDeTextoPromo,
  DATOS_DE_PROMO,
  rellenarTextoPromo,
  type ProductoParaPromo,
} from '@calc3d/shared';
import { Button, Field, Textarea } from '@/components/ui';
import { URL_DE_LA_TIENDA } from '@/lib/tienda';
import { copiarTexto } from './copiar-texto-promo';

/** El tope del contrato (`StoreProductFields.promoText`). */
const MAXIMO = 2000;

const QUE_ES: Record<(typeof DATOS_DE_PROMO)[number], string> = {
  nombre: 'El nombre de la ficha',
  precio: 'El precio de lista, al día',
  tramos: 'Los precios por cantidad, uno por línea',
  opciones: 'Las opciones de la ficha: con su precio si lo cambian, o en una línea si no',
  dias: 'Los días de producción («Listo en 2 días»), con las opciones que tardan distinto',
  enlace: 'El enlace a la ficha en la tienda',
};

/**
 * Sección «Texto de promoción (WhatsApp)» de la ficha. El texto BASE se guarda con
 * la ficha; la vista previa es el mismo texto ya rellenado y se puede retocar para
 * una sola copia: eso NO se guarda, y vuelve a rellenarse si cambia el texto base.
 */
export function TextoPromo({
  value,
  onChange,
  producto,
}: {
  value: string;
  onChange: (texto: string) => void;
  producto: ProductoParaPromo;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // El retoque se ata al texto base del que salió: si la base cambia, deja de valer
  // solo, sin un efecto que lo limpie.
  const [retoque, setRetoque] = useState<{ base: string; texto: string } | null>(null);
  // `maxLength` solo frena el TECLEO: un dato insertado podía pasar el tope y el
  // servidor rechazaría el guardado. Si no entra, no se inserta y se dice por qué.
  const [noEntra, setNoEntra] = useState(false);

  const rellenado = rellenarTextoPromo(value, producto, URL_DE_LA_TIENDA);
  const vistaPrevia = retoque && retoque.base === value ? retoque.texto : rellenado;
  const avisos = avisosDeTextoPromo(value, producto);

  const insertar = (dato: string) => {
    const el = ref.current;
    const marca = `{${dato}}`;
    const desde = el?.selectionStart ?? value.length;
    const hasta = el?.selectionEnd ?? value.length;
    const nuevo = value.slice(0, desde) + marca + value.slice(hasta);
    if (nuevo.length > MAXIMO) {
      setNoEntra(true);
      return;
    }
    setNoEntra(false);
    onChange(value.slice(0, desde) + marca + value.slice(hasta));
    const cursor = desde + marca.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <Field
        label="Texto de promoción (WhatsApp)"
        hint="Se guarda con la ficha y no lo ve el cliente en la tienda. Los datos entre llaves se rellenan solos al copiar, así nunca mandas un precio viejo."
      >
        <Textarea
          ref={ref}
          maxLength={MAXIMO}
          placeholder="🔑 {nombre} a {precio} · al mayor: {tramos} · {enlace}"
          value={value}
          onChange={(e) => {
            setNoEntra(false);
            onChange(e.target.value);
          }}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Insertar:</span>
        {DATOS_DE_PROMO.map((d) => (
          <Button
            key={d}
            type="button"
            variant="outline"
            size="sm"
            className="font-mono"
            title={QUE_ES[d]}
            onClick={() => insertar(d)}
          >
            {`{${d}}`}
          </Button>
        ))}
      </div>
      {noEntra && (
        <p role="status" className="text-xs text-muted-foreground">
          Ese dato no entra: el texto llegaría a más de {MAXIMO} caracteres. Acorta el texto
          para agregarlo.
        </p>
      )}
      {avisos.length > 0 && (
        // Ámbar y en píldora: no frena el guardado, y el oro de marca de la ficha
        // está cerca (el color solo no los distingue).
        <ul className="space-y-1.5">
          {avisos.map((a, i) => (
            <li
              key={`${i}-${a}`}
              className="rounded-md border border-warning/50 bg-warning/10 px-2 py-1.5 text-xs font-medium text-warning"
            >
              {a}
            </li>
          ))}
        </ul>
      )}
      {value.trim() && (
        <>
          <Field
            label="Vista previa (solo para esta copia)"
            hint="Puedes retocarla antes de copiar: lo que cambies acá no se guarda."
          >
            <Textarea
              value={vistaPrevia}
              onChange={(e) => setRetoque({ base: value, texto: e.target.value })}
            />
          </Field>
          <Button type="button" variant="outline" onClick={() => copiarTexto(vistaPrevia)}>
            <Copy className="h-4 w-4" /> Copiar
          </Button>
        </>
      )}
    </div>
  );
}
