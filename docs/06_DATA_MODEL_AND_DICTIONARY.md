# 06 — Data Model and Dictionary (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `02`, `ADR/0001`, `ADR/0003`, `ADR/0007`, `ADR/0011`

## 1. Diagrama

```mermaid
erDiagram
    users ||--o{ sessions : abre
    custom_roles |o--o{ users : define
    users ||--o{ login_locks : acumula
    users |o--o{ audit_events : realiza
    calendars ||--o{ calendar_resources : ofrece
    resources ||--o{ calendar_resources : atiende
    calendars ||--o{ calendar_fields : define
    resources ||--o{ availability_rules : tiene
    resources |o--o{ availability_blocks : bloquea
    calendar_resources ||--o{ bookings : recibe
    users ||--o{ bookings : solicita
    bookings ||--o{ booking_events : historia
    users ||--o{ booking_events : registra
    users ||--o{ availability_blocks : crea
```

`company_settings` y `brand_assets` contienen los datos y la marca de la única empresa y no necesitan relaciones. No hay columnas de empresa en las demás tablas.

## 2. Convenciones

- Claves primarias `uuid`.
- Instantes en `timestamptz`; todas las tablas llevan `created_at` y las mutables `updated_at`.
- Nombres en inglés, `snake_case`, tablas en plural.
- Estados y roles: `text` con `CHECK`.
- No se borran registros con historia; se desactivan (`is_active`).
- El diccionario omite en cada tabla las columnas comunes `id` y las marcas de tiempo.

## 3. Diccionario

### `company_settings`
Una sola fila.

| Columna | Tipo | Regla |
|---|---|---|
| `id` | smallint | PK, `CHECK (id = 1)` |
| `name` | text | obligatorio |
| `timezone` | text | IANA válida |
| `accent_color` | text | `#rrggbb`; nulo: color base |
| `default_theme` | text | `system` (por defecto), `light`, `dark` |
| `login_message` | text | nulo; máximo 160 caracteres, texto plano |
| `show_logo_on_display` | boolean | por defecto `true` |

Reglas de acceso (DR-52): `password_min_length`, `max_failed_logins`, `lock_minutes`, `session_idle_minutes`, `session_ttl_hours`, `display_session_days`, cada una con sus límites como restricción. `calendar_defaults` (jsonb, opcional) guarda lo que se propone al crear un calendario.

### `brand_assets`
| Columna | Tipo | Regla |
|---|---|---|
| `kind` | text | PK: `logo_light`, `logo_dark`, `icon` |
| `content_type` | text | `image/png`, `image/jpeg`, `image/webp` |
| `content` | bytea | máximo 512 KB |
| `sha256` | text | versión para la caché del navegador |

### `users`
| Columna | Tipo | Regla |
|---|---|---|
| `id` | uuid | PK |
| `username` | text | único, en minúsculas; 3 a 40 caracteres |
| `full_name` | text | |
| `password_hash` | text | Argon2id |
| `role` | text | `admin`, `supervisor`, `operator`, `requester`, `viewer` |
| `is_active` | boolean | |
| `must_change_password` | boolean | |
| `failed_login_count` | int | |
| `locked_until` | timestamptz | nulo |

### `custom_roles`

Roles propios (DR-51). `id`, `name` (único sin distinguir mayúsculas), `description` (opcional), `permissions` (arreglo de texto), `created_at`, `updated_at`.

En `users`, `role` vale `custom` cuando `custom_role_id` apunta a uno de estos roles (restricción `ck_users_custom_role`). `last_login_at` guarda el último ingreso.

### `login_locks`

Fallos por cuenta y origen (DR-53): `user_id` y `origin` (dirección del cliente) como clave, `failures`, `locked_until`.

### `audit_events`

Registro de actividad (DR-54): `id`, `at`, `actor_user_id` y `actor` (nulos si no hay sesión), `action`, `target`, `ip_address`. Se borra lo anterior a 180 días.

### `sessions`
| Columna | Tipo | Regla |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK |
| `token_hash` | bytea | único |
| `expires_at` | timestamptz | |
| `last_seen_at` | timestamptz | actualizado como máximo una vez por minuto |
| `revoked_at` | timestamptz | nulo |
| `ip_address` | inet | |
| `user_agent` | text | |

### `calendars`
| Columna | Tipo | Regla |
|---|---|---|
| `name` | text | único, sin distinguir mayúsculas |
| `description` | text | nulo |
| `subject_label` | text | nulo: se muestra "Cliente o asunto" |
| `color` | text | clave de una paleta cerrada, legible en ambos temas |
| `block_minutes` | int | 5–480, múltiplo de 5 |
| `slot_step_minutes` | int | 5–480, múltiplo de 5; por defecto, igual a `block_minutes` |
| `buffer_minutes` | int | 0–240, múltiplo de 5; por defecto 0 |
| `max_blocks` | int | 1–12 |
| `change_window_minutes` | int | ≥ 0, por defecto 1440 |
| `min_notice_minutes` | int | ≥ 0, por defecto 0; menor que `max_advance_days`, o nunca habría cupos |
| `max_advance_days` | int | 1–730, por defecto 90 |
| `allow_no_show` | boolean | por defecto `true` |
| `day_flow_enabled` | boolean | por defecto `true` |
| `show_subject_on_display` | boolean | por defecto `false` |
| `is_active` | boolean | |

