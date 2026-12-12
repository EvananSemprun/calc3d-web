/**
 * EL PANEL MUESTRA SEGÚN EL ROL. Es comodidad, no seguridad: quien decide es la
 * API. Pero un botón que siempre termina en 403 es un botón roto.
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Rol } from '@calc3d/shared';

vi.mock('@/features/store/requests-api', () => ({ useStoreRequestsPending: () => ({ data: undefined }) }));
const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({
  api: { get, post: vi.fn() },
  getToken: () => 'token',
  getRefreshToken: () => null,
  setTokens: vi.fn(),
  clearTokens: vi.fn(),
}));

import { InsigniaSoloLectura, SidebarContent } from '@/components/AppLayout';
import { Button } from '@/components/ui';
import { comoRol } from '@/test/rol';
import { SiPuede } from './permisos';

const menu = () =>
  render(
    <MemoryRouter initialEntries={['/production']}>
      <SidebarContent />
    </MemoryRouter>,
  );

describe('lo que se ve según el rol', () => {
  it.each<[Rol, boolean]>([
    ['READER', false],
    ['OPERATOR', true],
    ['OWNER', true],
  ])('%s: crear encargos visible = %s', (rol, visible) => {
    comoRol(rol);
    render(
      <>
        <SiPuede accion="orders.create">
          <button>por bloque</button>
        </SiPuede>
        <Button accion="orders.create">por botón</Button>
      </>,
    );
    expect(screen.queryByText('por bloque') !== null).toBe(visible);
    expect(screen.queryByText('por botón') !== null).toBe(visible);
  });

  it('SiPuede puede decir otra cosa en su lugar', () => {
    comoRol('READER');
    render(<SiPuede accion="orders.create" sino="Pídeselo al Dueño">crear</SiPuede>);
    expect(screen.getByText('Pídeselo al Dueño')).toBeInTheDocument();
  });

  it('«Solo lectura» es del Lector', () => {
    comoRol('OPERATOR');
    const { unmount } = render(<InsigniaSoloLectura />);
    expect(screen.queryByText('Solo lectura')).toBeNull();
    unmount();
    comoRol('READER');
    render(<InsigniaSoloLectura />);
    expect(screen.getByText('Solo lectura')).toBeInTheDocument();
  });

  it('el menú dice el rol, y el Lector no tiene el generador', () => {
    comoRol('READER');
    menu();
    expect(screen.getByText(/· Lector/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generador 3D/ })).toBeNull();
  });

  it('el Operador sí tiene el generador', () => {
    comoRol('OPERATOR');
    menu();
    expect(screen.getByText(/· Operador/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generador 3D/ })).toBeInTheDocument();
  });
});

describe('el rol que llega de la API', () => {
  it.each([
    ['OPERATOR', 'OPERATOR'],
    // Un rol que este panel todavía no conoce: lo menos posible.
    ['SUPERVISOR', 'READER'],
    [undefined, 'READER'],
  ])('%s se lee como %s', async (llega, queda) => {
    const { AuthProvider, useAuth } = await vi.importActual<typeof import('./AuthContext')>('./AuthContext');
    get.mockResolvedValue({ data: { userId: 'u', email: 'a@x.com', name: 'A', organizationId: 'o', role: llega } });
    const Rol = () => <p>rol: {useAuth().user?.role ?? 'nadie'}</p>;
    render(
      <AuthProvider>
        <Rol />
      </AuthProvider>,
    );
    expect(await screen.findByText(`rol: ${queda}`)).toBeInTheDocument();
  });
});
