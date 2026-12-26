import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { hoyMasDias } from '@/features/orders/producto-para-encargo';

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn(), del: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, patch: mocks.patch, post: mocks.post, delete: mocks.del },
  apiErrorMessage: () => 'falló',
}));

/**
 * Caso #60 del dueño: «Llaveros personalizados», $2,50 de lista, tramos por cantidad
 * y DOS grupos de opciones. El costo de hoy es $0,50 por unidad: con eso, $0,20 queda
 * por debajo del costo.
 */
const opcion = (id: string, value: string, priceDeltaUsd: string, leadTimeDays: number | null) => ({
  id, value, priceDeltaUsd, leadTimeDays, swatchHex: null, images: [],
});
const LLAVEROS = {
  id: 'llav', slug: 'llaveros', name: 'Llaveros personalizados', kind: 'PHYSICAL',
  summary: null, description: null, priceUsd: '2.5000', compareAtUsd: null,
  leadTimeDays: 3, minQty: 1, material: null, badge: null, custom: true, specs: [],
  priceTiers: [
    { minQty: 5, unitPriceUsd: 2.1 },
    { minQty: 10, unitPriceUsd: 1.9 },
    { minQty: 20, unitPriceUsd: 1.7 },
    { minQty: 50, unitPriceUsd: 1.45 },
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
};

let fichas: unknown[] = [LLAVEROS];

function respuesta(url: string) {
  if (url === '/orders') return { data: [] };
  if (url === '/clients') return { data: [{ id: 'c1', name: 'Cliente Uno' }] };
  if (url === '/store/products') return { data: fichas };
  if (url === '/settings')
    return { data: { currency: 'USD', locale: 'es-VE', productAlertMinMarginPct: 0.15 } };
  if (url === '/exchange-rates') return { data: { rates: [] } };
  if (url === '/campaigns') return { data: [] };
  return { data: null };
}

async function montar() {
  mocks.get.mockImplementation((url: string) => Promise.resolve(respuesta(url)));
  mocks.post.mockResolvedValue({ data: { id: 'o-nuevo' } });
  const { OrdersPage } = await import('@/pages/Orders');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/orders']}>
        <TooltipProvider>
          <ConfirmProvider>
            <OrdersPage />
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click((await screen.findAllByRole('button', { name: /Nuevo encargo/ }))[0]);
  await screen.findByRole('dialog', { name: 'Nuevo encargo' });
}

/** Se abre con el TECLADO: con el puntero Radix espera un `pointerup` que jsdom no sintetiza. */
async function elegir(etiqueta: string, opcionTexto: string | RegExp) {
  const selector = await screen.findByLabelText(etiqueta);
  fireEvent.keyDown(selector, { key: 'ArrowDown' });
  const opciones = await screen.findAllByRole('option');
  const buscada = opciones.find((o) =>
    typeof opcionTexto === 'string' ? o.textContent === opcionTexto : opcionTexto.test(o.textContent ?? ''),
  );
  if (!buscada) throw new Error(`no hay opción ${String(opcionTexto)}`);
  fireEvent.click(buscada);
}

async function agregarLlaveros(modelo: string, cantidad: number, nota = '', tamano?: string | RegExp) {
  await elegir('Agregar desde productos', /Llaveros personalizados/);
  const dialogo = await screen.findByRole('dialog', { name: /Llaveros personalizados/ });
  await elegir('Modelo', modelo);
  if (tamano) await elegir('Tamaño', tamano);
  fireEvent.change(within(dialogo).getByLabelText('Cantidad'), { target: { value: String(cantidad) } });
  if (nota) fireEvent.change(within(dialogo).getByLabelText('Personalización'), { target: { value: nota } });
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Agregar' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: /Llaveros personalizados/ })).not.toBeInTheDocument(),
  );
}

const precio = (n: number) => (screen.getByLabelText(`Precio unitario del artículo ${n}`) as HTMLInputElement).value;
const total = () => screen.getByText('Total del encargo').nextElementSibling?.textContent ?? '';

