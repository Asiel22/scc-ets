# Seguridad y privacidad

## 1. Autenticación JWT

- Tokens firmados con `JWT_SECRET` (mínimo recomendado: 256 bits aleatorios).
- Expiración: **8 horas**.
- Claims: `id`, `userId`, `device_id`, `rol`, `requires_password_change`.
- Errores tipificados: `TOKEN_MISSING`, `TOKEN_EXPIRED`, `INVALID_TOKEN`, `INVALID_SESSION`.

## 2. RBAC (Role-Based Access Control)

- Middleware `requireRoles([...])` tras `authMiddleware`.
- Roles: `transito`, `admin_scc`, `operador_grua`, `encargado_deposito`, `medio_ambiente`.
- Frontend: `ProtectedRoute` con `allowedRoles`.

## 3. Sesión única por device_id

- Al login se genera nuevo `device_id` almacenado en BD y en JWT.
- Peticiones con token cuyo `device_id` no coincide → `INVALID_SESSION`.
- Logout establece `device_id = NULL`.

## 4. bcrypt

- Hash de contraseñas con `bcryptjs`, 10 rondas de salt.
- Validación de fortaleza: ≥8 caracteres, 1 mayúscula, 1 carácter especial.

## 5. API key SEMOVI

- Header `x-api-key` comparado con `SEMOVI_API_KEY`.
- En producción: Secret Manager (`scc-semovi-key`).
- Rutas aisladas bajo `/api/semovi`.

## 6. Rate limiting

| Limiter | Alcance | Límite |
|---------|---------|--------|
| globalLimiter | API general | 100 req / 15 min / IP |
| authLimiter | `/api/auth/login` | 10 req / 15 min / IP |
| publicLimiter | Endpoints ciudadanos | 30 req / 15 min / IP |

`trust proxy = 1` para IP real detrás de Cloud Run.

## 7. Helmet

- Headers de seguridad HTTP vía middleware `helmet()`.
- Reduce riesgos XSS, clickjacking, MIME sniffing.

## 8. CORS

- Configuración actual: `cors()` **sin restricción de origen** (permisivo).
- Adecuado para demo ETS; **riesgo pendiente** en producción real.

## 9. Manejo de errores

- Respuestas JSON estructuradas sin stack traces al cliente.
- Códigos de error mapeados a HTTP status en controllers.
- Mensajes en español para usuario final.

## 10. Privacidad — portal ciudadano

- **No se exponen UUIDs** de infracción al ciudadano.
- Se usa `folio_ciudadano` (derivado del UUID, 8 caracteres hex).
- Consulta solo por placa conocida (sin autenticación ciudadana).

## 11. Evidencias protegidas

- Descarga de fotos requiere JWT (rutas `/api/infracciones/:id/evidencias`, `/uploads/:filename`).
- ZIP evidencias solo `admin_scc`.
- Almacenamiento GCS: acceso vía backend, no URLs públicas directas en demo.

## 12. Secret Manager

- `JWT_SECRET` y `SEMOVI_API_KEY` inyectados en Cloud Run desde GCP Secret Manager.
- `.env.example` contiene placeholders, no secretos reales.

## 13. Prevención IDOR

- Operaciones sobre infracciones validan propiedad (`oficial_id`) donde aplica.
- Validación UUID antes de queries para evitar errores de casteo.

## 14. Riesgos pendientes

| Riesgo | Severidad | Estado |
|--------|-----------|--------|
| CORS abierto en demo | Media | Pendiente restricción prod |
| Endpoints públicos con rate limit | Media | Mitigado parcialmente |
| Pagos demo sin pasarela real | Baja (ETS) | Aceptado — etiquetado demo |
| Contenido libre en quejas | Media | Sin sanitización HTML avanzada |
| Credenciales en deploy.sh local | Alta | Revisar y externalizar |
| Sin WAF / DDoS avanzado | Media | Fuera alcance ETS |

## 15. Recomendaciones post-ETS

1. Restringir CORS a `https://scc-frontend-ets.web.app` y dominios oficiales.
2. Implementar CAPTCHA en endpoints públicos de alto abuso.
3. Rotación periódica de API keys y JWT secret.
4. Auditoría de accesos admin y logs centralizados (Cloud Logging).
5. Política de retención y borrado de evidencias conforme normativa local.
