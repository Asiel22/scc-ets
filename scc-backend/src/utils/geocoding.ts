/**
 * Reverse geocoding contra la API pública de Nominatim (OpenStreetMap).
 *
 * Convierte un par de coordenadas en una dirección legible (`display_name`) para
 * no exponer coordenadas crudas al administrador. La función NUNCA lanza: ante
 * cualquier fallo de red, timeout, status no-OK o respuesta inesperada devuelve
 * el fallback, de modo que el flujo de sincronización no colapse si Nominatim
 * está caído o rechaza la petición.
 */

const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

// Nominatim exige un User-Agent identificable en su política de uso.
const USER_AGENT = 'scc-backend/1.0 (Sistema de Control de Circulación)';

export const DIRECCION_FALLBACK = 'Dirección no disponible';

interface NominatimReverseResponse {
  display_name?: string;
}

export async function obtenerDireccion(
  lat: number,
  lng: number,
): Promise<string> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return DIRECCION_FALLBACK;
  }

  try {
    const url = `${NOMINATIM_REVERSE_URL}?format=json&lat=${lat}&lon=${lng}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
      },
    });

    if (!response.ok) {
      return DIRECCION_FALLBACK;
    }

    const data = (await response.json()) as NominatimReverseResponse;

    return data.display_name?.trim() || DIRECCION_FALLBACK;
  } catch (error) {
    console.error('[obtenerDireccion] Error consultando Nominatim:', error);
    return DIRECCION_FALLBACK;
  }
}
