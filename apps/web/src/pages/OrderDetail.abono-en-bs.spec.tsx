import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';

/**
 * ENCARGOS: EL ABONO MUESTRA LOS BOLÍVARES QUE EL CLIENTE PAGÓ, NO USD × TASA.
 *
 * Antes la pantalla mostraba `≈ moneyAtRate(amount, rate)`: con USD 9,86 y tasa
 * 1.432 daba Bs 14.119,52 aunque el cliente entregó Bs 14.116,32.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { OrderDetailPage } = await import('@/pages/OrderDetail');

const abono = (id: string, resto: Record<string, unknown>) => ({
  id,
  date: '2026-11-20T00:00:00.000Z',
  amount: 9.86,
  note: null,
  ...resto,
});

const ENCARGO = {
  id: 'o1',
  code: 9,
  status: 'CONFIRMED',
  deliveryDate: null,
  notes: null,
  originChannel: null,
  campaignId: null,
  printerId: null,
  reprints: null,
  currencyLabel: null,
  exchangeRates: null,
  settledAt: null,
  client: { id: 'c1', name: 'Cliente', phone: null },
  lines: [{ description: 'Llaveros', quantity: 100, unit: 'u', unitPrice: 1 }],
  payments: [
    // Los Decimal de Prisma llegan como TEXTO.
    abono('p1', {
      rate: '1432',
      currencyCode: 'VES',
      currencyLabel: 'Binance / USDT',
      amountForeign: '14116.32',
    }),
    abono('p2', {
      amount: 5,
      rate: null,
      currencyCode: null,
      currencyLabel: null,
      amountForeign: null,
    }),
    // Abono viejo: tasa congelada pero sin los Bs que se entregaron.
    abono('p3', {
      amount: 3,
      rate: '1432',
      currencyCode: 'VES',
      currencyLabel: 'Binance / USDT',
      amountForeign: null,
    }),
  ],
  total: 100,
  paid: 17.86,
  balance: 82.14,
};

function montar() {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/orders/o1') return Promise.resolve({ data: ENCARGO });
    if (url === '/campaigns') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: null });
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={['/orders/o1']}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <Routes>
            <Route path="/orders/:id" element={<OrderDetailPage />} />
          </Routes>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Encargos: abonos con lo que se pagó en bolívares', () => {
  beforeEach(() => mocks.get.mockReset());

  it('el abono en Bs dice lo pagado y la tasa, junto al monto en USD', async () => {
    montar();
    const linea = await screen.findByText('Bs 14.116,32 a 1.432');
    expect(linea.closest('div')?.textContent).toContain('$9.86');
    expect(linea).toHaveAttribute('title', 'Binance / USDT');
  });

  it('⚠️ NUNCA recalcula USD × tasa: ni 14.119,52 ni el viejo «≈»', async () => {
    montar();
    await screen.findByText('Bs 14.116,32 a 1.432');
    expect(screen.queryByText(/14\.119,52/)).not.toBeInTheDocument();
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });

  it('los abonos en USD o viejos (sin amountForeign) no llevan línea en Bs', async () => {
    montar();
    await screen.findByText('Bs 14.116,32 a 1.432');
    expect(screen.getAllByText(/^Bs /)).toHaveLength(1);
  });
});
