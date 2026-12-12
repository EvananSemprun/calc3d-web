/**
 * LA ADMINISTRACIÓN ES SOLO DEL DUEÑO.
 *
 * Cada pantalla se monta con los tres roles y LOS MISMOS datos. La corrida del
 * Dueño es la que le da sentido a las otras dos: prueba que cada acción de la
 * lista existe de verdad con esos datos, así «el Lector no la ve» no pasa por
 * una pantalla vacía o un nombre mal escrito.
 */
import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Rol } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { comoRol } from '@/test/rol';

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { CashPage } = await import('@/pages/Cash');
const { LoansPage } = await import('@/pages/Loans');
const { GoalsPage } = await import('@/pages/Goals');
const { CampaignsPage } = await import('@/pages/Campaigns');
const { PurchasesPage } = await import('@/pages/Purchases');
const { ExpensesPage } = await import('@/pages/Expenses');
const { FilamentStockPage, FilamentConteoRapidoPage, FilamentPurchasesPage } = await import('@/pages/Filament');
const { ReadingsCard } = await import('@/features/equipment/ReadingsCard');
const { SettingsPage } = await import('@/pages/Settings');

const DIA = '2026-12-01T00:00:00.000Z';
const ceros = {
  collected: 200, expenses: 0, filament: 0, equipment: 0, consumables: 0, supplierAdvances: 0,
  contributionsRefundable: 0, contributionsCapital: 0, debtRepayments: 0, ownerDraws: 0, loanPayments: 0,
  balance: 200,
};
const CAJA = {
  counterparty: { id: 'cp1', name: 'Propietario', kind: 'OWNER' },
  accounts: [], applicationOrder: 'OLDEST_FIRST', balance: ceros,
  financing: { rows: [], owedToOwner: 0, owedToLender: 0, totalOwed: 0, overWithdrawn: 0 },
  obligations: [],
  movements: [{
    id: 'm1', date: DIA, kind: 'WITHDRAWAL', amount: 20, concept: 'Retiro de prueba', note: null,
    refundable: false, source: 'MANUAL', counterpartyId: 'cp1', applied: 0, cashReconciliationId: null,
  }],
  reconciliations: [{
    id: 'r1', accountId: 'a1', date: DIA, status: 'CONFIRMED', currency: 'USD', rate: null,
    totalAmount: 200, personalAmount: 0, expectedUsd: 200, totalUsd: 200, personalUsd: 0,
    businessActualUsd: 200, differenceUsd: 0, kind: 'EXACT', expectedNow: 200, stale: false,
    explanation: null, note: null, source: 'MANUAL', confirmedAt: DIA, voidedAt: null, adjustment: null, plan: null,
  }],
};
const PRESTAMO = {
  id: 'l1', name: 'Impresora', concept: null, principal: 1000, installmentTarget: 100,
  paymentFrequency: 'MONTHLY', counterparty: null, nextDueDate: null, startDate: null, closedAt: null,
  notes: null, printer: null, paid: 100, balance: 900, progress: 0.1, status: 'ACTIVO',
  payments: [{
    id: 'lp1', date: DIA, amount: 100, reference: null, counterpartyId: null, counterparty: null,
    accountId: null, generatesDebt: false, source: 'MANUAL', voidedAt: null, voidReason: null,
  }],
  estimate: { atTarget: 9, atActualPace: 9, actualPace: null, unit: 'MONTHLY' },
};
const DEUDA = {
  loans: [PRESTAMO],
  owner: { counterparty: CAJA.counterparty, obligations: [], total: 0, applicationOrder: 'OLDEST_FIRST' },
  suppliers: { groups: [], total: 0, aFavor: 0, comprometido: 0, facturasComprometidas: 0 },
  totals: { prestamista: 900, propietario: 0, proveedores: 0, comprometido: 0, total: 900 },
};
const METAS = {
  months: [{
    id: 'g1', month: '2026-11', salesTarget: 100, ordersTarget: 2, newClientsTarget: 1, notes: null,
    sales: 50, orders: 1, newClients: 0, salesProgress: 0.5, ordersProgress: 0.5, newClientsProgress: 0,
  }],
  summary: { salesTarget: 100, sales: 50, ordersTarget: 2, orders: 1, newClientsTarget: 1, newClients: 0 },
};
const CAMPANA = {
  id: 'c1', name: 'Navidad', platform: 'INSTAGRAM', objective: null, status: 'ACTIVE', startDate: DIA, endDate: null,
  budget: 10, paidUsd: 0, notes: null, reach: null, conversations: null, profileVisits: null, followers: null,
  attributedSales: 0, createdAt: DIA,
  stats: { invested: 10, revenue: 20, profit: 0, hasCost: false, orders: 1, ordersTotal: 20, quotes: 0, sales: 0, salesTotal: 0 },
};
const FACTURA = {
  id: 'f1', code: 1, date: DIA, expectedAt: null, reference: 'FAC-1', notes: null,
  supplier: { id: 's1', name: 'StratoFill' }, voidedAt: null, voidReason: null, createdAt: DIA, source: 'MANUAL',
  lines: [{
    id: 'l1', materialId: 'm1', materialName: 'PLA Negro', printerId: null, printerName: null, nombreNuevo: null,
    componentId: null, componentName: null, nuevoTipo: null, nuevaMarca: null, nuevoTipoFilamento: null,
    nuevoColor: null, isRefill: null, quantity: 5, unitPrice: 17, received: 2, porRecibir: 3, recepciones: [],
  }],
  payments: [{
    id: 'p1', date: DIA, amount: 10, counterpartyId: null, counterparty: null, accountId: null, note: null,
    tomadoDeFacturaId: null, voidedAt: null, voidReason: null, createdAt: DIA,
  }],
  total: 85, pagado: 10, saldo: 75, aFavor: 0, aFavorDisponible: 0, pedido: 5, recibido: 2, porRecibir: 3,
  status: { pago: 'PARCIAL', mercaderia: 'PARCIAL' },
};
const GASTO = {
  id: 'g1', date: DIA, category: 'OTHER', counterparty: null, description: 'Cinta', amount: 12.5, isInvestment: false,
};
const ROLLO = {
  materialId: 'm1', name: 'PLA Rojo', type: 'PLA', brand: 'Eryone', color: 'Rojo', status: 'ACTIVE', sealed: 0,
  inUse: 0, running: 0, total: 0, needsBrandCheck: false, counted: true, canDelete: false, exhausted: false,
  previous: { sealed: 1, inUse: 0, running: 0 }, carretesPrevios: null, gramosPrevios: null,
  pesosGuardados: { inUse: null, running: null }, lastRollPrice: 20, received: 2,
};
const COMPRA_FILAMENTO = {
  id: 'cf1', date: DIA, materialId: 'm1', materialName: 'PLA Rojo', quantity: 1, amount: 20, providerId: null,
  providerName: null, counterpartyId: null, counterparty: null, isRefill: null, note: null, invoice: null,
  costPerRoll: 20, costPerGram: 0.02,
};
const AJUSTES = {
  currency: 'USD', locale: 'en-US', kwhPrice: '0.1', defaultWastePct: 0.08, roundingMode: 'NONE',
  roundingIncrement: 1, defaultMarkup: 1, minMarginPct: 0.6, defaultRateLabel: 'BCV Dólar',
  fixedCosts: [{ concept: 'Internet', monthlyAmount: 20 }], businessName: 'Banano Lab', hasLogo: false,
  reconciliationFrequency: 'WEEKLY', reconciliationWeekday: 1, debtApplicationOrder: 'OLDEST_FIRST',
};
const CONTRAPARTE = { id: 'cp2', name: 'Socio', kind: 'PARTNER', isDefault: false, active: true, notes: null };
const CUENTA = {
  id: 'a1', name: 'Binance', kind: 'EXCHANGE', currency: 'USD', shared: false, sharedWithId: null,
  autoAttributeShortfall: false, isDefault: false, active: true,
};

