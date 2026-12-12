/**
 * ENCARGOS SEGÚN EL ROL: qué botones hay. La API rechaza igual; esto es que la
 * pantalla no ofrezca lo que va a terminar en un 403.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Rol } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { comoRol } from '@/test/rol';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({
  api: { get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { OrdersPage } = await import('@/pages/Orders');
const { OrderDetailPage } = await import('@/pages/OrderDetail');

const encargo = (status: string, settledAt: string | null = null) => ({
  id: 'o1', code: 9, status, deliveryDate: '2026-12-20T00:00:00.000Z', notes: null,
  originChannel: null, campaignId: null, printerId: null, reprints: null, currencyLabel: null,
  exchangeRates: null, settledAt, client: { id: 'c1', name: 'Cliente', phone: null },
  lines: [{ description: 'Llaveros', quantity: 10, unit: 'u', unitPrice: 1 }],
  payments: [{ id: 'p1', date: '2026-12-01T00:00:00.000Z', amount: 5, note: null }],
  total: 10, paid: 5, balance: 5,
});

async function montar(rol: Rol, ruta: string, datos = encargo('CONFIRMED')) {
  comoRol(rol);
  get.mockImplementation(async (url: string) => {
    if (url === '/orders/o1') return { data: datos };
    if (url === '/orders') return { data: [datos] };
    if (url === '/campaigns' || url === '/printers' || url === '/store/products') return { data: [] };
    return { data: null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  // La puerta: sin los datos en pantalla, «no está el botón» no probaría nada.
  await screen.findAllByText(ruta === '/orders' ? '#9' : 'Llaveros');
}

const hay = (name: string | RegExp) => screen.queryByRole('button', { name }) !== null;
const acciones = () => ({
  editar: hay('Editar'),
  abonar: hay('Abono'),
  borrarAbono: hay('Eliminar abono'),
  emitirNota: hay('Emitir nota de entrega'),
  borrar: hay('Eliminar encargo'),
  estado: !(screen.getByRole('combobox', { name: 'Estado del encargo' }) as HTMLButtonElement).matches(':disabled'),
  fecha: !(screen.getByLabelText('Fecha de entrega')).matches(':disabled'),
});

describe('Encargos según el rol', () => {
  it.each<[Rol, boolean]>([['READER', false], ['OPERATOR', true], ['OWNER', true]])(
    'lista · %s: «Nuevo encargo» = %s',
    async (rol, visible) => {
      await montar(rol, '/orders');
      expect(hay('Nuevo encargo')).toBe(visible);
    },
  );

  const TODO = { editar: true, abonar: true, borrarAbono: true, emitirNota: true, borrar: true, estado: true, fecha: true };
  const NADA = { editar: false, abonar: false, borrarAbono: false, emitirNota: false, borrar: false, estado: false, fecha: false };

  it.each<[Rol, string, typeof TODO]>([
    ['OWNER', 'CONFIRMED', TODO],
    ['OWNER', 'DELIVERED', TODO],
    ['OPERATOR', 'CONFIRMED', { ...NADA, editar: true, abonar: true, estado: true, fecha: true }],
    // Uno entregado se sigue cobrando; uno cancelado, no.
    ['OPERATOR', 'DELIVERED', { ...NADA, abonar: true }],
    ['OPERATOR', 'CANCELLED', NADA],
    ['READER', 'CONFIRMED', NADA],
  ])('detalle · %s con un encargo %s', async (rol, status, esperado) => {
    await montar(rol, '/orders/o1', encargo(status));
    expect(acciones()).toEqual(esperado);
  });

  it.each<[Rol, boolean]>([['OPERATOR', false], ['OWNER', true]])(
    '%s: el estado ofrece «Cancelado» = %s',
    async (rol, ofrece) => {
      await montar(rol, '/orders/o1');
      fireEvent.click(screen.getByRole('combobox', { name: 'Estado del encargo' }));
      const opciones = (await screen.findAllByRole('option')).map((o) => o.textContent);
      expect(opciones).toContain('Entregado');
      expect(opciones.includes('Cancelado')).toBe(ofrece);
    },
  );

  it('una nota YA emitida la descarga cualquiera: es leer', async () => {
    await montar('READER', '/orders/o1', encargo('DELIVERED', '2026-12-02T00:00:00.000Z'));
    expect(hay('Nota de entrega')).toBe(true);
  });
});
