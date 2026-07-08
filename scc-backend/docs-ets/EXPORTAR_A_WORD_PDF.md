# Exportar documentación ETS a Word y PDF

Guía para convertir [SCC_ETS_DOCUMENTO_COMPLETO.md](./SCC_ETS_DOCUMENTO_COMPLETO.md) a formatos entregables académicos.

---

## Requisitos previos

- Archivo fuente: `scc-backend/docs-ets/SCC_ETS_DOCUMENTO_COMPLETO.md`
- **Pandoc** instalado (recomendado): https://pandoc.org/installing.html
- Opcional: LaTeX (BasicTeX / MiKTeX) para PDF de alta calidad vía Pandoc

Verificar instalación:

```bash
pandoc --version
```

---

## Opción 1 — Pandoc a Word (.docx)

Desde la carpeta `docs-ets`:

```bash
cd scc-backend/docs-ets
pandoc SCC_ETS_DOCUMENTO_COMPLETO.md -o SCC_ETS_DOCUMENTO_COMPLETO.docx
```

Con tabla de contenidos automática y numeración de secciones:

```bash
pandoc SCC_ETS_DOCUMENTO_COMPLETO.md \
  -o SCC_ETS_DOCUMENTO_COMPLETO.docx \
  --toc --toc-depth=3 \
  -V lang=es
```

Incluir referencias a diagramas exportados como PNG (si existen en `export/`):

```bash
pandoc SCC_ETS_DOCUMENTO_COMPLETO.md \
  -o SCC_ETS_DOCUMENTO_COMPLETO.docx \
  --toc --resource-path=.:diagramas:export
```

---

## Opción 2 — Pandoc a PDF

Con motor LaTeX (`pdflatex` o `xelatex`):

```bash
cd scc-backend/docs-ets
pandoc SCC_ETS_DOCUMENTO_COMPLETO.md \
  -o SCC_ETS_DOCUMENTO_COMPLETO.pdf \
  --toc --toc-depth=3 \
  -V lang=es \
  -V geometry:margin=2.5cm \
  --pdf-engine=xelatex
```

Si no hay LaTeX, generar PDF vía Word:

1. Exportar `.docx` con el comando anterior.
2. Abrir en Microsoft Word o LibreOffice.
3. **Archivo → Exportar / Guardar como PDF**.

---

## Opción 3 — Google Docs

1. Generar `.docx` con Pandoc (Opción 1).
2. Subir a Google Drive.
3. Abrir con Google Docs (*Abrir con → Documentos de Google*).
4. Ajustar formato de tablas y saltos de página.
5. **Archivo → Descargar → PDF o DOCX**.

Ventaja: edición colaborativa y revisión antes de imprimir.

---

## Opción 4 — VS Code / Cursor

1. Abrir `SCC_ETS_DOCUMENTO_COMPLETO.md`.
2. Instalar extensión **Markdown PDF** o **Markdown Preview Enhanced**.
3. Vista previa → exportar a PDF/HTML.
4. Para Word: usar Pandoc desde terminal integrada (Opción 1).

Limitación: tablas anchas pueden requerir ajuste manual en Word.

---

## Opción 5 — Diagramas Mermaid

Los diagramas en `diagramas/*.md` no se renderizan automáticamente en Pandoc sin filtro.

**Flujo recomendado:**

1. Exportar PNG desde [Mermaid Live Editor](https://mermaid.live) (ver [diagramas/README_DIAGRAMAS.md](./diagramas/README_DIAGRAMAS.md)).
2. Guardar en `docs-ets/export/`.
3. Insertar imágenes en Word después de la conversión, o referenciar con `![Figura](export/diagrama_arquitectura.png)` en el Markdown antes de Pandoc.

Batch con mermaid-cli (opcional):

```bash
cd scc-backend/docs-ets/diagramas
mkdir -p ../export
for f in *.mmd; do
  npx @mermaid-js/mermaid-cli -i "$f" -o "../export/${f%.mmd}.png" -b white
done
```

---

## Checklist post-exportación

- [ ] Portada y metadatos visibles
- [ ] Índice generado y paginado
- [ ] Tablas no cortadas (ajustar ancho en Word)
- [ ] URLs clicables en PDF digital
- [ ] **Sin secretos:** revisar que no aparezcan JWT, API keys ni contraseñas
- [ ] Diagramas insertados como figuras numeradas
- [ ] Capturas de [17_anexos_evidencias.md](./17_anexos_evidencias.md) adjuntas al final

---

## Nomenclatura sugerida para entrega

| Archivo | Uso |
|---------|-----|
| `SCC_ETS_DOCUMENTO_COMPLETO.docx` | Edición y revisión |
| `SCC_ETS_DOCUMENTO_COMPLETO.pdf` | Entrega impresa / plataforma ETS |
| `ETS_SCC_Anexos_Evidencias.pdf` | Capturas y diagramas (opcional separado) |

---

*Sin secretos de infraestructura — julio 2026.*
