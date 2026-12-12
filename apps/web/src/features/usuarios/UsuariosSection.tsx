import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { NOMBRE_ROL, ROLES, type Rol, type UserView } from '@calc3d/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  Select,
  TableSkeleton,
} from '@/components/ui';
import { Dialog, useConfirm } from '@/components/overlays';
import { notify } from '@/components/toast';
import { apiErrorMessage } from '@/lib/api';
import { momento } from '@/lib/momento';
import {
  useActivarUsuario,
  useCambiarRol,
  useCrearUsuario,
  usePonerContrasena,
  useUsuarios,
} from './api';
import { generarContrasena } from './generar-contrasena';

const QUE_PUEDE: Record<Rol, string> = {
  OWNER: 'Todo, incluidos los usuarios y la configuración.',
  OPERATOR:
    'Ve todo. Toma encargos, abonos y ventas, carga contactos y prepara productos en borrador.',
  READER: 'Ve todo y no cambia nada.',
};

/**
 * USUARIOS — quién entra al panel y con qué rol (solo el Dueño). No hay
 * invitaciones: el Dueño crea la cuenta y le pasa el correo y la contraseña.
 */
export function UsuariosSection() {
  const { data, isLoading, isError, error } = useUsuarios();
  const [creando, setCreando] = useState(false);
  const [conClaveNueva, setConClaveNueva] = useState<UserView | null>(null);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Usuarios</CardTitle>
            <p className="text-sm text-muted-foreground">
              Crea la cuenta y pásale a la persona su correo y su contraseña. Cada quien puede
              cambiar la suya en Cuenta.
            </p>
          </div>
          <Button accion="users.manage" variant="accent" size="sm" onClick={() => setCreando(true)}>
            <Plus className="h-4 w-4" /> Nuevo usuario
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton rows={2} cols={3} />
        ) : isError ? (
          <p className="text-sm text-destructive">{apiErrorMessage(error)}</p>
        ) : (
          <ul className="space-y-2">
            {(data ?? []).map((u) => (
              <Fila key={u.id} usuario={u} onClave={() => setConClaveNueva(u)} />
            ))}
          </ul>
        )}
      </CardContent>
      {creando && <NuevoUsuario onClose={() => setCreando(false)} />}
      {conClaveNueva && (
        <ClaveNueva usuario={conClaveNueva} onClose={() => setConClaveNueva(null)} />
      )}
    </Card>
  );
}

