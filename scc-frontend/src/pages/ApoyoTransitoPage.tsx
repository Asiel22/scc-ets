import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  MapPin,
  ExternalLink,
  HandHelping,
  ArrowLeft,
  LayoutDashboard,
  Inbox,
  Navigation,
  CircleCheck,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  medioAmbienteService,
  type AtenderSolicitudApoyoResponse,
  type SolicitudApoyo,
} from '@/services/medioAmbienteService';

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

function resolveAcceptDestino(
  response: AtenderSolicitudApoyoResponse,
): { lat: string; lng: string } | null {
  const rutaLat = response.ruta?.destino_latitud;
  const rutaLng = response.ruta?.destino_longitud;
  if (rutaLat && rutaLng) {
    return { lat: rutaLat, lng: rutaLng };
  }

  const solicitudLat = response.solicitud?.latitud;
  const solicitudLng = response.solicitud?.longitud;
  if (solicitudLat && solicitudLng) {
    return { lat: solicitudLat, lng: solicitudLng };
  }

  return null;
}

function resolveAcceptSuccessMessage(response: AtenderSolicitudApoyoResponse): string {
  return (
    response.message ??
    response.notificacion?.mensaje ??
    'Solicitud de apoyo aceptada. El oficial de medio ambiente fue notificado.'
  );
}

