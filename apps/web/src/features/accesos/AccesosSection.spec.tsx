/** ACCESOS: tokens de solo lectura. El token completo se ve UNA vez. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  apiErrorMessage: () => 'falló',
}));
const { AccesosSection } = await import('./AccesosSection');

const TOKEN = 'token-de-mentira-completo';
const fila = (over: Record<string, unknown> = {}) => ({
  id: 't1', name: 'Reporte', prefix: 'c3d_abc', createdAt: '2026-12-01T15:00:00.000Z', lastUsedAt: null, revokedAt: null, ...over,
});

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({
    data: [fila(), fila({ id: 't2', name: 'Viejo', lastUsedAt: '2026-12-05T15:00:00.000Z', revokedAt: '2026-12-06T15:00:00.000Z' })],
  });
  mocks.post.mockReset().mockResolvedValue({ data: { ...fila({ id: 't3', name: 'Hoja' }), token: TOKEN } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider><ConfirmProvider><AccesosSection /></ConfirmProvider></TooltipProvider>
    </QueryClientProvider>,
  );
});
const deLaLista = async (nombre: string) => (await screen.findByText(nombre)).closest('li') as HTMLElement;

describe('Accesos', () => {
  it('muestra nombre, prefijo, creación, último uso y estado; un revocado no se revoca otra vez', async () => {
    const activo = await deLaLista('Reporte');
    expect(activo).toHaveTextContent(/c3d_abc/);
    expect(activo).toHaveTextContent(/Creado: 1\/12\/26/);
    expect(activo).toHaveTextContent(/Último uso: nunca/);
    const viejo = await deLaLista('Viejo');
    expect(viejo).toHaveTextContent(/Revocado/);
    expect(within(viejo).queryByRole('button')).toBeNull();
  });

  it('el token creado se muestra una vez y al cerrar ya no está en ninguna parte', async () => {
    await deLaLista('Reporte');
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo token' }));
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Hoja' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear token' }));
    expect(await screen.findByDisplayValue(TOKEN)).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/api-tokens', { name: 'Hoja' });
    expect(screen.getByText(/No se vuelve a mostrar: guárdalo ahora\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ya lo guardé' }));
    await waitFor(() => expect(screen.queryByDisplayValue(TOKEN)).toBeNull());
    expect(document.body.innerHTML).not.toContain(TOKEN);
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo token' }));
    expect(screen.queryByDisplayValue(TOKEN)).toBeNull();
  });

  it('revocar pide confirmar y llama al servidor', async () => {
    await deLaLista('Reporte');
    fireEvent.click(screen.getByRole('button', { name: 'Revocar Reporte' }));
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Revocar' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/api-tokens/t1/revoke'));
  });
});
