import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  Copy,
  CreditCard,
  History,
  PlusCircle,
  Banknote,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  finanzasService,
  type CrearLineaCapturaResponse,
  type LineaCaptura,
  type LineaCapturaEstatus,
  type ListarPagosParams,
  type HistorialPagosParams,
} from '@/services/finanzasService';

type FinanzasTab = 'generar' | 'pagos' | 'historial';

const LIMIT_OPTIONS = [10, 25, 50] as const;
const DEFAULT_LIMIT = 10;
const DEFAULT_MONTO = 1500;
const DEFAULT_DIAS = 10;

const PAGOS_ESTATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'pagada', label: 'Pagada' },
  { value: 'vencida', label: 'Vencida' },
  { value: 'cancelada', label: 'Cancelada' },
] as const;

const TABS: { id: FinanzasTab; label: string; icon: ReactNode }[] = [
  { id: 'generar', label: 'Generar línea', icon: <PlusCircle className="size-4" strokeWidth={2} /> },
  { id: 'pagos', label: 'Pagos', icon: <CreditCard className="size-4" strokeWidth={2} /> },
  { id: 'historial', label: 'Historial', icon: <History className="size-4" strokeWidth={2} /> },
];

interface PagosDraftFilters {
  estatus: string;
  placa_vehiculo: string;
  fecha_inicio: string;
  fecha_fin: string;
  limit: number;
}

interface HistorialDraftFilters {
  placa_vehiculo: string;
  infraccion_id: string;
  limit: number;
}

const EMPTY_PAGOS_FILTERS: PagosDraftFilters = {
  estatus: '',
  placa_vehiculo: '',
  fecha_inicio: '',
  fecha_fin: '',
  limit: DEFAULT_LIMIT,
};

const EMPTY_HISTORIAL_FILTERS: HistorialDraftFilters = {
  placa_vehiculo: '',
  infraccion_id: '',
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

export default function AdminFinanzasPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<FinanzasTab>('generar');
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
              onClick={() => authService.logout()}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
            >
              <LogOut className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU017 · HU018
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Finanzas y pagos
          </h1>
          <p className="text-sm text-fg-muted">
            Genera líneas de captura, consulta pagos y revisa el historial.
          </p>
        </div>

        <nav className="mb-6 flex gap-2 overflow-x-auto rounded-xl border border-line bg-surface-2/40 p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSuccess(null);
                setError(null);
              }}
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

        {success && (
          <p
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
          >
            <CheckCircle2 className="size-4 shrink-0" />
            {success}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </p>
        )}

        {tab === 'generar' && (
          <GenerarLineaSection
            initialInfraccionId={searchParams.get('infraccion_id') ?? ''}
            onSuccess={(message) => {
              setSuccess(message);
              setError(null);
            }}
            onError={setError}
            onClearMessages={() => {
              setSuccess(null);
              setError(null);
            }}
          />
        )}

        {tab === 'pagos' && (
          <PagosSection
            onSuccess={setSuccess}
            onError={setError}
            onClearMessages={() => {
              setSuccess(null);
              setError(null);
            }}
          />
        )}

        {tab === 'historial' && (
          <HistorialSection
            initialInfraccionId={searchParams.get('infraccion_id') ?? ''}
            onError={setError}
            onClearMessages={() => {
              setSuccess(null);
              setError(null);
            }}
          />
        )}
      </main>
    </div>
  );
}

