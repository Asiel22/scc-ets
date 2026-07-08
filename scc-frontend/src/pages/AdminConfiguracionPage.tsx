import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Inbox,
  LayoutDashboard,
  Users,
  Warehouse,
  PlusCircle,
  KeyRound,
  Power,
  Pencil,
  X,
  Save,
  MapPin,
  Navigation,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  adminService,
  AdminConfigError,
  type AdminFieldError,
  type CorralonAdmin,
  type CrearCorralonPayload,
  type UsuarioOperativo,
} from '@/services/adminService';

type ConfigTab = 'usuarios' | 'corralones';

const TABS: { id: ConfigTab; label: string; icon: ReactNode }[] = [
  { id: 'usuarios', label: 'Usuarios', icon: <Users className="size-4" strokeWidth={2} /> },
  { id: 'corralones', label: 'Corralones', icon: <Warehouse className="size-4" strokeWidth={2} /> },
];

const ROLES = [
  { value: 'transito', label: 'Tránsito' },
  { value: 'admin_scc', label: 'Administrador SCC' },
  { value: 'operador_grua', label: 'Operador grúa' },
  { value: 'encargado_deposito', label: 'Encargado de depósito' },
  { value: 'medio_ambiente', label: 'Medio ambiente' },
] as const;

const CAPACIDAD_MIN = 1;
const CAPACIDAD_MAX = 10000;

interface CorralonFormValues {
  nombre: string;
  capacidad: string;
  latitud: string;
  longitud: string;
  direccion: string;
  zona: string;
}

interface FormErrorState {
  message: string;
  fieldErrors: AdminFieldError[];
}

function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este dispositivo no soporta geolocalización.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
    });
  });
}

function hasCorralonCoords(
  corralon: Pick<CorralonAdmin, 'latitud' | 'longitud'>,
): boolean {
  const lat = corralon.latitud;
  const lng = corralon.longitud;
  if (lat == null || lng == null) return false;
  const latStr = String(lat).trim();
  const lngStr = String(lng).trim();
  return latStr !== '' && lngStr !== '';
}

function formatCoord(value: number | string | null | undefined): string {
  if (value == null) return '—';
  const str = String(value).trim();
  return str || '—';
}

function validateCorralonForm(
  values: CorralonFormValues,
  options?: { minCapacidad?: number },
): FormErrorState | null {
  const fieldErrors: AdminFieldError[] = [];
  const capStr = values.capacidad.trim();

  if (!capStr) {
    fieldErrors.push({
      field: 'Capacidad máxima',
      message: 'La capacidad es obligatoria.',
    });
  } else {
    const cap = Number(capStr);
    if (!Number.isFinite(cap) || !Number.isInteger(cap)) {
      fieldErrors.push({
        field: 'Capacidad máxima',
        message: 'La capacidad debe ser un número entero.',
      });
    } else if (cap < CAPACIDAD_MIN) {
      fieldErrors.push({
        field: 'Capacidad máxima',
        message: 'La capacidad mínima es 1.',
      });
    } else if (cap > CAPACIDAD_MAX) {
      fieldErrors.push({
        field: 'Capacidad máxima',
        message: 'La capacidad máxima permitida es 10000.',
      });
    } else if (
      options?.minCapacidad != null &&
      cap < options.minCapacidad
    ) {
      fieldErrors.push({
        field: 'Capacidad máxima',
        message: `La capacidad máxima no puede ser menor que la ocupación actual (${options.minCapacidad}).`,
      });
    }
  }

  const latStr = values.latitud.trim();
  if (latStr) {
    const lat = Number(latStr);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      fieldErrors.push({
        field: 'Latitud',
        message: 'Debe estar entre -90 y 90.',
      });
    }
  }

  const lngStr = values.longitud.trim();
  if (lngStr) {
    const lng = Number(lngStr);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      fieldErrors.push({
        field: 'Longitud',
        message: 'Debe estar entre -180 y 180.',
      });
    }
  }

  if (fieldErrors.length > 0) {
    return {
      message: 'Revisa los campos del formulario.',
      fieldErrors,
    };
  }

  return null;
}

