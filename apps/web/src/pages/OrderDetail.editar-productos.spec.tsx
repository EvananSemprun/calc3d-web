import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';

/**
 * EDITAR UN ENCARGO YA CREADO — spec «encargos desde productos» §6.2.1.
 *
 * La regla del dueño (opción 1): solo se recalculan las líneas SUGERIDO de un producto
 * cuyas líneas se TOCARON en esta edición; lo demás conserva su precio aunque la ficha
 * haya cambiado. Si al recalcular una línea que ya existía su precio cambia porque la
 * FICHA cambió (no por el tramo de la cantidad nueva), antes de guardar se pregunta.
 *
 * Lo que se mide es el CABLEADO: qué manda el `PATCH`. Las funciones puras
 * (`productosTocados`, `cambiosDeFicha`) ya tienen sus tests en `shared`.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
  downloadFile: vi.fn(),
  getToken: () => null,
}));

const { OrderDetailPage } = await import('@/pages/OrderDetail');

const opcion = (id: string, value: string, priceDeltaUsd: string, leadTimeDays: number | null) => ({
  id, value, priceDeltaUsd, leadTimeDays, swatchHex: null, images: [],
});

/** La ficha del #60. `tramo50` es el precio del tramo de 50: el dueño lo subió a 1,50. */
function llaveros(tramo50: number, extra: Record<string, unknown> = {}) {
  return {
    id: 'llav', slug: 'llaveros', name: 'Llaveros personalizados', kind: 'PHYSICAL',
    summary: null, description: null, priceUsd: '2.5000', compareAtUsd: null,
    leadTimeDays: 3, minQty: 1, material: null, badge: null, custom: true, specs: [],
    priceTiers: [
      { minQty: 5, unitPriceUsd: 2.1 },
      { minQty: 10, unitPriceUsd: 1.9 },
      { minQty: 20, unitPriceUsd: 1.7 },
      { minQty: 50, unitPriceUsd: tramo50 },
      { minQty: 100, unitPriceUsd: 1.3 },
    ],
    visible: true, position: 0, categoryId: null, category: null,
    productId: null, quoteId: null, costAtPublish: '0.5', images: [],
    optionGroups: [
      {
        id: 'g1', name: 'Modelo', required: true, drivesPhoto: false,
        options: [opcion('o1', 'Letra B', '0', null), opcion('o2', 'Ficha de póker', '0', null)],
      },
      {
        id: 'g2', name: 'Tamaño', required: false, drivesPhoto: false,
        options: [opcion('o3', 'Grande', '0.5', 5)],
      },
    ],
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
    recost: {
      price: 2.5, costAtPublish: 0.5, costNow: 0.5,
      status: { markupNow: 4, markupAtSave: 4, costDelta: 0, belowMin: false },
      unmatched: [],
    },
    ...extra,
  };
}

const lineaDe = (valor: string, extra: Record<string, unknown> = {}) => ({
  description: 'Llaveros personalizados',
  quantity: 25,
  unit: 'u',
  unitPrice: 1.45,
  productId: 'llav',
  options: [{ grupo: 'Modelo', valor }],
  customNote: null,
  priceMode: 'SUGERIDO',
  unitCost: 0.5,
  ...extra,
});

/** El #60 guardado: 25 Letra B + 25 Ficha de póker, las dos a 1,45 (tramo de 50). */
const LINEAS_60 = [lineaDe('Letra B'), lineaDe('Ficha de póker')];

function encargo(lines: unknown[]) {
  return {
    id: 'o60', code: 60, status: 'CONFIRMED', deliveryDate: null, notes: null,
    originChannel: null, campaignId: null, printerId: null, reprints: null,
    currencyLabel: null, exchangeRates: null, settledAt: null,
    client: { id: 'c1', name: 'Victoria', phone: null },
    lines, payments: [], total: 72.5, paid: 0, balance: 72.5,
  };
}

function montar({
  lines = LINEAS_60 as unknown[],
  productos = [llaveros(1.5)] as unknown[],
  minimo = 0.15,
}: { lines?: unknown[]; productos?: unknown[]; minimo?: number } = {}) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/orders/o60') return Promise.resolve({ data: encargo(lines) });
    if (url === '/store/products') return Promise.resolve({ data: productos });
    if (url === '/settings')
      return Promise.resolve({ data: { currency: 'USD', locale: 'es-VE', productAlertMinMarginPct: minimo } });
    if (url === '/exchange-rates') return Promise.resolve({ data: { rates: [] } });
    if (url === '/campaigns') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: null });
  });
  mocks.patch.mockResolvedValue({ data: {} });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/orders/o60']}>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <ConfirmProvider>
            <Routes>
              <Route path="/orders/:id" element={<OrderDetailPage />} />
            </Routes>
          </ConfirmProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function abrirEdicion() {
  fireEvent.click(await screen.findByRole('button', { name: /Editar/ }));
  const dialogo = await screen.findByRole('dialog', { name: 'Editar artículos' });
  // Espera a que lleguen las fichas: con ellas aparece el «+ Desde productos…».
  await within(dialogo).findByLabelText('Agregar desde productos');
  return dialogo;
}

