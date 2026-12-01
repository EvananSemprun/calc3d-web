import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StockCountRow, ValorDelInventario } from '@calc3d/shared';
import { TooltipProvider } from '@/components/overlays';

/**
 * CUÁNTO VALE EL FILAMENTO QUE QUEDA (2026-11-01).
 *
 * ⚠️ La cuenta ya está probada en `valor-inventario.spec.ts` (shared) y su
 * cableado en el servicio. Lo que ninguna de las dos puede ver es si la
 * PANTALLA dice lo que debe y NO dice lo que no debe.
 *
 * La regla es la contraria a la de la primera versión: el número YA NO se
 * estima. Vale lo que está medido; lo que no está medido vale 0 y se avisa.
 * Por eso la tarjeta no muestra rango ni porcentajes (eran fracciones
 * inventadas) y sí el aviso de cuántos rollos quedaron afuera.
 *
 * Se mockea `@/lib/api` y nada más.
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

function montar(opts: { cerrado?: boolean; valor?: ValorDelInventario; sinPesar?: number } = {}) {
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
          restock: [],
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
  const cargar = async () => {
    if (cerrado) await screen.findByText('Rollos en total');
    else await screen.findByText(/Cuando cierres/);
    await act(async () => {});
  };
  return { ...vista, cargar };
}

beforeEach(() => {
  mocks.get.mockReset();
  localStorage.clear();
});

describe('Valor del filamento que queda', () => {
  it('muestra cuánto vale en dinero y de dónde sale', async () => {
    const { cargar } = montar();
    await cargar();
    expect(screen.getByText('$20.00')).toBeInTheDocument();
    expect(screen.getByText(/Sellados \$20\.00/)).toBeInTheDocument();
    expect(screen.getByText(/Abiertos pesados \$0\.00/)).toBeInTheDocument();
  });

  // Fase 2 (2026-12-01): un rollo abierto sin pesar va con su estimado, y la tarjeta lo
  // separa de lo medido para que nadie lea un estimado como una balanza.
  it('separa lo estimado de lo pesado: Sellados · Abiertos pesados · Abiertos estimados', async () => {
    const { cargar } = montar({ valor: { ...VALOR, abiertosPesados: 4, abiertosEstimados: 13, total: 37 } });
    await cargar();
    expect(screen.getByText('$37.00')).toBeInTheDocument();
    expect(screen.getByText(/Abiertos estimados \$13\.00/)).toBeInTheDocument();
  });

  it('dice que el precio es el promedio PAGADO, no la última compra', async () => {
    const { cargar, container } = montar();
    await cargar();
    expect(container.textContent ?? '').toMatch(/promedio de lo que pagaste/);
    expect(container.textContent ?? '').not.toMatch(/última compra/);
  });

  it('avisa cuántos rollos empezados van con un estimado', async () => {
    const { cargar } = montar({ valor: { ...VALOR, abiertosEstimados: 13, total: 33 } });
    await cargar();
    expect(screen.getByText(/6 rollo\(s\) empezado\(s\) van con un valor estimado/)).toBeInTheDocument();
  });

  // ⚠️ Un solo número de «sin pesar» por pantalla: el del estado del mes (el mismo del
  // encabezado). El `valor.rollosSinPesar` del resumen es otro cálculo del servidor.
  it('el número de la tarjeta es el del estado del mes, no el del resumen', async () => {
    const { cargar, container } = montar({ sinPesar: 4, valor: { ...VALOR, abiertosEstimados: 13, total: 33 } });
    await cargar();
    expect(screen.getByText(/4 rollo\(s\) empezado\(s\) van con un valor estimado/)).toBeInTheDocument();
    expect(container.textContent ?? '').not.toContain('99');
  });

  // Un cierre anterior a la fase 2: sus abiertos valen $0 y la tarjeta tiene que decirlo, con
  // la salida (re-cerrar el mes para estimarlos, o pesarlos).
  it('un cierre VIEJO (sin estimado) dice que valen $0 y cómo estimarlos', async () => {
    const { cargar, container } = montar({ sinPesar: 6 });
    await cargar();
    expect(screen.getByText(/6 rollo\(s\) empezado\(s\) valen \$0/)).toBeInTheDocument();
    expect(container.textContent ?? '').toMatch(/vuelve a cerrarlo/);
    expect(screen.queryByText(/van con un valor estimado/)).not.toBeInTheDocument();
  });

  it('sin rollos sin pesar no mete ese aviso', async () => {
    const { cargar } = montar({ sinPesar: 0 });
    await cargar();
    expect(screen.queryByText(/sin pesar|valor estimado/)).not.toBeInTheDocument();
  });

  // ⚠️ Desde la fase 2 SÍ hay estimado (decisión del dueño, 2026-11-30), pero es UNO y
  // congelado al cerrar: nada de rangos piso-techo. Y la tarjeta no escribe el % —el mes se
  // valuó con el % de SU cierre, que puede no ser el de Configuración hoy—.
  it('NO muestra un rango ni un porcentaje', async () => {
    const { cargar, container } = montar();
    await cargar();
    expect(screen.queryByText(/entre \$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d\s?%/)).not.toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(/\d(\.\d)? %/);
  });

  it('avisa de los rollos que no pudo valorar', async () => {
    const { cargar } = montar({ valor: { ...VALOR, sinPrecio: 3 } });
    await cargar();
    expect(screen.getByText(/3 rollo\(s\) sin precio/)).toBeInTheDocument();
  });

  it('sin rollos sin precio no mete ese aviso', async () => {
    const { cargar } = montar();
    await cargar();
    expect(screen.queryByText(/sin precio/)).not.toBeInTheDocument();
  });

  // ⚠️ Lo más importante: con el mes ABIERTO el conteo está a medio hacer, así
  // que cualquier plata que se muestre es inventada.
  it('con el mes abierto no muestra plata', async () => {
    const { cargar } = montar({ cerrado: false });
    await cargar();
    expect(screen.queryByText(/Valor del filamento/)).not.toBeInTheDocument();
  });
});
