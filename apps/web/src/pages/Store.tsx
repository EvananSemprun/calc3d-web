import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Copy, Eye, EyeOff, ImageOff, Plus, Store as StoreIcon, Tags, Zap } from 'lucide-react';
import { arbolDeCategorias, categoriaConSusHijas, etiquetaDeHija } from '@calc3d/shared';
import { usePuede } from '@/auth/permisos';
import { useMoney } from '@/features/settings/useSettings';
import { useUsdt } from '@/features/settings/useUsdt';
import { apiErrorMessage } from '@/lib/api';
import { notify } from '@/components/toast';
import {
  moveItem,
  useCreateStoreProduct,
  useReorderStoreProducts,
  useSetStoreCategoryVisibility,
  useStoreCategories,
  useStoreProducts,
  useStoreStatus,
  useUpdateStoreProduct,
  type StoreProduct,
} from '@/features/store/api';
import { FlashSaleDialog } from '@/features/store/FlashSaleDialog';
import { ReorderControls } from '@/features/store/ReorderControls';
import { copiarTextoPromo } from '@/features/store/copiar-texto-promo';
import { StoreCategoriesModal } from '@/features/store/StoreCategoriesModal';
import { useConfirm } from '@/components/overlays';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  FilterBar,
  Select,
  Stat,
  Switch,
  TableSkeleton,
} from '@/components/ui';

type Filtro = 'todos' | 'publicados' | 'borradores';

/**
 * Vitrina del panel: lo que se publica en la tienda. Es un catálogo APARTE del
 * de Productos — allá vive el costeo, acá lo que ve el cliente.
 */
