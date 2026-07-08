import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  FileWarning,
  Camera,
  ChevronDown,
  LogOut,
  Send,
  CheckCircle2,
  X,
  Loader2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Siren,
  OctagonAlert,
  Truck,
  Clock,
  ListOrdered,
  Bell,
  BellRing,
  TimerReset,
  MapPin,
  User,
  HandHelping,
  WifiOff,
  CloudOff,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { authService } from '@/services/authService';
import {
  offlineQueueService,
} from '@/services/offlineQueueService';
import {
  errorMessage,
  isNetworkError,
  offlineSyncService,
  shouldQueueOffline,
} from '@/services/offlineSyncService';
import {
  gruasService,
  type EstadoSolicitudGruaData,
  type SolicitarGruaResponse,
} from '@/services/gruasService';
import {
  infraccionesService,
  type Alerta,
} from '@/services/infraccionesService';

/**
 * Promesa alrededor de la API nativa de geolocalización para poder usarla con
 * async/await. Pide la ubicación de alta precisión (GPS del dispositivo).
 */
function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este dispositivo no soporta geolocalización.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
  });
}


const INFRACTION_REASONS = [
  'Parquímetro vencido',
  'Cajón de servicios especiales',
  'Cajón para residentes sin permiso',
  'Estacionamiento en lugar prohibido',
  'Exceso de velocidad',
  'No respetar señal de alto',
  'Invasión de carril exclusivo',
  'Documentación vencida',
  'Uso de teléfono al conducir',
  'No portar cinturón de seguridad',
];

const DRIVER_AGE_MIN = 16;
const DRIVER_AGE_MAX = 120;
const GRUA_MOTIVO_KEYWORDS = [
  'parquímetro',
  'parquimetro',
  'servicios especiales',
  'residente',
  'residentes',
];

/** Contexto de la infracción recién registrada para solicitar grúa. */
interface InfraccionGruaContext {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  latitud: string;
  longitud: string;
  requiere_grua: boolean;
}

/**
 * Regla de negocio para la placa del vehículo:
 * - 6 a 7 caracteres alfanuméricos (los guiones se limpian antes de validar).
 * - Se excluyen I, O, Q (y Ñ, que no cae en A-Z) para evitar confusiones
 *   visuales: A-H, J-N (sin I), P y R-Z (sin O ni Q).
 */
const PLACA_REGEX = /^[A-HJ-NPR-Z0-9]{6,7}$/i;

