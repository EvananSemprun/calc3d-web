import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RestockGroup, StockCountRow, ValorDelInventario } from '@calc3d/shared';
import { TooltipProvider } from '@/components/overlays';

/**
 * REPOSICIÓN SEGÚN EL CONSUMO (fase 3, 2026-12-01).
 *
 * La cuenta vive en `pronostico-de-reposicion.spec.ts` (shared) y su cableado en el
 * servicio. Acá: que la lista DIGA el pronóstico con «~» (subestima) y que, sin él, la
 * pantalla siga como antes. Se mockea `@/lib/api` y nada más.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { StockTab } = await import('@/features/filament/StockTab');

const FILAS: StockCountRow[] = [
  {
    materialId: 'm1',
    name: 'PLA Amarillo',
    type: 'PLA',
    brand: 'Creality',
    color: 'Amarillo',
    status: 'ACTIVE',
    sealed: 1,
    inUse: 2,
    running: 0,
    total: 3,
    needsBrandCheck: false,
    counted: true,
    canDelete: false,
    exhausted: false,
    previous: null,
    carretesPrevios: null,
    gramosPrevios: null,
    pesosGuardados: { inUse: null, running: null },
    lastRollPrice: 20,
    received: null,
  },
];

const VALOR: ValorDelInventario = {
  sellados: 20,
  abiertosPesados: 0,
  abiertosEstimados: 0,
  total: 20,
  // ⚠️ A propósito DISTINTO del que manda el estado del mes: la tarjeta tiene que leer el del
  // estado (un solo número por pantalla), y con valores iguales no se notaría de dónde sale.
  rollosSinPesar: 99,
  sinPrecio: 0,
};

function montar(opts: { cerrado?: boolean; valor?: ValorDelInventario; sinPesar?: number; restock?: RestockGroup[] } = {}) {
  const cerrado = opts.cerrado ?? true;
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/filament/stock') return { data: FILAS };
    if (url === '/filament/stock/status') {
      return {
        data: {
          month: '2026-10',
          closed: cerrado,
          closedAt: cerrado ? '2026-10-31T12:00:00.000Z' : null,
          reopenedAt: null,
          canClose: true,
          closableFrom: '2026-10-31',
          rollosSinPesar: opts.sinPesar ?? 6,
          pesosSobreElRolloLleno: [],
        },
      };
    }
    if (url === '/filament/summary') {
      return {
        data: {
          month: '2026-10',
          totalRolls: 3,
          running: 0,
          consumption: null,
          purchased: 0,
          restock: opts.restock ?? [],
          pendingBrandCheck: 0,
          countedColors: 1,
          totalColors: 1,
          averagePurchased: 1,
          valor: opts.valor ?? VALOR,
          complete: cerrado,
        },
      };
    }
    return { data: null };
  });

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const vista = render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <StockTab />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  /**
   * ⚠️ Espera por algo que SOLO existe con los datos ya cargados. Con dos
   * `act` sueltos la carga era una carrera: el primer test veía el esqueleto
   * y los `queryByText(...).not` pasaban sin que se renderizara nada.
   */
  const cargarCerrada = async () => {
    if (cerrado) await screen.findByText('Rollos en total');
    else await screen.findByText(/Cuando cierres/);
    await act(async () => {});
  };
  /** Carga y abre el acordeón de la lista (arranca cerrado): estos tests leen el detalle. */
  const cargar = async () => {
    await cargarCerrada();
    const boton = screen.queryByRole('button', { name: /Lista de reposición/ });
    if (boton) fireEvent.click(boton);
  };
  return { ...vista, cargar, cargarCerrada };
}

beforeEach(() => {
  mocks.get.mockReset();
  localStorage.clear();
});

const grupo = (p: Partial<RestockGroup> = {}): RestockGroup => ({
  key: 'pla|amarillo',
  label: 'PLA Amarillo',
  status: 'LOW',
  total: 3,
  running: 1,
  purchased: 6,
  brands: ['Creality'],
  ...p,
});

