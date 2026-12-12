import { useState, type FormEvent } from 'react';
import { Copy, KeyRound, Plus } from 'lucide-react';
import type { ApiTokenView } from '@calc3d/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Field,
  Input,
  TableSkeleton,
} from '@/components/ui';
import { Dialog, useConfirm } from '@/components/overlays';
import { notify } from '@/components/toast';
import { copiarTexto } from '@/features/store/copiar-texto-promo';
import { apiErrorMessage } from '@/lib/api';
import { momento } from '@/lib/momento';
import { useAccesos, useCrearAcceso, useRevocarAcceso } from './api';

/** ACCESOS — tokens para que otro programa LEA los datos del negocio (solo el Dueño). */
export function AccesosSection() {
  const { data, isLoading, isError, error } = useAccesos();
  const [creando, setCreando] = useState(false);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Accesos</CardTitle>
            <p className="text-sm text-muted-foreground">
              Un token deja que otro programa lea los datos del negocio. No puede crear, cambiar ni
              borrar nada. Crea uno por programa: así cortas uno sin tocar los demás.
            </p>
          </div>
          <Button accion="tokens.manage" variant="accent" size="sm" onClick={() => setCreando(true)}>
            <Plus className="h-4 w-4" /> Nuevo token
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton rows={2} cols={3} />
        ) : isError ? (
          <p className="text-sm text-destructive">{apiErrorMessage(error)}</p>
        ) : !data?.length ? (
          <EmptyState
            icon={KeyRound}
            title="Todavía no hay tokens"
            description="Crea uno cuando quieras conectar una hoja de cálculo o un asistente."
          />
        ) : (
          <ul className="space-y-2">
            {data.map((t) => (
              <Fila key={t.id} token={t} />
            ))}
          </ul>
        )}
      </CardContent>
      {creando && <NuevoToken onClose={() => setCreando(false)} />}
    </Card>
  );
}

function Fila({ token: t }: { token: ApiTokenView }) {
  const confirm = useConfirm();
  const revocar = useRevocarAcceso();
  const pedir = async () => {
    const ok = await confirm({
      title: `¿Revocar «${t.name}»?`,
      description: 'Deja de servir al instante y no se puede recuperar: habría que crear otro.',
      confirmLabel: 'Revocar',
      tone: 'destructive',
    });
    if (ok) {
      revocar.mutate(t.id, {
        onSuccess: () => notify.success(`«${t.name}» ya no sirve`),
        onError: (e) => notify.error(apiErrorMessage(e)),
      });
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card p-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{t.name}</span>
          <Badge variant={t.revokedAt ? 'outline' : 'success'}>{t.revokedAt ? 'Revocado' : 'Activo'}</Badge>
        </p>
        <p className="font-mono text-xs text-muted-foreground">{t.prefix}…</p>
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>Creado: {momento(t.createdAt)}</span>
          <span>Último uso: {momento(t.lastUsedAt)}</span>
        </p>
      </div>
      {!t.revokedAt && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Revocar ${t.name}`}
          disabled={revocar.isPending}
          onClick={() => void pedir()}
        >
          Revocar
        </Button>
      )}
    </li>
  );
}

function NuevoToken({ onClose }: { onClose: () => void }) {
  const crear = useCrearAcceso();
  const [name, setName] = useState('');
  const token = crear.data?.token;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      crear.mutate({ name: name.trim() }, { onError: (err) => notify.error(apiErrorMessage(err)) });
    }
  };

  if (token) {
    return (
      <Dialog open onOpenChange={(n) => !n && onClose()} title={`Token de «${name.trim()}»`}>
        <div className="space-y-3">
          <p role="alert" className="rounded-lg border border-brand-yellow-ink/40 bg-brand-yellow-ink/10 p-3 text-sm">
            No se vuelve a mostrar: guárdalo ahora.
          </p>
          <div className="flex gap-2">
            <Input
              readOnly
              aria-label="Token"
              className="font-mono"
              value={token}
              onFocus={(e) => e.target.select()}
            />
            <Button variant="outline" onClick={() => void copiarTexto(token)}>
              <Copy className="h-4 w-4" /> Copiar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Se envía en la cabecera <code>Authorization: Bearer …</code>. Quien lo tenga puede leer
            todo el negocio: trátalo como una contraseña.
          </p>
          <div className="flex justify-end">
            <Button variant="accent" onClick={onClose}>
              Ya lo guardé
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(n) => !n && onClose()} title="Nuevo token">
      <form className="space-y-3" onSubmit={enviar}>
        <Field label="Nombre" hint="Para reconocerlo después: qué programa lo va a usar." required>
          <Input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={!name.trim() || crear.isPending}>
            {crear.isPending ? 'Creando…' : 'Crear token'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