/** Quita guiones y espacios, y normaliza a mayúsculas. */
function normalizePlaca(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

/**
 * Alerta ya normalizada para pintar en la UI: un mensaje legible y una
 * severidad que decide el color (rojo peligro vs. ámbar advertencia).
 */
type AlertSeverity = 'danger' | 'warning';

interface AlertaView {
  message: string;
  severity: AlertSeverity;
}

// Situaciones que exigen acción física inmediata (grúa / inmovilizador) → rojo.
const DANGER_KEYWORDS = [
  'robo',
  'inmoviliz',
  'asegura',
  'grúa',
  'grua',
  'arrastre',
  'detenc',
  'orden',
];

/** Extrae un texto legible de una alerta (venga como string u objeto). */
function alertaMessage(alerta: Alerta): string {
  if (typeof alerta === 'string') return alerta;
  return (
    alerta.mensaje ||
    alerta.descripcion ||
    alerta.tipo ||
    'Alerta de seguridad del vehículo'
  );
}

/**
 * Deriva la severidad. Priorizamos el campo explícito del backend
 * (nivel/severidad/gravedad); si no viene, la inferimos por palabras clave.
 * Ante la duda, marcamos peligro: es más seguro sobre-avisar al oficial.
 */
function alertaSeverity(alerta: Alerta): AlertSeverity {
  const explicit =
    typeof alerta === 'object'
      ? String(
          alerta.nivel ?? alerta.severidad ?? alerta.gravedad ?? '',
        ).toLowerCase()
      : '';

  if (['baja', 'media', 'advertencia', 'warning', 'low', 'medium'].includes(explicit))
    return 'warning';
  if (
    ['alta', 'critica', 'crítica', 'critical', 'high', 'peligro', 'danger'].includes(
      explicit,
    )
  )
    return 'danger';

  const text = alertaMessage(alerta).toLowerCase();
  if (DANGER_KEYWORDS.some((keyword) => text.includes(keyword))) return 'danger';
  // Adeudos "a secas" (sin inmovilizador) son relevantes, pero menos urgentes.
  if (text.includes('adeudo')) return 'warning';
  return 'danger';
}

function toAlertaView(alerta: Alerta): AlertaView {
  return {
    message: alertaMessage(alerta),
    severity: alertaSeverity(alerta),
  };
}

/**
 * Determina si la infracción amerita grúa: alerta crítica del backend o motivo
 * de alta prioridad (parquímetros, cajones especiales/residentes).
 */
function computeRequiereGrua(alertas: AlertaView[], motivo: string): boolean {
  if (alertas.some((alerta) => alerta.severity === 'danger')) return true;

  const motivoLower = motivo.toLowerCase();
  return GRUA_MOTIVO_KEYWORDS.some((keyword) => motivoLower.includes(keyword));
}

/** Formatea ISO8601 a fecha/hora corta en español. */
function formatFecha(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Pluraliza minutos correctamente: "1 minuto" vs "X minutos". */
function formatMinutes(value: number): string {
  const label = value === 1 ? 'minuto' : 'minutos';
  return `${value} ${label}`;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [plate, setPlate] = useState('');
  const [reason, setReason] = useState('');
  const [driverAge, setDriverAge] = useState('');
  const [driverAgeTouched, setDriverAgeTouched] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // Alertas de seguridad del vehículo devueltas por el backend al registrar
  // (robo, adeudos, ameritar inmovilizador…). Guían la acción del oficial.
  const [alertas, setAlertas] = useState<AlertaView[]>([]);
  // Cuando el texto se sincroniza pero la evidencia falla, guardamos el folio y
  // el archivo para poder reintentar sólo la subida de la foto.
  const [pendingEvidencia, setPendingEvidencia] = useState<{
    id: string;
    file: File;
  } | null>(null);
  // HU003: contexto de la infracción recién creada para solicitar grúa.
  const [infraccionGrua, setInfraccionGrua] =
    useState<InfraccionGruaContext | null>(null);
  const [gruaLoading, setGruaLoading] = useState(false);
  const [gruaError, setGruaError] = useState<string | null>(null);
  const [gruaResult, setGruaResult] =
    useState<SolicitarGruaResponse['data'] | null>(null);
  // HU004: seguimiento y recordatorio de la solicitud de grúa.
  const [gruaEstado, setGruaEstado] = useState<EstadoSolicitudGruaData | null>(
    null,
  );
  const [gruaEstadoLoading, setGruaEstadoLoading] = useState(false);
  const [gruaEstadoError, setGruaEstadoError] = useState<string | null>(null);
  const [recordatorioLoading, setRecordatorioLoading] = useState(false);
  const [recordatorioError, setRecordatorioError] = useState<string | null>(null);
  const [recordatorioSuccess, setRecordatorioSuccess] = useState<string | null>(
    null,
  );
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<{
    message: string;
    folio: string;
  } | null>(null);
  const [lastKnownPosition, setLastKnownPosition] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const solicitudGruaId = gruaResult?.solicitud.id ?? null;

  function handleLogout() {
    authService.logout();
  }

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      setPhoto(URL.createObjectURL(file));
    }
  }

  function resetForm() {
    setPlate('');
    setReason('');
    setDriverAge('');
    setDriverAgeTouched(false);
    setPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function refreshPendingCount() {
    try {
      const count = await offlineQueueService.contarPendientes();
      setPendingCount(count);
    } catch {
      // IndexedDB puede no estar disponible en algunos contextos.
    }
  }

  async function saveToOfflineQueue(
    coords: { latitude: number; longitude: number },
    file: File,
    offlineSyncId: string,
  ) {
    // Copia defensiva del Blob: en iOS Safari el File del input puede invalidarse.
    const fotoBlob = file.slice(0, file.size, file.type || 'image/jpeg');

    await offlineQueueService.guardarInfraccionPendiente({
      id: offlineSyncId,
      placa_vehiculo: normalizePlaca(plate),
      motivo: reason,
      edad_conductor: Number(driverAge),
      latitud: coords.latitude,
      longitud: coords.longitude,
      foto: fotoBlob,
      foto_nombre: file.name || 'evidencia.jpg',
      foto_tipo: file.type || 'image/jpeg',
      created_at: new Date().toISOString(),
      status: 'pendiente',
      error: null,
      backend_infraccion_id: null,
      evidencia_subida: false,
    });
    await refreshPendingCount();
  }

  async function queueOfflineAfterFailure(
    offlineSyncId: string,
    file: File,
    position: { latitude: number; longitude: number } | null,
    noticeMessage: string,
  ): Promise<boolean> {
    try {
      let coords = position ?? lastKnownPosition;
      if (!coords) {
        const geo = await getCurrentPosition();
        coords = {
          latitude: geo.coords.latitude,
          longitude: geo.coords.longitude,
        };
        setLastKnownPosition(coords);
      }

      await saveToOfflineQueue(coords, file, offlineSyncId);
      showOfflineQueued(offlineSyncId, noticeMessage);
      return true;
    } catch {
      return false;
    }
  }

  function showOfflineQueued(offlineSyncId: string, message: string) {
    resetForm();
    setSuccess(false);
    setOfflineNotice({
      message,
      folio: offlineSyncId.slice(0, 8).toUpperCase(),
    });
  }

  async function resolvePosition(isOffline: boolean) {
    try {
      const position = await getCurrentPosition();
      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setLastKnownPosition(coords);
      return coords;
    } catch (err) {
      if (isOffline && lastKnownPosition) {
        return lastKnownPosition;
      }
      throw err;
    }
  }

  async function handleSyncNow() {
    if (!isOnline || syncLoading) return;

    setSyncLoading(true);
    setSyncMessage(null);
    setError(null);

    try {
      const result = await offlineSyncService.syncPendingInfracciones();
      await refreshPendingCount();

      if (result.sincronizadas > 0) {
        setSyncMessage(
          `Se sincronizaron ${result.sincronizadas} infracción${result.sincronizadas === 1 ? '' : 'es'} pendiente${result.sincronizadas === 1 ? '' : 's'}.`,
        );
      } else if (result.errores > 0) {
        setError(
          'No se pudieron sincronizar algunas infracciones. Revisa tu conexión e inténtalo de nuevo.',
        );
      } else {
        setSyncMessage('No hay infracciones pendientes por sincronizar.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar la cola offline.',
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    setOfflineNotice(null);
    setSyncMessage(null);
    setAlertas([]);
    setPendingEvidencia(null);
    setInfraccionGrua(null);
    setGruaError(null);
    setGruaResult(null);
    setGruaEstado(null);
    setGruaEstadoError(null);
    setRecordatorioError(null);
    setRecordatorioSuccess(null);

    // La foto vive como URL temporal (preview), pero el archivo real lo
    // leemos directo del input para poder enviarlo como Blob en el multipart.
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setError('Adjunta la evidencia fotográfica antes de registrar.');
      return;
    }

    // ID de deduplicación offline; lo usamos también para casar la infracción
    // creada en la respuesta del backend.
    const offlineSyncId = crypto.randomUUID();
    const isOffline = !navigator.onLine;

    setLoading(true);

    let position: { latitude: number; longitude: number } | null = null;

    try {
      if (isOffline) {
        setStatusText('Guardando localmente…');
      }

      position = await resolvePosition(isOffline);

      if (isOffline) {
        await saveToOfflineQueue(position, file, offlineSyncId);
        showOfflineQueued(
          offlineSyncId,
          'Sin conexión. La infracción quedó guardada y se sincronizará cuando vuelva internet.',
        );
        return;
      }

      // Paso 1: registrar los datos de la infracción y detonar alertas.
      setStatusText('Registrando datos…');
      const syncResult = await infraccionesService.syncInfracciones({
        placa_vehiculo: normalizedPlate,
        motivo: reason,
        // El backend espera las coordenadas como string.
        latitud: position.latitude.toString(),
        longitud: position.longitude.toString(),
        offline_sync_id: offlineSyncId,
        edad_conductor: Number(driverAge),
      });

      // HU001: si el backend detonó alertas (robo, adeudos, inmovilizador…),
      // las capturamos de inmediato para avisar al oficial. Lo hacemos aquí,
      // antes de subir la foto, para que la alerta se muestre aunque la
      // evidencia falle: la seguridad del oficial no depende de esa subida.
      const alertasViews = (syncResult.data.alertas ?? []).map(toAlertaView);
      setAlertas(alertasViews);

      // Casamos por offline_sync_id el registro creado para leer su id real.
      const infraccionId = syncResult.data.sincronizadas.find(
        (item) => item.offline_sync_id === offlineSyncId,
      )?.id;

      if (!infraccionId) {
        throw new Error(
          'La infracción se registró, pero no se recibió su folio para adjuntar la evidencia.',
        );
      }

      // HU003: guardamos el contexto para solicitar grúa aunque falle la foto.
      setInfraccionGrua({
        id: infraccionId,
        placa_vehiculo: normalizedPlate,
        motivo: reason,
        latitud: position.latitude.toString(),
        longitud: position.longitude.toString(),
        requiere_grua: computeRequiereGrua(alertasViews, reason),
      });

      // Paso 2: subir la evidencia fotográfica a la infracción recién creada.
      // Si esto falla, el texto YA quedó registrado: ofrecemos reintentar la foto.
      try {
        setStatusText('Subiendo evidencia…');
        await infraccionesService.uploadEvidencia(infraccionId, file);
        resetForm();
        setSuccess(true);
      } catch (uploadErr) {
        if (shouldQueueOffline(uploadErr) || isNetworkError(uploadErr)) {
          await saveToOfflineQueue(position, file, offlineSyncId);
          await offlineQueueService.actualizarPendiente(offlineSyncId, {
            backend_infraccion_id: infraccionId,
            status: 'pendiente',
          });
          showOfflineQueued(
            offlineSyncId,
            'No se pudo conectar. Guardamos la infracción localmente para sincronizarla después.',
          );
          setInfraccionGrua(null);
          setAlertas([]);
          return;
        }

        resetForm();
        setPendingEvidencia({ id: infraccionId, file });
      }
    } catch (err) {
      const rawMessage = errorMessage(err).toLowerCase();
      const looksLikeNetworkFailure =
        shouldQueueOffline(err) ||
        rawMessage.includes('load failed') ||
        rawMessage.includes('failed to fetch');

      if (
        err instanceof GeolocationPositionError &&
        !lastKnownPosition &&
        !looksLikeNetworkFailure
      ) {
        setError(
          'No pudimos obtener tu ubicación. Activa el GPS y concede permisos de ubicación.',
        );
      } else if (looksLikeNetworkFailure) {
        const saved = await queueOfflineAfterFailure(
          offlineSyncId,
          file,
          position,
          !navigator.onLine
            ? 'Sin conexión. La infracción quedó guardada y se sincronizará cuando vuelva internet.'
            : 'No se pudo conectar. Guardamos la infracción localmente para sincronizarla después.',
        );
        if (!saved) {
          setError(
            'No se pudo conectar ni guardar la infracción en este dispositivo. Verifica GPS y permisos de almacenamiento.',
          );
        }
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al registrar la infracción.',
        );
      }
    } finally {
      setLoading(false);
      setStatusText('');
    }
  }

  /** Consulta el estado operativo y el recordatorio de la solicitud (HU004). */
  async function cargarEstadoGrua(solicitudId: string) {
    setGruaEstadoLoading(true);
    setGruaEstadoError(null);
    try {
      const response = await gruasService.obtenerEstadoSolicitud(solicitudId);
      setGruaEstado(response.data);
    } catch (err) {
      setGruaEstadoError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el estado de la grúa.',
      );
    } finally {
      setGruaEstadoLoading(false);
    }
  }

  /** Activa el recordatorio de 2 horas para la solicitud (HU004). */
  async function activarRecordatorioGrua(solicitudId: string) {
    setRecordatorioLoading(true);
    setRecordatorioError(null);
    setRecordatorioSuccess(null);
    try {
      const response = await gruasService.activarRecordatorio(solicitudId, 120);
      setRecordatorioSuccess(response.data.notificacion.mensaje);
      await cargarEstadoGrua(solicitudId);
    } catch (err) {
      setRecordatorioError(
        err instanceof Error
          ? err.message
          : 'No se pudo activar el recordatorio.',
      );
    } finally {
      setRecordatorioLoading(false);
    }
  }

  // HU004: al tener solicitud.id, cargamos el estado automáticamente.
  useEffect(() => {
    if (!solicitudGruaId) return;
    void cargarEstadoGrua(solicitudGruaId);
  }, [solicitudGruaId]);

  // Precalentar ubicación para poder registrar offline si se pierde la señal.
  useEffect(() => {
    if (!('geolocation' in navigator)) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLastKnownPosition({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {},
      {
        enableHighAccuracy: false,
        maximumAge: 60_000,
        timeout: 8_000,
      },
    );
  }, []);

  // Cola offline: contador inicial, auto-sync al recuperar conexión.
  useEffect(() => {
    void refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      void (async () => {
        try {
          const result = await offlineSyncService.syncPendingInfracciones();
          await refreshPendingCount();
          if (result.sincronizadas > 0) {
            setSyncMessage(
              `Se sincronizaron ${result.sincronizadas} infracción${result.sincronizadas === 1 ? '' : 'es'} pendiente${result.sincronizadas === 1 ? '' : 's'}.`,
            );
          }
        } catch (err) {
          if (
            err instanceof Error &&
            err.message.includes('Sesión expirada')
          ) {
            setError(err.message);
          }
        }
      })();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // HU004: polling cada 60 s mientras el recordatorio no haya vencido.
  useEffect(() => {
    if (!solicitudGruaId) return;
    if (gruaEstado?.recordatorio.vencido) return;

    const interval = setInterval(() => {
      void cargarEstadoGrua(solicitudGruaId);
    }, 60_000);

    return () => clearInterval(interval);
  }, [solicitudGruaId, gruaEstado?.recordatorio.vencido]);

  /** Solicita grúa para la infracción recién registrada (HU003). */
  async function handleSolicitarGrua() {
    if (!infraccionGrua) return;

    setGruaError(null);
    setGruaResult(null);
    setGruaEstado(null);
    setGruaEstadoError(null);
    setRecordatorioError(null);
    setRecordatorioSuccess(null);
    setGruaLoading(true);

    try {
      const response = await gruasService.solicitarGrua({
        infraccion_id: infraccionGrua.id,
        latitud: infraccionGrua.latitud,
        longitud: infraccionGrua.longitud,
        tipo_infraccion: infraccionGrua.motivo,
      });
      setGruaResult(response.data);
    } catch (err) {
      setGruaError(
        err instanceof Error
          ? err.message
          : 'No se pudo solicitar la grúa. Intenta de nuevo.',
      );
    } finally {
      setGruaLoading(false);
    }
  }

  /** Reintenta subir SÓLO la evidencia de una infracción ya registrada. */
  async function handleRetryEvidencia() {
    if (!pendingEvidencia) return;
    setError(null);
    setLoading(true);
    setStatusText('Subiendo evidencia…');
    try {
      await infraccionesService.uploadEvidencia(
        pendingEvidencia.id,
        pendingEvidencia.file,
      );
      setPendingEvidencia(null);
      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir la evidencia. Intenta de nuevo.',
      );
    } finally {
      setLoading(false);
      setStatusText('');
    }
  }

  const normalizedPlate = normalizePlaca(plate);
  const isPlateValid = PLACA_REGEX.test(normalizedPlate);
  // Sólo mostramos el error cuando el usuario ya escribió algo inválido.
  const showPlateError = plate.trim().length > 0 && !isPlateValid;

  const parsedDriverAge = Number(driverAge);
  const isDriverAgeValid =
    driverAge.trim() !== '' &&
    Number.isInteger(parsedDriverAge) &&
    parsedDriverAge >= DRIVER_AGE_MIN &&
    parsedDriverAge <= DRIVER_AGE_MAX;
  const showDriverAgeRequired = driverAgeTouched && driverAge.trim() === '';
  const showDriverAgeRangeError =
    driverAge.trim() !== '' &&
    (!Number.isInteger(parsedDriverAge) ||
      parsedDriverAge < DRIVER_AGE_MIN ||
      parsedDriverAge > DRIVER_AGE_MAX);

  const canSubmit =
    Boolean(isPlateValid && reason && photo && isDriverAgeValid) && !loading;

  return (
    <div className="min-h-svh w-full">
      <Header onLogout={handleLogout} />

      <main className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU001
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            Captura de infracción
          </h1>
          <p className="text-sm text-fg-muted">
            Registra la falta y adjunta la evidencia fotográfica.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/apoyo')}
          className="mb-6 flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/40 px-4 py-3.5 text-left transition-colors hover:border-accent/40 hover:bg-accent-soft focus-visible:outline-none active:scale-[0.99]"
        >
          <span className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent/15 ring-1 ring-inset ring-accent/30">
              <HandHelping className="size-5 text-accent" strokeWidth={2} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-fg">
                Solicitudes de apoyo
              </span>
              <span className="block text-xs text-fg-muted">
                HU005 · Apoyo a Medio Ambiente
              </span>
            </span>
          </span>
          <span className="text-xs font-medium text-accent">Ver →</span>
        </button>

        {(!isOnline || pendingCount > 0 || syncMessage) && (
          <section
            aria-live="polite"
            className="mb-4 space-y-3 rounded-2xl border border-line bg-surface/70 p-4 shadow-lg shadow-black/20 sm:p-5"
          >
            {!isOnline && (
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 ring-1 ring-inset ring-amber-500/30">
                  <WifiOff className="size-5 text-amber-400" strokeWidth={2} />
                </span>
                <div className="space-y-1.5">
                  <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-amber-200 uppercase">
                    Sin conexión
                  </span>
                  <p className="text-sm text-fg-muted">
                    Las infracciones se guardarán en este dispositivo y se
                    enviarán al recuperar internet.
                  </p>
                </div>
              </div>
            )}

            {pendingCount > 0 && (
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-sm font-medium text-fg">
                  <CloudOff className="size-4 shrink-0 text-amber-400" />
                  Pendientes por sincronizar: {pendingCount}
                </p>
                <button
                  type="button"
                  onClick={() => void handleSyncNow()}
                  disabled={!isOnline || syncLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent/15 px-4 py-2 text-sm font-semibold text-fg transition-colors hover:bg-accent/25 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {syncLoading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Sincronizando…
                    </>
                  ) : (
                    <>
                      <RefreshCw className="size-4" strokeWidth={2} />
                      Sincronizar ahora
                    </>
                  )}
                </button>
              </div>
            )}

            {syncMessage && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm font-medium text-fg"
              >
                <CheckCircle2 className="size-5 shrink-0 text-accent" />
                {syncMessage}
              </p>
            )}

            <p className="text-xs text-fg-subtle">
              Las infracciones pendientes se almacenan únicamente en este
              dispositivo hasta sincronizarse.
            </p>
          </section>
        )}

        <section className="rounded-2xl border border-line bg-surface/70 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Placa del vehículo */}
            <div className="space-y-2">
              <label
                htmlFor="plate"
                className="block text-sm font-medium text-fg-muted"
              >
                Placa del vehículo
              </label>
              <div
                className={`group relative flex items-center rounded-xl border bg-surface-2/60 transition-colors focus-within:ring-2 ${
                  showPlateError
                    ? 'border-danger/50 focus-within:border-danger/60 focus-within:ring-danger/30'
                    : 'border-line focus-within:border-accent/60 focus-within:ring-accent-ring'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-3.5 transition-colors ${
                    showPlateError
                      ? 'text-danger'
                      : 'text-fg-subtle group-focus-within:text-accent'
                  }`}
                >
                  <Car className="size-5" strokeWidth={1.75} />
                </span>
                <input
                  id="plate"
                  name="plate"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Ej. ABC-123-D"
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  required
                  aria-invalid={showPlateError}
                  aria-describedby={showPlateError ? 'plate-error' : undefined}
                  className="w-full bg-transparent py-3.5 pr-4 pl-11 text-base tracking-wider text-fg uppercase outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-fg-subtle"
                />
              </div>
              {showPlateError && (
                <p id="plate-error" className="text-xs text-danger">
                  Formato inválido. Usa 6-7 caracteres sin I, O, Q, Ñ.
                </p>
              )}
            </div>

            {/* Motivo de infracción */}
            <div className="space-y-2">
              <label
                htmlFor="reason"
                className="block text-sm font-medium text-fg-muted"
              >
                Motivo de infracción
              </label>
              <div className="group relative flex items-center rounded-xl border border-line bg-surface-2/60 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent-ring">
                <span className="pointer-events-none absolute left-3.5 text-fg-subtle transition-colors group-focus-within:text-accent">
                  <FileWarning className="size-5" strokeWidth={1.75} />
                </span>
                <select
                  id="reason"
                  name="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  className={`w-full appearance-none bg-transparent py-3.5 pr-10 pl-11 text-base outline-none ${
                    reason ? 'text-fg' : 'text-fg-subtle'
                  }`}
                >
                  <option value="" disabled>
                    Selecciona un motivo
                  </option>
                  {INFRACTION_REASONS.map((item) => (
                    <option key={item} value={item} className="bg-elevated text-fg">
                      {item}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3.5 text-fg-subtle">
                  <ChevronDown className="size-5" strokeWidth={1.75} />
                </span>
              </div>
            </div>

            {/* Edad del conductor */}
            <div className="space-y-2">
              <label
                htmlFor="driverAge"
                className="block text-sm font-medium text-fg-muted"
              >
                Edad del conductor
              </label>
              <div
                className={`group relative flex items-center rounded-xl border bg-surface-2/60 transition-colors focus-within:ring-2 ${
                  showDriverAgeRequired || showDriverAgeRangeError
                    ? 'border-danger/50 focus-within:border-danger/60 focus-within:ring-danger/30'
                    : 'border-line focus-within:border-accent/60 focus-within:ring-accent-ring'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-3.5 transition-colors ${
                    showDriverAgeRequired || showDriverAgeRangeError
                      ? 'text-danger'
                      : 'text-fg-subtle group-focus-within:text-accent'
                  }`}
                >
                  <User className="size-5" strokeWidth={1.75} />
                </span>
                <input
                  id="driverAge"
                  name="driverAge"
                  type="number"
                  inputMode="numeric"
                  min={DRIVER_AGE_MIN}
                  max={DRIVER_AGE_MAX}
                  placeholder="Ej. 32"
                  value={driverAge}
                  onChange={(e) => setDriverAge(e.target.value)}
                  onBlur={() => setDriverAgeTouched(true)}
                  required
                  aria-invalid={showDriverAgeRequired || showDriverAgeRangeError}
                  aria-describedby={
                    showDriverAgeRequired
                      ? 'driver-age-required'
                      : showDriverAgeRangeError
                        ? 'driver-age-range'
                        : undefined
                  }
                  className="w-full bg-transparent py-3.5 pr-4 pl-11 text-base text-fg outline-none placeholder:text-fg-subtle [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
              </div>
              {showDriverAgeRequired && (
                <p id="driver-age-required" className="text-xs text-danger">
                  La edad del conductor es obligatoria.
                </p>
              )}
              {showDriverAgeRangeError && (
                <p id="driver-age-range" className="text-xs text-danger">
                  Ingresa una edad válida entre {DRIVER_AGE_MIN} y {DRIVER_AGE_MAX} años.
                </p>
              )}
            </div>

            {/* Captura de evidencia */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-fg-muted">
                Evidencia fotográfica
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />

              {photo ? (
                <div className="relative overflow-hidden rounded-xl border border-line">
                  <img
                    src={photo}
                    alt="Evidencia capturada"
                    className="aspect-video w-full object-cover"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-fg backdrop-blur-sm">
                    <CheckCircle2 className="size-3.5 text-accent" />
                    Evidencia lista
                  </div>
                  <div className="absolute right-2 bottom-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-fg backdrop-blur-sm transition-colors hover:bg-black/80"
                    >
                      Reemplazar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      aria-label="Quitar evidencia"
                      className="grid place-items-center rounded-lg bg-black/60 p-1.5 text-fg backdrop-blur-sm transition-colors hover:bg-black/80"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-2/40 px-4 py-10 text-center transition-colors hover:border-accent/50 hover:bg-accent-soft active:scale-[0.99]"
                >
                  <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft ring-1 ring-inset ring-accent-ring">
                    <Camera className="size-7 text-accent" strokeWidth={1.75} />
                  </span>
                  <span className="space-y-0.5">
                    <span className="block text-base font-semibold text-fg">
                      Capturar evidencia
                    </span>
                    <span className="block text-sm text-fg-muted">
                      Toca para abrir la cámara
                    </span>
                  </span>
                </button>
              )}
            </div>

            {alertas.length > 0 && <CriticalAlertCard alertas={alertas} />}

            {infraccionGrua && (
              <GruaRequestCard
                context={infraccionGrua}
                loading={gruaLoading}
                error={gruaError}
                result={gruaResult}
                onSolicitar={handleSolicitarGrua}
                seguimiento={
                  solicitudGruaId ? (
                    <GruaSeguimientoCard
                      solicitudId={solicitudGruaId}
                      estado={gruaEstado}
                      loading={gruaEstadoLoading}
                      error={gruaEstadoError}
                      recordatorioLoading={recordatorioLoading}
                      recordatorioError={recordatorioError}
                      recordatorioSuccess={recordatorioSuccess}
                      onActualizar={() => cargarEstadoGrua(solicitudGruaId)}
                      onActivarRecordatorio={() =>
                        activarRecordatorioGrua(solicitudGruaId)
                      }
                    />
                  ) : null
                }
              />
            )}

            {success && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm font-medium text-fg"
              >
                <CheckCircle2 className="size-5 shrink-0 text-accent" />
                Infracción registrada y sincronizada con la nube.
              </p>
            )}

            {offlineNotice && (
              <div
                role="status"
                className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-100"
              >
                <p className="flex items-start gap-2">
                  <CloudOff className="mt-0.5 size-5 shrink-0 text-amber-400" />
                  <span>{offlineNotice.message}</span>
                </p>
                <p className="pl-7 text-xs font-medium tracking-wide text-amber-200/90 uppercase">
                  Folio local: {offlineNotice.folio}
                </p>
              </div>
            )}

            {pendingEvidencia && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-200"
              >
                <p className="flex items-start gap-2">
                  <AlertTriangle className="size-5 shrink-0 text-amber-400" />
                  <span>
                    Infracción registrada (Folio: {pendingEvidencia.id}), pero
                    falló la subida de evidencia. Reintenta enviar la foto.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={handleRetryEvidencia}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 py-2.5 text-sm font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {statusText || 'Reintentando…'}
                    </>
                  ) : (
                    <>
                      <RefreshCw className="size-4" strokeWidth={2} />
                      Reintentar envío de evidencia
                    </>
                  )}
                </button>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
              >
                <AlertCircle className="size-5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-4 text-base font-semibold text-white shadow-lg shadow-accent/25 transition-all hover:bg-accent-hover focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" />
                  {statusText || 'Procesando…'}
                </>
              ) : (
                <>
                  <Send className="size-5" strokeWidth={2} />
                  Registrar infracción
                </>
              )}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

interface GruaRequestCardProps {
  context: InfraccionGruaContext;
  loading: boolean;
  error: string | null;
  result: SolicitarGruaResponse['data'] | null;
  onSolicitar: () => void;
  seguimiento?: React.ReactNode;
}

/**
 * Tarjeta de solicitud de grúa (HU003). Aparece tras registrar la infracción
 * y permite al oficial pedir grúa con los datos ya capturados.
 */
function GruaRequestCard({
  context,
  loading,
  error,
  result,
  onSolicitar,
  seguimiento,
}: GruaRequestCardProps) {
  const isUrgent = context.requiere_grua;

  return (
    <div
      className={`space-y-4 rounded-xl border p-4 shadow-lg backdrop-blur-sm sm:p-5 ${
        isUrgent
          ? 'border-orange-500/40 bg-orange-500/10 shadow-orange-500/10'
          : 'border-line bg-surface-2/40 shadow-black/20'
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${
            isUrgent
              ? 'bg-orange-500/15 ring-orange-500/40'
              : 'bg-accent-soft ring-accent-ring'
          }`}
        >
          {isUrgent ? (
            <AlertTriangle className="size-6 text-orange-400" strokeWidth={2} />
          ) : (
            <Truck className="size-6 text-accent" strokeWidth={2} />
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU003 · Grúa
          </p>
          <h2 className="text-base font-semibold tracking-tight text-fg">
            {isUrgent
              ? 'Esta infracción puede requerir grúa'
              : 'Solicitud de grúa opcional'}
          </h2>
          <p className="text-sm text-fg-muted">
            Placa{' '}
            <span className="font-semibold tracking-wide text-fg">
              {context.placa_vehiculo}
            </span>{' '}
            · {context.motivo}
          </p>
        </div>
      </div>

      {result ? (
        <div
          role="status"
          className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="size-5 shrink-0" strokeWidth={2} />
            Solicitud de grúa registrada
          </p>
          <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
            <GruaDetail
              icon={<Clock className="size-4" strokeWidth={2} />}
              label="Estado"
              value={result.solicitud.estatus}
            />
            <GruaDetail
              icon={<AlertTriangle className="size-4" strokeWidth={2} />}
              label="Prioridad"
              value={result.prioridad_label}
            />
            <GruaDetail
              icon={<ListOrdered className="size-4" strokeWidth={2} />}
              label="Posición en cola"
              value={String(result.posicion_en_cola)}
            />
            <GruaDetail
              icon={<Truck className="size-4" strokeWidth={2} />}
              label="Total en cola"
              value={String(result.total_en_cola)}
            />
          </dl>
          {seguimiento}
        </div>
      ) : (
        <>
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
            type="button"
            onClick={onSolicitar}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 py-3 text-sm font-semibold text-fg transition-all hover:bg-accent/20 focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="size-5 animate-spin" />
                Solicitando grúa…
              </>
            ) : (
              <>
                <Truck className="size-5" strokeWidth={2} />
                Solicitar grúa
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
}

interface GruaDetailProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function GruaDetail({ icon, label, value }: GruaDetailProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line/60 bg-surface/50 px-3 py-2">
      <span className="text-fg-subtle">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-fg-subtle">{label}</dt>
        <dd className="font-medium capitalize text-fg">{value}</dd>
      </div>
    </div>
  );
}

interface GruaSeguimientoCardProps {
  solicitudId: string;
  estado: EstadoSolicitudGruaData | null;
  loading: boolean;
  error: string | null;
  recordatorioLoading: boolean;
  recordatorioError: string | null;
  recordatorioSuccess: string | null;
  onActualizar: () => void;
  onActivarRecordatorio: () => void;
}

/**
 * Panel de seguimiento de grúa (HU004). Se muestra debajo del éxito de HU003
 * y permite consultar estado, retrasos y activar el recordatorio de 2 horas.
 */
function GruaSeguimientoCard({
  estado,
  loading,
  error,
  recordatorioLoading,
  recordatorioError,
  recordatorioSuccess,
  onActualizar,
  onActivarRecordatorio,
}: GruaSeguimientoCardProps) {
  const isRetrasada =
    estado?.seguimiento.estatus_operativo.toLowerCase() === 'retrasada';

  return (
    <div className="mt-4 space-y-4 border-t border-emerald-500/20 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            HU004 · Seguimiento
          </p>
          <h3 className="text-sm font-semibold text-fg">
            Estado de la solicitud de grúa
          </h3>
        </div>
        <button
          type="button"
          onClick={onActualizar}
          disabled={loading}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`size-3.5 ${loading ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          Actualizar
        </button>
      </div>

      {loading && !estado && (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Loader2 className="size-4 animate-spin" />
          Consultando seguimiento…
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      {estado && (
        <>
          {isRetrasada && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 text-sm text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
              <span>
                La grúa lleva más de{' '}
                {formatMinutes(estado.seguimiento.umbral_recordatorio_minutos)} sin
                llegar. Considera activar un recordatorio de seguimiento.
              </span>
            </div>
          )}

          <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
            <SeguimientoMetric
              icon={<Clock className="size-4" strokeWidth={2} />}
              label="Estado operativo"
              value={estado.seguimiento.estatus_operativo}
            />
            <SeguimientoMetric
              icon={<TimerReset className="size-4" strokeWidth={2} />}
              label="Minutos transcurridos"
              value={formatMinutes(estado.seguimiento.minutos_transcurridos)}
            />
            <SeguimientoMetric
              icon={<Bell className="size-4" strokeWidth={2} />}
              label="Umbral recordatorio"
              value={formatMinutes(estado.seguimiento.umbral_recordatorio_minutos)}
            />
            <SeguimientoMetric
              icon={<Truck className="size-4" strokeWidth={2} />}
              label="Estatus solicitud"
              value={estado.solicitud.estatus}
            />
          </dl>

          {estado.infraccion.direccion_formateada && (
            <p className="flex items-start gap-2 text-sm text-fg-muted">
              <MapPin className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} />
              <span>{estado.infraccion.direccion_formateada}</span>
            </p>
          )}

          <RecordatorioStatus
            recordatorio={estado.recordatorio}
            loading={recordatorioLoading}
            error={recordatorioError}
            success={recordatorioSuccess}
            onActivar={onActivarRecordatorio}
          />
        </>
      )}
    </div>
  );
}

interface SeguimientoMetricProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function SeguimientoMetric({ icon, label, value }: SeguimientoMetricProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line/60 bg-surface/50 px-3 py-2">
      <span className="text-fg-subtle">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-fg-subtle">{label}</dt>
        <dd className="font-medium capitalize text-fg">{value}</dd>
      </div>
    </div>
  );
}

interface RecordatorioStatusProps {
  recordatorio: EstadoSolicitudGruaData['recordatorio'];
  loading: boolean;
  error: string | null;
  success: string | null;
  onActivar: () => void;
}

/** Bloque de estado y acciones del recordatorio de 2 horas (HU004). */
function RecordatorioStatus({
  recordatorio,
  loading,
  error,
  success,
  onActivar,
}: RecordatorioStatusProps) {
  if (recordatorio.vencido) {
    return (
      <div
        role="alert"
        className="space-y-2 rounded-xl border border-orange-500/40 bg-orange-500/10 px-4 py-3.5"
      >
        <p className="flex items-start gap-2 text-sm font-medium text-orange-200">
          <BellRing className="mt-0.5 size-4 shrink-0 text-orange-400" />
          Recordatorio finalizado. Revisa la ubicación de la infracción y vuelve a
          solicitar grúa si es necesario.
        </p>
      </div>
    );
  }

  if (recordatorio.activo) {
    return (
      <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3.5">
        <p className="flex items-center gap-2 text-sm font-semibold text-sky-300">
          <BellRing className="size-4 shrink-0" strokeWidth={2} />
          Recordatorio activo
        </p>
        <p className="text-sm text-fg-muted">
          Finaliza el{' '}
          <span className="font-medium text-fg">
            {formatFecha(recordatorio.fin_at)}
          </span>
        </p>
        {success && (
          <p role="status" className="text-xs text-emerald-300">
            {success}
          </p>
        )}
      </div>
    );
  }

  const mins = recordatorio.disponible_en_minutos ?? 0;

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface/40 px-4 py-3.5">
      {!recordatorio.disponible && (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Clock className="size-4 shrink-0 text-fg-subtle" />
          Recordatorio disponible en{' '}
          <span className="font-semibold text-fg">
            {formatMinutes(mins)}
          </span>
        </p>
      )}

      {success && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          {success}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={onActivar}
        disabled={!recordatorio.disponible || loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 py-2.5 text-sm font-semibold text-fg transition-all hover:bg-accent/20 focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Activando recordatorio…
          </>
        ) : (
          <>
            <Bell className="size-4" strokeWidth={2} />
            Activar recordatorio de 2 horas
          </>
        )}
      </button>
    </div>
  );
}

interface CriticalAlertCardProps {
  alertas: AlertaView[];
}

/**
 * Tarjeta de alerta crítica (HU001). Se muestra tras registrar la infracción
 * cuando el backend devuelve alertas del vehículo, para que el oficial sepa de
 * inmediato si debe llamar a la grúa o colocar un inmovilizador.
 *
 * Toma un tono rojo (peligro) si alguna alerta es crítica; de lo contrario,
 * ámbar (advertencia). Cada alerta se colorea según su propia severidad.
 */
function CriticalAlertCard({ alertas }: CriticalAlertCardProps) {
  const hasDanger = alertas.some((alerta) => alerta.severity === 'danger');

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`space-y-3.5 rounded-xl border p-4 shadow-lg backdrop-blur-sm sm:p-5 ${
        hasDanger
          ? 'border-danger/40 bg-danger/10 shadow-danger/10'
          : 'border-amber-500/40 bg-amber-500/10 shadow-amber-500/10'
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`relative grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${
            hasDanger
              ? 'bg-danger/15 ring-danger/40'
              : 'bg-amber-500/15 ring-amber-500/40'
          }`}
        >
          <span
            aria-hidden
            className={`absolute inset-0 animate-ping rounded-xl opacity-40 ${
              hasDanger ? 'bg-danger/30' : 'bg-amber-500/30'
            }`}
          />
          <Siren
            className={`relative size-6 ${
              hasDanger ? 'text-danger' : 'text-amber-400'
            }`}
            strokeWidth={2}
          />
        </span>
        <div className="min-w-0">
          <h2
            className={`text-base font-semibold tracking-tight ${
              hasDanger ? 'text-danger' : 'text-amber-300'
            }`}
          >
            {hasDanger
              ? 'Alerta crítica del vehículo'
              : 'Advertencia del vehículo'}
          </h2>
          <p className="text-sm text-fg-muted">
            Atiende esto antes de retirarte del lugar.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {alertas.map((alerta, index) => (
          <li
            key={`${alerta.message}-${index}`}
            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium ${
              alerta.severity === 'danger'
                ? 'border-danger/30 bg-danger/10 text-danger'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            {alerta.severity === 'danger' ? (
              <OctagonAlert
                className="mt-px size-4.5 shrink-0"
                strokeWidth={2}
              />
            ) : (
              <AlertTriangle className="mt-px size-4.5 shrink-0" strokeWidth={2} />
            )}
            <span>{alerta.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface HeaderProps {
  onLogout: () => void;
}

function Header({ onLogout }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-3.5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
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