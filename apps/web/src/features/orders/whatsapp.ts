import type { OrderLineDto, ProductoParaEncargo } from '@calc3d/shared';
import { preciosDeLineas, renglonesDeLineaDto } from './producto-para-encargo';

/**
 * Los renglones del resumen que se le manda al cliente por WhatsApp (spec «encargos desde
 * productos» §6.5).
 *
 * Cada línea sale con su descripción COMPLETA (producto · opciones · «nota»). Cuando el
 * precio es el de un tramo de la ficha, debajo va UNA vez por producto y precio las
 * unidades que se cobran a ESE precio, el precio del tramo y cuánto se ahorra contra la lista.
 *
 * ⚠️ El tramo lo decide `preciosDeEncargo` de `shared` (no se reimplementa) y solo se
 * nombra cuando la línea es `SUGERIDO` Y su `unitPrice` es el sugerido de hoy (a 4
 * decimales): una línea especial, vieja o con un precio que quedó de antes no puede
 * afirmar «precio al mayor» sobre un número que no salió de la ficha.
 * ⚠️ Si el mismo producto se cobra a precios distintos (otra opción, una línea especial),
 * cada frase cuenta SOLO sus unidades y aclara el total que da el tramo («por llevar N en
 * total»): decir «6 u a $8» cuando 3 van a $7 le promete al cliente un precio que no paga.
 * ⚠️ Sin las fichas cargadas (o con el producto borrado) no hay tramo que contar: las
 * líneas salen igual, sin esa frase.
 */
export function renglonesDeWhatsApp(
  lineas: OrderLineDto[],
  productos: ProductoParaEncargo[] | undefined,
  money: (n: number) => string,
): string[] {
  const precios = productos ? preciosDeLineas(lineas, productos) : null;
  const cuatro = (n: number) => Math.round(n * 10000);
  const claveDeTramo = (l: OrderLineDto, i: number): string | null => {
    const p = precios?.[i];
    if (!p || l.priceMode !== 'SUGERIDO' || p.tramoDesde === null || p.sugerido === null) return null;
    if (!l.productId || cuatro(l.unitPrice) !== cuatro(p.sugerido)) return null;
    return `${l.productId}|${cuatro(l.unitPrice)}`;
  };
  // Unidades por producto y precio, solo de las líneas que de verdad cobran el tramo.
  const unidades = new Map<string, number>();
  lineas.forEach((l, i) => {
    const clave = claveDeTramo(l, i);
    if (clave) unidades.set(clave, (unidades.get(clave) ?? 0) + l.quantity);
  });

  const salida: string[] = [];
  const dichos = new Set<string>();

  lineas.forEach((l, i) => {
    const [titulo, ...datos] = renglonesDeLineaDto(l);
    salida.push(`• ${l.quantity} ${l.unit ?? ''} ${titulo}`.replace(/ {2,}/g, ' '));
    salida.push(...datos.map((d) => `   ${d}`));

    const clave = claveDeTramo(l, i);
    const p = precios?.[i];
    if (!clave || !p || dichos.has(clave)) return;
    dichos.add(clave);

    // El nombre ENTERO de la ficha: inventar un plural rompe con «Árbol de Navidad».
    const nombre = productos?.find((x) => x.id === l.productId)?.name ?? l.description.trim();
    const cuantas = cuatro(unidades.get(clave) ?? 0) / 10000;
    const total = cuatro(cuantas) === cuatro(p.cantidadDelProducto) ? '' : `, por llevar ${p.cantidadDelProducto} en total`;
    const ahorro = p.precioLista !== null ? p.precioLista - l.unitPrice : 0;
    salida.push(
      `   ↳ ${nombre}: ${cuantas} u a ${money(l.unitPrice)} c/u (precio al mayor desde ${p.tramoDesde}${total})` +
        (ahorro > 0.00005 ? ` — ahorras ${money(ahorro)} c/u` : ''),
    );
  });

  return salida;
}