const RESPUESTAS: Record<string, unknown> = {
  '/users': [],
  '/cash': CAJA,
  '/loans/overview': DEUDA,
  '/goals': METAS,
  '/goals/actuals': { sales: 0, orders: 0, newClients: 0 },
  '/campaigns': [CAMPANA],
  '/purchase-invoices': [FACTURA],
  '/expenses': [GASTO],
  '/counterparties': [CONTRAPARTE],
  '/cash-accounts': [CUENTA],
  '/filament/stock': [ROLLO],
  '/filament/stock/status': {
    month: '2026-11', closed: false, closedAt: null, reopenedAt: null, canClose: true,
    closableFrom: '2026-11-30', rollosSinPesar: 0,
  },
  '/filament/purchases': [COMPRA_FILAMENTO],
  '/printers/readings': [{
    printerId: 'pr1', name: 'P2S', lifetimeHours: 5000, hours: 10, note: null, previous: null,
    hoursThisMonth: null, lifeUsed: null,
  }],
  '/settings': AJUSTES,
  '/exchange-rates': {
    rates: [
      { label: 'BCV Dólar', currencyCode: 'VES', rate: 700, source: 'AUTO', updatedAt: DIA },
      { label: 'Binance / USDT', currencyCode: 'VES', rate: 900, source: 'MANUAL', updatedAt: DIA },
    ],
  },
  '/settings/carretes': [{ id: 't1', nombre: 'Eryone', gramos: 200 }],
};

