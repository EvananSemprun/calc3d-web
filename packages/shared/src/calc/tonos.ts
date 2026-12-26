/**
 * El tono de un color por su nombre: «Vinotinto» → #6d1426. Una sola tabla para la muestra
 * de los filamentos y para los campos de color de la tienda, así nadie lo escribe dos veces.
 * Los que ya usaban las opciones de la tienda llevan ESE tono exacto.
 */
const TONOS = new Map(Object.entries({
  blanco: '#ffffff',
  negro: '#141414',
  gris: '#8a8f98',
  plateado: '#c0c4ca',
  amarillo: '#f2c200',
  'amarillo girasol': '#f7b500',
  naranja: '#ef6c00',
  dorado: '#d4af37',
  cobre: '#b8713f',
  rojo: '#c62828',
  vinotinto: '#6d1426',
  rosado: '#f39ab8',
  rosa: '#f39ab8',
  magenta: '#d1238b',
  morado: '#6a1b9a',
  arandano: '#4b3a8c',
  azul: '#1e4fa3',
  'azul oscuro': '#14306b',
  celeste: '#7cc6f2',
  turquesa: '#1fb5ad',
  verde: '#2e7d32',
  'verde bosque': '#1e5b34',
  marron: '#6d4c41',
  madera: '#a8774a',
  arena: '#d8c39a',
  beige: '#d9c7a7',
  // Así está escrito en los filamentos ya cargados.
  biege: '#d9c7a7',
  carne: '#f1c6a6',
}));

/** El nombre sin acentos, mayúsculas ni espacios de más: la clave de la tabla. */
export function claveDeColor(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** `null` si el nombre no está en la tabla. */
export function tonoDeColor(nombre: string): string | null {
  return TONOS.get(claveDeColor(nombre)) ?? null;
}
