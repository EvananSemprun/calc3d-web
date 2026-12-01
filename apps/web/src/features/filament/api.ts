import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FilaDeConsumoPorMes,
  FilamentPurchase,
  MaterialStatus,
  RestockGroup,
  StockCountRow,
  StockMonthCloseDto,
  StockMonthStatus,
  TipoDeCarrete,
  TipoDeCarreteCreate,
  TipoDeCarreteUpdate,
  ValorDelInventario,
} from '@calc3d/shared';
import { api } from '@/lib/api';
import type { DateRange } from '@/features/finance/DateRange';

/** Resumen del mes que devuelve `GET /filament/summary`. */
export interface FilamentSummary {
  month: string;
  totalRolls: number;
  running: number;
  /** null si alguno de los dos meses no está cerrado */
  consumption: number | null;
  purchased: number;
  /** qué comprar, POR TIPO + COLOR, de más comprado a menos */
  restock: RestockGroup[];
  pendingBrandCheck: number;
  /** colores contados: todos si el mes está cerrado, ninguno si está abierto */
  countedColors: number;
  totalColors: number;
  /** rollos comprados por color, en promedio: el umbral de "los que más se compran" */
  averagePurchased: number;
  /** cuánto vale en dinero el filamento que queda; todo en 0 si el mes está abierto */
  valor: ValorDelInventario;
  /** true si el mes está CERRADO: solo entonces los números son finales */
  complete: boolean;
  /**
   * Fichas que conviene descontinuar al cerrar (0 rollos y sin compras en 3 meses).
   * Vacío con el mes abierto. ⚠️ Opcional a propósito: un resumen en caché de antes de
   * este campo (o una API vieja) no lo trae, y la pantalla no puede caerse por eso.
   */
  sinUso?: { materialId: string; name: string; brand: string | null; color: string | null }[];
}

const params = (r: Pick<DateRange, 'from' | 'to'>) => ({
  ...(r.from && { from: r.from }),
  ...(r.to && { to: r.to }),
});

/** Compras de filamento, con el costo por rollo y por gramo ya derivados. */
export function useFilamentPurchases(range: Pick<DateRange, 'from' | 'to'>) {
  return useQuery({
    queryKey: ['filament-purchases', range.from ?? null, range.to ?? null],
    queryFn: async () => {
      const { data } = await api.get<FilamentPurchase[]>('/filament/purchases', {
        params: params(range),
      });
      return data;
    },
  });
}

/**
 * La tabla mes a mes de Análisis: compras, inventario, consumo y ajuste.
 *
 * ⚠️ El panel NO calcula nada de esto: lo arma `ConsumoService` (la misma
 * cuenta del Resultado). Su clave cuelga de `filament-summary` a propósito:
 * cerrar o reabrir un mes y corregir compras ya invalidan ese prefijo.
 */
export function useConsumoPorMes() {
  return useQuery({
    queryKey: ['filament-summary', 'consumo'],
    queryFn: async () => {
      const { data } = await api.get<{ meses: FilaDeConsumoPorMes[] }>('/filament/consumo');
      return data.meses;
    },
  });
}

/** El conteo del mes (`AAAA-MM`), con todos los materiales. */
export function useFilamentStock(month: string) {
  return useQuery({
    queryKey: ['filament-stock', month],
    queryFn: async () => {
      const { data } = await api.get<StockCountRow[]>('/filament/stock', { params: { month } });
      return data;
    },
  });
}

/**
 * El ÚLTIMO mes con el conteo cerrado (`AAAA-MM`), o null si todavía no se
 * cerró ninguno. Lo pide el aviso del Dashboard que recuerda contar.
 *
 * ⚠️ **No se puede reemplazar por `useFilamentMonthStatus(mesAnterior)`**: ese
 * dice si septiembre está cerrado, pero no distingue "no lo cerró" de "este
 * negocio todavía no cerró ningún mes" — que es justo el caso en el que el
 * aviso NO tiene que aparecer (ver `conteoDeStockPendiente` en shared).
 */
export function useLastClosedStockMonth() {
  return useQuery({
    queryKey: ['filament-last-closed'],
    queryFn: async () => {
      const { data } = await api.get<{ month: string | null }>('/filament/stock/last-closed');
      return data;
    },
  });
}

export function useFilamentSummary(month: string) {
  return useQuery({
    queryKey: ['filament-summary', month],
    queryFn: async () => {
      const { data } = await api.get<FilamentSummary>('/filament/summary', { params: { month } });
      return data;
    },
  });
}

