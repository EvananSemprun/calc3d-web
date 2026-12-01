import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/overlays';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { SugerirDescontinuar } = await import('@/features/filament/SugerirDescontinuar');

const SIN_USO = [
  { materialId: 'm1', name: 'PLA Sunlu Biege', brand: 'Sunlu', color: 'Biege' },
  { materialId: 'm2', name: 'PETG Rojo', brand: 'Creality', color: 'Rojo' },
];

function montar(sinUso = SIN_USO) {
  mocks.get.mockImplementation(async (url: string) =>
    url === '/filament/summary' ? { data: { month: '2026-11', complete: true, sinUso } } : { data: null },
  );
  mocks.patch.mockResolvedValue({ data: { updated: 1 } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <SugerirDescontinuar month="2026-11" />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(async () => {
  await act(async () => {});
  mocks.get.mockReset();
  mocks.patch.mockReset();
});

describe('SugerirDescontinuar', () => {
  it('no dibuja nada con sinUso vacío', async () => {
    const { container } = montar([]);
    await act(async () => {});
    expect(container.textContent).toBe('');
  });

  it('lista las fichas con casillas marcadas', async () => {
    montar();
    expect(await screen.findByText(/Estas 2 fichas no se usan desde hace 3 meses/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /PLA Sunlu Biege/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: /PETG Rojo/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('desmarcar una la saca del lote', async () => {
    montar();
    fireEvent.click(await screen.findByRole('checkbox', { name: /PETG Rojo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Descontinuar (1)' }));
    await act(async () => {});
    expect(mocks.patch).toHaveBeenCalledWith('/materials/status/batch', { ids: ['m1'], status: 'DISCONTINUED' });
  });
});
