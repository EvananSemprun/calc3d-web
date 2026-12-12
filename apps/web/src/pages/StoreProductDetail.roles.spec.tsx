/** LA FICHA Y LA VITRINA SEGÚN EL ROL. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Rol } from '@calc3d/shared';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { comoRol } from '@/test/rol';

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
}));

const { StorePage } = await import('@/pages/Store');
const { StoreProductDetailPage } = await import('@/pages/StoreProductDetail');

const producto = (visible: boolean, id = 'p1') => ({
  id, slug: 'llavero', name: 'Llavero', kind: 'PHYSICAL', summary: 'Un llavero', description: null,
  priceUsd: '10.0000', compareAtUsd: null, leadTimeDays: 2, minQty: 1, material: null, badge: null,
  custom: false, specs: [{ label: 'Peso', value: '12 g' }], priceTiers: [{ minQty: 10, unitPriceUsd: 8 }],
  visible, position: 0, categoryId: null, category: null, productId: null, quoteId: null,
  costAtPublish: null, promoText: null,
  images: [{ id: 'i1', url: 'x.png', alt: null, optionId: null, position: 0 }],
  optionGroups: [
    {
      id: 'g1', name: 'Tamaño', required: true, drivesPhoto: false,
      options: [
        { id: 'a', value: 'Chico', priceDeltaUsd: '0', swatchHex: null, leadTimeDays: null, images: [] },
        { id: 'b', value: 'Grande', priceDeltaUsd: '2', swatchHex: null, leadTimeDays: null, images: [] },
      ],
    },
  ],
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
});

async function montar(rol: Rol, ruta: string, visible = true) {
  comoRol(rol);
  mocks.patch.mockReset().mockResolvedValue({ data: producto(visible) });
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/store/products/p1') return { data: producto(visible) };
    if (url === '/store/products') return { data: [producto(visible), producto(false, 'p2')] };
    if (url === '/store/categories') return { data: [] };
    if (url === '/store/status') return { data: { storageReady: true } };
    return { data: null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[ruta]}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/store" element={<StorePage />} />
              <Route path="/store/:id" element={<StoreProductDetailPage />} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  if (ruta === '/store') await screen.findAllByText('Llavero');
  else await screen.findByDisplayValue('Llavero');
  return container;
}

const hay = (name: string | RegExp) => screen.queryAllByRole('button', { name }).length > 0;
const editable = (el: Element) => !el.matches(':disabled');
const campo = (valor: string) => editable(screen.getByDisplayValue(valor));
const porEtiqueta = (nombre: string | RegExp) => editable(screen.getAllByLabelText(nombre)[0]);

describe('La ficha según el rol', () => {
  it('Lector: ningún campo se puede editar y no hay con qué guardar', async () => {
    const c = await montar('READER', '/store/p1');
    const campos = [...c.querySelectorAll('input, textarea, [role=combobox], [role=switch]')];
    expect(campos.length).toBeGreaterThan(10);
    expect(campos.filter(editable)).toEqual([]);
    for (const boton of ['Guardar', /Borrar/, /Agregar/, /Quitar/, /Gestionar/, /Mover/]) {
      expect([String(boton), hay(boton)]).toEqual([String(boton), false]);
    }
    expect(screen.getAllByText('Publicado').length).toBeGreaterThan(0);
  });

  it('Operador en un PUBLICADO: edita el texto, no el precio ni la publicación', async () => {
    await montar('OPERATOR', '/store/p1');
    expect(hay('Guardar')).toBe(true);
    expect(campo('Llavero')).toBe(true);
    expect(campo('Un llavero')).toBe(true);
    expect(porEtiqueta(/Días de producción/)).toBe(true);
    expect(porEtiqueta('Nombre de la opción')).toBe(true);

    expect(porEtiqueta(/Precio de venta/)).toBe(false);
    expect(porEtiqueta(/Precio tachado/)).toBe(false);
    expect(porEtiqueta(/Cantidad mínima/)).toBe(false);
    expect(porEtiqueta('Precio por unidad')).toBe(false);
    expect(porEtiqueta('Recargo en dólares')).toBe(false);
    expect(screen.getAllByText(/El precio de un producto publicado lo cambia el Dueño/).length).toBeGreaterThan(0);

    expect(screen.queryByRole('switch', { name: /Publicado/ })).toBeNull();
    expect(hay(/^Borrar$/)).toBe(false);
    expect(hay(/Gestionar/)).toBe(false);
  });

  it('Operador en un BORRADOR: el precio sí es suyo; publicarlo, no', async () => {
    await montar('OPERATOR', '/store/p1', false);
    expect(porEtiqueta(/Precio de venta/)).toBe(true);
    expect(porEtiqueta('Recargo en dólares')).toBe(true);
    expect(screen.queryByRole('switch', { name: /Borrador/ })).toBeNull();
  });

  it('guardar un texto no manda ningún cambio de precio', async () => {
    await montar('OPERATOR', '/store/p1');
    fireEvent.change(screen.getByDisplayValue('Un llavero'), { target: { value: 'De PLA' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await vi.waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch.mock.calls[0][1]).toMatchObject({
      summary: 'De PLA', priceUsd: 10, minQty: 1, visible: true,
      priceTiers: [{ minQty: 10, unitPriceUsd: 8 }],
    });
  });

  it('Dueño: todo', async () => {
    await montar('OWNER', '/store/p1');
    expect(porEtiqueta(/Precio de venta/)).toBe(true);
    expect(screen.getByRole('switch', { name: /Publicado/ })).toBeInTheDocument();
    for (const boton of ['Guardar', /^Borrar$/, /Gestionar/]) expect(hay(boton)).toBe(true);
  });
});

describe('La vitrina según el rol', () => {
  it.each<[Rol, { nuevo: boolean; categorias: boolean; flash: boolean; publicar: boolean; mover: boolean }]>([
    ['OWNER', { nuevo: true, categorias: true, flash: true, publicar: true, mover: true }],
    ['OPERATOR', { nuevo: true, categorias: false, flash: false, publicar: false, mover: false }],
    ['READER', { nuevo: false, categorias: false, flash: false, publicar: false, mover: false }],
  ])('%s', async (rol, esperado) => {
    await montar(rol, '/store');
    expect({
      nuevo: hay('Nuevo producto'),
      categorias: hay('Categorías'),
      flash: hay('Flash Sale'),
      publicar: screen.queryAllByRole('switch').length > 0,
      mover: hay(/^Mover/),
    }).toEqual(esperado);
    // Sin interruptor, la tarjeta igual dice en qué estado está.
    expect(screen.getAllByText('Publicado').length).toBeGreaterThan(0);
  });
});