function montar(rol: Rol, pantalla: ReactElement, ruta = '/') {
  comoRol(rol);
  mocks.get.mockImplementation(async (url: string) => ({ data: RESPUESTAS[url] ?? null }));
  mocks.patch.mockResolvedValue({ data: {} });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConfirmProvider>{pantalla}</ConfirmProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const hay = (name: RegExp) => screen.queryAllByRole('button', { name }).length > 0;

beforeEach(() => {
  localStorage.clear();
  mocks.get.mockReset();
  mocks.patch.mockReset();
});

/** Pantalla, lo que tiene que verse con CUALQUIER rol y las acciones que solo tiene el Dueño. */
const PANTALLAS: [string, () => ReactElement, RegExp, RegExp[]][] = [
  ['Caja', () => <CashPage />, /Retiro de prueba/, [/^Movimiento$/, /Conciliación de caja/, /^Borrar Retiro/, /^Anular la conciliación/]],
  ['Deuda', () => <LoansPage />, /^Impresora$/, [/Nuevo préstamo/, /Registrar pago/, /^Cerrar$/, /^Borrar Impresora/, /^Anular$/, /^Anular pago$/]],
  ['Metas', () => <GoalsPage />, /^Histórico$/, [/Meta del mes/, /^Editar$/, /Cargar la meta de este mes/, /Borrar/]],
  ['Publicidad', () => <CampaignsPage />, /^Navidad$/, [/Nueva campaña/, /^Editar Navidad/, /^Eliminar Navidad/]],
  ['Compras', () => <PurchasesPage />, /PLA Negro/, [/Nueva (factura|compra)/i, /^Recibir$/, /Deshacer recepción/, /^Anular$/, /^anular$/, /^Abonar$/]],
  ['Gastos', () => <ExpensesPage />, /^Cinta$/, [/Registrar gasto/, /^Eliminar el gasto/]],
  ['Compras de filamento', () => <FilamentPurchasesPage />, /PLA Rojo/, [/Registrar compra/, /^Corregir la compra/]],
  ['Stock', () => <FilamentStockPage />, /^Eryone$/, [/Guardar y cerrar/, /Igual que/, /Usar 2 sin abrir/, /Copiar todo/, /^Ficha de/]],
];

describe.each(PANTALLAS)('%s', (_nombre, pantalla, dato, acciones) => {
  it('Dueño: están todas las acciones', async () => {
    montar('OWNER', pantalla());
    await screen.findAllByText(dato);
    await waitFor(() => expect(acciones.filter((a) => !hay(a))).toEqual([]));
  });

  it.each<Rol>(['OPERATOR', 'READER'])('%s: ve los datos y ninguna acción', async (rol) => {
    montar(rol, pantalla());
    await screen.findAllByText(dato);
    expect(acciones.filter(hay)).toEqual([]);
  });
});

describe('Los controles que guardan sin un botón', () => {
  it.each<[Rol, boolean]>([['OWNER', true], ['OPERATOR', false], ['READER', false]])(
    '%s: quién pagó, las casillas del conteo y el contador de horas editables = %s',
    async (rol, editable) => {
      const gastos = montar(rol, <ExpensesPage />);
      const pagador = (await screen.findAllByLabelText('Quién pagó: Cinta'))[0];
      expect(pagador.matches(':disabled')).toBe(!editable);
      gastos.unmount();

      const lectura = montar(rol, <ReadingsCard />);
      expect((await screen.findByLabelText('Horas del contador de P2S')).matches(':disabled')).toBe(!editable);
      lectura.unmount();

      montar(rol, <FilamentStockPage />);
      const tarjeta = await screen.findByRole('article');
      await waitFor(() =>
        expect([...tarjeta.querySelectorAll('input')].some((i) => !i.matches(':disabled'))).toBe(editable),
      );
      expect(screen.queryByRole('checkbox', { name: /^Seleccionar/ }) !== null).toBe(editable);
      expect(screen.queryByRole('link', { name: /modo rápido/ }) !== null).toBe(editable);
    },
  );

  it.each<Rol>(['OPERATOR', 'READER'])('%s: el conteo rápido no arranca', async (rol) => {
    montar(rol, <FilamentConteoRapidoPage />);
    expect(await screen.findByText(/El conteo lo hace el Dueño/)).toBeInTheDocument();
  });
});

describe('Configuración', () => {
  const SECCIONES: [string, RegExp][] = [
    ['calculo', /Valores por defecto del cálculo/],
    ['moneda', /^Monedas y tasas$/],
    ['caja', /^Contrapartes$/],
    ['fijos', /^Costos fijos mensuales$/],
    ['filamento', /^Tipos de carrete$/],
    ['productos', /^Alerta de rentabilidad$/],
    ['negocio', /^Datos del negocio$/],
  ];

  const contenido = (titulo: HTMLElement) => titulo.closest('.min-w-0') as HTMLElement;
  const tocables = (c: HTMLElement) =>
    [...c.querySelectorAll('button, input, textarea, [role=combobox], [role=switch]')].filter(
      (e) => !e.matches(':disabled') && !e.classList.contains('hidden'),
    );

  it.each(SECCIONES)('%s: el Dueño la edita', async (clave, titulo) => {
    montar('OWNER', <SettingsPage />, `/?seccion=${clave}`);
    const c = contenido(await screen.findByText(titulo));
    await waitFor(() => expect(tocables(c).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Esta configuración la cambia el Dueño/)).toBeNull();
  });

  it.each(SECCIONES.flatMap(([k, t]) => (['OPERATOR', 'READER'] as Rol[]).map((r) => [k, r, t] as const)))(
    '%s: con %s se ve y no se toca nada',
    async (clave, rol, titulo) => {
      montar(rol, <SettingsPage />, `/?seccion=${clave}`);
      const el = await screen.findByText(titulo);
      expect(screen.getByText(/Esta configuración la cambia el Dueño/)).toBeInTheDocument();
      await waitFor(() => expect(tocables(contenido(el)).map((e) => e.outerHTML.slice(0, 90))).toEqual([]));
      expect(hay(/^(Guardar|Nuev|Agregar|Borrar|Editar|Usar |Traer|Quitar|Subir)/)).toBe(false);
    },
  );

  it.each<Rol>(['OPERATOR', 'READER'])('%s: su propia cuenta sí la cambia', async (rol) => {
    montar(rol, <SettingsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/users/me', expect.any(Object)));
  });

  it.each<[Rol, boolean]>([['OWNER', true], ['READER', false]])(
    'Datos · %s: descarga el respaldo; sembrar el catálogo = %s',
    async (rol, siembra) => {
      montar(rol, <SettingsPage />, '/?seccion=datos');
      expect(await screen.findByRole('button', { name: /Respaldo completo/ })).toBeEnabled();
      expect(hay(/Sembrar catálogo/)).toBe(siembra);
    },
  );

  it.each<[Rol, boolean]>([['OWNER', true], ['OPERATOR', false], ['READER', false]])(
    '%s: Usuarios, Accesos y Actividad en el menú = %s, también pidiéndolas por la dirección',
    async (rol, visible) => {
      montar(rol, <SettingsPage />, '/?seccion=usuarios');
      await screen.findByRole('button', { name: 'Cuenta' });
      expect(['Usuarios', 'Accesos', 'Actividad'].map((n) => hay(new RegExp(`^${n}$`)))).toEqual([visible, visible, visible]);
      expect(mocks.get.mock.calls.some(([url]) => url === '/users')).toBe(visible);
    },
  );
});
