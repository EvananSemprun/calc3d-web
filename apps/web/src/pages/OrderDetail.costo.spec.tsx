import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

/**
 * DETALLE DEL ENCARGO: costo, ganancia y WhatsApp — spec «encargos desde productos» §6.5.
 *
 * Caso #60: 25 Letra B + 25 Ficha de póker a $1,45 (tramo de 50), costo $0,36 por unidad.
 * Lo que se mide es el CABLEADO de la pantalla; las cuentas viven en `shared`.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { OrderDetailPage } = await import('@/pages/OrderDetail');

const opcion = (id: string, value: string, priceDeltaUsd: string, leadTimeDays: number | null) => ({
  id, value, priceDeltaUsd, leadTimeDays, swatchHex: null, images: [],
});

function llaveros() {
  return {
    id: 'llav', slug: 'llaveros', name: 'Llaveros personalizados', kind: 'PHYSICAL',
    summary: null, description: null, priceUsd: '2.5000', compareAtUsd: null,
    leadTimeDays: 3, minQty: 1, material: null, badge: null, custom: true, specs: [],
    priceTiers: [
      { minQty: 5, unitPriceUsd: 2.1 },
      { minQty: 10, unitPriceUsd: 1.9 },
      { minQty: 20, unitPriceUsd: 1.7 },
      { minQty: 50, unitPriceUsd: 1.45 },
      { minQty: 100, unitPriceUsd: 1.3 },
    ],
    visible: true, position: 0, categoryId: null, category: null,
    productId: null, quoteId: null, costAtPublish: '0.36', images: [],
    optionGroups: [
      {
        id: 'g1', name: 'Modelo', required: true, drivesPhoto: false,
        options: [opcion('o1', 'Letra B', '0', null), opcion('o2', 'Ficha de póker', '0', null)],
      },
      {
        id: 'g2', name: 'Tamaño', required: false, drivesPhoto: false,
        options: [opcion('o3', 'Grande', '0.5', 5)],
      },
    ],
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
    recost: {
      price: 2.5, costAtPublish: 0.36, costNow: 0.36,
      status: { markupNow: 4, markupAtSave: 4, costDelta: 0, belowMin: false },
      unmatched: [],
    },
  };
}

const lineaDe = (valor: string, extra: Record<string, unknown> = {}) => ({
  description: 'Llaveros personalizados',
  quantity: 25,
  unit: 'u',
  unitPrice: 1.45,
  productId: 'llav',
  options: [{ grupo: 'Modelo', valor }],
  customNote: null,
  priceMode: 'SUGERIDO',
  unitCost: 0.36,
  ...extra,
});

const LINEAS_60 = [lineaDe('Letra B'), lineaDe('Ficha de póker')];

function encargo(lines: unknown[]) {
  return {
    id: 'o60', code: 60, status: 'CONFIRMED', deliveryDate: null, notes: null,
    originChannel: null, campaignId: null, printerId: null, reprints: null,
    currencyLabel: null, exchangeRates: null, settledAt: null,
    client: { id: 'c1', name: 'Victoria', phone: '04141234567' },
    lines, payments: [], total: 72.5, paid: 0, balance: 72.5,
  };
}

const TASAS = [
  { label: 'BCV Dólar', currencyCode: 'VES', rate: 900 },
  { label: 'Binance / USDT', currencyCode: 'VES', rate: 1026 },
];

function montar({
  lines = LINEAS_60 as unknown[],
  productos = Promise.resolve({ data: [llaveros()] }) as Promise<unknown>,
  rates = [] as unknown[],
}: { lines?: unknown[]; productos?: Promise<unknown>; rates?: unknown[] } = {}) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/orders/o60') return Promise.resolve({ data: encargo(lines) });
    if (url === '/store/products') return productos;
    if (url === '/settings')
      return Promise.resolve({
        data: {
          currency: 'USD',
          locale: 'es-VE',
          productAlertMinMarginPct: 0.15,
          defaultRateLabel: 'BCV Dólar',
          protectionRateLabel: 'Binance / USDT',
        },
      });
    if (url === '/exchange-rates') return Promise.resolve({ data: { rates } });
    if (url === '/campaigns') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: null });
  });
  mocks.patch.mockResolvedValue({ data: {} });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/orders/o60']}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/orders/:id" element={<OrderDetailPage />} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const bloqueDeCosto = () => screen.findByRole('region', { name: 'Costo y ganancia' });

describe('Detalle del encargo: costo y ganancia (caso #60)', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.patch.mockReset();
  });

  it('50 llaveros a 1,45 con costo 0,36: costo $18,00, ganancia y margen «a la tasa de hoy»', async () => {
    montar({ rates: TASAS });
    const bloque = await bloqueDeCosto();
    expect(within(bloque).getByText(/18,00/)).toBeInTheDocument();
    // 72,50 × 900 ÷ 1026 = 63,60 USDT; ganancia 63,60 − 18 = 45,60.
    await waitFor(() => expect(within(bloque).getByText(/45,60/)).toBeInTheDocument());
    expect(within(bloque).getByText(/63,60/)).toBeInTheDocument();
    expect(within(bloque).getAllByText(/a la tasa de hoy/).length).toBeGreaterThan(0);
    expect(within(bloque).queryByText(/nominal/)).not.toBeInTheDocument();
  });

  it('sin tasas el margen dice «nominal» y no «a la tasa de hoy»', async () => {
    montar();
    const bloque = await bloqueDeCosto();
    expect(within(bloque).getByText(/18,00/)).toBeInTheDocument();
    expect(within(bloque).getByText(/54,50/)).toBeInTheDocument();
    expect(within(bloque).getAllByText(/nominal/).length).toBeGreaterThan(0);
    expect(within(bloque).queryByText(/a la tasa de hoy/)).not.toBeInTheDocument();
  });

  it('una línea de producto sin costo avisa «1 línea sin costeo, no cuenta»', async () => {
    montar({ lines: [lineaDe('Letra B'), lineaDe('Ficha de póker', { unitCost: null })] });
    const bloque = await bloqueDeCosto();
    expect(within(bloque).getByText(/1 línea sin costeo, no cuenta/)).toBeInTheDocument();
    expect(within(bloque).getByText(/9,00/)).toBeInTheDocument();
  });

  it('una ganancia NEGATIVA se pinta en rojo (la pérdida es lo que hay que ver)', async () => {
    montar({ lines: [lineaDe('Letra B', { unitCost: 3 })] });
    const bloque = await bloqueDeCosto();
    const tarjeta = within(bloque).getByText('Ganancia').closest('div[class*="border"]') as HTMLElement;
    expect(tarjeta.className).toMatch(/destructive/);
  });

  it('si ninguna línea tiene costo, el bloque no se dibuja', async () => {
    montar({
      lines: [lineaDe('Letra B', { unitCost: null }), { description: 'Caja', quantity: 1, unit: 'u', unitPrice: 3 }],
    });
    await screen.findByText(/Encargo #60/);
    expect(screen.queryByRole('region', { name: 'Costo y ganancia' })).not.toBeInTheDocument();
  });
});

describe('Detalle del encargo: artículos y WhatsApp (caso #60)', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.patch.mockReset();
  });

  it('la tabla de artículos muestra la descripción completa con las opciones', async () => {
    montar();
    const tabla = await screen.findByRole('table');
    expect(within(tabla).getByText('Llaveros personalizados · Letra B')).toBeInTheDocument();
    expect(within(tabla).getByText('Llaveros personalizados · Ficha de póker')).toBeInTheDocument();
  });

  it('el WhatsApp lleva el detalle de cada línea, el tramo con la cantidad total y el total $72,50', async () => {
    const abrir = vi.spyOn(window, 'open').mockImplementation(() => null);
    montar();
    await bloqueDeCosto();
    // El tramo sale de las fichas: se espera a que hayan cargado.
    await screen.findByText(/Letra B/);
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    const texto = decodeURIComponent(String(abrir.mock.calls[0][0]).split('text=')[1]);
    expect(texto).toContain('Llaveros personalizados · Letra B');
    // El formato del dinero es el de la app (aquí «USD 1,45»); lo que se fija es el renglón.
    expect(texto).toMatch(
      /Llaveros personalizados: 50 u a .*1,45 c\/u \(precio al mayor desde 50\) — ahorras .*1,05 c\/u/,
    );
    expect(texto).toMatch(/Total: .*72,50/);
    abrir.mockRestore();
  });
});

describe('Editar artículos antes de que carguen las fichas', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.patch.mockReset();
  });

  it('con las fichas sin cargar, la línea de producto no se edita y Guardar queda apagado con «Cargando productos…»', async () => {
    let soltar: (v: unknown) => void = () => {};
    montar({ productos: new Promise((r) => { soltar = r; }) });
    fireEvent.click(await screen.findByRole('button', { name: /Editar/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Editar artículos' });
    expect(within(dialogo).getByText('Cargando productos…')).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(screen.getByLabelText('Cantidad del artículo 1')).toBeDisabled();
    soltar({ data: [llaveros()] });
    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Guardar' })).toBeEnabled());
    expect(screen.getByLabelText('Cantidad del artículo 1')).toBeEnabled();
    expect(within(dialogo).queryByText('Cargando productos…')).not.toBeInTheDocument();
  });

  it('si la consulta de fichas FALLA no queda «Cargando…» para siempre: lo dice y las líneas sueltas siguen editables', async () => {
    montar({
      lines: [lineaDe('Letra B'), { description: 'Caja', quantity: 1, unit: 'u', unitPrice: 3 }],
      productos: Promise.reject(new Error('caída')),
    });
    fireEvent.click(await screen.findByRole('button', { name: /Editar/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Editar artículos' });
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(/No se pudieron cargar los productos/);
    expect(within(dialogo).queryByText('Cargando productos…')).not.toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(screen.getByLabelText('Cantidad del artículo 1')).toBeDisabled();
    expect(screen.getByLabelText('Cantidad del artículo 2')).toBeEnabled();
  });

  it('un encargo de líneas sueltas se guarda aunque las fichas no hayan cargado', async () => {
    montar({
      lines: [{ description: 'Caja', quantity: 1, unit: 'u', unitPrice: 3 }],
      productos: new Promise(() => {}),
    });
    fireEvent.click(await screen.findByRole('button', { name: /Editar/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Editar artículos' });
    expect(within(dialogo).queryByText('Cargando productos…')).not.toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Guardar' })).toBeEnabled();
    expect(screen.getByLabelText('Cantidad del artículo 1')).toBeEnabled();
  });
});