const cantidad = (n: number, valor: number) =>
  fireEvent.change(screen.getByLabelText(`Cantidad del artículo ${n}`), { target: { value: String(valor) } });
const precio = (n: number) => (screen.getByLabelText(`Precio unitario del artículo ${n}`) as HTMLInputElement).value;
const guardar = (dialogo: HTMLElement) => fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

/** Las líneas del PATCH de artículos (no el de la fecha ni el de estado). */
function lineasDelPatch(): Record<string, unknown>[] {
  const llamada = mocks.patch.mock.calls.find((c) => 'lines' in (c[1] as object));
  if (!llamada) throw new Error('no se mandaron artículos');
  return (llamada[1] as { lines: Record<string, unknown>[] }).lines;
}

describe('Editar artículos de un encargo con productos (caso #60)', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.patch.mockReset();
  });

  it('cambiar la fecha no toca los artículos: el PATCH lleva solo la fecha', async () => {
    montar();
    fireEvent.change(await screen.findByLabelText('Fecha de entrega'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch.mock.calls[0][1]).toEqual({ deliveryDate: '2026-12-10' });
  });

  it('guardar sin tocar los llaveros conserva 1,45 aunque la ficha diga 1,50, sin aviso y con el costo congelado', async () => {
    montar();
    const dialogo = await abrirEdicion();
    // Cambiar el texto NO es tocar el producto (la huella es cantidad + opciones).
    fireEvent.change(screen.getByLabelText('Descripción del artículo 2'), { target: { value: 'Fichas' } });
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(screen.queryByRole('dialog', { name: /La ficha cambió de precio/ })).not.toBeInTheDocument();
    const lineas = lineasDelPatch();
    expect(lineas.map((l) => l.unitPrice)).toEqual([1.45, 1.45]);
    expect(lineas.map((l) => l.priceMode)).toEqual(['SUGERIDO', 'SUGERIDO']);
    // El servidor no revalida una línea igual y conserva el costo QUE LE LLEGA.
    expect(lineas.map((l) => l.unitCost)).toEqual([0.5, 0.5]);
    expect(lineas[1].description).toBe('Fichas');
    // Ninguna marca interna de la edición viaja al servidor.
    expect(Object.getOwnPropertySymbols(lineas[0])).toHaveLength(0);
    expect(Object.keys(lineas[0]).sort()).toEqual(Object.keys(LINEAS_60[0]).sort());
  });

  it('25 → 30 con la ficha cambiada: avisa $1,45 → $1,50 en las dos; «Mantener» guarda 1,45 como precio especial', async () => {
    montar();
    const dialogo = await abrirEdicion();
    cantidad(1, 30);
    await waitFor(() => expect(precio(1)).toBe('1.5'));
    expect(precio(2)).toBe('1.5');
    guardar(dialogo);
    const aviso = await screen.findByRole('dialog', { name: /La ficha cambió de precio/ });
    expect(within(aviso).getAllByText(/1,45 → .*1,50/)).toHaveLength(2);
    expect(mocks.patch).not.toHaveBeenCalled();

    fireEvent.click(within(aviso).getByRole('button', { name: 'Mantener el precio del encargo' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    const lineas = lineasDelPatch();
    expect(lineas.map((l) => l.unitPrice)).toEqual([1.45, 1.45]);
    expect(lineas.map((l) => l.priceMode)).toEqual(['ESPECIAL', 'ESPECIAL']);
    expect(lineas.map((l) => l.quantity)).toEqual([30, 25]);
    expect(lineas.map((l) => l.unitCost)).toEqual([0.5, 0.5]);
  });

  it('25 → 30 con la ficha cambiada: «Aplicar precios de hoy» guarda 1,50 SUGERIDO', async () => {
    montar();
    const dialogo = await abrirEdicion();
    cantidad(1, 30);
    guardar(dialogo);
    const aviso = await screen.findByRole('dialog', { name: /La ficha cambió de precio/ });
    fireEvent.click(within(aviso).getByRole('button', { name: 'Aplicar precios de hoy' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    const lineas = lineasDelPatch();
    expect(lineas.map((l) => l.unitPrice)).toEqual([1.5, 1.5]);
    expect(lineas.map((l) => l.priceMode)).toEqual(['SUGERIDO', 'SUGERIDO']);
  });

  it('ficha sin cambiar, 25 → 75: el tramo de 100 se aplica sin preguntar, las dos a 1,30', async () => {
    montar({ productos: [llaveros(1.45)] });
    const dialogo = await abrirEdicion();
    cantidad(1, 75);
    await waitFor(() => expect(precio(1)).toBe('1.3'));
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(screen.queryByRole('dialog', { name: /La ficha cambió de precio/ })).not.toBeInTheDocument();
    expect(lineasDelPatch().map((l) => l.unitPrice)).toEqual([1.3, 1.3]);
  });

  it('ir y volver (25 → 75 → 25) devuelve el precio guardado: el producto ya no está tocado', async () => {
    montar({ productos: [llaveros(1.45)] });
    const dialogo = await abrirEdicion();
    cantidad(1, 75);
    await waitFor(() => expect(precio(1)).toBe('1.3'));
    cantidad(1, 25);
    await waitFor(() => expect(precio(1)).toBe('1.45'));
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(lineasDelPatch().map((l) => l.unitPrice)).toEqual([1.45, 1.45]);
  });

  it('una línea ESPECIAL a 2,00 no cambia al tocar las otras del mismo producto', async () => {
    montar({
      productos: [llaveros(1.45)],
      lines: [lineaDe('Letra B'), lineaDe('Ficha de póker', { unitPrice: 2, priceMode: 'ESPECIAL' })],
    });
    const dialogo = await abrirEdicion();
    cantidad(1, 75);
    await waitFor(() => expect(precio(1)).toBe('1.3'));
    expect(precio(2)).toBe('2');
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    const lineas = lineasDelPatch();
    expect(lineas.map((l) => l.unitPrice)).toEqual([1.3, 2]);
    expect(lineas[1].priceMode).toBe('ESPECIAL');
  });

  it('una línea guardada ESPECIAL a 2,00 → «Usar el sugerido» → guarda 1,45 SUGERIDO sin «La ficha cambió de precio»', async () => {
    // La línea no cobraba la ficha al abrir: pasarla al sugerido es decisión del dueño, no
    // un cambio de la ficha. Avisar acá y «Mantener» desharía lo que acaba de elegir.
    montar({
      productos: [llaveros(1.45)],
      lines: [lineaDe('Letra B'), lineaDe('Ficha de póker', { unitPrice: 2, priceMode: 'ESPECIAL' })],
    });
    const dialogo = await abrirEdicion();
    fireEvent.click(within(dialogo).getByRole('button', { name: /Usar el sugerido/ }));
    await waitFor(() => expect(precio(2)).toBe('1.45'));
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(screen.queryByRole('dialog', { name: /La ficha cambió de precio/ })).not.toBeInTheDocument();
    const lineas = lineasDelPatch();
    expect(lineas.map((l) => l.unitPrice)).toEqual([1.45, 1.45]);
    expect(lineas.map((l) => l.priceMode)).toEqual(['SUGERIDO', 'SUGERIDO']);
  });

  it('una línea agregada en la edición no tiene «antes»: no avisa por ella y nace sin unitCost', async () => {
    // Ficha cambiada, pero la única línea vieja es suelta: lo único de producto es nuevo.
    montar({ lines: [{ description: 'Caja', quantity: 1, unit: 'u', unitPrice: 3 }] });
    const dialogo = await abrirEdicion();
    fireEvent.keyDown(within(dialogo).getByLabelText('Agregar desde productos'), { key: 'ArrowDown' });
    fireEvent.click((await screen.findAllByRole('option')).find((o) => /Llaveros/.test(o.textContent ?? ''))!);
    const elegir = await screen.findByRole('dialog', { name: /Agregar «Llaveros personalizados»/ });
    fireEvent.change(within(elegir).getByLabelText('Cantidad'), { target: { value: '50' } });
    fireEvent.click(within(elegir).getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(precio(2)).toBe('1.5'));
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(screen.queryByRole('dialog', { name: /La ficha cambió de precio/ })).not.toBeInTheDocument();
    const lineas = lineasDelPatch();
    expect(lineas[1]).toMatchObject({ productId: 'llav', quantity: 50, unitPrice: 1.5, priceMode: 'SUGERIDO' });
    expect('unitCost' in lineas[1]).toBe(false);
  });

  it('un encargo viejo sin producto se edita igual que antes, sin «Opciones» en sus líneas', async () => {
    montar({ lines: [{ description: 'Llaveros', quantity: 200, unit: 'u', unitPrice: 1.5 }] });
    const dialogo = await abrirEdicion();
    expect(within(dialogo).queryByRole('button', { name: /Cambiar las opciones/ })).not.toBeInTheDocument();
    cantidad(1, 210);
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(lineasDelPatch()).toEqual([{ description: 'Llaveros', quantity: 210, unit: 'u', unitPrice: 1.5 }]);
  });

  it('una línea cuyo producto se borró de la tienda avisa «ya no existe» y conserva su precio', async () => {
    montar({ lines: [lineaDe('Letra B', { productId: 'borrado' })] });
    const dialogo = await abrirEdicion();
    expect(within(dialogo).getByText(/Este producto ya no existe/)).toBeInTheDocument();
    cantidad(1, 30);
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(lineasDelPatch()[0]).toMatchObject({ productId: 'borrado', quantity: 30, unitPrice: 1.45, unitCost: 0.5 });
  });

  it('avisa en ámbar «bajo el margen mínimo» (nominal, sin tasas) si el mínimo es alto', async () => {
    montar({ minimo: 5 });
    const dialogo = await abrirEdicion();
    const avisos = within(dialogo).getAllByText(/Bajo el margen mínimo: .* nominal, sin tasas contra un mínimo de 500/);
    expect(avisos[0].className).toMatch(/border-warning/);
  });

  it('el aviso rojo bajo el costo dice «(nominal, sin tasas)» cuando falta una tasa', async () => {
    montar({ lines: [lineaDe('Letra B', { unitCost: 2 }), lineaDe('Ficha de póker')] });
    const dialogo = await abrirEdicion();
    const rojo = within(dialogo).getByText(/Por debajo del costo/);
    expect(rojo.textContent).toMatch(/\(nominal, sin tasas\)/);
    expect(rojo.className).toMatch(/text-destructive/);
  });

  it('un precio escrito en una línea VIEJA de producto (sin priceMode) la vuelve ESPECIAL aunque coincida con el sugerido', async () => {
    const vieja = lineaDe('Letra B');
    delete (vieja as Partial<typeof vieja>).priceMode;
    montar({ productos: [llaveros(1.45)], lines: [vieja, lineaDe('Ficha de póker')] });
    const dialogo = await abrirEdicion();
    // Se escribe pasando por otro número: React no dispara `onChange` si el valor no cambia.
    const campo = screen.getByLabelText('Precio unitario del artículo 1');
    fireEvent.change(campo, { target: { value: '1.4' } });
    fireEvent.change(campo, { target: { value: '1.45' } });
    guardar(dialogo);
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(lineasDelPatch()[0]).toMatchObject({ unitPrice: 1.45, priceMode: 'ESPECIAL' });
  });

  it('«Opciones» aparece en un producto personalizable sin grupos, para corregir la nota', async () => {
    montar({
      productos: [llaveros(1.45, { optionGroups: [] })],
      lines: [lineaDe('Letra B', { options: [], customNote: 'ANA' })],
    });
    const dialogo = await abrirEdicion();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cambiar las opciones del artículo 1' }));
    const opciones = await screen.findByRole('dialog', { name: /Opciones de «Llaveros personalizados»/ });
    fireEvent.change(within(opciones).getByLabelText('Personalización'), { target: { value: 'ANITA' } });
    fireEvent.click(within(opciones).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialogo).findByText('Llaveros personalizados · "ANITA"')).toBeInTheDocument();
  });

  it('al agregar desde productos, cantidad 0 no se puede agregar', async () => {
    montar();
    const dialogo = await abrirEdicion();
    fireEvent.keyDown(within(dialogo).getByLabelText('Agregar desde productos'), { key: 'ArrowDown' });
    fireEvent.click((await screen.findAllByRole('option')).find((o) => /Llaveros/.test(o.textContent ?? ''))!);
    const elegir = await screen.findByRole('dialog', { name: /Agregar «Llaveros personalizados»/ });
    const campo = within(elegir).getByLabelText('Cantidad');
    expect(campo).toHaveAttribute('min', '1');
    fireEvent.change(campo, { target: { value: '0' } });
    expect(within(elegir).getByRole('button', { name: 'Agregar' })).toBeDisabled();
  });
});