export function StorePage() {
  const navigate = useNavigate();
  const { money, percent } = useMoney();
  const { data: products = [], isLoading } = useStoreProducts();
  const { data: status } = useStoreStatus();
  const create = useCreateStoreProduct();
  const reorder = useReorderStoreProducts();

  const [categoriaF, setCategoriaF] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [categorias, setCategorias] = useState(false);
  const [flash, setFlash] = useState(false);

  // Las opciones salen de las CATEGORÍAS y no de los productos: una madre cuyos productos
  // están todos en sus hijas no aparecería nunca. Y se filtra por ID: dos subcategorías
  // homónimas bajo madres distintas («Autos») son dos opciones, no una.
  const { data: listaCategorias = [] } = useStoreCategories();
  const arbolCategorias = arbolDeCategorias(listaCategorias);
  // Una categoría que se borró dejaría el select en blanco y la vitrina vacía.
  const categoriaSegura = listaCategorias.some((c) => c.id === categoriaF) ? categoriaF : '';
  // Filtrar por una madre incluye a sus hijas. Es la MISMA función que usa el servidor
  // al prender o apagar la categoría: el aviso cuenta lo mismo que se va a cambiar.
  const idsDelFiltro = categoriaSegura
    ? new Set(categoriaConSusHijas(listaCategorias, categoriaSegura))
    : null;
  const visible = products.filter((p) => {
    if (idsDelFiltro && !(p.categoryId && idsDelFiltro.has(p.categoryId))) return false;
    if (filtro === 'publicados') return p.visible;
    if (filtro === 'borradores') return !p.visible;
    return true;
  });

  const publicados = products.filter((p) => p.visible).length;

  // PRENDER O APAGAR LA CATEGORÍA ELEGIDA (2026-12-01): todos sus productos y los de sus
  // hijas, sin mirar el filtro de estado (el servidor tampoco lo mira).
  const confirm = useConfirm();
  const visibilidad = useSetStoreCategoryVisibility();
  const deLaCategoria = idsDelFiltro
    ? products.filter((p) => p.categoryId && idsDelFiltro.has(p.categoryId))
    : [];
  const borradoresDeLaCategoria = deLaCategoria.filter((p) => !p.visible).length;
  const publicadosDeLaCategoria = deLaCategoria.length - borradoresDeLaCategoria;
  const nombreCategoria = listaCategorias.find((c) => c.id === categoriaSegura)?.name ?? '';
  const conHijas = idsDelFiltro && idsDelFiltro.size > 1 ? ', contando sus subcategorías' : '';

  const cambiarCategoria = async (visible: boolean) => {
    const n = visible ? borradoresDeLaCategoria : publicadosDeLaCategoria;
    const ok = await confirm(
      visible
        ? {
            title: `¿Publicar todo «${nombreCategoria}»?`,
            description: `${n === 1 ? 'Se va a publicar 1 producto que hoy está' : `Se van a publicar ${n} productos que hoy están`} en borrador${conHijas}. Si alguno lo tenías oculto a propósito, después vas a tener que ocultarlo a mano.`,
            confirmLabel: 'Publicar todo',
          }
        : {
            title: `¿Ocultar todo «${nombreCategoria}»?`,
            description: `${n === 1 ? '1 producto deja' : `${n} productos dejan`} de verse en la tienda${conHijas}. ${n === 1 ? 'Pasa' : 'Pasan'} a borrador; no se borra nada.`,
            confirmLabel: 'Ocultar todo',
            tone: 'destructive',
          },
    );
    if (!ok) return;
    try {
      const r = await visibilidad.mutateAsync({ id: categoriaSegura, visible });
      const uno = r.cambiados === 1;
      notify.success(
        visible
          ? `${uno ? 'Se publicó 1 producto' : `Se publicaron ${r.cambiados} productos`} de «${nombreCategoria}».`
          : `${uno ? 'Se ocultó 1 producto' : `Se ocultaron ${r.cambiados} productos`} de «${nombreCategoria}».`,
      );
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  // Reordenar con la lista filtrada sería mentiroso: "mover antes" movería el
  // producto respecto a lo que se ve, no respecto a la vitrina real. Con filtro
  // activo los controles se ocultan y se explica por qué.
  const puedeOrdenar = usePuede('store.catalog.manage');
  const filtrando = !!categoriaSegura || filtro !== 'todos';

  const mover = async (from: number, to: number) => {
    const ids = moveItem(products, from, to).map((p) => p.id);
    try {
      await reorder.mutateAsync(ids);
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  const nuevo = async () => {
    try {
      const creado = await create.mutateAsync({
        name: 'Producto sin nombre',
        priceUsd: 0,
        kind: 'PHYSICAL',
        minQty: 1,
        visible: false,
        custom: false,
        specs: [],
        priceTiers: [],
        optionGroups: [],
      });
      navigate(`/store/${creado.id}`);
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-8 w-1 rounded-full bg-brand-yellow shadow-glow-sm" />
          <div>
            <h1 className="font-display text-2xl font-bold">Tienda</h1>
            <p className="text-sm text-muted-foreground">
              Lo que se publica en la web de ventas. Los borradores no salen a la calle.
            </p>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Button accion="store.catalog.manage" variant="outline" onClick={() => setCategorias(true)}>
            <Tags className="h-4 w-4" /> Categorías
          </Button>
          <Button accion="settings.manage" variant="outline" onClick={() => setFlash(true)}>
            <Zap className="h-4 w-4" /> Flash Sale
          </Button>
          <Button accion="store.product.create" onClick={nuevo} disabled={create.isPending}>
            <Plus className="h-4 w-4" /> Nuevo producto
          </Button>
        </div>
      </div>

      {status && !status.storageReady && (
        <Card className="border-amber-500/50">
          <CardContent className="flex items-start gap-3 py-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p>
              <strong>Las fotos están deshabilitadas.</strong> Faltan las credenciales del
              almacenamiento en el servidor (las variables <code>R2_*</code>). Puedes cargar
              productos igual; las fotos se suben cuando estén configuradas.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="En el catálogo" value={String(products.length)} />
        <Stat
          label="Publicados"
          value={String(publicados)}
          sub={`${products.length - publicados} en borrador`}
        />
        <Stat
          label="Sin foto"
          value={String(products.filter((p) => p.images.length === 0).length)}
          accent={products.some((p) => p.visible && p.images.length === 0) ? 'yellow' : undefined}
          sub={
            products.some((p) => p.visible && p.images.length === 0)
              ? 'hay publicados sin foto'
              : 'todo con imagen'
          }
        />
      </div>

      <FilterBar>
        {listaCategorias.length > 0 && (
          <Select
            className="w-full sm:w-52"
            aria-label="Categoría"
            value={categoriaSegura}
            onChange={(e) => setCategoriaF(e.target.value)}
          >
            <option value="">Categoría: todas</option>
            {/* El Select de la casa ignora <optgroup>: la jerarquía va en el TEXTO, con
                sangría (espacios duros, que el HTML no colapsa). */}
            {arbolCategorias.flatMap(({ categoria, hijas }) => [
              <option key={categoria.id} value={categoria.id}>
                {categoria.name}
              </option>,
              ...hijas.map((h) => (
                <option key={h.id} value={h.id}>
                  {etiquetaDeHija(arbolCategorias, categoria, h)}
                </option>
              )),
            ])}
          </Select>
        )}
        <Select
          aria-label="Filtrar por estado de publicación"
          className="w-full sm:w-44"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as Filtro)}
        >
          <option value="todos">Estado: todos</option>
          <option value="publicados">Publicados</option>
          <option value="borradores">Borradores</option>
        </Select>
        {categoriaSegura && (
          <div className="col-span-full grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Button
              accion="store.product.publish"
              variant="outline"
              onClick={() => cambiarCategoria(true)}
              disabled={borradoresDeLaCategoria === 0 || visibilidad.isPending}
            >
              <Eye className="h-4 w-4" /> Publicar todo ({borradoresDeLaCategoria})
            </Button>
            <Button
              accion="store.product.publish"
              variant="outline"
              onClick={() => cambiarCategoria(false)}
              disabled={publicadosDeLaCategoria === 0 || visibilidad.isPending}
            >
              <EyeOff className="h-4 w-4" /> Ocultar todo ({publicadosDeLaCategoria})
            </Button>
          </div>
        )}
      </FilterBar>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={StoreIcon}
          title={products.length === 0 ? 'Todavía no hay nada en la tienda' : 'Sin resultados'}
          description={
            products.length === 0
              ? 'Carga un producto a mano, o publica uno desde un producto costeado o una cotización.'
              : 'Ningún producto coincide con los filtros.'
          }
        />
      ) : (
        <>
          {puedeOrdenar && filtrando && products.length > 1 && (
            <p className="text-xs text-muted-foreground">
              Para cambiar el orden de la vitrina, quita los filtros.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p, i) => (
              <StoreCard
                key={p.id}
                product={p}
                money={money}
                percent={percent}
                orden={filtrando || !puedeOrdenar ? null : { index: i, total: products.length, onMove: mover }}
              />
            ))}
          </div>
        </>
      )}

      <StoreCategoriesModal open={categorias} onOpenChange={setCategorias} />
      <FlashSaleDialog open={flash} onOpenChange={setFlash} />
    </div>
  );
}

function StoreCard({
  product,
  money,
  percent,
  orden,
}: {
  product: StoreProduct;
  money: (n: number) => string;
  percent: (f: number, d?: number) => string;
  orden: { index: number; total: number; onMove: (from: number, to: number) => void } | null;
}) {
  const foto = product.images[0];
  const precio = Number(product.priceUsd);
  const costo = product.costAtPublish == null ? null : Number(product.costAtPublish);
  const usdt = useUsdt();
  // El margen solo se puede mostrar si la ficha está enlazada a un costeo. Se mide contra
  // lo que REALMENTE entra (USDT), no contra la etiqueta en BCV: el precio y el costo no
  // están en la misma moneda y dividir uno por el otro infla el margen.
  const margen = usdt.margen(precio, costo);
  const markup = margen?.real ?? null;
  // Lectura INTERNA: el precio está en dólares BCV y en USDT entra menos.
  const enUsdt = usdt.enUsdt(precio);
  // Publicar sin entrar a la ficha (2026-12-01): el PATCH es parcial, viaja solo `visible`.
  const actualizar = useUpdateStoreProduct(product.id);
  const puedePublicar = usePuede('store.product.publish');
  const publicar = async (visible: boolean) => {
    try {
      await actualizar.mutateAsync({ visible });
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  return (
    /* `h-full` en los TRES niveles. Sin él, la tarjeta medía lo que medía su contenido
       mientras el contenedor se estiraba al alto de la fila: las tarjetas quedaban
       desparejas entre sí y los controles de orden —que se posicionan contra el
       contenedor— caían POR DEBAJO de la tarjeta, fuera de ella. */
    <div className="group relative h-full">
      <Link to={`/store/${product.id}`} className="block h-full">
        <Card className="flex h-full flex-col overflow-hidden transition-colors group-hover:border-brand-blue/40">
          {/* Cuadrada: las fotos del catálogo son 1254×1254 (1:1), así que así se ven
              enteras, sin recorte. ⚠️ Es el formato del PANEL; la tienda sigue con 4/3
              a propósito, que ahí está bien. Una foto que no sea 1:1 se recorta: por eso
              el formato está fijado. */}
          <div className="relative aspect-square w-full overflow-hidden bg-brand-blue/10">
            {foto ? (
              <img
                src={foto.url}
                alt={foto.alt ?? product.name}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <ImageOff className="h-7 w-7" />
              </div>
            )}
            {product.kind === 'SERVICE' && (
              // Debajo del interruptor, que vive fuera del enlace (ver abajo).
              <div className="absolute left-2 top-11">
                <Badge variant="outline">Servicio</Badge>
              </div>
            )}
          </div>
          <CardContent className="flex-1 space-y-1 py-3">
            <p className="truncate font-medium">{product.name}</p>
            <p className="text-sm text-muted-foreground">
              {money(precio)}
              {product.category && ` · ${product.category.name}`}
            </p>
            {enUsdt != null && (
              <p className="font-mono text-xs text-muted-foreground">≈ {enUsdt.toFixed(2)} USDT</p>
            )}
            {markup != null && (
              <p
                className={`font-mono text-xs ${
                  markup < 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'
                }`}
              >
                {markup < 0
                  ? `bajo costo · ${percent(markup, 0)}`
                  : `margen ${percent(markup, 0)}${margen?.convertido ? ' en USDT' : ' sobre el costo'}`}
              </p>
            )}
          </CardContent>
        </Card>
      </Link>
      {/* HERMANO del enlace, como «Copiar texto»: dentro, tocarlo abriría la ficha. El
          estado se lee en el texto Y en el color: un interruptor solo no dice en qué está. */}
      {puedePublicar ? (
      <Switch
        className="absolute left-2 top-2 rounded-md border border-border bg-background/90 py-0.5 pl-1 pr-2 text-xs font-medium"
        checked={product.visible}
        onChange={publicar}
        disabled={actualizar.isPending}
        ariaLabel={`Publicar ${product.name}`}
        label={product.visible ? 'Publicado' : 'Borrador'}
      />
      ) : (
        <span className="absolute left-2 top-2 rounded-md border border-border bg-background/90 px-2 py-0.5 text-xs font-medium">
          {product.visible ? 'Publicado' : 'Borrador'}
        </span>
      )}
      {product.promoText?.trim() && (
        // HERMANO del enlace, no hijo: dentro, tocarlo abriría la ficha además de copiar
        // (y un <button> dentro de un <a> no es HTML válido). SIEMPRE visible, sin hover:
        // copiar desde acá es la acción repetida que pidió el dueño, y `sm:` mide el ancho,
        // no si hay mouse (en una tableta táctil quedaba invisible). Va arriba a la DERECHA
        // para no chocar con las insignias de la izquierda.
        <button
          type="button"
          className="absolute right-2 top-2 inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background/90 px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label={`Copiar el texto de promoción de ${product.name}`}
          title="Copiar el texto de promoción, con el precio de hoy"
          onClick={() => copiarTextoPromo(product)}
        >
          <Copy className="h-3.5 w-3.5" /> Copiar texto
        </button>
      )}
      {orden && (
        <ReorderControls
          // En móvil no hay hover: si dependieran de él, serían invisibles justo en el
          // dispositivo por el que se descartó el arrastre. Siempre visibles ahí.
          className="absolute bottom-2 right-2 opacity-100 transition-opacity sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100"
          index={orden.index}
          total={orden.total}
          itemLabel={product.name}
          onMove={(to) => orden.onMove(orden.index, to)}
        />
      )}
    </div>
  );
}
