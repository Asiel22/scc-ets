import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Check,
  X,
  Circle,
  AlertCircle,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';

/**
 * Reglas de seguridad de la contraseña (HU002). Son las validaciones
 * "universales": longitud mínima y presencia de mayúscula, minúscula, número y
 * carácter especial. Cada regla expone su propio test para poder mostrarle al
 * usuario, en vivo, exactamente qué le falta.
 */
const PASSWORD_RULES: { id: string; label: string; test: (v: string) => boolean }[] = [
  { id: 'length', label: 'Mínimo 8 caracteres', test: (v) => v.length >= 8 },
  { id: 'uppercase', label: 'Una letra mayúscula (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { id: 'lowercase', label: 'Una letra minúscula (a-z)', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label: 'Un número (0-9)', test: (v) => /\d/.test(v) },
  {
    id: 'special',
    label: 'Un carácter especial (!@#$%…)',
    test: (v) => /[^A-Za-z0-9]/.test(v),
  },
];

/**
 * Pantalla de cambio de contraseña obligatorio (HU002).
 *
 * Valida en el cliente que la nueva contraseña cumpla los criterios de
 * seguridad y coincida con su confirmación. Al guardarla con éxito, destruye la
 * sesión (para forzar un nuevo JWT con `requires_password_change = false`) y
 * regresa al login mostrando un mensaje de éxito.
 */
export default function ChangePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Evaluamos cada regla en cada render para reflejar el estado en vivo.
  const ruleResults = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) })),
    [password],
  );
  const allRulesOk = ruleResults.every((rule) => rule.ok);
  const passwordsMatch = password.length > 0 && password === confirm;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    setError(null);

    if (!allRulesOk) {
      const missing = ruleResults
        .filter((rule) => !rule.ok)
        .map((rule) => rule.label.toLowerCase());
      setError(`A tu contraseña le falta: ${missing.join(', ')}.`);
      return;
    }

    if (!passwordsMatch) {
      setError('Las contraseñas no coinciden. Verifica que sean idénticas.');
      return;
    }

    setLoading(true);
    try {
      await authService.actualizarPassword(password);
      // Guardamos el aviso para mostrarlo tras el redirect. Usamos sessionStorage
      // porque `logout()` recarga la página y perderíamos el estado del router.
      sessionStorage.setItem(
        'scc_flash',
        'Contraseña actualizada, vuelve a iniciar sesión.',
      );
      // Destruye el token y redirige a `/`; el próximo login traerá un JWT
      // nuevo con `requires_password_change = false`.
      authService.logout();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la contraseña. Intenta de nuevo.',
      );
      setLoading(false);
    }
  }

  const showMismatch = confirm.length > 0 && !passwordsMatch;

  return (
    <main className="relative flex min-h-svh w-full items-center justify-center overflow-hidden px-5 py-10 sm:px-6">
      {/* Fondo ambiental — mismos glows radiales que el login para coherencia. */}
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

        <section className="rounded-2xl border border-line bg-surface/70 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          <header className="mb-7 space-y-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
              <ShieldCheck className="size-6 text-accent" strokeWidth={2} />
            </span>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[1.7rem]">
                Cambia tu contraseña
              </h1>
              <p className="text-sm text-fg-muted">
                Por seguridad, define una nueva contraseña antes de continuar.
              </p>
            </div>
          </header>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Field
              id="new-password"
              label="Nueva contraseña"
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
                id="new-password"
                name="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="password-requirements"
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {/* Checklist de requisitos — se actualiza en vivo mientras escribe. */}
            <ul id="password-requirements" className="grid gap-2 sm:grid-cols-2">
              {ruleResults.map((rule) => (
                <Requirement key={rule.id} ok={rule.ok} showAsError={submitted}>
                  {rule.label}
                </Requirement>
              ))}
            </ul>

            <Field
              id="confirm-password"
              label="Confirmar contraseña"
              icon={<Lock className="size-5" strokeWidth={1.75} />}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={
                    showConfirm ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="grid place-items-center rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-fg-muted focus-visible:text-fg-muted focus-visible:outline-none"
                >
                  {showConfirm ? (
                    <EyeOff className="size-5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-5" strokeWidth={1.75} />
                  )}
                </button>
              }
            >
              <input
                id="confirm-password"
                name="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                className="w-full bg-transparent py-3.5 pr-2 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle"
              />
            </Field>

            {showMismatch && (
              <p className="flex items-center gap-1.5 text-sm text-danger">
                <AlertCircle className="size-4 shrink-0" strokeWidth={2} />
                Las contraseñas no coinciden.
              </p>
            )}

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
                  Guardando…
                </>
              ) : (
                <>
                  Guardar contraseña
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>
        </section>

        <p className="mt-8 text-center text-xs text-fg-subtle">
          Uso exclusivo del personal autorizado · SCC © {new Date().getFullYear()}
        </p>
      </div>
    </main>
  );
}

interface RequirementProps {
  ok: boolean;
  /** Cuando el usuario ya intentó enviar, los requisitos sin cumplir van en rojo. */
  showAsError: boolean;
  children: ReactNode;
}

/** Ítem del checklist de requisitos con su indicador de estado. */
function Requirement({ ok, showAsError, children }: RequirementProps) {
  const tone = ok
    ? 'text-emerald-300'
    : showAsError
      ? 'text-danger'
      : 'text-fg-subtle';

  return (
    <li className={`flex items-center gap-2 text-xs ${tone}`}>
      {ok ? (
        <Check className="size-3.5 shrink-0" strokeWidth={2.5} />
      ) : showAsError ? (
        <X className="size-3.5 shrink-0" strokeWidth={2.5} />
      ) : (
        <Circle className="size-3.5 shrink-0" strokeWidth={2} />
      )}
      <span>{children}</span>
    </li>
  );
}

interface FieldProps {
  id: string;
  label: string;
  icon: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}

/** Shell de input con etiqueta, icono principal y control opcional a la derecha. */
function Field({ id, label, icon, trailing, children }: FieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-fg-muted">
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
