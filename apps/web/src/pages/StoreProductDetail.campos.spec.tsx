import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), exito: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => 'falló',
}));
vi.mock('@/components/toast', () => ({
  notify: { success: mocks.exito, error: mocks.error, info: vi.fn() },
  Toaster: () => null,
}));

const opcion = (id: string, value: string) => ({
  id, value, priceDeltaUsd: '0', swatchHex: null, leadTimeDays: null, images: [],
});
const base = { maxLength: null, options: [], hint: null, required: true, onlyFor: null };
const COLOR = { ...base, id: 'c1', label: 'Color 1', type: 'LIST', options: ['Rojo', 'Blanco'] };
const ENLACE = {
  ...base, id: 'u', label: 'Enlace', type: 'LINK', onlyFor: { group: 'Modelo', value: 'Canción' },
};
const PRODUCTO = {
  id: 'p1', slug: 'par', name: 'Par de llaveros', kind: 'PHYSICAL',
  summary: null, description: null, priceUsd: '3.0000', compareAtUsd: null,
  leadTimeDays: null, minQty: 1, material: null, badge: null,
  custom: true, customRequired: true, customHint: 'Ej.: rojo', customFields: [], customPhoto: true,
  specs: [], priceTiers: [], visible: true, position: 0, categoryId: null, category: null,
  productId: null, quoteId: null, costAtPublish: null, images: [],
  optionGroups: [
    { id: 'g', name: 'Modelo', required: true, drivesPhoto: false, options: [opcion('o1', 'Gatitos'), opcion('o2', 'Canción')] },
  ],
  createdAt: '2026-01-01', updatedAt: '2026-01-01', recost: null, promoText: null,
};

async function montar(extra: Record<string, unknown> = {}) {
  const ficha = { ...PRODUCTO, ...extra };
  mocks.get.mockImplementation((url: string) => {
    if (url === '/store/products/p1') return Promise.resolve({ data: ficha });
    if (url === '/store/categories' || url === '/store/products') return Promise.resolve({ data: [] });
    if (url === '/store/status') return Promise.resolve({ data: { storageReady: true } });
    if (url === '/settings') return Promise.resolve({ data: { currency: 'USD', locale: 'es-VE' } });
    return Promise.resolve({ data: null });
  });
  mocks.patch.mockResolvedValue({ data: ficha });
  const { StoreProductDetailPage } = await import('@/pages/StoreProductDetail');
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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
  await screen.findByDisplayValue('Par de llaveros');
}

