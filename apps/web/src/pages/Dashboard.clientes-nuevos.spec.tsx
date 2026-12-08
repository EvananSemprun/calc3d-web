import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';
import { currentMonthKey } from '@/lib/today';

/**
 * CLIENTES NUEVOS DEL MES: el número de la tarjeta de metas se toca y abre la
 * lista (2026-12-08, shared 0.114.0).
 *
 * El conteo y la lista los arma el SERVIDOR con la misma función
 * (`llegadaDeCliente`): acá solo se prueba el CABLEADO — que el número sea un
 * botón, que la lista se pida recién al abrir (y del mes en curso) y que diga
 * nombre, encargo con el que llegó y el día.
 *
 * Se mockea `@/lib/api` y nada más.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { DashboardPage } = await import('@/pages/Dashboard');

const MES = currentMonthKey();

const META = {
  id: 'g1',
  month: MES,
  salesTarget: 300,
  ordersTarget: 10,
  newClientsTarget: 8,
  notes: null,
  sales: 120,
  orders: 4,
  newClients: 2,
  salesProgress: 0.4,
  ordersProgress: 0.4,
  newClientsProgress: 0.25,
};

const NUEVOS = {
  month: MES,
  clients: [
    { clientId: 'c63', name: 'Adrian Oropeza', day: `${MES}-02`, orderCode: 63 },
    { clientId: 'c70', name: 'Venta suelta', day: `${MES}-04`, orderCode: null },
  ],
};

function montar() {
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/goals') return { data: META };
    if (url === '/goals/new-clients') return { data: NUEVOS };
    // Con alguna venta: sin datos el Dashboard dibuja su estado vacío.
    if (url === '/sales') {
      return { data: [{ id: 's1', date: `${MES}-01`, amount: 50, kind: 'COUNTER', clientId: null }] };
    }
    if (['/expenses', '/orders/payments', '/loans', '/counterparties', '/orders'].includes(url)) {
      return { data: [] };
    }
    return { data: null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <DashboardPage />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const pidioLaLista = () => mocks.get.mock.calls.some(([url]) => url === '/goals/new-clients');

beforeEach(() => mocks.get.mockReset());

describe('Dashboard: la lista de clientes nuevos', () => {
  it('el número de clientes nuevos es un botón, y la lista no se pide hasta tocarlo', async () => {
    montar();

    await screen.findByRole('button', { name: /Ver los 2 clientes nuevos/ });
    expect(pidioLaLista()).toBe(false);
  });

  it('al tocarlo muestra nombre, encargo con el que llegó y el día', async () => {
    montar();

    fireEvent.click(await screen.findByRole('button', { name: /Ver los 2 clientes nuevos/ }));

    const dialogo = await screen.findByRole('dialog');
    const adrian = (await within(dialogo).findByText('Adrian Oropeza')).closest('li')!;
    expect(adrian.textContent).toMatch(/Encargo #63/);
    expect(adrian.textContent).toContain(`02/${MES.slice(5)}/${MES.slice(0, 4)}`);
    const suelta = within(dialogo).getByText('Venta suelta').closest('li')!;
    expect(suelta.textContent).toMatch(/Venta de mostrador/);
  });

  it('pide la lista DEL MES EN CURSO y dice cómo se cuenta', async () => {
    montar();

    fireEvent.click(await screen.findByRole('button', { name: /Ver los 2 clientes nuevos/ }));
    const dialogo = await screen.findByRole('dialog');

    const llamada = mocks.get.mock.calls.find(([url]) => url === '/goals/new-clients');
    expect(llamada?.[1]).toEqual({ params: { month: MES } });
    expect(dialogo.textContent).toMatch(/no el de la entrega/);
  });
});
