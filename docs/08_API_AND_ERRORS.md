# 08 — API and Errors (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `04`, `06`, `07`

## 1. Convenciones

- Base `/api/v1`, JSON (salvo las imágenes de marca, el `.ics` y los reportes descargables), nombres en `snake_case`.
- Ningún endpoint recibe la empresa como parámetro: la determina la instancia.
- Fechas e instantes en ISO 8601; los instantes siempre con offset. Una fecha-hora sin offset se rechaza.
- Listados con `limit` (máximo 100) y `offset`; respuesta `{items, total}`.
- Las escrituras exigen `X-CSRF-Token` (salvo el inicio de sesión, que verifica `Origin` y `Content-Type`).
- OpenAPI generado por FastAPI; los tipos del frontend se derivan de él. La documentación interactiva se desactiva en producción.

## 2. Endpoints

| Método y ruta | Permiso |
|---|---|
| `POST /auth/login` | público |
| `POST /auth/logout`, `GET /auth/me`, `POST /auth/password` | sesión |
| `GET, PATCH /settings` | `settings.manage` |
| `GET /branding`, `GET /branding/assets/{kind}` | público |
| `GET, PATCH /settings/branding`, `DELETE /settings/branding` (restaurar) | `settings.manage` |
| `PUT, DELETE /settings/branding/assets/{kind}` | `settings.manage` |
| `GET, POST /users`, `PATCH /users/{id}` | `users.manage` |
| `POST /users/{id}/reset-password` | `users.manage` |
| `POST /users/{id}/unlock` | `users.manage` |
| `GET, POST /roles`, `PUT, DELETE /roles/{id}` | `users.manage` |
| `GET, DELETE /auth/sessions`, `DELETE /auth/sessions/{id}` | sesión |
| `GET /sessions`, `DELETE /sessions/{id}` | `users.manage` |
| `GET /activity` | `users.manage` |
| `GET, PUT /settings/security` | `settings.manage` |
| `GET /calendar-defaults` | `catalog.manage` |
| `PUT /calendar-defaults` | `settings.manage` |
| `GET /calendars`, `GET /resources` | `catalog.read` |
| `POST, PATCH /calendars`, `/resources` | `catalog.manage` |
| `GET /calendar-templates`, `POST /calendars/from-template` | `catalog.manage` |
| `PUT /calendars/{id}/resources` | `catalog.manage` |
| `GET /calendars/{id}/fields` | `catalog.read` |
| `PUT /calendars/{id}/fields` | `catalog.manage` |
| `GET, PUT /resources/{id}/availability` | `catalog.read` / `availability.manage` |
| `GET /availability-blocks?from&to` | `bookings.read_all` |
| `POST /availability-blocks`, `DELETE /availability-blocks/{id}` | `availability.manage` |
| `GET /calendars/{id}/slots?from&to&blocks&resource_id` | `slots.read` |
| `GET /calendars/{id}/next-slots?from&blocks&resource_id` | `slots.read` |
| `GET /agenda?from&to&calendar_id&resource_id` | `bookings.read_all` |
| `GET, POST /bookings` | según `04` |
| `GET, PATCH /bookings/{id}` | según `04` |
| `POST /bookings/{id}/cancel`, `/complete`, `/no-show` | según `04` |
| `POST /bookings/{id}/arrive`, `/start`, `/undo-step` | `bookings.close` |
| `GET /bookings/affected` | `bookings.read_all` |
| `GET /bookings/{id}/calendar.ics` | quien puede ver la reserva |
| `GET /bookings/{id}/events` | `bookings.history` |
| `GET /display?calendar_id&resource_id` | `display.read` |
| `GET /dashboard` | `bookings.read_all` |
| `GET /reports/summary?from&to&calendar_id&resource_id` | `reports.read` |
| `GET /reports/report.xlsx`, `GET /reports/bookings.csv` (mismos filtros) | `reports.read` |
| `GET /health/live`, `GET /health/ready` (sin prefijo) | público |

Sin permiso de lectura total, `GET /bookings` devuelve solo las reservas propias. `GET /bookings` exige `from` y `to`, fechas inclusive en la zona de la empresa, con un máximo de 62 días, y acepta `status` y `q`.

`q` busca en el cliente o asunto y en los valores del formulario. Cada palabra debe aparecer, sin distinguir tildes ni mayúsculas. Con `q` el rango llega a 366 días. El texto viaja en la dirección, pero los registros solo guardan la ruta (RNF-10).

`GET /users` acepta `q`, que busca del mismo modo en el nombre y el usuario, y los filtros `role`, `custom_role_id` y `status` (`active`, `inactive`, `locked`).

`GET /roles` devuelve los roles del sistema y los propios con cuántas personas tiene cada uno, los permisos asignables y lo que cada permiso necesita. Un usuario con rol propio tiene `role: "custom"`, `custom_role_id` y `role_name`.

