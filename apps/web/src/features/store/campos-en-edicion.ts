import { StoreCustomFieldsSchema, type StoreCustomField, type StoreCustomFieldType } from '@calc3d/shared';

/**
 * Los campos de personalización mientras se editan en la ficha.
 *
 * ⚠️ «Solo para esta opción» apunta a la CLAVE LOCAL de la opción y no a su nombre: así
 * renombrar la opción o su grupo no la desconecta, y borrarla se nota. El nombre se
 * resuelve recién al guardar.
 */
export interface CampoEnEdicion {
  id: string;
  label: string;
  type: StoreCustomFieldType;
  /** 0 = sin valor (así lo muestra vacío `NumberInput`). */
  maxLength: number;
  /** Una opción por renglón. */
  opciones: string;
  hint: string;
  required: boolean;
  /** Clave de la opción; `''` = siempre. */
  soloPara: string;
}

export interface GrupoConClaves {
  name: string;
  options: { clave: string; value: string }[];
}

/** Lo que queda en `soloPara` cuando la ficha ya no tiene esa opción. */
const OPCION_PERDIDA = 'perdida';

export const nuevaClave = (): string => crypto.randomUUID();

export const campoVacio = (): CampoEnEdicion => ({
  id: nuevaClave(),
  label: '',
  type: 'TEXT',
  maxLength: 24,
  opciones: '',
  hint: '',
  required: true,
  soloPara: '',
});

export const renglones = (texto: string): string[] =>
  texto.split('\n').map((t) => t.trim()).filter(Boolean);

function claveDe(onlyFor: StoreCustomField['onlyFor'], grupos: GrupoConClaves[]): string {
  if (!onlyFor) return '';
  const grupo = grupos.find((g) => g.name === onlyFor.group);
  return grupo?.options.find((o) => o.value === onlyFor.value)?.clave ?? OPCION_PERDIDA;
}

export const aEdicion = (campos: StoreCustomField[], grupos: GrupoConClaves[]): CampoEnEdicion[] =>
  campos.map((c) => ({
    id: c.id,
    label: c.label,
    type: c.type,
    maxLength: c.maxLength ?? 0,
    opciones: c.options.join('\n'),
    hint: c.hint ?? '',
    required: c.required,
    soloPara: claveDe(c.onlyFor, grupos),
  }));

/** Las opciones de las que un campo puede depender: solo las que ya tienen nombre. */
export const opcionesElegibles = (grupos: GrupoConClaves[]) =>
  grupos.flatMap((g) =>
    g.name.trim()
      ? g.options
          .filter((o) => o.value.trim())
          .map((o) => ({ clave: o.clave, group: g.name.trim(), value: o.value.trim() }))
      : [],
  );

/** Los campos listos para guardar, o el primer problema dicho para el dueño. */
export function aGuardar(
  campos: CampoEnEdicion[],
  grupos: GrupoConClaves[],
): { campos: StoreCustomField[] } | { error: string } {
  const elegibles = opcionesElegibles(grupos);
  const armados = [];
  for (const c of campos) {
    const opcion = elegibles.find((o) => o.clave === c.soloPara);
    if (c.soloPara && !opcion) {
      return {
        error: `La opción de la que depende «${c.label}» ya no existe. Corrige «Solo para esta opción».`,
      };
    }
    armados.push({
      id: c.id,
      label: c.label,
      type: c.type,
      // Lo que no es de su tipo no se guarda: cambiar de lista a texto no deja restos.
      maxLength: c.type === 'TEXT' && c.maxLength > 0 ? c.maxLength : null,
      options: c.type === 'LIST' ? renglones(c.opciones) : [],
      hint: c.hint.trim() || null,
      required: c.required,
      onlyFor: opcion ? { group: opcion.group, value: opcion.value } : null,
    });
  }
  const r = StoreCustomFieldsSchema.safeParse(armados);
  return r.success ? { campos: r.data } : { error: r.error.issues[0].message };
}
