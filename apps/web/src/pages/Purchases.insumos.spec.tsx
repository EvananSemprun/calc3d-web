import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import type { PurchaseInvoice } from '@/features/purchases/api';

/**
 * UNA LÍNEA DE INSUMO DEL CATÁLOGO TIENE NOMBRE Y SU PRECIO COMPLETO.
 *
 * La API ya mandaba `componentName` y la pantalla solo leía material, impresora
 * y `nombreNuevo`: la línea de la C-0009 (100 argollas) salía sin nombre. Y su
 * precio unitario, $0,0986, se veía $0,10 con el formato de dinero normal.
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
  materialId: null,
  materialName: null,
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

/** C-0009: 100 argollas a $0,0986 (ya recibidas) y un rollo a $20 (pendiente). */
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
      ...base,
      id: 'l1',
      componentId: 'c1',
      componentName: 'Argolla llavero',
      quantity: 100,
      unitPrice: 0.0986,
      received: 100,
      porRecibir: 0,
    },
    {
      ...base,
      id: 'l2',
      materialId: 'm1',
      materialName: 'PLA Negro',
      quantity: 1,
      unitPrice: 20,
      received: 0,
      porRecibir: 1,
    },
    {
      ...base,
      id: 'l3',
      componentName: null,
      nombreNuevo: 'Cinta métrica',
      nuevoTipo: 'COMPONENT',
      quantity: 2,
      unitPrice: 0.5,
      received: 0,
      porRecibir: 2,
    },
    {
      ...base,
      id: 'l4',
      componentId: 'c2',
      componentName: 'Tornillos',
      quantity: 10,
      unitPrice: 0.25,
      received: 0,
      porRecibir: 10,
    },
  ],
  payments: [],
  total: 29.86,
  pagado: 0,
  saldo: 29.86,
  aFavor: 0,
  aFavorDisponible: 0,
  pedido: 103,
  recibido: 100,
  porRecibir: 3,
  status: { pago: 'SIN_PAGAR', mercaderia: 'PARCIAL' },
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

async function tarjeta() {
  const ref = await screen.findByText(/FAC-0009/);
  const li = ref.closest('li');
  if (!li) throw new Error('la tarjeta de la factura no se dibujó');
  return li;
}

/** El texto de la línea cuyo nombre empieza así, con espacios normalizados. */
const linea = (t: HTMLElement, nombre: RegExp) =>
  within(t).getByText(nombre).closest('li')?.textContent?.replace(/\s+/g, ' ');

describe('Compras: líneas de insumo', () => {
  beforeEach(() => mocks.get.mockReset());

  it('la línea de un insumo del catálogo lleva su nombre y su precio con 4 decimales', async () => {
    montar();
    const t = await tarjeta();
    expect(linea(t, /Argolla llavero/)).toContain('Argolla llavero · 100 × $0.0986');
  });

  it('la línea de filamento sigue igual', async () => {
    montar();
    const t = await tarjeta();
    expect(linea(t, /PLA Negro/)).toContain('PLA Negro · 1 × $20.00');
  });

  it('una ficha nueva sin precio redondo también se ve completa y lleva su badge', async () => {
    montar();
    const t = await tarjeta();
    expect(linea(t, /Cinta métrica/)).toContain('Cinta métrica');
    expect(linea(t, /Cinta métrica/)).toContain('insumo nuevo');
    expect(linea(t, /Cinta métrica/)).toContain('2 × $0.50');
  });

  it('el badge «nuevo» NO sale en una línea que ya apunta a un insumo del catálogo', async () => {
    montar();
    const t = await tarjeta();
    expect(linea(t, /Argolla llavero/)).not.toMatch(/nuevo/);
  });

  it('Recibir: el diálogo nombra el insumo y no lo presenta como ficha nueva', async () => {
    montar();
    const t = await tarjeta();
    const fila = within(t).getByText(/Tornillos/).closest('li');
    if (!fila) throw new Error('no se dibujó la línea');
    fireEvent.click(within(fila).getByRole('button', { name: /Recibir/ }));

    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText('Tornillos')).toBeInTheDocument();
    expect(within(dialogo).queryByText(/nuevo/)).not.toBeInTheDocument();
    expect(within(dialogo).getByText(/Pediste a \$0\.25 por unidad/)).toBeInTheDocument();
  });

  it('Deshacer recepción: la confirmación nombra el insumo', async () => {
    montar();
    const t = await tarjeta();
    const fila = within(t).getByText(/Argolla llavero/).closest('li');
    if (!fila) throw new Error('no se dibujó la línea');
    fireEvent.click(within(fila).getByRole('button', { name: /Deshacer recepción/ }));

    expect(await screen.findByText('¿Deshacer la recepción de Argolla llavero?')).toBeInTheDocument();
  });
});
