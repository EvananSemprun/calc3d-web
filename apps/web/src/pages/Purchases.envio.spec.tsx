import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAJE_ENVIO_CON_ALGO_RECIBIDO } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import type { InvoiceLine, PurchaseInvoice } from '@/features/purchases/api';

/**
 * ENVÍO / OTROS CARGOS (fase 3, tarea 6, 2026-11-28). Una factura de $10 con $2
 * de envío cuesta $12. Se carga en USD o en Bs con su tasa (el USD lo calcula el
 * servidor), y con algo ya recibido la puerta se apaga con el MISMO texto del
 * 409: el envío ya está repartido en lo que entró.
 */

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, put: mocks.put, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { PurchasesPage } = await import('@/pages/Purchases');

const base = {
  materialId: 'm1',
  materialName: 'PLA Negro',
  printerId: null,
  printerName: null,
  nombreNuevo: null,
  componentId: null,
  componentName: null,
  nuevoTipo: null,
  nuevaMarca: null,
  nuevoTipoFilamento: null,
  nuevoColor: null,
  isRefill: null,
  recepciones: [],
};

const lineaA = (over: Partial<InvoiceLine> = {}): InvoiceLine => ({
  ...base,
  id: 'lA',
  quantity: 2,
  unitPrice: 3,
  cargoPorUnidad: 0.6,
  received: 0,
  porRecibir: 2,
  ...over,
});

const factura = (over: Partial<PurchaseInvoice> = {}): PurchaseInvoice => ({
  id: 'f1',
  code: 20,
  date: '2026-11-28T00:00:00.000Z',
  expectedAt: null,
  reference: 'ENV-1',
  notes: null,
  supplier: null,
  voidedAt: null,
  voidReason: null,
  createdAt: '2026-11-28T10:00:00.000Z',
  source: 'MANUAL',
  extraCharges: 2,
  extraChargesForeign: null,
  extraChargesRate: null,
  extraChargesCurrencyCode: null,
  extraChargesCurrencyLabel: null,
  lines: [lineaA(), { ...lineaA(), id: 'lB', materialName: 'PLA Rojo', quantity: 1, unitPrice: 4, cargoPorUnidad: 0.8, porRecibir: 1 }],
  payments: [],
  total: 12,
  pagado: 0,
  saldo: 12,
  aFavor: 0,
  aFavorDisponible: 0,
  pedido: 3,
  recibido: 0,
  porRecibir: 3,
  status: { pago: 'SIN_PAGAR', mercaderia: 'SIN_RECIBIR' },
  ...over,
});

const TASAS = { rates: [{ label: 'Binance / USDT', currencyCode: 'VES', rate: 250 }] };

function montar(facturas: PurchaseInvoice[] = []) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/purchase-invoices') return Promise.resolve({ data: facturas });
    if (url === '/materials') return Promise.resolve({ data: [{ id: 'm1', name: 'PLA Negro' }] });
    if (url === '/exchange-rates') return Promise.resolve({ data: TASAS });
    if (url?.startsWith('/catalog-options')) return Promise.resolve({ data: [] });
    if (['/printers', '/components', '/counterparties', '/clients'].includes(url)) {
      return Promise.resolve({ data: [] });
    }
    return Promise.resolve({ data: null });
  });
  mocks.post.mockResolvedValue({ data: {} });
  mocks.put.mockResolvedValue({ data: {} });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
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

const elegir = (nombre: string | RegExp, opcion: string) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: nombre }), { key: 'Enter' });
  fireEvent.click(screen.getByText(opcion));
};
const escribir = (nombre: string, valor: string) =>
  fireEvent.change(screen.getByRole('spinbutton', { name: nombre }), { target: { value: valor } });

const cuerpo = () => {
  const llamada = mocks.post.mock.calls.find((c) => c[0] === '/purchase-invoices');
  if (!llamada) throw new Error('No se mandó la factura');
  return llamada[1] as Record<string, unknown>;
};

const nuevaDeDiez = async () => {
  montar();
  fireEvent.click(await screen.findByRole('button', { name: /Nueva factura|Cargar factura/i }));
  await screen.findByText('Qué pediste');
  elegir('Filamento', 'PLA Negro');
  escribir('Precio de lista por unidad (USD)', '10');
};

const totalEnPantalla = () => screen.getByText(/Total de la factura:/).textContent ?? '';

