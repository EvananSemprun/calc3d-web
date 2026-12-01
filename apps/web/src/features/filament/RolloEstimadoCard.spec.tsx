import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Configuración → Filamento → Rollo empezado sin pesar (fase 2, 2026-12-01).
 * La pantalla trabaja en PORCENTAJE y el servidor guarda FRACCIÓN: la conversión es
 * lo que puede salir mal (un 50 mandado tal cual valuaría cada rollo como 50 rollos).
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

vi.mock('@/components/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  Toaster: () => null,
}));

const { RolloEstimadoCard } = await import('@/features/filament/RolloEstimadoCard');

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RolloEstimadoCard />
    </QueryClientProvider>,
  );
}

describe('RolloEstimadoCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: { filamentoEstimadoEnUso: 0.5, filamentoEstimadoPorAcabarse: 0.15 } });
    mocks.patch.mockResolvedValue({ data: {} });
  });

  it('muestra las fracciones guardadas como porcentaje', async () => {
    montar();
    expect(await screen.findByDisplayValue('50')).toBeInTheDocument();
    expect(screen.getByDisplayValue('15')).toBeInTheDocument();
  });

  it('guarda en FRACCIÓN: 40 % y 10 % viajan como 0.4 y 0.1', async () => {
    montar();
    const enUso = await screen.findByLabelText(/En uso/);
    fireEvent.change(enUso, { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/Por acabarse/), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith('/settings', {
        filamentoEstimadoEnUso: 0.4,
        filamentoEstimadoPorAcabarse: 0.1,
      }),
    );
  });

  it('no deja guardar más de 100 %', async () => {
    montar();
    fireEvent.change(await screen.findByLabelText(/En uso/), { target: { value: '150' } });
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('dice que el peso manda y que un mes ya cerrado no cambia', async () => {
    const { container } = montar();
    await screen.findByDisplayValue('50');
    expect(container.textContent).toMatch(/el peso, si está, manda/i);
    expect(container.textContent).toMatch(/mes ya cerrado no cambia/i);
  });
});
