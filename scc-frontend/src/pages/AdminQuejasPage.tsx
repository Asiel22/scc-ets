import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Inbox,
  LayoutDashboard,
  Search,
  RotateCcw,
  ArrowRight,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  quejasService,
  type ActualizarEstatusQuejaPayload,
  type Queja,
  type QuejaEstatus,
  type QuejaTipo,
  type ListarQuejasParams,
} from '@/services/quejasService';

const LIMIT_OPTIONS = [10, 25, 50] as const;
const DEFAULT_LIMIT = 10;
const MIN_RESPUESTA_LENGTH = 20;

const ESTATUS_OPTIONS = [
  { value: '', label: 'Todas' },
  { value: 'recibida', label: 'Recibida' },
  { value: 'en_revision', label: 'En revisión' },
  { value: 'resuelta', label: 'Resuelta' },
] as const;

interface DraftFilters {
  estatus: string;
  limit: number;
}

const EMPTY_FILTERS: DraftFilters = {
  estatus: '',
  limit: DEFAULT_LIMIT,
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

function tipoLabel(tipo: QuejaTipo): string {
  return tipo === 'infraccion' ? 'Infracción' : 'General';
}

function estatusLabel(estatus: QuejaEstatus): string {
  switch (estatus) {
    case 'recibida':
      return 'Recibida';
    case 'en_revision':
      return 'En revisión';
    case 'resuelta':
      return 'Resuelta';
    default:
      return String(estatus).replace(/_/g, ' ');
  }
}

function estatusBadgeClass(estatus: QuejaEstatus): string {
  switch (estatus) {
    case 'en_revision':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
    case 'resuelta':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    default:
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  }
}

export default function AdminQuejasPage() {
  const navigate = useNavigate();
  const [quejas, setQuejas] = useState<Queja[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [draftFilters, setDraftFilters] = useState<DraftFilters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<DraftFilters>(EMPTY_FILTERS);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [respuestaAdmin, setRespuestaAdmin] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);

  const fetchQuejas = useCallback(
    async (filters: DraftFilters, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const params: ListarQuejasParams = {
        limit: filters.limit,
      };
      if (filters.estatus.trim()) {
        params.estatus = filters.estatus.trim();
      }

      try {
        const data = await quejasService.listarQuejas(params);
        setQuejas(data.items);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudieron cargar las quejas.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchQuejas(appliedFilters);
  }, [appliedFilters, fetchQuejas]);

  function handleLogout() {
    authService.logout();
  }

  function handleSearch() {
    setSuccess(null);
    setAppliedFilters({ ...draftFilters });
  }

  function handleClearFilters() {
    setSuccess(null);
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  }

  async function handleUpdateStatus(id: string, payload: ActualizarEstatusQuejaPayload) {
    setUpdatingId(id);
    setError(null);
    setSuccess(null);
    setResolveError(null);

    try {
      await quejasService.actualizarEstatusQueja(id, payload);
      setSuccess(
        payload.estatus === 'en_revision'
          ? 'Queja marcada en revisión.'
          : 'Queja resuelta correctamente.',
      );
      setResolvingId(null);
      setRespuestaAdmin('');
      await fetchQuejas(appliedFilters, true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo actualizar la queja.';
      if (payload.estatus === 'resuelta') {
        setResolveError(message);
      } else {
        setError(message);
      }
    } finally {
      setUpdatingId(null);
    }
  }

  function handleStartResolve(id: string) {
    setResolvingId(id);
    setRespuestaAdmin('');
    setResolveError(null);
    setSuccess(null);
  }

  function handleCancelResolve() {
    setResolvingId(null);
    setRespuestaAdmin('');
    setResolveError(null);
  }

  function handleConfirmResolve(id: string) {
    const trimmed = respuestaAdmin.trim();
    if (trimmed.length < MIN_RESPUESTA_LENGTH) {
      setResolveError(
        `La respuesta al ciudadano debe tener al menos ${MIN_RESPUESTA_LENGTH} caracteres.`,
      );
      return;
    }

    void handleUpdateStatus(id, {
      estatus: 'resuelta',
      respuesta_admin: trimmed,
    });
  }

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-5 py-3.5 sm:px-6">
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
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
            >
              <LogOut className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              HU019 · Administración
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Gestión de quejas
            </h1>
            <p className="text-sm text-fg-muted">
              Revisa quejas ciudadanas y actualiza su estatus.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchQuejas(appliedFilters, true)}
            disabled={loading || refreshing}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted hover:bg-accent-soft hover:text-fg disabled:opacity-60"
          >
            <RefreshCw
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            Actualizar
          </button>
        </div>

        <section className="mb-5 rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Search className="size-4 text-accent" strokeWidth={2} />
            <h2 className="text-sm font-semibold text-fg">Filtros</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-fg-muted">Estatus</span>
              <select
                value={draftFilters.estatus}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, estatus: e.target.value }))
                }
                className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
              >
                {ESTATUS_OPTIONS.map((option) => (
                  <option key={option.value || 'all'} value={option.value} className="bg-elevated">
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-fg-muted">Límite</span>
              <select
                value={draftFilters.limit}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    limit: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
              >
                {LIMIT_OPTIONS.map((value) => (
                  <option key={value} value={value} className="bg-elevated">
                    {value} registros
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSearch}
              className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              <Search className="size-4" strokeWidth={2} />
              Buscar
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
            >
              <RotateCcw className="size-4" strokeWidth={2} />
              Limpiar
            </button>
          </div>
        </section>

        {success && (
          <p
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            {success}
          </p>
        )}

        {error && !loading && (
          <p
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </p>
        )}

        {loading ? (
          <LoadingPanel />
        ) : error && quejas.length === 0 ? (
          <ErrorPanel message={error} onRetry={() => void fetchQuejas(appliedFilters)} />
        ) : quejas.length === 0 ? (
          <EmptyPanel />
        ) : (
          <ul className="space-y-4">
            {quejas.map((queja) => (
              <QuejaAdminCard
                key={queja.id}
                queja={queja}
                updating={updatingId === queja.id}
                resolving={resolvingId === queja.id}
                respuestaAdmin={resolvingId === queja.id ? respuestaAdmin : ''}
                resolveError={resolvingId === queja.id ? resolveError : null}
                onRespuestaChange={setRespuestaAdmin}
                onMarkReview={() =>
                  void handleUpdateStatus(queja.id, { estatus: 'en_revision' })
                }
                onStartResolve={() => handleStartResolve(queja.id)}
                onCancelResolve={handleCancelResolve}
                onConfirmResolve={() => handleConfirmResolve(queja.id)}
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

interface QuejaAdminCardProps {
  queja: Queja;
  updating: boolean;
  resolving: boolean;
  respuestaAdmin: string;
  resolveError: string | null;
  onRespuestaChange: (value: string) => void;
  onMarkReview: () => void;
  onStartResolve: () => void;
  onCancelResolve: () => void;
  onConfirmResolve: () => void;
}

function QuejaAdminCard({
  queja,
  updating,
  resolving,
  respuestaAdmin,
  resolveError,
  onRespuestaChange,
  onMarkReview,
  onStartResolve,
  onCancelResolve,
  onConfirmResolve,
}: QuejaAdminCardProps) {
  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs tracking-wider text-fg-muted">
              #{toFolio(queja.id)}
            </span>
            <span className="rounded-full border border-line bg-surface-2/60 px-2 py-0.5 text-[10px] font-medium text-fg-muted">
              {tipoLabel(queja.tipo)}
            </span>
            {queja.folio_infraccion && (
              <span className="font-mono text-xs text-fg-subtle">
                INF {queja.folio_infraccion}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-fg">
            {queja.placa_vehiculo?.trim() || 'Placa no indicada'}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(queja.estatus)}`}
        >
          {estatusLabel(queja.estatus)}
        </span>
      </div>

      <p className="mt-3 text-sm text-fg-muted">{queja.motivo_queja}</p>

      {queja.respuesta_admin?.trim() && (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
          <p className="text-xs font-semibold text-emerald-300">Respuesta al ciudadano</p>
          <p className="mt-1 text-sm text-fg">{queja.respuesta_admin}</p>
        </div>
      )}

      <dl className="mt-3 grid gap-1.5 text-xs text-fg-muted sm:grid-cols-2">
        <div>Creada: {formatFecha(queja.created_at)}</div>
        <div>Actualizada: {formatFecha(queja.updated_at)}</div>
      </dl>

      <div className="mt-4 space-y-3">
        {queja.estatus === 'recibida' && (
          <button
            type="button"
            onClick={onMarkReview}
            disabled={updating}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm font-semibold text-sky-300 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {updating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Actualizando…
              </>
            ) : (
              <>
                <ArrowRight className="size-4" strokeWidth={2} />
                Marcar en revisión
              </>
            )}
          </button>
        )}

        {queja.estatus === 'en_revision' && !resolving && (
          <button
            type="button"
            onClick={onStartResolve}
            disabled={updating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircle2 className="size-4" strokeWidth={2} />
            Resolver
          </button>
        )}

        {queja.estatus === 'en_revision' && resolving && (
          <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-fg">Respuesta al ciudadano</p>
              <button
                type="button"
                onClick={onCancelResolve}
                aria-label="Cancelar resolución"
                className="grid size-8 place-items-center rounded-lg border border-line text-fg-muted hover:text-fg"
              >
                <X className="size-4" strokeWidth={2} />
              </button>
            </div>
            <textarea
              value={respuestaAdmin}
              onChange={(e) => onRespuestaChange(e.target.value)}
              rows={4}
              placeholder="Explica brevemente la resolución de la queja…"
              className="w-full resize-none rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring"
            />
            <p className="text-xs text-fg-subtle">
              Mínimo {MIN_RESPUESTA_LENGTH} caracteres ({respuestaAdmin.trim().length}/
              {MIN_RESPUESTA_LENGTH})
            </p>
            {resolveError && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
              >
                <AlertCircle className="size-4 shrink-0" />
                {resolveError}
              </p>
            )}
            <button
              type="button"
              onClick={onConfirmResolve}
              disabled={updating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Resolviendo…
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" strokeWidth={2} />
                  Confirmar resolución
                </>
              )}
            </button>
          </div>
        )}

        {queja.estatus === 'resuelta' && (
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-sm font-medium text-emerald-300">
            Resuelta
          </p>
        )}
      </div>
    </li>
  );
}

function LoadingPanel() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" />
      <p className="text-sm text-fg-muted">Cargando quejas…</p>
    </div>
  );
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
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

function EmptyPanel() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Inbox className="size-8 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-base font-semibold text-fg">No hay quejas registradas</p>
      <p className="text-sm text-fg-muted">
        Las quejas ciudadanas aparecerán aquí cuando se registren.
      </p>
    </div>
  );
}
