import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Cctv,
  Send,
  RefreshCw,
  Copy,
  ExternalLink,
  Car,
  User,
  MapPin,
  Hash,
  Camera,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  semoviService,
  type SemoviInfraccionPayload,
  type SemoviInfraccionResponse,
} from '@/services/semoviService';

const MOTIVO_OPTIONS = [
  'Exceso de velocidad',
  'No respetar señal de alto',
  'Invasión de carril exclusivo',
  'Uso de teléfono al conducir',
] as const;

const DEFAULT_EVIDENCIA_URL = 'https://example.com/evidencia-camara.jpg';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toDatetimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}

function randomSuffix(length = 4): string {
  return Math.random()
    .toString(36)
    .slice(2, 2 + length)
    .toUpperCase();
}

function buildDefaultForm(): FormState {
  return {
    placa_vehiculo: 'CAM-123',
    motivo: MOTIVO_OPTIONS[0],
    edad_conductor: '34',
    camara_id: 'CAM-INSURGENTES-001',
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion_formateada: 'Av. Insurgentes Sur, Ciudad de México',
    capturada_en: toDatetimeLocalValue(new Date()),
    evidencia_url: DEFAULT_EVIDENCIA_URL,
  };
}

interface FormState {
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: string;
  camara_id: string;
  latitud: string;
  longitud: string;
  direccion_formateada: string;
  capturada_en: string;
  evidencia_url: string;
}

function toFolio(id: string | undefined): string {
  if (!id) return '—';
  return id.slice(0, 8).toUpperCase();
}

function buildPayload(form: FormState): SemoviInfraccionPayload {
  const payload: SemoviInfraccionPayload = {
    placa_vehiculo: form.placa_vehiculo.trim().toUpperCase(),
    motivo: form.motivo.trim(),
    latitud: Number(form.latitud),
    longitud: Number(form.longitud),
    camara_id: form.camara_id.trim(),
    capturada_en: fromDatetimeLocalValue(form.capturada_en),
  };

  const edad = Number(form.edad_conductor);
  if (form.edad_conductor.trim() !== '' && Number.isInteger(edad)) {
    payload.edad_conductor = edad;
  }

  if (form.direccion_formateada.trim()) {
    payload.direccion_formateada = form.direccion_formateada.trim();
  }

  if (form.evidencia_url.trim()) {
    payload.evidencia_url = form.evidencia_url.trim();
  }

  return payload;
}

function validateForm(form: FormState): string | null {
  if (!form.placa_vehiculo.trim()) return 'La placa es obligatoria.';
  if (!form.motivo.trim()) return 'El motivo es obligatorio.';
  if (!form.camara_id.trim()) return 'El ID de cámara es obligatorio.';

  if (form.edad_conductor.trim() !== '') {
    const edad = Number(form.edad_conductor);
    if (!Number.isInteger(edad) || edad < 16 || edad > 120) {
      return 'La edad debe estar entre 16 y 120 años.';
    }
  }

  const lat = Number(form.latitud);
  if (Number.isNaN(lat) || lat < -90 || lat > 90) {
    return 'La latitud debe ser un número entre -90 y 90.';
  }

  const lng = Number(form.longitud);
  if (Number.isNaN(lng) || lng < -180 || lng > 180) {
    return 'La longitud debe ser un número entre -180 y 180.';
  }

  if (!form.capturada_en.trim()) {
    return 'La fecha de captura es obligatoria.';
  }

  if (form.evidencia_url.trim()) {
    const url = form.evidencia_url.trim();
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return 'La URL de evidencia debe comenzar con http:// o https://.';
    }
  }

  return null;
}

