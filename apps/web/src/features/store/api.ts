import type { StoreCategoryVisibilityResult, StoreCustomField, StorePriceTier } from '@calc3d/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  StoreProductCreateDto,
  StoreProductKind,
  StoreProductUpdateDto,
} from '@calc3d/shared';
import { api } from '@/lib/api';

/**
 * Catálogo de tienda. Es un modelo APARTE del producto interno: aquel guarda el
 * costeo y este lo que ve el cliente. Una ficha puede apuntar a un producto o a
 * una cotización como origen de costeo, pero el costo lo lee el backend — nunca
 * viaja desde acá.
 */

export interface StoreImage {
  id: string;
  key: string;
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  position: number;
  /** null = foto de la galería base; si no, la opción (color) a la que pertenece. */
  optionId: string | null;
}

export interface StoreOption {
  id: string;
  value: string;
  /** Decimal de Prisma → string en JSON. */
  priceDeltaUsd: string;
  swatchHex: string | null;
  /**
   * Días de entrega PROPIOS de esta opción, cuando elegirla cambia el plazo.
   * `null` = no lo cambia y manda el del producto. NO es 0, que sería el mismo día.
   */
  leadTimeDays: number | null;
  /** Fotos propias de este color (solo en el grupo que define la foto). */
  images: StoreImage[];
}

export interface StoreOptionGroup {
  id: string;
  name: string;
  required: boolean;
  /** Marca el grupo cuyas opciones definen la foto de la ficha (a lo sumo uno). */
  drivesPhoto: boolean;
  options: StoreOption[];
}

export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
  position: number;
  /** Categoría madre (null = de primer nivel). Máximo dos niveles. */
  parentId: string | null;
}

export interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  kind: StoreProductKind;
  summary: string | null;
  description: string | null;
  priceUsd: string;
  compareAtUsd: string | null;
  leadTimeDays: number | null;
  minQty: number;
  /** Datos de vitrina: material de impresión, insignia y ficha técnica libre. */
  material: string | null;
  badge: string | null;
  custom: boolean;
  /** Sin nota no se puede pedir en la tienda. Solo cuenta con `custom`. */
  customRequired?: boolean;
  /** Ejemplo dentro del cuadro de personalización de la tienda; null = el genérico. */
  customHint?: string | null;
  /** Campos que reemplazan al cuadro único. */
  customFields?: StoreCustomField[];
  /** El cliente puede agregar una foto. Ausente (API vieja) = sí. */
  customPhoto?: boolean;
  specs: { label: string; value: string }[];
  /** Tramos de precio por cantidad (mayoreo): desde minQty, discountPct (fracción). */
  /** Tramos de mayoreo. Cada uno trae SU precio fijo (`unitPriceUsd`, la forma nueva)
   *  o un descuento (`discountPct`, la vieja, viva en fichas ya publicadas). */
  priceTiers: StorePriceTier[];
  visible: boolean;
  position: number;
  categoryId: string | null;
  category: { id: string; name: string; slug: string } | null;
  /** Origen de costeo. Interno: no sale por la API pública. */
  productId: string | null;
  quoteId: string | null;
  costAtPublish: string | null;
  images: StoreImage[];
  optionGroups: StoreOptionGroup[];
  /**
   * Texto para promocionar la ficha por WhatsApp, con datos (`{precio}`…) que se
   * rellenan al copiar. PRIVADO: no sale por la API pública.
   */
  promoText?: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Recosteo con los precios de HOY. **null en las fichas sin costeo** (un
   * servicio, o algo cargado a mano): no es un error, es la mitad del catálogo.
   */
  recost: {
    price: number;
    costAtPublish: number;
    costNow: number;
    status: { markupNow: number; markupAtSave: number; costDelta: number; belowMin: boolean };
    unmatched: string[];
  } | null;
}

const KEY = ['store', 'products'];

export function useStoreProducts() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<StoreProduct[]>('/store/products')).data,
  });
}

export function useStoreProduct(id: string) {
  return useQuery({
    queryKey: [...KEY, id],
    queryFn: async () => (await api.get<StoreProduct>(`/store/products/${id}`)).data,
    enabled: !!id,
  });
}

export function useStoreCategories() {
  return useQuery({
    queryKey: ['store', 'categories'],
    queryFn: async () => (await api.get<StoreCategory[]>('/store/categories')).data,
  });
}

export function useCreateStoreCategory() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async (dto: { name: string; parentId?: string | null }) =>
      (await api.post<StoreCategory>('/store/categories', dto)).data,
    onSuccess: invalidate,
  });
}

/**
 * `parentId` viaja SOLO si se quiere mover de madre (acción explícita). Renombrar manda
 * solo `name`: el servidor escribe la madre únicamente si el campo viene, y `null` es una
 * orden de mover a la raíz, no un no-op. La clave se omite del cuerpo a propósito, sin
 * depender de que el serializador descarte `undefined`.
 */
