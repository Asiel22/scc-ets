import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
  FileText,
  Search,
  LogIn,
  MessageSquareWarning,
  Car,
  ChevronDown,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import {
  quejasService,
  normalizePlaca,
  normalizeReferenciaInfraccion,
  type Queja,
  type QuejaEstatus,
  type QuejaTipo,
} from '@/services/quejasService';

const LAST_COMPLAINT_KEY = 'scc_last_complaint_id';
const MIN_MOTIVO_LENGTH = 20;

type PublicTab = 'registrar' | 'consultar';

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

function estatusMessage(estatus: QuejaEstatus): string {
  switch (estatus) {
    case 'en_revision':
      return 'Tu queja está en revisión por un administrador.';
    case 'resuelta':
      return 'Tu queja fue resuelta.';
    default:
      return 'Tu queja fue recibida y será revisada.';
  }
}

export default function QuejasPublicPage() {
  const [tab, setTab] = useState<PublicTab>('consultar');
  const [avanzadoAbierto, setAvanzadoAbierto] = useState(false);

  const [tipoQueja, setTipoQueja] = useState<QuejaTipo>('general');
  const [referenciaInfraccion, setReferenciaInfraccion] = useState('');
  const [placaVehiculo, setPlacaVehiculo] = useState('');
  const [motivoQueja, setMotivoQueja] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdQueja, setCreatedQueja] = useState<Queja | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const [quejaId, setQuejaId] = useState('');
  const [lastComplaintId, setLastComplaintId] = useState<string | null>(null);
  const [consulting, setConsulting] = useState(false);
  const [consultError, setConsultError] = useState<string | null>(null);
  const [consultResult, setConsultResult] = useState<Queja | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(LAST_COMPLAINT_KEY);
    if (stored?.trim()) {
      setLastComplaintId(stored.trim());
    }
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreatedQueja(null);
    setCopyFeedback(null);

    const trimmedMotivo = motivoQueja.trim();
    const trimmedReferencia = normalizeReferenciaInfraccion(referenciaInfraccion);

    if (trimmedMotivo.length < MIN_MOTIVO_LENGTH) {
      setCreateError(`Describe tu queja con al menos ${MIN_MOTIVO_LENGTH} caracteres.`);
      return;
    }

    if (tipoQueja === 'infraccion' && !trimmedReferencia) {
      setCreateError('Ingresa el folio corto de la infracción.');
      return;
    }

    setCreating(true);
    try {
      const queja = await quejasService.crearQueja({
        tipo: tipoQueja,
        motivo_queja: trimmedMotivo,
        referencia_infraccion:
          tipoQueja === 'infraccion' ? trimmedReferencia : undefined,
        placa_vehiculo: placaVehiculo.trim()
          ? normalizePlaca(placaVehiculo)
          : undefined,
      });
      setCreatedQueja(queja);
      localStorage.setItem(LAST_COMPLAINT_KEY, queja.id);
      setLastComplaintId(queja.id);
      setReferenciaInfraccion('');
      setPlacaVehiculo('');
      setMotivoQueja('');
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'No se pudo registrar la queja.',
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleConsult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConsultError(null);
    setConsultResult(null);

    const trimmedId = quejaId.trim();
    if (!trimmedId) {
      setConsultError('Ingresa el identificador de tu queja.');
      return;
    }

    setConsulting(true);
    try {
      const queja = await quejasService.consultarQueja(trimmedId);
      setConsultResult(queja);
    } catch (err) {
      setConsultError(
        err instanceof Error ? err.message : 'No se pudo consultar la queja.',
      );
    } finally {
      setConsulting(false);
    }
  }

  async function handleCopyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopyFeedback('Identificador copiado al portapapeles.');
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback('No se pudo copiar el identificador.');
    }
  }

  function handleUseLastId() {
    if (!lastComplaintId) return;
    setQuejaId(lastComplaintId);
    setConsultError(null);
  }

  function handleGoToConsult(id: string) {
    setQuejaId(id);
    setTab('consultar');
    setConsultError(null);
    setConsultResult(null);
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
            HU019 · Seguimiento ciudadano
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Seguimiento de quejas
          </h1>
          <p className="text-sm text-fg-muted">
            Consulta el estado de tu queja con el identificador recibido. Para crear una
            nueva queja, usa el Portal ciudadano.
          </p>
          <Link
            to="/ciudadano"
            className="inline-flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-accent/20"
          >
            <Car className="size-4" strokeWidth={2} />
            Crear nueva queja desde Portal ciudadano
          </Link>
        </div>

        <nav className="mb-6 flex gap-2 rounded-xl border border-line bg-surface-2/40 p-1">
          <TabButton
            active={tab === 'consultar'}
            icon={<Search className="size-4" strokeWidth={2} />}
            label="Consultar seguimiento"
            onClick={() => setTab('consultar')}
          />
          <TabButton
            active={tab === 'registrar'}
            icon={<FileText className="size-4" strokeWidth={2} />}
            label="Registro avanzado"
            onClick={() => setTab('registrar')}
          />
        </nav>

        {tab === 'consultar' ? (
          <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
            <form onSubmit={(event) => void handleConsult(event)} className="space-y-4">
              <FormField label="Identificador de queja">
                <input
                  type="text"
                  value={quejaId}
                  onChange={(e) => setQuejaId(e.target.value)}
                  placeholder="Pega el identificador que recibiste al registrar"
                  className={inputClass}
                />
              </FormField>

              {lastComplaintId && (
                <button
                  type="button"
                  onClick={handleUseLastId}
                  className="text-sm font-medium text-accent hover:underline"
                >
                  Usar último identificador
                </button>
              )}

              {consultError && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
                >
                  <AlertCircle className="size-4 shrink-0" />
                  {consultError}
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

            {consultResult && <QuejaDetailCard queja={consultResult} />}
          </section>
        ) : (
          <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
            <div className="rounded-xl border border-line/60 bg-surface-2/40 px-4 py-3">
              <p className="text-sm text-fg-muted">
                El flujo recomendado es crear quejas desde el{' '}
                <Link to="/ciudadano" className="font-medium text-accent hover:underline">
                  Portal ciudadano
                </Link>{' '}
                con tu placa. Solo usa registro avanzado si tienes un folio específico.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAvanzadoAbierto((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-left text-sm font-semibold text-fg transition-colors hover:border-accent/30"
            >
              Registro avanzado con folio
              <ChevronDown
                className={`size-4 shrink-0 text-fg-muted transition-transform ${avanzadoAbierto ? 'rotate-180' : ''}`}
              />
            </button>

            {avanzadoAbierto && (
              <>
            <form onSubmit={(event) => void handleCreate(event)} className="space-y-4">
              <FormField label="Tipo de queja">
                <div className="grid gap-2 sm:grid-cols-2">
                  <TipoOption
                    active={tipoQueja === 'general'}
                    title="Queja general"
                    description="Sin vincular a una infracción."
                    onClick={() => setTipoQueja('general')}
                  />
                  <TipoOption
                    active={tipoQueja === 'infraccion'}
                    title="Queja sobre infracción"
                    description="Con folio corto de infracción."
                    onClick={() => setTipoQueja('infraccion')}
                  />
                </div>
              </FormField>

              {tipoQueja === 'infraccion' && (
                <FormField label="Folio corto de infracción">
                  <input
                    type="text"
                    value={referenciaInfraccion}
                    onChange={(e) => setReferenciaInfraccion(e.target.value)}
                    placeholder="Ej. E6EBDC2E"
                    className={inputClass}
                  />
                  <p className="text-xs text-fg-subtle">
                    Usa el folio corto visible en tu infracción, con o sin #.
                  </p>
                </FormField>
              )}

              <FormField
                label={
                  tipoQueja === 'infraccion'
                    ? 'Placa del vehículo (opcional, recomendada)'
                    : 'Placa del vehículo (opcional)'
                }
              >
                <input
                  type="text"
                  value={placaVehiculo}
                  onChange={(e) => setPlacaVehiculo(normalizePlaca(e.target.value))}
                  placeholder="Ej. ABC123"
                  className={inputClass}
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                />
              </FormField>

              <FormField label="Motivo de la queja">
                <textarea
                  value={motivoQueja}
                  onChange={(e) => setMotivoQueja(e.target.value)}
                  rows={5}
                  placeholder="Describe tu inconformidad con detalle…"
                  className={`${inputClass} resize-none`}
                />
                <p className="text-xs text-fg-subtle">
                  Mínimo {MIN_MOTIVO_LENGTH} caracteres ({motivoQueja.trim().length}/
                  {MIN_MOTIVO_LENGTH})
                </p>
              </FormField>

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
                type="submit"
                disabled={creating}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Enviando…
                  </>
                ) : (
                  <>
                    <MessageSquareWarning className="size-4" strokeWidth={2} />
                    Enviar queja
                  </>
                )}
              </button>
            </form>

            {createdQueja && (
              <QuejaSuccessCard
                queja={createdQueja}
                copyFeedback={copyFeedback}
                onCopy={() => void handleCopyId(createdQueja.id)}
                onConsult={() => handleGoToConsult(createdQueja.id)}
              />
            )}
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function QuejaSuccessCard({
  queja,
  copyFeedback,
  onCopy,
  onConsult,
}: {
  queja: Queja;
  copyFeedback: string | null;
  onCopy: () => void;
  onConsult: () => void;
}) {
  return (
    <div
      role="status"
      className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-4"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
        <CheckCircle2 className="size-4 shrink-0" />
        Queja registrada correctamente.
      </p>

      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-xs text-fg-subtle">Identificador de seguimiento</dt>
          <dd className="mt-0.5 font-mono text-lg font-semibold text-fg">
            #{toFolio(queja.id)}
          </dd>
        </div>
        <Row label="Tipo" value={tipoLabel(queja.tipo)} />
        {queja.folio_infraccion && (
          <Row label="Folio de infracción" value={queja.folio_infraccion} mono />
        )}
        {queja.placa_vehiculo?.trim() && (
          <Row label="Placa" value={queja.placa_vehiculo} />
        )}
      </dl>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-300 hover:bg-emerald-500/20"
        >
          <Copy className="size-4" strokeWidth={2} />
          Copiar identificador
        </button>
        <button
          type="button"
          onClick={onConsult}
          className="flex items-center gap-2 rounded-lg border border-line bg-surface/60 px-3 py-2 text-sm font-medium text-fg hover:bg-accent-soft"
        >
          <Search className="size-4" strokeWidth={2} />
          Consultar seguimiento
        </button>
      </div>

      {copyFeedback && <p className="text-xs text-emerald-300">{copyFeedback}</p>}

      <p className="text-sm text-fg-muted">
        Conserva este identificador para consultar el seguimiento.
      </p>
    </div>
  );
}

function QuejaDetailCard({ queja }: { queja: Queja }) {
  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-fg-subtle">Identificador</p>
          <p className="mt-1 font-mono text-lg font-semibold tracking-wide text-fg">
            #{toFolio(queja.id)}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(queja.estatus)}`}
        >
          {estatusLabel(queja.estatus)}
        </span>
      </div>

      <p className="rounded-xl border border-line/60 bg-surface/50 px-3 py-2 text-sm text-fg-muted">
        {estatusMessage(queja.estatus)}
      </p>

      <dl className="space-y-2 text-sm">
        <Row label="Tipo" value={tipoLabel(queja.tipo)} />
        {queja.folio_infraccion && (
          <Row label="Folio de infracción" value={queja.folio_infraccion} mono />
        )}
        <Row
          label="Placa"
          value={queja.placa_vehiculo?.trim() || 'No indicada'}
        />
        <Row label="Motivo" value={queja.motivo_queja} />
        <Row label="Creada" value={formatFecha(queja.created_at)} />
        <Row label="Actualizada" value={formatFecha(queja.updated_at)} />
      </dl>

      {queja.estatus === 'resuelta' && queja.respuesta_admin?.trim() && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <p className="text-xs font-semibold tracking-wider text-emerald-300 uppercase">
            Respuesta de la autoridad
          </p>
          <p className="mt-2 text-sm text-fg">{queja.respuesta_admin}</p>
        </div>
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

function TabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-accent text-white shadow-md shadow-accent/20'
          : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
      }`}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{active ? label : label.split(' ')[0]}</span>
    </button>
  );
}

function TipoOption({
  active,
  title,
  description,
  onClick,
}: {
  active: boolean;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-3 text-left transition-colors ${
        active
          ? 'border-accent/50 bg-accent/10'
          : 'border-line bg-surface-2/40 hover:border-accent/30'
      }`}
    >
      <p className="text-sm font-semibold text-fg">{title}</p>
      <p className="mt-1 text-xs text-fg-muted">{description}</p>
    </button>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className={`mt-0.5 text-fg ${mono ? 'break-all font-mono text-xs' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
