import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';
import type { PurchaseInvoice } from '@/features/purchases/api';

/**
 * LAS PESTAÑAS DE COMPRAS (2026-11-28): Por pagar · Pagadas · Anuladas.
 *
 * Prueba el CABLEADO de la pantalla: que abra en Por pagar, que cambiar de
 * pestaña filtre de verdad las tarjetas, los conteos, el aviso «sin llegar» y
 * que la pestaña viaje en la URL. La clasificación en sí la prueba
 * `features/purchases/pestanas.spec.ts`; borrar una línea del JSX no la tumba.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { PurchasesPage } = await import('@/pages/Purchases');

const BASE: PurchaseInvoice = {
  id: 'f',
  code: 1,
  date: '2026-11-05T00:00:00.000Z',
  expectedAt: null,
  reference: null,
  notes: null,
  supplier: { id: 's1', name: 'StratoFill' },
  voidedAt: null,
  voidReason: null,
  createdAt: '2026-11-05T10:00:00.000Z',
  source: 'MANUAL',
  lines: [],
  payments: [],
  total: 50,
  pagado: 0,
  saldo: 50,
  aFavor: 0,
  aFavorDisponible: 0,
  pedido: 2,
  recibido: 2,
  porRecibir: 0,
  status: { pago: 'SIN_PAGAR', mercaderia: 'RECIBIDA' },
};

const factura = (id: string, code: number, over: Partial<PurchaseInvoice>): PurchaseInvoice => ({
  ...BASE,
  id,
  code,
  reference: `REF-${id}`,
  ...over,
});

/** El servidor manda la pagada completa ANTES que la que falta llegar: la pantalla las reordena. */
const FACTURAS: PurchaseInvoice[] = [
  factura('sin-abonar', 1, {}),
  factura('abonada', 2, { pagado: 30, saldo: 20, status: { pago: 'PARCIAL', mercaderia: 'RECIBIDA' } }),
  factura('pagada-completa', 3, {
    pagado: 50,
    saldo: 0,
    status: { pago: 'PAGADA', mercaderia: 'RECIBIDA' },
  }),
  factura('pagada-sin-llegar', 4, {
    pagado: 50,
    saldo: 0,
    recibido: 0,
    porRecibir: 2,
    status: { pago: 'PAGADA', mercaderia: 'SIN_RECIBIR' },
  }),
  factura('anulada', 5, { voidedAt: '2026-11-10T00:00:00.000Z', voidReason: 'error' }),
];

function DondeEstoy() {
  const { pathname, search } = useLocation();
  return <output data-testid="url">{pathname + search}</output>;
}

