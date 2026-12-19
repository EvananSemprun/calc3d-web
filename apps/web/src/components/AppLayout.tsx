import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Activity,
  Landmark,
  Wallet,
  Target,
  Calculator,
  Disc3,
  FileText,
  LayoutDashboard,
  PieChart,
  ShoppingCart,
  TrendingUp,
  Receipt,
  Package,
  HandCoins,
  Megaphone,
  Box,
  Printer,
  Puzzle,
  Users,
  MapPin,
  Store,
  Inbox,
  Award,
  GalleryHorizontalEnd,
  Settings as SettingsIcon,
  LogOut,
  Menu,
  ChevronDown,
  X,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { NOMBRE_ROL, puede, type Accion } from '@calc3d/shared';
import { cn } from '@/lib/utils';
import { useAuth } from '@/auth/AuthContext';
import { Badge } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';
import { RateBadge } from '@/components/RateBadge';
import { AnimatedBackground } from '@/components/AnimatedBackground';
import { CommandPalette, CommandPaletteButton } from '@/components/CommandPalette';
import { Toaster } from '@/components/toast';
import { ConfirmProvider, TooltipProvider } from '@/components/overlays';
import { useStoreRequestsPending } from '@/features/store/requests-api';
import { abrirGenerador } from '@/features/generator/abrirGenerador';

const navGroups: {
  heading?: string;
  items: {
    to: string;
    label: string;
    icon: typeof Calculator;
    end?: boolean;
    badge?: string;
    /** Regla propia para decidir si el ítem está activo (ver `Encargos`). */
    activeWhen?: (pathname: string) => boolean;
    /**
     * El ítem NO navega dentro del panel: hace algo (hoy, abrir el generador 3D
     * en otra pestaña). Se dibuja como botón y `to` queda solo como clave.
     */
    onSelect?: () => void;
    /** Sin este permiso el ítem no se dibuja. */
    accion?: Accion;
  }[];
}[] = [
  { items: [{ to: '/', label: 'Calculadora', icon: Calculator, end: true }] },
  /**
   * Finanzas = la PLATA; Operaciones = el TRABAJO (2026-11-06).
   *
   * El 2026-10-02 Finanzas se limpió de lo que no era dinero y quedó con 9 de
   * los 23 ítems, contra 1 de Operaciones: el menú estaba volcado de un lado.
   * El dueño movió Mostrador, Encargos y Compras, que son cosas que HACE todos
   * los días, no cifras que consulta. Quedan 6 y 4.
   *
   * ⚠️ **"Por cobrar" se queda en Finanzas a propósito, aunque sea una pestaña
   * de Encargos** (`/orders/por-cobrar`, misma pantalla). Es lo que te deben, y
   * se mira al lado de Caja y Deuda: la pregunta "¿quién me debe?" es
   * financiera, no operativa. Que por dentro sea Encargos es del código, no de
   * cómo se usa — así que el menú sigue el uso.
   *
   * ⚠️ **Compras se fue, pero Deuda se quedó**, y las dos hablan del mismo
   * dinero: la deuda con proveedores sale de las facturas de Compras. Se avisó
   * y el dueño lo eligió igual: comprar es aprovisionar, y el total
   * consolidado lo sigue dando Deuda. Si alguna vez cuesta encontrar a quién se
   * le debe, el arreglo es un acceso desde Deuda, no devolver Compras acá.
   */
  {
    heading: 'Finanzas',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/expenses', label: 'Gastos', icon: Receipt },
      // Acceso directo a una PESTAÑA de Encargos: es consulta frecuente y el
      // dueño no quiso perder el click directo.
      { to: '/orders/por-cobrar', label: 'Por cobrar', icon: HandCoins },
      { to: '/cash', label: 'Caja', icon: Wallet },
      { to: '/loans', label: 'Deuda', icon: Landmark },
      { to: '/goals', label: 'Metas', icon: Target },
    ],
  },
  {
    // En el orden del trabajo real: se vende en el mostrador, se toma el
    // encargo, se imprime y se repone el material.
    heading: 'Operaciones',
    items: [
      { to: '/sales', label: 'Mostrador', icon: TrendingUp },
      {
        to: '/orders',
        label: 'Encargos',
        icon: Package,
        // `/orders/por-cobrar` empieza con `/orders`, así que sin esto se
        // resaltaban DOS ítems del menú a la vez — y siguen en categorías
        // distintas, con lo cual se verían resaltadas las dos secciones. El
        // detalle de un encargo (`/orders/:id`) sí tiene que resaltar Encargos.
        activeWhen: (p) => p.startsWith('/orders') && p !== '/orders/calendario' && p !== '/orders/por-cobrar',
      },
      { to: '/production', label: 'Producción', icon: Activity },
      // El generador de archivos .3mf es un servicio aparte (repo privado
      // `calc3d-generador`): se abre en otra pestaña con un pase de la API.
      { to: '#generador-3d', label: 'Generador 3D', icon: ExternalLink, onSelect: abrirGenerador, accion: 'generator.open' },
      // El espejo de "Por cobrar": lo que TÚ debes por lo que encargaste.
      { to: '/compras', label: 'Compras', icon: FileText },
    ],
  },
  {
    heading: 'Marketing',
    items: [{ to: '/campaigns', label: 'Publicidad', icon: Megaphone }],
  },
  {
    // La bandeja es trabajo ENTRANTE, no un catálogo: no era una "definición".
    heading: 'Tienda',
    items: [
      // `end` para que "Tienda" no quede resaltada también en /store/banners y /store/requests.
      { to: '/store', label: 'Tienda', icon: Store, end: true },
      { to: '/store/banners', label: 'Banners', icon: GalleryHorizontalEnd },
      { to: '/store/colecciones', label: 'Colecciones', icon: Layers },
      { to: '/store/trabajos', label: 'Trabajos entregados', icon: Award },
      { to: '/store/requests', label: 'Bandeja de tienda', icon: Inbox, badge: 'store-requests' },
    ],
  },
  {
    heading: 'Directorio',
    items: [
      { to: '/contacts', label: 'Contactos', icon: Users },
      { to: '/map', label: 'Mapa', icon: MapPin },
    ],
  },
  {
    // Categoría propia (2026-09-13): antes era una sola página con pestañas en
    // Definiciones. Sin "Materiales" desde 2026-09-14: la ficha vive en Stock del mes.
    heading: 'Filamento',
    items: [
      { to: '/filament/stock', label: 'Stock del mes', icon: Disc3 },
      { to: '/filament/compras', label: 'Compras', icon: ShoppingCart },
      { to: '/filament/analisis', label: 'Análisis', icon: PieChart },
    ],
  },
  {
    // "Definiciones" no decía qué había adentro. Son catálogos, y las rutas ya
    // se llamaban `/catalogs/*`: el nombre ahora coincide con el código.
    heading: 'Catálogos',
    items: [
      { to: '/catalogs/printers', label: 'Impresoras', icon: Printer },
      { to: '/catalogs/components', label: 'Insumos', icon: Puzzle },
    ],
  },
  { items: [{ to: '/settings', label: 'Configuración', icon: SettingsIcon }] },
];