export function useUpdateStoreCategory() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async ({
      id,
      name,
      parentId,
    }: {
      id: string;
      name?: string;
      parentId?: string | null;
    }) => {
      // PATCH parcial: cada clave viaja solo si vino. Renombrar no manda la madre y mover
      // no manda el nombre (cacheado: podría pisar uno cambiado en otra pestaña).
      const cuerpo: { name?: string; parentId?: string | null } = {};
      if (name !== undefined) cuerpo.name = name;
      if (parentId !== undefined) cuerpo.parentId = parentId;
      return (await api.patch<StoreCategory>(`/store/categories/${id}`, cuerpo)).data;
    },
    onSuccess: invalidate,
  });
}

/** Borrar una categoría NO borra sus productos: quedan sin categoría. */
/**
 * Publica o despublica TODOS los productos de una categoría y de sus hijas (2026-12-01).
 * El servidor lo hace en una transacción; prender publica también los que estaban en
 * borrador, por eso la pantalla lo confirma antes.
 */
export function useSetStoreCategoryVisibility() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async ({ id, visible }: { id: string; visible: boolean }) =>
      (await api.post<StoreCategoryVisibilityResult>(`/store/categories/${id}/visibility`, { visible }))
        .data,
    onSuccess: invalidate,
  });
}

export function useDeleteStoreCategory() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/store/categories/${id}`),
    onSuccess: invalidate,
  });
}

/** Avisa si el servidor puede recibir fotos (faltan credenciales del almacenamiento). */
export function useStoreStatus() {
  return useQuery({
    queryKey: ['store', 'status'],
    queryFn: async () => (await api.get<{ storageReady: boolean }>('/store/status')).data,
  });
}

/** Invalida todo el catálogo tras cualquier escritura. */
export function useStoreInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['store'] });
}

export function useCreateStoreProduct() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async (dto: StoreProductCreateDto) =>
      (await api.post<StoreProduct>('/store/products', dto)).data,
    onSuccess: invalidate,
  });
}

export function useUpdateStoreProduct(id: string) {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async (dto: StoreProductUpdateDto) =>
      (await api.patch<StoreProduct>(`/store/products/${id}`, dto)).data,
    onSuccess: invalidate,
  });
}

export function useDeleteStoreProduct() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/store/products/${id}`),
    onSuccess: invalidate,
  });
}

/** Publicar a partir de un producto interno o de una cotización. */
export function usePublishToStore() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async (source: { productId?: string; quoteId?: string }) =>
      (await api.post<StoreProduct>('/store/products/from-source', source)).data,
    onSuccess: invalidate,
  });
}

/**
 * Sube una foto en dos pasos: se pide una URL firmada y el archivo va DIRECTO al
 * almacenamiento (no pasa por la API), y recién después se confirma para que el
 * backend lo verifique y lo registre.
 */
export async function uploadStoreImage(
  productId: string,
  file: File,
  optionId?: string,
): Promise<StoreProduct> {
  const { data: target } = await api.post<{
    key: string;
    url: string;
    headers: Record<string, string>;
  }>(`/store/products/${productId}/images/upload-url`, {
    contentType: file.type,
    contentLength: file.size,
  });

  // `fetch` a pelo: la URL firmada no lleva ni debe llevar la sesión de la API.
  const put = await fetch(target.url, { method: 'PUT', headers: target.headers, body: file });
  if (!put.ok) throw new Error('No se pudo subir la foto al almacenamiento');

  const size = await imageSize(file);
  const { data } = await api.post<StoreProduct>(`/store/products/${productId}/images`, {
    key: target.key,
    ...size,
    // Si viene, la foto es de un color; si no, va a la galería base.
    ...(optionId ? { optionId } : {}),
  });
  return data;
}

export async function deleteStoreImage(productId: string, imageId: string): Promise<StoreProduct> {
  const { data } = await api.delete<StoreProduct>(`/store/products/${productId}/images/${imageId}`);
  return data;
}

/**
 * Reordena la vitrina. El backend fija la posición por el ÍNDICE en la lista, así
 * que hay que mandarla completa y en el orden final — no solo lo que se movió.
 */
export function useReorderStoreProducts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) =>
      (await api.patch<StoreProduct[]>('/store/products/reorder', { ids })).data,
    // Pinta el orden nuevo al instante; si el servidor falla, el caller revierte.
    onSuccess: (products) => qc.setQueryData(KEY, products),
  });
}

export function useReorderStoreImages(productId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) =>
      (await api.patch<StoreProduct>(`/store/products/${productId}/images/reorder`, { ids })).data,
    onSuccess: (product) => qc.setQueryData([...KEY, productId], product),
  });
}

/** Mueve el elemento `from` a la posición `to` y devuelve el arreglo nuevo. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const copia = [...items];
  const [movido] = copia.splice(from, 1);
  copia.splice(to, 0, movido);
  return copia;
}

/** Dimensiones reales de la imagen, para que la tienda reserve el espacio. */
function imageSize(file: File): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    img.src = url;
  });
}

/**
 * Fichas cuyo margen cayó por debajo del mínimo, para la alerta del Dashboard.
 * Las que no tienen costeo quedan fuera: sin costo no hay margen que vigilar.
 */
export function storeProductsBelowMargin(products: StoreProduct[] | undefined): StoreProduct[] {
  return (products ?? []).filter((p) => p.recost?.status.belowMin);
}
