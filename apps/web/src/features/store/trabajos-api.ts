import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StoreTrabajoCreateDto, StoreTrabajoUpdateDto } from '@calc3d/shared';
import { api } from '@/lib/api';
import { useStoreInvalidate } from './api';

/**
 * Trabajos entregados: la vitrina de lo que el negocio ya hizo. Cuelgan del prefijo
 * `['store']` como los banners. La foto va a R2 con el mismo flujo de dos pasos: como el
 * trabajo todavía no existe al subir, se devuelve la CLAVE y el trabajo se crea con ella.
 */

export interface StoreTrabajo {
  id: string;
  titulo: string;
  paraQuien: string | null;
  frase: string | null;
  imageKey: string;
  imageUrl: string;
  productId: string | null;
  /** El producto al que lleva «Quiero uno así». null = la tienda ofrece cotizar. */
  product: { id: string; slug: string; name: string; visible: boolean } | null;
  position: number;
  visible: boolean;
}

const KEY = ['store', 'trabajos'];

export function useStoreTrabajos() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<StoreTrabajo[]>('/store/trabajos')).data,
  });
}

export function useCreateStoreTrabajo() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async (dto: StoreTrabajoCreateDto) =>
      (await api.post<StoreTrabajo>('/store/trabajos', dto)).data,
    onSuccess: invalidate,
  });
}

/**
 * El id viaja en la llamada y no en el hook: la tarjeta apaga un trabajo y el formulario
 * edita otro con la MISMA mutación. El contrato pide el trabajo entero.
 */
export function useUpdateStoreTrabajo() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: async ({ id, dto }: { id: string; dto: StoreTrabajoUpdateDto }) =>
      (await api.patch<StoreTrabajo>(`/store/trabajos/${id}`, dto)).data,
    onSuccess: invalidate,
  });
}

export function useDeleteStoreTrabajo() {
  const invalidate = useStoreInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/store/trabajos/${id}`),
    onSuccess: invalidate,
  });
}

/** El backend fija la posición por el ÍNDICE: se manda la lista completa en el orden final. */
export function useReorderStoreTrabajos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) =>
      (await api.patch<StoreTrabajo[]>('/store/trabajos/reorder', { ids })).data,
    onSuccess: (trabajos) => qc.setQueryData(KEY, trabajos),
  });
}

/** Sube la foto en dos pasos (URL firmada + PUT directo al bucket) y devuelve la CLAVE. */
export async function uploadTrabajoImage(file: File): Promise<{ key: string }> {
  const { data: target } = await api.post<{
    key: string;
    url: string;
    headers: Record<string, string>;
  }>('/store/trabajos/image/upload-url', {
    contentType: file.type,
    contentLength: file.size,
  });

  // `fetch` a pelo: la URL firmada no lleva ni debe llevar la sesión de la API.
  const put = await fetch(target.url, { method: 'PUT', headers: target.headers, body: file });
  if (!put.ok) throw new Error('No se pudo subir la foto al almacenamiento');

  return { key: target.key };
}
