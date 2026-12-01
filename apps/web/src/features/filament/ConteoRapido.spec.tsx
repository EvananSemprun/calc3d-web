import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StockCountRow } from '@calc3d/shared';
import { TooltipProvider } from '@/components/overlays';

/**
 * EL MODO «CONTAR UNA POR UNA» (2026-11-30). Lo que se prueba acá es el CABLEADO:
 * que cada toque escriba en el MISMO borrador que la tabla y avance, que «Igual» no
 * arrastre el peso, y que lo ya escrito en la tabla aparezca como respuesta.
 * Se mockea `@/lib/api` y nada más.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { ConteoRapido } = await import('@/features/filament/ConteoRapido');

const MES = '2026-11';
const CLAVE = `filament:stock:draft:${MES}`;

const fila = (over: Partial<StockCountRow> & { materialId: string; name: string }): StockCountRow => ({
  type: 'PLA',
  brand: 'Creality',
  color: 'Amarillo',
  status: 'ACTIVE',
  sealed: 0,
  inUse: 0,
  running: 0,
  total: 0,
  needsBrandCheck: false,
  counted: false,
  canDelete: false,
  exhausted: false,
  previous: null,
  carretesPrevios: null,
  gramosPrevios: null,
  pesosGuardados: { inUse: null, running: null },
  lastRollPrice: 20,
  received: null,
  ...over,
});

/** Amarillo va antes que Blanco (orden de la tabla: tipo + color). */
const FILAS = [
  fila({
    materialId: 'm1',
    name: 'PLA Amarillo',
    color: 'Amarillo',
    previous: { sealed: 2, inUse: 1, running: 0 },
    gramosPrevios: { inUse: 600, running: null },
  }),
  fila({ materialId: 'm2', name: 'PLA Blanco', color: 'Blanco', brand: 'Bambu' }),
];

function montar(filas = FILAS, cerrado = false) {
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/filament/stock') return { data: filas };
    if (url === '/filament/stock/status') {
      return {
        data: {
          month: MES,
          closed: cerrado,
          closedAt: cerrado ? '2026-11-30T12:00:00.000Z' : null,
          reopenedAt: null,
          canClose: true,
          closableFrom: '2026-11-30',
          rollosSinPesar: 0,
        },
      };
    }
    if (url === '/settings/carretes') return { data: [] };
    return { data: null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[`/filament/stock/rapido?mes=${MES}`]}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConteoRapido />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const borrador = () => JSON.parse(localStorage.getItem(CLAVE) ?? 'null');

afterEach(() => {
  localStorage.clear();
  mocks.get.mockReset();
});

describe('ConteoRapido: una ficha por vez', () => {
  it('muestra la primera ficha con lo que cerró el mes pasado', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'PLA Amarillo' })).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();
    expect(screen.getByText(/Cerró octubre: 2 sin abrir · 1 en uso/)).toBeTruthy();
    expect(screen.getByText(/Pesado el mes pasado: 600 g/)).toBeTruthy();
  });

  it('tocar «1 en uso» guarda en el borrador compartido y pasa a la siguiente', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: '1 en uso' }));
    expect(borrador().valores.m1).toEqual({ sealed: 0, inUse: 1, running: 0 });
    expect(borrador().respondidas).toEqual(['m1']);
    expect(await screen.findByRole('heading', { name: 'PLA Blanco' })).toBeTruthy();
  });

  it('«Igual que el mes pasado» no aparece si no hay previous', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Saltar' }));
    await screen.findByRole('heading', { name: 'PLA Blanco' });
    expect(screen.queryByRole('button', { name: 'Igual que el mes pasado' })).toBeNull();
  });

  it('«Igual» copia las cantidades y NO el peso del mes pasado', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Igual que el mes pasado' }));
    expect(borrador().valores.m1).toEqual({ sealed: 2, inUse: 1, running: 0 });
    expect(borrador().pesos?.m1?.inUse?.balanza ?? 0).toBe(0);
  });

  it('lo escrito en la tabla aparece como lo anotado de esa ficha', async () => {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ reopenedAt: null, valores: { m1: { sealed: 0, inUse: 0, running: 1 } }, pesos: {} }),
    );
    montar();
    await screen.findByRole('heading', { name: 'PLA Amarillo' });
    expect(screen.getByText('Anotado: 1 por acabarse')).toBeTruthy();
  });

  it('Atrás vuelve a la ficha anterior con su respuesta marcada', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: '1 sin abrir' }));
    await screen.findByRole('heading', { name: 'PLA Blanco' });
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(await screen.findByRole('heading', { name: 'PLA Amarillo' })).toBeTruthy();
    expect(screen.getByText('Anotado: 1 sin abrir')).toBeTruthy();
  });

  it('«Otro…» deja escribir las tres cantidades y el peso', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Otro…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno · Sin abrir · PLA Amarillo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno · Sin abrir · PLA Amarillo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno · En uso · PLA Amarillo' }));
    fireEvent.change(screen.getByLabelText('Peso en balanza (g) · En uso · PLA Amarillo'), { target: { value: '750' } });
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(borrador().valores.m1).toEqual({ sealed: 2, inUse: 1, running: 0 });
    expect(borrador().pesos.m1.inUse.balanza).toBe(750);
    expect(await screen.findByRole('heading', { name: 'PLA Blanco' })).toBeTruthy();
  });

  it('un mes cerrado no deja contar', async () => {
    montar(FILAS, true);
    expect(await screen.findByText(/El conteo de noviembre ya está cerrado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '1 en uso' })).toBeNull();
  });
});

// Evita el aviso de act() de las consultas que resuelven después de terminar un test.
afterEach(async () => {
  await act(async () => {});
});
