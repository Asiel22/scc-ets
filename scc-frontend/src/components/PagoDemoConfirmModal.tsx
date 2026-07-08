import { useState } from 'react';
import { Loader2, AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  ciudadanoService,
  type PagarLineaDemoResponse,
} from '@/services/ciudadanoService';

interface PagoDemoConfirmModalProps {
  lineaCaptura: string;
  onClose: () => void;
  onSuccess: (result: PagarLineaDemoResponse) => void;
}

export function PagoDemoConfirmModal({
  lineaCaptura,
  onClose,
  onSuccess,
}: PagoDemoConfirmModalProps) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleConfirmar() {
    setConfirmando(true);
    setError(null);

    try {
      const result = await ciudadanoService.pagarLineaDemoCiudadano(lineaCaptura);
      setSuccess(true);
      onSuccess(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo registrar el pago demo.',
      );
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pago-demo-title"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl shadow-black/50">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="pago-demo-title" className="text-lg font-semibold text-fg">
              Confirmar pago
            </p>
            <p className="mt-2 text-sm text-fg-muted">
              Este pago es una simulación para demo ETS.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={confirmando}
            className="rounded-lg p-1 text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="rounded-xl border border-line/60 bg-surface-2/40 px-3 py-2">
          <p className="text-xs text-fg-subtle">Línea de captura</p>
          <p className="font-mono text-sm font-semibold tracking-wide text-fg">
            {lineaCaptura}
          </p>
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

        {success ? (
          <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <CheckCircle2 className="size-4 shrink-0" />
              Pago demo registrado correctamente.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmar()}
              disabled={confirmando}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-accent/20 transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {confirmando ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Procesando…
                </>
              ) : (
                'Confirmar pago demo'
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={confirmando}
              className="w-full rounded-xl px-4 py-2.5 text-sm font-medium text-fg-muted hover:text-fg disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
