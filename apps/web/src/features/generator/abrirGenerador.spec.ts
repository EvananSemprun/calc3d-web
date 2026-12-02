/**
 * ABRIR EL GENERADOR 3D DESDE EL MENÚ.
 *
 * El generador de archivos .3mf es un servicio aparte. El panel le pide a la
 * API un pase de 60 segundos y abre el generador en otra pestaña con ese pase.
 *
 * ⚠️ Lo que este archivo fija es el ORDEN: la pestaña se abre EN el clic y la
 * URL se carga después. Al revés (pedir el pase y recién ahí abrir) el
 * navegador lo trata como ventana emergente y la bloquea: el clic no hace nada
 * y no hay error en ningún lado.
 */
import { describe, expect, it, vi } from 'vitest';
import { abrirGenerador } from './abrirGenerador';

const URL_DEL_PASE = 'https://generador.example/entrar#pase=abc.def.ghi';

function ventanaFalsa() {
  return { opener: {} as unknown, location: { href: 'about:blank' }, close: vi.fn() };
}

function preparar(pedirPase: () => Promise<{ url: string }>) {
  const ventana = ventanaFalsa();
  const abrir = vi.fn(() => ventana);
  const avisar = vi.fn();
  return { ventana, abrir, avisar, deps: { abrir, pedirPase, avisar } };
}

describe('abrirGenerador', () => {
  it('abre la pestaña EN el clic, antes de que llegue el pase', async () => {
    let soltar!: (v: { url: string }) => void;
    const pedirPase = vi.fn(() => new Promise<{ url: string }>((ok) => (soltar = ok)));
    const { abrir, ventana, deps } = preparar(pedirPase);

    const enCurso = abrirGenerador(deps);

    // El pase todavía no llegó y la pestaña ya está abierta, en blanco.
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith('', '_blank');
    expect(ventana.location.href).toBe('about:blank');

    soltar({ url: URL_DEL_PASE });
    await enCurso;
  });

  it('carga en esa pestaña la URL que devuelve la API', async () => {
    const { ventana, avisar, deps } = preparar(async () => ({ url: URL_DEL_PASE }));

    await abrirGenerador(deps);

    expect(ventana.location.href).toBe(URL_DEL_PASE);
    expect(ventana.close).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it('la pestaña nueva no puede manejar al panel (opener en null ANTES de cargar la URL)', async () => {
    const ventana = ventanaFalsa();
    let openerAlNavegar: unknown = 'sin navegar';
    Object.defineProperty(ventana.location, 'href', {
      set: () => (openerAlNavegar = ventana.opener),
      get: () => 'about:blank',
    });

    await abrirGenerador({ abrir: () => ventana, pedirPase: async () => ({ url: URL_DEL_PASE }), avisar: vi.fn() });

    expect(openerAlNavegar).toBeNull();
  });

  it('si la API responde con un mensaje (503 sin configurar), cierra la pestaña y lo muestra', async () => {
    const error = { response: { data: { message: 'El generador 3D no está configurado en este servidor.' } } };
    const { ventana, avisar, deps } = preparar(() => Promise.reject(error));

    await abrirGenerador(deps);

    expect(ventana.close).toHaveBeenCalledTimes(1);
    expect(ventana.location.href).toBe('about:blank');
    expect(avisar).toHaveBeenCalledWith('El generador 3D no está configurado en este servidor.');
  });

  it('si falla sin mensaje (sin red), cierra la pestaña y avisa con un texto propio', async () => {
    const { ventana, avisar, deps } = preparar(() => Promise.reject(new Error('Network Error')));

    await abrirGenerador(deps);

    expect(ventana.close).toHaveBeenCalledTimes(1);
    expect(avisar).toHaveBeenCalledWith('No se pudo abrir el generador. Prueba de nuevo.');
  });

  it('si la API devuelve algo que no es una URL http(s), no navega', async () => {
    const { ventana, avisar, deps } = preparar(async () => ({ url: 'javascript:alert(1)' }));

    await abrirGenerador(deps);

    expect(ventana.location.href).toBe('about:blank');
    expect(ventana.close).toHaveBeenCalledTimes(1);
    expect(avisar).toHaveBeenCalledWith('No se pudo abrir el generador. Prueba de nuevo.');
  });

  it('si el navegador bloquea la pestaña, avisa y NO gasta un pase', async () => {
    const pedirPase = vi.fn(async () => ({ url: URL_DEL_PASE }));
    const avisar = vi.fn();

    await abrirGenerador({ abrir: () => null, pedirPase, avisar });

    expect(pedirPase).not.toHaveBeenCalled();
    expect(avisar).toHaveBeenCalledWith(
      'El navegador bloqueó la pestaña. Permite las ventanas emergentes para el panel.',
    );
  });
});
