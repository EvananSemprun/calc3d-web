import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import type { PurchaseInvoice } from '@/features/purchases/api';

/**
 * DESCUENTO POR LÍNEA (fase 3, tarea 5, 2026-11-28). Un rollo de $25 con $5 de
 * descuento cuesta $20; con 20 % también. El formulario dice el NETO a la vista
 * y el total usa el neto; la tarjeta muestra lista, descuento y neto.
 *
 * ⚠️ El neto lo calcula el SERVIDOR: el formulario manda la lista y el
 * descuento, no un precio que alguien pueda elegir.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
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

const FACTURA: PurchaseInvoice = {
  id: 'f1',
  code: 12,
  date: '2026-11-28T00:00:00.000Z',
  expectedAt: null,
  reference: 'DESC-1',
  notes: null,
  supplier: null,
  voidedAt: null,
  voidReason: null,
  createdAt: '2026-11-28T10:00:00.000Z',
  source: 'MANUAL',
  lines: [
    {
      ...base,
      id: 'l1',
      quantity: 1,
      unitPrice: 20,
      listPrice: 25,
      discountType: 'AMOUNT',
      discountValue: 5,
      received: 0,
      porRecibir: 1,
    },
    {
      ...base,
      id: 'l2',
      materialName: 'PLA Rojo',
      quantity: 2,
      unitPrice: 20,
      listPrice: 25,
      discountType: 'PERCENT',
      discountValue: 20,
      received: 0,
      porRecibir: 2,
    },
  ],
  payments: [],
  total: 60,
  pagado: 0,
  saldo: 60,
  aFavor: 0,
  aFavorDisponible: 0,
  pedido: 3,
  recibido: 0,
  porRecibir: 3,
  status: { pago: 'SIN_PAGAR', mercaderia: 'SIN_RECIBIR' },
};

function montar(facturas: PurchaseInvoice[] = []) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/purchase-invoices') return Promise.resolve({ data: facturas });
    if (url === '/materials') return Promise.resolve({ data: [{ id: 'm1', name: 'PLA Negro' }] });
    if (url?.startsWith('/catalog-options')) return Promise.resolve({ data: [] });
    if (['/printers', '/components', '/counterparties', '/clients'].includes(url)) {
      return Promise.resolve({ data: [] });
    }
    return Promise.resolve({ data: null });
  });
  mocks.post.mockResolvedValue({ data: {} });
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

const abrir = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /Nueva factura|Cargar factura/i }));
  await screen.findByText('Qué pediste');
};

const elegir = (nombre: string | RegExp, opcion: string) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: nombre }), { key: 'Enter' });
  fireEvent.click(screen.getByText(opcion));
};

const cuerpo = () => {
  const llamada = mocks.post.mock.calls.find((c) => c[0] === '/purchase-invoices');
  if (!llamada) throw new Error('No se mandó la factura');
  return llamada[1] as { lines: Record<string, unknown>[] };
};

const escribir = (nombre: string, valor: string) =>
  fireEvent.change(screen.getByRole('spinbutton', { name: nombre }), { target: { value: valor } });

/** El renglón del neto (la cifra va en negrita, así que el texto está partido). */
const neto = () =>
  screen.getByText((_, el) => el?.tagName === 'P' && /^Neto:/.test(el.textContent ?? '')).textContent;

const cargarRollo = async (descuento: string, tipo?: string) => {
  montar();
  await abrir();
  elegir('Filamento', 'PLA Negro');
  escribir('Precio de lista por unidad (USD)', '25');
  if (tipo) elegir('Descuento en', tipo);
  escribir('Descuento por unidad', descuento);
};

describe('Nueva factura: descuento por línea', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
  });

  it('$25 con $5 de descuento: dice el neto ($20) y el total usa el neto', async () => {
    await cargarRollo('5');

    expect(neto()).toMatch(/Neto: \$20\.00 por unidad/);
    expect(screen.getByText(/Total de la factura:/).textContent).toContain('$20.00');
  });

  it('…y viaja la LISTA con su descuento, no un neto elegido por la pantalla', async () => {
    await cargarRollo('5');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const l = cuerpo().lines[0];
    expect(l).toMatchObject({ listPrice: 25, discountType: 'AMOUNT', discountValue: 5 });
    expect(l.unitPrice).toBeUndefined();
  });

  it('20 % sobre $25 también da $20', async () => {
    await cargarRollo('20', '%');

    expect(neto()).toMatch(/Neto: \$20\.00 por unidad/);
  });

  it('un porcentaje de más de 100 apaga Guardar y dice por qué', async () => {
    await cargarRollo('120', '%');

    expect(screen.getByText(/no puede ser de más de 100 ?%/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Guardar/ })).toBeDisabled();
  });

  it('un descuento mayor que el precio apaga Guardar', async () => {
    await cargarRollo('30');

    expect(screen.getByText(/mayor que el precio de lista/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Guardar/ })).toBeDisabled();
  });

  it('sin descuento la línea viaja como siempre: solo su precio', async () => {
    montar();
    await abrir();
    elegir('Filamento', 'PLA Negro');
    escribir('Precio de lista por unidad (USD)', '25');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    expect(cuerpo().lines[0]).toMatchObject({ unitPrice: 25 });
    expect(cuerpo().lines[0].listPrice).toBeUndefined();
  });
});

describe('Compras: la tarjeta muestra lista, descuento y neto', () => {
  beforeEach(() => mocks.get.mockReset());

  const textoDe = async (nombre: RegExp) => {
    const ref = await screen.findByText(/DESC-1/);
    const tarjeta = ref.closest('li');
    if (!tarjeta) throw new Error('no se dibujó la tarjeta');
    return within(tarjeta).getByText(nombre).closest('li')?.textContent?.replace(/\s+/g, ' ');
  };

  it('descuento en $: «lista $25.00 − $5.00»', async () => {
    montar([FACTURA]);
    const t = await textoDe(/PLA Negro/);
    expect(t).toContain('1 × $20.00');
    expect(t).toContain('lista $25.00 − $5.00');
  });

  it('descuento en %: «lista $25.00 − 20 %»', async () => {
    montar([FACTURA]);
    const t = await textoDe(/PLA Rojo/);
    expect(t).toContain('2 × $20.00');
    expect(t).toContain('lista $25.00 − 20 %');
  });
});