### `resources`
| Columna | Tipo | Regla |
|---|---|---|
| `name` | text | único junto con `location`, sin distinguir mayúsculas |
| `location` | text | nulo; dos recursos sin ubicación no pueden repetir nombre |
| `timezone` | text | nulo: hereda de la empresa |
| `is_active` | boolean | |

### `calendar_resources`
PK `(calendar_id, resource_id)`; `is_active`. No se elimina: se desactiva.

### `calendar_fields`
| Columna | Tipo | Regla |
|---|---|---|
| `calendar_id` | uuid | FK |
| `key` | text | `^[a-z][a-z0-9_]{0,39}$`, única por calendario, inmutable |
| `label` | text | |
| `type` | text | `text`, `number`, `select`, `boolean`, `date`; inmutable |
| `required` | boolean | |
| `position` | int | |
| `options` | jsonb | solo `select`; lista de `{value, label, is_active}`; las opciones quitadas se desactivan |
| `show_in_summary` | boolean | visible en la tarjeta de la agenda |
| `visible_on_display` | boolean | por defecto `false` |
| `is_active` | boolean | máximo 10 activos |

### `availability_rules`
| Columna | Tipo | Regla |
|---|---|---|
| `resource_id` | uuid | FK |
| `weekday` | smallint | 1 (lunes) a 7 (domingo) |
| `start_minute` | smallint | 0–1439, hora local |
| `end_minute` | smallint | 1–1440, mayor que `start_minute` |

Exclusión sobre `(resource_id, weekday, int4range(start_minute, end_minute))`; la aplicación además rechaza tramos contiguos.

### `availability_blocks`
| Columna | Tipo | Regla |
|---|---|---|
| `resource_id` | uuid | FK; nulo: toda la empresa |
| `starts_on` | date | |
| `ends_on` | date | ≥ `starts_on`, inclusive |
| `start_minute`, `end_minute` | smallint | ambos nulos: días completos; si no, franja local de cada día, con `end_minute > start_minute` |
| `reason` | text | nulo |
| `created_by_user_id` | uuid | FK a `users` |

### `bookings`
| Columna | Tipo | Regla |
|---|---|---|
| `calendar_id`, `resource_id` | uuid | FK compuesta a `calendar_resources` |
| `subject` | text | cliente o asunto, 1–120 caracteres |
| `start_at`, `end_at` | timestamptz | `end_at > start_at` |
| `blocks` | smallint | ≥ 1; cantidad de bloques reservada. Se guarda porque no se puede deducir si luego cambia `block_minutes` |
| `occupied_until` | timestamptz | `≥ end_at`; incluye el margen vigente al reservar |
| `status` | text | `confirmed`, `cancelled`, `completed`, `no_show` |
| `arrived_at`, `service_started_at` | timestamptz | nulos; no hay inicio sin llegada |
| `requested_by_user_id` | uuid | FK a `users` |
| `extra_data` | jsonb | objeto, por defecto `{}` |
| `version` | int | comienza en 1 |

```sql
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
EXCLUDE USING gist (
  resource_id     WITH =,
  tstzrange(start_at, occupied_until, '[)') WITH &&
) WHERE (status <> 'cancelled');
```

### `booking_events`
Solo inserción.

| Columna | Tipo | Regla |
|---|---|---|
| `booking_id` | uuid | FK |
| `actor_user_id` | uuid | FK a `users` |
| `event_type` | text | `created`, `rescheduled`, `updated`, `arrived`, `started`, `step_undone`, `cancelled`, `completed`, `no_show` |
| `previous_values` | jsonb | inicio, fin, bloques, recurso, asunto o campos anteriores |
| `reason` | text | nulo |
| `outside_window` | boolean | |
| `occurred_at` | timestamptz | |

## 4. Índices

| Tabla | Índice | Consulta |
|---|---|---|
| `bookings` | GiST de la exclusión | solapamientos |
| `bookings` | `(start_at)` | agenda |
| `bookings` | `(resource_id, start_at)` | agenda por recurso |
| `bookings` | `(requested_by_user_id, start_at)` | mis reservas |
| `booking_events` | `(booking_id, occurred_at)` | historial |
| `availability_rules` | `(resource_id, weekday)` | cupos |
| `availability_blocks` | `(starts_on, ends_on)` | cupos |
| `sessions` | `(user_id)`, `(expires_at)` | revocación y limpieza |

No se agrega índice GIN sobre `extra_data` hasta que una consulta real lo justifique.