/** Ítem de navegación con indicador de oro animado (layoutId) cuando está activo. */
function NavItem({
  item,
  onNavigate,
}: {
  item: {
    to: string;
    label: string;
    icon: typeof Calculator;
    end: boolean;
    badge?: string;
    activeWhen?: (pathname: string) => boolean;
    onSelect?: () => void;
  };
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const forzarActivo = item.activeWhen?.(pathname);
  if (item.onSelect) {
    const alElegir = item.onSelect;
    return (
      <button
        type="button"
        aria-label={`${item.label} (se abre en otra pestaña)`}
        onClick={() => {
          alElegir();
          onNavigate?.();
        }}
        className="group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <item.icon className="relative h-4 w-4" />
        <span className="relative">{item.label}</span>
      </button>
    );
  }
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive: rutaActiva }) =>
        cn(
          'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          (forzarActivo ?? rutaActiva)
            ? 'text-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        )
      }
    >
      {({ isActive: rutaActiva }) => {
        const isActive = forzarActivo ?? rutaActiva;
        return (
        <>
          {isActive && (
            <motion.span
              layoutId="nav-active"
              className="absolute inset-0 rounded-lg border border-brand-blue/40 bg-brand-blue/15 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.06)]"
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            />
          )}
          {isActive && (
            <motion.span
              layoutId="nav-active-bar"
              className="absolute inset-y-0 left-0 my-auto h-5 w-1 rounded-r-full bg-brand-yellow shadow-glow-sm"
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            />
          )}
          <item.icon
            className={cn(
              'relative h-4 w-4 transition-colors',
              isActive && 'text-brand-yellow-ink',
            )}
          />
          <span className="relative">{item.label}</span>
          {item.badge === 'store-requests' && <PendingStoreBadge />}
        </>
        );
      }}
    </NavLink>
  );
}

