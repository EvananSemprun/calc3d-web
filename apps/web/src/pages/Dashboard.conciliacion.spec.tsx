import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';

/**
 * EL PIE DE «SALDO EN CAJA» HABLA DE LA ÚLTIMA CONCILIACIÓN (2026-12-14).
 *
 * ⚠️ Test de CABLEADO: la regla está en `features/cash/ultima-conciliacion.spec.ts`.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { DashboardPage } = await import('@/pages/Dashboard');

const conciliacion = (date: string, kind: string, status = 'CONFIRMED') => ({
  id: date,
  date: `${date}T00:00:00.000Z`,
  kind,
  status,
  confirmedAt: `${date}T15:00:00.000Z`,
});

async function montar(reconciliations: unknown[], reconciliationFrequency: string) {
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/cash') {
      return {
        data: {
          counterparty: { id: 'c', name: 'Titular', kind: 'OWNER' },
          balance: { balance: 100 },
          financing: { rows: [], owedToOwner: 0, owedToLender: 0, totalOwed: 0, overWithdrawn: 0 },
          obligations: [],
          movements: [],
          accounts: [],
          reconciliations,
        },
      };
    }
    if (url === '/settings') {
      return { data: { currency: 'USD', locale: 'en-US', defaultRateLabel: null, reconciliationFrequency } };
    }
    if (
      ['/sales', '/orders/payments', '/expenses', '/loans', '/counterparties', '/store/products', '/campaigns', '/purchase-invoices'].includes(url)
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
  await screen.findByText('Saldo en caja');
  await act(async () => {});
}

beforeEach(() => {
  mocks.get.mockReset();
  localStorage.clear();
  vi.setSystemTime(new Date(2026, 11, 14, 10, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

const HISTORIAL = [
  conciliacion('2026-12-01', 'SHORT', 'VOID'),
  conciliacion('2026-11-17', 'SQUARE'),
  conciliacion('2026-09-21', 'SHORT'),
];

describe('Pie de «Saldo en caja»', () => {
  it('habla de la del 17/11, no de un faltante viejo ni de una anulada', async () => {
    await montar(HISTORIAL, 'MONTHLY');
    expect(screen.getByText('la última conciliación cuadró (17/11)')).toBeTruthy();
    expect(screen.queryByText(/de MENOS/)).toBeNull();
  });

  it('usa la frecuencia configurada y el día de hoy', async () => {
    await montar(HISTORIAL, 'WEEKLY');
    expect(screen.getByText('te toca conciliar: la última fue hace 27 días (17/11)')).toBeTruthy();
  });

  it('sin conciliaciones queda el pie de siempre', async () => {
    await montar([], 'WEEKLY');
    expect(screen.getByText('lo que es del negocio en la cuenta')).toBeTruthy();
  });
});
