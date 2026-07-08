import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  MapPin,
  ExternalLink,
  Navigation,
  Send,
  Inbox,
  Leaf,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  medioAmbienteService,
  type SolicitudApoyo,
  type SolicitudApoyoEstatus,
} from '@/services/medioAmbienteService';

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

function buildMapsUrl(lat: string, lng: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function formatEstatus(estatus: string): string {
  return estatus.replace(/_/g, ' ');
}

const POLL_INTERVAL_MS = 20_000;
const DEFAULT_CREATE_SUCCESS =
  'Tu solicitud de apoyo fue enviada y está en espera de asignación.';
const EN_CAMINO_MESSAGE =
  'Un oficial de tránsito aceptó tu solicitud y está en camino.';
const COMPLETADA_MESSAGE = 'El apoyo fue completado.';

function estatusLabel(estatus: SolicitudApoyo['estatus']): string {
  switch (estatus) {
    case 'pendiente':
      return 'Pendiente';
    case 'en_camino':
      return 'En camino';
    case 'completada':
      return 'Completada';
    default:
      return formatEstatus(estatus);
  }
}

function estatusBadgeClass(estatus: SolicitudApoyoEstatus): string {
  switch (estatus) {
    case 'en_camino':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
    case 'completada':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    default:
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  }
}

export default function MedioAmbienteDashboardPage() {
  const [latitud, setLatitud] = useState('');
  const [longitud, setLongitud] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  const [solicitudes, setSolicitudes] = useState<SolicitudApoyo[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listRefreshing, setListRefreshing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const fetchSolicitudes = useCallback(async (options?: { refresh?: boolean; silent?: boolean }) => {
    const isRefresh = options?.refresh ?? false;
    const silent = options?.silent ?? false;

    if (isRefresh) setListRefreshing(true);
    else if (!silent) setListLoading(true);
    if (!silent) setListError(null);

    try {
      const data = await medioAmbienteService.listarSolicitudesApoyo({
        limit: 50,
      });
      setSolicitudes(data.items);
    } catch (err) {
      if (!silent) {
        setListError(
          err instanceof Error ? err.message : 'No se pudieron cargar las solicitudes.',
        );
      }
    } finally {
      if (!silent) setListLoading(false);
      setListRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSolicitudes();
  }, [fetchSolicitudes]);

  useEffect(() => {
    const interval = setInterval(() => {
      void fetchSolicitudes({ refresh: true, silent: true });
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [fetchSolicitudes]);

  function handleLogout() {
    authService.logout();
  }

  async function handleUseLocation() {
    setGeoLoading(true);
    setCreateError(null);
    try {
      const position = await getCurrentPosition();
      setLatitud(position.coords.latitude.toFixed(6));
      setLongitud(position.coords.longitude.toFixed(6));
    } catch (err) {
      setCreateError(
        err instanceof GeolocationPositionError
          ? 'No pudimos obtener tu ubicación. Activa el GPS y concede permisos.'
          : err instanceof Error
            ? err.message
            : 'No se pudo obtener la ubicación.',
      );
    } finally {
      setGeoLoading(false);
    }
  }

  async function handleCreateRequest() {
    setCreateError(null);
    setCreateSuccess(null);

    const lat = Number(latitud);
    const lng = Number(longitud);

    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      setCreateError('Ingresa una latitud válida entre -90 y 90.');
      return;
    }
    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      setCreateError('Ingresa una longitud válida entre -180 y 180.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await medioAmbienteService.crearSolicitudApoyo({
        latitud: lat,
        longitud: lng,
      });
      setCreateSuccess(response.message || DEFAULT_CREATE_SUCCESS);
      setLatitud('');
      setLongitud('');
      await fetchSolicitudes({ refresh: true });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'No se pudo crear la solicitud.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const hasEnCamino = solicitudes.some((item) => item.estatus === 'en_camino');

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Logo />
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-none active:scale-[0.98]"
          >
            <LogOut className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU021 · Solicitud de apoyo
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Panel de Medio Ambiente
          </h1>
          <p className="text-sm text-fg-muted">
            Solicita apoyo de tránsito y consulta el seguimiento.
          </p>
        </div>

        <section className="mb-6 space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/40 backdrop-blur-xl sm:p-6">
          <div className="flex items-center gap-2">
            <Leaf className="size-5 text-accent" strokeWidth={2} />
            <h2 className="text-sm font-semibold text-fg">Crear solicitud</h2>
          </div>

          <button
            type="button"
            onClick={() => void handleUseLocation()}
            disabled={geoLoading || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/20 disabled:opacity-60"
          >
            {geoLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Obteniendo ubicación…
              </>
            ) : (
              <>
                <Navigation className="size-4" strokeWidth={2} />
                Usar mi ubicación
              </>
            )}
          </button>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Latitud">
              <input
                type="number"
                step="any"
                value={latitud}
                onChange={(e) => setLatitud(e.target.value)}
                placeholder="19.4326"
                className={inputClass}
              />
            </Field>
            <Field label="Longitud">
              <input
                type="number"
                step="any"
                value={longitud}
                onChange={(e) => setLongitud(e.target.value)}
                placeholder="-99.1332"
                className={inputClass}
              />
            </Field>
          </div>

          {createSuccess && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
            >
              <CheckCircle2 className="size-4 shrink-0" />
              {createSuccess}
            </p>
          )}

          {createError && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              <AlertCircle className="size-4 shrink-0" />
              {createError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleCreateRequest()}
            disabled={submitting || geoLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Enviando…
              </>
            ) : (
              <>
                <Send className="size-4" strokeWidth={2} />
                Solicitar apoyo
              </>
            )}
          </button>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-fg">Mis solicitudes</h2>
            <button
              type="button"
              onClick={() => void fetchSolicitudes({ refresh: true })}
              disabled={listLoading || listRefreshing}
              className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg disabled:opacity-60"
            >
              <RefreshCw
                className={`size-3.5 ${listRefreshing ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
              Actualizar
            </button>
          </div>

          {hasEnCamino && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-300"
            >
              <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} />
              {EN_CAMINO_MESSAGE}
            </p>
          )}

          {listLoading ? (
            <LoadingPanel message="Cargando solicitudes…" />
          ) : listError ? (
            <ErrorPanel message={listError} onRetry={() => void fetchSolicitudes()} />
          ) : solicitudes.length === 0 ? (
            <EmptyPanel message="Aún no has creado solicitudes de apoyo." />
          ) : (
            <ul className="space-y-3">
              {solicitudes.map((item) => (
                <SolicitudCard key={item.id} solicitud={item} />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

interface FieldProps {
  label: string;
  children: ReactNode;
}

function Field({ label, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

interface SolicitudCardProps {
  solicitud: SolicitudApoyo;
}

function SolicitudCard({ solicitud }: SolicitudCardProps) {
  const mapsUrl = buildMapsUrl(solicitud.latitud, solicitud.longitud);

  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-lg shadow-black/20 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-wider text-fg-muted">
            #{toFolio(solicitud.id)}
          </p>
          <p className="mt-1 text-sm text-fg">{estatusLabel(solicitud.estatus)}</p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(solicitud.estatus)}`}
        >
          {estatusLabel(solicitud.estatus)}
        </span>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm text-fg-muted">
        <div>Fecha: {formatFecha(solicitud.created_at)}</div>
        <div>
          Coordenadas: {solicitud.latitud}, {solicitud.longitud}
        </div>
        {solicitud.oficial_asignado_placa && (
          <div>
            Oficial asignado:{' '}
            <span className="font-semibold text-fg">
              {solicitud.oficial_asignado_placa}
            </span>
          </div>
        )}
      </dl>

      {solicitud.estatus === 'en_camino' && (
        <p className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-300">
          {EN_CAMINO_MESSAGE}
        </p>
      )}

      {solicitud.estatus === 'completada' && (
        <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {COMPLETADA_MESSAGE}
        </p>
      )}

      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
      >
        <MapPin className="size-3.5" strokeWidth={2} />
        Abrir en Google Maps
        <ExternalLink className="size-3" strokeWidth={2} />
      </a>
    </li>
  );
}

function LoadingPanel({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-sm text-fg-muted">
      <Loader2 className="size-5 animate-spin text-accent" />
      {message}
    </div>
  );
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <AlertCircle className="size-6 text-danger" />
      <p className="text-sm text-fg-muted">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-xl border border-line bg-surface-2/60 px-4 py-2 text-sm font-semibold text-fg hover:bg-accent-soft"
      >
        Reintentar
      </button>
    </div>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <Inbox className="size-7 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}
