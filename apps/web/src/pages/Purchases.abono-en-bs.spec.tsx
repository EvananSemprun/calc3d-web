import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import type { PurchaseInvoice } from '@/features/purchases/api';

/**
 * COMPRAS: EL ABONO MUESTRA LOS BOLÍVARES QUE SE PAGARON, NO USD × TASA.
 *
 * C-0009: se pagaron Bs 14.116,32 a 1.432 = USD 9,86. Multiplicar 9,86 × 1.432
 * da 14.119,52: una cifra distinta de lo que salió de la billetera, que es la
 * que el dueño reconoce en su recibo.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { PurchasesPage } = await import('@/pages/Purchases');

const abono = (id: string, resto: Record<string, unknown>) => ({
  id,
  date: '2026-11-20T00:00:00.000Z',
  amount: 9.86,
  counterpartyId: null,
  counterparty: null,
  accountId: null,
  note: null,
  tomadoDeFacturaId: null,
  voidedAt: null,
  voidReason: null,
  createdAt: '2026-11-20T10:00:00.000Z',
  ...resto,
});

const FACTURA: PurchaseInvoice = {
  id: 'f9',
  code: 9,
  date: '2026-11-20T00:00:00.000Z',
  expectedAt: null,
  reference: 'FAC-0009',
  notes: null,
  supplier: { id: 's1', name: 'Mercado' },
  voidedAt: null,
  voidReason: null,
  createdAt: '2026-11-20T10:00:00.000Z',
  source: 'MANUAL',
  lines: [
    {
      id: 'l1',
      materialId: null,
      materialName: null,
      printerId: null,
      printerName: null,
      nombreNuevo: null,
      componentId: 'c1',
      componentName: 'Argolla llavero',
      nuevoTipo: null,
      nuevaMarca: null,
      nuevoTipoFilamento: null,
      nuevoColor: null,
      isRefill: null,
      quantity: 100,
      unitPrice: 0.0986,
      received: 100,
      porRecibir: 0,
      recepciones: [],
    },
  ],
  payments: [
    // Pagado en Bs: el dato verdadero es amountForeign.
    abono('p1', {
      rate: 1432,
      currencyCode: 'VES',
      currencyLabel: 'Binance / USDT',
      amountForeign: 14116.32,
    }),
    // Pagado en USD: no hay línea en Bs.
    abono('p2', {
      amount: 5,
      rate: null,
      currencyCode: null,
      currencyLabel: null,
      amountForeign: null,
    }),
    // Abono VIEJO: guardó la tasa pero no los Bs. No se inventan multiplicando.
    abono('p3', {
      amount: 3,
      rate: 1432,
      currencyCode: 'VES',
      currencyLabel: 'Binance / USDT',
      amountForeign: null,
    }),
  ] as PurchaseInvoice['payments'],
  total: 9.86,
  pagado: 17.86,
  saldo: 0,
  aFavor: 8,
  aFavorDisponible: 8,
  pedido: 100,
  recibido: 100,
  porRecibir: 0,
  status: { pago: 'PAGADA_DE_MAS', mercaderia: 'RECIBIDA' },
};

function montar() {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/purchase-invoices') return Promise.resolve({ data: [FACTURA] });
    if (url === '/counterparties' || url === '/clients') return Promise.resolve({ data: [] });
    if (url === '/materials' || url === '/printers') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: null });
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    // La factura está pagada de más: vive en la pestaña Pagadas.
    <MemoryRouter initialEntries={['/compras?vista=pagadas']}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConfirmProvider>
            <PurchasesPage />
          </ConfirmProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Compras: abonos con lo que se pagó en bolívares', () => {
  beforeEach(() => mocks.get.mockReset());

  it('el abono en Bs dice lo pagado y la tasa, junto al monto en USD', async () => {
    montar();
    const linea = await screen.findByText('Bs 14.116,32 a 1.432');
    expect(linea.closest('li')?.textContent).toContain('$9.86');
    // El nombre de la tasa es lo que la identifica: queda a la vista.
    expect(linea).toHaveAttribute('title', 'Binance / USDT');
  });

  it('⚠️ NUNCA recalcula USD × tasa (14.119,52)', async () => {
    montar();
    await screen.findByText('Bs 14.116,32 a 1.432');
    expect(screen.queryByText(/14\.119,52/)).not.toBeInTheDocument();
  });

  it('los abonos en USD o viejos (sin amountForeign) no llevan línea en Bs', async () => {
    montar();
    await screen.findByText('Bs 14.116,32 a 1.432');
    // Una sola línea en Bs para los tres abonos: la del que de verdad se pagó así.
    expect(screen.getAllByText(/^Bs /)).toHaveLength(1);
  });
});
