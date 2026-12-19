import * as React from 'react';
import { Award, ImageOff, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { STORE_IMAGE_MAX_BYTES, STORE_IMAGE_MIME_TYPES } from '@calc3d/shared';
import { SiPuede } from '@/auth/permisos';
import {
  Button,
  Card,
  EmptyState,
  Field,
  FieldGrid,
  Input,
  Select,
  Switch,
  TableSkeleton,
  Textarea,
} from '@/components/ui';
import { Dialog, useConfirm } from '@/components/overlays';
import { notify } from '@/components/toast';
import { apiErrorMessage } from '@/lib/api';
import {
  uploadTrabajoImage,
  useCreateStoreTrabajo,
  useDeleteStoreTrabajo,
  useReorderStoreTrabajos,
  useStoreTrabajos,
  useUpdateStoreTrabajo,
  type StoreTrabajo,
} from '@/features/store/trabajos-api';
import { moveItem, useStoreProducts, useStoreStatus } from '@/features/store/api';
import { ReorderControls } from '@/features/store/ReorderControls';

/** Estado del formulario de un trabajo (crear o editar). */
interface FormState {
  id: string | null;
  titulo: string;
  paraQuien: string;
  frase: string;
  imageKey: string;
  imageUrl: string;
  productId: string;
  visible: boolean;
}

const VACIO: FormState = {
  id: null,
  titulo: '',
  paraQuien: '',
  frase: '',
  imageKey: '',
  imageUrl: '',
  productId: '',
  visible: true,
};

/** El trabajo ENTERO, como lo pide el contrato: de acá salen la tarjeta y el formulario. */
const dtoDe = (t: StoreTrabajo, visible: boolean) => ({
  titulo: t.titulo,
  paraQuien: t.paraQuien,
  frase: t.frase,
  imageKey: t.imageKey,
  productId: t.productId,
  visible,
});

export function StoreTrabajosPage() {
  const { data: trabajos, isLoading } = useStoreTrabajos();
  const { data: status } = useStoreStatus();
  const reorder = useReorderStoreTrabajos();
  const actualizar = useUpdateStoreTrabajo();
  const del = useDeleteStoreTrabajo();
  const confirm = useConfirm();

  const [abierto, setAbierto] = React.useState(false);
  const [form, setForm] = React.useState<FormState>(VACIO);

  const lista = trabajos ?? [];

  const nuevo = () => {
    setForm(VACIO);
    setAbierto(true);
  };

  const editar = (t: StoreTrabajo) => {
    setForm({
      id: t.id,
      titulo: t.titulo,
      paraQuien: t.paraQuien ?? '',
      frase: t.frase ?? '',
      imageKey: t.imageKey,
      imageUrl: t.imageUrl,
      productId: t.productId ?? '',
      visible: t.visible,
    });
    setAbierto(true);
  };

  const mover = async (from: number, to: number) => {
    const ids = moveItem(lista, from, to).map((t) => t.id);
    try {
      await reorder.mutateAsync(ids);
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  const publicar = async (t: StoreTrabajo, visible: boolean) => {
    try {
      await actualizar.mutateAsync({ id: t.id, dto: dtoDe(t, visible) });
      notify.success(visible ? 'Trabajo publicado' : 'Trabajo oculto');
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  const borrar = async (t: StoreTrabajo) => {
    const ok = await confirm({
      title: `Borrar el trabajo "${t.titulo}"`,
      description: 'Se quita de la tienda y su foto se elimina del almacenamiento. Para esconderlo sin perderlo, apágalo.',
      confirmLabel: 'Borrar',
      tone: 'destructive',
    });
    if (!ok) return;
    try {
      await del.mutateAsync(t.id);
      notify.success('Trabajo borrado');
    } catch (e) {
      notify.error(apiErrorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-9 w-1 rounded-full bg-brand-yellow shadow-glow-sm" />
          <div>
            <h1 className="font-display text-2xl font-bold">Trabajos entregados</h1>
            <p className="text-sm text-muted-foreground">
              Fotos de piezas reales que ya entregaste. Salen en la portada y en la página de impresión 3D.
            </p>
          </div>
        </div>
        <Button accion="store.catalog.manage" onClick={nuevo} disabled={!status?.storageReady}>
          <Plus className="h-4 w-4" /> Nuevo trabajo
        </Button>
      </div>

      {status && !status.storageReady && (
        <Card className="border-amber-500/50 p-4 text-sm text-muted-foreground">
          El almacenamiento de imágenes no está configurado, así que todavía no se pueden cargar trabajos.
        </Card>
      )}

      {isLoading ? (
        <TableSkeleton rows={3} />
      ) : lista.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Sin trabajos todavía"
          description="Sube la foto de una pieza que ya entregaste. Mientras no haya ninguno publicado, la tienda no muestra la sección."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((t, i) => (
            <div key={t.id} className="group relative">
              <Card className={t.visible ? 'overflow-hidden' : 'overflow-hidden opacity-70'}>
                <img src={t.imageUrl} alt="" className="aspect-square w-full object-cover" />
                <div className="space-y-2 p-3">
                  <h3 className="truncate font-display font-semibold" title={t.titulo}>
                    {t.titulo}
                  </h3>
                  {t.paraQuien && <p className="truncate text-sm text-muted-foreground">{t.paraQuien}</p>}
                  {t.frase && <p className="line-clamp-2 text-sm italic text-muted-foreground">«{t.frase}»</p>}
                  <p className="text-xs text-muted-foreground">
                    {t.product
                      ? `Lleva a: ${t.product.name}${t.product.visible ? '' : ' (en borrador: la tienda ofrece cotizar)'}`
                      : 'Sin producto: la tienda ofrece cotizar algo así'}
                  </p>
                  <SiPuede accion="store.catalog.manage">
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Switch
                        checked={t.visible}
                        onChange={(v) => publicar(t, v)}
                        label={t.visible ? 'Publicado' : 'Oculto'}
                        ariaLabel={`Publicar ${t.titulo}`}
                        disabled={actualizar.isPending}
                        className="mr-auto"
                      />
                      <Button variant="outline" size="sm" onClick={() => editar(t)}>
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => borrar(t)} aria-label={`Borrar ${t.titulo}`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </SiPuede>
                </div>
              </Card>
              <SiPuede accion="store.catalog.manage">
                <ReorderControls
                  className="absolute right-2 top-2 opacity-100 sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100"
                  index={i}
                  total={lista.length}
                  onMove={(to) => mover(i, to)}
                  itemLabel={t.titulo}
                />
              </SiPuede>
            </div>
          ))}
        </div>
      )}

      {abierto && (
        <TrabajoForm
          form={form}
          setForm={setForm}
          onClose={() => setAbierto(false)}
          storageReady={!!status?.storageReady}
        />
      )}
    </div>
  );
}

function TrabajoForm({
  form,
  setForm,
  onClose,
  storageReady,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onClose: () => void;
  storageReady: boolean;
}) {
  const crear = useCreateStoreTrabajo();
  const actualizar = useUpdateStoreTrabajo();
  const { data: productos } = useStoreProducts();

  const fileRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [previa, setPrevia] = React.useState<string>(form.imageUrl);
  const [guardando, setGuardando] = React.useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Tipo y tamaño: las mismas reglas que exige el servidor. */
  const elegirArchivo = (f: File | undefined) => {
    if (!f) return;
    if (!(STORE_IMAGE_MIME_TYPES as readonly string[]).includes(f.type)) {
      notify.error('La foto debe ser PNG, JPEG o WebP');
      return;
    }
    if (f.size > STORE_IMAGE_MAX_BYTES) {
      notify.error('La foto no puede pesar más de 5 MB');
      return;
    }
    setFile(f);
    setPrevia(URL.createObjectURL(f));
  };

  const guardar = async () => {
    // Se valida ANTES de subir: si no, el servidor rechaza recién después del upload y
    // queda una foto huérfana en R2.
    if (!form.titulo.trim()) {
      notify.error('Di qué era el trabajo');
      return;
    }
    if (!file && !form.imageKey) {
      notify.error('Sube la foto del trabajo');
      return;
    }
    setGuardando(true);
    try {
      const imageKey = file ? (await uploadTrabajoImage(file)).key : form.imageKey;
      const dto = {
        titulo: form.titulo.trim(),
        paraQuien: form.paraQuien.trim() || null,
        frase: form.frase.trim() || null,
        imageKey,
        productId: form.productId || null,
        visible: form.visible,
      };
      if (form.id) await actualizar.mutateAsync({ id: form.id, dto });
      else await crear.mutateAsync(dto);
      notify.success(form.id ? 'Trabajo guardado' : 'Trabajo creado');
      onClose();
    } catch (e) {
      notify.error(apiErrorMessage(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={form.id ? 'Editar trabajo' : 'Nuevo trabajo'}>
      <div className="space-y-4">
        <Field
          label="Foto"
          required
          hint="Una foto REAL de la pieza entregada. PNG, JPEG o WebP, hasta 5 MB. Cuadrada se ve mejor."
        >
          <div className="space-y-2">
            {previa ? (
              <img src={previa} alt="" className="aspect-square w-full max-w-[14rem] rounded-lg object-cover" />
            ) : (
              <div className="flex aspect-square w-full max-w-[14rem] items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <ImageOff className="h-6 w-6" />
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={STORE_IMAGE_MIME_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                elegirArchivo(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={!storageReady}>
              <Upload className="h-4 w-4" /> {previa ? 'Cambiar foto' : 'Subir foto'}
            </Button>
          </div>
        </Field>

        <FieldGrid min="11rem">
          <Field label="Qué era" required>
            <Input
              value={form.titulo}
              maxLength={120}
              onChange={(e) => set('titulo', e.target.value)}
              placeholder="Llaveros con el logo"
            />
          </Field>
          <Field label="Para quién" hint="Opcional y sin nombres ni datos personales: «una cafetería», «un regalo».">
            <Input value={form.paraQuien} maxLength={120} onChange={(e) => set('paraQuien', e.target.value)} />
          </Field>
        </FieldGrid>

        <Field label="Frase del cliente" hint="Opcional. Solo con su permiso, y tal como la dijo.">
          <Textarea value={form.frase} maxLength={300} rows={2} onChange={(e) => set('frase', e.target.value)} />
        </Field>

        <Field
          label="Producto de la tienda"
          hint="Opcional. Con producto, el botón «Quiero uno así» abre su ficha; sin producto (o si está en borrador), abre la cotización de una pieza a medida."
        >
          <Select value={form.productId} onChange={(e) => set('productId', e.target.value)}>
            <option value="">Sin producto</option>
            {(productos ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.visible ? p.name : `${p.name} (borrador)`}
              </option>
            ))}
          </Select>
        </Field>

        <Switch
          checked={form.visible}
          onChange={(v) => set('visible', v)}
          label={form.visible ? 'Publicado' : 'Oculto'}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
