import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StockCountRow } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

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
const { armarCierre } = await import('@/features/filament/borrador');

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

function montar(
  filas = FILAS,
  cerrado = false,
  {
    canClose = true,
    sinUso = [] as { materialId: string; name: string; brand: string | null; color: string | null }[],
    anteriorCerrado = true,
  } = {},
) {
  let cerradoAhora = cerrado;
  // Como el servidor: reactivar una ficha la devuelve ACTIVE en el próximo GET.
  let filasAhora = filas;
  mocks.post.mockImplementation(async () => {
    cerradoAhora = true;
    return { data: {} };
  });
  mocks.patch.mockImplementation(async (url: string) => {
    const id = url.split('/')[2];
    filasAhora = filasAhora.map((f) => (f.materialId === id ? { ...f, status: 'ACTIVE' as const } : f));
    return { data: {} };
  });
  mocks.get.mockImplementation(async (url: string, config?: { params?: { month?: string } }) => {
    if (url === '/filament/stock') return { data: filasAhora };
    if (url === '/filament/stock/status') {
      const delAnterior = config?.params?.month === '2026-10';
      return {
        data: {
          month: config?.params?.month ?? MES,
          closed: delAnterior ? anteriorCerrado : cerradoAhora,
          closedAt: cerradoAhora ? '2026-11-30T12:00:00.000Z' : null,
          reopenedAt: null,
          canClose,
          closableFrom: '2026-11-30',
          rollosSinPesar: 0,
        },
      };
    }
    if (url === '/settings/carretes') return { data: [] };
    if (url === '/filament/summary') return { data: { month: MES, complete: cerradoAhora, sinUso: cerradoAhora ? sinUso : [] } };
    return { data: null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[`/filament/stock/rapido?mes=${MES}`]}>
      <QueryClientProvider client={qc}>
        <ConfirmProvider>
          <TooltipProvider>
            <ConteoRapido />
          </TooltipProvider>
        </ConfirmProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const borrador = () => JSON.parse(localStorage.getItem(CLAVE) ?? 'null');

afterEach(() => {
  localStorage.clear();
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.patch.mockReset();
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

describe('ConteoRapido: el final del conteo', () => {
  const VERDE = fila({ materialId: 'm3', name: 'PLA Verde', color: 'Verde', status: 'DISCONTINUED' });
  const CON_VERDE = [...FILAS, VERDE];

  /** Responde las dos tarjetas: Amarillo «Igual», Blanco «1 sin abrir». */
  async function contarTodo() {
    fireEvent.click(await screen.findByRole('button', { name: 'Igual que el mes pasado' }));
    await screen.findByRole('heading', { name: 'PLA Blanco' });
    fireEvent.click(screen.getByRole('button', { name: '1 sin abrir' }));
  }

  it('al final pregunta por rollos que faltan', async () => {
    montar();
    await contarTodo();
    expect(await screen.findByText('¿Hay algún rollo que no esté en la lista?')).toBeTruthy();
    expect(screen.getByRole('link', { name: /regístralo como compra/ }).getAttribute('href')).toBe('/filament/compras');
  });

  it('reactivar una descontinuada la pasa a ACTIVE y la agrega al final', async () => {
    montar(CON_VERDE);
    await contarTodo();
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, falta uno' }));
    fireEvent.click(screen.getByRole('button', { name: /PLA Verde/ }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/materials/m3/status', { status: 'ACTIVE' }));
    expect(await screen.findByRole('heading', { name: 'PLA Verde' })).toBeTruthy();
  });

  it('el resumen lista solo lo que cambió', async () => {
    montar();
    await contarTodo();
    fireEvent.click(await screen.findByRole('button', { name: 'No, seguir' }));
    const resumen = await screen.findByRole('region', { name: 'Resumen del conteo' });
    expect(within(resumen).getByText('PLA Blanco')).toBeTruthy();
    expect(within(resumen).getByText('0 rollos → 1 sin abrir')).toBeTruthy();
    expect(within(resumen).queryByText('PLA Amarillo')).toBeNull();
    expect(within(resumen).getByText('1 sin cambios')).toBeTruthy();
  });

  it('Guardar y cerrar manda armarCierre con TODAS las filas', async () => {
    montar(CON_VERDE);
    await contarTodo();
    fireEvent.click(await screen.findByRole('button', { name: 'No, seguir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y cerrar' }));
    const dialogo = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar y cerrar' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    const esperado = armarCierre(
      CON_VERDE,
      { m1: { sealed: 2, inUse: 1, running: 0 }, m2: { sealed: 1, inUse: 0, running: 0 }, m3: { sealed: 0, inUse: 0, running: 0 } },
      {},
      [],
    );
    expect(mocks.post).toHaveBeenCalledWith('/filament/stock/close', { month: MES, counts: esperado });
  });

  it('antes del último día el botón está deshabilitado y dice desde cuándo', async () => {
    montar(FILAS, false, { canClose: false });
    await contarTodo();
    fireEvent.click(await screen.findByRole('button', { name: 'No, seguir' }));
    expect((await screen.findByRole('button', { name: 'Guardar y cerrar' })).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Se puede cerrar desde el 30.11/)).toBeTruthy();
  });

  it('tras cerrar muestra la sugerencia de descontinuar', async () => {
    montar(FILAS, false, { sinUso: [{ materialId: 'm9', name: 'PLA Viejo', brand: 'Sunlu', color: 'Gris' }] });
    await contarTodo();
    fireEvent.click(await screen.findByRole('button', { name: 'No, seguir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar y cerrar' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Guardar y cerrar' }));
    expect(await screen.findByText(/Listo: noviembre cerrado/)).toBeTruthy();
    expect(await screen.findByText(/no se usa desde hace 3 meses/)).toBeTruthy();
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });
});

describe('ConteoRapido: lo que encontró la revisión final (2026-12-01)', () => {
  it('«Cancelar» en «Otro…» descarta el peso escrito: no llega al borrador', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Otro…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno · En uso · PLA Amarillo' }));
    fireEvent.change(screen.getByLabelText('Peso en balanza (g) · En uso · PLA Amarillo'), { target: { value: '750' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: '1 en uso' }));
    expect(borrador().pesos?.m1?.inUse?.balanza ?? 0).toBe(0);
  });

  it('reactivar una ficha que vuelve ACTIVE en el refresco deja a la vista ESA ficha', async () => {
    // «Azul» se ordena ENTRE Amarillo y Blanco: si el refresco la mete en su lugar, el
    // índice queda apuntando a otra tarjeta.
    const AZUL = fila({ materialId: 'm4', name: 'PLA Azul', color: 'Azul', status: 'DISCONTINUED' });
    montar([...FILAS, AZUL]);
    fireEvent.click(await screen.findByRole('button', { name: 'Igual que el mes pasado' }));
    await screen.findByRole('heading', { name: 'PLA Blanco' });
    fireEvent.click(screen.getByRole('button', { name: '1 sin abrir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, falta uno' }));
    fireEvent.click(screen.getByRole('button', { name: /PLA Azul/ }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    // Deja que el refresco del stock llegue con la ficha ya ACTIVE.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(screen.getByRole('heading', { name: 'PLA Azul' })).toBeTruthy();
  });

  it('con el mes anterior SIN cerrar no dice «no estaba en ese conteo»', async () => {
    montar(FILAS, false, { anteriorCerrado: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Saltar' }));
    await screen.findByRole('heading', { name: 'PLA Blanco' });
    expect(screen.getByText(/Octubre no está cerrado: no hay con qué comparar/)).toBeTruthy();
    expect(screen.queryByText(/no estaba en ese conteo/)).toBeNull();
  });
});
