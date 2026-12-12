/** USUARIOS: quién entra al panel. La seguridad la pone la API; aquí, que la pantalla mande lo que dice. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserCreateSchema, type UserView } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch },
  apiErrorMessage: () => 'falló',
}));

const { UsuariosSection } = await import('./UsuariosSection');
const { generarContrasena } = await import('./generar-contrasena');

const usuario = (over: Partial<UserView>): UserView => ({
  id: 'u2', name: 'Ana', email: 'ana@ejemplo.com', role: 'OPERATOR', status: 'ACTIVE', lastSeenAt: null,
  createdAt: '2026-12-01T10:00:00.000Z', esTuCuenta: false, ...over,
});
const YO = usuario({ id: 'u1', name: 'Dueño de prueba', email: 'yo@ejemplo.com', role: 'OWNER', esTuCuenta: true, lastSeenAt: '2026-12-10T15:00:00.000Z' });

let lista: UserView[];
async function montar() {
  mocks.get.mockImplementation(async () => ({ data: lista }));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider><ConfirmProvider><UsuariosSection /></ConfirmProvider></TooltipProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('yo@ejemplo.com');
}
const fila = (correo: string) => screen.getByText(correo).closest('li') as HTMLElement;
const elegir = (nombre: string | RegExp, opcion: RegExp) => {
  fireEvent.click(screen.getByRole('combobox', { name: nombre }));
  fireEvent.click(screen.getByRole('option', { name: opcion }));
};

beforeEach(() => {
  lista = [YO, usuario({})];
  mocks.get.mockReset();
  mocks.post.mockReset().mockResolvedValue({ data: {} });
  mocks.patch.mockReset().mockResolvedValue({ data: {} });
});

describe('Usuarios', () => {
  it('dice rol, estado y último acceso; sin acceso, «nunca»', async () => {
    lista.push(usuario({ id: 'u3', email: 'luis@ejemplo.com', status: 'DISABLED', role: 'READER' }));
    await montar();
    expect(fila('ana@ejemplo.com')).toHaveTextContent(/Operador/);
    expect(fila('ana@ejemplo.com')).toHaveTextContent(/Último acceso: nunca/);
    expect(fila('yo@ejemplo.com')).toHaveTextContent(/Último acceso: 10\/12\/26/);
    expect(fila('luis@ejemplo.com')).toHaveTextContent(/Desactivado/);
  });

  it('mi propia fila no tiene acciones', async () => {
    await montar();
    expect(within(fila('yo@ejemplo.com')).queryAllByRole('button')).toEqual([]);
    expect(within(fila('yo@ejemplo.com')).queryAllByRole('combobox')).toEqual([]);
    expect(within(fila('ana@ejemplo.com')).getByRole('button', { name: /Desactivar/ })).toBeEnabled();
  });

  it('crear manda el rol elegido, con una contraseña generada, y refresca la lista', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Luis' } });
    fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: 'luis@ejemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generar' }));
    elegir(/^Rol/, /Operador/);
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    const [ruta, cuerpo] = mocks.post.mock.calls[0];
    expect(ruta).toBe('/users');
    expect(cuerpo).toMatchObject({ name: 'Luis', email: 'luis@ejemplo.com', role: 'OPERATOR' });
    expect(cuerpo.password).toHaveLength(12);
    expect(UserCreateSchema.safeParse(cuerpo).success).toBe(true);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
  });

  it('el rol por defecto es el que menos puede', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    expect(screen.getByRole('combobox', { name: /^Rol/ })).toHaveTextContent('Lector');
  });

  it('cambiar el rol pide confirmar y manda solo el rol', async () => {
    await montar();
    elegir('Rol de Ana', /Lector/);
    expect(mocks.patch).not.toHaveBeenCalled();
    expect(await screen.findByText(/tiene que recargarlo para ver el cambio/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/users/u2/role', { role: 'READER' }));
  });

  it('desactivar avisa que cierra sus sesiones al instante, y recién al confirmar lo hace', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar a Ana' }));
    expect(await screen.findByText(/cierra sus sesiones al instante/)).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/users/u2/disable'));
  });

  it('un desactivado se reactiva', async () => {
    lista = [YO, usuario({ status: 'DISABLED' })];
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Reactivar a Ana' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/users/u2/enable'));
  });

  it('ponerle una contraseña nueva', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Contraseña nueva para Ana' }));
    fireEvent.change(screen.getByRole('textbox', { name: /^Contraseña/ }), { target: { value: 'clave-de-prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/users/u2/password', { password: 'clave-de-prueba' }),
    );
  });
});

describe('generarContrasena', () => {
  it('12 caracteres, sin los que se confunden al dictarla, y distinta cada vez', () => {
    const varias = Array.from({ length: 200 }, () => generarContrasena());
    expect(varias.every((c) => /^[A-HJ-NP-Za-km-z2-9]{12}$/.test(c))).toBe(true);
    expect(new Set(varias).size).toBe(200);
  });
});
