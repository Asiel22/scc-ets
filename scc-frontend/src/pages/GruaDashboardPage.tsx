import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Truck,
  LogOut,
  RefreshCw,
  Loader2,
  AlertCircle,
  Inbox,
  MapPin,
  ExternalLink,
  ClipboardCheck,
  CheckCircle2,
  X,
  User,
  Navigation,
  Warehouse,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  operacionesService,
  type ChecklistVehiculo,
  type CorralonRecomendado,
  type SolicitudGruaPendiente,
  type TrasladoActivoGrua,
} from '@/services/operacionesService';

interface UbicacionItem {
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
}

const EMPTY_CHECKLIST: ChecklistVehiculo = {
  cristales: 'sin_danos',
  carroceria: 'sin_danos',
  luces: 'funcionando',
  objetos_visibles: '',
  observaciones: '',
};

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

function formatEdad(edad: number | null): string {
  if (edad == null) return 'No registrada';
  return String(edad);
}

function buildMapsUrl(item: UbicacionItem): string {
  if (item.direccion_formateada?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      item.direccion_formateada,
    )}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${item.latitud},${item.longitud}`;
}

function formatUbicacion(item: UbicacionItem): string {
  if (item.direccion_formateada?.trim()) return item.direccion_formateada;
  if (item.latitud && item.longitud) return `${item.latitud}, ${item.longitud}`;
  return 'Ubicación no disponible';
}

function formatDistanciaKm(value: number): string {
  return `${value.toFixed(1)} km`;
}

interface CorralonRecomendadoBlockProps {
  corralon?: CorralonRecomendado | null;
  subtitle?: string;
  compact?: boolean;
}

function CorralonRecomendadoBlock({
  corralon,
  subtitle,
  compact,
}: CorralonRecomendadoBlockProps) {
  if (!corralon) return null;

  if (compact) {
    return (
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-3 text-sm">
        <p className="font-medium text-fg">
          Corralón sugerido: <span className="text-indigo-200">{corralon.nombre}</span>
        </p>
        <p className="mt-1 text-fg-muted">
          Distancia aproximada: {formatDistanciaKm(corralon.distancia_km)}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Warehouse className="size-4 shrink-0 text-indigo-300" strokeWidth={2} />
          <p className="text-xs font-semibold tracking-wider text-indigo-300 uppercase">
            Corralón sugerido
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
          Sugerido por cercanía
        </span>
      </div>

      {subtitle && (
        <p className="mt-2 text-xs text-fg-muted">{subtitle}</p>
      )}

      <dl className="mt-2 space-y-1 text-sm">
        <div className="font-semibold text-fg">{corralon.nombre}</div>
        <div className="text-fg-muted">
          Distancia aproximada: {formatDistanciaKm(corralon.distancia_km)} ·{' '}
          {corralon.capacidad_disponible} espacios disponibles
        </div>
      </dl>
    </div>
  );
}

const ACTIVE_TRANSFER_BANNER =
  'Tienes un traslado activo. Finaliza el ingreso a depósito antes de iniciar otro.';
const INICIAR_TRASLADO_BLOCKED_HINT =
  'No puedes iniciar otro traslado mientras tengas uno activo.';

export default function GruaDashboardPage() {
  const [pendientes, setPendientes] = useState<SolicitudGruaPendiente[]>([]);
  const [activos, setActivos] = useState<TrasladoActivoGrua[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<SolicitudGruaPendiente | null>(null);
  const [checklist, setChecklist] = useState<ChecklistVehiculo>(EMPTY_CHECKLIST);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const fetchSolicitudes = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [pendientesData, activosData] = await Promise.all([
        operacionesService.listarSolicitudesGruaPendientes(),
        operacionesService.listarTrasladosActivosGrua(),
      ]);
      setPendientes(pendientesData);
      setActivos(activosData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las solicitudes.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSolicitudes();
  }, [fetchSolicitudes]);

  function handleLogout() {
    authService.logout();
  }

  function openChecklist(item: SolicitudGruaPendiente) {
    if (activos.length > 0) return;
    setSelected(item);
    setChecklist(EMPTY_CHECKLIST);
    setSubmitError(null);
    setSubmitSuccess(null);
  }

  function closeChecklist() {
    setSelected(null);
    setChecklist(EMPTY_CHECKLIST);
    setSubmitError(null);
  }

  async function handleConfirmTraslado() {
    if (!selected) return;

    if (checklist.objetos_visibles.trim().length < 3) {
      setSubmitError('Describe los objetos visibles (mínimo 3 caracteres).');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const payload: ChecklistVehiculo = {
        ...checklist,
        objetos_visibles: checklist.objetos_visibles.trim(),
        observaciones: checklist.observaciones?.trim() || undefined,
      };
      await operacionesService.iniciarTraslado(selected.infraccion_id, payload);
      setSubmitSuccess('Traslado iniciado correctamente.');
      await fetchSolicitudes(true);
      setTimeout(() => closeChecklist(), 1200);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No se pudo iniciar el traslado.',
      );
      await fetchSolicitudes(true);
    } finally {
      setSubmitting(false);
    }
  }

  const hasActiveTransfer = activos.length > 0;

  return (
    <div className="min-h-svh w-full">
      <Header onLogout={handleLogout} />

      <main className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              HU012 · Operaciones
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Panel de operador de grúa
            </h1>
            <p className="text-sm text-fg-muted">
              Solicitudes pendientes, traslados activos e inicio con checklist.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchSolicitudes(true)}
            disabled={loading || refreshing}
            className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none disabled:opacity-60"
          >
            <RefreshCw
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            Actualizar
          </button>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void fetchSolicitudes()} />
        ) : (
          <div className="space-y-8">
            {hasActiveTransfer && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                {ACTIVE_TRANSFER_BANNER}
              </p>
            )}

            <section className="space-y-4">
              <SectionHeading
                icon={<Inbox className="size-4" strokeWidth={2} />}
                title="Solicitudes pendientes"
                count={pendientes.length}
              />

              {pendientes.length === 0 ? (
                <EmptyState
                  title="Sin solicitudes pendientes"
                  description="No hay grúas por atender en este momento."
                />
              ) : (
                <ul className="space-y-4">
                  {pendientes.map((item) => (
                    <SolicitudCard
                      key={item.solicitud_id}
                      item={item}
                      onIniciarTraslado={() => openChecklist(item)}
                      iniciarDisabled={hasActiveTransfer}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-4 border-t border-line pt-8">
              <SectionHeading
                icon={<Navigation className="size-4" strokeWidth={2} />}
                title="Traslados activos"
                count={activos.length}
              />

              {activos.length === 0 ? (
                <EmptyState
                  title="No tienes traslados activos."
                  description="Los vehículos que cargues aparecerán aquí hasta ingresar al depósito."
                />
              ) : (
                <ul className="space-y-4">
                  {activos.map((item) => (
                    <TrasladoActivoCard key={item.infraccion_id} item={item} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>

      {selected && (
        <ChecklistPanel
          item={selected}
          checklist={checklist}
          submitting={submitting}
          error={submitError}
          success={submitSuccess}
          onChange={setChecklist}
          onClose={closeChecklist}
          onConfirm={() => void handleConfirmTraslado()}
        />
      )}
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
}

function Header({ onLogout }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-3.5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-none active:scale-[0.98]"
          >
            <LogOut className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function SectionHeading({
  icon,
  title,
  count,
}: {
  icon: ReactNode;
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="text-accent">{icon}</span>
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
      </div>
      <span className="rounded-full border border-line bg-surface-2/60 px-2.5 py-0.5 text-xs font-medium text-fg-muted">
        {count}
      </span>
    </div>
  );
}

interface SolicitudCardProps {
  item: SolicitudGruaPendiente;
  onIniciarTraslado: () => void;
  iniciarDisabled?: boolean;
}

function SolicitudCard({
  item,
  onIniciarTraslado,
  iniciarDisabled = false,
}: SolicitudCardProps) {
  const mapsUrl = buildMapsUrl(item);

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-lg font-semibold tracking-wide text-fg">
            {item.placa_vehiculo}
          </p>
          <p className="text-sm text-fg-muted">{item.motivo}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
          P{item.prioridad}
        </span>
      </div>

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2 text-fg-muted">
          <User className="size-4 shrink-0 text-fg-subtle" strokeWidth={2} />
          Edad: {formatEdad(item.edad_conductor)}
        </div>
        <div className="text-fg-muted capitalize">
          Solicitud: {item.estatus_solicitud.replace(/_/g, ' ')}
        </div>
        <div className="text-fg-muted capitalize sm:col-span-2">
          Infracción: {item.estatus_infraccion.replace(/_/g, ' ')}
        </div>
      </dl>

      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm transition-colors hover:border-accent/40 hover:bg-accent-soft"
      >
        <MapPin className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} />
        <span className="min-w-0 flex-1 text-fg">{formatUbicacion(item)}</span>
        <ExternalLink className="size-3.5 shrink-0 text-accent" strokeWidth={2} />
      </a>

      <CorralonRecomendadoBlock
        corralon={
          item.latitud?.trim() && item.longitud?.trim()
            ? item.corralon_recomendado
            : null
        }
      />

      <p className="mt-2 text-xs text-fg-subtle">{formatFecha(item.created_at)}</p>

      <button
        type="button"
        onClick={onIniciarTraslado}
        disabled={iniciarDisabled}
        title={iniciarDisabled ? INICIAR_TRASLADO_BLOCKED_HINT : undefined}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Truck className="size-4" strokeWidth={2} />
        Iniciar traslado
      </button>
      {iniciarDisabled && (
        <p className="mt-2 text-center text-xs text-fg-muted">
          {INICIAR_TRASLADO_BLOCKED_HINT}
        </p>
      )}
    </li>
  );
}

interface TrasladoActivoCardProps {
  item: TrasladoActivoGrua;
}

function TrasladoActivoCard({ item }: TrasladoActivoCardProps) {
  const mapsUrl = buildMapsUrl(item);

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-xs tracking-wider text-fg-muted">
            #{item.folio_corto}
          </p>
          <p className="text-lg font-semibold tracking-wide text-fg">
            {item.placa_vehiculo}
          </p>
          <p className="text-sm text-fg-muted">{item.motivo}</p>
        </div>
        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300">
          En traslado
        </span>
      </div>

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2 text-fg-muted">
          <User className="size-4 shrink-0 text-fg-subtle" strokeWidth={2} />
          Edad: {formatEdad(item.edad_conductor)}
        </div>
        {item.operador_placa && (
          <div className="text-fg-muted">Operador: {item.operador_placa}</div>
        )}
      </dl>

      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm transition-colors hover:border-accent/40 hover:bg-accent-soft"
      >
        <MapPin className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} />
        <span className="min-w-0 flex-1 text-fg">{formatUbicacion(item)}</span>
        <ExternalLink className="size-3.5 shrink-0 text-accent" strokeWidth={2} />
      </a>

      <CorralonRecomendadoBlock
        corralon={
          item.latitud?.trim() && item.longitud?.trim()
            ? item.corralon_recomendado
            : null
        }
        subtitle="Destino sugerido por cercanía al incidente."
      />

      <p className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-300">
        Vehículo cargado / traslado en curso
      </p>

      <p className="mt-2 text-xs text-fg-subtle">
        Actualizado: {formatFecha(item.updated_at)}
      </p>
    </li>
  );
}

interface ChecklistPanelProps {
  item: SolicitudGruaPendiente;
  checklist: ChecklistVehiculo;
  submitting: boolean;
  error: string | null;
  success: string | null;
  onChange: (value: ChecklistVehiculo) => void;
  onClose: () => void;
  onConfirm: () => void;
}

function ChecklistPanel({
  item,
  checklist,
  submitting,
  error,
  success,
  onChange,
  onClose,
  onConfirm,
}: ChecklistPanelProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Checklist de inicio de traslado"
    >
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />

      <div className="relative max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-surface shadow-2xl shadow-black/60 sm:rounded-2xl">
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              Checklist obligatorio
            </p>
            <h2 className="truncate text-lg font-semibold text-fg">
              {item.placa_vehiculo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar checklist"
            className="grid size-9 place-items-center rounded-lg border border-line bg-surface-2/60 text-fg-muted hover:text-fg"
          >
            <X className="size-4" strokeWidth={2} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          {item.latitud?.trim() &&
            item.longitud?.trim() &&
            item.corralon_recomendado && (
              <CorralonRecomendadoBlock
                corralon={item.corralon_recomendado}
                compact
              />
            )}

          <ChecklistForm checklist={checklist} onChange={onChange} />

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

          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Confirmando…
              </>
            ) : (
              <>
                <ClipboardCheck className="size-4" strokeWidth={2} />
                Confirmar inicio de traslado
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ChecklistFormProps {
  checklist: ChecklistVehiculo;
  onChange: (value: ChecklistVehiculo) => void;
}

function ChecklistForm({ checklist, onChange }: ChecklistFormProps) {
  return (
    <div className="space-y-4">
      <ChecklistSelect
        label="Cristales"
        value={checklist.cristales}
        options={[
          { value: 'sin_danos', label: 'Sin daños' },
          { value: 'danados', label: 'Dañados' },
          { value: 'no_aplica', label: 'No aplica' },
        ]}
        onChange={(cristales) =>
          onChange({
            ...checklist,
            cristales: cristales as ChecklistVehiculo['cristales'],
          })
        }
      />
      <ChecklistSelect
        label="Carrocería"
        value={checklist.carroceria}
        options={[
          { value: 'sin_danos', label: 'Sin daños' },
          { value: 'danada', label: 'Dañada' },
          { value: 'no_aplica', label: 'No aplica' },
        ]}
        onChange={(carroceria) =>
          onChange({
            ...checklist,
            carroceria: carroceria as ChecklistVehiculo['carroceria'],
          })
        }
      />
      <ChecklistSelect
        label="Luces"
        value={checklist.luces}
        options={[
          { value: 'funcionando', label: 'Funcionando' },
          { value: 'danadas', label: 'Dañadas' },
          { value: 'no_aplica', label: 'No aplica' },
        ]}
        onChange={(luces) =>
          onChange({
            ...checklist,
            luces: luces as ChecklistVehiculo['luces'],
          })
        }
      />
      <ChecklistField label="Objetos visibles *">
        <textarea
          value={checklist.objetos_visibles}
          onChange={(e) =>
            onChange({ ...checklist, objetos_visibles: e.target.value })
          }
          rows={3}
          placeholder="Describe objetos visibles en el interior o exterior…"
          className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
        />
      </ChecklistField>
      <ChecklistField label="Observaciones">
        <textarea
          value={checklist.observaciones ?? ''}
          onChange={(e) =>
            onChange({ ...checklist, observaciones: e.target.value })
          }
          rows={2}
          placeholder="Opcional…"
          className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
        />
      </ChecklistField>
    </div>
  );
}

interface ChecklistSelectProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function ChecklistSelect({ label, value, options, onChange }: ChecklistSelectProps) {
  return (
    <ChecklistField label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-elevated">
            {opt.label}
          </option>
        ))}
      </select>
    </ChecklistField>
  );
}

interface ChecklistFieldProps {
  label: string;
  children: ReactNode;
}

function ChecklistField({ label, children }: ChecklistFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" />
      <p className="text-sm text-fg-muted">Cargando solicitudes…</p>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <AlertCircle className="size-8 text-danger" strokeWidth={1.75} />
      <p className="text-sm text-fg-muted">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-semibold text-fg hover:bg-accent-soft"
      >
        Reintentar
      </button>
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <Inbox className="size-8 text-fg-subtle" strokeWidth={1.75} />
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">{title}</p>
        <p className="text-sm text-fg-muted">{description}</p>
      </div>
    </div>
  );
}