export default function ApoyoTransitoPage() {
  const navigate = useNavigate();
  const rol = authService.decodeToken()?.rol;
  const isAdmin = rol === 'admin_scc';

  const [pendientes, setPendientes] = useState<SolicitudApoyo[]>([]);
  const [enCamino, setEnCamino] = useState<SolicitudApoyo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [acceptResult, setAcceptResult] = useState<AtenderSolicitudApoyoResponse | null>(
    null,
  );

  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [completeSuccess, setCompleteSuccess] = useState<string | null>(null);

  const fetchSolicitudes = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [pendientesData, enCaminoData] = await Promise.all([
        medioAmbienteService.listarSolicitudesApoyo({
          estatus: 'pendiente',
          limit: 50,
        }),
        medioAmbienteService.listarSolicitudesApoyo({
          estatus: 'en_camino',
          limit: 50,
        }),
      ]);
      setPendientes(pendientesData.items);
      setEnCamino(enCaminoData.items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar las solicitudes.',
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

  async function handleAccept(id: string) {
    setAcceptingId(id);
    setAcceptError(null);
    setAcceptResult(null);
    setCompleteSuccess(null);

    try {
      const response = await medioAmbienteService.atenderSolicitudApoyo(id);
      setAcceptResult(response);
      await fetchSolicitudes(true);
    } catch (err) {
      setAcceptError(
        err instanceof Error ? err.message : 'No se pudo aceptar la solicitud.',
      );
    } finally {
      setAcceptingId(null);
    }
  }

  async function handleComplete(id: string) {
    setCompletingId(id);
    setCompleteError(null);
    setCompleteSuccess(null);
    setAcceptResult(null);

    try {
      await medioAmbienteService.actualizarEstatusSolicitudApoyo(id, 'completada');
      setCompleteSuccess('Apoyo completado correctamente.');
      await fetchSolicitudes(true);
    } catch (err) {
      setCompleteError(
        err instanceof Error ? err.message : 'No se pudo completar el apoyo.',
      );
    } finally {
      setCompletingId(null);
    }
  }

  const acceptSuccessMessage = acceptResult
    ? resolveAcceptSuccessMessage(acceptResult)
    : null;
  const acceptDestino = acceptResult ? resolveAcceptDestino(acceptResult) : null;

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
              >
                <LayoutDashboard className="size-4" strokeWidth={2} />
                <span className="hidden sm:inline">Admin</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
              >
                <ArrowLeft className="size-4" strokeWidth={2} />
                <span className="hidden sm:inline">Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-none active:scale-[0.98]"
            >
              <LogOut className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              HU005 · Apoyo a Medio Ambiente
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Solicitudes de apoyo
            </h1>
            <p className="text-sm text-fg-muted">
              Acepta solicitudes pendientes y completa apoyos en camino.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchSolicitudes(true)}
            disabled={loading || refreshing}
            className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg disabled:opacity-60"
          >
            <RefreshCw
              className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            Actualizar
          </button>
        </div>

        {acceptResult && acceptSuccessMessage && (
          <div
            role="status"
            className="mb-5 space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
          >
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-4 shrink-0" />
              {acceptSuccessMessage}
            </p>
            {acceptResult.notificacion?.mensaje &&
              acceptResult.notificacion.mensaje !== acceptSuccessMessage && (
                <p>{acceptResult.notificacion.mensaje}</p>
              )}
            {acceptDestino && (
              <>
                <p>
                  Destino: {acceptDestino.lat}, {acceptDestino.lng}
                </p>
                <a
                  href={buildMapsUrl(acceptDestino.lat, acceptDestino.lng)}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
                >
                  <MapPin className="size-3.5" strokeWidth={2} />
                  Abrir ruta en Google Maps
                  <ExternalLink className="size-3" strokeWidth={2} />
                </a>
              </>
            )}
          </div>
        )}

        {completeSuccess && (
          <p
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            {completeSuccess}
          </p>
        )}

        {acceptError && (
          <p
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="size-4 shrink-0" />
            {acceptError}
          </p>
        )}

        {completeError && (
          <p
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="size-4 shrink-0" />
            {completeError}
          </p>
        )}

        {loading ? (
          <LoadingPanel />
        ) : error ? (
          <ErrorPanel message={error} onRetry={() => void fetchSolicitudes()} />
        ) : (
          <div className="space-y-8">
            <section className="space-y-4">
              <SectionHeading
                icon={<Inbox className="size-4" strokeWidth={2} />}
                title="Solicitudes pendientes"
                count={pendientes.length}
              />

              {pendientes.length === 0 ? (
                <EmptyPanel
                  title="No hay solicitudes pendientes"
                  description="Cuando medio ambiente solicite apoyo, aparecerá aquí."
                />
              ) : (
                <ul className="space-y-4">
                  {pendientes.map((item) => (
                    <SolicitudCard
                      key={item.id}
                      item={item}
                      badgeLabel="Pendiente"
                      badgeClass="border-amber-500/30 bg-amber-500/10 text-amber-300"
                      action={
                        <button
                          type="button"
                          onClick={() => void handleAccept(item.id)}
                          disabled={acceptingId === item.id || completingId !== null}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {acceptingId === item.id ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              Aceptando…
                            </>
                          ) : (
                            <>
                              <HandHelping className="size-4" strokeWidth={2} />
                              Aceptar apoyo
                            </>
                          )}
                        </button>
                      }
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-4 border-t border-line pt-8">
              <SectionHeading
                icon={<Navigation className="size-4" strokeWidth={2} />}
                title="En camino"
                count={enCamino.length}
              />

              {enCamino.length === 0 ? (
                <EmptyPanel
                  title="No tienes apoyos en camino."
                  description="Las solicitudes que aceptes aparecerán aquí hasta completarlas."
                />
              ) : (
                <ul className="space-y-4">
                  {enCamino.map((item) => (
                    <SolicitudCard
                      key={item.id}
                      item={item}
                      badgeLabel="En camino"
                      badgeClass="border-sky-500/30 bg-sky-500/10 text-sky-300"
                      action={
                        <button
                          type="button"
                          onClick={() => void handleComplete(item.id)}
                          disabled={completingId === item.id || acceptingId !== null}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300 transition-all hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {completingId === item.id ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              Completando…
                            </>
                          ) : (
                            <>
                              <CircleCheck className="size-4" strokeWidth={2} />
                              Marcar apoyo completado
                            </>
                          )}
                        </button>
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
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

function SolicitudCard({
  item,
  badgeLabel,
  badgeClass,
  action,
}: {
  item: SolicitudApoyo;
  badgeLabel: string;
  badgeClass: string;
  action: ReactNode;
}) {
  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-wider text-fg-muted">
            #{toFolio(item.id)}
          </p>
          <p className="mt-1 text-base font-semibold text-fg">
            {item.oficial_solicitante_placa || 'Oficial AMB'}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass}`}
        >
          {badgeLabel}
        </span>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm text-fg-muted">
        <div>Fecha: {formatFecha(item.created_at)}</div>
        <div>
          Coordenadas: {item.latitud}, {item.longitud}
        </div>
      </dl>

      <a
        href={buildMapsUrl(item.latitud, item.longitud)}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
      >
        <MapPin className="size-3.5" strokeWidth={2} />
        Abrir en Google Maps
        <ExternalLink className="size-3" strokeWidth={2} />
      </a>

      {action}
    </li>
  );
}

function LoadingPanel() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" />
      <p className="text-sm text-fg-muted">Cargando solicitudes…</p>
    </div>
  );
}

function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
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

function EmptyPanel({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <Inbox className="size-8 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-base font-semibold text-fg">{title}</p>
      <p className="text-sm text-fg-muted">{description}</p>
    </div>
  );
}
