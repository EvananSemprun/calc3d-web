/**
 * LA FICHA DE CONTACTO CON LO QUE LA API MANDA DE VERDAD.
 *
 * `GET /clients/:id` devuelve `history: { orders, sales }`. La página leía además
 * `history.quotes`, que la API dejó de mandar al eliminarse los presupuestos, y se
 * caía al dibujar. El tipo del panel decía que el campo estaba, así que no avisó.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({
  api: { get, patch: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
  getToken: () => null,
}));

const { ORDER_STATUS } = await import('@/features/orders/api');
const { ContactDetailPage } = await import('@/pages/ContactDetail');

const DIA = '2026-12-01T00:00:00.000Z';
const CONTACTO = {
  id: 'c1', name: 'Ana Prueba', type: 'CLIENT', contact: null, phone: null, rif: null, address: null,
  municipality: null, city: null, notes: null, lat: null, lng: null, createdAt: DIA,
};
const HISTORIAL = {
  orders: [
    { id: 'o1', code: 41, status: 'DELIVERED', createdAt: DIA, total: 20, paid: 20, balance: 0 },
    { id: 'o2', code: 42, status: 'CONFIRMED', createdAt: DIA, total: 30, paid: 10, balance: 20 },
  ],
  sales: [{ id: 's1', date: DIA, amount: '5', kind: 'COUNTER' }],
};

function abrir(history: typeof HISTORIAL) {
  get.mockImplementation(async (url: string) => {
    if (url === '/clients/c1') return { data: { ...CONTACTO, history } };
    return { data: url === '/settings' ? {} : [] };
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={['/contacts/c1']}>
            <Routes>
              <Route path="/contacts/:id" element={<ContactDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe('Ficha de contacto', () => {
  beforeEach(() => get.mockReset());

  it('muestra los datos y el historial de encargos', async () => {
    abrir(HISTORIAL);
    expect(await screen.findByRole('heading', { name: 'Ana Prueba' })).toBeInTheDocument();
    expect(screen.getByText('#41')).toBeInTheDocument();
    expect(screen.getByText('#42')).toBeInTheDocument();
    expect(screen.getByText(ORDER_STATUS.DELIVERED.label)).toBeInTheDocument();
    expect(screen.queryByText('DELIVERED')).toBeNull();
    expect(screen.queryByText('Presupuestos')).toBeNull();
  });

  it('un contacto sin historial también abre', async () => {
    abrir({ orders: [], sales: [] });
    expect(await screen.findByRole('heading', { name: 'Ana Prueba' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
