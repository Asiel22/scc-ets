import { useState, useEffect, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
  Search,
  LogIn,
  Car,
  CreditCard,
  MessageSquareWarning,
  X,
  ExternalLink,
  Banknote,
  Bell,
  CheckCheck,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PagoDemoConfirmModal } from '@/components/PagoDemoConfirmModal';
import {
  ciudadanoService,
  normalizePlaca,
  type CiudadanoConsultaPlacaResponse,
  type CiudadanoInfraccion,
  type CiudadanoPagoResumen,
  type CrearQuejaCiudadanaResponse,
  type NotificacionCiudadana,
} from '@/services/ciudadanoService';
import type { LineaCapturaEstatus } from '@/services/finanzasService';

const LAST_COMPLAINT_KEY = 'scc_last_complaint_id';
const MIN_MOTIVO_LENGTH = 20;
const DEFAULT_MONTO = 1500;
const DEFAULT_DIAS = 10;

type PagoCardState = 'sin_linea' | 'pendiente' | 'pagada' | 'vencida' | 'cancelada';

function getPagoCardState(pago: CiudadanoPagoResumen | null): PagoCardState {
  if (!pago?.linea_captura) return 'sin_linea';
  if (pago.estatus === 'pagada') return 'pagada';
  if (pago.estatus === 'vencida') return 'vencida';
  if (pago.estatus === 'cancelada') return 'cancelada';
  return 'pendiente';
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

function formatMontoMXN(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(value);
}

function toQuejaFolio(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function estatusInfraccionLabel(estatus: string): string {
  return estatus.replace(/_/g, ' ');
}

function pagoEstatusLabel(estatus: LineaCapturaEstatus | null): string {
  switch (estatus) {
    case 'pagada':
      return 'Pagada';
    case 'vencida':
      return 'Vencida';
    case 'cancelada':
      return 'Cancelada';
    case 'pendiente':
      return 'Pendiente';
    default:
      return 'Sin línea';
  }
}

function pagoBadgeClass(estatus: LineaCapturaEstatus | null): string {
  switch (estatus) {
    case 'pagada':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    case 'vencida':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
    case 'cancelada':
      return 'border-line bg-surface-2/60 text-fg-muted';
    case 'pendiente':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
    default:
      return 'border-line bg-surface-2/60 text-fg-muted';
  }
}

export default function CiudadanoPortalPage() {
  const [placaInput, setPlacaInput] = useState('');
  const [placaActiva, setPlacaActiva] = useState<string | null>(null);
  const [consultando, setConsultando] = useState(false);
  const [consultaError, setConsultaError] = useState<string | null>(null);
  const [consulta, setConsulta] = useState<CiudadanoConsultaPlacaResponse | null>(null);

  const [motivoGeneral, setMotivoGeneral] = useState('');
  const [enviandoGeneral, setEnviandoGeneral] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [generalSuccess, setGeneralSuccess] = useState<CrearQuejaCiudadanaResponse | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const [panelNotificaciones, setPanelNotificaciones] = useState(false);
  const [notificaciones, setNotificaciones] = useState<NotificacionCiudadana[]>([]);
  const [cargandoNotificaciones, setCargandoNotificaciones] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [marcandoVistas, setMarcandoVistas] = useState(false);

  const totalNoVistas = consulta?.notificaciones?.total_no_vistas ?? 0;

  async function cargarPlaca(placa: string) {
    const data = await ciudadanoService.consultarInfraccionesPorPlaca(placa);
    setConsulta(data);
    setPlacaActiva(data.placa);
    if ((data.notificaciones?.total_no_vistas ?? 0) === 0) {
      setPanelNotificaciones(false);
      setNotificaciones([]);
    }
  }

  async function cargarNotificaciones(placa: string) {
    setCargandoNotificaciones(true);
    setNotifError(null);
    try {
      const data = await ciudadanoService.listarNotificacionesPorPlaca(placa, {
        solo_no_vistas: true,
        limit: 50,
      });
      setNotificaciones(data.items);
    } catch (err) {
      setNotifError(
        err instanceof Error ? err.message : 'No se pudieron cargar las notificaciones.',
      );
    } finally {
      setCargandoNotificaciones(false);
    }
  }

  async function handleVerNotificaciones() {
    if (!placaActiva) return;
    setPanelNotificaciones(true);
    await cargarNotificaciones(placaActiva);
  }

  async function handleMarcarTodasVistas() {
    if (!placaActiva) return;
    setMarcandoVistas(true);
    setNotifError(null);
    try {
      await ciudadanoService.marcarNotificacionesVistas(placaActiva);
      setCopyFeedback('Notificaciones marcadas como vistas.');
      setPanelNotificaciones(false);
      setNotificaciones([]);
      setTimeout(() => setCopyFeedback(null), 3000);
      await cargarPlaca(placaActiva);
    } catch (err) {
      setNotifError(
        err instanceof Error ? err.message : 'No se pudieron marcar las notificaciones.',
      );
    } finally {
      setMarcandoVistas(false);
    }
  }

  async function handleConsultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConsultaError(null);
    setConsulta(null);
    setGeneralError(null);
    setGeneralSuccess(null);
    setPanelNotificaciones(false);
    setNotificaciones([]);
    setNotifError(null);

    const placa = normalizePlaca(placaInput);
    if (!placa) {
      setConsultaError('Ingresa la placa de tu vehículo.');
      return;
    }

    setConsultando(true);
    try {
      await cargarPlaca(placa);
    } catch (err) {
      setConsultaError(
        err instanceof Error ? err.message : 'No se pudieron consultar las infracciones.',
      );
    } finally {
      setConsultando(false);
    }
  }

  async function handleQuejaGeneral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!placaActiva) return;

    setGeneralError(null);
    setGeneralSuccess(null);

    const motivo = motivoGeneral.trim();
    if (motivo.length < MIN_MOTIVO_LENGTH) {
      setGeneralError(`Describe tu queja con al menos ${MIN_MOTIVO_LENGTH} caracteres.`);
      return;
    }

    setEnviandoGeneral(true);
    try {
      const queja = await ciudadanoService.crearQuejaPorPlaca(placaActiva, {
        tipo: 'general',
        motivo_queja: motivo,
      });
      setGeneralSuccess(queja);
      setMotivoGeneral('');
      localStorage.setItem(LAST_COMPLAINT_KEY, queja.id);
    } catch (err) {
      setGeneralError(
        err instanceof Error ? err.message : 'No se pudo registrar la queja.',
      );
    } finally {
      setEnviandoGeneral(false);
    }
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(`${label} copiado al portapapeles.`);
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback(`No se pudo copiar ${label.toLowerCase()}.`);
    }
  }

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Logo />
          <Link
            to="/"
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg"
          >
            <LogIn className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Iniciar sesión</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            Pagos, infracciones y quejas
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Portal ciudadano
          </h1>
          <p className="text-sm text-fg-muted">
            Consulta tus infracciones por placa, genera líneas de captura y da seguimiento a
            quejas.
          </p>
        </div>

        <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent">
              1
            </span>
            <h2 className="text-sm font-semibold text-fg">Consulta por placa</h2>
          </div>

          <form onSubmit={(event) => void handleConsultar(event)} className="space-y-4">
            <FormField label="Placa del vehículo">
              <input
                type="text"
                value={placaInput}
                onChange={(e) => setPlacaInput(normalizePlaca(e.target.value))}
                placeholder="Ej. ABC123"
                className={inputClass}
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
              />
            </FormField>

            {consultaError && (
              <AlertMessage message={consultaError} />
            )}

            <button
              type="submit"
              disabled={consultando}
              className={primaryButtonClass}
            >
              {consultando ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Consultando…
                </>
              ) : (
                <>
                  <Search className="size-4" strokeWidth={2} />
                  Consultar
                </>
              )}
            </button>
          </form>
        </section>

        {copyFeedback && (
          <p className="mt-4 text-center text-sm text-emerald-300">{copyFeedback}</p>
        )}

        {consulta && placaActiva && (
          <div className="mt-6 space-y-6">
            {totalNoVistas > 0 ? (
              <section className="space-y-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 shadow-lg shadow-sky-500/10 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                    <Bell className="size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">
                      Tienes {totalNoVistas} infracción
                      {totalNoVistas === 1 ? '' : 'es'} nueva
                      {totalNoVistas === 1 ? '' : 's'} asociada
                      {totalNoVistas === 1 ? '' : 's'} a tu placa.
                    </p>
                    <p className="mt-1 text-xs text-fg-muted">
                      Revisa el aviso y consulta el detalle de tus infracciones.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVerNotificaciones()}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-500/20 transition-colors hover:bg-sky-400"
                  >
                    <Bell className="size-4" strokeWidth={2} />
                    Ver notificaciones
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMarcarTodasVistas()}
                    disabled={marcandoVistas}
                    className="inline-flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm font-medium text-sky-200 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {marcandoVistas ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Marcando…
                      </>
                    ) : (
                      <>
                        <CheckCheck className="size-4" strokeWidth={2} />
                        Marcar todas como vistas
                      </>
                    )}
                  </button>
                </div>
              </section>
            ) : (
              <p className="text-center text-xs text-fg-subtle">
                No tienes notificaciones nuevas.
              </p>
            )}

            {panelNotificaciones && (
              <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-fg">Notificaciones</h2>
                  <button
                    type="button"
                    onClick={() => setPanelNotificaciones(false)}
                    className="rounded-lg p-1 text-fg-muted hover:bg-surface-2 hover:text-fg"
                    aria-label="Cerrar notificaciones"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {notifError && <AlertMessage message={notifError} />}

                {cargandoNotificaciones ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-fg-muted">
                    <Loader2 className="size-4 animate-spin" />
                    Cargando notificaciones…
                  </div>
                ) : notificaciones.length === 0 ? (
                  <EmptyPanel message="No hay notificaciones pendientes." />
                ) : (
                  <div className="space-y-3">
                    {notificaciones.map((notif) => (
                      <NotificacionCard key={notif.id} notificacion={notif} />
                    ))}
                  </div>
                )}
              </section>
            )}

            <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent">
                  2
                </span>
                <h2 className="text-sm font-semibold text-fg">Tus infracciones</h2>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/60 bg-surface-2/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Car className="size-4 text-accent" strokeWidth={2} />
                  <div>
                    <p className="text-xs text-fg-subtle">Placa</p>
                    <p className="font-mono text-lg font-semibold tracking-wide text-fg">
                      {consulta.placa}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-fg-subtle">Total infracciones</p>
                  <p className="text-lg font-semibold text-fg">{consulta.total}</p>
                </div>
              </div>

              {consulta.infracciones.length === 0 ? (
                <EmptyPanel message="No hay infracciones registradas para esta placa." />
              ) : (
                <div className="space-y-4">
                  {consulta.infracciones.map((infraccion) => (
                    <InfraccionCard
                      key={infraccion.folio_ciudadano}
                      infraccion={infraccion}
                      placa={placaActiva}
                      onReload={() => cargarPlaca(placaActiva)}
                      onCopy={(text, label) => void handleCopy(text, label)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-fg">Queja general</h2>
                <p className="text-xs text-fg-muted">
                  Reporta una inconformidad sin vincularla a una infracción específica.
                </p>
              </div>

              <form onSubmit={(event) => void handleQuejaGeneral(event)} className="space-y-4">
                <FormField label="Motivo de la queja">
                  <textarea
                    value={motivoGeneral}
                    onChange={(e) => setMotivoGeneral(e.target.value)}
                    rows={4}
                    placeholder="Describe tu inconformidad con detalle…"
                    className={`${inputClass} resize-none`}
                  />
                  <p className="text-xs text-fg-subtle">
                    Mínimo {MIN_MOTIVO_LENGTH} caracteres ({motivoGeneral.trim().length}/
                    {MIN_MOTIVO_LENGTH})
                  </p>
                </FormField>

                {generalError && <AlertMessage message={generalError} />}

                <button
                  type="submit"
                  disabled={enviandoGeneral}
                  className={primaryButtonClass}
                >
                  {enviandoGeneral ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Enviando…
                    </>
                  ) : (
                    <>
                      <MessageSquareWarning className="size-4" strokeWidth={2} />
                      Enviar queja general
                    </>
                  )}
                </button>
              </form>

              {generalSuccess && (
                <QuejaSuccessPanel
                  queja={generalSuccess}
                  onCopy={() => void handleCopy(generalSuccess.id, 'Identificador')}
                />
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function InfraccionCard({
  infraccion,
  placa,
  onReload,
  onCopy,
}: {
  infraccion: CiudadanoInfraccion;
  placa: string;
  onReload: () => Promise<void>;
  onCopy: (text: string, label: string) => void;
}) {
  const [pagoLocal, setPagoLocal] = useState<CiudadanoPagoResumen | null>(infraccion.pago);
  const [panelLinea, setPanelLinea] = useState(false);
  const [panelQueja, setPanelQueja] = useState(false);
  const [pagoModalAbierto, setPagoModalAbierto] = useState(false);
  const [monto, setMonto] = useState(String(DEFAULT_MONTO));
  const [dias, setDias] = useState(String(DEFAULT_DIAS));
  const [generando, setGenerando] = useState(false);
  const [lineaError, setLineaError] = useState<string | null>(null);

  const [motivoQueja, setMotivoQueja] = useState('');
  const [enviandoQueja, setEnviandoQueja] = useState(false);
  const [quejaError, setQuejaError] = useState<string | null>(null);
  const [quejaSuccess, setQuejaSuccess] = useState<CrearQuejaCiudadanaResponse | null>(null);

  useEffect(() => {
    setPagoLocal(infraccion.pago);
  }, [infraccion.pago]);

  const pago = pagoLocal;
  const pagoState = getPagoCardState(pago);
  const lineaCaptura = pago?.linea_captura ?? null;
  const puedeGenerarLinea =
    pagoState === 'sin_linea' || pagoState === 'vencida' || pagoState === 'cancelada';
  const generarLabel =
    pagoState === 'vencida' || pagoState === 'cancelada'
      ? 'Generar nueva línea'
      : 'Generar línea de captura';

  async function handleGenerarLinea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLineaError(null);

    const montoNum = Number(monto);
    const diasNum = Number(dias);

    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setLineaError('Ingresa un monto válido.');
      return;
    }
    if (!Number.isFinite(diasNum) || diasNum <= 0) {
      setLineaError('Ingresa días de vigencia válidos.');
      return;
    }

    setGenerando(true);
    try {
      const result = await ciudadanoService.generarLineaPorPlaca(placa, {
        folio_ciudadano: infraccion.folio_ciudadano,
        monto: montoNum,
        dias_vigencia: diasNum,
      });
      setPagoLocal({
        linea_captura: result.linea_captura,
        monto: result.monto,
        estatus: result.estatus,
        fecha_vencimiento: result.fecha_vencimiento,
        pagada_at: null,
        referencia_pago: null,
      });
      setPanelLinea(false);
      await onReload();
    } catch (err) {
      setLineaError(
        err instanceof Error ? err.message : 'No se pudo generar la línea de captura.',
      );
    } finally {
      setGenerando(false);
    }
  }

  async function handleCrearQueja(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuejaError(null);
    setQuejaSuccess(null);

    const motivo = motivoQueja.trim();
    if (motivo.length < MIN_MOTIVO_LENGTH) {
      setQuejaError(`Describe tu queja con al menos ${MIN_MOTIVO_LENGTH} caracteres.`);
      return;
    }

    setEnviandoQueja(true);
    try {
      const queja = await ciudadanoService.crearQuejaPorPlaca(placa, {
        tipo: 'infraccion',
        folio_ciudadano: infraccion.folio_ciudadano,
        motivo_queja: motivo,
      });
      setQuejaSuccess(queja);
      setMotivoQueja('');
      localStorage.setItem(LAST_COMPLAINT_KEY, queja.id);
    } catch (err) {
      setQuejaError(
        err instanceof Error ? err.message : 'No se pudo registrar la queja.',
      );
    } finally {
      setEnviandoQueja(false);
    }
  }

  function handlePagoDemoSuccess(result: {
    linea_captura: string;
    pagada_at: string | null;
    referencia_pago: string | null;
  }) {
    setPagoLocal({
      linea_captura: result.linea_captura,
      monto: pago?.monto ?? null,
      estatus: 'pagada',
      fecha_vencimiento: pago?.fecha_vencimiento ?? null,
      pagada_at: result.pagada_at,
      referencia_pago: result.referencia_pago,
    });
    void onReload();
  }

  return (
    <article className="space-y-4 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-fg-subtle">Folio</p>
            {infraccion.nueva && (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-300">
                Nueva
              </span>
            )}
          </div>
          <p className="font-mono text-lg font-semibold tracking-wide text-fg">
            {infraccion.folio_ciudadano}
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface/60 px-2.5 py-1 text-xs font-medium text-fg-muted capitalize">
          {estatusInfraccionLabel(infraccion.estatus)}
        </span>
      </div>

      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <DetailRow label="Motivo" value={infraccion.motivo || '—'} />
        <DetailRow label="Fecha" value={formatFecha(infraccion.fecha)} />
        <DetailRow
          label="Ubicación"
          value={infraccion.ubicacion || '—'}
          className="sm:col-span-2"
        />
      </dl>

      <PagoBlock pago={pago} pagoState={pagoState} />

      {pagoState === 'pendiente' && lineaCaptura && (
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
          Línea lista para pago. Consulta o paga usando la referencia mostrada.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {pagoState === 'pendiente' && lineaCaptura && (
          <>
            <button
              type="button"
              onClick={() => setPagoModalAbierto(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover sm:flex-none"
            >
              <Banknote className="size-4" strokeWidth={2} />
              Pagar ahora
            </button>
            <ActionButton
              icon={<Copy className="size-4" strokeWidth={2} />}
              label="Copiar línea"
              onClick={() => onCopy(lineaCaptura, 'Línea de captura')}
            />
            <Link
              to={`/pagos?linea=${encodeURIComponent(lineaCaptura)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-fg"
            >
              <ExternalLink className="size-3.5" strokeWidth={2} />
              Consultar pago
            </Link>
          </>
        )}

        {puedeGenerarLinea && (
          <ActionButton
            icon={<CreditCard className="size-4" strokeWidth={2} />}
            label={generarLabel}
            primary={pagoState === 'sin_linea'}
            onClick={() => {
              setPanelLinea((prev) => !prev);
              setPanelQueja(false);
              setLineaError(null);
            }}
            active={panelLinea}
          />
        )}

        {pagoState !== 'pagada' && (
          <ActionButton
            icon={<MessageSquareWarning className="size-4" strokeWidth={2} />}
            label="Crear queja"
            onClick={() => {
              setPanelQueja((prev) => !prev);
              setPanelLinea(false);
              setQuejaError(null);
              setQuejaSuccess(null);
            }}
            active={panelQueja}
          />
        )}
      </div>

      {panelLinea && puedeGenerarLinea && (
        <div className="space-y-3 rounded-xl border border-accent/30 bg-accent/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-fg">{generarLabel}</p>
            <button
              type="button"
              onClick={() => setPanelLinea(false)}
              className="rounded-lg p-1 text-fg-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Cerrar"
            >
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={(event) => void handleGenerarLinea(event)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Monto (MXN)">
                <input
                  type="number"
                  min={1}
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  className={inputClass}
                />
              </FormField>
              <FormField label="Días de vigencia">
                <input
                  type="number"
                  min={1}
                  value={dias}
                  onChange={(e) => setDias(e.target.value)}
                  className={inputClass}
                />
              </FormField>
            </div>

            {lineaError && <AlertMessage message={lineaError} />}

            <button type="submit" disabled={generando} className={primaryButtonClass}>
              {generando ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Generando…
                </>
              ) : (
                generarLabel
              )}
            </button>
          </form>
        </div>
      )}

      {panelQueja && pagoState !== 'pagada' && (
        <div className="space-y-3 rounded-xl border border-accent/30 bg-accent/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-fg">
              Queja sobre infracción {infraccion.folio_ciudadano}
            </p>
            <button
              type="button"
              onClick={() => setPanelQueja(false)}
              className="rounded-lg p-1 text-fg-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Cerrar"
            >
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={(event) => void handleCrearQueja(event)} className="space-y-3">
            <FormField label="Motivo de la queja">
              <textarea
                value={motivoQueja}
                onChange={(e) => setMotivoQueja(e.target.value)}
                rows={4}
                placeholder="Describe tu inconformidad con detalle…"
                className={`${inputClass} resize-none`}
              />
              <p className="text-xs text-fg-subtle">
                Mínimo {MIN_MOTIVO_LENGTH} caracteres ({motivoQueja.trim().length}/
                {MIN_MOTIVO_LENGTH})
              </p>
            </FormField>

            {quejaError && <AlertMessage message={quejaError} />}

            {quejaSuccess && (
              <QuejaSuccessPanel
                queja={quejaSuccess}
                onCopy={() => onCopy(quejaSuccess.id, 'Identificador')}
              />
            )}

            <button type="submit" disabled={enviandoQueja} className={primaryButtonClass}>
              {enviandoQueja ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Enviando…
                </>
              ) : (
                'Enviar queja'
              )}
            </button>
          </form>
        </div>
      )}

      {pagoModalAbierto && lineaCaptura && (
        <PagoDemoConfirmModal
          lineaCaptura={lineaCaptura}
          onClose={() => setPagoModalAbierto(false)}
          onSuccess={handlePagoDemoSuccess}
        />
      )}
    </article>
  );
}

function PagoBlock({
  pago,
  pagoState,
}: {
  pago: CiudadanoPagoResumen | null;
  pagoState: PagoCardState;
}) {
  if (pagoState === 'pagada') {
    return (
      <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 text-emerald-300" />
          <p className="text-sm font-semibold text-emerald-300">Pago registrado</p>
        </div>
        <dl className="space-y-2 text-sm">
          {pago?.linea_captura && (
            <DetailRow label="Línea" value={pago.linea_captura} mono />
          )}
          {pago?.referencia_pago && (
            <DetailRow label="Referencia de pago" value={pago.referencia_pago} mono />
          )}
          {pago?.pagada_at && (
            <DetailRow label="Pagada el" value={formatFecha(pago.pagada_at)} />
          )}
        </dl>
      </div>
    );
  }

  if (pagoState === 'vencida') {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
        <p className="text-sm font-semibold text-rose-300">Línea vencida</p>
        {pago?.linea_captura && (
          <p className="mt-1 font-mono text-xs text-fg-muted">{pago.linea_captura}</p>
        )}
        <p className="mt-2 text-xs text-fg-muted">
          Genera una nueva línea de captura para continuar con el pago.
        </p>
      </div>
    );
  }

  if (pagoState === 'cancelada') {
    return (
      <div className="rounded-xl border border-line bg-surface-2/60 p-3">
        <p className="text-sm font-semibold text-fg-muted">Línea cancelada</p>
        {pago?.linea_captura && (
          <p className="mt-1 font-mono text-xs text-fg-subtle">{pago.linea_captura}</p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line/60 bg-surface/40 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
          Pago
        </p>
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-medium ${pagoBadgeClass(pago?.estatus ?? null)}`}
        >
          {pagoEstatusLabel(pago?.estatus ?? null)}
        </span>
      </div>

      {pagoState === 'sin_linea' ? (
        <p className="text-sm text-fg-muted">Sin línea de captura</p>
      ) : (
        <dl className="space-y-2 text-sm">
          <DetailRow label="Línea de captura" value={pago?.linea_captura ?? '—'} mono />
          {pago?.monto != null && (
            <DetailRow label="Monto" value={formatMontoMXN(pago.monto)} highlight />
          )}
          {pago?.fecha_vencimiento && (
            <DetailRow label="Vencimiento" value={formatFecha(pago.fecha_vencimiento)} />
          )}
        </dl>
      )}
    </div>
  );
}

function NotificacionCard({ notificacion }: { notificacion: NotificacionCiudadana }) {
  return (
    <article className="space-y-2 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm text-fg">{notificacion.mensaje || 'Nueva infracción registrada.'}</p>
        {!notificacion.vista && (
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-300">
            Nueva
          </span>
        )}
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {notificacion.folio_ciudadano && (
          <DetailRow label="Folio" value={notificacion.folio_ciudadano} mono />
        )}
        {notificacion.motivo && (
          <DetailRow label="Motivo" value={notificacion.motivo} />
        )}
        <DetailRow label="Fecha" value={formatFecha(notificacion.fecha)} />
      </dl>
    </article>
  );
}

function QuejaSuccessPanel({
  queja,
  onCopy,
}: {
  queja: CrearQuejaCiudadanaResponse;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
        <CheckCircle2 className="size-4 shrink-0" />
        Queja registrada correctamente.
      </p>
      <div>
        <p className="text-xs text-fg-subtle">Identificador de seguimiento</p>
        <p className="font-mono text-base font-semibold tracking-wide text-fg">
          {toQuejaFolio(queja.id)}
        </p>
        <p className="mt-1 text-xs text-fg-muted">
          Conserva este identificador para consultar el estatus en{' '}
          <Link to="/quejas" className="text-accent hover:underline">
            seguimiento de quejas
          </Link>
          .
        </p>
      </div>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
      >
        <Copy className="size-3.5" strokeWidth={2} />
        Copiar identificador completo
      </button>
    </div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  active = false,
  primary = false,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
        primary
          ? 'border-accent/50 bg-accent text-white shadow-md shadow-accent/20 hover:bg-accent-hover'
          : active
            ? 'border-accent/50 bg-accent/15 text-fg'
            : 'border-line bg-surface/60 text-fg-muted hover:border-accent/40 hover:text-fg'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
  highlight = false,
  className = '',
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd
        className={`mt-0.5 ${highlight ? 'font-semibold text-accent' : 'text-fg'} ${mono ? 'break-all font-mono text-xs' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}

function AlertMessage({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <AlertCircle className="size-4 shrink-0" />
      {message}
    </p>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface-2/30 px-4 py-8 text-center">
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

const primaryButtonClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60';
