import {
  StoreCustomFieldsSchema,
  tonoDeColor,
  type StoreCustomField,
  type StoreCustomFieldType,
} from '@calc3d/shared';

/**
 * Los campos de personalización mientras se editan en la ficha.
 *
 * ⚠️ «Solo para esta opción» apunta a la CLAVE LOCAL de la opción y no a su nombre: así
 * renombrar la opción o su grupo no la desconecta, y borrarla se nota. El nombre se
 * resuelve recién al guardar.
 */
/** «Color» es una lista cuyas opciones llevan tono: se guarda como LIST con `swatches`. */
export type TipoEnEdicion = StoreCustomFieldType | 'COLOR';

export interface ColorEnEdicion {
  clave: string;
  nombre: string;
  tono: string | null;
  /** El dueño lo eligió: cambiar el nombre ya no lo pisa. */
  aMano: boolean;
}

export interface CampoEnEdicion {
  id: string;
  label: string;
  type: TipoEnEdicion;
  /** 0 = sin valor (así lo muestra vacío `NumberInput`). */
  maxLength: number;
  /** Una opción por renglón. */
  opciones: string;
  /** Solo COLOR. */
  colores: ColorEnEdicion[];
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
  colores: [],
  hint: '',
  required: true,
  soloPara: '',
});

export const renglones = (texto: string): string[] =>
  texto.split('\n').map((t) => t.trim()).filter(Boolean);

/** Un color nuevo, con el tono que le corresponde por su nombre si se conoce. */
export const colorNuevo = (nombre = ''): ColorEnEdicion => ({
  clave: nuevaClave(),
  nombre,
  tono: tonoDeColor(nombre),
  aMano: false,
});

export const renombrarColor = (c: ColorEnEdicion, nombre: string): ColorEnEdicion => ({
  ...c,
  nombre,
  tono: c.aMano ? c.tono : tonoDeColor(nombre),
});

/** Cambiar de tipo entre lista y color no pierde las opciones ya escritas. */
export function cambiarTipo(c: CampoEnEdicion, type: TipoEnEdicion): Partial<CampoEnEdicion> {
  if (type === 'COLOR' && c.type === 'LIST') return { type, colores: renglones(c.opciones).map(colorNuevo) };
  if (type === 'LIST' && c.type === 'COLOR') return { type, opciones: c.colores.map((x) => x.nombre).join('\n') };
  return { type };
}

function claveDe(onlyFor: StoreCustomField['onlyFor'], grupos: GrupoConClaves[]): string {
  if (!onlyFor) return '';
  const grupo = grupos.find((g) => g.name === onlyFor.group);
  return grupo?.options.find((o) => o.value === onlyFor.value)?.clave ?? OPCION_PERDIDA;
}

export const aEdicion = (campos: StoreCustomField[], grupos: GrupoConClaves[]): CampoEnEdicion[] =>
  campos.map((c) => ({
    id: c.id,
    label: c.label,
    type: c.swatches ? 'COLOR' : c.type,
    maxLength: c.maxLength ?? 0,
    opciones: c.options.join('\n'),
    colores: c.swatches
      ? c.options.map((nombre) => {
          const tono = c.swatches?.[nombre] ?? null;
          return { clave: nuevaClave(), nombre, tono, aMano: tono !== tonoDeColor(nombre) };
        })
      : [],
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
    const colores = c.type === 'COLOR' ? c.colores.filter((x) => x.nombre.trim()) : [];
    armados.push({
      id: c.id,
      label: c.label,
      type: c.type === 'COLOR' ? 'LIST' : c.type,
      // Lo que no es de su tipo no se guarda: cambiar de lista a texto no deja restos.
      maxLength: c.type === 'TEXT' && c.maxLength > 0 ? c.maxLength : null,
      options: c.type === 'LIST' ? renglones(c.opciones) : colores.map((x) => x.nombre.trim()),
      ...(c.type === 'COLOR' && {
        swatches: Object.fromEntries(colores.flatMap((x) => (x.tono ? [[x.nombre.trim(), x.tono]] : []))),
      }),
      hint: c.hint.trim() || null,
      required: c.required,
      onlyFor: opcion ? { group: opcion.group, value: opcion.value } : null,
    });
  }
  const r = StoreCustomFieldsSchema.safeParse(armados);
  return r.success ? { campos: r.data } : { error: r.error.issues[0].message };
}