const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
const guardado = async () => {
  guardar();
  await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
  return mocks.patch.mock.calls[0][1];
};
const abrir = (nombre: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Editar el campo ${nombre}` }));
const interruptor = (name: string | RegExp) => screen.queryByRole('switch', { name });
/** Con el TECLADO: con el puntero Radix espera un `pointerup` que jsdom no sintetiza. */
async function elegir(etiqueta: string, texto: string) {
  fireEvent.keyDown(screen.getByLabelText(etiqueta), { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: texto }));
}

describe('StoreProductDetail — campos de personalización', () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
  });

  it('sin campos sigue como antes: el cuadro, su ayuda y su casilla', async () => {
    await montar();
    expect(interruptor('Personalización obligatoria')).toBeChecked();
    expect(await guardado()).toMatchObject({ customFields: [], customRequired: true, customHint: 'Ej.: rojo' });
  });

  it('guardar sin tocar devuelve los campos idénticos', async () => {
    await montar({ customFields: [COLOR, ENLACE] });
    expect((await guardado()).customFields).toEqual([COLOR, ENLACE]);
  });

  it('ni los de un campo con tonos', async () => {
    const deColor = { ...COLOR, swatches: { Rojo: '#c62828' } };
    await montar({ customFields: [deColor] });
    expect((await guardado()).customFields).toEqual([deColor]);
  });

  it('con campos se esconde lo del cuadro único, sin borrarlo', async () => {
    await montar({ customFields: [COLOR] });
    expect(interruptor('Personalización obligatoria')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /Texto de ayuda del cuadro/ })).toBeNull();
    expect(await guardado()).toMatchObject({ customRequired: true, customHint: 'Ej.: rojo' });
  });

  it('agregar un campo de lista, con una opción por renglón', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar campo' }));
    fireEvent.change(screen.getByLabelText('Nombre del campo'), { target: { value: 'Color 2' } });
    await elegir('Tipo de campo', 'Lista de opciones');
    fireEvent.change(screen.getByLabelText('Opciones de la lista'), { target: { value: 'Rojo\n\n Azul \n' } });
    await elegir('Solo para esta opción', 'Modelo: Canción');
    const { customFields } = await guardado();
    expect(customFields).toHaveLength(1);
    expect(customFields[0]).toMatchObject({
      label: 'Color 2', type: 'LIST', options: ['Rojo', 'Azul'], maxLength: null, required: true,
      onlyFor: { group: 'Modelo', value: 'Canción' },
    });
    expect(customFields[0].id).toBeTruthy();
  });

  it('pasar una lista a «Color» conserva las opciones y completa los tonos conocidos', async () => {
    await montar({ customFields: [{ ...COLOR, options: ['Rojo', 'Galaxia'] }] });
    abrir('Color 1');
    await elegir('Tipo de campo', 'Color');
    expect(screen.getByText('Falta el tono')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tono de Galaxia'), { target: { value: '#112233' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar color' }));
    fireEvent.change(screen.getByLabelText('Nombre del color 3'), { target: { value: 'vinotinto' } });
    expect((await guardado()).customFields).toEqual([
      {
        ...COLOR,
        options: ['Rojo', 'Galaxia', 'vinotinto'],
        swatches: { Rojo: '#c62828', Galaxia: '#112233', vinotinto: '#6d1426' },
      },
    ]);
  });

  it('un tono elegido a mano no se pierde al renombrar; volver a lista quita los tonos', async () => {
    const guardada = { ...COLOR, options: ['Rojo'], swatches: { Rojo: '#ff0000' } };
    await montar({ customFields: [guardada] });
    abrir('Color 1');
    fireEvent.change(screen.getByLabelText('Nombre del color 1'), { target: { value: 'Azul' } });
    expect(screen.getByLabelText('Tono de Azul')).toHaveValue('#ff0000');
    await elegir('Tipo de campo', 'Lista de opciones');
    expect((await guardado()).customFields).toEqual([{ ...COLOR, options: ['Azul'] }]);
  });

  it('ordenar y quitar', async () => {
    await montar({ customFields: [COLOR, ENLACE, { ...COLOR, id: 'c2', label: 'Color 2' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Mover Color 2 una posición antes' }));
    abrir('Color 1');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el campo Color 1' }));
    expect((await guardado()).customFields.map((c: { label: string }) => c.label)).toEqual(['Color 2', 'Enlace']);
  });

  it('si se renombra la opción, el campo la sigue', async () => {
    await montar({ customFields: [ENLACE] });
    fireEvent.change(screen.getByDisplayValue('Canción'), { target: { value: 'Con música' } });
    fireEvent.change(screen.getByDisplayValue('Modelo'), { target: { value: 'Diseño' } });
    expect((await guardado()).customFields[0].onlyFor).toEqual({ group: 'Diseño', value: 'Con música' });
  });

  it('si se borra la opción, pide corregir el campo y no guarda', async () => {
    await montar({ customFields: [ENLACE] });
    fireEvent.click(screen.getAllByRole('button', { name: 'Quitar opción' })[1]);
    guardar();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('Enlace')));
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('un campo a medio llenar no se guarda y dice qué falta', async () => {
    await montar({ customFields: [COLOR] });
    abrir('Color 1');
    fireEvent.change(screen.getByLabelText('Opciones de la lista'), { target: { value: ' ' } });
    guardar();
    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith('Agrega al menos una opción en «Color 1»'),
    );
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('avisa si el producto pide nombres: con campos se pierde ese control', async () => {
    const nombres = [{ id: 'g', name: 'Nombres', required: true, drivesPhoto: false, options: [opcion('o', 'Hasta 4 nombres')] }];
    await montar({ optionGroups: nombres, customFields: [COLOR] });
    expect(screen.getByText(/deja de contar los nombres/)).toBeInTheDocument();
  });
});

describe('StoreProductDetail — foto del cliente', () => {
  const FOTO = 'El cliente puede agregar una foto';
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
  });

  it('se apaga y se guarda', async () => {
    await montar();
    expect(interruptor(FOTO)).toBeChecked();
    fireEvent.click(interruptor(FOTO)!);
    expect((await guardado()).customPhoto).toBe(false);
  });

  it('solo se ve si se puede personalizar, y esconderla no la cambia ni borra los campos', async () => {
    await montar({ customPhoto: false, customFields: [COLOR] });
    fireEvent.click(interruptor(/Se puede personalizar/)!);
    expect(interruptor(FOTO)).toBeNull();
    expect(screen.queryByText('Campos de personalización')).toBeNull();
    const dto = await guardado();
    expect(dto).toMatchObject({ custom: false, customPhoto: false });
    expect(dto.customFields ?? [COLOR]).toEqual([COLOR]);
  });
});
