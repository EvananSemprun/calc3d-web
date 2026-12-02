import { notify } from '@/components/toast';
import { api } from '@/lib/api';

/** Lo mínimo de una pestaña que esta función necesita (y lo que el test dobla). */
interface Pestana {
  opener: unknown;
  location: { href: string };
  close: () => void;
}

interface Dependencias {
  abrir: (url: string, destino: string) => Pestana | null;
  pedirPase: () => Promise<{ url: string }>;
  avisar: (mensaje: string) => void;
}

const SIN_ABRIR = 'No se pudo abrir el generador. Prueba de nuevo.';
const BLOQUEADA = 'El navegador bloqueó la pestaña. Permite las ventanas emergentes para el panel.';

const reales: Dependencias = {
  abrir: (url, destino) => window.open(url, destino),
  pedirPase: async () => (await api.post<{ url: string }>('/generator/pass')).data,
  avisar: (mensaje) => notify.error(mensaje),
};

function mensajeDelServidor(error: unknown): string | null {
  const mensaje = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof mensaje === 'string' && mensaje ? mensaje : null;
}

/**
 * Abre el generador 3D (un servicio aparte) en otra pestaña, con un pase de un
 * solo uso que emite la API. El panel no le manda su token al generador.
 *
 * ⚠️ **La pestaña se abre ANTES de pedir el pase**, en el mismo clic. Si se
 * abriera después de la espera, el navegador la trataría como ventana
 * emergente y la bloquearía: el clic no haría nada y no habría error.
 *
 * El pase no se guarda en ningún lado: va de la respuesta a la barra de la
 * pestaña nueva, y el generador lo borra de ahí al canjearlo.
 */
export async function abrirGenerador(deps: Partial<Dependencias> = {}): Promise<void> {
  const { abrir, pedirPase, avisar } = { ...reales, ...deps };

  const pestana = abrir('', '_blank');
  if (!pestana) {
    avisar(BLOQUEADA);
    return;
  }
  try {
    const { url } = await pedirPase();
    if (!/^https?:\/\//.test(url)) throw new Error('La API no devolvió una dirección válida.');
    // Antes de navegar: la pestaña nueva es de otro sitio y no tiene por qué
    // poder manejar a esta (no se usa `noopener` porque con él `window.open`
    // devuelve null y no habría pestaña a la que cargarle la dirección).
    pestana.opener = null;
    pestana.location.href = url;
  } catch (error) {
    pestana.close();
    avisar(mensajeDelServidor(error) ?? SIN_ABRIR);
  }
}