`GET /display` entrega las reservas confirmadas de hoy, según la fecha local de cada recurso, que aún faltan por atender. Se retiran al cerrarse y, si nadie marcó la llegada, al pasar su hora. Cada una trae horario, recurso y avance; el cliente o asunto es nulo y los campos no aparecen, salvo que estén marcados para la pantalla (DR-40). No incluye el calendario de cada reserva, porque junto a un nombre puede revelar un dato sensible. Agrega la hora del servidor, para no depender del reloj del televisor, y la versión en uso, para que la pantalla se recargue tras una actualización.

`GET /agenda` entrega sin páginas todo lo necesario para dibujar de 1 a 7 días: `resources` con su horario semanal, `blocks` y `bookings` no canceladas. Cada reserva trae los campos marcados para la tarjeta (`summary`), los pasos disponibles (`steps`) y si quedó sin atención (`affected`). `from` y `to` son fechas locales de cada recurso. Un recurso inactivo aparece solo si tiene reservas en el rango. Con `calendar_id` se devuelven los recursos de ese calendario y también lo que otros calendarios ocupan en ellos: si no, un horario ocupado parecería libre (DR-41).

`GET /dashboard` entrega el estado de hoy: totales por estado, en espera, en atención, ocupación por recurso, las próximas reservas, los siete días que siguen y cuántas de los últimos 30 días quedaron sin cerrar.

`GET /reports/summary` entrega los totales del período y del anterior de igual largo, y el detalle por día, calendario, recurso y hora de la semana. `from` y `to` son fechas inclusive, con un máximo de 366 días. Las tasas van de 0 a 1 y son nulas cuando no hay con qué calcularlas (DR-50). `days` y `hours` traen solo los que tienen reservas.

`GET /reports/report.xlsx` trae el resumen y el detalle en hojas separadas; `GET /reports/bookings.csv`, solo el detalle, en UTF-8 y separado por comas, para otros sistemas. Con más de 50.000 reservas responden `REPORT_TOO_LARGE`.

Los bloqueos se leen con `bookings.read_all` porque la agenda los muestra. `requester` no los ve: su motivo puede ser sensible.

Con una contraseña temporal solo se permiten `GET /auth/me`, `POST /auth/password` y `POST /auth/logout`; lo demás responde `PASSWORD_CHANGE_REQUIRED`.

`GET /auth/me` devuelve el usuario, su rol, la lista de **permisos** efectivos, el nombre y la zona horaria de la empresa, la versión en uso y el token CSRF. El frontend usa los permisos para mostrar acciones y artículos de ayuda; el servidor los valida igualmente.

`POST /users` y `POST /users/{id}/reset-password` devuelven `temporary_password` una única vez. `PATCH /users/{id}` cierra las sesiones de la persona solo si cambia su rol o la desactiva.

`GET /branding` entrega solo nombre, color, tema inicial, mensaje de ingreso y direcciones de las imágenes, porque la pantalla de ingreso las necesita. Las imágenes llevan su `sha256` en la dirección para poder guardarse en caché.

`PUT /settings/branding/assets/{kind}` recibe el archivo como cuerpo de la petición, sin `multipart`. El servidor reconoce el formato por el contenido e ignora el nombre y el tipo declarados. Reduce el logo a 1024 px y el icono a 256 px por lado.

`PUT /calendars/{id}/resources` recibe la lista completa de recursos del calendario: agrega los que falten y desactiva los que ya no estén.

`PUT /resources/{id}/availability` reemplaza la semana completa. Cada tramo lleva `weekday` (1 es lunes), `start_minute` y `end_minute`, en minutos de la hora local; 1440 es la medianoche final.

`GET /availability-blocks` devuelve los bloqueos que tocan el rango `from`–`to`; ambos son opcionales. `POST` recibe `resource_ids` (nulo: toda la empresa) y crea un bloqueo por recurso en una transacción. Las horas van en minutos locales, o ambas nulas para días completos.

`GET /calendars/{id}/slots` y `/next-slots` devuelven `{items}` con `resource_id`, `timezone`, `start_at` y `end_at`, en orden de hora y luego de nombre del recurso. Los instantes llevan el offset del recurso. `from` y `to` son fechas locales inclusive, con un máximo de 31 días. Con `booking_id`, el horario de esa reserva cuenta como libre: se usa al reprogramar y exige poder verla. Un calendario inactivo, o un recurso que no lo atiende, responde `NOT_FOUND`.

`GET /bookings/affected` devuelve, por páginas, las próximas reservas confirmadas que quedaron sin atención (`07` §6). `POST /availability-blocks`, `PUT /resources/{id}/availability`, `PATCH /resources/{id}` y `PATCH /settings` agregan a su respuesta `affected`: cuántas dejó fuera ese cambio.

`POST /calendars/from-template` recibe la plantilla, el nombre del calendario, los recursos existentes que se usarán (`resource_ids`), los nombres de los nuevos (`new_resources`) y su ubicación. Exige al menos un recurso y crea todo en una transacción.

