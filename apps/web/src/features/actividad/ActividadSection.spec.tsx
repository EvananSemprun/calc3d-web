/** ACTIVIDAD: quién hizo qué. Lo del Operador tiene que saltar a la vista. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ETIQUETA_ACCION, type ActividadView } from '@calc3d/shared';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ api: { get }, apiErrorMessage: () => 'falló' }));
const { PRESET_LABELS } = await import('@/features/finance/DateRange');
const { ActividadSection } = await import('./ActividadSection');

const fila = (over: Partial<ActividadView>): ActividadView => ({
  id: 'a1', createdAt: '2026-12-10T15:30:00.000Z', userId: 'u2', actorName: 'Ana', actorRole: 'OPERATOR',
  action: 'orders.create', entityType: 'order', entityId: 'o1', ...over,
});
const PRIMERA = [
  fila({}),
  fila({ id: 'a2', actorName: 'Evanan', actorRole: 'OWNER', action: 'rates.manage', entityType: null, entityId: null }),
  fila({ id: 'a3', action: 'store.product.update', entityType: 'storeProduct', entityId: 'p1' }),
  fila({ id: 'a4', action: 'clients.create', entityType: 'client', entityId: 'c1' }),
  fila({ id: 'a5', action: 'clients.delete', entityType: 'client', entityId: 'c2' }),
];

beforeEach(() => {
  get.mockReset().mockImplementation(async (url: string, cfg?: { params?: { cursor?: string } }) => {
    if (url === '/users') return { data: [{ id: 'u2', name: 'Ana' }] };
    if (cfg?.params?.cursor) {
      return { data: { items: [fila({ id: 'a9', action: 'sales.create', entityType: 'sale', entityId: 's1' })], nextCursor: null } };
    }
    return { data: { items: PRIMERA, nextCursor: 'a5' } };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter><QueryClientProvider client={qc}><ActividadSection /></QueryClientProvider></MemoryRouter>,
  );
});
const renglon = async (accion: keyof typeof ETIQUETA_ACCION) =>
  (await screen.findByText(ETIQUETA_ACCION[accion].hecho)).closest('li') as HTMLElement;

describe('Actividad', () => {
  it('dice quién, qué y cuándo, y resalta solo lo del Operador', async () => {
    const delOperador = await renglon('orders.create');
    const delDueno = await renglon('rates.manage');
    expect(delOperador).toHaveTextContent(/Ana/);
    expect(delOperador).toHaveTextContent(/Operador/);
    expect(delOperador).toHaveTextContent(/10\/12\/26/);
    expect(delOperador).toHaveAttribute('data-resaltado', 'true');
    expect(delDueno).not.toHaveAttribute('data-resaltado');
    expect(delOperador.className).not.toBe(delDueno.className);
  });

  it('enlaza al registro que tiene página; lo borrado y lo que no tiene, no', async () => {
    await renglon('orders.create');
    const enlaces = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(enlaces).toEqual(['/orders/o1', '/store/p1', '/contacts/c1']);
  });

  it('«Cargar más» suma la página siguiente y desaparece en la última', async () => {
    await renglon('orders.create');
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más' }));
    await renglon('sales.create');
    expect(screen.getByText(ETIQUETA_ACCION['orders.create'].hecho)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('filtra por rol y por usuario en el servidor', async () => {
    await renglon('orders.create');
    const elegir = (filtro: string, opcion: string) => {
      fireEvent.click(screen.getByRole('combobox', { name: filtro }));
      fireEvent.click(screen.getByRole('option', { name: opcion }));
    };
    elegir('Filtrar por rol', 'Operador');
    await waitFor(() => expect(get).toHaveBeenCalledWith('/activity', { params: { role: 'OPERATOR' } }));
    elegir('Filtrar por usuario', 'Ana');
    await waitFor(() => expect(get).toHaveBeenCalledWith('/activity', { params: { role: 'OPERATOR', userId: 'u2' } }));
  });

  it('filtra por un día en el servidor; por defecto no recorta', async () => {
    await renglon('orders.create');
    expect(get).toHaveBeenCalledWith('/activity', { params: {} });
    fireEvent.click(screen.getByRole('combobox', { name: 'Período' }));
    // Con 8 opciones el Select lleva buscador, y ahí se elige en `mouseDown`.
    fireEvent.mouseDown(screen.getByRole('option', { name: PRESET_LABELS.DAY }));
    fireEvent.change(await screen.findByLabelText('Día'), { target: { value: '2026-12-10' } });
    await waitFor(() =>
      expect(get).toHaveBeenCalledWith('/activity', { params: { from: '2026-12-10', to: '2026-12-10' } }),
    );
  });
});
