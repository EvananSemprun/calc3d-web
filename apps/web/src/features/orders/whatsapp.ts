import type { OrderLineDto, ProductoParaEncargo } from '@calc3d/shared';
import { descripcionDeLineaDto, preciosDeLineas } from './producto-para-encargo';

/**
 * Los renglones del resumen que se le manda al cliente por WhatsApp (spec «encargos desde
 * productos» §6.5).
 *
 * Cada línea sale con su descripción COMPLETA (producto · opciones · «nota»). Cuando el
 * precio es el de un tramo de la ficha, debajo va una sola vez por producto la cantidad
 * TOTAL que se llevó, el precio del tramo y cuánto se ahorra contra el precio de lista.
 *
 * ⚠️ El tramo lo decide `preciosDeEncargo` de `shared` (no se reimplementa) y solo se
 * nombra cuando la línea cobra el sugerido: una línea con precio especial o vieja no
 * puede afirmar «precio al mayor» sobre un número que alguien escribió a mano.
 * ⚠️ Sin las fichas cargadas (o con el producto borrado) no hay tramo que contar: las
 * líneas salen igual, sin esa frase.
 */
export function renglonesDeWhatsApp(
  lineas: OrderLineDto[],
  productos: ProductoParaEncargo[] | undefined,
  money: (n: number) => string,
): string[] {
  const precios = productos ? preciosDeLineas(lineas, productos) : null;
  const salida: string[] = [];
  const dichos = new Set<string>();

  lineas.forEach((l, i) => {
    salida.push(`• ${l.quantity} ${l.unit ?? ''} ${descripcionDeLineaDto(l)}`.replace(/ {2,}/g, ' '));

    const p = precios?.[i];
    if (!p || l.priceMode !== 'SUGERIDO' || p.tramoDesde === null || !l.productId) return;
    const clave = `${l.productId}|${l.unitPrice}`;
    if (dichos.has(clave)) return;
    dichos.add(clave);

    // El nombre ENTERO de la ficha: inventar un plural rompe con «Árbol de Navidad».
    const nombre = productos?.find((x) => x.id === l.productId)?.name ?? l.description.trim();
    const ahorro = p.precioLista !== null ? p.precioLista - l.unitPrice : 0;
    salida.push(
      `   ↳ ${nombre}: ${p.cantidadDelProducto} u a ${money(l.unitPrice)} c/u (precio al mayor desde ${p.tramoDesde})` +
        (ahorro > 0.00005 ? ` — ahorras ${money(ahorro)} c/u` : ''),
    );
  });

  return salida;
}