`PUT /calendars/{id}/fields` recibe el formulario completo en el orden en que se muestra. Un campo con `id` se actualiza y uno sin `id` se crea. Los campos u opciones que no se envían quedan desactivados, no se borran (DR-30). El servidor genera `key` a partir de la etiqueta.

El `.ics` usa instantes UTC, el `id` de la reserva como `UID` y `version` como `SEQUENCE`. Es una copia: si la reserva cambia, hay que descargarlo otra vez.

## 3. Ejemplo: crear reserva

```http
POST /api/v1/bookings
```

```json
{
  "calendar_id": "0b6f…",
  "resource_id": "9a1c…",
  "start_at": "2026-05-11T09:00:00-04:00",
  "blocks": 2,
  "subject": "Luna, control anual",
  "extra_data": { "species": "dog" }
}
```

`201` devuelve la reserva con `blocks`, `end_at`, `status`, `version` y `timezone`. Modificar exige `version` en el cuerpo.

`PATCH /bookings/{id}` cambia solo lo enviado: `start_at`, `blocks` y `resource_id` reprograman; `subject` y `extra_data` editan. `extra_data` lleva el formulario vigente completo; los valores de campos u opciones retirados se conservan (DR-30). Un envío sin diferencias no crea versión ni evento. `POST /bookings/{id}/cancel` recibe `version` y un `reason` opcional.

La respuesta incluye `change_closes_at`, el último instante para reprogramar o cancelar sin excepción, y `steps`, lo que la persona puede registrar en ese momento: `arrive`, `start`, `complete`, `no-show` y `undo-step`. Son los mismos nombres de las rutas `POST /bookings/{id}/{paso}`, que reciben solo `version`. El servidor decide con la misma función que valida; el frontend muestra esos botones.

## 4. Errores

Formato `application/problem+json` (RFC 9457) con dos extensiones: `code` estable y `errors` por campo.

```json
{
  "type": "about:blank",
  "title": "El horario ya está ocupado",
  "status": 409,
  "code": "BOOKING_TIME_CONFLICT",
  "request_id": "…"
}
```

El frontend decide por `code`, nunca por el texto. No se exponen trazas ni detalles de SQL.

| HTTP | `code` | Causa |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | Inicio de sesión rechazado |
| 401 | `UNAUTHENTICATED` | Sin sesión válida |
| 403 | `FORBIDDEN` | Falta permiso |
| 403 | `CSRF_FAILED` | Token u origen inválido |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Contraseña temporal |
| 404 | `NOT_FOUND` | No existe o no es visible para el usuario |
| 405 | `METHOD_NOT_ALLOWED` | Método no admitido en la ruta |
| 409 | `BOOKING_TIME_CONFLICT` | Otra reserva o su margen ocupa el horario |
| 409 | `BOOKING_VERSION_CONFLICT` | La reserva cambió |
| 409 | `BOOKING_INVALID_TRANSITION` | El estado, la hora o el calendario no lo permiten, o la atención ya comenzó |
| 409 | `BOOKING_CHANGE_WINDOW_CLOSED` | Fuera de la ventana de cambio |
| 409 | `AVAILABILITY_RULE_OVERLAP` | Tramos superpuestos o contiguos |
| 409 | `DUPLICATE_VALUE` | Valor único repetido |
| 409 | `CONCURRENCY_CONFLICT` | Interbloqueo que persiste tras el reintento |
| 409 | `LAST_ADMIN` | Dejaría la instancia sin administrador |
| 409 | `ROLE_IN_USE` | El rol propio tiene usuarios y no se puede eliminar |
| 429 | `TOO_MANY_ATTEMPTS` | El origen superó los intentos de ingreso permitidos |
| 413 | `ASSET_TOO_LARGE` | Imagen de más de 512 KB |
| 422 | `ASSET_INVALID` | Formato no admitido o imagen dañada |
| 422 | `CURRENT_PASSWORD_INVALID` | La contraseña actual no coincide al cambiarla |
| 422 | `PASSWORD_REJECTED` | Contraseña nueva corta, muy común o igual a la actual; el motivo va en `title` |
| 422 | `VALIDATION_ERROR` | Petición mal formada |
| 422 | `CALENDAR_RANGE_INVALID` | La anticipación mínima supera el plazo máximo del calendario |
| 422 | `EXTRA_DATA_INVALID` | Campos extra |
| 422 | `FIELD_LIMIT_REACHED` | Más de 10 campos activos |
| 422 | `FIELD_TYPE_IMMUTABLE` | Se intentó cambiar el tipo de un campo guardado |
| 422 | `BOOKING_SLOT_UNAVAILABLE` | Inicio fuera de la grilla o de la ventana, o dentro de un bloqueo |
| 422 | `BOOKING_OUT_OF_RANGE` | Pasado, anticipación u horizonte |
| 422 | `REPORT_TOO_LARGE` | La exportación supera las 50.000 reservas |
| 500 | `INTERNAL_ERROR` | Fallo no previsto |
| 503 | `NOT_READY` | `/health/ready`: sin conexión a la base o con migraciones pendientes |
