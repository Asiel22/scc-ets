import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  Loader2,
  AlertCircle,
  RefreshCw,
  BarChart3,
  Calendar,
  RotateCcw,
  Search,
  Inbox,
  TrendingUp,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  adminService,
  type AdminEstadisticasData,
  type EstadisticaEdadItem,
  type EstadisticaEstatusItem,
  type EstadisticaZonaItem,
  type TendenciaDiariaItem,
} from '@/services/adminService';

interface DateRange {
  fecha_inicio: string;
  fecha_fin: string;
}

const EMPTY_RANGE: DateRange = { fecha_inicio: '', fecha_fin: '' };

function formatPercent(value: number): string {
  return `${Number.isFinite(value) ? value : 0}%`;
}

function formatEstadoLabel(estatus: string): string {
  return estatus.replace(/_/g, ' ');
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : 'Ocurrió un error al cargar las estadísticas.';
}

export default function StatsDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminEstadisticasData | null>(null);
  const [draftRange, setDraftRange] = useState<DateRange>(EMPTY_RANGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async (range: DateRange) => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminService.obtenerEstadisticas({
        fecha_inicio: range.fecha_inicio || undefined,
        fecha_fin: range.fecha_fin || undefined,
      });
      setData(result);
    } catch (err) {
      setError(toErrorMessage(err));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats(EMPTY_RANGE);
  }, [loadStats]);

  function handleApplyFilters() {
    void loadStats(draftRange);
  }

  function handleClearFilters() {
    setDraftRange(EMPTY_RANGE);
    void loadStats(EMPTY_RANGE);
  }

  function handleLogout() {
    authService.logout();
  }

  const isEmpty = !loading && !error && data?.resumen.total_infracciones === 0;

  return (
    <div className="min-h-svh w-full">
      <Header
        onLogout={handleLogout}
        onBack={() => navigate('/admin')}
      />

      <main className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5 sm:mb-8">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU010 · Estadísticas
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Estadísticas de infracciones
          </h1>
          <p className="text-sm text-fg-muted">
            KPIs y distribución agregada de infracciones registradas.
          </p>
        </div>

        <FilterDateRange
          value={draftRange}
          onChange={setDraftRange}
          onApply={handleApplyFilters}
          onClear={handleClearFilters}
          loading={loading}
        />

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={() => loadStats(draftRange)} />
        ) : isEmpty ? (
          <EmptyState />
        ) : data ? (
          <div className="space-y-6">
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label="Total infracciones" value={data.resumen.total_infracciones} />
              <StatCard label="Registradas" value={data.resumen.registradas} accent="sky" />
              <StatCard label="En depósito" value={data.resumen.en_deposito} accent="indigo" />
              <StatCard label="Anuladas" value={data.resumen.anuladas} accent="rose" />
              <StatCard
                label="% anuladas"
                value={formatPercent(data.resumen.porcentaje_anuladas)}
                accent="amber"
              />
              <StatCard
                label="% en depósito"
                value={formatPercent(data.resumen.porcentaje_en_deposito)}
                accent="violet"
              />
            </section>

            <section className="grid gap-5 lg:grid-cols-2">
              <ChartSection title="Infracciones por tipo">
                <HorizontalBarList
                  items={data.por_tipo.map((item) => ({
                    label: item.motivo,
                    total: item.total,
                  }))}
                  emptyMessage="Sin datos por tipo."
                />
              </ChartSection>

              <ChartSection title="Infracciones por edad">
                <HorizontalBarList
                  items={data.por_edad.map((item: EstadisticaEdadItem) => ({
                    label: item.rango,
                    total: item.total,
                  }))}
                  emptyMessage="Sin datos por edad."
                />
              </ChartSection>

              <ChartSection title="Infracciones por zona">
                <HorizontalBarList
                  items={data.por_zona.map((item: EstadisticaZonaItem) => ({
                    label: item.zona,
                    total: item.total,
                  }))}
                  emptyMessage="Sin datos por zona."
                />
              </ChartSection>

              <ChartSection title="Tendencia diaria" icon={<TrendingUp className="size-4" />}>
                <TrendList items={data.tendencia_diaria} />
              </ChartSection>
            </section>

            <ChartSection title="Distribución por estatus">
              <StatusDistribution items={data.por_estatus} />
            </ChartSection>
          </div>
        ) : null}
      </main>
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
  onBack: () => void;
}

function Header({ onLogout, onBack }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3.5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
          >
            <ArrowLeft className="size-4" strokeWidth={2} />
            <span className="hidden sm:inline">Panel admin</span>
          </button>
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

interface FilterDateRangeProps {
  value: DateRange;
  onChange: (value: DateRange) => void;
  onApply: () => void;
  onClear: () => void;
  loading: boolean;
}

function FilterDateRange({
  value,
  onChange,
  onApply,
  onClear,
  loading,
}: FilterDateRangeProps) {
  return (
    <section className="mb-6 rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <BarChart3 className="size-4 text-accent" strokeWidth={2} />
        <h2 className="text-sm font-semibold text-fg">Filtros de periodo</h2>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <DateField
          label="Desde"
          value={value.fecha_inicio}
          onChange={(fecha_inicio) => onChange({ ...value, fecha_inicio })}
        />
        <DateField
          label="Hasta"
          value={value.fecha_fin}
          onChange={(fecha_fin) => onChange({ ...value, fecha_fin })}
        />
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClear}
          disabled={loading}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98] disabled:opacity-60 sm:flex-none"
        >
          <RotateCcw className="size-4" strokeWidth={2} />
          Limpiar
        </button>
        <button
          type="button"
          onClick={onApply}
          disabled={loading}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
        >
          <Search className="size-4" strokeWidth={2} />
          Aplicar
        </button>
      </div>
    </section>
  );
}

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function DateField({ label, value, onChange }: DateFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-fg-muted">{label}</label>
      <div className="relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
        <span className="pointer-events-none absolute left-3 text-fg-subtle">
          <Calendar className="size-4" />
        </span>
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent py-2.5 pr-3 pl-9 text-sm text-fg outline-none"
        />
      </div>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: number | string;
  accent?: 'sky' | 'indigo' | 'rose' | 'amber' | 'violet';
}