/** Si el mes está cerrado y desde cuándo se puede cerrar. */
export function useFilamentMonthStatus(month: string) {
  return useQuery({
    queryKey: ['filament-month-status', month],
    queryFn: async () => {
      const { data } = await api.get<StockMonthStatus>('/filament/stock/status', { params: { month } });
      return data;
    },
    // Global está apagado: acá sí conviene, porque "se puede cerrar" cambia con
    // la fecha y la pestaña puede quedar abierta de un día para otro.
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.data?.canClose || q.state.data?.closed ? false : 5 * 60_000),
  });
}

/**
 * Tras cerrar o reabrir cambian el conteo, el resumen y el estado del mes.
 * Devuelve una promesa y refresca el estado AL FINAL: así la mutación sigue
 * "pendiente" hasta que llegan los datos nuevos (evita un doble clic que
 * mande un segundo cierre y choque 409 contra el servidor) y nunca se llega a
 * ver "Cerrado" con las filas viejas todavía en pantalla.
 * También `materials`: el aviso «0 al cierre» de la calculadora depende del
 * último mes cerrado.
 */
function useInvalidarStock() {
  const qc = useQueryClient();
  return async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['filament-stock'] }),
      qc.invalidateQueries({ queryKey: ['filament-summary'] }),
      qc.invalidateQueries({ queryKey: ['materials'] }),
    ]);
    await qc.invalidateQueries({ queryKey: ['filament-month-status'] });
  };
}

/** Cierra el mes con todas las casillas: la única forma de guardar el conteo. */
export function useCloseStockMonth() {
  const invalidar = useInvalidarStock();
  return useMutation({
    mutationFn: async (dto: StockMonthCloseDto) => {
      const { data } = await api.post<StockMonthStatus>('/filament/stock/close', dto);
      return data;
    },
    onSuccess: invalidar,
  });
}

/** Reabre un mes cerrado para corregirlo. */
export function useReopenStockMonth() {
  const invalidar = useInvalidarStock();
  return useMutation({
    mutationFn: async (month: string) => {
      const { data } = await api.post<StockMonthStatus>('/filament/stock/reopen', { month });
      return data;
    },
    onSuccess: invalidar,
  });
}

/**
 * Tras corregir, descontinuar o borrar una ficha cambian el catálogo (calculadora
 * y Gastos), el conteo, la reposición y los nombres en Compras.
 */
function useInvalidarFichas() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['materials', 'filament-stock', 'filament-summary', 'filament-purchases'].map((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

/** Corregir tipeos de una ficha: solo nombre y color (el precio sale de la compra). */
export function useCorrectMaterial() {
  const invalidar = useInvalidarFichas();
  return useMutation({
    mutationFn: async ({
      id,
      ...correccion
    }: {
      id: string;
      name: string;
      color: string | null;
      brand: string | null;
      type: string | null;
    }) => {
      const { data } = await api.patch(`/materials/${id}`, correccion);
      return data;
    },
    onSuccess: invalidar,
  });
}

/** Descontinuar o reactivar una ficha. La reposición depende del estado. */
export function useSetMaterialStatus() {
  const invalidar = useInvalidarFichas();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: MaterialStatus }) => {
      const { data } = await api.patch(`/materials/${id}/status`, { status });
      return data;
    },
    onSuccess: invalidar,
  });
}

/** Solo anda con una ficha sin compras ni conteos (`canDelete`); si no, la API da 409. */
export function useDeleteMaterial() {
  const invalidar = useInvalidarFichas();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/materials/${id}`);
    },
    onSuccess: invalidar,
  });
}

/**
 * Cambiar el estado de VARIAS fichas en un solo pedido («descontinuar toda la
 * marca»). Un pedido y no N: si uno fallara a la mitad, la marca quedaría
 * descontinuada a medias; el servidor lo aplica entero o no lo aplica.
 */
export function useSetMaterialStatusBatch() {
  const invalidar = useInvalidarFichas();
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: MaterialStatus }) => {
      const { data } = await api.patch<{ updated: number }>('/materials/status/batch', { ids, status });
      return data;
    },
    onSuccess: invalidar,
  });
}

/**
 * TIPOS DE CARRETE (Configuración → Filamento): cuánto pesa el carrete vacío de
 * cada marca. Se usa para pesar un rollo empezado (balanza − carrete).
 */
export function useTiposDeCarrete() {
  return useQuery({
    queryKey: ['tipos-de-carrete'],
    queryFn: async () => (await api.get<TipoDeCarrete[]>('/settings/carretes')).data,
  });
}

export function useSaveTipoDeCarrete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: (TipoDeCarreteCreate | TipoDeCarreteUpdate) & { id?: string }) =>
      id ? api.patch(`/settings/carretes/${id}`, dto) : api.post('/settings/carretes', dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tipos-de-carrete'] }),
  });
}

/** El servidor da 409 (con el motivo) si algún cierre de mes ya usó el tipo. */
export function useDeleteTipoDeCarrete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => api.delete(`/settings/carretes/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tipos-de-carrete'] }),
  });
}
