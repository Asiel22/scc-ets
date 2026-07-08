import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogOut,
  Loader2,
  RefreshCw,
  AlertCircle,
  Inbox,
  ShieldAlert,
  Eye,
  X,
  Hash,
  Car,
  FileWarning,
  Calendar,
  MapPin,
  ExternalLink,
  ImageOff,
  ClipboardList,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Warehouse,
  Building2,
  Pencil,
  Save,
  History,
  ShieldCheck,
  Ban,
  AlertTriangle,
  CheckCircle2,
  User,
  BarChart3,
  FolderArchive,
  Download,
  Cctv,
  MessageSquareWarning,
  Banknote,
  Settings,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  adminService,
  type AdminInfraccion,
  type AdminPagination,
  type AdminSearchParams,
  type ActualizarInfraccionPayload,
  type ActualizarInfraccionResponse,
  type AuditoriaItem,
  type CambiosJsonAuditoria,
} from '@/services/adminService';
import { infraccionesService } from '@/services/infraccionesService';

const LIMIT_OPTIONS = [10, 25, 50] as const;
const DEFAULT_LIMIT = 10;

const ESTADO_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'registrada', label: 'Registrada' },
  { value: 'esperando_grua', label: 'Esperando grúa' },
  { value: 'en_traslado', label: 'En traslado' },
  { value: 'en_deposito', label: 'En depósito' },
  { value: 'pagada', label: 'Pagada' },
  { value: 'anulada', label: 'Anulada' },
] as const;

const EDIT_ESTADO_OPTIONS = [
  { value: 'registrada', label: 'Registrada' },
  { value: 'esperando_grua', label: 'Esperando grúa' },
  { value: 'en_traslado', label: 'En traslado' },
  { value: 'en_deposito', label: 'En depósito' },
  { value: 'pagada', label: 'Pagada' },
  { value: 'anulada', label: 'Anulada' },
] as const;

const PLACA_REGEX = /^[A-HJ-NPR-Z0-9]{6,7}$/i;
const DRIVER_AGE_MIN = 16;
const DRIVER_AGE_MAX = 120;

const CAMPO_AUDITORIA_LABELS: Record<string, string> = {
  edad_conductor: 'Edad del conductor',
};

type PanelSection = 'detail' | 'edit' | 'audit';

interface EditFormState {
  placa_vehiculo: string;
  motivo: string;
  estatus: string;
  edad_conductor: string;
  anular: boolean;
  motivo_anulacion: string;
  autorizacion_anulacion: boolean;
}

interface DraftFilters {
  placa_vehiculo: string;
  estatus: string;
  fecha_inicio: string;
  fecha_fin: string;
}