function Fila({ usuario: u, onClave }: { usuario: UserView; onClave: () => void }) {
  const confirm = useConfirm();
  const cambiarRol = useCambiarRol();
  const activar = useActivarUsuario();
  const activo = u.status !== 'DISABLED';
  const onError = (e: unknown) => notify.error(apiErrorMessage(e));

  const pedirRol = async (role: Rol) => {
    if (role === u.role) return;
    const ok = await confirm({
      title: `¿Cambiar a ${u.name} a ${NOMBRE_ROL[role]}?`,
      description: `${QUE_PUEDE[role]} Vale al instante. Si tiene el panel abierto, tiene que recargarlo para ver el cambio.`,
      confirmLabel: 'Cambiar rol',
    });
    if (ok) {
      cambiarRol.mutate(
        { id: u.id, role },
        { onSuccess: () => notify.success(`${u.name} ahora es ${NOMBRE_ROL[role]}`), onError },
      );
    }
  };

  const pedirActivar = async () => {
    const ok =
      !activo ||
      (await confirm({
        title: `¿Desactivar a ${u.name}?`,
        description:
          'No puede volver a entrar: cierra sus sesiones al instante. Lo que hizo se conserva, y lo puedes reactivar cuando quieras.',
        confirmLabel: 'Desactivar',
        tone: 'destructive',
      }));
    if (ok) {
      activar.mutate(
        { id: u.id, activo: !activo },
        {
          onSuccess: () => notify.success(`${u.name} quedó ${activo ? 'desactivado' : 'activo'}`),
          onError,
        },
      );
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-border bg-card p-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{u.name}</span>
          {u.esTuCuenta && <Badge variant="brand">Tu cuenta</Badge>}
          {u.esTuCuenta && <Badge variant="outline">{NOMBRE_ROL[u.role]}</Badge>}
          <Badge variant={activo ? 'success' : 'warning'}>{activo ? 'Activo' : 'Desactivado'}</Badge>
        </p>
        <p className="truncate text-sm text-muted-foreground">{u.email}</p>
        <p className="text-xs text-muted-foreground">Último acceso: {momento(u.lastSeenAt)}</p>
      </div>
      {/* La propia no se toca: quitarse el rol o desactivarse deja afuera al Dueño. */}
      {!u.esTuCuenta && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={`Rol de ${u.name}`}
            className="w-36"
            value={u.role}
            disabled={cambiarRol.isPending}
            onChange={(e) => void pedirRol(e.target.value as Rol)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Contraseña nueva para ${u.name}`}
            onClick={onClave}
          >
            Contraseña nueva
          </Button>
          <Button
            variant={activo ? 'ghost' : 'outline'}
            size="sm"
            aria-label={`${activo ? 'Desactivar' : 'Reactivar'} a ${u.name}`}
            disabled={activar.isPending}
            onClick={() => void pedirActivar()}
          >
            {activo ? 'Desactivar' : 'Reactivar'}
          </Button>
        </div>
      )}
    </li>
  );
}

/** A la vista a propósito: el Dueño la tiene que copiar para pasársela a la persona. */
function CampoContrasena({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Contraseña" required>
            <Input
              className="font-mono"
              autoComplete="off"
              aria-describedby="ayuda-contrasena"
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          </Field>
        </div>
        <Button type="button" variant="outline" onClick={() => onChange(generarContrasena())}>
          Generar
        </Button>
      </div>
      {/* Fuera del `Field`: adentro, la ayuda empuja el botón debajo del campo. */}
      <p id="ayuda-contrasena" className="text-xs text-muted-foreground">
        Al menos 8 caracteres. Cópiala antes de guardar.
      </p>
    </div>
  );
}

function NuevoUsuario({ onClose }: { onClose: () => void }) {
  const crear = useCrearUsuario();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'READER' as Rol });
  const set = (parche: Partial<typeof form>) => setForm((f) => ({ ...f, ...parche }));
  const completo = !!form.name.trim() && !!form.email.trim() && form.password.length >= 8;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!completo) return;
    crear.mutate(
      { ...form, name: form.name.trim(), email: form.email.trim() },
      {
        onSuccess: () => {
          notify.success(`${form.name.trim()} ya puede entrar`);
          onClose();
        },
        onError: (err) => notify.error(apiErrorMessage(err)),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(n) => !n && onClose()} title="Nuevo usuario">
      <form className="space-y-3" onSubmit={enviar}>
        <Field label="Nombre" required>
          <Input autoFocus maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Correo" hint="Con este inicia sesión." required>
          <Input type="email" autoComplete="off" value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <CampoContrasena value={form.password} onChange={(password) => set({ password })} />
        <Field label="Rol" hint={QUE_PUEDE[form.role]} required>
          <Select value={form.role} onChange={(e) => set({ role: e.target.value as Rol })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={!completo || crear.isPending}>
            {crear.isPending ? 'Creando…' : 'Crear usuario'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ClaveNueva({ usuario, onClose }: { usuario: UserView; onClose: () => void }) {
  const poner = usePonerContrasena();
  const [password, setPassword] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return;
    poner.mutate(
      { id: usuario.id, password },
      {
        onSuccess: () => {
          notify.success(`${usuario.name} tiene contraseña nueva`);
          onClose();
        },
        onError: (err) => notify.error(apiErrorMessage(err)),
      },
    );
  };
  return (
    <Dialog
      open
      onOpenChange={(n) => !n && onClose()}
      title={`Contraseña nueva para ${usuario.name}`}
      description="La anterior deja de servir y tiene que volver a entrar con esta."
    >
      <form className="space-y-3" onSubmit={enviar}>
        <CampoContrasena value={password} onChange={setPassword} />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={password.length < 8 || poner.isPending}>
            {poner.isPending ? 'Guardando…' : 'Guardar contraseña'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
