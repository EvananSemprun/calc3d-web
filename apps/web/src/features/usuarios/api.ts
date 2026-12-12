import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Rol, UserCreateDto, UserView } from '@calc3d/shared';
import { api } from '@/lib/api';

const CLAVE = ['users'];

export function useUsuarios() {
  return useQuery({
    queryKey: CLAVE,
    queryFn: async () => (await api.get<UserView[]>('/users')).data,
  });
}

function useCambio<T>(mutationFn: (dato: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }) });
}

export const useCrearUsuario = () => useCambio((dto: UserCreateDto) => api.post('/users', dto));
export const useCambiarRol = () =>
  useCambio(({ id, role }: { id: string; role: Rol }) => api.patch(`/users/${id}/role`, { role }));
export const useActivarUsuario = () =>
  useCambio(({ id, activo }: { id: string; activo: boolean }) =>
    api.post(`/users/${id}/${activo ? 'enable' : 'disable'}`),
  );
export const usePonerContrasena = () =>
  useCambio(({ id, password }: { id: string; password: string }) =>
    api.post(`/users/${id}/password`, { password }),
  );
