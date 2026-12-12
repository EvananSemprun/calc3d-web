/** Sin `0/O`, `1/l/I`: se dicta por teléfono o se copia a mano. */
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Una contraseña al azar (criptográfico) de 12 caracteres. */
export function generarContrasena(largo = 12): string {
  // Se descarta el byte que sobra del último múltiplo: con `%` a secas, las
  // primeras letras saldrían más seguido que las últimas.
  const tope = 256 - (256 % LETRAS.length);
  let clave = '';
  while (clave.length < largo) {
    for (const byte of crypto.getRandomValues(new Uint8Array(largo))) {
      if (byte < tope && clave.length < largo) clave += LETRAS[byte % LETRAS.length];
    }
  }
  return clave;
}
