import { cn } from '@/lib/utils';

/**
 * Muestra del color del filamento, para encontrarlo de un vistazo. Es un DATO
 * (como los pines de Contactos), no parte de la paleta de la marca. Un color
 * que no está en la lista se ve como un círculo vacío.
 */
const MUESTRAS: Record<string, string> = {
  blanco: '#f4f4f0',
  negro: '#141414',
  gris: '#8a8f98',
  plateado: 'linear-gradient(135deg,#e6e8eb,#9aa0a8)',
  amarillo: '#f5cf1d',
  'amarillo girasol': '#f7b500',
  naranja: '#f07a1a',
  dorado: 'linear-gradient(135deg,#f6d77a,#b8862b)',
  cobre: 'linear-gradient(135deg,#e39a6b,#9c5221)',
  rojo: '#d62828',
  vinotinto: '#6d1426',
  rosado: '#f39ab8',
  magenta: '#d1238b',
  morado: '#7b3fb0',
  'aurora morado': 'linear-gradient(135deg,#7b3fb0,#3fb0a8)',
  arandano: '#4b3a8c',
  azul: '#1f5fd1',
  'azul oscuro': '#14306b',
  celeste: '#7cc6f2',
  turquesa: '#1fb5ad',
  verde: '#2e9e44',
  'verde bosque': '#1e5b34',
  marron: '#6b4226',
  madera: '#a8774a',
  arena: '#d8c39a',
  biege: '#e3d3b5',
  carne: '#f1c6a6',
  marmol: 'linear-gradient(135deg,#f2f2f2,#bdbdbd 60%,#f2f2f2)',
  arcoiris: 'conic-gradient(#e63946,#f4a261,#e9c46a,#2a9d8f,#457b9d,#9b5de5,#e63946)',
};

export function Muestra({ color }: { color: string | null }) {
  const fondo = color ? MUESTRAS[color.trim().toLowerCase()] : undefined;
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

