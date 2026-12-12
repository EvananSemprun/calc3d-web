import type { Rol } from '@calc3d/shared';

/**
 * CON QUÉ ROL SE DIBUJA LA PANTALLA EN UN TEST. `setup-dom.ts` reemplaza el
 * contexto de sesión por este: sin decir nada, es el Dueño (las pantallas
 * viejas se probaron así). `comoRol('READER')` vale hasta que termina el test.
 */
export const sesionDePrueba: { rol: Rol } = { rol: 'OWNER' };
export const comoRol = (rol: Rol) => {
  sesionDePrueba.rol = rol;
};