describe('Nueva factura: envío / otros cargos', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
  });

  it('$10 + $2 de envío: el total en vivo dice $12 y el envío viaja en USD', async () => {
    await nuevaDeDiez();
    escribir('Envío / otros cargos', '2');

    expect(totalEnPantalla()).toContain('$12.00');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    expect(cuerpo().extraCharges).toBe(2);
  });

  it('en Bs: viaja lo pagado y el NOMBRE de la tasa, no un USD', async () => {
    await nuevaDeDiez();
    await screen.findByRole('combobox', { name: 'Moneda del envío' });
    elegir('Moneda del envío', 'Binance / USDT (VES)');
    escribir('Envío / otros cargos', '500');

    // 500 ÷ 250 = 2, estimado con la tasa de hoy.
    expect(totalEnPantalla()).toContain('$12.00');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    expect(cuerpo()).toMatchObject({ extraChargesCurrencyLabel: 'Binance / USDT', extraChargesForeign: 500 });
    expect(cuerpo()).not.toHaveProperty('extraCharges');
  });

  /**
   * ⚠️ 500 Bs NO son 500 USD (revisión de la fase 3, 2026-11-28). Cambiar la
   * moneda dejaba el número quieto: escribías 500 en Bs, volvías a dólares y la
   * factura subía $500 sin que nadie lo tipeara.
   */
  it('⚠️ cambiar la moneda del envío VACÍA el monto: 500 Bs no pasan a ser $500', async () => {
    await nuevaDeDiez();
    await screen.findByRole('combobox', { name: 'Moneda del envío' });
    elegir('Moneda del envío', 'Binance / USDT (VES)');
    escribir('Envío / otros cargos', '500');
    elegir('Moneda del envío', 'Dólares (USD)');

    expect(screen.getByRole('spinbutton', { name: 'Envío / otros cargos' })).toHaveValue(null);
    expect(totalEnPantalla()).toContain('$10.00');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    expect(cuerpo().extraCharges ?? null).toBeNull();
    expect(cuerpo()).not.toHaveProperty('extraChargesForeign');
  });
});

describe('Compras: el envío en la tarjeta', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.put.mockReset();
  });

  const tarjeta = async () => {
    const ref = await screen.findByText(/ENV-1/);
    const li = ref.closest('li');
    if (!li) throw new Error('no se dibujó la tarjeta');
    return li;
  };

  it('dice cuánto es el envío y que ya está en el total', async () => {
    montar([factura()]);
    const t = await tarjeta();
    expect(within(t).getByText(/Envío \/ otros cargos/).textContent).toContain('$2.00');
    expect(within(t).getByText(/ya está en el total/)).toBeInTheDocument();
  });

  it('el envío pagado en Bs se dice como un abono: «Bs 5.142,00 a 857», no «VES 5.142»', async () => {
    montar([
      factura({
        extraCharges: 6,
        extraChargesForeign: 5142,
        extraChargesRate: 857,
        extraChargesCurrencyCode: 'VES',
        extraChargesCurrencyLabel: 'BCV Dólar',
      }),
    ]);
    const t = await tarjeta();
    const linea = within(t).getByText(/Envío \/ otros cargos/).textContent ?? '';
    expect(linea).toContain('Bs 5.142,00 a 857');
    expect(linea).not.toContain('VES');
  });

  it('sin nada recibido se cambia por su propia puerta (PUT …/extra-charges)', async () => {
    montar([factura()]);
    const t = await tarjeta();
    fireEvent.click(within(t).getByRole('button', { name: 'Cambiar envío' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.change(within(dialogo).getByRole('spinbutton', { name: 'Envío / otros cargos' }), {
      target: { value: '3' },
    });
    fireEvent.click(within(dialogo).getByRole('button', { name: /^Guardar/ }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalled());
    expect(mocks.put).toHaveBeenCalledWith('/purchase-invoices/f1/extra-charges', { extraCharges: 3 });
  });

  it('⚠️ con algo recibido la puerta se APAGA con el mismo texto del 409', async () => {
    montar([factura({ lines: [lineaA({ received: 1, porRecibir: 1 })] })]);
    const t = await tarjeta();

    expect(within(t).getByRole('button', { name: 'Cambiar envío' })).toBeDisabled();
    expect(within(t).getByText(MENSAJE_ENVIO_CON_ALGO_RECIBIDO)).toBeInTheDocument();
  });

  it('una entrega a lo pactado NO se lee como «te cobraron otro precio» por traer el envío adentro', async () => {
    montar([
      factura({
        lines: [
          lineaA({
            received: 2,
            porRecibir: 0,
            recepciones: [{ id: 'g1', date: '2026-11-28T00:00:00.000Z', quantity: 2, unitPrice: 3.6 }],
          }),
        ],
      }),
    ]);
    const t = await tarjeta();
    expect(within(t).queryByText(/te cobraron/)).not.toBeInTheDocument();
  });

  it('Recibir dice la parte del envío por unidad y el monto CON envío', async () => {
    montar([factura()]);
    const t = await tarjeta();
    const fila = within(t).getByText(/PLA Negro/).closest('li');
    if (!fila) throw new Error('no se dibujó la línea');
    fireEvent.click(within(fila).getByRole('button', { name: /Recibir/ }));

    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/Encima va \$0\.60 por unidad del envío/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/Entra al inventario como una compra de/).textContent).toMatch(
      /\$3\.60|\$7\.20/,
    );
  });
});
