import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Warehouse,
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Building2,
  ClipboardList,
  DoorOpen,
  RefreshCw,
  Inbox,
  ClipboardCheck,
  MapPin,
  ExternalLink,
  Copy,
  ChevronDown,
  Car,
  User,
  Check,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  operacionesService,
  type ChecklistVehiculo,
  type Corralon,
  type CrearIngresoDepositoResult,
  type IngresoDeposito,
  type PendienteIngresoDeposito,
} from '@/services/operacionesService';

type DepositoTab = 'capacidad' | 'ingreso' | 'egresos';

const EMPTY_CHECKLIST: ChecklistVehiculo = {
  cristales: 'sin_danos',
  carroceria: 'sin_danos',
  luces: 'funcionando',
  objetos_visibles: '',
  observaciones: '',
};

const TABS: { id: DepositoTab; label: string; icon: ReactNode }[] = [
  {
    id: 'capacidad',
    label: 'Capacidad',
    icon: <Building2 className="size-4" strokeWidth={2} />,
  },
  {
    id: 'ingreso',
    label: 'Ingresar',
    icon: <ClipboardCheck className="size-4" strokeWidth={2} />,
  },
  {
    id: 'egresos',
    label: 'Egresos',
    icon: <DoorOpen className="size-4" strokeWidth={2} />,
  },
];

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

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function formatEdad(edad: number | null): string {
  if (edad == null) return 'No registrada';
  return String(edad);
}

