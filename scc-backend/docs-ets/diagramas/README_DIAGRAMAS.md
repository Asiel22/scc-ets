# Diagramas ETS — Sistema Único de Infracciones CDMX (SCC)

Colección de diagramas **Mermaid** derivados del código en `scc-backend` y `scc-frontend`. Cada diagrama existe en dos formatos:

| Formato | Uso |
|---------|-----|
| `.md` | Documento académico con contexto, diagrama embebido y referencias |
| `.mmd` | Fuente Mermaid pura para exportación con herramientas externas |

---

## Catálogo de diagramas

| # | Archivo | Tipo | Propósito |
|---|---------|------|-----------|
| 1 | [diagrama_arquitectura.md](./diagrama_arquitectura.md) | **Arquitectura de referencia** | Cinco capas horizontales: adquisición → integración → repositorio → analítica → presentación |
| 2 | [diagrama_contexto.md](./diagrama_contexto.md) | Contexto (C4 nivel 1) | Actores externos e integraciones del sistema SCC |
| 3 | [diagrama_componentes.md](./diagrama_componentes.md) | Componentes | Módulos frontend, backend e infraestructura |
| 4 | [diagrama_despliegue.md](./diagrama_despliegue.md) | Despliegue | Topología GCP: Firebase, Cloud Run, Cloud SQL, GCS |
| 5 | [diagrama_entidad_relacion.md](./diagrama_entidad_relacion.md) | ER | Entidades PostgreSQL según `schema.ts` |
| 6 | [diagrama_casos_de_uso.md](./diagrama_casos_de_uso.md) | **Casos de uso UML** | CU01–CU25 con actores y paquetes funcionales |
| 7 | [flujo_captura_infraccion.md](./flujo_captura_infraccion.md) | Secuencia | Captura online/offline, evidencias y consulta posterior |
| 8 | [flujo_grua_deposito.md](./flujo_grua_deposito.md) | Secuencia | Solicitud grúa → traslado → ingreso → egreso → auditoría |
| 9 | [flujo_ciudadano_pago_queja.md](./flujo_ciudadano_pago_queja.md) | Secuencia | Portal por placa, línea de captura, pago demo y quejas |
| 10 | [flujo_semovi.md](./flujo_semovi.md) | Secuencia | Integración SEMOVI simulada (API key) y estadísticas |
| 11 | [flujo_medio_ambiente.md](./flujo_medio_ambiente.md) | Secuencia | Solicitud de apoyo entre medio ambiente y tránsito |
| 12 | [flujo_notificaciones.md](./flujo_notificaciones.md) | Secuencia | Notificaciones web HU020 (sin correo electrónico) |

---

## Relación con documentos ETS

| Documento | Diagramas recomendados |
|-----------|------------------------|
| [08_arquitectura_tecnica.md](../08_arquitectura_tecnica.md) | **1** (arquitectura), 2, 3, 4, 7, 8, 9 |
| [04_casos_de_uso.md](../04_casos_de_uso.md) | **6** (casos de uso), 7–12 según CU |
| [09_modelo_datos.md](../09_modelo_datos.md) | 5 |
| [12_manual_usuario_demo.md](../12_manual_usuario_demo.md) | 5, 7, 6 |
| [17_anexos_evidencias.md](../17_anexos_evidencias.md) | Exportar PNG/SVG para anexos |

---

## Cómo exportar diagramas a imagen

### 1. Mermaid Live Editor (recomendado para entrega rápida)

1. Abrir [https://mermaid.live](https://mermaid.live).
2. Copiar el contenido del archivo `.mmd` correspondiente.
3. Pegar en el editor y verificar el renderizado.
4. **Actions → Export PNG** o **Export SVG**.
5. Nombrar según convención: `ETS_SCC_DIAG_<numero>_<nombre>.png`.

### 2. VS Code / Cursor — Markdown Preview Mermaid

1. Abrir el archivo `.md` del diagrama.
2. Abrir vista previa Markdown (`Cmd+Shift+V` / `Ctrl+Shift+V`).
3. Si el preview soporta Mermaid, capturar pantalla o usar extensión *Markdown PDF* / *Mermaid Preview*.
4. Ajustar zoom para legibilidad en PDF impreso.

### 3. Captura directa para anexos

- Útil en presentaciones PowerPoint/Google Slides.
- Exportar desde Mermaid Live a PNG en alta resolución (escala 2× o 3×).
- Verificar que el texto sea legible en proyector (mínimo 12 pt equivalente).

### 4. mermaid-cli (`@mermaid-js/mermaid-cli`) — SVG/PNG batch

Si está instalado globalmente o vía `npx` *(no requerido para el proyecto)*:

```bash
cd scc-backend/docs-ets/diagramas
npx @mermaid-js/mermaid-cli -i diagrama_contexto.mmd -o ../export/diagrama_contexto.png -b white
npx @mermaid-js/mermaid-cli -i diagrama_contexto.mmd -o ../export/diagrama_contexto.svg
```

Generar todos los `.mmd`:

```bash
for f in *.mmd; do
  npx @mermaid-js/mermaid-cli -i "$f" -o "../export/${f%.mmd}.png" -b white
done
```

**Nota:** la carpeta `export/` no se versiona por defecto; créala localmente para anexos.

### 5. Inclusión en PDF del reporte ETS

- Insertar PNG/SVG exportados en la sección de arquitectura y anexos.
- Referenciar el número de figura y el archivo fuente `.md` para trazabilidad.
- No incluir secretos en capturas (JWT, API keys, contraseñas).

---

## Recomendación para presentación oral (10–15 min)

| Prioridad | Diagrama | Motivo |
|-----------|----------|--------|
| Alta | **Arquitectura de referencia (1)** | Cinco capas horizontales — slide principal de arquitectura |
| Alta | **Casos de uso (6)** | CU01–CU25 para marco funcional ETS |
| Alta | Contexto (2) | Actores e integraciones en una diapositiva |
| Alta | Despliegue (4) | Cloud Run + Firebase + Cloud SQL |
| Alta | Captura infracción (7) | Offline IndexedDB — diferenciador técnico |
| Media | Componentes (3) | Detalle para preguntas de arquitectura |
| Media | Ciudadano pago/queja (9) | Flujo demo visible para evaluadores |
| Media | ER (5) | Respaldo académico del modelo de datos |
| Baja | Grúa (8), SEMOVI (10), Medio ambiente (11), Notificaciones (12) | Anexo o respaldo |

---

*Diagramas generados julio 2026 — sin secretos de infraestructura.*
