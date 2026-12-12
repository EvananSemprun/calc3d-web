import { useInfiniteQuery } from '@tanstack/react-query';
import type { ActividadPage, Rol } from '@calc3d/shared';
import { api } from '@/lib/api';

export interface FiltroDeActividad {
  role?: Rol;
  userId?: string;
  from?: string;
  to?: string;
}

export function useActividad(filtro: FiltroDeActividad) {
  return useInfiniteQuery({
    queryKey: ['activity', filtro],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const params = { ...filtro, ...(pageParam ? { cursor: pageParam } : {}) };
      return (await api.get<ActividadPage>('/activity', { params })).data;
    },
    getNextPageParam: (ultima) => ultima.nextCursor ?? undefined,
    // Se abre para ver lo último: nunca mostrar una lista vieja como si fuera la de ahora.
    staleTime: 0,
  });
}