function buildMapsUrl(item: PendienteIngresoDeposito): string | null {
  const lat = item.latitud?.trim();
  const lng = item.longitud?.trim();
  if (lat && lng) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  if (item.direccion_formateada?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      item.direccion_formateada,
    )}`;
  }
  return null;
}

function formatUbicacion(item: PendienteIngresoDeposito): string {
  if (item.direccion_formateada?.trim()) return item.direccion_formateada;
  if (item.latitud && item.longitud) return `${item.latitud}, ${item.longitud}`;
  return 'Ubicación no disponible';
}

function shortId(value: string): string {
  return value.slice(0, 8).toUpperCase();
}

function buildIngresoSuccessMessage(result: CrearIngresoDepositoResult): string {
  const folio = result.ingreso.folio_ingreso?.trim();
  if (folio) {
    return `Ingreso registrado correctamente. Folio: ${folio}`;
  }
  return result.message?.trim() || 'Ingreso registrado correctamente.';
}

const CORRALON_SIN_CAPACIDAD_MESSAGE =
  'Este corralón ya no tiene espacios disponibles. Selecciona otro.';

function formatDistanciaKm(value: number | null | undefined): string | null {
  if (value == null || Number.isNaN(value)) return null;
  return `${value.toFixed(1)} km`;
}

function formatDistanciaAprox(value: number | null | undefined): string | null {
  if (value == null || Number.isNaN(value)) return null;
  return `A ${value.toFixed(1)} km aprox.`;
}

function hasOperacionesCorralonCoords(
  corralon: Pick<Corralon, 'latitud' | 'longitud'>,
): boolean {
  const lat = corralon.latitud;
  const lng = corralon.longitud;
  if (lat == null || lng == null) return false;
  return String(lat).trim() !== '' && String(lng).trim() !== '';
}

function sortCorralonesForIngreso(corralones: Corralon[]): Corralon[] {
  return [...corralones].sort((a, b) => {
    if (a.sugerido && !b.sugerido) return -1;
    if (!a.sugerido && b.sugerido) return 1;
    const distA = a.distancia_km ?? Number.POSITIVE_INFINITY;
    const distB = b.distancia_km ?? Number.POSITIVE_INFINITY;
    if (distA !== distB) return distA - distB;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

function hasVehicleCoords(pending: PendienteIngresoDeposito | null): boolean {
  return Boolean(pending?.latitud?.trim() && pending?.longitud?.trim());
}

export default function DepositoDashboardPage() {
  const [tab, setTab] = useState<DepositoTab>('capacidad');
  const [corralones, setCorralones] = useState<Corralon[]>([]);
  const [ingresosActivos, setIngresosActivos] = useState<IngresoDeposito[]>([]);
  const [pendientesIngreso, setPendientesIngreso] = useState<PendienteIngresoDeposito[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ingresoSuccessMessage, setIngresoSuccessMessage] = useState<string | null>(
    null,
  );

  const refreshOperacionesData = useCallback(async () => {
    const [corralonesData, ingresosData, pendientesData] = await Promise.all([
      operacionesService.listarCorralones(),
      operacionesService.listarIngresosDeposito(true),
      operacionesService.listarPendientesIngresoDeposito(),
    ]);
    setCorralones(corralonesData);
    setIngresosActivos(ingresosData);
    setPendientesIngreso(pendientesData);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshOperacionesData();
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudieron cargar los datos del depósito.'));
    } finally {
      setLoading(false);
    }
  }, [refreshOperacionesData]);

  const handleIngresoSuccess = useCallback(
    async (result: CrearIngresoDepositoResult) => {
      setIngresoSuccessMessage(buildIngresoSuccessMessage(result));
      setError(null);
      try {
        await refreshOperacionesData();
        setTab('egresos');
      } catch (err) {
        setError(
          toErrorMessage(
            err,
            'Ingreso registrado, pero no se pudieron actualizar las listas.',
          ),
        );
      }
    },
    [refreshOperacionesData],
  );

  const refreshPendientes = useCallback(async () => {
    try {
      const pendientesData = await operacionesService.listarPendientesIngresoDeposito();
      setPendientesIngreso(pendientesData);
    } catch (err) {
      setError(
        toErrorMessage(err, 'No se pudieron actualizar los pendientes de ingreso.'),
      );
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleLogout() {
    authService.logout();
  }

  return (
    <div className="min-h-svh w-full">
      <Header onLogout={handleLogout} />

      <main className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU013 · HU014 · HU015
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Panel de depósito
          </h1>
          <p className="text-sm text-fg-muted">
            Capacidad de corralones, ingresos y egresos de vehículos.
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

        {ingresoSuccessMessage && (
          <p
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
          >
            <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} />
            {ingresoSuccessMessage}
          </p>
        )}

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadData()} />
        ) : tab === 'capacidad' ? (
          <CapacidadSection corralones={corralones} onRefresh={() => void loadData()} />
        ) : tab === 'ingreso' ? (
          <IngresoSection
            pendientes={pendientesIngreso}
            onIngresoSuccess={handleIngresoSuccess}
            onRefreshPendientes={refreshPendientes}
          />
        ) : (
          <EgresosSection
            ingresos={ingresosActivos}
            onSuccess={() => void refreshOperacionesData()}
          />
        )}
      </main>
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

interface CapacidadSectionProps {
  corralones: Corralon[];
  onRefresh: () => void;
}

function CapacidadSection({ corralones, onRefresh }: CapacidadSectionProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-fg">Capacidad de corralones</h2>
        <button
          type="button"
          onClick={onRefresh}
          className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
        >
          <RefreshCw className="size-3.5" strokeWidth={2} />
          Actualizar
        </button>
      </div>

      {corralones.length === 0 ? (
        <EmptyPanel message="No hay corralones registrados." />
      ) : (
        <ul className="space-y-4">
          {corralones.map((corralon) => (
            <CorralonCard key={corralon.id} corralon={corralon} />
          ))}
        </ul>
      )}
    </section>
  );
}

interface CorralonCardProps {
  corralon: Corralon;
}

function CorralonCard({ corralon }: CorralonCardProps) {
  const pct = Math.min(Math.max(corralon.porcentaje_ocupacion, 0), 100);
  const barColor =
    pct >= 90 ? 'bg-rose-400' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Warehouse className="size-5 text-accent" strokeWidth={2} />
          <h3 className="text-base font-semibold text-fg">{corralon.nombre}</h3>
        </div>
        <span className="text-sm font-semibold tabular-nums text-fg-muted">
          {pct}%
        </span>
      </div>

      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-2/80">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Metric label="Capacidad máxima" value={corralon.capacidad_maxima} />
        <Metric label="Ocupación actual" value={corralon.ocupacion_actual} />
        <Metric label="Disponible" value={corralon.capacidad_disponible} highlight />
        <Metric
          label={formatDistanciaKm(corralon.distancia_km) ? 'Distancia' : 'Ocupación'}
          value={formatDistanciaKm(corralon.distancia_km) ?? `${pct}%`}
        />
      </dl>
    </li>
  );
}

interface MetricProps {
  label: string;
  value: number | string;
  highlight?: boolean;
}

function Metric({ label, value, highlight }: MetricProps) {
  return (
    <div className="rounded-xl border border-line/60 bg-surface-2/40 px-3 py-2">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd
        className={`mt-0.5 font-semibold tabular-nums ${
          highlight ? 'text-accent' : 'text-fg'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

interface IngresoSectionProps {
  pendientes: PendienteIngresoDeposito[];
  onIngresoSuccess: (result: CrearIngresoDepositoResult) => Promise<void>;
  onRefreshPendientes: () => Promise<void>;
}

function IngresoSection({
  pendientes,
  onIngresoSuccess,
  onRefreshPendientes,
}: IngresoSectionProps) {
  const [selectedPending, setSelectedPending] =
    useState<PendienteIngresoDeposito | null>(null);
  const [manualInfraccionId, setManualInfraccionId] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [ingresoCorralones, setIngresoCorralones] = useState<Corralon[]>([]);
  const [loadingCorralones, setLoadingCorralones] = useState(false);
  const [corralonId, setCorralonId] = useState('');
  const [checklist, setChecklist] = useState<ChecklistVehiculo>(EMPTY_CHECKLIST);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingPendientes, setRefreshingPendientes] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolvedInfraccionId =
    selectedPending?.infraccion_id ?? manualInfraccionId.trim();

  const sortedIngresoCorralones = sortCorralonesForIngreso(ingresoCorralones);
  const vehicleHasCoords = hasVehicleCoords(selectedPending);

  const loadIngresoCorralones = useCallback(
    async (pending: PendienteIngresoDeposito | null) => {
      setLoadingCorralones(true);
      try {
        const lat = pending?.latitud?.trim();
        const lng = pending?.longitud?.trim();
        const data = await operacionesService.listarCorralones(
          lat && lng ? { latitud: lat, longitud: lng } : undefined,
        );
        setIngresoCorralones(data);
      } catch (err) {
        setError(toErrorMessage(err, 'No se pudieron cargar los corralones.'));
        setIngresoCorralones([]);
      } finally {
        setLoadingCorralones(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (selectedPending) {
      setCorralonId('');
      void loadIngresoCorralones(selectedPending);
      return;
    }

    if (showManualFallback && manualInfraccionId.trim()) {
      setCorralonId('');
      void loadIngresoCorralones(null);
      return;
    }

    setIngresoCorralones([]);
    setCorralonId('');
  }, [
    selectedPending,
    showManualFallback,
    manualInfraccionId,
    loadIngresoCorralones,
  ]);

  function handleSelectPending(item: PendienteIngresoDeposito) {
    setSelectedPending(item);
    setManualInfraccionId('');
    setShowManualFallback(false);
    setError(null);
  }

  function handleClearSelection() {
    setSelectedPending(null);
    setCorralonId('');
  }

  function handleSelectCorralon(id: string) {
    const corralon = ingresoCorralones.find((item) => item.id === id);
    if (!corralon || corralon.capacidad_disponible <= 0) return;
    setCorralonId(id);
    setError(null);
  }

  async function handleRefreshPendientes() {
    setRefreshingPendientes(true);
    setCopyFeedback(null);
    try {
      await onRefreshPendientes();
    } finally {
      setRefreshingPendientes(false);
    }
  }

  async function handleCopyUuid(uuid: string) {
    try {
      await navigator.clipboard.writeText(uuid);
      setCopyFeedback('UUID copiado al portapapeles.');
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback('No se pudo copiar el UUID.');
    }
  }

  async function handleSubmit() {
    setError(null);

    if (!resolvedInfraccionId) {
      setError('Selecciona un vehículo pendiente o ingresa un UUID manual.');
      return;
    }
    if (!corralonId) {
      setError('Selecciona un corralón.');
      return;
    }
    if (checklist.objetos_visibles.trim().length < 3) {
      setError('Describe los objetos visibles (mínimo 3 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await operacionesService.crearIngresoDeposito({
        infraccion_id: resolvedInfraccionId,
        corralon_id: corralonId,
        estado_vehiculo: {
          ...checklist,
          objetos_visibles: checklist.objetos_visibles.trim(),
          observaciones: checklist.observaciones?.trim() || undefined,
        },
      });
      setSelectedPending(null);
      setManualInfraccionId('');
      setCorralonId('');
      setChecklist(EMPTY_CHECKLIST);
      setShowManualFallback(false);
      setIngresoCorralones([]);
      await onIngresoSuccess(response);
    } catch (err) {
      const message = toErrorMessage(err, 'No se pudo registrar el ingreso.');
      setError(message);
      if (message === CORRALON_SIN_CAPACIDAD_MESSAGE) {
        setCorralonId('');
        await loadIngresoCorralones(selectedPending);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-fg">Vehículos listos para ingreso</h2>
            <p className="text-sm text-fg-muted">
              Selecciona un vehículo en traslado para registrar su ingreso.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRefreshPendientes()}
            disabled={refreshingPendientes}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg disabled:opacity-60"
          >
            <RefreshCw
              className={`size-3.5 ${refreshingPendientes ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            Actualizar
          </button>
        </div>

        {copyFeedback && (
          <p role="status" className="text-xs text-accent">
            {copyFeedback}
          </p>
        )}

        {pendientes.length === 0 ? (
          <EmptyPanel message="No hay vehículos en traslado pendientes de ingreso." />
        ) : (
          <ul className="space-y-3">
            {pendientes.map((item) => {
              const isSelected = selectedPending?.infraccion_id === item.infraccion_id;
              const mapsUrl = buildMapsUrl(item);

              return (
                <li
                  key={item.infraccion_id}
                  className={`rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-accent/50 bg-accent/10'
                      : 'border-line bg-surface-2/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs tracking-wider text-fg-muted">
                          #{item.folio_corto}
                        </span>
                        <span className="text-base font-semibold tracking-wide text-fg">
                          {item.placa_vehiculo}
                        </span>
                      </div>
                      <p className="text-sm text-fg-muted">{item.motivo}</p>
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/20 px-2 py-0.5 text-xs font-medium text-accent">
                        <Check className="size-3" strokeWidth={2} />
                        Seleccionado
                      </span>
                    )}
                  </div>

                  <dl className="mt-3 grid gap-1.5 text-xs text-fg-muted sm:grid-cols-2">
                    <div className="flex items-center gap-1.5">
                      <User className="size-3.5 shrink-0 text-fg-subtle" strokeWidth={2} />
                      Edad: {formatEdad(item.edad_conductor)}
                    </div>
                    <div className="capitalize">
                      Estatus: {item.estatus.replace(/_/g, ' ')}
                    </div>
                    <div className="flex items-start gap-1.5 sm:col-span-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" strokeWidth={2} />
                      {formatUbicacion(item)}
                    </div>
                    <div className="sm:col-span-2">
                      Actualizado: {formatFecha(item.updated_at)}
                    </div>
                  </dl>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {!isSelected ? (
                      <button
                        type="button"
                        onClick={() => handleSelectPending(item)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover sm:flex-none"
                      >
                        Seleccionar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleClearSelection}
                        className="rounded-lg border border-line bg-surface/60 px-3 py-2 text-xs font-medium text-fg-muted hover:bg-surface-2"
                      >
                        Quitar selección
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyUuid(item.infraccion_id)}
                      className="flex items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-3 py-2 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
                    >
                      <Copy className="size-3.5" strokeWidth={2} />
                      Copiar UUID
                    </button>
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="flex items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-3 py-2 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-accent"
                      >
                        <ExternalLink className="size-3.5" strokeWidth={2} />
                        Maps
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-fg">Registrar ingreso</h2>
          <p className="text-sm text-fg-muted">
            Completa el checklist y selecciona el corralón destino.
          </p>
        </div>

        {selectedPending ? (
          <div className="rounded-xl border border-accent/30 bg-accent/10 p-4">
            <p className="text-xs font-semibold tracking-wider text-accent uppercase">
              Vehículo seleccionado
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Car className="size-4 text-accent" strokeWidth={2} />
              <span className="font-semibold text-fg">{selectedPending.placa_vehiculo}</span>
              <span className="font-mono text-xs text-fg-muted">
                #{selectedPending.folio_corto}
              </span>
            </div>
            <p className="mt-1 text-sm text-fg-muted">{selectedPending.motivo}</p>
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
            Selecciona un vehículo de la lista superior para continuar.
          </p>
        )}

        <div>
          <button
            type="button"
            onClick={() => setShowManualFallback((prev) => !prev)}
            className="flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${showManualFallback ? 'rotate-180' : ''}`}
              strokeWidth={2}
            />
            Ingresar UUID manualmente
          </button>
          {showManualFallback && (
            <div className="mt-2">
              <FormField label="UUID de infracción (fallback)">
                <input
                  type="text"
                  value={manualInfraccionId}
                  onChange={(e) => {
                    setManualInfraccionId(e.target.value);
                    if (e.target.value.trim()) setSelectedPending(null);
                  }}
                  placeholder="Solo si no aparece en la lista"
                  className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
                />
              </FormField>
            </div>
          )}
        </div>

        <FormField label="Corralón destino">
          {!resolvedInfraccionId ? (
            <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
              Selecciona un vehículo para ver corralones disponibles.
            </p>
          ) : loadingCorralones ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/40 px-4 py-8 text-sm text-fg-muted">
              <Loader2 className="size-4 animate-spin text-accent" />
              Cargando corralones…
            </div>
          ) : sortedIngresoCorralones.length === 0 ? (
            <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
              No hay corralones disponibles.
            </p>
          ) : (
            <div className="space-y-3">
              {selectedPending && !vehicleHasCoords && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                  No hay coordenadas para calcular cercanía.
                </p>
              )}
              <ul className="space-y-3">
                {sortedIngresoCorralones.map((corralon) => (
                  <SelectableCorralonCard
                    key={corralon.id}
                    corralon={corralon}
                    selected={corralonId === corralon.id}
                    onSelect={() => handleSelectCorralon(corralon.id)}
                  />
                ))}
              </ul>
            </div>
          )}
        </FormField>

        <ChecklistForm checklist={checklist} onChange={setChecklist} />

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
          onClick={() => void handleSubmit()}
          disabled={submitting || !resolvedInfraccionId || !corralonId}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Registrando…
            </>
          ) : (
            <>
              <ClipboardList className="size-4" strokeWidth={2} />
              Registrar ingreso
            </>
          )}
        </button>
      </section>
    </div>
  );
}

