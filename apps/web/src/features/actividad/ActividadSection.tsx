import { useState } from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { ETIQUETA_ACCION, NOMBRE_ROL, ROLES, type ActividadView, type Rol } from '@calc3d/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  FilterBar,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { DateRangePicker, useDateRange } from '@/features/finance/DateRange';
import { useUsuarios } from '@/features/usuarios/api';
import { apiErrorMessage } from '@/lib/api';
import { momento } from '@/lib/momento';
import { cn } from '@/lib/utils';
import { useActividad } from './api';

/** Los registros que tienen página propia, y cómo se llama abrirla. */
const PAGINA: Record<string, { ruta: string; texto: string }> = {
  order: { ruta: '/orders', texto: 'Ver encargo' },
  storeProduct: { ruta: '/store', texto: 'Ver producto' },
  client: { ruta: '/contacts', texto: 'Ver contacto' },
};

function enlaceDe(a: ActividadView) {
  // Lo borrado ya no tiene página: el enlace llevaría a un error.
  if (!a.entityType || !a.entityId || a.action.endsWith('.delete')) return null;
  const pagina = PAGINA[a.entityType];
  return pagina ? { a: `${pagina.ruta}/${a.entityId}`, texto: pagina.texto } : null;
}

/** ACTIVIDAD — quién hizo qué y cuándo (solo el Dueño). Lo del Operador va resaltado. */
export function ActividadSection() {
  const [role, setRole] = useState<Rol | ''>('');
  const [userId, setUserId] = useState('');
  const { data: usuarios = [] } = useUsuarios();
  const rango = useDateRange('ALL');
  const q = useActividad({
    ...(role ? { role } : {}),
    ...(userId ? { userId } : {}),
    ...(rango.from ? { from: rango.from } : {}),
    ...(rango.to ? { to: rango.to } : {}),
  });
  const filas = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle>Actividad</CardTitle>
        <p className="text-sm text-muted-foreground">
          Quién hizo cada cambio, del más nuevo al más viejo. Lo que hizo un Operador va resaltado.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <FilterBar>
          <Select
            aria-label="Filtrar por usuario"
            className="w-full sm:w-48"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Usuario: todos</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filtrar por rol"
            className="w-full sm:w-40"
            value={role}
            onChange={(e) => setRole(e.target.value as Rol | '')}
          >
            <option value="">Rol: todos</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </Select>
          <DateRangePicker range={rango} />
        </FilterBar>

        {q.isLoading ? (
          <TableSkeleton rows={6} cols={2} />
        ) : q.isError && filas.length === 0 ? (
          <p className="text-sm text-destructive">{apiErrorMessage(q.error)}</p>
        ) : filas.length === 0 ? (
          <EmptyState
            icon={History}
            title="Sin actividad"
            description={
              role || userId || rango.from || rango.to
                ? 'Nada coincide con los filtros.'
                : 'Los cambios que haga cada persona van a aparecer aquí.'
            }
          />
        ) : (
          <ul className="space-y-1.5">
            {filas.map((a) => (
              <Renglon key={a.id} actividad={a} />
            ))}
          </ul>
        )}

        {q.hasNextPage && (
          <Button
            variant="outline"
            className="w-full"
            disabled={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function Renglon({ actividad: a }: { actividad: ActividadView }) {
  const delOperador = a.actorRole === 'OPERATOR';
  const enlace = enlaceDe(a);
  return (
    <li
      data-resaltado={delOperador || undefined}
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm',
        delOperador ? 'border-brand-yellow-ink/40 bg-brand-yellow-ink/10' : 'border-border/60',
      )}
    >
      <span className="font-semibold">{a.actorName}</span>
      <Badge variant={delOperador ? 'warning' : 'outline'}>{NOMBRE_ROL[a.actorRole]}</Badge>
      {/* Una acción que este panel todavía no conoce se muestra por su clave, no rompe la lista. */}
      <span>{ETIQUETA_ACCION[a.action]?.hecho ?? a.action}</span>
      {enlace && (
        <Link to={enlace.a} className="text-brand-yellow-ink underline-offset-2 hover:underline">
          {enlace.texto}
        </Link>
      )}
      <time dateTime={a.createdAt} className="ml-auto text-xs tabular-nums text-muted-foreground">
        {momento(a.createdAt)}
      </time>
    </li>
  );
}