describe('Nuevo encargo — agregar desde productos (caso #60)', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
  });

  it('25 llaveros con Letra B → tramo de 20: $1,70 c/u y total $42,50', async () => {
    await montar();
    await agregarLlaveros('Letra B', 25);
    expect(precio(1)).toBe('1.7');
    expect(total()).toMatch(/42,50/);
    expect(screen.getByText(/tramo de 20 · .*1,70/)).toBeInTheDocument();
  });

  it('la segunda línea del mismo producto suma al tramo: las dos a $1,45 y total $72,50; quitar una vuelve a $1,70', async () => {
    await montar();
    await agregarLlaveros('Letra B', 25);
    await agregarLlaveros('Ficha de póker', 25);
    await waitFor(() => expect(precio(1)).toBe('1.45'));
    expect(precio(2)).toBe('1.45');
    expect(total()).toMatch(/72,50/);

    fireEvent.click(screen.getByRole('button', { name: 'Quitar el artículo 2' }));
    await waitFor(() => expect(precio(1)).toBe('1.7'));
    expect(total()).toMatch(/42,50/);
  });

  it('un precio a mano es «precio especial», avisa bajo el costo y viaja tal cual en el POST', async () => {
    await montar();
    await agregarLlaveros('Letra B', 25, 'ANA');
    expect(screen.getByText('Llaveros personalizados · Letra B · "ANA"')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Precio unitario del artículo 1'), { target: { value: '0.20' } });
    expect(await screen.findByText('precio especial')).toBeInTheDocument();
    expect(screen.getByText(/por debajo del costo/i)).toBeInTheDocument();

    await elegir('Cliente', 'Cliente Uno');
    fireEvent.click(screen.getByRole('button', { name: 'Crear encargo' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const [ruta, cuerpo] = mocks.post.mock.calls[0] as [string, { lines: Record<string, unknown>[] }];
    expect(ruta).toBe('/orders');
    expect(cuerpo.lines).toHaveLength(1);
    const linea = cuerpo.lines[0];
    expect(linea).toMatchObject({
      description: 'Llaveros personalizados',
      quantity: 25,
      unitPrice: 0.2,
      priceMode: 'ESPECIAL',
      productId: 'llav',
      options: [{ grupo: 'Modelo', valor: 'Letra B' }],
      customNote: 'ANA',
    });
    // Línea nueva: el servidor congela el costo; la clave NO viaja.
    expect('unitCost' in linea).toBe(false);
  });

  it('«Usar el sugerido» devuelve la línea al precio del tramo', async () => {
    await montar();
    await agregarLlaveros('Letra B', 25);
    fireEvent.change(screen.getByLabelText('Precio unitario del artículo 1'), { target: { value: '3' } });
    fireEvent.click(await screen.findByRole('button', { name: /Usar el sugerido/ }));
    await waitFor(() => expect(precio(1)).toBe('1.7'));
    expect(screen.queryByText('precio especial')).not.toBeInTheDocument();
  });

  it('sin fecha de entrega, propone hoy + el mayor plazo de producción (la opción Grande dice 5 días)', async () => {
    await montar();
    await agregarLlaveros('Letra B', 10, '', /^Grande/);
    expect((screen.getByLabelText('Fecha de entrega') as HTMLInputElement).value).toBe(hoyMasDias(5));
    expect(screen.getByText(/Producción: 5 días/)).toBeInTheDocument();
  });

  it('avisa sin bloquear si falta una opción obligatoria', async () => {
    await montar();
    await elegir('Agregar desde productos', /Llaveros personalizados/);
    const dialogo = await screen.findByRole('dialog', { name: /Llaveros personalizados/ });
    fireEvent.change(within(dialogo).getByLabelText('Cantidad'), { target: { value: '3' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText(/Falta elegir: Modelo/)).toBeInTheDocument();
  });

  it('«Opciones» cambia las opciones de una línea ya agregada, con el recargo en el precio', async () => {
    await montar();
    await agregarLlaveros('Letra B', 1, 'ANA');
    expect(precio(1)).toBe('2.5');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar las opciones del artículo 1' }));
    const dialogo = await screen.findByRole('dialog', { name: /Opciones de «Llaveros personalizados»/ });
    await elegir('Tamaño', /^Grande/);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Llaveros personalizados · Letra B · Grande · "ANA"')).toBeInTheDocument();
    expect(precio(1)).toBe('3');
  });
});

describe('Nuevo encargo — personalización obligatoria', () => {
  const AVISO = /Falta la personalización/;
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
  });
  afterEach(() => {
    fichas = [LLAVEROS];
  });

  it('avisa en el diálogo y en la línea, pero deja agregar igual', async () => {
    fichas = [{ ...LLAVEROS, customRequired: true }];
    await montar();
    await elegir('Agregar desde productos', /Llaveros personalizados/);
    const dialogo = await screen.findByRole('dialog', { name: /Llaveros personalizados/ });
    expect(within(dialogo).getByText(AVISO)).toBeInTheDocument();
    fireEvent.change(within(dialogo).getByLabelText(/Personalización/), { target: { value: '   ' } });
    expect(within(dialogo).getByText(AVISO)).toBeInTheDocument();
    fireEvent.change(within(dialogo).getByLabelText(/Personalización/), { target: { value: 'ANA' } });
    expect(within(dialogo).queryByText(AVISO)).toBeNull();
    fireEvent.change(within(dialogo).getByLabelText(/Personalización/), { target: { value: '' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Agregar' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Llaveros personalizados/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it('opcional: no avisa nada', async () => {
    await montar();
    await agregarLlaveros('Letra B', 1);
    expect(screen.queryByText(AVISO)).toBeNull();
  });
});

describe('Nuevo encargo — campos de personalización', () => {
  const base = { maxLength: null, options: [], hint: null, required: true, onlyFor: null };
  const CON_CAMPOS = {
    ...LLAVEROS,
    customRequired: true,
    customFields: [
      { ...base, id: 'c', label: 'Color', type: 'LIST', options: ['Rojo', 'Blanco'] },
      { ...base, id: 'i', label: 'Inicial', type: 'TEXT', maxLength: 1 },
      { ...base, id: 'u', label: 'Enlace', type: 'LINK', onlyFor: { group: 'Modelo', value: 'Letra B' } },
    ],
  };
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    fichas = [CON_CAMPOS];
  });
  afterEach(() => {
    fichas = [LLAVEROS];
  });
  const abrirDialogo = async () => {
    await elegir('Agregar desde productos', /Llaveros personalizados/);
    return screen.findByRole('dialog', { name: /Llaveros personalizados/ });
  };

  it('pide cada campo, muestra cada dato en su línea y lo guarda con su nombre', async () => {
    await montar();
    const dialogo = await abrirDialogo();
    expect(within(dialogo).queryByLabelText('Enlace')).toBeNull();
    await elegir('Modelo', 'Ficha de póker');
    await elegir('Color', 'Rojo');
    fireEvent.change(within(dialogo).getByLabelText('Inicial'), { target: { value: 'Y' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Color: Rojo')).toBeInTheDocument();
    expect(screen.getByText('Inicial: Y')).toBeInTheDocument();
    expect(screen.queryByText(/Falta/)).toBeNull();
    await elegir('Cliente', 'Cliente Uno');
    fireEvent.click(screen.getByRole('button', { name: /^(Crear|Guardar)/ }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalled());
    expect(mocks.post.mock.calls[0][1].lines[0].customFields).toEqual([
      { campo: 'Color', valor: 'Rojo' },
      { campo: 'Inicial', valor: 'Y' },
    ]);
  });

  it('avisa qué falta, según el modelo elegido, y deja agregar igual', async () => {
    await montar();
    const dialogo = await abrirDialogo();
    await elegir('Modelo', 'Letra B');
    expect(within(dialogo).getByText(/Faltan datos: Color, Inicial, Enlace/)).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Agregar' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Llaveros personalizados/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByText(/Faltan datos: Color, Inicial, Enlace/)).toBeInTheDocument();
  });
});
