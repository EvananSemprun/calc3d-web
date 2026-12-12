import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiTokenCrearDto, ApiTokenCreated, ApiTokenView } from '@calc3d/shared';
import { api } from '@/lib/api';

const CLAVE = ['api-tokens'];

export function useAccesos() {
  return useQuery({
    queryKey: CLAVE,
    queryFn: async () => (await api.get<ApiTokenView[]>('/api-tokens')).data,
  });
}

export function useCrearAcceso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: ApiTokenCrearDto) =>
      (await api.post<ApiTokenCreated>('/api-tokens', dto)).data,
    // El token completo no se queda en la memoria de React Query al cerrar el diálogo.
    gcTime: 0,
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}

export function useRevocarAcceso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api-tokens/${id}/revoke`),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}
