import { claveDeColor, tonoDeColor } from '@calc3d/shared';
import { cn } from '@/lib/utils';

/**
 * Muestra del color del filamento, para encontrarlo de un vistazo. Es un DATO
 * (como los pines de Contactos), no parte de la paleta de la marca. Un color
 * que no está en la lista se ve como un círculo vacío.
 *
 * Los tonos planos salen de `tonoDeColor`, la misma tabla de los colores de la tienda.
 * Acá quedan solo los acabados, que se ven mejor con un degradado.
 */
const ACABADOS: Record<string, string> = {
  plateado: 'linear-gradient(135deg,#e6e8eb,#9aa0a8)',
  dorado: 'linear-gradient(135deg,#f6d77a,#b8862b)',
  cobre: 'linear-gradient(135deg,#e39a6b,#9c5221)',
  'aurora morado': 'linear-gradient(135deg,#7b3fb0,#3fb0a8)',
  marmol: 'linear-gradient(135deg,#f2f2f2,#bdbdbd 60%,#f2f2f2)',
  arcoiris: 'conic-gradient(#e63946,#f4a261,#e9c46a,#2a9d8f,#457b9d,#9b5de5,#e63946)',
};

export function Muestra({ color }: { color: string | null }) {
  const fondo = color ? (ACABADOS[claveDeColor(color)] ?? tonoDeColor(color)) : null;
  return (
    <span
      aria-hidden
      className={cn(
        // Anillo claro: el negro y el azul oscuro se perdían sobre el navy.
        'mt-0.5 h-5 w-5 shrink-0 rounded-full ring-1 ring-white/30',
        !fondo && 'border border-dashed border-muted-foreground',
      )}
      style={fondo ? { background: fondo } : undefined}
    />
  );
}