function GenerarLineaSection({
  initialInfraccionId,
  onSuccess,
  onError,
  onClearMessages,
}: {
  initialInfraccionId: string;
  onSuccess: (message: string) => void;
  onError: (message: string | null) => void;
  onClearMessages: () => void;
}) {
  const [infraccionId, setInfraccionId] = useState(initialInfraccionId);
  const [monto, setMonto] = useState(String(DEFAULT_MONTO));
  const [diasVigencia, setDiasVigencia] = useState(String(DEFAULT_DIAS));
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CrearLineaCapturaResponse | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [referenciaPago, setReferenciaPago] = useState('');
  const [showSimular, setShowSimular] = useState(false);

  useEffect(() => {
    if (initialInfraccionId) {
      setInfraccionId(initialInfraccionId);
    }
  }, [initialInfraccionId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onClearMessages();
    setCreated(null);
    setCopyFeedback(null);
    setShowSimular(false);

    const trimmedId = infraccionId.trim();
    const montoNum = Number(monto);
    const diasNum = Number(diasVigencia);

    if (!trimmedId) {
      onError('Ingresa el UUID de la infracción.');
      return;
    }
    if (Number.isNaN(montoNum) || montoNum <= 0) {
      onError('Ingresa un monto válido mayor a cero.');
      return;
    }
    if (Number.isNaN(diasNum) || diasNum <= 0) {
      onError('Ingresa días de vigencia válidos.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await finanzasService.crearLineaCaptura({
        infraccion_id: trimmedId,
        monto: montoNum,
        dias_vigencia: diasNum,
      });
      setCreated(response);
      onSuccess(
        response.message ??
          (response.idempotente
            ? 'Línea vigente existente recuperada.'
            : 'Línea de captura generada correctamente.'),
      );
      onError(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo generar la línea.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyLinea(linea: string) {
    try {
      await navigator.clipboard.writeText(linea);
      setCopyFeedback('Línea copiada al portapapeles.');
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback('No se pudo copiar la línea.');
    }
  }

  async function handleSimularPago() {
    if (!created?.linea.linea_captura) return;
    onClearMessages();
    setSimulating(true);
    try {
      const response = await finanzasService.simularPago(created.linea.linea_captura, {
        referencia_pago: referenciaPago.trim() || undefined,
      });
      setCreated({
        ...created,
        linea: response.linea,
        idempotente: created.idempotente,
      });
      setShowSimular(false);
      setReferenciaPago('');
      onSuccess(response.message ?? 'Pago simulado correctamente.');
      onError(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo simular el pago.');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <FormField label="UUID de infracción">
          <input
            type="text"
            value={infraccionId}
            onChange={(e) => setInfraccionId(e.target.value)}
            placeholder="UUID de la infracción"
            className={inputClass}
          />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Monto (MXN)">
            <input
              type="number"
              min="1"
              step="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Días de vigencia">
            <input
              type="number"
              min="1"
              value={diasVigencia}
              onChange={(e) => setDiasVigencia(e.target.value)}
              className={inputClass}
            />
          </FormField>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Generando…
            </>
          ) : (
            <>
              <Banknote className="size-4" strokeWidth={2} />
              Generar línea de captura
            </>
          )}
        </button>
      </form>

      {created && (
        <LineaResultCard
          linea={created.linea}
          idempotente={created.idempotente}
          copyFeedback={copyFeedback}
          onCopy={() => void handleCopyLinea(created.linea.linea_captura)}
          simulating={simulating}
          showSimular={showSimular}
          referenciaPago={referenciaPago}
          onReferenciaChange={setReferenciaPago}
          onStartSimular={() => setShowSimular(true)}
          onCancelSimular={() => {
            setShowSimular(false);
            setReferenciaPago('');
          }}
          onConfirmSimular={() => void handleSimularPago()}
          canSimular={created.linea.estatus === 'pendiente'}
        />
      )}
    </section>
  );
}

function PagosSection({
  onSuccess,
  onError,
  onClearMessages,
}: {
  onSuccess: (message: string) => void;
  onError: (message: string | null) => void;
  onClearMessages: () => void;
}) {
  const [items, setItems] = useState<LineaCaptura[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draftFilters, setDraftFilters] = useState<PagosDraftFilters>(EMPTY_PAGOS_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<PagosDraftFilters>(EMPTY_PAGOS_FILTERS);
  const [simulatingLinea, setSimulatingLinea] = useState<string | null>(null);
  const [resolveLinea, setResolveLinea] = useState<string | null>(null);
  const [referenciaPago, setReferenciaPago] = useState('');

  const fetchPagos = useCallback(async (filters: PagosDraftFilters, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    const params: ListarPagosParams = { limit: filters.limit };
    if (filters.estatus.trim()) params.estatus = filters.estatus.trim();
    if (filters.placa_vehiculo.trim()) {
      params.placa_vehiculo = filters.placa_vehiculo.trim().toUpperCase();
    }
    if (filters.fecha_inicio) params.fecha_inicio = filters.fecha_inicio;
    if (filters.fecha_fin) params.fecha_fin = filters.fecha_fin;

    try {
      const data = await finanzasService.listarPagos(params);
      setItems(data.items);
      onError(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los pagos.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onError]);

  useEffect(() => {
    void fetchPagos(appliedFilters);
  }, [appliedFilters, fetchPagos]);

  async function handleSimular(lineaCaptura: string) {
    onClearMessages();
    setSimulatingLinea(lineaCaptura);
    try {
      const response = await finanzasService.simularPago(lineaCaptura, {
        referencia_pago: referenciaPago.trim() || undefined,
      });
      onSuccess(response.message ?? 'Pago simulado correctamente.');
      setResolveLinea(null);
      setReferenciaPago('');
      await fetchPagos(appliedFilters, true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo simular el pago.');
    } finally {
      setSimulatingLinea(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Search className="size-4 text-accent" strokeWidth={2} />
            <h2 className="text-sm font-semibold text-fg">Filtros de pagos</h2>
          </div>
          <button
            type="button"
            onClick={() => void fetchPagos(appliedFilters, true)}
            disabled={loading || refreshing}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:bg-accent-soft hover:text-fg disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
            Actualizar
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FilterSelect
            label="Estatus"
            value={draftFilters.estatus}
            options={PAGOS_ESTATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            onChange={(value) => setDraftFilters((prev) => ({ ...prev, estatus: value }))}
          />
          <FilterSelect
            label="Límite"
            value={String(draftFilters.limit)}
            options={LIMIT_OPTIONS.map((v) => ({ value: String(v), label: `${v} registros` }))}
            onChange={(value) =>
              setDraftFilters((prev) => ({ ...prev, limit: Number(value) }))
            }
          />
          <FormField label="Placa">
            <input
              type="text"
              value={draftFilters.placa_vehiculo}
              onChange={(e) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  placa_vehiculo: e.target.value.toUpperCase(),
                }))
              }
              className={inputClass}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
            />
          </FormField>
          <FormField label="Fecha inicio">
            <input
              type="date"
              value={draftFilters.fecha_inicio}
              onChange={(e) =>
                setDraftFilters((prev) => ({ ...prev, fecha_inicio: e.target.value }))
              }
              className={inputClass}
            />
          </FormField>
          <FormField label="Fecha fin">
            <input
              type="date"
              value={draftFilters.fecha_fin}
              onChange={(e) =>
                setDraftFilters((prev) => ({ ...prev, fecha_fin: e.target.value }))
              }
              className={inputClass}
            />
          </FormField>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              onClearMessages();
              setAppliedFilters({ ...draftFilters });
            }}
            className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            <Search className="size-4" strokeWidth={2} />
            Buscar
          </button>
          <button
            type="button"
            onClick={() => {
              onClearMessages();
              setDraftFilters(EMPTY_PAGOS_FILTERS);
              setAppliedFilters(EMPTY_PAGOS_FILTERS);
            }}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
          >
            <RotateCcw className="size-4" strokeWidth={2} />
            Limpiar
          </button>
        </div>
      </section>

      {loading ? (
        <LoadingPanel message="Cargando pagos…" />
      ) : items.length === 0 ? (
        <EmptyPanel message="No hay pagos que coincidan con los filtros." />
      ) : (
        <ul className="space-y-4">
          {items.map((item) => (
            <LineaListCard
              key={item.id || item.linea_captura}
              linea={item}
              simulating={simulatingLinea === item.linea_captura}
              resolving={resolveLinea === item.linea_captura}
              referenciaPago={resolveLinea === item.linea_captura ? referenciaPago : ''}
              onReferenciaChange={setReferenciaPago}
              onStartSimular={() => {
                setResolveLinea(item.linea_captura);
                setReferenciaPago('');
              }}
              onCancelSimular={() => {
                setResolveLinea(null);
                setReferenciaPago('');
              }}
              onConfirmSimular={() => void handleSimular(item.linea_captura)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function HistorialSection({
  initialInfraccionId,
  onError,
  onClearMessages,
}: {
  initialInfraccionId: string;
  onError: (message: string | null) => void;
  onClearMessages: () => void;
}) {
  const [items, setItems] = useState<LineaCaptura[]>([]);
  const [loading, setLoading] = useState(true);
  const [draftFilters, setDraftFilters] = useState<HistorialDraftFilters>({
    ...EMPTY_HISTORIAL_FILTERS,
    infraccion_id: initialInfraccionId,
  });
  const [appliedFilters, setAppliedFilters] = useState<HistorialDraftFilters>({
    ...EMPTY_HISTORIAL_FILTERS,
    infraccion_id: initialInfraccionId,
  });

  const fetchHistorial = useCallback(
    async (filters: HistorialDraftFilters) => {
      setLoading(true);
      const params: HistorialPagosParams = { limit: filters.limit };
      if (filters.placa_vehiculo.trim()) {
        params.placa_vehiculo = filters.placa_vehiculo.trim().toUpperCase();
      }
      if (filters.infraccion_id.trim()) {
        params.infraccion_id = filters.infraccion_id.trim();
      }

      try {
        const data = await finanzasService.consultarHistorial(params);
        setItems(data.items);
        onError(null);
      } catch (err) {
        onError(
          err instanceof Error ? err.message : 'No se pudo consultar el historial.',
        );
      } finally {
        setLoading(false);
      }
    },
    [onError],
  );

  useEffect(() => {
    void fetchHistorial(appliedFilters);
  }, [appliedFilters, fetchHistorial]);

  useEffect(() => {
    if (initialInfraccionId) {
      setDraftFilters((prev) => ({ ...prev, infraccion_id: initialInfraccionId }));
      setAppliedFilters((prev) => ({ ...prev, infraccion_id: initialInfraccionId }));
    }
  }, [initialInfraccionId]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <History className="size-4 text-accent" strokeWidth={2} />
          <h2 className="text-sm font-semibold text-fg">Filtros de historial</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Placa">
            <input
              type="text"
              value={draftFilters.placa_vehiculo}
              onChange={(e) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  placa_vehiculo: e.target.value.toUpperCase(),
                }))
              }
              className={inputClass}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
            />
          </FormField>
          <FormField label="UUID infracción">
            <input
              type="text"
              value={draftFilters.infraccion_id}
              onChange={(e) =>
                setDraftFilters((prev) => ({ ...prev, infraccion_id: e.target.value }))
              }
              className={inputClass}
            />
          </FormField>
          <FilterSelect
            label="Límite"
            value={String(draftFilters.limit)}
            options={LIMIT_OPTIONS.map((v) => ({ value: String(v), label: `${v} registros` }))}
            onChange={(value) =>
              setDraftFilters((prev) => ({ ...prev, limit: Number(value) }))
            }
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              onClearMessages();
              setAppliedFilters({ ...draftFilters });
            }}
            className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            <Search className="size-4" strokeWidth={2} />
            Buscar
          </button>
          <button
            type="button"
            onClick={() => {
              onClearMessages();
              setDraftFilters(EMPTY_HISTORIAL_FILTERS);
              setAppliedFilters(EMPTY_HISTORIAL_FILTERS);
            }}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted hover:bg-accent-soft hover:text-fg"
          >
            <RotateCcw className="size-4" strokeWidth={2} />
            Limpiar
          </button>
        </div>
      </section>

      {loading ? (
        <LoadingPanel message="Cargando historial…" />
      ) : items.length === 0 ? (
        <EmptyPanel message="No hay registros en el historial." />
      ) : (
        <ul className="space-y-4">
          {items.map((item) => (
            <LineaListCard key={item.id || item.linea_captura} linea={item} readOnly />
          ))}
        </ul>
      )}
    </div>
  );
}

function LineaResultCard({
  linea,
  idempotente,
  copyFeedback,
  onCopy,
  simulating,
  showSimular,
  referenciaPago,
  onReferenciaChange,
  onStartSimular,
  onCancelSimular,
  onConfirmSimular,
  canSimular,
}: {
  linea: LineaCaptura;
  idempotente: boolean;
  copyFeedback: string | null;
  onCopy: () => void;
  simulating: boolean;
  showSimular: boolean;
  referenciaPago: string;
  onReferenciaChange: (value: string) => void;
  onStartSimular: () => void;
  onCancelSimular: () => void;
  onConfirmSimular: () => void;
  canSimular: boolean;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        {idempotente && (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
            Línea vigente existente
          </span>
        )}
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(linea.estatus)}`}
        >
          {estatusLabel(linea.estatus)}
        </span>
      </div>

      <div>
        <p className="text-xs text-fg-subtle">Línea de captura</p>
        <p className="mt-1 font-mono text-xl font-semibold tracking-wide text-fg">
          {linea.linea_captura}
        </p>
      </div>

      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <Row label="Folio infracción" value={linea.folio_infraccion ?? '—'} mono />
        <Row label="Placa" value={linea.placa_vehiculo ?? '—'} />
        <Row label="Monto" value={formatMontoMXN(linea.monto)} highlight />
        <Row label="Vencimiento" value={formatFecha(linea.fecha_vencimiento)} />
      </dl>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-300 hover:bg-emerald-500/20"
        >
          <Copy className="size-4" strokeWidth={2} />
          Copiar línea
        </button>
        {canSimular && !showSimular && (
          <button
            type="button"
            onClick={onStartSimular}
            className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            <CreditCard className="size-4" strokeWidth={2} />
            Simular pago
          </button>
        )}
      </div>

      {copyFeedback && <p className="text-xs text-emerald-300">{copyFeedback}</p>}

      {showSimular && (
        <SimularPagoForm
          referenciaPago={referenciaPago}
          onReferenciaChange={onReferenciaChange}
          onCancel={onCancelSimular}
          onConfirm={onConfirmSimular}
          submitting={simulating}
        />
      )}
    </div>
  );
}

function LineaListCard({
  linea,
  readOnly = false,
  simulating = false,
  resolving = false,
  referenciaPago = '',
  onReferenciaChange,
  onStartSimular,
  onCancelSimular,
  onConfirmSimular,
}: {
  linea: LineaCaptura;
  readOnly?: boolean;
  simulating?: boolean;
  resolving?: boolean;
  referenciaPago?: string;
  onReferenciaChange?: (value: string) => void;
  onStartSimular?: () => void;
  onCancelSimular?: () => void;
  onConfirmSimular?: () => void;
}) {
  return (
    <li className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-fg">{linea.linea_captura}</p>
          <p className="mt-1 text-sm text-fg-muted">
            {linea.placa_vehiculo ?? 'Sin placa'} · INF {linea.folio_infraccion ?? '—'}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${estatusBadgeClass(linea.estatus)}`}
        >
          {estatusLabel(linea.estatus)}
        </span>
      </div>

      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <Row label="Monto" value={formatMontoMXN(linea.monto)} highlight />
        <Row label="Vencimiento" value={formatFecha(linea.fecha_vencimiento)} />
        {linea.pagada_at && <Row label="Pagada el" value={formatFecha(linea.pagada_at)} />}
        {linea.referencia_pago && (
          <Row label="Referencia" value={linea.referencia_pago} mono />
        )}
      </dl>

      {!readOnly && (
        <div className="mt-4">
          {linea.estatus === 'pendiente' && !resolving && (
            <button
              type="button"
              onClick={onStartSimular}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              <CreditCard className="size-4" strokeWidth={2} />
              Simular pago
            </button>
          )}
          {linea.estatus === 'pendiente' && resolving && onReferenciaChange && onCancelSimular && onConfirmSimular && (
            <SimularPagoForm
              referenciaPago={referenciaPago}
              onReferenciaChange={onReferenciaChange}
              onCancel={onCancelSimular}
              onConfirm={onConfirmSimular}
              submitting={simulating}
            />
          )}
          {linea.estatus === 'pagada' && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-sm font-medium text-emerald-300">
              Pagada
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function SimularPagoForm({
  referenciaPago,
  onReferenciaChange,
  onCancel,
  onConfirm,
  submitting,
}: {
  referenciaPago: string;
  onReferenciaChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  submitting: boolean;
}) {
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-fg">Simular pago</p>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar"
          className="grid size-8 place-items-center rounded-lg border border-line text-fg-muted hover:text-fg"
        >
          <X className="size-4" strokeWidth={2} />
        </button>
      </div>
      <FormField label="Referencia de pago (opcional)">
        <input
          type="text"
          value={referenciaPago}
          onChange={(e) => onReferenciaChange(e.target.value)}
          placeholder="Ej. BANCO-123456"
          className={inputClass}
        />
      </FormField>
      <button
        type="button"
        onClick={onConfirm}
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Procesando…
          </>
        ) : (
          'Confirmar pago simulado'
        )}
      </button>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      {children}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        {options.map((option) => (
          <option key={option.value || 'all'} value={option.value} className="bg-elevated">
            {option.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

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
        className={`mt-0.5 ${highlight ? 'font-semibold text-accent' : 'text-fg'} ${mono ? 'break-all font-mono text-xs' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}

function LoadingPanel({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" />
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface/70 px-6 py-16 text-center">
      <Inbox className="size-8 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-sm text-fg-muted">{message}</p>
    </div>
  );
}
