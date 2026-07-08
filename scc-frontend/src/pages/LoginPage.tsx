import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IdCard,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';

function normalizeEmployeeBadge(value: string): string {
  return value.trim().toUpperCase();
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [badge, setBadge] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Aviso "de una sola vez" tras acciones que recargan la app (p. ej. el cambio
  // de contraseña de la HU002). Lo leemos y lo limpiamos al montar.
  useEffect(() => {
    const flash = sessionStorage.getItem('scc_flash');
    if (flash) {
      setNotice(flash);
      sessionStorage.removeItem('scc_flash');
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authService.login(normalizeEmployeeBadge(badge), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Credenciales incorrectas o error de red.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-svh w-full items-center justify-center overflow-hidden px-5 py-10 sm:px-6">
      {/* Ambient background — subtle radial glows for depth without noise. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60rem 60rem at 50% -20%, rgba(99,102,241,0.10), transparent 60%), radial-gradient(40rem 40rem at 100% 100%, rgba(99,102,241,0.06), transparent 60%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(60rem 40rem at 50% 0%, #000 30%, transparent 75%)',
        }}
      />

      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center sm:mb-10">
          <Logo />
        </div>

        {/* Card — subtle glassmorphism with a soft diffused shadow. */}
        <section className="rounded-2xl border border-line bg-surface/70 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          <header className="mb-7 space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[1.7rem]">
              Iniciar sesión
            </h1>
            <p className="text-sm text-fg-muted">
              Accede con tu placa de empleado para continuar.
            </p>
          </header>

          {notice && (
            <p
              role="status"
              className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
            >
              <CheckCircle2 className="size-4 shrink-0" strokeWidth={2} />
              {notice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field
              id="badge"
              label="Placa de empleado"
              icon={<IdCard className="size-5" strokeWidth={1.75} />}
            >
              <input
                id="badge"
                name="badge"
                type="text"
                inputMode="text"
                autoComplete="username"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Ej. PLACA-000"
                value={badge}
                onChange={(e) => setBadge(e.target.value.toUpperCase())}
                required
                className="w-full bg-transparent py-3.5 pr-4 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            <Field
              id="password"
              label="Contraseña"
              icon={<Lock className="size-5" strokeWidth={1.75} />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="grid place-items-center rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-fg-muted focus-visible:text-fg-muted focus-visible:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-5" strokeWidth={1.75} />
                  )}
                </button>
              }
            >
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-base font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  Verificando…
                </>
              ) : (
                <>
                  Ingresar
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 space-y-3 text-center">
            <Link
              to="/ciudadano"
              className="inline-flex text-sm font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
            >
              Portal ciudadano
            </Link>
            <p className="text-xs text-fg-subtle">
              Consulta infracciones y avisos por placa.
            </p>
            <div>
              <Link
                to="/pagos"
                className="inline-flex text-sm font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
              >
                Consultar línea de captura
              </Link>
            </div>
            <div>
              <Link
                to="/quejas"
                className="inline-flex text-sm font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
              >
                Seguimiento de quejas
              </Link>
            </div>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-fg-subtle">
          Uso exclusivo del personal autorizado · SCC © {new Date().getFullYear()}
        </p>
      </div>
    </main>
  );
}

interface FieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

/** Labeled input shell with a leading icon and optional trailing control. */
function Field({ id, label, icon, trailing, children }: FieldProps) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-fg-muted"
      >
        {label}
      </label>
      <div className="group relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
        <span className="pointer-events-none absolute left-3.5 text-fg-subtle transition-colors group-focus-within:text-accent">
          {icon}
        </span>
        {children}
        {trailing && <span className="pr-2">{trailing}</span>}
      </div>
    </div>
  );
}