function montar(url = '/compras', facturas = FACTURAS) {
  mocks.get.mockImplementation((u: string) => {
    if (u === '/purchase-invoices') return Promise.resolve({ data: facturas });
    if (u === '/cash-accounts' || u === '/counterparties' || u === '/clients')
      return Promise.resolve({ data: [] });
    return Promise.resolve({ data: null });
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <Routes>
            <Route
              path="/compras"
              element={
                <>
                  <PurchasesPage />
                  <DondeEstoy />
                </>
              }
            />
          </Routes>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const pestana = (nombre: RegExp) => screen.getByRole('tab', { name: nombre });
/** Las referencias de las tarjetas visibles, en orden. */
const visibles = () =>
  within(screen.getByRole('tabpanel'))
    .queryAllByText(/N\.º del proveedor: REF-/)
    .map((n) => n.textContent?.match(/REF-([\w-]+)/)?.[1]);

describe('Compras: pestañas por pagar, pagadas y anuladas', () => {
  beforeEach(() => mocks.get.mockReset());

  it('abre en Por pagar y solo muestra las que tienen saldo', async () => {
    montar();
    await screen.findByText(/REF-sin-abonar/);
    expect(pestana(/Por pagar/)).toHaveAttribute('aria-selected', 'true');
    expect(pestana(/Pagadas/)).toHaveAttribute('aria-selected', 'false');
    expect(visibles()).toEqual(['sin-abonar', 'abonada']);
  });

  it('cada pestaña lleva su conteo y Pagadas avisa cuántas faltan por llegar', async () => {
    montar();
    await screen.findByText(/REF-sin-abonar/);
    expect(pestana(/Por pagar/)).toHaveTextContent(/Por pagar\s*2/);
    expect(pestana(/Pagadas/)).toHaveTextContent(/Pagadas\s*2\s*·\s*1 sin llegar/);
    expect(pestana(/Anuladas/)).toHaveTextContent(/Anuladas\s*1/);
  });

  it('sin facturas pagadas pendientes de llegar, Pagadas no avisa nada', async () => {
    montar('/compras', [FACTURAS[2]]);
    await screen.findByRole('tab', { name: /Pagadas/ });
    expect(pestana(/Pagadas/)).not.toHaveTextContent(/sin llegar/);
  });

  it('cambiar de pestaña filtra y pone las pagadas sin llegar primero', async () => {
    montar();
    await screen.findByText(/REF-sin-abonar/);

    fireEvent.click(pestana(/Pagadas/));
    expect(pestana(/Pagadas/)).toHaveAttribute('aria-selected', 'true');
    expect(visibles()).toEqual(['pagada-sin-llegar', 'pagada-completa']);

    fireEvent.click(pestana(/Anuladas/));
    expect(visibles()).toEqual(['anulada']);
  });

  it('la pestaña elegida se refleja en la URL, y la URL abre esa pestaña', async () => {
    montar();
    await screen.findByText(/REF-sin-abonar/);
    expect(screen.getByTestId('url')).toHaveTextContent('/compras');

    fireEvent.click(pestana(/Anuladas/));
    expect(screen.getByTestId('url')).toHaveTextContent('/compras?vista=anuladas');

    fireEvent.click(pestana(/Por pagar/));
    expect(screen.getByTestId('url').textContent).toBe('/compras');
  });

  it('entrar con ?vista=pagadas abre Pagadas', async () => {
    montar('/compras?vista=pagadas');
    await screen.findByText(/REF-pagada-sin-llegar/);
    expect(pestana(/Pagadas/)).toHaveAttribute('aria-selected', 'true');
    expect(visibles()).toEqual(['pagada-sin-llegar', 'pagada-completa']);
  });

  it('con el teclado: las flechas mueven el foco y eligen la pestaña', async () => {
    montar();
    await screen.findByText(/REF-sin-abonar/);
    const porPagar = pestana(/Por pagar/);
    expect(porPagar).toHaveAttribute('tabindex', '0');
    expect(pestana(/Pagadas/)).toHaveAttribute('tabindex', '-1');

    porPagar.focus();
    fireEvent.keyDown(porPagar, { key: 'ArrowRight' });
    expect(pestana(/Pagadas/)).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(pestana(/Pagadas/));

    fireEvent.keyDown(pestana(/Pagadas/), { key: 'End' });
    expect(pestana(/Anuladas/)).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(pestana(/Anuladas/), { key: 'ArrowRight' });
    expect(pestana(/Por pagar/)).toHaveAttribute('aria-selected', 'true');
  });

  it('cada pestaña vacía tiene su propio texto', async () => {
    montar('/compras', [FACTURAS[2]]);
    await screen.findByText('No tienes facturas por pagar.');
    fireEvent.click(pestana(/Anuladas/));
    expect(screen.getByText('No tienes facturas anuladas.')).toBeInTheDocument();
  });

  it('Pagadas vacía también dice lo suyo', async () => {
    montar('/compras?vista=pagadas', [FACTURAS[0]]);
    expect(await screen.findByText('No tienes facturas pagadas.')).toBeInTheDocument();
  });

  it('sin ninguna factura, se ve el estado vacío general y no las pestañas', async () => {
    montar('/compras', []);
    await screen.findByText('Sin facturas de compra');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });
});
