/**
 * Dirección pública de la tienda. Arma el `{enlace}` del texto de promoción.
 * `VITE_STORE_URL` es opcional: sin ella vale el dominio de producción.
 */
export const URL_DE_LA_TIENDA: string =
  import.meta.env.VITE_STORE_URL ?? 'https://bananolab-3d.com';