describe('Hay que reponer — con el pronóstico', () => {
  it('dice cuánto se gasta, cuánto queda y para cuántos días alcanza', async () => {
    const { cargar, container } = montar({
      restock: [grupo({ pronostico: { porMes: 3, meses: 3, quedan: 1.6, dias: 16 } })],
    });
    await cargar();
    const texto = container.textContent ?? '';
    expect(texto).toMatch(/~3 rollos\/mes · te quedan 1,6 · alcanza para ~16 días/);
    // Con el pronóstico, el «te quedan 3» en rollos enteros sobra: serían dos números para lo mismo.
    expect(texto).not.toMatch(/te quedan 3 /);
    expect(texto).not.toMatch(/\(según/);
  });

  it('con menos de 3 meses lo dice', async () => {
    const { cargar, container } = montar({
      restock: [grupo({ pronostico: { porMes: 0.7, meses: 1, quedan: 0.1, dias: 4 } })],
    });
    await cargar();
    expect(container.textContent ?? '').toMatch(/~0,7 rollos\/mes · te quedan 0,1 · alcanza para ~4 días \(según 1 mes\)/);
  });

  it('un color agotado no dice «te quedan»', async () => {
    const { cargar, container } = montar({
      restock: [grupo({ status: 'OUT', total: 0, running: 0, pronostico: { porMes: 2, meses: 2, quedan: 0, dias: 0 } })],
    });
    await cargar();
    const texto = container.textContent ?? '';
    expect(texto).toMatch(/~2 rollos\/mes \(según 2 meses\)/);
    expect(texto).not.toMatch(/te quedan|alcanza/);
  });

  it('sin consumo en esos meses lo dice en vez de inventar días', async () => {
    const { cargar, container } = montar({
      restock: [grupo({ pronostico: { porMes: 0, meses: 2, quedan: 1, dias: null } })],
    });
    await cargar();
    expect(container.textContent ?? '').toMatch(/Sin consumo en los últimos 2 meses · te queda 1/);
  });

  it('el pedido avisa que cubre un mes de consumo', async () => {
    const { cargar } = montar({
      restock: [grupo({ pronostico: { porMes: 3, meses: 3, quedan: 0.5, dias: 5 } })],
    });
    await cargar();
    expect(screen.getByText(/lo que te falta para un mes de consumo/)).toBeInTheDocument();
  });
});

describe('Hay que reponer — agotado y sin consumo', () => {
  it('no dice «sin consumo»: no había qué gastar', async () => {
    const { cargar, container } = montar({
      restock: [grupo({ status: 'OUT', total: 0, running: 0, pronostico: { porMes: 0, meses: 1, quedan: 0, dias: null } })],
    });
    await cargar();
    expect(container.textContent ?? '').toMatch(/PLA Amarillo/);
    expect(container.textContent ?? '').not.toMatch(/Sin consumo/);
  });
});

describe('Hay que reponer — sin pronóstico (como antes)', () => {
  it('sigue con los rollos enteros y el rollo fijo del pedido', async () => {
    const { cargar, container } = montar({ restock: [grupo()] });
    await cargar();
    const texto = container.textContent ?? '';
    expect(texto).toMatch(/te quedan 3/);
    expect(texto).not.toMatch(/~[\d,]+ rollos?\/mes/);
    expect(screen.getByText(/a un rollo y al último precio que pagaste/)).toBeInTheDocument();
  });
});

/**
 * ACORDEÓN (pedido del dueño, 2026-12-01): con 30-40 colores la lista empujaba todo
 * lo demás. Cerrada tiene que seguir diciendo CUÁNTOS hay de cada grupo y dejar armar
 * el pedido; el detalle aparece al abrirla.
 */
describe('Lista de reposición — acordeón', () => {
  const tres = () => [
    grupo({ key: 'a', label: 'PLA Rojo', status: 'OUT', total: 0, running: 0 }),
    grupo({ key: 'b', label: 'PLA Verde', status: 'OUT', total: 0, running: 0 }),
    grupo({ key: 'c', label: 'PLA Azul', status: 'LOW' }),
  ];
  const boton = () => screen.getByRole('button', { name: /Lista de reposición/ });

  it('arranca cerrada, sin el detalle, pero con los conteos de cada grupo', async () => {
    const { cargarCerrada } = montar({ restock: tres() });
    await cargarCerrada();
    expect(boton()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: /Detalle de la lista/ })).toBeNull();
    const resumen = screen.getByRole('list', { name: 'Resumen de la lista' });
    expect(within(resumen).getByText('Sin rollos').parentElement).toHaveTextContent('Sin rollos2');
    expect(within(resumen).getByText('Por acabarse').parentElement).toHaveTextContent('Por acabarse1');
    expect(within(resumen).getByText('Conviene reponer').parentElement).toHaveTextContent('Conviene reponer0');
  });

  it('cerrada deja armar el pedido igual', async () => {
    // `grupo()` es el que tiene ficha en el stock falso: con él la propuesta no sale vacía.
    const { cargarCerrada } = montar({ restock: [grupo()] });
    await cargarCerrada();
    expect(screen.getByRole('button', { name: /Armar pedido con lo que falta/ })).toBeInTheDocument();
  });

  it('al tocarla se abre con el detalle, y al volver a tocarla se cierra', async () => {
    const { cargarCerrada } = montar({ restock: tres() });
    await cargarCerrada();
    fireEvent.click(boton());
    expect(boton()).toHaveAttribute('aria-expanded', 'true');
    const region = screen.getByRole('region', { name: /Detalle de la lista/ });
    expect(boton()).toHaveAttribute('aria-controls', region.id);
    expect(within(region).getByText('PLA Rojo')).toBeInTheDocument();
    expect(within(region).getByText('PLA Azul')).toBeInTheDocument();
    fireEvent.click(boton());
    expect(boton()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: /Detalle de la lista/ })).toBeNull();
  });
});
