const RADIO_TIERRA_KM = 6371;

function parseCoordenada(valor: number | string): number | null {
  const numero =
    typeof valor === 'number' ? valor : Number(String(valor).trim());

  if (!Number.isFinite(numero)) {
    return null;
  }

  return numero;
}

function coordenadaEnRango(
  valor: number,
  minimo: number,
  maximo: number,
): boolean {
  return valor >= minimo && valor <= maximo;
}

/**
 * Distancia Haversine entre dos puntos geográficos.
 * Devuelve kilómetros redondeados a 2 decimales, o null si alguna coordenada es inválida.
 */
export function calcularDistanciaKm(
  origenLat: number | string,
  origenLng: number | string,
  destinoLat: number | string,
  destinoLng: number | string,
): number | null {
  const lat1 = parseCoordenada(origenLat);
  const lon1 = parseCoordenada(origenLng);
  const lat2 = parseCoordenada(destinoLat);
  const lon2 = parseCoordenada(destinoLng);

  if (
    lat1 === null ||
    lon1 === null ||
    lat2 === null ||
    lon2 === null ||
    !coordenadaEnRango(lat1, -90, 90) ||
    !coordenadaEnRango(lat2, -90, 90) ||
    !coordenadaEnRango(lon1, -180, 180) ||
    !coordenadaEnRango(lon2, -180, 180)
  ) {
    return null;
  }

  const toRad = (grados: number): number => (grados * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distancia = RADIO_TIERRA_KM * c;

  return Math.round(distancia * 100) / 100;
}