/**
 * Contador de solicitudes sin revisar. Va en el menú porque la bandeja se llena
 * SOLA (la escribe un visitante, no el dueño): sin un aviso a la vista, un
 * pedido puede quedarse días ahí sin que nadie lo mire.
 */
function PendingStoreBadge() {
  const { data } = useStoreRequestsPending();
  if (!data?.pending) return null;
  return (
    <span className="relative ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-brand-yellow px-1.5 text-[11px] font-bold tabular-nums text-brand-yellow-foreground">
      {data.pending}
    </span>
  );
}

/**
 * El MISMO contador, pero en el encabezado de un grupo CERRADO.
 *
 * ⚠️ El acordeón abre un grupo a la vez (decisión del dueño), así que el grupo
 * "Tienda" va a estar cerrado casi siempre y su badge quedaría invisible — un
 * contador que no se ve no avisa de nada, que es justo lo que esta bandeja
 * necesita porque se llena sola. Por eso burbujea al encabezado (2026-10-02).
 */
function GroupPendingBadge({ visible }: { visible: boolean }) {
  const { data } = useStoreRequestsPending();
  if (!visible || !data?.pending) return null;
  return (
    <span
      aria-label={`${data.pending} pedido(s) de la tienda sin revisar`}
      className="grid h-4 min-w-4 place-items-center rounded-full bg-brand-yellow px-1 text-[10px] font-bold tabular-nums text-brand-yellow-foreground"
    >
      {data.pending}
    </span>
  );
}

/** true si alguno de los ítems del grupo lleva contador. */
const groupHasBadge = (items: { badge?: string }[]) => items.some((i) => i.badge);

const OPEN_GROUP_KEY = 'nav-open-group';

