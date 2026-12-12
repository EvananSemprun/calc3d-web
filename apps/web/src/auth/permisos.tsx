import type { ReactNode } from 'react';
import { puede, type Accion } from '@calc3d/shared';
import { useAuth } from '@/auth/AuthContext';

/**
 * QUÉ MUESTRA EL PANEL SEGÚN EL ROL, con el MISMO mapa que usa la API
 * (`PERMISOS`, en shared). Esto es comodidad: la que impide es la API.
 *
 * Tres formas, de menos a más:
 * - `<Button accion="orders.delete">` no se dibuja si el rol no puede.
 * - `<SiPuede accion="…">` para un bloque.
 * - `usePuede('…')` para decidir otra cosa (deshabilitar, cambiar un texto).
 */
export function usePuede(accion: Accion): boolean {
  const { user } = useAuth();
  return user != null && puede(user.role, accion);
}

export const useEsDueno = () => useAuth().user?.role === 'OWNER';

export function SiPuede({
  accion,
  sino = null,
  children,
}: {
  accion: Accion;
  sino?: ReactNode;
  children: ReactNode;
}) {
  return <>{usePuede(accion) ? children : sino}</>;
}

/**
 * Un pedazo de formulario que se ve pero no se toca: deshabilita TODO lo que
 * tiene adentro. Para datos que el rol puede mirar y no cambiar.
 */
export function BloqueEditable({
  editable,
  motivo,
  children,
}: {
  editable: boolean;
  /** Por qué no se puede; sale al pasar el mouse. */
  motivo?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="contents" disabled={!editable} title={editable ? undefined : motivo}>
      {children}
    </fieldset>
  );
}