export default function SemoviSimulatorPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(() => buildDefaultForm());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SemoviInfraccionResponse | null>(null);
  const [lastSuccessfulPayload, setLastSuccessfulPayload] =
    useState<SemoviInfraccionPayload | null>(null);

  function handleLogout() {
    authService.logout();
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleGenerateNewEvent() {
    setForm((prev) => ({
      ...prev,
      placa_vehiculo: `CAM-${randomSuffix(3)}`,
      camara_id: `CAM-INSURGENTES-${randomSuffix(3)}`,
      capturada_en: toDatetimeLocalValue(new Date()),
    }));
    setError(null);
    setResult(null);
  }

  async function submitPayload(payload: SemoviInfraccionPayload) {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await semoviService.registrarInfraccionAutomatica(payload);
      setResult(response);
      setLastSuccessfulPayload(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la infracción automática.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    await submitPayload(buildPayload(form));
  }

  async function handleTestIdempotency() {
    if (!lastSuccessfulPayload) {
      setError('Primero envía un evento exitoso para probar idempotencia.');
      return;
    }
    await submitPayload(lastSuccessfulPayload);
  }

  const infraccion = result?.data.infraccion;
  const placaResult =
    infraccion?.placa_vehiculo ?? lastSuccessfulPayload?.placa_vehiculo ?? '';

  return (
    <div className="min-h-svh w-full">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none active:scale-[0.98]"
            >
              <ArrowLeft className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">Panel admin</span>
            </button>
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
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU011 · Cámaras automáticas
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Simulador SEMOVI
          </h1>
          <p className="text-sm text-fg-muted">
            Simula el envío de una infracción automática desde una cámara externa
            usando API key.
          </p>
        </div>

        <section className="rounded-2xl border border-line bg-surface/70 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            <FormField label="Placa del vehículo *" icon={<Car className="size-4" />}>
            <input
              type="text"
              value={form.placa_vehiculo}
              onChange={(e) => updateField('placa_vehiculo', e.target.value.toUpperCase())}
              className={inputClass}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              required
            />
            </FormField>

            <FormField label="Motivo *" icon={<Cctv className="size-4" />}>
              <select
                value={form.motivo}
                onChange={(e) => updateField('motivo', e.target.value)}
                className={inputClass}
                required
              >
                {MOTIVO_OPTIONS.map((motivo) => (
                  <option key={motivo} value={motivo} className="bg-elevated">
                    {motivo}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Edad del conductor" icon={<User className="size-4" />}>
              <input
                type="number"
                min={16}
                max={120}
                value={form.edad_conductor}
                onChange={(e) => updateField('edad_conductor', e.target.value)}
                className={inputClass}
              />
            </FormField>

            <FormField label="ID de cámara *" icon={<Camera className="size-4" />}>
              <input
                type="text"
                value={form.camara_id}
                onChange={(e) => updateField('camara_id', e.target.value.toUpperCase())}
                className={inputClass}
                required
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Latitud *" icon={<MapPin className="size-4" />}>
                <input
                  type="number"
                  step="any"
                  value={form.latitud}
                  onChange={(e) => updateField('latitud', e.target.value)}
                  className={inputClass}
                  required
                />
              </FormField>
              <FormField label="Longitud *" icon={<MapPin className="size-4" />}>
                <input
                  type="number"
                  step="any"
                  value={form.longitud}
                  onChange={(e) => updateField('longitud', e.target.value)}
                  className={inputClass}
                  required
                />
              </FormField>
            </div>

            <FormField label="Dirección formateada" icon={<MapPin className="size-4" />}>
              <input
                type="text"
                value={form.direccion_formateada}
                onChange={(e) => updateField('direccion_formateada', e.target.value)}
                className={inputClass}
              />
            </FormField>

            <FormField label="Capturada en *" icon={<Hash className="size-4" />}>
              <input
                type="datetime-local"
                value={form.capturada_en}
                onChange={(e) => updateField('capturada_en', e.target.value)}
                className={inputClass}
                required
              />
            </FormField>

            <FormField label="URL de evidencia (opcional)" icon={<ExternalLink className="size-4" />}>
              <input
                type="url"
                value={form.evidencia_url}
                onChange={(e) => updateField('evidencia_url', e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </FormField>

            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                <AlertCircle className="size-4 shrink-0" />
                {error}
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="submit"
                disabled={loading}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Enviando…
                  </>
                ) : (
                  <>
                    <Send className="size-4" strokeWidth={2} />
                    Enviar evento SEMOVI
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleGenerateNewEvent}
                disabled={loading}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent-soft disabled:opacity-60"
              >
                <RefreshCw className="size-4" strokeWidth={2} />
                Generar nuevo evento
              </button>
              <button
                type="button"
                onClick={() => void handleTestIdempotency()}
                disabled={loading || !lastSuccessfulPayload}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Copy className="size-4" strokeWidth={2} />
                Probar idempotencia
              </button>
            </div>
          </form>
        </section>

        {result && (
          <ResultCard
            result={result}
            onViewAdmin={() =>
              navigate(
                placaResult
                  ? `/admin?placa_vehiculo=${encodeURIComponent(placaResult)}`
                  : '/admin',
              )
            }
          />
        )}
      </main>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent-ring';

interface FormFieldProps {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}

function FormField({ label, icon, children }: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-xs font-medium text-fg-muted">
        <span className="text-fg-subtle">{icon}</span>
        {label}
      </label>
      {children}
    </div>
  );
}

interface ResultCardProps {
  result: SemoviInfraccionResponse;
  onViewAdmin: () => void;
}

function ResultCard({ result, onViewAdmin }: ResultCardProps) {
  const { data } = result;
  const infraccion = data.infraccion;
  const isIdempotent = data.idempotente;
  const estatus = infraccion.estatus ?? infraccion.estado ?? '—';

  return (
    <section className="mt-6 rounded-2xl border border-line bg-surface/70 p-5 shadow-xl shadow-black/30 backdrop-blur-xl sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" strokeWidth={2} />
          <div>
            <p className="font-semibold text-fg">
              {isIdempotent
                ? 'Evento SEMOVI ya registrado previamente'
                : 'Infracción automática registrada'}
            </p>
            {result.message && (
              <p className="mt-1 text-sm text-fg-muted">{result.message}</p>
            )}
          </div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
            isIdempotent
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {isIdempotent ? 'Idempotente' : 'Nueva'}
        </span>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <ResultRow label="ID" value={infraccion.id ?? '—'} mono />
        <ResultRow label="Folio corto" value={toFolio(infraccion.id)} mono />
        <ResultRow label="Placa" value={infraccion.placa_vehiculo ?? '—'} />
        <ResultRow label="Motivo" value={infraccion.motivo ?? '—'} />
        <ResultRow
          label="Edad"
          value={
            infraccion.edad_conductor != null
              ? String(infraccion.edad_conductor)
              : 'No registrada'
          }
        />
        <ResultRow label="Cámara" value={data.camara_id || '—'} mono />
        <ResultRow label="Estatus" value={estatus.replace(/_/g, ' ')} />
        <ResultRow
          label="Evidencia registrada"
          value={data.evidencia_registrada ? 'Sí' : 'No'}
        />
      </dl>

      <button
        type="button"
        onClick={onViewAdmin}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold text-fg transition-colors hover:bg-accent/20"
      >
        <ExternalLink className="size-4" strokeWidth={2} />
        Ver en panel admin
      </button>
    </section>
  );
}

interface ResultRowProps {
  label: string;
  value: string;
  mono?: boolean;
}

function ResultRow({ label, value, mono }: ResultRowProps) {
  return (
    <div className="rounded-xl border border-line/60 bg-surface-2/40 px-3 py-2">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className={`mt-0.5 font-medium text-fg ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
