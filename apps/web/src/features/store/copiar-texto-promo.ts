import { rellenarTextoPromo, type ProductoParaPromo } from '@calc3d/shared';
import { notify } from '@/components/toast';
import { URL_DE_LA_TIENDA } from '@/lib/tienda';
import type { StoreProduct } from './api';

/** Lo que el motor necesita de una ficha del panel (el precio llega como texto). */
export function paraPromo(
  p: Pick<StoreProduct, 'name' | 'slug' | 'priceUsd' | 'visible' | 'priceTiers' | 'minQty'>,
): ProductoParaPromo {
  return {
    name: p.name,
    slug: p.slug,
    priceUsd: Number(p.priceUsd),
    visible: p.visible,
    priceTiers: p.priceTiers ?? [],
    minQty: p.minQty,
  };
}

/**
 * Copia un texto al portapapeles y AVISA cómo salió. Si el navegador lo niega (sin
 * permiso, página no segura), lo dice: un «copiar» callado deja pegando lo de antes.
 */
export async function copiarTexto(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    notify.success('Texto copiado');
  } catch {
    notify.error('No se pudo copiar el texto');
  }
}

/** Copia el texto de promoción de la ficha con sus datos rellenados al día de hoy. */
export function copiarTextoPromo(producto: StoreProduct): Promise<void> {
  return copiarTexto(
    rellenarTextoPromo(producto.promoText ?? '', paraPromo(producto), URL_DE_LA_TIENDA),
  );
}