const EMPTY_DRAFT: DraftFilters = {
  placa_vehiculo: '',
  estatus: '',
  fecha_inicio: '',
  fecha_fin: '',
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

function toFolio(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : 'Ocurrió un error al cargar las infracciones.';
}

/** Estado canónico: prioriza estatus del backend. */
function getEstado(item: AdminInfraccion): string {
  return item.estatus || item.estado || 'registrada';
}

/** Texto de ubicación para la vista resumida (HU006). */
function formatUbicacion(item: AdminInfraccion): string {
  if (item.direccion_formateada?.trim()) {
    return item.direccion_formateada;
  }
  const lat = item.latitud;
  const lng = item.longitud;
  if (
    lat != null &&
    lng != null &&
    String(lat).trim() !== '' &&
    String(lng).trim() !== ''
  ) {
    return `${lat}, ${lng}`;
  }
  return 'Ubicación no disponible';
}

function buildMapsUrl(infraccion: AdminInfraccion): string | null {
  const { latitud, longitud, direccion_formateada } = infraccion;
  const hasCoords =
    latitud != null &&
    String(latitud).trim() !== '' &&
    longitud != null &&
    String(longitud).trim() !== '';

  if (hasCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`;
  }
  if (direccion_formateada?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      direccion_formateada,
    )}`;
  }
  return null;
}

function draftToSearchParams(
  draft: DraftFilters,
  page: number,
  limit: number,
): AdminSearchParams {
  return {
    placa_vehiculo: draft.placa_vehiculo.trim() || undefined,
    estatus: draft.estatus || undefined,
    fecha_inicio: draft.fecha_inicio || undefined,
    fecha_fin: draft.fecha_fin || undefined,
    page,
    limit,
  };
}

function normalizePlaca(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

function formatEdadConductor(edad: number | null | undefined): string {
  if (edad == null) return 'No registrada';
  return String(edad);
}

function parseEdadForm(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : null;
}

function hasEdadChanged(original: AdminInfraccion, formEdad: string): boolean {
  return parseEdadForm(formEdad) !== (original.edad_conductor ?? null);
}

function mergeUpdatedInfraccion(
  original: AdminInfraccion,
  partial: ActualizarInfraccionResponse['data']['infraccion'],
  edadConductor?: number | null,
): AdminInfraccion {
  return {
    ...original,
    placa_vehiculo: partial.placa_vehiculo,
    motivo: partial.motivo,
    estatus: partial.estatus,
    estado: partial.estatus,
    created_at: partial.created_at,
    fecha_hora: partial.updated_at || original.fecha_hora,
    ...(edadConductor !== undefined ? { edad_conductor: edadConductor } : {}),
  };
}

/** Etiqueta legible para un campo de auditoría. */
function formatCampoLabel(campo: string): string {
  if (CAMPO_AUDITORIA_LABELS[campo]) {
    return CAMPO_AUDITORIA_LABELS[campo];
  }
  return campo
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatAuditFieldValue(campo: string, value: unknown): string {
  if (value == null || value === '') {
    if (campo === 'edad_conductor') return 'No registrada';
    return '—';
  }
  return String(value);
}

/** Extrae la lista de campos modificados de cambios_json (tolerante). */
function getCamposModificados(cambios: CambiosJsonAuditoria): string[] {
  if (Array.isArray(cambios.campos_modificados) && cambios.campos_modificados.length > 0) {
    return cambios.campos_modificados;
  }

  const reserved = new Set([
    'antes',
    'despues',
    'campos_modificados',
    'motivo_anulacion',
    'autorizacion_anulacion',
  ]);

  return Object.keys(cambios).filter((key) => {
    if (reserved.has(key)) return false;
    const val = cambios[key];
    return (
      val !== null &&
      typeof val === 'object' &&
      ('antes' in (val as object) || 'despues' in (val as object))
    );
  });
}

/** Obtiene valores antes/después de un campo (formato nuevo o antiguo). */
function getFieldChange(
  cambios: CambiosJsonAuditoria,
  campo: string,
): { antes: string; despues: string } {
  const antesNuevo = cambios.antes?.[campo];
  const despuesNuevo = cambios.despues?.[campo];

  if (antesNuevo !== undefined || despuesNuevo !== undefined) {
    return {
      antes: formatAuditFieldValue(campo, antesNuevo),
      despues: formatAuditFieldValue(campo, despuesNuevo),
    };
  }

  const legacy = cambios[campo];
  if (legacy && typeof legacy === 'object') {
    const obj = legacy as { antes?: unknown; despues?: unknown };
    return {
      antes: formatAuditFieldValue(campo, obj.antes),
      despues: formatAuditFieldValue(campo, obj.despues),
    };
  }

  return { antes: '—', despues: '—' };
}

function buildEditForm(infraccion: AdminInfraccion): EditFormState {
  const estatus = getEstado(infraccion);
  return {
    placa_vehiculo: infraccion.placa_vehiculo,
    motivo: infraccion.motivo,
    estatus,
    edad_conductor:
      infraccion.edad_conductor != null ? String(infraccion.edad_conductor) : '',
    anular: estatus === 'anulada',
    motivo_anulacion: '',
    autorizacion_anulacion: false,
  };
}

function hasEditChanges(original: AdminInfraccion, form: EditFormState): boolean {
  const origEstado = getEstado(original);
  const placaChanged =
    normalizePlaca(form.placa_vehiculo) !== normalizePlaca(original.placa_vehiculo);
  const motivoChanged = form.motivo.trim() !== original.motivo.trim();
  const estatusChanged = form.estatus !== origEstado;
  const edadChanged = hasEdadChanged(original, form.edad_conductor);
  return form.anular || placaChanged || motivoChanged || estatusChanged || edadChanged;
}

function buildUpdatePayloadFromForm(
  original: AdminInfraccion,
  form: EditFormState,
): ActualizarInfraccionPayload {
  const payload: ActualizarInfraccionPayload = {};
  const origEstado = getEstado(original);
  const placaNorm = normalizePlaca(form.placa_vehiculo);

  if (placaNorm !== normalizePlaca(original.placa_vehiculo)) {
    payload.placa_vehiculo = placaNorm;
  }
  if (form.motivo.trim() !== original.motivo.trim()) {
    payload.motivo = form.motivo.trim();
  }

  const targetEstatus = form.anular ? 'anulada' : form.estatus;
  if (targetEstatus !== origEstado) {
    payload.estatus = targetEstatus;
  }

  if (form.anular || targetEstatus === 'anulada') {
    payload.motivo_anulacion = form.motivo_anulacion.trim();
    payload.autorizacion_anulacion = form.autorizacion_anulacion;
  }

  if (hasEdadChanged(original, form.edad_conductor)) {
    payload.edad_conductor = parseEdadForm(form.edad_conductor);
  }

  return payload;
}

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [infracciones, setInfracciones] = useState<AdminInfraccion[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [draftFilters, setDraftFilters] = useState<DraftFilters>(EMPTY_DRAFT);
  const [appliedParams, setAppliedParams] = useState<AdminSearchParams>({
    page: 1,
    limit: DEFAULT_LIMIT,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminInfraccion | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const fetchInfracciones = useCallback(
    async (params: AdminSearchParams, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const data = await adminService.buscarInfracciones(params);
        setInfracciones(data.items);
        setPagination(data.pagination);
        setAppliedParams(params);
      } catch (err) {
        setError(toErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchInfracciones({ page: 1, limit: DEFAULT_LIMIT });
  }, [fetchInfracciones]);

  useEffect(() => {
    const placa = searchParams.get('placa_vehiculo')?.trim();
    if (!placa) return;

    const placaNorm = placa.toUpperCase();
    setDraftFilters((prev) => ({ ...prev, placa_vehiculo: placaNorm }));
    void fetchInfracciones({
      placa_vehiculo: placaNorm,
      page: 1,
      limit: DEFAULT_LIMIT,
    });
  }, [searchParams, fetchInfracciones]);

  const openDetail = useCallback((infraccion: AdminInfraccion) => {
    setSelected(infraccion);
    requestAnimationFrame(() => setPanelOpen(true));
  }, []);

  const closeDetail = useCallback(() => setPanelOpen(false), []);
  const handlePanelClosed = useCallback(() => setSelected(null), []);

  const handleInfraccionUpdated = useCallback((updated: AdminInfraccion) => {
    setSelected(updated);
    setInfracciones((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  }, []);

  const handleRefreshList = useCallback(() => {
    void fetchInfracciones(appliedParams, true);
  }, [appliedParams, fetchInfracciones]);

  function handleSearch() {
    void fetchInfracciones(
      draftToSearchParams(draftFilters, 1, appliedParams.limit ?? DEFAULT_LIMIT),
    );
  }

  function handleClear() {
    setDraftFilters(EMPTY_DRAFT);
    void fetchInfracciones({ page: 1, limit: appliedParams.limit ?? DEFAULT_LIMIT });
  }

  function handleRefresh() {
    void fetchInfracciones(appliedParams, true);
  }

  function handlePageChange(nextPage: number) {
    void fetchInfracciones({ ...appliedParams, page: nextPage });
  }

  function handleLimitChange(nextLimit: number) {
    void fetchInfracciones({
      ...appliedParams,
      page: 1,
      limit: nextLimit,
    });
  }

  function handleLogout() {
    authService.logout();
  }

  const totalRegistros = pagination?.total ?? 0;

  return (
    <div className="min-h-svh w-full">
      <Header onLogout={handleLogout} />

      <main className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              HU006 · Supervisión
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Dashboard de administrador
            </h1>
            <p className="text-sm text-fg-muted">
              Busca y supervisa infracciones con filtros combinados.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {!loading && !error && pagination && (
              <span className="hidden text-sm text-fg-muted sm:inline">
                <span className="font-semibold text-fg">{totalRegistros}</span>{' '}
                {totalRegistros === 1 ? 'registro' : 'registros'}
              </span>
            )}
            <button
              type="button"
              onClick={() => navigate('/admin/configuracion')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
            >
              <Settings className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Configuración</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/finanzas')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
            >
              <Banknote className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Finanzas</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/quejas')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
            >
              <MessageSquareWarning className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Quejas</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/semovi')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
            >
              <Cctv className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Simulador SEMOVI</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/estadisticas')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
            >
              <BarChart3 className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Estadísticas</span>
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>
        </div>

        {/* Filtros AND (HU006) */}
        <section className="mb-5 rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Filter className="size-4 text-accent" strokeWidth={2} />
            <h2 className="text-sm font-semibold text-fg">Filtros de búsqueda</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterField label="Placa" icon={<Search className="size-4" />}>
              <input
                type="text"
                value={draftFilters.placa_vehiculo}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    placa_vehiculo: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Ej. ABC123"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-transparent py-2.5 pr-3 pl-9 text-sm text-fg outline-none placeholder:text-fg-subtle"
              />
            </FilterField>

            <FilterField label="Estado" icon={<ClipboardList className="size-4" />}>
              <select
                value={draftFilters.estatus}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, estatus: e.target.value }))
                }
                className="w-full appearance-none bg-transparent py-2.5 pr-8 pl-9 text-sm text-fg outline-none"
              >
                {ESTADO_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value} className="bg-elevated">
                    {opt.label}
                  </option>
                ))}
              </select>
            </FilterField>

            <FilterField label="Desde" icon={<Calendar className="size-4" />}>
              <input
                type="date"
                value={draftFilters.fecha_inicio}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    fecha_inicio: e.target.value,
                  }))
                }
                className="w-full bg-transparent py-2.5 pr-3 pl-9 text-sm text-fg outline-none"
              />
            </FilterField>

            <FilterField label="Hasta" icon={<Calendar className="size-4" />}>
              <input
                type="date"
                value={draftFilters.fecha_fin}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, fecha_fin: e.target.value }))
                }
                className="w-full bg-transparent py-2.5 pr-3 pl-9 text-sm text-fg outline-none"
              />
            </FilterField>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <label htmlFor="limit" className="text-xs font-medium text-fg-muted">
                Registros por página
              </label>
              <select
                id="limit"
                value={appliedParams.limit ?? DEFAULT_LIMIT}
                onChange={(e) => handleLimitChange(Number(e.target.value))}
                className="rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
              >
                {LIMIT_OPTIONS.map((n) => (
                  <option key={n} value={n} className="bg-elevated">
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98] sm:flex-none"
              >
                <RotateCcw className="size-4" strokeWidth={2} />
                Limpiar
              </button>
              <button
                type="button"
                onClick={handleSearch}
                disabled={loading}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
              >
                <Search className="size-4" strokeWidth={2} />
                Buscar
              </button>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-line bg-surface/70 shadow-2xl shadow-black/40 backdrop-blur-xl">
          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={() => fetchInfracciones(appliedParams)} />
          ) : infracciones.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs font-medium tracking-wider text-fg-subtle uppercase">
                      <th className="px-5 py-3.5">Folio</th>
                      <th className="px-5 py-3.5">Placa</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Edad</th>
                      <th className="px-5 py-3.5">Motivo</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Fecha</th>
                      <th className="px-5 py-3.5">Ubicación</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Estado</th>
                      <th className="sticky right-0 z-10 whitespace-nowrap bg-surface px-5 py-3.5 text-right shadow-[-6px_0_12px_-6px_rgba(0,0,0,0.45)]">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {infracciones.map((item) => (
                      <tr
                        key={item.id}
                        className="group border-b border-line/60 transition-colors last:border-0 hover:bg-surface-2/40"
                      >
                        <td className="px-5 py-4">
                          <span className="font-mono text-xs tracking-wider text-fg-muted">
                            #{toFolio(item.id)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className="font-semibold tracking-wide text-fg tabular-nums">
                            {item.placa_vehiculo}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-fg-muted">
                          {formatEdadConductor(item.edad_conductor)}
                        </td>
                        <td className="max-w-xs px-5 py-4">
                          <span className="block truncate text-fg-muted">
                            {item.motivo}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-fg-muted">
                          {formatFecha(item.fecha_hora)}
                        </td>
                        <td className="max-w-[10rem] px-5 py-4">
                          <span className="block truncate text-fg-muted">
                            {formatUbicacion(item)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <EstadoBadge estado={getEstado(item)} />
                        </td>
                        <td className="sticky right-0 z-10 whitespace-nowrap bg-surface px-5 py-4 text-right shadow-[-6px_0_12px_-6px_rgba(0,0,0,0.45)] group-hover:bg-surface-2/40">
                          <button
                            type="button"
                            onClick={() => openDetail(item)}
                            title="Ver detalles"
                            aria-label={`Ver detalles de la infracción ${item.placa_vehiculo}`}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.97]"
                          >
                            <Eye className="size-4 shrink-0" strokeWidth={2} />
                            <span className="hidden lg:inline">Ver detalles</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-line/60 md:hidden">
                {infracciones.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openDetail(item)}
                      aria-label={`Ver detalles de la infracción ${item.placa_vehiculo}`}
                      className="w-full p-4 text-left transition-colors hover:bg-surface-2/40 focus-visible:bg-surface-2/40 focus-visible:outline-none active:bg-surface-2/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-base font-semibold tracking-wide text-fg">
                            {item.placa_vehiculo}
                          </p>
                          <p className="truncate text-sm text-fg-muted">{item.motivo}</p>
                          <p className="text-xs text-fg-subtle">
                            Edad: {formatEdadConductor(item.edad_conductor)}
                          </p>
                        </div>
                        <EstadoBadge estado={getEstado(item)} />
                      </div>
                      <div className="mt-2 flex items-start gap-1.5 text-xs text-fg-subtle">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" />
                        <span className="line-clamp-2">{formatUbicacion(item)}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-fg-subtle">
                        <span className="font-mono tracking-wider">
                          #{toFolio(item.id)}
                        </span>
                        <span className="flex items-center gap-2">
                          <span>{formatFecha(item.fecha_hora)}</span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-surface-2/60 px-2 py-1 text-xs font-medium text-fg-muted">
                            <Eye className="size-3.5" strokeWidth={2} />
                            Ver detalles
                          </span>
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {pagination && !loading && !error && infracciones.length > 0 && (
            <PaginationBar
              pagination={pagination}
              onPrevious={() => handlePageChange(pagination.page - 1)}
              onNext={() => handlePageChange(pagination.page + 1)}
            />
          )}
        </section>
      </main>

      {selected && (
        <DetailSlideOver
          infraccion={selected}
          open={panelOpen}
          onClose={closeDetail}
          onClosed={handlePanelClosed}
          onInfraccionUpdated={handleInfraccionUpdated}
          onRefreshList={handleRefreshList}
        />
      )}
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}

function FilterField({ label, icon, children }: FilterFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      <div className="relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
        <span className="pointer-events-none absolute left-3 text-fg-subtle">{icon}</span>
        {children}
      </div>
    </div>
  );
}

interface PaginationBarProps {
  pagination: AdminPagination;
  onPrevious: () => void;
  onNext: () => void;
}

function PaginationBar({ pagination, onPrevious, onNext }: PaginationBarProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-fg-muted">
        Página{' '}
        <span className="font-semibold text-fg">{pagination.page}</span> de{' '}
        <span className="font-semibold text-fg">{pagination.total_pages}</span>
        {' · '}
        <span className="font-semibold text-fg">{pagination.total}</span>{' '}
        {pagination.total === 1 ? 'registro' : 'registros'}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!pagination.has_previous_page}
          className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" strokeWidth={2} />
          Anterior
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!pagination.has_next_page}
          className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
          <ChevronRight className="size-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

interface DetailSlideOverProps {
  infraccion: AdminInfraccion;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  onInfraccionUpdated: (infraccion: AdminInfraccion) => void;
  onRefreshList: () => void;
}

function DetailSlideOver({
  infraccion,
  open,
  onClose,
  onClosed,
  onInfraccionUpdated,
  onRefreshList,
}: DetailSlideOverProps) {
  const [section, setSection] = useState<PanelSection>('detail');

  useEffect(() => {
    if (open) setSection('detail');
  }, [open, infraccion.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Vista detallada de la infracción"
    >
      <div
        aria-hidden
        onClick={onClose}
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && !open) onClosed();
        }}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl shadow-black/60 transition-transform duration-300 ease-out will-change-transform ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              {section === 'edit'
                ? 'Edición controlada'
                : section === 'audit'
                  ? 'Auditoría'
                  : 'Vista detallada'}
            </p>
            <h2 className="truncate text-lg font-semibold tracking-tight text-fg">
              {infraccion.placa_vehiculo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-surface-2/60 text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.97]"
          >
            <X className="size-4.5" strokeWidth={2} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {section === 'edit' ? (
            <InfraccionEditForm
              infraccion={infraccion}
              onCancel={() => setSection('detail')}
              onSuccess={(updated) => {
                onInfraccionUpdated(updated);
                onRefreshList();
                setSection('detail');
              }}
            />
          ) : section === 'audit' ? (
            <AuditoriaPanel
              infraccionId={infraccion.id}
              onBack={() => setSection('detail')}
            />
          ) : (
            <InfraccionDetail
              infraccion={infraccion}
              onEdit={() => setSection('edit')}
              onViewAudit={() => setSection('audit')}
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface InfraccionDetailProps {
  infraccion: AdminInfraccion;
  onEdit: () => void;
  onViewAudit: () => void;
}

function InfraccionDetail({ infraccion, onEdit, onViewAudit }: InfraccionDetailProps) {
  const mapsUrl = buildMapsUrl(infraccion);
  const estado = getEstado(infraccion);

  return (
    <div className="space-y-6">
      <GestionAdministrativa onEdit={onEdit} onViewAudit={onViewAudit} />

      <dl className="space-y-3">
        <DetailRow icon={<Hash className="size-4.5" strokeWidth={2} />} label="Folio">
          <span className="font-mono text-sm tracking-wider text-fg">
            #{toFolio(infraccion.id)}
          </span>
        </DetailRow>
        <DetailRow icon={<Car className="size-4.5" strokeWidth={2} />} label="Placa">
          <span className="font-semibold tracking-wide text-fg">
            {infraccion.placa_vehiculo}
          </span>
        </DetailRow>
        <DetailRow icon={<User className="size-4.5" strokeWidth={2} />} label="Edad">
          <span className="text-fg">{formatEdadConductor(infraccion.edad_conductor)}</span>
        </DetailRow>
        <DetailRow
          icon={<FileWarning className="size-4.5" strokeWidth={2} />}
          label="Motivo"
        >
          <span className="text-fg">{infraccion.motivo}</span>
        </DetailRow>
        <DetailRow
          icon={<Calendar className="size-4.5" strokeWidth={2} />}
          label="Fecha"
        >
          <span className="text-fg">{formatFecha(infraccion.fecha_hora)}</span>
        </DetailRow>
        <DetailRow
          icon={<ClipboardList className="size-4.5" strokeWidth={2} />}
          label="Estado"
        >
          <EstadoBadge estado={estado} />
        </DetailRow>
      </dl>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
          Ubicación exacta
        </h3>
        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="group flex items-start gap-3 rounded-xl border border-line bg-surface-2/60 px-4 py-3 transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none"
          >
            <MapPin className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={2} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-fg">
                {infraccion.direccion_formateada ?? formatUbicacion(infraccion)}
              </span>
              <span className="mt-1 flex items-center gap-1 text-xs font-medium text-accent">
                Abrir en Google Maps
                <ExternalLink className="size-3.5" strokeWidth={2} />
              </span>
            </span>
          </a>
        ) : (
          <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
            Ubicación no disponible.
          </p>
        )}
      </div>

      <DepositoSection infraccion={infraccion} />

      <FinanzasSection infraccionId={infraccion.id} />

      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
          Evidencia fotográfica
        </h3>
        <EvidenceImage infraccionId={infraccion.id} />
      </div>

      <EvidenciasZipSection infraccionId={infraccion.id} />
    </div>
  );
}

interface EvidenciasZipSectionProps {
  infraccionId: string;
}

function EvidenciasZipSection({ infraccionId }: EvidenciasZipSectionProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleDownload() {
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const { blob, filename } =
        await adminService.descargarZipEvidencias(infraccionId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      setSuccess('ZIP descargado correctamente.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el ZIP de evidencias.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">
          HU009
        </p>
        <div className="flex items-center gap-2">
          <FolderArchive className="size-4 text-accent" strokeWidth={2} />
          <h3 className="text-sm font-semibold text-fg">Carpeta de evidencias</h3>
        </div>
        <p className="text-sm text-fg-muted">
          Descarga un ZIP con la información de la infracción, auditoría, depósito
          y fotografías.
        </p>
      </div>

      <button
        type="button"
        onClick={() => void handleDownload()}
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/20 focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" strokeWidth={2} />
            Generando ZIP…
          </>
        ) : (
          <>
            <Download className="size-4" strokeWidth={2} />
            Descargar ZIP
          </>
        )}
      </button>

      {success && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} />
          {success}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" strokeWidth={2} />
          {error}
        </p>
      )}
    </div>
  );
}