interface SelectableCorralonCardProps {
  corralon: Corralon;
  selected: boolean;
  onSelect: () => void;
}

function SelectableCorralonCard({
  corralon,
  selected,
  onSelect,
}: SelectableCorralonCardProps) {
  const sinEspacios = corralon.capacidad_disponible <= 0;
  const pct = Math.min(Math.max(corralon.porcentaje_ocupacion, 0), 100);
  const distancia = formatDistanciaAprox(corralon.distancia_km);
  const conCoords = hasOperacionesCorralonCoords(corralon);
  const barColor =
    pct >= 90 ? 'bg-rose-400' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        disabled={sinEspacios}
        className={`w-full rounded-2xl border p-4 text-left transition-colors ${
          sinEspacios
            ? 'cursor-not-allowed border-line/60 bg-surface-2/20 opacity-60'
            : selected
              ? 'border-accent/50 bg-accent/10'
              : 'border-line bg-surface-2/40 hover:border-accent/30 hover:bg-accent/5'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Warehouse className="size-4 shrink-0 text-accent" strokeWidth={2} />
            <h3 className="truncate text-base font-semibold text-fg">{corralon.nombre}</h3>
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {corralon.sugerido && !sinEspacios && (
              <span className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                Sugerido por cercanía
              </span>
            )}
            {sinEspacios ? (
              <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                Sin capacidad disponible
              </span>
            ) : selected ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/20 px-2 py-0.5 text-[10px] font-medium text-accent">
                <Check className="size-3" strokeWidth={2} />
                Seleccionado
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2/80">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
            <dt className="text-fg-subtle">Capacidad máxima</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-fg">
              {corralon.capacidad_maxima}
            </dd>
          </div>
          <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
            <dt className="text-fg-subtle">Ocupación actual</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-fg">
              {corralon.ocupacion_actual}
            </dd>
          </div>
          <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
            <dt className="text-fg-subtle">Disponibles</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-accent">
              {corralon.capacidad_disponible}
            </dd>
          </div>
          <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
            <dt className="text-fg-subtle">{distancia ? 'Distancia' : 'Coordenadas'}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-fg">
              {distancia ?? (conCoords ? 'Con coordenadas' : 'Sin coordenadas')}
            </dd>
          </div>
          <div className="rounded-lg border border-line/60 bg-surface/40 px-2.5 py-2">
            <dt className="text-fg-subtle">Ocupación</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-fg">{pct}%</dd>
          </div>
        </dl>
      </button>
    </li>
  );
}

interface EgresosSectionProps {
  ingresos: IngresoDeposito[];
  onSuccess: () => void;
}

function EgresosSection({ ingresos, onSuccess }: EgresosSectionProps) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold text-fg">Ingresos activos</h2>

      {ingresos.length === 0 ? (
        <EmptyPanel message="No hay ingresos activos pendientes de egreso." />
      ) : (
        <ul className="space-y-4">
          {ingresos.map((ingreso) => (
            <IngresoActivoCard key={ingreso.id} ingreso={ingreso} onSuccess={onSuccess} />
          ))}
        </ul>
      )}
    </section>
  );
}

interface IngresoActivoCardProps {
  ingreso: IngresoDeposito;
  onSuccess: () => void;
}

function IngresoActivoCard({ ingreso, onSuccess }: IngresoActivoCardProps) {
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const placaLabel = ingreso.placa_vehiculo?.trim()
    ? ingreso.placa_vehiculo
    : ingreso.infraccion_id?.trim()
      ? `Infracción #${shortId(ingreso.infraccion_id)}`
      : null;

  const corralonLabel = ingreso.corralon_nombre?.trim()
    ? ingreso.corralon_nombre
    : ingreso.corralon_id?.trim()
      ? `Corralón #${shortId(ingreso.corralon_id)}`
      : null;

  async function handleEgreso() {
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await operacionesService.registrarEgreso(ingreso.id, {
        motivo_egreso: motivo.trim() || undefined,
      });
      setSuccess('Egreso registrado correctamente.');
      setMotivo('');
      onSuccess();
    } catch (err) {
      setError(toErrorMessage(err, 'No se pudo registrar el egreso.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-semibold tracking-wider text-fg">
            {ingreso.folio_ingreso || 'Sin folio'}
          </p>
          {placaLabel && <p className="mt-1 text-sm text-fg-muted">{placaLabel}</p>}
        </div>
        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300">
          Activo
        </span>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm text-fg-muted">
        {ingreso.infraccion_id?.trim() && (
          <div>
            <span className="text-fg-subtle">Infracción: </span>
            <span className="font-mono text-xs">{shortId(ingreso.infraccion_id)}</span>
          </div>
        )}
        {corralonLabel && (
          <div>
            <span className="text-fg-subtle">Corralón: </span>
            {corralonLabel}
          </div>
        )}
        {ingreso.fecha_ingreso && (
          <div>
            <span className="text-fg-subtle">Ingreso: </span>
            {formatFecha(ingreso.fecha_ingreso)}
          </div>
        )}
      </dl>

      <FormField label="Motivo de egreso (opcional)">
        <input
          type="text"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej. Pago confirmado"
          className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
        />
      </FormField>

      {success && (
        <p
          role="status"
          className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          {success}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void handleEgreso()}
        disabled={submitting}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Registrando…
          </>
        ) : (
          <>
            <DoorOpen className="size-4" strokeWidth={2} />
            Registrar egreso
          </>
        )}
      </button>
    </li>
  );
}

interface ChecklistFormProps {
  checklist: ChecklistVehiculo;
  onChange: (value: ChecklistVehiculo) => void;
}

function ChecklistForm({ checklist, onChange }: ChecklistFormProps) {
  return (
    <div className="space-y-4 rounded-xl border border-line/60 bg-surface-2/30 p-4">
      <p className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
        Estado del vehículo
      </p>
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
      <FormField label="Objetos visibles *">
        <textarea
          value={checklist.objetos_visibles}
          onChange={(e) =>
            onChange({ ...checklist, objetos_visibles: e.target.value })
          }
          rows={3}
          className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
        />
      </FormField>
      <FormField label="Observaciones">
        <textarea
          value={checklist.observaciones ?? ''}
          onChange={(e) =>
            onChange({ ...checklist, observaciones: e.target.value })
          }
          rows={2}
          placeholder="Opcional…"
          className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
        />
      </FormField>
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
    <FormField label={label}>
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
    </FormField>
  );
}

interface FormFieldProps {
  label: string;
  children: ReactNode;
}

function FormField({ label, children }: FormFieldProps) {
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
      <p className="text-sm text-fg-muted">Cargando panel de depósito…</p>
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

interface EmptyPanelProps {
  message: string;
}

function EmptyPanel({ message }: EmptyPanelProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <Inbox className="size-7 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}
