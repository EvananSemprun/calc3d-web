import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';
import type { SaleRow } from '@/features/finance/api';

/**
 * MOSTRADOR VS ENCARGOS: LAS TARJETAS Y LOS GRÁFICOS DICEN LO MISMO (2026-12-14).
 *
 * Las 25 ventas `ENCARGO` son totales SEMANALES de encargos importados del Excel.
 * La dona ya las ponía del lado de encargos, pero «Ventas de mostrador» sumaba
 * TODAS las ventas —su contador, en cambio, solo las de mostrador— y «Cobrado de
 * encargos» contaba solo los abonos. Con «Todo»: $2,174.35 en «125 ventas».
 *
 * ⚠️ Test de CABLEADO: la regla (`repartoPorCanal`) tiene los suyos en shared, y
 * el gráfico por mes en `ingresos-por-mes.spec.ts`.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { DashboardPage } = await import('@/pages/Dashboard');

const ANIO = new Date().getFullYear();
const venta = (id: string, mes: string, amount: number, kind: SaleRow['kind']): SaleRow => ({
  id,
  date: `${ANIO}-${mes}-05T00:00:00.000Z`,
  amount,
  kind,
});

/** Los totales de producción del 14/12, repartidos en pocas filas. */
const VENTAS: SaleRow[] = [
  venta('m1', '01', 845.35, 'COUNTER'),
  venta('m2', '01', 6, 'COUNTER'),
  venta('h1', '01', 1000, 'ENCARGO'),
  venta('h2', '01', 323, 'ENCARGO'),
];
const ABONOS = [{ id: 'p1', orderId: 'o1', date: `${ANIO}-01-06T00:00:00.000Z`, amount: 1743.28 }];

async function montar(ventas: SaleRow[], abonos: typeof ABONOS) {
  let abrir = () => {};
  const puerta = new Promise<void>((r) => {
    abrir = r;
  });
  mocks.get.mockImplementation(async (url: string) => {
    await puerta;
    if (url === '/sales') return { data: ventas };
    if (url === '/orders/payments') return { data: abonos };
    if (url === '/settings') return { data: { currency: 'USD', locale: 'en-US', defaultRateLabel: null } };
    if (
      ['/expenses', '/loans', '/counterparties', '/store/products', '/campaigns', '/purchase-invoices'].includes(url)
    ) {
      return { data: [] };
    }
    return { data: null };
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TooltipProvider>
          <DashboardPage />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  abrir();
  // El pie de la dona solo existe con las ventas ya cargadas.
  await screen.findByText(/Encargos = los/);
  await act(async () => {});
}

/** El texto de la tarjeta: se sube desde su rótulo hasta que aparece un monto. */
function tarjeta(rotulo: string): string {
  let nodo: HTMLElement | null = screen.getByText(rotulo);
  while (nodo && !nodo.textContent?.includes('$')) nodo = nodo.parentElement;
  return nodo?.textContent ?? '';
}

beforeEach(() => {
  mocks.get.mockReset();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe('Tarjetas de ingresos por canal', () => {
  it('el histórico semanal del Excel va a encargos, y el total no cambia', async () => {
    await montar(VENTAS, ABONOS);

    expect(tarjeta('Ventas de mostrador')).toContain('$851.35');
    expect(tarjeta('Ventas de mostrador')).toContain('2 ventas');
    expect(tarjeta('Cobrado de encargos')).toContain('$3,066.28');
    expect(tarjeta('Dinero entrado por venta')).toContain('$3,917.63');
  });

  it('el pie de encargos dice de qué está hecho el número', async () => {
    await montar(VENTAS, ABONOS);

    expect(tarjeta('Cobrado de encargos')).toContain(
      '$1,743.28 en abonos + $1,323.00 de 2 totales semanales del Excel',
    );
  });

  it('sin histórico en el periodo, mostrador es lo vendido y el pie queda como estaba', async () => {
    await montar([venta('m', '01', 6, 'COUNTER')], ABONOS);

    expect(tarjeta('Ventas de mostrador')).toContain('$6.00');
    expect(tarjeta('Cobrado de encargos')).toContain('abonos del periodo');
    expect(screen.queryByText(/semanales del Excel/)).toBeNull();
  });
});
