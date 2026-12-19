import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { comoRol } from '@/test/rol';

/**
 * TRABAJOS ENTREGADOS (2026-12-19): la vitrina de lo que el negocio ya hizo. Es el
 * CABLEADO de la pantalla: que la foto se exija antes de tocar la red, que el
 * interruptor de la tarjeta mande el trabajo ENTERO (el contrato no admite parciales) y
 * que el producto elegido viaje.
 */

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch, delete: mocks.del },
  apiErrorMessage: () => 'falló',
}));

vi.mock('@/components/toast', () => ({
  notify: { error: mocks.error, success: mocks.success },
}));

const TRABAJOS = [
  {
    id: 't1',
    titulo: 'Llaveros para una cafetería',
    paraQuien: 'Una cafetería de Maracaibo',
    frase: 'Quedaron igualitos al logo',
    imageKey: 'org/store/trabajos/a.png',
    imageUrl: 'https://cdn.example/org/store/trabajos/a.png',
    productId: 'p1',
    product: { id: 'p1', slug: 'llavero', name: 'Llavero con logo', visible: true },
    position: 0,
    visible: true,
  },
  {
    id: 't2',
    titulo: 'Trofeo de torneo',
    paraQuien: null,
    frase: null,
    imageKey: 'org/store/trabajos/b.png',
    imageUrl: 'https://cdn.example/org/store/trabajos/b.png',
    productId: null,
    product: null,
    position: 1,
    visible: false,
  },
];

const PRODUCTOS = [
  { id: 'p1', slug: 'llavero', name: 'Llavero con logo', visible: true },
  { id: 'p2', slug: 'maceta', name: 'Maceta', visible: false },
];

function respuestaPorUrl(url: string) {
  if (url === '/store/trabajos') return { data: TRABAJOS };
  if (url === '/store/status') return { data: { storageReady: true } };
  if (url === '/store/products') return { data: PRODUCTOS };
  return { data: null };
}

async function montar() {
  mocks.get.mockImplementation((url: string) => Promise.resolve(respuestaPorUrl(url)));
  mocks.patch.mockResolvedValue({ data: TRABAJOS });
  mocks.post.mockResolvedValue({ data: TRABAJOS[0] });
  const { StoreTrabajosPage } = await import('@/pages/StoreTrabajos');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TooltipProvider>
          <ConfirmProvider>
            <StoreTrabajosPage />
          </ConfirmProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Llaveros para una cafetería');
}

/** El `Select` de la casa es Radix: se abre con Enter y se clickea la opción. */
async function elegirEnSelect(nombre: string, textoDeLaOpcion: RegExp) {
  const trigger = await screen.findByRole('combobox', { name: nombre });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  const opciones = await screen.findAllByRole('option');
  const op = opciones.find((o) => textoDeLaOpcion.test(o.textContent ?? ''));
  if (!op) throw new Error(`no encontré la opción ${textoDeLaOpcion} en ${nombre}`);
  fireEvent.click(op);
}

describe('StoreTrabajosPage', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    comoRol('OWNER');
  });

  it('lista los trabajos con para quién, la frase y el producto asignado', async () => {
    await montar();
    expect(screen.getByText('Trofeo de torneo')).toBeInTheDocument();
    expect(screen.getByText('Una cafetería de Maracaibo')).toBeInTheDocument();
    expect(screen.getByText(/Quedaron igualitos al logo/)).toBeInTheDocument();
    expect(screen.getByText(/Lleva a: Llavero con logo/)).toBeInTheDocument();
    // El que no tiene producto dice qué hace la tienda con él.
    expect(screen.getByText(/Sin producto: la tienda ofrece cotizar/)).toBeInTheDocument();
  });

  it('el interruptor de cada tarjeta refleja si está publicado', async () => {
    await montar();
    expect(screen.getByRole('switch', { name: 'Publicar Llaveros para una cafetería' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Publicar Trofeo de torneo' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('apagar desde la tarjeta manda el trabajo ENTERO con visible en false', async () => {
    await montar();
    fireEvent.click(screen.getByRole('switch', { name: 'Publicar Llaveros para una cafetería' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch).toHaveBeenCalledWith('/store/trabajos/t1', {
      titulo: 'Llaveros para una cafetería',
      paraQuien: 'Una cafetería de Maracaibo',
      frase: 'Quedaron igualitos al logo',
      imageKey: 'org/store/trabajos/a.png',
      productId: 'p1',
      visible: false,
    });
  });

  it('no guarda (ni sube) un trabajo nuevo sin foto: valida antes de la red', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: /nuevo trabajo/i }));
    fireEvent.change(await screen.findByLabelText(/Qué era/), { target: { value: 'Maceta gigante' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Sube la foto del trabajo'));
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('no guarda sin decir qué era', async () => {
    await montar();
    fireEvent.click(screen.getAllByRole('button', { name: /editar/i })[0]);
    fireEvent.change(await screen.findByLabelText(/Qué era/), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Di qué era el trabajo'));
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('editar y elegir otro producto manda su id; los borradores se ofrecen marcados', async () => {
    await montar();
    fireEvent.click(screen.getAllByRole('button', { name: /editar/i })[1]);
    await screen.findByText('Cambiar foto');
    await elegirEnSelect('Producto de la tienda', /Maceta \(borrador\)/);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch).toHaveBeenCalledWith(
      '/store/trabajos/t2',
      expect.objectContaining({ productId: 'p2', titulo: 'Trofeo de torneo', paraQuien: null, frase: null }),
    );
  });

  it('quitar el producto manda productId null', async () => {
    await montar();
    fireEvent.click(screen.getAllByRole('button', { name: /editar/i })[0]);
    await screen.findByText('Cambiar foto');
    await elegirEnSelect('Producto de la tienda', /Sin producto/);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch).toHaveBeenCalledWith('/store/trabajos/t1', expect.objectContaining({ productId: null }));
  });

  it('mover un trabajo manda la lista completa en el orden nuevo', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Poner Trofeo de torneo en el primer lugar' }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/store/trabajos/reorder', { ids: ['t2', 't1'] }));
  });

  it('el aviso de permiso del cliente está en el formulario', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: /nuevo trabajo/i }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/Solo con su permiso/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/sin nombres ni datos personales/i)).toBeInTheDocument();
  });

  it('el Lector ve los trabajos pero ninguna acción', async () => {
    comoRol('READER');
    await montar();
    expect(screen.queryByRole('button', { name: /nuevo trabajo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /editar/i })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: /Poner Trofeo/ })).toBeNull();
  });
});
