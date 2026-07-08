# Diagrama de casos de uso — SCC

**Tipo:** Diagrama UML de casos de uso (CU01–CU25)  
**Fuente Mermaid:** [diagrama_casos_de_uso.mmd](./diagrama_casos_de_uso.mmd)  
**Basado en:** [04_casos_de_uso.md](../04_casos_de_uso.md)

## Propósito

Representa de forma consolidada los **25 casos de uso** documentados del SCC, agrupados por paquete funcional, con sus **actores primarios** y relaciones de dependencia entre casos. Complementa la descripción textual de cada CU en el documento de casos de uso.

## Actores

| Actor | Rol / descripción |
|-------|-------------------|
| Oficial de tránsito | Captura, grúa, apoyo a medio ambiente |
| Administrador SCC | Supervisión, auditoría, finanzas, quejas, estadísticas |
| Operador de grúa | Traslados y corralones |
| Encargado depósito | Ingreso y egreso de vehículos |
| Oficial medio ambiente | Solicitudes de apoyo |
| Ciudadano | Portal público por placa (sin login) |
| SEMOVI | Sistema externo con API key |
| Sistema | Procesos automáticos (notificación web) |

## Diagrama

```mermaid
flowchart LR
  subgraph ACTORES_IZQ["Actores"]
    direction TB
    A_TRANSITO((Oficial<br/>de tránsito))
    A_ADMIN((Administrador<br/>SCC))
    A_GRUA((Operador<br/>de grúa))
    A_DEP((Encargado<br/>depósito))
    A_MA((Oficial<br/>medio ambiente))
    A_CIUD((Ciudadano))
    A_SEMOVI((SEMOVI))
    A_SISTEMA((Sistema))
  end

  subgraph SCC["«Sistema SCC»"]
    direction TB

    subgraph PKG_AUTH["Autenticación"]
      CU01([CU01 Iniciar sesión])
      CU02([CU02 Cambiar contraseña])
    end

    subgraph PKG_CAP["Captura e infracciones"]
      CU03([CU03 Capturar infracción])
      CU04([CU04 Adjuntar evidencia])
      CU05([CU05 Offline y sync])
      CU06([CU06 Solicitar grúa])
      CU07([CU07 Estado grúa / recordatorio])
    end

    subgraph PKG_ADMIN["Administración"]
      CU08([CU08 Supervisar infracciones])
      CU09([CU09 Editar / anular])
      CU10([CU10 Consultar auditoría])
      CU11([CU11 Descargar ZIP evidencias])
      CU12([CU12 Estadísticas admin])
    end

    subgraph PKG_SEMOVI["Integración SEMOVI"]
      CU13([CU13 Registrar infracción SEMOVI])
      CU14([CU14 Estadísticas SEMOVI])
    end

    subgraph PKG_OPS["Operaciones campo"]
      CU15([CU15 Iniciar traslado])
      CU16([CU16 Consultar corralones])
      CU17([CU17 Ingresar a depósito])
      CU18([CU18 Registrar egreso])
    end

    subgraph PKG_FIN["Finanzas y ciudadano"]
      CU19([CU19 Generar línea captura])
      CU20([CU20 Consultar / pagar adeudo])
    end

    subgraph PKG_QUEJAS["Quejas"]
      CU21([CU21 Registrar queja])
      CU22([CU22 Resolver queja admin])
    end

    subgraph PKG_NOTIF["Notificaciones"]
      CU23([CU23 Notificar infracción web])
    end

    subgraph PKG_MA["Medio ambiente"]
      CU24([CU24 Solicitar apoyo MA])
      CU25([CU25 Atender apoyo tránsito])
    end
  end

  A_TRANSITO --> CU01
  A_TRANSITO --> CU02
  A_TRANSITO --> CU03
  A_TRANSITO --> CU04
  A_TRANSITO --> CU05
  A_TRANSITO --> CU06
  A_TRANSITO --> CU07
  A_TRANSITO --> CU25

  A_ADMIN --> CU01
  A_ADMIN --> CU08
  A_ADMIN --> CU09
  A_ADMIN --> CU10
  A_ADMIN --> CU11
  A_ADMIN --> CU12
  A_ADMIN --> CU19
  A_ADMIN --> CU22

  A_GRUA --> CU04
  A_GRUA --> CU15
  A_GRUA --> CU16

  A_DEP --> CU16
  A_DEP --> CU17
  A_DEP --> CU18

  A_MA --> CU01
  A_MA --> CU24

  A_CIUD --> CU20
  A_CIUD --> CU21
  A_CIUD --> CU23

  A_SEMOVI --> CU13
  A_SEMOVI --> CU14

  A_SISTEMA --> CU23

  CU03 -.->|include| CU04
  CU03 -.->|extend offline| CU05
  CU06 -.->|extend| CU07
  CU03 -.->|trigger| CU23
  CU13 -.->|trigger| CU23
  CU24 -.->|precede| CU25
```

## Matriz actor → casos de uso

| Actor | Casos de uso |
|-------|--------------|
| Oficial de tránsito | CU01–CU07, CU25 |
| Administrador SCC | CU01, CU08–CU12, CU19, CU22 |
| Operador de grúa | CU04, CU15, CU16 |
| Encargado depósito | CU16–CU18 |
| Oficial medio ambiente | CU01, CU24 |
| Ciudadano | CU20, CU21, CU23 |
| SEMOVI | CU13, CU14 |
| Sistema | CU23 (automático al crear infracción) |

## Relaciones entre casos

| Relación | Casos | Nota |
|----------|-------|------|
| Include | CU03 → CU04 | Toda captura incluye evidencia fotográfica |
| Extend (offline) | CU03 → CU05 | Rama sin conexión a red |
| Extend | CU06 → CU07 | Recordatorio si retraso de grúa |
| Trigger | CU03, CU13 → CU23 | Creación automática de notificación web |
| Precede | CU24 → CU25 | Solicitud antes de atención por tránsito |

## Trazabilidad HU

Cada CU referencia HUs en [04_casos_de_uso.md](../04_casos_de_uso.md). Matriz completa en [05_matriz_trazabilidad.md](../05_matriz_trazabilidad.md).

## Limitaciones documentadas

- **CU14 / HU016:** estadísticas SEMOVI solo vía API; sin pantalla frontend.
- **CU23 / HU020:** notificación web únicamente; correo electrónico no implementado.
- **CU19–CU20:** finanzas y pagos son **simulación demo**, no pasarela real.

## Diagramas de flujo relacionados

| Paquete CU | Flujo detallado |
|------------|-----------------|
| CU03–CU05 | [flujo_captura_infraccion.md](./flujo_captura_infraccion.md) |
| CU06–CU07, CU15–CU18 | [flujo_grua_deposito.md](./flujo_grua_deposito.md) |
| CU19–CU22 | [flujo_ciudadano_pago_queja.md](./flujo_ciudadano_pago_queja.md) |
| CU13–CU14 | [flujo_semovi.md](./flujo_semovi.md) |
| CU24–CU25 | [flujo_medio_ambiente.md](./flujo_medio_ambiente.md) |
| CU23 | [flujo_notificaciones.md](./flujo_notificaciones.md) |