/** El grupo con encabezado que contiene la página actual, o null (Calculadora, Configuración). */
function groupOf(pathname: string): string | null {
  const grupo = navGroups.find(
    (g) =>
      g.heading &&
      g.items.some((i) => (i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`))),
  );
  return grupo?.heading ?? null;
}

/** Al abrir: el grupo de la página actual; si no hay, el último que quedó abierto. */
function loadOpenGroup(pathname: string): string | null {
  const actual = groupOf(pathname);
  if (actual) return actual;
  try {
    const saved = localStorage.getItem(OPEN_GROUP_KEY);
    return saved && navGroups.some((g) => g.heading === saved) ? saved : null;
  } catch {
    // Sin almacenamiento (modo privado): arranca con todo cerrado.
    return null;
  }
}

function saveOpenGroup(heading: string | null) {
  try {
    if (heading) localStorage.setItem(OPEN_GROUP_KEY, heading);
    else localStorage.removeItem(OPEN_GROUP_KEY);
  } catch {
    // Sin almacenamiento: el grupo abierto se recuerda solo mientras dure la página.
  }
}

/** Contenido del menú lateral, reutilizado en escritorio (fijo) y móvil (drawer).
 *  Los grupos con encabezado son un ACORDEÓN (decisión del dueño, 2026-09-14):
 *  abrir uno cierra el que estaba abierto, y tocar el abierto lo cierra. El grupo
 *  de la página actual se abre solo. Los grupos sin encabezado (Calculadora,
 *  Configuración) quedan siempre visibles. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [openGroup, setOpenGroup] = useState<string | null>(() => loadOpenGroup(pathname));

  const toggle = (heading: string) => {
    const next = openGroup === heading ? null : heading;
    setOpenGroup(next);
    saveOpenGroup(next);
  };

  // Al llegar a una página de otro grupo (buscador Ctrl-K, un enlace), se abre ese
  // grupo para que siempre se vea dónde estás.
  useEffect(() => {
    const actual = groupOf(pathname);
    if (!actual) return;
    setOpenGroup(actual);
    saveOpenGroup(actual);
  }, [pathname]);

  return (
    <>
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <div>
            <div className="font-display text-lg font-bold leading-none">Calc3D</div>
            <div className="text-[11px] text-muted-foreground">Precios para impresión 3D</div>
          </div>
        </div>
        {onNavigate && (
          <button
            onClick={onNavigate}
            aria-label="Cerrar menú"
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-2">
        {navGroups.map((group, gi) => {
          const items = (
            <>
              {group.items.filter((i) => !i.accion || (user && puede(user.role, i.accion))).map((item) => (
                <NavItem key={item.to} item={{ ...item, end: item.end ?? false }} onNavigate={onNavigate} />
              ))}
            </>
          );
          // Grupos sin encabezado: siempre visibles.
          if (!group.heading) {
            return (
              <div key={gi} className="space-y-1">
                {items}
              </div>
            );
          }
          const isOpen = openGroup === group.heading;
          return (
            <div key={gi} className="space-y-1">
              <button
                type="button"
                onClick={() => toggle(group.heading!)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between rounded-md px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 transition-colors hover:text-foreground"
              >
                {group.heading}
                <span className="flex items-center gap-1.5">
                  {groupHasBadge(group.items) && <GroupPendingBadge visible={!isOpen} />}
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform duration-200', !isOpen && '-rotate-90')}
                  />
                </span>
              </button>
              {/* Colapso suave por grid-rows (sin medir alturas en JS). */}
              <div
                className="grid transition-[grid-template-rows] duration-200 ease-out"
                style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
              >
                <div className="space-y-1 overflow-hidden">{items}</div>
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-border/70 p-3">
        <div className="px-2 pb-2 text-xs text-muted-foreground">
          {user?.email}
          {user && ` · ${NOMBRE_ROL[user.role]}`}
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

/** Fija en la barra de arriba: explica por qué no hay botones. */
export function InsigniaSoloLectura() {
  const { user } = useAuth();
  if (user?.role !== 'READER') return null;
  return <Badge variant="brand">Solo lectura</Badge>;
}

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={200}>
      <ConfirmProvider>
        <div className="flex min-h-screen">
      <AnimatedBackground />
      {/* Sidebar FIJA en escritorio */}
      <aside className="surface-grid glass sticky top-0 hidden h-screen w-60 shrink-0 flex-col rounded-none border-y-0 border-l-0 md:flex">
        <SidebarContent />
      </aside>

      {/* Drawer DINÁMICO en móvil.
          Render condicional directo (SIN AnimatePresence): en esta versión de `motion`,
          AnimatePresence con un hijo condicional no desmonta el overlay al cerrar (backdrop
          y X no cerraban; mismo bug que hubo en CommandPalette). El cierre es inmediato y
          fiable; la animación de ENTRADA se conserva con initial/animate. */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <motion.div
            className="absolute inset-0 bg-background/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />
          <motion.aside
            className="surface-grid glass absolute inset-y-0 left-0 flex w-64 flex-col rounded-none border-y-0 border-l-0 shadow-xl"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </motion.aside>
        </div>
      )}

      {/* ⚠️ `overflow-x-clip` + `min-w-0`, NO `overflow-x-hidden`. Los tres recortan
          el desborde horizontal igual, pero:

          1. `hidden` convierte a <main> en contenedor de scroll (si un eje no es
             `visible`, el otro computa `auto`), y entonces el `sticky` del header de
             abajo se ancla a <main> — que con `min-h-screen` crece con el contenido y
             NUNCA scrollea. El que scrollea es el documento, así que el header se iba
             con la página en TODAS las pantallas. `clip` no crea scrollport: el
             header se ancla al viewport y se pega de verdad.
          2. `min-w-0` NO es decorativo. <main> es un flex item (`flex-1`), y era
             `hidden` quien le suprimía el `min-width: auto` de flexbox. `clip` no lo
             suprime, así que sin `min-w-0` <main> crece hasta el ancho intrínseco de
             su contenido (medido: 512 px en /cash y 481 en /loans a 375 de viewport)
             y el desborde pasa a ser scroll horizontal de toda la página. */}
      <main className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Navbar superior fija */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border/70 bg-background/70 px-4 py-3 backdrop-blur-xl md:px-8">
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú"
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 md:hidden">
            <BrandMark />
            <span className="font-display text-sm font-bold">Calc3D</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <InsigniaSoloLectura />
            <CommandPaletteButton />
            <RateBadge />
            <ThemeToggle withLabel />
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
          <Outlet />
        </div>
      </main>

          <CommandPalette />
          <Toaster />
        </div>
      </ConfirmProvider>
    </TooltipProvider>
  );
}

/** Marca: cuadro azul con acento amarillo pulsante. */
function BrandMark() {
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-blue text-white shadow-glow-blue ring-1 ring-inset ring-white/10">
      <Box className="h-5 w-5" />
      <motion.span
        className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-yellow ring-2 ring-background"
        animate={{ opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      />
    </span>
  );
}