function StatCard({ label, value, accent }: StatCardProps) {
  const accentClasses: Record<NonNullable<StatCardProps['accent']>, string> = {
    sky: 'border-sky-500/30 bg-sky-500/10',
    indigo: 'border-indigo-500/30 bg-indigo-500/10',
    rose: 'border-rose-500/30 bg-rose-500/10',
    amber: 'border-amber-500/30 bg-amber-500/10',
    violet: 'border-violet-500/30 bg-violet-500/10',
  };

  return (
    <div
      className={`rounded-2xl border p-4 shadow-lg shadow-black/20 backdrop-blur-xl ${
        accent ? accentClasses[accent] : 'border-line bg-surface/70'
      }`}
    >
      <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-fg">{value}</p>
    </div>
  );
}

interface ChartSectionProps {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}

function ChartSection({ title, icon, children }: ChartSectionProps) {
  return (
    <section className="rounded-2xl border border-line bg-surface/70 p-4 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        {icon ?? <BarChart3 className="size-4 text-accent" strokeWidth={2} />}
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
      </div>
      {children}
    </section>
  );
}

interface BarItem {
  label: string;
  total: number;
}

interface HorizontalBarListProps {
  items: BarItem[];
  emptyMessage: string;
}

function HorizontalBarList({ items, emptyMessage }: HorizontalBarListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-fg-muted">{emptyMessage}</p>;
  }

  const maxTotal = Math.max(...items.map((item) => item.total), 1);

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const widthPercent = Math.max((item.total / maxTotal) * 100, item.total > 0 ? 4 : 0);
        return (
          <li key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate text-fg">{item.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-fg-muted">
                {item.total}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2/80">
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${widthPercent}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

interface TrendListProps {
  items: TendenciaDiariaItem[];
}

function TrendList({ items }: TrendListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-fg-muted">Sin tendencia diaria en el periodo.</p>;
  }

  const maxTotal = Math.max(...items.map((item) => item.total), 1);

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const widthPercent = Math.max((item.total / maxTotal) * 100, item.total > 0 ? 6 : 0);
        return (
          <li
            key={item.fecha}
            className="flex items-center gap-3 rounded-xl border border-line/60 bg-surface-2/40 px-3 py-2"
          >
            <span className="w-24 shrink-0 text-xs font-medium text-fg-muted">
              {item.fecha}
            </span>
            <div className="min-w-0 flex-1">
              <div className="h-2 overflow-hidden rounded-full bg-surface-2/80">
                <div
                  className="h-full rounded-full bg-violet-400/80"
                  style={{ width: `${widthPercent}%` }}
                />
              </div>
            </div>
            <span className="w-8 shrink-0 text-right text-sm font-semibold tabular-nums text-fg">
              {item.total}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface StatusDistributionProps {
  items: EstadisticaEstatusItem[];
}

function StatusDistribution({ items }: StatusDistributionProps) {
  if (items.length === 0) {
    return <p className="text-sm text-fg-muted">Sin datos por estatus.</p>;
  }

  const styles: Record<string, string> = {
    registrada: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    esperando_grua: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
    en_traslado: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
    en_deposito: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
    pagada: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    anulada: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  };

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const key = item.estatus.toLowerCase();
        const chipClass =
          styles[key] ?? 'border-line-strong bg-surface-2 text-fg-muted';
        return (
          <div
            key={item.estatus}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${chipClass}`}
          >
            <span className="font-medium capitalize">{formatEstadoLabel(item.estatus)}</span>
            <span className="rounded-md bg-black/20 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {item.total}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <Loader2 className="size-8 animate-spin text-accent" />
      <p className="text-sm text-fg-muted">Cargando estadísticas…</p>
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
      <span className="grid size-14 place-items-center rounded-2xl bg-danger/10 ring-1 ring-inset ring-danger/30">
        <AlertCircle className="size-7 text-danger" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">No se pudieron cargar las estadísticas</p>
        <p className="text-sm text-fg-muted">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.98]"
      >
        <RefreshCw className="size-4" strokeWidth={2} />
        Reintentar
      </button>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface/70 px-6 py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-surface-2 ring-1 ring-inset ring-line">
        <Inbox className="size-7 text-fg-subtle" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-fg">Sin infracciones en el periodo</p>
        <p className="text-sm text-fg-muted">
          Ajusta los filtros de fecha o espera nuevos registros.
        </p>
      </div>
    </div>
  );
}