function buildCorralonPayloadFromForm(
  values: CorralonFormValues,
  activo: boolean,
): CrearCorralonPayload {
  return {
    nombre: values.nombre.trim(),
    capacidad_maxima: Number(values.capacidad),
    direccion: values.direccion.trim() || null,
    zona: values.zona.trim() || null,
    activo,
    latitud: values.latitud.trim() === '' ? null : Number(values.latitud),
    longitud: values.longitud.trim() === '' ? null : Number(values.longitud),
  };
}

function parseCaughtError(
  err: unknown,
  fallback: string,
): FormErrorState {
  if (err instanceof AdminConfigError) {
    return {
      message: err.message,
      fieldErrors: err.fieldErrors,
    };
  }
  return {
    message: toErrorMessage(err, fallback),
    fieldErrors: [],
  };
}

function formatFecha(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function rolLabel(rol: string): string {
  return ROLES.find((item) => item.value === rol)?.label ?? rol.replace(/_/g, ' ');
}

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export default function AdminConfiguracionPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<ConfigTab>('usuarios');

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg"
            >
              <LayoutDashboard className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Panel admin</span>
            </button>
            <button
              type="button"
              onClick={() => authService.logout()}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
            >
              <LogOut className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            Administración operativa
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Usuarios y corralones
          </h1>
          <p className="text-sm text-fg-muted">
            Gestiona cuentas operativas y corralones del sistema.
          </p>
        </div>

        <nav className="mb-6 flex gap-2 overflow-x-auto rounded-xl border border-line bg-surface-2/40 p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'bg-accent text-white shadow-md shadow-accent/20'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        {tab === 'usuarios' ? <UsuariosTab /> : <CorralonesTab />}
      </main>
    </div>
  );
}