interface GestionAdministrativaProps {
  onEdit: () => void;
  onViewAudit: () => void;
}

function GestionAdministrativa({ onEdit, onViewAudit }: GestionAdministrativaProps) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
      <p className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
        Gestión administrativa
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onEdit}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-accent/20 focus-visible:outline-none active:scale-[0.99]"
        >
          <Pencil className="size-4" strokeWidth={2} />
          Editar infracción
        </button>
        <button
          type="button"
          onClick={onViewAudit}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2.5 text-sm font-semibold text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.99]"
        >
          <History className="size-4" strokeWidth={2} />
          Ver auditoría
        </button>
      </div>
    </div>
  );
}

interface InfraccionEditFormProps {
  infraccion: AdminInfraccion;
  onCancel: () => void;
  onSuccess: (updated: AdminInfraccion) => void;
}

function InfraccionEditForm({
  infraccion,
  onCancel,
  onSuccess,
}: InfraccionEditFormProps) {
  const [form, setForm] = useState<EditFormState>(() => buildEditForm(infraccion));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const placaNorm = normalizePlaca(form.placa_vehiculo);
  const showPlacaError =
    form.placa_vehiculo.trim().length > 0 && !PLACA_REGEX.test(placaNorm);
  const isAnulacion = form.anular || form.estatus === 'anulada';
  const parsedEdad = parseEdadForm(form.edad_conductor);
  const showEdadRangeError =
    form.edad_conductor.trim() !== '' &&
    (parsedEdad == null ||
      parsedEdad < DRIVER_AGE_MIN ||
      parsedEdad > DRIVER_AGE_MAX);

  async function handleSave() {
    setError(null);
    setSuccess(null);

    if (!hasEditChanges(infraccion, form)) {
      setError('No hay cambios para guardar.');
      return;
    }

    if (showPlacaError) {
      setError('Formato inválido. Usa 6-7 caracteres sin I, O, Q, Ñ.');
      return;
    }

    if (form.motivo.trim().length < 3) {
      setError('El motivo debe tener al menos 3 caracteres.');
      return;
    }

    if (showEdadRangeError) {
      setError(
        `La edad debe estar entre ${DRIVER_AGE_MIN} y ${DRIVER_AGE_MAX} años, o dejarse vacía.`,
      );
      return;
    }

    if (isAnulacion) {
      if (form.motivo_anulacion.trim().length < 10) {
        setError('El motivo de anulación debe tener al menos 10 caracteres.');
        return;
      }
      if (!form.autorizacion_anulacion) {
        setError('Debes confirmar la autorización de anulación.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = buildUpdatePayloadFromForm(infraccion, form);
      const response = await adminService.actualizarInfraccion(
        infraccion.id,
        payload,
      );
      const updated = mergeUpdatedInfraccion(
        infraccion,
        response.data.infraccion,
        payload.edad_conductor,
      );
      setSuccess(response.message || 'Infracción actualizada correctamente.');
      onSuccess(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar los cambios.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h3 className="text-base font-semibold text-fg">Edición controlada</h3>
        <p className="text-sm text-fg-muted">
          Corrige datos menores o anula la infracción con autorización.
        </p>
      </div>

      <div className="space-y-4">
        <EditField label="Placa">
          <input
            type="text"
            value={form.placa_vehiculo}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                placa_vehiculo: e.target.value.toUpperCase(),
              }))
            }
            inputMode="text"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
          />
          {showPlacaError && (
            <p className="text-xs text-danger">
              Formato inválido. Usa 6-7 caracteres sin I, O, Q, Ñ.
            </p>
          )}
        </EditField>

        <EditField label="Motivo">
          <textarea
            value={form.motivo}
            onChange={(e) => setForm((prev) => ({ ...prev, motivo: e.target.value }))}
            rows={3}
            className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
          />
        </EditField>

        <EditField label="Edad del conductor">
          <input
            type="number"
            inputMode="numeric"
            min={DRIVER_AGE_MIN}
            max={DRIVER_AGE_MAX}
            placeholder="Ej. 32"
            value={form.edad_conductor}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, edad_conductor: e.target.value }))
            }
            className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          {showEdadRangeError && (
            <p className="text-xs text-danger">
              Ingresa una edad entre {DRIVER_AGE_MIN} y {DRIVER_AGE_MAX}, o deja el campo vacío.
            </p>
          )}
          <p className="text-xs text-fg-subtle">
            Deja vacío para marcar como no registrada.
          </p>
        </EditField>

        <EditField label="Estado">
          <select
            value={form.anular ? 'anulada' : form.estatus}
            disabled={form.anular}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, estatus: e.target.value }))
            }
            className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring disabled:opacity-60"
          >
            {EDIT_ESTADO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-elevated">
                {opt.label}
              </option>
            ))}
          </select>
        </EditField>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface-2/40 px-3 py-3">
          <input
            type="checkbox"
            checked={form.anular}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                anular: e.target.checked,
                estatus: e.target.checked ? 'anulada' : prev.estatus,
              }))
            }
            className="size-4 rounded border-line accent-accent"
          />
          <span className="flex items-center gap-2 text-sm font-medium text-fg">
            <Ban className="size-4 text-danger" strokeWidth={2} />
            Anular infracción
          </span>
        </label>

        {isAnulacion && (
          <div className="space-y-3 rounded-xl border border-danger/30 bg-danger/10 p-4">
            <EditField label="Motivo de anulación">
              <textarea
                value={form.motivo_anulacion}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    motivo_anulacion: e.target.value,
                  }))
                }
                rows={3}
                placeholder="Describe el motivo de la anulación…"
                className="w-full resize-none rounded-xl border border-danger/20 bg-surface/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-danger/40 focus:ring-2 focus:ring-danger/30"
              />
            </EditField>

            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={form.autorizacion_anulacion}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    autorizacion_anulacion: e.target.checked,
                  }))
                }
                className="mt-0.5 size-4 rounded border-line accent-accent"
              />
              <span className="flex items-start gap-2 text-sm text-fg">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
                Confirmo autorización de anulación
              </span>
            </label>
          </div>
        )}
      </div>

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
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-2 focus-visible:outline-none disabled:opacity-60"
        >
          <X className="size-4" strokeWidth={2} />
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Guardando…
            </>
          ) : (
            <>
              <Save className="size-4" strokeWidth={2} />
              Guardar cambios
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface EditFieldProps {
  label: string;
  children: ReactNode;
}

function EditField({ label, children }: EditFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

interface AuditoriaPanelProps {
  infraccionId: string;
  onBack: () => void;
}

function AuditoriaPanel({ infraccionId, onBack }: AuditoriaPanelProps) {
  const [items, setItems] = useState<AuditoriaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAuditoria = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await adminService.obtenerAuditoria(infraccionId);
      setItems(response.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la auditoría.');
    } finally {
      setLoading(false);
    }
  }, [infraccionId]);

  useEffect(() => {
    void loadAuditoria();
  }, [loadAuditoria]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-fg">Historial de cambios</h3>
          <p className="text-sm text-fg-muted">HU008 · Auditoría de modificaciones</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
        >
          Volver
        </button>
      </div>

      {loading && (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Loader2 className="size-4 animate-spin" />
          Cargando auditoría…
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

      {!loading && !error && items.length === 0 && (
        <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-6 text-center text-sm text-fg-muted">
          Sin cambios registrados.
        </p>
      )}

      {!loading && !error && items.length > 0 && (
        <ul className="space-y-4">
          {items.map((item) => (
            <AuditoriaEntry key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface AuditoriaEntryProps {
  item: AuditoriaItem;
}

function AuditoriaEntry({ item }: AuditoriaEntryProps) {
  const { cambios_json: cambios } = item;
  const campos = getCamposModificados(cambios);
  const adminLabel = item.administrador_placa || item.administrador_id.slice(0, 8);

  return (
    <li className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-fg">
            {formatFecha(item.created_at)}
          </p>
          <p className="text-xs text-fg-muted">
            Por: <span className="font-medium text-fg">{adminLabel}</span>
          </p>
        </div>
        {cambios.autorizacion_anulacion === true && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="size-3" strokeWidth={2} />
            Autorizado
          </span>
        )}
      </div>

      {cambios.motivo_anulacion && (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="font-semibold">Motivo de anulación:</span>{' '}
          {String(cambios.motivo_anulacion)}
        </p>
      )}

      {campos.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
            Campos modificados
          </p>
          <ul className="space-y-2">
            {campos.map((campo) => {
              const change = getFieldChange(cambios, campo);
              return (
                <li
                  key={campo}
                  className="rounded-lg border border-line/60 bg-surface/50 px-3 py-2 text-sm"
                >
                  <p className="font-medium text-fg">{formatCampoLabel(campo)}</p>
                  <p className="mt-1 text-xs text-fg-muted">
                    <span className="text-danger line-through">{change.antes}</span>
                    {' → '}
                    <span className="text-emerald-300">{change.despues}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-fg-subtle">Sin detalle de campos modificados.</p>
      )}
    </li>
  );
}

function FinanzasSection({ infraccionId }: { infraccionId: string }) {
  const navigate = useNavigate();

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
        Finanzas
      </h3>
      <button
        type="button"
        onClick={() =>
          navigate(`/admin/finanzas?infraccion_id=${encodeURIComponent(infraccionId)}`)
        }
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/20"
      >
        <Banknote className="size-4" strokeWidth={2} />
        Generar línea de captura
      </button>
    </div>
  );
}

interface DepositoSectionProps {
  infraccion: AdminInfraccion;
}

function DepositoSection({ infraccion }: DepositoSectionProps) {
  const { deposito } = infraccion;

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
        Depósito
      </h3>

      {deposito ? (
        <DepositoCard deposito={deposito} />
      ) : (
        <p className="rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-fg-muted">
          El vehículo no se encuentra registrado en depósito.
        </p>
      )}
    </div>
  );
}

interface DepositoCardProps {
  deposito: NonNullable<AdminInfraccion['deposito']>;
}

function DepositoCard({ deposito }: DepositoCardProps) {
  const isActivo = deposito.fecha_salida == null;

  return (
    <div
      className={`space-y-3 rounded-xl border px-4 py-3.5 ${
        isActivo
          ? 'border-indigo-500/30 bg-indigo-500/10'
          : 'border-line bg-surface-2/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={`flex items-center gap-2 text-sm font-semibold ${
            isActivo ? 'text-indigo-300' : 'text-fg'
          }`}
        >
          <Warehouse className="size-4 shrink-0" strokeWidth={2} />
          {isActivo ? 'Vehículo en depósito' : 'Historial de depósito'}
        </p>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
            isActivo
              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {isActivo ? 'Activo' : 'Egresado'}
        </span>
      </div>

      {!isActivo && (
        <p className="text-sm text-fg-muted">El vehículo ya salió del depósito.</p>
      )}

      <dl className="space-y-2.5 text-sm">
        <DepositoRow
          icon={<Hash className="size-4" strokeWidth={2} />}
          label="Folio de ingreso"
          value={deposito.folio_ingreso}
        />
        <DepositoRow
          icon={<Building2 className="size-4" strokeWidth={2} />}
          label="Corralón"
          value={deposito.corralon_nombre ?? 'Sin nombre'}
        />
        <DepositoRow
          icon={<Calendar className="size-4" strokeWidth={2} />}
          label="Fecha de ingreso"
          value={formatFecha(deposito.fecha_ingreso)}
        />
        <DepositoRow
          icon={<Calendar className="size-4" strokeWidth={2} />}
          label="Fecha de salida"
          value={
            deposito.fecha_salida
              ? formatFecha(deposito.fecha_salida)
              : 'Sin egreso registrado'
          }
        />
      </dl>
    </div>
  );
}

interface DepositoRowProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function DepositoRow({ icon, label, value }: DepositoRowProps) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-fg-subtle">{icon}</span>
      <div>
        <dt className="text-xs text-fg-subtle">{label}</dt>
        <dd className="font-medium text-fg">{value}</dd>
      </div>
    </div>
  );
}

interface DetailRowProps {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}

function DetailRow({ icon, label, children }: DetailRowProps) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2/60 text-fg-subtle ring-1 ring-inset ring-line">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
          {label}
        </dt>
        <dd className="mt-0.5 break-words">{children}</dd>
      </div>
    </div>
  );
}

interface EvidenceImageProps {
  infraccionId: string;
}

function EvidenceImage({ infraccionId }: EvidenceImageProps) {
  const [phase, setPhase] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await infraccionesService.getEvidenciaBlob(infraccionId);
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (active) setPhase('error');
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [infraccionId]);

  if (phase === 'error') {
    return <EvidencePlaceholder />;
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-2/60">
      {phase === 'loading' && (
        <div className="absolute inset-0 grid place-items-center">
          <Loader2 className="size-6 animate-spin text-fg-subtle" strokeWidth={2} />
        </div>
      )}
      {src && (
        <img
          src={src}
          alt="Evidencia fotográfica de la infracción"
          onLoad={() => setPhase('loaded')}
          onError={() => setPhase('error')}
          className={`size-full object-cover transition-opacity duration-300 ${
            phase === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}

function EvidencePlaceholder() {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2/40 text-center">
      <ImageOff className="size-8 text-fg-subtle" strokeWidth={1.5} />
      <p className="text-sm font-medium text-fg-muted">Sin evidencia fotográfica</p>
    </div>
  );
}

interface EstadoBadgeProps {
  estado: string;
}

function formatEstadoLabel(estado: string): string {
  return estado
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function EstadoBadge({ estado }: EstadoBadgeProps) {
  const styles: Record<string, string> = {
    registrada: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    esperando_grua: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
    en_traslado: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
    en_deposito: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
    pagada: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    anulada: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    pendiente: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    procesada: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  };
  const dotStyles: Record<string, string> = {
    registrada: 'bg-sky-400',
    esperando_grua: 'bg-orange-400',
    en_traslado: 'bg-violet-400',
    en_deposito: 'bg-indigo-400',
    pagada: 'bg-emerald-400',
    anulada: 'bg-rose-400',
    pendiente: 'bg-amber-400',
    procesada: 'bg-emerald-400',
  };

  const key = estado?.toLowerCase();
  const badgeClass =
    styles[key] ?? 'border-line-strong bg-surface-2 text-fg-muted';
  const dotClass = dotStyles[key] ?? 'bg-fg-subtle';
  const label = estado ? formatEstadoLabel(estado) : 'Desconocido';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${badgeClass}`}
    >
      <span className={`size-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" strokeWidth={2} />
      <p className="text-sm text-fg-muted">Cargando infracciones…</p>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
        <Inbox className="size-7 text-accent" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">Sin resultados</p>
        <p className="text-sm text-fg-muted">
          No hay infracciones que coincidan con los filtros aplicados.
        </p>
      </div>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-danger/10 ring-1 ring-inset ring-danger/30">
        <ShieldAlert className="size-7 text-danger" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">No se pudieron cargar los datos</p>
        <p className="flex items-center justify-center gap-1.5 text-sm text-fg-muted">
          <AlertCircle className="size-4 shrink-0 text-danger" />
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
      >
        <RefreshCw className="size-4" strokeWidth={2} />
        Reintentar
      </button>
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
}

function Header({ onLogout }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3.5 sm:px-6">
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
