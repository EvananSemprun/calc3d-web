import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
  exito: vi.fn(),
  error: vi.fn(),
  writeText: vi.fn(),
}));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: mocks.post, delete: mocks.del },
  apiErrorMessage: () => 'falló',
}));
vi.mock('@/components/toast', () => ({
  notify: { success: mocks.exito, error: mocks.error, info: vi.fn() },
  Toaster: () => null,
}));

const producto = (id: string, name: string, promoText: string | null) => ({
  id, slug: id, name, kind: 'PHYSICAL', summary: null, description: null,
  priceUsd: '2.5000', compareAtUsd: null, leadTimeDays: null, minQty: 1, material: null,
  badge: null, custom: false, specs: [], priceTiers: [], visible: true, position: 0,
  categoryId: null, category: null, productId: null, quoteId: null, costAtPublish: null,
  images: [], optionGroups: [], createdAt: '2026-01-01', updatedAt: '2026-01-01', recost: null,
  promoText,
});

const PRODUCTOS = [
  producto('llavero', 'Llavero', '🔑 {nombre} a {precio} · {enlace}'),
  producto('peluche', 'Peluche', null),
];

function respuesta(url: string) {
  if (url === '/store/products') return { data: PRODUCTOS };
  if (url === '/store/categories') return { data: [] };
  if (url === '/store/status') return { data: { storageReady: true } };
  if (url === '/settings') return { data: { currency: 'USD', locale: 'es-VE' } };
  return { data: null };
}

async function montar() {
  mocks.get.mockImplementation((url: string) => Promise.resolve(respuesta(url)));
  const { StorePage } = await import('@/pages/Store');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/store']}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/store" element={<StorePage />} />
              <Route path="/store/:id" element={<p>FICHA ABIERTA</p>} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Peluche');
}

describe('Tienda — copiar el texto de promoción desde la tarjeta', () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: mocks.writeText },
      configurable: true,
    });
  });

  it('copia el texto RELLENADO (precio y enlace), avisa y no abre la ficha', async () => {
    mocks.writeText.mockResolvedValue(undefined);
    await montar();
    const boton = screen.getByRole('button', { name: 'Copiar el texto de promoción de Llavero' });
    // SIEMPRE visible: sin clases que lo escondan hasta el hover (en una tableta táctil
    // `sm:` es un ancho, no un mouse). jsdom no aplica CSS: se mira la clase.
    expect(boton.className).not.toMatch(/opacity-0/);
    fireEvent.click(boton);
    await waitFor(() =>
      expect(mocks.writeText).toHaveBeenCalledWith(
        '🔑 Llavero a $2,50 · https://bananolab-3d.com/producto/llavero',
      ),
    );
    await waitFor(() => expect(mocks.exito).toHaveBeenCalledWith('Texto copiado'));
    // El botón vive sobre la tarjeta, que es un enlace: tocarlo NO tiene que navegar.
    expect(screen.queryByText('FICHA ABIERTA')).toBeNull();
    expect(screen.getByText('Peluche')).toBeTruthy();
  });

  it('una ficha sin texto de promoción no lleva el botón', async () => {
    await montar();
    expect(
      screen.queryByRole('button', { name: 'Copiar el texto de promoción de Peluche' }),
    ).toBeNull();
  });

  it('si el portapapeles falla, lo dice en vez de callarse', async () => {
    mocks.writeText.mockRejectedValue(new Error('denegado'));
    await montar();
    fireEvent.click(
      screen.getByRole('button', { name: 'Copiar el texto de promoción de Llavero' }),
    );
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('No se pudo copiar el texto'));
    expect(mocks.exito).not.toHaveBeenCalled();
  });
});
