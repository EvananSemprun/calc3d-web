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

const PRODUCTO = {
  id: 'p1', slug: 'llavero', name: 'Nuestro Infinito', kind: 'PHYSICAL',
  summary: null, description: null, priceUsd: '10.0000', compareAtUsd: null,
  leadTimeDays: null, minQty: 1, material: null, badge: null, custom: true, customRequired: false, customHint: null,
  specs: [], priceTiers: [], visible: true, position: 0, categoryId: null, category: null,
  productId: null, quoteId: null, costAtPublish: null, images: [], optionGroups: [],
  createdAt: '2026-01-01', updatedAt: '2026-01-01', recost: null, promoText: null,
};

let ficha: Record<string, unknown> = PRODUCTO;

function respuesta(url: string) {
  if (url === '/store/products/p1') return { data: ficha };
  if (url === '/store/categories') return { data: [] };
  if (url === '/store/products') return { data: [] };
  if (url === '/store/status') return { data: { storageReady: true } };
  if (url === '/settings') return { data: { currency: 'USD', locale: 'es-VE' } };
  return { data: null };
}

async function montar(extra: Record<string, unknown> = {}) {
  ficha = { ...PRODUCTO, ...extra };
  mocks.get.mockImplementation((url: string) => Promise.resolve(respuesta(url)));
  mocks.patch.mockResolvedValue({ data: PRODUCTO });
  mocks.writeText.mockResolvedValue(undefined);
  const { StoreProductDetailPage } = await import('@/pages/StoreProductDetail');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/store/p1']}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/store/:id" element={<StoreProductDetailPage />} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByDisplayValue('Nuestro Infinito');
}

const AYUDA = 'Ej.: iniciales Y y J, texto 31/01/2026, rojo con blanco';
const personalizable = () => screen.getByRole('switch', { name: /Se puede personalizar/ });
const obligatoria = () => screen.queryByRole('switch', { name: 'Personalización obligatoria' });
const ayuda = () => screen.queryByRole('textbox', { name: /Texto de ayuda del cuadro/ }) as HTMLInputElement;
const guardado = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
  return mocks.patch.mock.calls[0][1];
};

describe('StoreProductDetail — personalización obligatoria', () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
  });

  it('marcar la casilla y escribir la ayuda se guardan con la ficha', async () => {
    await montar();
    expect(obligatoria()).not.toBeChecked();
    fireEvent.click(obligatoria()!);
    fireEvent.change(ayuda(), { target: { value: AYUDA } });
    expect(await guardado()).toMatchObject({ custom: true, customRequired: true, customHint: AYUDA });
  });

  it('abre con lo que la ficha ya tenía, y guardar sin tocar no lo cambia', async () => {
    await montar({ customRequired: true, customHint: AYUDA });
    expect(obligatoria()).toBeChecked();
    expect(ayuda().value).toBe(AYUDA);
    expect(await guardado()).toMatchObject({ customRequired: true, customHint: AYUDA });
  });

  it('una ficha opcional se guarda opcional y sin ayuda', async () => {
    await montar();
    expect(await guardado()).toMatchObject({ customRequired: false, customHint: null });
  });

  it('si el producto no se puede personalizar, ni aparecen ni se guardan', async () => {
    await montar({ customRequired: true, customHint: AYUDA });
    fireEvent.click(personalizable());
    expect(obligatoria()).toBeNull();
    expect(ayuda()).toBeNull();
    expect(await guardado()).toMatchObject({ custom: false, customRequired: false });
  });
});
