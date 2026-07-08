import { useState, useEffect, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Loader2,
  AlertCircle,
  Search,
  LogIn,
  Car,
  Copy,
  CheckCircle2,
  Banknote,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PagoDemoConfirmModal } from '@/components/PagoDemoConfirmModal';
import {
  finanzasService,
  type ConsultaLineaCapturaPublica,
  type LineaCapturaEstatus,
} from '@/services/finanzasService';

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

function estatusLabel(estatus: LineaCapturaEstatus): string {
  switch (estatus) {
    case 'pagada':
      return 'Pagada';
    case 'vencida':
      return 'Vencida';
    case 'cancelada':
      return 'Cancelada';
    default:
      return 'Pendiente';
  }
}

function estatusBadgeClass(estatus: LineaCapturaEstatus): string {
  switch (estatus) {
    case 'pagada':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    case 'vencida':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
    case 'cancelada':
      return 'border-line bg-surface-2/60 text-fg-muted';
    default:
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  }
}

function estatusMessage(estatus: LineaCapturaEstatus): string {
  switch (estatus) {
    case 'pagada':
      return 'Pago registrado correctamente.';
    case 'vencida':
      return 'La línea de captura está vencida.';
    case 'cancelada':
      return 'La línea fue cancelada.';
    default:
      return 'Esta línea está pendiente de pago.';
  }
}

export default function PagosPublicPage() {
  const [searchParams] = useSearchParams();
  const [lineaCaptura, setLineaCaptura] = useState('');
  const [consulting, setConsulting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConsultaLineaCapturaPublica | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [pagoModalAbierto, setPagoModalAbierto] = useState(false);

  useEffect(() => {
    const lineaFromQuery = searchParams.get('linea')?.trim();
    if (lineaFromQuery) {
      setLineaCaptura(lineaFromQuery.toUpperCase());
    }
  }, [searchParams]);

  async function handleConsult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setCopyFeedback(null);

    const trimmed = lineaCaptura.trim();
    if (!trimmed) {
      setError('Ingresa una línea de captura.');
      return;
    }

    setConsulting(true);
    try {
      const data = await finanzasService.consultarLineaCapturaPublica(trimmed);
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo consultar la línea.',
      );
    } finally {
      setConsulting(false);
    }
  }

  async function handleCopyLinea(linea: string) {
    try {
      await navigator.clipboard.writeText(linea);
      setCopyFeedback('Línea de captura copiada al portapapeles.');
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback('No se pudo copiar la línea de captura.');
    }
  }

  async function recargarConsulta(linea: string) {
    const data = await finanzasService.consultarLineaCapturaPublica(linea);
    setResult(data);
  }

  async function handlePagoDemoSuccess() {
    const linea = result?.linea.linea_captura ?? lineaCaptura.trim();
    if (!linea) return;
    setPagoModalAbierto(false);
    setCopyFeedback('Pago demo registrado correctamente.');
    setTimeout(() => setCopyFeedback(null), 3000);
    try {
      await recargarConsulta(linea);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar la consulta.',
      );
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
        <div className="mb-6 space-y-3">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            Consulta de línea de captura
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Consulta de línea de captura
          </h1>
          <p className="text-sm text-fg-muted">
            Si no tienes una línea de captura, entra al Portal ciudadano con tu placa.
          </p>
          <Link
            to="/ciudadano"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-accent/20"
          >
            <Car className="size-4" strokeWidth={2} />
            Ir al Portal ciudadano
          </Link>
        </div>

        <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
          <p className="text-sm text-fg-muted">
            Ingresa tu línea de captura para verificar su estatus y monto.
          </p>

          <form onSubmit={(event) => void handleConsult(event)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-fg-muted">
                Línea de captura
              </label>
              <input
                type="text"
                value={lineaCaptura}
                onChange={(e) => setLineaCaptura(e.target.value.toUpperCase())}
                placeholder="SCC-20260708-123456"
                className={inputClass}
              />
            </div>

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
              type="submit"
              disabled={consulting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {consulting ? (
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

          {result && (
            <div className="space-y-4 rounded-xl border border-line bg-surface-2/40 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-fg-subtle">Línea de captura</p>
                  <p className="mt-1 font-mono text-lg font-semibold tracking-wide text-fg">
                    {result.linea.linea_captura}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(result.linea.estatus)}`}
                >
                  {estatusLabel(result.linea.estatus)}
                </span>
              </div>

              <p
                className={`rounded-xl border px-3 py-2 text-sm ${
                  result.linea.estatus === 'pagada'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-line/60 bg-surface/50 text-fg-muted'
                }`}
              >
                {result.linea.estatus === 'pagada' && (
                  <CheckCircle2 className="mr-1.5 inline size-4 align-text-bottom" />
                )}
                {estatusMessage(result.linea.estatus)}
              </p>

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Row label="Monto" value={formatMontoMXN(result.linea.monto)} highlight />
                <Row label="Vencimiento" value={formatFecha(result.linea.fecha_vencimiento)} />
                {result.linea.pagada_at && (
                  <Row label="Pagada el" value={formatFecha(result.linea.pagada_at)} />
                )}
                {result.linea.referencia_pago && (
                  <Row label="Referencia de pago" value={result.linea.referencia_pago} mono />
                )}
              </dl>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLinea(result.linea.linea_captura)}
                  className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-fg"
                >
                  <Copy className="size-3.5" strokeWidth={2} />
                  Copiar línea
                </button>
                {result.linea.estatus === 'pendiente' && (
                  <button
                    type="button"
                    onClick={() => setPagoModalAbierto(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white shadow-md shadow-accent/20 transition-all hover:bg-accent-hover"
                  >
                    <Banknote className="size-3.5" strokeWidth={2} />
                    Pagar ahora
                  </button>
                )}
              </div>

              {copyFeedback && (
                <p className="text-xs text-emerald-300">{copyFeedback}</p>
              )}

              {result.linea.estatus === 'pagada' && result.linea.referencia_pago && (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  Referencia: {result.linea.referencia_pago}
                  {result.linea.pagada_at &&
                    ` · Pagada el ${formatFecha(result.linea.pagada_at)}`}
                </p>
              )}

              <div className="rounded-xl border border-line/60 bg-surface/40 p-3">
                <p className="text-xs font-semibold tracking-wider text-fg-subtle uppercase">
                  Infracción
                </p>
                <dl className="mt-2 space-y-2 text-sm">
                  <Row
                    label="Folio"
                    value={result.infraccion.folio_infraccion ?? '—'}
                    mono
                  />
                  <Row
                    label="Placa"
                    value={result.infraccion.placa_vehiculo ?? '—'}
                  />
                  <Row label="Motivo" value={result.infraccion.motivo ?? '—'} />
                  <Row
                    label="Estatus"
                    value={
                      result.infraccion.estatus?.replace(/_/g, ' ') ?? '—'
                    }
                  />
                </dl>
              </div>
            </div>
          )}
        </section>

        {pagoModalAbierto && result?.linea.linea_captura && (
          <PagoDemoConfirmModal
            lineaCaptura={result.linea.linea_captura}
            onClose={() => setPagoModalAbierto(false)}
            onSuccess={() => void handlePagoDemoSuccess()}
          />
        )}
      </main>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

function Row({
  label,
  value,
  mono = false,
  highlight = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd
        className={`mt-0.5 ${highlight ? 'text-lg font-semibold text-accent' : 'text-fg'} ${mono ? 'break-all font-mono text-xs' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}
