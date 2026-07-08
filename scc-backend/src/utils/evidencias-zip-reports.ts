export interface ReporteInfraccionInput {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  estatus: string;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ReporteDepositoInput {
  registrado: boolean;
  deposito: {
    folio_ingreso: string;
    corralon_nombre: string;
    fecha_ingreso: Date;
    fecha_salida: Date | null;
  } | null;
}

export interface ReporteAuditoriaItem {
  administrador_id: string;
  administrador_placa: string;
  cambios_json: Record<string, unknown>;
  created_at: Date;
}

const ETIQUETAS_CAMPO: Record<string, string> = {
  placa_vehiculo: 'Placa del vehículo',
  edad_conductor: 'Edad del conductor',
  estatus: 'Estatus',
  motivo: 'Motivo',
};

const formateadorFecha = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
  timeZone: 'America/Mexico_City',
});

export function formatearFechaEspanol(fecha: Date): string {
  return formateadorFecha.format(fecha);
}

export function construirFolioCorto(infraccionId: string): string {
  return infraccionId.replace(/-/g, '').slice(0, 8).toUpperCase();
}

export function traducirNombreCampo(campo: string): string {
  return ETIQUETAS_CAMPO[campo] ?? campo;
}

export function formatearValorLegible(valor: unknown): string {
  if (valor === null || valor === undefined) {
    return 'No registrado';
  }
  if (typeof valor === 'string' && valor.trim().length === 0) {
    return 'Sin dato';
  }
  return String(valor);
}

export function construirLinkGoogleMaps(
  latitud: string,
  longitud: string,
): string | null {
  const lat = Number(latitud);
  const lng = Number(longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

function obtenerCambiosAuditoria(cambiosJson: Record<string, unknown>): {
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
  camposModificados: string[];
  motivoAnulacion?: string;
  autorizacionAnulacion?: boolean;
} {
  const antes = (cambiosJson.antes ?? {}) as Record<string, unknown>;
  const despues = (cambiosJson.despues ?? {}) as Record<string, unknown>;
  const camposModificados = Array.isArray(cambiosJson.campos_modificados)
    ? (cambiosJson.campos_modificados as string[])
    : [];

  return {
    antes,
    despues,
    camposModificados,
    motivoAnulacion:
      typeof cambiosJson.motivo_anulacion === 'string'
        ? cambiosJson.motivo_anulacion
        : undefined,
    autorizacionAnulacion:
      typeof cambiosJson.autorizacion_anulacion === 'boolean'
        ? cambiosJson.autorizacion_anulacion
        : undefined,
  };
}

export function construirHistorialAuditoriaTxt(
  items: ReporteAuditoriaItem[],
): string {
  const encabezado = ['HISTORIAL DE AUDITORÍA', '====================', ''];

  if (items.length === 0) {
    return [...encabezado, 'Sin cambios registrados.'].join('\n');
  }

  const bloques = items.map((item, indice) => {
    const cambios = obtenerCambiosAuditoria(item.cambios_json);
    const lineas = [
      `${indice + 1}) ${formatearFechaEspanol(item.created_at)}`,
      `Administrador: ${item.administrador_placa || item.administrador_id}`,
    ];

    if (cambios.camposModificados.length > 0) {
      lineas.push('Campos modificados:');
      for (const campo of cambios.camposModificados) {
        const etiqueta = traducirNombreCampo(campo);
        const valorAntes = formatearValorLegible(cambios.antes[campo]);
        const valorDespues = formatearValorLegible(cambios.despues[campo]);
        lineas.push(`- ${etiqueta}: ${valorAntes} → ${valorDespues}`);
      }
    }

    if (cambios.motivoAnulacion) {
      lineas.push(`Motivo de anulación: ${cambios.motivoAnulacion}`);
    }

    if (cambios.autorizacionAnulacion !== undefined) {
      lineas.push(
        `Autorización de anulación: ${cambios.autorizacionAnulacion ? 'Sí' : 'No'}`,
      );
    }

    return lineas.join('\n');
  });

  return [...encabezado, ...bloques].join('\n\n');
}

export function construirReporteEvidenciasTxt(params: {
  infraccion: ReporteInfraccionInput;
  nombresEvidencias: string[];
  deposito: ReporteDepositoInput;
  totalAuditorias: number;
}): string {
  const { infraccion, nombresEvidencias, deposito, totalAuditorias } = params;
  const folioCorto = construirFolioCorto(infraccion.id);
  const edadTexto =
    infraccion.edad_conductor === null
      ? 'No registrada'
      : String(infraccion.edad_conductor);
  const direccion = infraccion.direccion_formateada ?? 'No disponible';
  const linkMaps = construirLinkGoogleMaps(
    infraccion.latitud,
    infraccion.longitud,
  );

  const lineas = [
    'CARPETA DE EVIDENCIAS — SCC',
    '============================',
    '',
    'DATOS DE LA INFRACCIÓN',
    `- Folio corto: ${folioCorto}`,
    `- UUID completo: ${infraccion.id}`,
    `- Placa: ${infraccion.placa_vehiculo}`,
    `- Motivo: ${infraccion.motivo}`,
    `- Edad conductor: ${edadTexto}`,
    `- Estatus: ${infraccion.estatus}`,
    `- Fecha de registro: ${formatearFechaEspanol(infraccion.created_at)}`,
    `- Última actualización: ${formatearFechaEspanol(infraccion.updated_at)}`,
    '',
    'UBICACIÓN',
    `- Dirección: ${direccion}`,
    `- Coordenadas: ${infraccion.latitud}, ${infraccion.longitud}`,
  ];

  if (linkMaps) {
    lineas.push(`- Google Maps: ${linkMaps}`);
  }

  lineas.push(
    '',
    'EVIDENCIAS FOTOGRÁFICAS',
    `- Número total de evidencias: ${nombresEvidencias.length}`,
    '- Lista:',
  );

  if (nombresEvidencias.length === 0) {
    lineas.push('  (sin archivos)');
  } else {
    for (const nombre of nombresEvidencias) {
      lineas.push(`  - ${nombre}`);
    }
  }

  lineas.push('', 'DEPÓSITO');

  if (!deposito.registrado || !deposito.deposito) {
    lineas.push('El vehículo no se encuentra registrado en depósito.');
  } else {
    const egreso = deposito.deposito.fecha_salida
      ? formatearFechaEspanol(deposito.deposito.fecha_salida)
      : 'Sin egreso registrado';
    lineas.push(
      `- Folio de ingreso: ${deposito.deposito.folio_ingreso}`,
      `- Corralón: ${deposito.deposito.corralon_nombre}`,
      `- Fecha de ingreso: ${formatearFechaEspanol(deposito.deposito.fecha_ingreso)}`,
      `- Fecha de salida: ${egreso}`,
    );
  }

  lineas.push(
    '',
    'AUDITORÍA',
    `- Total de cambios registrados: ${totalAuditorias}`,
    '- Referencia: Consulta historial_auditoria.txt para el detalle.',
  );

  return lineas.join('\n');
}