function UsuariosTab() {
  const [usuarios, setUsuarios] = useState<UsuarioOperativo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const [placa, setPlaca] = useState('');
  const [rol, setRol] = useState<string>(ROLES[0].value);
  const [password, setPassword] = useState('');
  const [requiresChange, setRequiresChange] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadUsuarios = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.listarUsuarios();
      setUsuarios(data);
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudieron cargar los usuarios.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsuarios();
  }, [loadUsuarios]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setSuccess(null);
    try {
      await adminService.crearUsuario({
        placa_empleado: placa,
        rol,
        password_temporal: password,
        requires_password_change: requiresChange,
      });
      setPlaca('');
      setPassword('');
      setRequiresChange(true);
      setSuccess('Usuario creado correctamente.');
      await loadUsuarios();
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudo crear el usuario.'));
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActivo(usuario: UsuarioOperativo) {
    setActionId(usuario.id);
    setError(null);
    setSuccess(null);
    try {
      await adminService.actualizarUsuario(usuario.id, { activo: !usuario.activo });
      setSuccess(
        usuario.activo ? 'Usuario desactivado.' : 'Usuario activado.',
      );
      await loadUsuarios();
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudo actualizar el usuario.'));
    } finally {
      setActionId(null);
    }
  }

  async function handleResetPassword(usuario: UsuarioOperativo) {
    const nueva = window.prompt(
      `Contraseña temporal para ${usuario.placa_empleado}:`,
    );
    if (!nueva?.trim()) return;

    setActionId(usuario.id);
    setError(null);
    setSuccess(null);
    try {
      await adminService.actualizarUsuario(usuario.id, {
        password_temporal: nueva.trim(),
        requires_password_change: true,
      });
      setSuccess(`Contraseña temporal restablecida para ${usuario.placa_empleado}.`);
      await loadUsuarios();
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudo restablecer la contraseña.'));
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      {success && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          {success}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-fg">
          <PlusCircle className="size-4 text-accent" strokeWidth={2} />
          Crear usuario operativo
        </h2>
        <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-2">
          <FormField label="Placa empleado">
            <input
              type="text"
              required
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              placeholder="Ej. SCC-001"
              className={inputClass}
            />
          </FormField>
          <FormField label="Rol">
            <select
              required
              value={rol}
              onChange={(e) => setRol(e.target.value)}
              className={inputClass}
            >
              {ROLES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Contraseña temporal">
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <label className="flex items-center gap-2 self-end rounded-xl border border-line bg-surface-2/40 px-3 py-2.5 text-sm text-fg">
            <input
              type="checkbox"
              checked={requiresChange}
              onChange={(e) => setRequiresChange(e.target.checked)}
              className="size-4 rounded border-line accent-accent"
            />
            Requiere cambio de contraseña
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 hover:bg-accent-hover disabled:opacity-60 sm:w-auto"
            >
              {creating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creando…
                </>
              ) : (
                <>
                  <PlusCircle className="size-4" strokeWidth={2} />
                  Crear usuario
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-fg">Usuarios registrados</h2>
          <button
            type="button"
            onClick={() => void loadUsuarios()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            Actualizar
          </button>
        </div>

        {loading ? (
          <LoadingPanel />
        ) : usuarios.length === 0 ? (
          <EmptyPanel message="No hay usuarios operativos registrados." />
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-line bg-surface-2/40 text-xs uppercase tracking-wider text-fg-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Placa</th>
                    <th className="px-4 py-3 font-semibold">Rol</th>
                    <th className="px-4 py-3 font-semibold">Activo</th>
                    <th className="px-4 py-3 font-semibold">Cambio pwd</th>
                    <th className="px-4 py-3 font-semibold">Alta</th>
                    <th className="px-4 py-3 font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {usuarios.map((usuario) => (
                    <UsuarioRow
                      key={usuario.id}
                      usuario={usuario}
                      busy={actionId === usuario.id}
                      onToggle={() => void handleToggleActivo(usuario)}
                      onReset={() => void handleResetPassword(usuario)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-3 md:hidden">
              {usuarios.map((usuario) => (
                <UsuarioCard
                  key={usuario.id}
                  usuario={usuario}
                  busy={actionId === usuario.id}
                  onToggle={() => void handleToggleActivo(usuario)}
                  onReset={() => void handleResetPassword(usuario)}
                />
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

interface UsuarioRowProps {
  usuario: UsuarioOperativo;
  busy: boolean;
  onToggle: () => void;
  onReset: () => void;
}

function UsuarioRow({ usuario, busy, onToggle, onReset }: UsuarioRowProps) {
  return (
    <tr className="bg-surface/40">
      <td className="px-4 py-3 font-semibold text-fg">{usuario.placa_empleado}</td>
      <td className="px-4 py-3 capitalize text-fg-muted">{rolLabel(usuario.rol)}</td>
      <td className="px-4 py-3">
        <StatusBadge active={usuario.activo} />
      </td>
      <td className="px-4 py-3 text-fg-muted">
        {usuario.requires_password_change ? 'Sí' : 'No'}
      </td>
      <td className="px-4 py-3 text-fg-muted">{formatFecha(usuario.created_at)}</td>
      <td className="px-4 py-3">
        <div className="flex gap-2">
          <ActionButton
            label={usuario.activo ? 'Desactivar' : 'Activar'}
            icon={<Power className="size-3.5" strokeWidth={2} />}
            onClick={onToggle}
            disabled={busy}
          />
          <ActionButton
            label="Reset pwd"
            icon={<KeyRound className="size-3.5" strokeWidth={2} />}
            onClick={onReset}
            disabled={busy}
          />
        </div>
      </td>
    </tr>
  );
}

function UsuarioCard({ usuario, busy, onToggle, onReset }: UsuarioRowProps) {
  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-fg">{usuario.placa_empleado}</p>
          <p className="text-sm capitalize text-fg-muted">{rolLabel(usuario.rol)}</p>
        </div>
        <StatusBadge active={usuario.activo} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-fg-muted">
        <div>Cambio pwd: {usuario.requires_password_change ? 'Sí' : 'No'}</div>
        <div>Alta: {formatFecha(usuario.created_at)}</div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <ActionButton
          label={usuario.activo ? 'Desactivar' : 'Activar'}
          icon={<Power className="size-3.5" strokeWidth={2} />}
          onClick={onToggle}
          disabled={busy}
        />
        <ActionButton
          label="Reset contraseña"
          icon={<KeyRound className="size-3.5" strokeWidth={2} />}
          onClick={onReset}
          disabled={busy}
        />
      </div>
    </li>
  );
}

function CorralonesTab() {
  const [corralones, setCorralones] = useState<CorralonAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [formError, setFormError] = useState<FormErrorState | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CorralonAdmin | null>(null);

  const [nombre, setNombre] = useState('');
  const [capacidad, setCapacidad] = useState('');
  const [latitud, setLatitud] = useState('');
  const [longitud, setLongitud] = useState('');
  const [direccion, setDireccion] = useState('');
  const [zona, setZona] = useState('');
  const [activoNuevo, setActivoNuevo] = useState(true);
  const [creating, setCreating] = useState(false);
  const [locating, setLocating] = useState(false);

  const formValues: CorralonFormValues = {
    nombre,
    capacidad,
    latitud,
    longitud,
    direccion,
    zona,
  };

  const loadCorralones = useCallback(async () => {
    setLoading(true);
    setFormError(null);
    try {
      const data = await adminService.listarCorralonesAdmin();
      setCorralones(data);
    } catch (err) {
      setFormError(parseCaughtError(err, 'No se pudieron cargar los corralones.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCorralones();
  }, [loadCorralones]);

  async function handleUseLocation() {
    setLocating(true);
    setFormError(null);
    try {
      const position = await getCurrentPosition();
      setLatitud(position.coords.latitude.toFixed(6));
      setLongitud(position.coords.longitude.toFixed(6));
      setSuccess('Ubicación capturada correctamente.');
    } catch {
      setFormError({
        message:
          'No se pudo obtener la ubicación. Puedes capturarla manualmente.',
        fieldErrors: [],
      });
    } finally {
      setLocating(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);

    const validation = validateCorralonForm(formValues);
    if (validation) {
      setFormError(validation);
      return;
    }

    setCreating(true);
    try {
      await adminService.crearCorralon(buildCorralonPayloadFromForm(formValues, activoNuevo));
      setNombre('');
      setCapacidad('');
      setLatitud('');
      setLongitud('');
      setDireccion('');
      setZona('');
      setActivoNuevo(true);
      setSuccess('Corralón creado correctamente.');
      await loadCorralones();
    } catch (err) {
      setFormError(parseCaughtError(err, 'No se pudo crear el corralón.'));
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActivo(corralon: CorralonAdmin) {
    setActionId(corralon.id);
    setFormError(null);
    setSuccess(null);
    try {
      await adminService.actualizarCorralon(corralon.id, { activo: !corralon.activo });
      setSuccess(corralon.activo ? 'Corralón desactivado.' : 'Corralón activado.');
      await loadCorralones();
    } catch (err) {
      setFormError(parseCaughtError(err, 'No se pudo actualizar el corralón.'));
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      {success && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          {success}
        </p>
      )}
      {formError && (
        <FormErrorPanel message={formError.message} fieldErrors={formError.fieldErrors} />
      )}

      <section className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-fg">
          <PlusCircle className="size-4 text-accent" strokeWidth={2} />
          Crear corralón
        </h2>
        <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-2">
          <FormField label="Nombre">
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Capacidad máxima">
            <input
              type="number"
              required
              min={CAPACIDAD_MIN}
              max={CAPACIDAD_MAX}
              step={1}
              value={capacidad}
              onChange={(e) => setCapacidad(e.target.value)}
              className={inputClass}
            />
          </FormField>

          <div className="sm:col-span-2">
            <CorralonCoordFields
              latitud={latitud}
              longitud={longitud}
              onLatitudChange={setLatitud}
              onLongitudChange={setLongitud}
              onUseLocation={() => void handleUseLocation()}
              locating={locating}
            />
          </div>

          <FormField label="Dirección">
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Opcional"
              className={inputClass}
            />
          </FormField>
          <FormField label="Zona">
            <input
              type="text"
              value={zona}
              onChange={(e) => setZona(e.target.value)}
              placeholder="Opcional"
              className={inputClass}
            />
          </FormField>
          <label className="flex items-center gap-2 self-end rounded-xl border border-line bg-surface-2/40 px-3 py-2.5 text-sm text-fg">
            <input
              type="checkbox"
              checked={activoNuevo}
              onChange={(e) => setActivoNuevo(e.target.checked)}
              className="size-4 rounded border-line accent-accent"
            />
            Activo al crear
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 hover:bg-accent-hover disabled:opacity-60 sm:w-auto"
            >
              {creating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creando…
                </>
              ) : (
                <>
                  <PlusCircle className="size-4" strokeWidth={2} />
                  Crear corralón
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-fg">Corralones registrados</h2>
          <button
            type="button"
            onClick={() => void loadCorralones()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            Actualizar
          </button>
        </div>

        {loading ? (
          <LoadingPanel />
        ) : corralones.length === 0 ? (
          <EmptyPanel message="No hay corralones registrados." />
        ) : (
          <ul className="space-y-4">
            {corralones.map((corralon) => (
              <CorralonCard
                key={corralon.id}
                corralon={corralon}
                busy={actionId === corralon.id}
                onToggle={() => void handleToggleActivo(corralon)}
                onEdit={() => setEditing(corralon)}
              />
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <EditCorralonModal
          corralon={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setSuccess('Corralón actualizado correctamente.');
            setFormError(null);
            await loadCorralones();
          }}
          onError={(state) => setFormError(state)}
        />
      )}
    </div>
  );
}

interface CorralonCardProps {
  corralon: CorralonAdmin;
  busy: boolean;
  onToggle: () => void;
  onEdit: () => void;
}

function CorralonCard({ corralon, busy, onToggle, onEdit }: CorralonCardProps) {
  const pct = Math.min(Math.max(corralon.porcentaje_ocupacion, 0), 100);
  const sinCapacidad = corralon.capacidad_disponible <= 0;
  const capacidadInvalida = corralon.capacidad_maxima < corralon.ocupacion_actual;
  const conCoords = hasCorralonCoords(corralon);

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-fg">{corralon.nombre}</h3>
          <p className="text-sm text-fg-muted">
            {corralon.zona || 'Sin zona'} · {corralon.direccion || 'Sin dirección'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!corralon.activo && (
            <span className="rounded-full border border-line bg-surface-2/60 px-2 py-0.5 text-[10px] font-medium text-fg-muted">
              Inactivo
            </span>
          )}
          {corralon.activo && <StatusBadge active={corralon.activo} />}
          {sinCapacidad && (
            <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-300">
              Sin capacidad
            </span>
          )}
        </div>
      </div>

      {capacidadInvalida && (
        <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          La capacidad máxima no puede ser menor que la ocupación actual (
          {corralon.ocupacion_actual}).
        </p>
      )}

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2/80">
        <div
          className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-400' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <Metric label="Cap. máxima" value={String(corralon.capacidad_maxima)} />
        <Metric label="Ocupación" value={String(corralon.ocupacion_actual)} />
        <Metric label="Disponibles" value={String(corralon.capacidad_disponible)} accent />
        <Metric label="Ocupación %" value={`${pct}%`} />
        <Metric
          label="Coordenadas"
          value={
            conCoords
              ? `${formatCoord(corralon.latitud)}, ${formatCoord(corralon.longitud)}`
              : 'Sin coordenadas'
          }
        />
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        <ActionButton
          label="Editar"
          icon={<Pencil className="size-3.5" strokeWidth={2} />}
          onClick={onEdit}
        />
        <ActionButton
          label={corralon.activo ? 'Desactivar' : 'Activar'}
          icon={<Power className="size-3.5" strokeWidth={2} />}
          onClick={onToggle}
          disabled={busy}
        />
      </div>
    </li>
  );
}

interface EditCorralonModalProps {
  corralon: CorralonAdmin;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (state: FormErrorState) => void;
}

function EditCorralonModal({ corralon, onClose, onSaved, onError }: EditCorralonModalProps) {
  const [nombre, setNombre] = useState(corralon.nombre);
  const [capacidad, setCapacidad] = useState(String(corralon.capacidad_maxima));
  const [latitud, setLatitud] = useState(
    corralon.latitud != null ? String(corralon.latitud) : '',
  );
  const [longitud, setLongitud] = useState(
    corralon.longitud != null ? String(corralon.longitud) : '',
  );
  const [direccion, setDireccion] = useState(corralon.direccion ?? '');
  const [zona, setZona] = useState(corralon.zona ?? '');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [localError, setLocalError] = useState<FormErrorState | null>(null);

  const formValues: CorralonFormValues = {
    nombre,
    capacidad,
    latitud,
    longitud,
    direccion,
    zona,
  };

  async function handleUseLocation() {
    setLocating(true);
    setLocalError(null);
    try {
      const position = await getCurrentPosition();
      setLatitud(position.coords.latitude.toFixed(6));
      setLongitud(position.coords.longitude.toFixed(6));
    } catch {
      setLocalError({
        message:
          'No se pudo obtener la ubicación. Puedes capturarla manualmente.',
        fieldErrors: [],
      });
    } finally {
      setLocating(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const validation = validateCorralonForm(formValues, {
      minCapacidad: corralon.ocupacion_actual,
    });
    if (validation) {
      setLocalError(validation);
      return;
    }

    setSaving(true);
    try {
      const payload = buildCorralonPayloadFromForm(formValues, corralon.activo);
      await adminService.actualizarCorralon(corralon.id, payload);
      await onSaved();
    } catch (err) {
      const parsed = parseCaughtError(err, 'No se pudo actualizar el corralón.');
      setLocalError(parsed);
      onError(parsed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-surface shadow-2xl sm:rounded-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
          <h2 className="text-lg font-semibold text-fg">Editar corralón</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-lg border border-line bg-surface-2/60 text-fg-muted hover:text-fg"
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        </div>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3 px-5 py-5">
          {localError && (
            <FormErrorPanel
              message={localError.message}
              fieldErrors={localError.fieldErrors}
            />
          )}
          <FormField label="Nombre">
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Capacidad máxima">
            <input
              type="number"
              required
              min={Math.max(corralon.ocupacion_actual, CAPACIDAD_MIN)}
              max={CAPACIDAD_MAX}
              step={1}
              value={capacidad}
              onChange={(e) => setCapacidad(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <CorralonCoordFields
            latitud={latitud}
            longitud={longitud}
            onLatitudChange={setLatitud}
            onLongitudChange={setLongitud}
            onUseLocation={() => void handleUseLocation()}
            locating={locating}
          />
          <FormField label="Dirección">
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Opcional"
              className={inputClass}
            />
          </FormField>
          <FormField label="Zona">
            <input
              type="text"
              value={zona}
              onChange={(e) => setZona(e.target.value)}
              placeholder="Opcional"
              className={inputClass}
            />
          </FormField>
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" strokeWidth={2} />}
            Guardar cambios
          </button>
        </form>
      </div>
    </div>
  );
}

interface CorralonCoordFieldsProps {
  latitud: string;
  longitud: string;
  onLatitudChange: (value: string) => void;
  onLongitudChange: (value: string) => void;
  onUseLocation: () => void;
  locating: boolean;
}

function CorralonCoordFields({
  latitud,
  longitud,
  onLatitudChange,
  onLongitudChange,
  onUseLocation,
  locating,
}: CorralonCoordFieldsProps) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-fg-muted">
          Coordenadas (opcionales)
        </p>
        <button
          type="button"
          onClick={onUseLocation}
          disabled={locating}
          className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
          ) : (
            <Navigation className="size-3.5" strokeWidth={2} />
          )}
          Usar mi ubicación
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Latitud">
          <input
            type="text"
            inputMode="decimal"
            value={latitud}
            onChange={(e) => onLatitudChange(e.target.value)}
            placeholder="Ej. 19.5007"
            className={inputClass}
          />
        </FormField>
        <FormField label="Longitud">
          <input
            type="text"
            inputMode="decimal"
            value={longitud}
            onChange={(e) => onLongitudChange(e.target.value)}
            placeholder="Ej. -99.1469"
            className={inputClass}
          />
        </FormField>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
        <MapPin className="size-3.5 shrink-0" strokeWidth={2} />
        Puedes crear el corralón sin coordenadas y agregarlas después.
      </p>
    </div>
  );
}

function FormErrorPanel({
  message,
  fieldErrors,
}: {
  message: string;
  fieldErrors: AdminFieldError[];
}) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
      <div className="min-w-0">
        <p>{message}</p>
        {fieldErrors.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs">
            {fieldErrors.map((item, index) => (
              <li key={`${item.field}-${index}`}>
                <span className="font-medium">{item.field}:</span> {item.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      {children}
    </label>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
        active
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-line bg-surface-2/60 text-fg-muted'
      }`}
    >
      {active ? 'Activo' : 'Inactivo'}
    </span>
  );
}

function Metric({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
      <dt className="text-fg-subtle">{label}</dt>
      <dd className={`mt-0.5 font-semibold tabular-nums ${accent ? 'text-accent' : 'text-fg'}`}>
        {value}
      </dd>
    </div>
  );
}

function ActionButton({
  label,
  icon,
  onClick,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-fg disabled:opacity-60"
    >
      {icon}
      {label}
    </button>
  );
}

function LoadingPanel() {
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface/70 px-4 py-12 text-sm text-fg-muted">
      <Loader2 className="size-4 animate-spin text-accent" />
      Cargando…
    </div>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface/70 px-4 py-12 text-center text-sm text-fg-muted">
      <Inbox className="size-8 text-fg-subtle" strokeWidth={1.5} />
      {message}
    </div>
  );
}
