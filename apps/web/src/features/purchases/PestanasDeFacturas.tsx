import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import type { Vista } from './pestanas';

export interface PestanaDeFacturas {
  vista: Vista;
  etiqueta: string;
  conteo: number;
  /** Aviso corto al lado del conteo (p. ej. «1 sin llegar»). */
  aviso?: string;
}

/** Los ids que enlazan cada pestaña con su panel (`aria-controls` / `aria-labelledby`). */
export const idDePestana = (v: Vista) => `compras-pestana-${v}`;
export const idDePanel = (v: Vista) => `compras-panel-${v}`;

/**
 * PESTAÑAS DE COMPRAS — el patrón WAI-ARIA de pestañas, con activación
 * automática: flechas izquierda/derecha, Inicio y Fin mueven el foco y eligen.
 *
 * ⚠️ El proyecto no tenía un componente de pestañas ARIA (las de Encargos son
 * enlaces de navegación, `NavLink`, porque cada vista es una ruta). Aquí la
 * vista es un parámetro de búsqueda de la MISMA ruta, así que esto son
 * pestañas de verdad. Se escribió a mano para no sumar `@radix-ui/react-tabs`
 * por un solo uso; el lenguaje visual es el de `OrdersShell`.
 */
export function PestanasDeFacturas({
  pestanas,
  activa,
  onCambiar,
}: {
  pestanas: PestanaDeFacturas[];
  activa: Vista;
  onCambiar: (v: Vista) => void;
}) {
  const refs = useRef(new Map<Vista, HTMLButtonElement>());

  const alTeclado = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const destino =
      e.key === 'ArrowRight'
        ? (i + 1) % pestanas.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + pestanas.length) % pestanas.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? pestanas.length - 1
              : null;
    if (destino == null) return;
    e.preventDefault();
    const v = pestanas[destino].vista;
    onCambiar(v);
    refs.current.get(v)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Facturas por estado de pago"
      className="flex w-full gap-1 overflow-x-auto rounded-xl border border-border/70 bg-card/60 p-1 sm:w-auto"
    >
      {pestanas.map((p, i) => {
        const seleccionada = p.vista === activa;
        return (
          <button
            key={p.vista}
            ref={(el) => {
              if (el) refs.current.set(p.vista, el);
              else refs.current.delete(p.vista);
            }}
            type="button"
            role="tab"
            id={idDePestana(p.vista)}
            aria-selected={seleccionada}
            // Solo se dibuja el panel de la activa: las otras no apuntan a un id que no existe.
            aria-controls={seleccionada ? idDePanel(p.vista) : undefined}
            tabIndex={seleccionada ? 0 : -1}
            onClick={() => onCambiar(p.vista)}
            onKeyDown={(e) => alTeclado(e, i)}
            className={cn(
              // En el teléfono las tres reparten el ancho (a 390 px, en fila, «Anuladas» quedaba
              // cortada); desde `sm` cada una mide lo suyo.
              'relative min-w-0 flex-1 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors sm:flex-none sm:px-3',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              seleccionada
                ? 'text-foreground'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            {seleccionada && (
              <motion.span
                layoutId="compras-tab-active"
                className="absolute inset-0 rounded-lg border border-brand-blue/40 bg-brand-blue/15"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            {seleccionada && (
              <motion.span
                layoutId="compras-tab-bar"
                className="absolute inset-x-2 bottom-0.5 h-0.5 rounded-full bg-brand-yellow shadow-glow-sm"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative flex flex-wrap items-center justify-center gap-x-1.5">
              {p.etiqueta}
              <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
                {p.conteo}
              </span>
              {p.aviso && (
                // En el teléfono baja a su propio renglón, sin el punto separador.
                <span className="basis-full text-xs font-semibold text-amber-600 dark:text-amber-400 sm:basis-auto">
                  <span className="hidden sm:inline">· </span>
                  {p.aviso}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** El panel que acompaña a la pestaña activa. */
export function PanelDeFacturas({ vista, children }: { vista: Vista; children: ReactNode }) {
  return (
    <div
      role="tabpanel"
      id={idDePanel(vista)}
      aria-labelledby={idDePestana(vista)}
      tabIndex={0}
      className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {children}
    </div>
  );
}
