import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

/**
 * PUBLICAR SIN ENTRAR A LA FICHA (pedido del dueño, 2026-12-01):
 * - cada tarjeta tiene su interruptor «Publicado / Borrador»;
 * - con una categoría elegida, «Publicar todo» / «Ocultar todo» actúan sobre ella y sus
 *   hijas, y la confirmación dice cuántos cambian y cuántos ocultos se van a publicar.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn(), del: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: mocks.post, delete: mocks.del },
  apiErrorMessage: () => 'falló',
}));

const cat = (id: string, name: string, position: number, parentId: string | null) => ({
  id, name, slug: id, position, parentId,
});

const producto = (id: string, name: string, categoryId: string | null, visible: boolean) => ({
  id, slug: id, name, kind: 'PHYSICAL', summary: null, description: null,
  priceUsd: '10.0000', compareAtUsd: null, leadTimeDays: null, minQty: 1, material: null,
  badge: null, custom: false, specs: [], priceTiers: [], visible, position: 0,
  categoryId, category: categoryId ? { id: categoryId, name: 'x', slug: 'x' } : null,
  productId: null, quoteId: null, costAtPublish: null, images: [], optionGroups: [],
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
});

const CATEGORIAS = [cat('nav', 'Navidad', 0, null), cat('arb', 'Árboles', 0, 'nav'), cat('zel', 'Zelda', 1, null)];
const PRODUCTOS = [
  producto('p1', 'Estrella', 'nav', true),
  producto('p2', 'Pino', 'arb', false),
  producto('p3', 'Reno', 'nav', false),
  producto('p4', 'Escudo', 'zel', true),
];

function respuesta(url: string) {
  if (url === '/store/products') return { data: PRODUCTOS };
  if (url === '/store/categories') return { data: CATEGORIAS };
  if (url === '/store/status') return { data: { storageReady: true } };
  if (url === '/settings') return { data: { currency: 'USD', locale: 'es-VE' } };
  return { data: null };
}

async function montar() {
  mocks.get.mockImplementation((url: string) => Promise.resolve(respuesta(url)));
  mocks.patch.mockResolvedValue({ data: {} });
  mocks.post.mockResolvedValue({ data: { cambiados: 2 } });
  const { StorePage } = await import('@/pages/Store');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TooltipProvider>
          <ConfirmProvider>
            <StorePage />
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Escudo');
}

async function elegirCategoria(nombre: RegExp) {
  fireEvent.keyDown(await screen.findByRole('combobox', { name: 'Categoría' }), { key: 'Enter' });
  fireEvent.click((await screen.findAllByRole('option')).find((o) => nombre.test(o.textContent ?? ''))!);
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.patch.mockReset();
  mocks.post.mockReset();
});

describe('Tienda — publicar desde la tarjeta', () => {
  it('cada tarjeta tiene un interruptor que dice su estado', async () => {
    await montar();
    expect(screen.getByRole('switch', { name: 'Publicar Estrella' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Publicar Pino' })).toHaveAttribute('aria-checked', 'false');
  });

  it('tocar el de un borrador lo publica, mandando SOLO `visible`', async () => {
    await montar();
    fireEvent.click(screen.getByRole('switch', { name: 'Publicar Pino' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/store/products/p2', { visible: true }));
  });

  it('tocar el de uno publicado lo pasa a borrador', async () => {
    await montar();
    fireEvent.click(screen.getByRole('switch', { name: 'Publicar Estrella' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/store/products/p1', { visible: false }));
  });

  it('el interruptor NO está dentro del enlace a la ficha (tocarlo no la abre)', async () => {
    await montar();
    expect(screen.getByRole('switch', { name: 'Publicar Pino' }).closest('a')).toBeNull();
  });
});

describe('Tienda — prender o apagar una categoría', () => {
  it('sin categoría elegida no hay botones de categoría', async () => {
    await montar();
    expect(screen.queryByRole('button', { name: /Publicar todo/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ocultar todo/ })).toBeNull();
  });

  it('con una madre elegida, cuenta también a sus hijas', async () => {
    await montar();
    await elegirCategoria(/^Navidad/);
    // Navidad: Estrella (publicado) + Reno (oculto) + Pino en Árboles (oculto).
    expect(screen.getByRole('button', { name: /Publicar todo \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ocultar todo \(1\)/ })).toBeInTheDocument();
  });

  it('publicar todo avisa cuántos ocultos va a publicar y, al confirmar, llama al servidor', async () => {
    await montar();
    await elegirCategoria(/^Navidad/);
    fireEvent.click(screen.getByRole('button', { name: /Publicar todo/ }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(dialogo).toHaveTextContent(/2 productos que hoy están en borrador/);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Publicar todo' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/store/categories/nav/visibility', { visible: true }),
    );
  });

  it('cancelar no toca nada', async () => {
    await montar();
    await elegirCategoria(/^Navidad/);
    fireEvent.click(screen.getByRole('button', { name: /Ocultar todo/ }));
    const dialogo = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('con un solo producto, el aviso habla en singular', async () => {
    await montar();
    await elegirCategoria(/Árboles/);
    fireEvent.click(screen.getByRole('button', { name: /Publicar todo/ }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Se va a publicar 1 producto que hoy está en borrador.',
    );
  });

  it('ocultar en plural con la madre: «dejan de verse» y avisa de las subcategorías', async () => {
    await montar();
    await elegirCategoria(/^Navidad/);
    fireEvent.click(screen.getByRole('button', { name: /Ocultar todo/ }));
    // Solo Estrella está publicado: singular, y Navidad tiene hijas.
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      '1 producto deja de verse en la tienda, contando sus subcategorías. Pasa a borrador',
    );
  });

  it('ocultar todo en una hija actúa solo sobre ella', async () => {
    await montar();
    await elegirCategoria(/Árboles/);
    // Árboles solo tiene a Pino, que ya está oculto: no hay nada que ocultar.
    expect(screen.getByRole('button', { name: /Ocultar todo \(0\)/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Publicar todo \(1\)/ })).toBeEnabled();
  });
});
