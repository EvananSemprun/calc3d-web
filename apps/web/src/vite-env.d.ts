/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** Dirección pública de la tienda, para el {enlace} del texto de promoción. Opcional. */
  readonly VITE_STORE_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
