/**
 * EL ÍTEM «GENERADOR 3D» DEL MENÚ ESTÁ CABLEADO.
 *
 * `abrirGenerador` tiene sus propios tests, pero son de función: no dicen nada
 * sobre si el menú la llama. Borrar el `onClick` del botón dejaría esos tests
 * en verde y al dueño con un ítem que no hace nada.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ abrirGenerador: vi.fn() }));

vi.mock('@/features/generator/abrirGenerador', () => ({ abrirGenerador: mocks.abrirGenerador }));
vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'dueno@example.com', role: 'OWNER' }, logout: vi.fn() }),
}));
vi.mock('@/features/store/requests-api', () => ({ useStoreRequestsPending: () => ({ data: undefined }) }));

import { SidebarContent } from './AppLayout';

function montar(onNavigate?: () => void) {
  return render(
    <MemoryRouter initialEntries={['/production']}>
      <SidebarContent onNavigate={onNavigate} />
    </MemoryRouter>,
  );
}

const boton = () => screen.getByRole('button', { name: /Generador 3D/ });

describe('menú lateral: Generador 3D', () => {
  beforeEach(() => mocks.abrirGenerador.mockReset());

  it('está en el menú, junto a Producción', () => {
    montar();

    const produccion = screen.getByRole('link', { name: 'Producción' });

    expect(produccion.parentElement).toBe(boton().parentElement);
  });

  it('al hacer clic abre el generador', () => {
    montar();

    fireEvent.click(boton());

    expect(mocks.abrirGenerador).toHaveBeenCalledTimes(1);
  });

  it('es un botón, no un enlace: no navega dentro del panel', () => {
    montar();

    expect(screen.queryByRole('link', { name: /Generador 3D/ })).toBeNull();
    expect(boton().getAttribute('type')).toBe('button');
  });

  it('avisa a quien no ve el ícono que se abre en otra pestaña', () => {
    montar();

    expect(boton().getAttribute('aria-label')).toBe('Generador 3D (se abre en otra pestaña)');
  });

  it('en el teléfono, cierra el cajón del menú', () => {
    const cerrar = vi.fn();
    montar(cerrar);

    fireEvent.click(boton());

    expect(cerrar).toHaveBeenCalledTimes(1);
  });

  it('los demás ítems siguen siendo enlaces', () => {
    montar();

    expect(screen.getByRole('link', { name: 'Producción' }).getAttribute('href')).toBe('/production');
  });
});
