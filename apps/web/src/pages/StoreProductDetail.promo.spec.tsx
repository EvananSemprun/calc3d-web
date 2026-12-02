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
  id: 'p1', slug: 'llavero', name: 'Llavero', kind: 'PHYSICAL',
  summary: null, description: null, priceUsd: '10.0000', compareAtUsd: null,
  leadTimeDays: null, minQty: 1, material: null, badge: null, custom: false,
  specs: [], priceTiers: [], visible: true, position: 0, categoryId: null, category: null,
  productId: null, quoteId: null, costAtPublish: null, images: [], optionGroups: [],
  createdAt: '2026-01-01', updatedAt: '2026-01-01', recost: null, promoText: null,
};

function respuesta(url: string) {
  if (url === '/store/products/p1') return { data: PRODUCTO };
  if (url === '/store/categories') return { data: [] };
  if (url === '/store/products') return { data: [] };
  if (url === '/store/status') return { data: { storageReady: true } };
  if (url === '/settings') return { data: { currency: 'USD', locale: 'es-VE' } };
  return { data: null };
}

async function montar() {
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
  await screen.findByDisplayValue('Llavero');
}

const base = () =>
  screen.getByRole('textbox', { name: 'Texto de promoción (WhatsApp)' }) as HTMLTextAreaElement;
const vistaPrevia = () =>
  screen.getByRole('textbox', { name: 'Vista previa (solo para esta copia)' }) as HTMLTextAreaElement;

describe('StoreProductDetail — texto de promoción', () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: mocks.writeText },
      configurable: true,
    });
  });

  it('la vista previa muestra los datos ya rellenados', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: '{nombre} a {precio}' } });
    // Un precio entero sale sin decimales (shared 0.113.0).
    expect(vistaPrevia().value).toBe('Llavero a $10');
  });

  it('el texto base se guarda con la ficha', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: '{nombre} a {precio}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith(
        '/store/products/p1',
        expect.objectContaining({ promoText: '{nombre} a {precio}' }),
      ),
    );
  });

  it('el menú «Insertar» ofrece los seis datos, con los tres nuevos', async () => {
    await montar();
    for (const dato of ['nombre', 'precio', 'tramos', 'opciones', 'dias', 'enlace']) {
      expect(screen.getByRole('button', { name: `{${dato}}` })).toBeTruthy();
    }
  });

  it('el botón de un dato lo inserta donde está el cursor', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: 'A B' } });
    base().setSelectionRange(1, 1);
    fireEvent.click(screen.getByRole('button', { name: '{precio}' }));
    expect(base().value).toBe('A{precio} B');
  });

  it('un dato que no entra en los 2000 caracteres NO se inserta, y lo dice', async () => {
    await montar();
    // 1993 + «{precio}» (8) = 2001: pasa el tope por uno.
    const pasado = 'x'.repeat(1993);
    fireEvent.change(base(), { target: { value: pasado } });
    base().setSelectionRange(1993, 1993);
    fireEvent.click(screen.getByRole('button', { name: '{precio}' }));
    expect(base().value).toBe(pasado);
    expect(screen.getByText(/Ese dato no entra/)).toBeTruthy();
  });

  it('un dato que deja el texto justo en 2000 SÍ se inserta', async () => {
    await montar();
    const justo = 'x'.repeat(1992);
    fireEvent.change(base(), { target: { value: justo } });
    base().setSelectionRange(1992, 1992);
    fireEvent.click(screen.getByRole('button', { name: '{precio}' }));
    expect(base().value).toBe(justo + '{precio}');
    expect(screen.queryByText(/Ese dato no entra/)).toBeNull();
  });

  it('un dato desconocido avisa en ámbar (no bloquea)', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: 'a {precios}' } });
    expect(screen.getByText(/\{precios\} no es un dato conocido/)).toBeTruthy();
  });

  it('editar la vista previa NO cambia el texto que se guarda, y «Copiar» copia lo editado', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: '{nombre} a {precio}' } });
    fireEvent.change(vistaPrevia(), { target: { value: 'Llavero a $10,00 ¡solo hoy!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    await waitFor(() =>
      expect(mocks.writeText).toHaveBeenCalledWith('Llavero a $10,00 ¡solo hoy!'),
    );
    await waitFor(() => expect(mocks.exito).toHaveBeenCalledWith('Texto copiado'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith(
        '/store/products/p1',
        expect.objectContaining({ promoText: '{nombre} a {precio}' }),
      ),
    );
  });

  it('cambiar el texto base vuelve a rellenar la vista previa', async () => {
    await montar();
    fireEvent.change(base(), { target: { value: '{nombre}' } });
    fireEvent.change(vistaPrevia(), { target: { value: 'retocado' } });
    fireEvent.change(base(), { target: { value: '{precio}' } });
    expect(vistaPrevia().value).toBe('$10');
  });

  it('vaciar el texto lo guarda como null', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith(
        '/store/products/p1',
        expect.objectContaining({ promoText: null }),
      ),
    );
  });
});
