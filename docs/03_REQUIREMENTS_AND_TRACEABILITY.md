# 03 — Requirements and Traceability (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `01`, `02`

Prioridad: **M** imprescindible para el MVP, **S** deseable dentro del MVP.

## 1. Requisitos funcionales

| ID | Requisito | Prio. |
|---|---|---|
| RF-01 | Iniciar y cerrar sesión. | M |
| RF-02 | Cambiar la propia contraseña. | M |
| RF-03 | Administrar usuarios y sus roles: filtrarlos, ver su último ingreso y desbloquearlos. | M |
| RF-04 | Configurar nombre y zona horaria de la empresa. | M |
| RF-05 | Administrar calendarios, su color y sus reglas, incluidos paso y margen. | M |
| RF-06 | Administrar recursos y asociarlos a calendarios. | M |
| RF-07 | Definir el horario semanal de cada recurso. | M |
| RF-08 | Registrar bloqueos por días u horas e informar reservas afectadas. | M |
| RF-09 | Definir campos extra por calendario. | M |
| RF-10 | Consultar cupos disponibles. | M |
| RF-11 | Crear una reserva, incluso en el cupo en curso si la registra el personal. | M |
| RF-12 | Ver la agenda por día y semana, filtrada por calendario y recurso. | M |
| RF-13 | Reprogramar y editar una reserva. | M |
| RF-14 | Cancelar una reserva. | M |
| RF-15 | Completar o marcar inasistencia. | M |
| RF-16 | Consultar el historial de una reserva. | S |
| RF-17 | Mostrar la vista de sala con refresco periódico. | M |
| RF-18 | Buscar reservas por fecha, estado y texto. | S |
| RF-19 | Inicializar una instancia (empresa y primer `admin`) y recuperar el acceso por línea de comandos. | M |
| RF-20 | Abrir desde cualquier pantalla un manual de usuario filtrado por los permisos de la persona, comenzando por el tema de la pantalla actual. | M |
| RF-21 | Buscar dentro del manual e imprimirlo. | S |
| RF-22 | Mostrar la versión en uso. | S |
| RF-23 | Elegir tema claro, oscuro o el del sistema, y ajustar tamaño de letra, calidez y contraste; recordar la elección. | M |
| RF-24 | Marcar llegada e inicio de atención, y deshacerlo. | M |
| RF-25 | Crear un calendario desde una plantilla de rubro. | M |
| RF-26 | Encontrar el próximo cupo disponible entre los recursos de un calendario. | M |
| RF-27 | Copiar el texto de confirmación y descargar el `.ics` de una reserva. | M |
| RF-28 | Configurar la marca con vista previa en ambos temas y restaurarla. | M |
| RF-29 | Ver al ingresar el estado del día: avance, ocupación, próximas reservas y pendientes. | S |
| RF-30 | Consultar indicadores de un período, compararlos con el anterior y descargarlos en Excel o CSV. | S |
| RF-31 | Crear roles propios eligiendo qué puede hacer cada uno. | S |
| RF-32 | Configurar las reglas de contraseñas, bloqueo y sesiones. | S |
| RF-33 | Ver las sesiones abiertas y cerrarlas: cada persona las suyas y el administrador todas. | S |
| RF-34 | Consultar el registro de actividad. | S |
| RF-35 | Definir las reglas que se proponen al crear un calendario. | S |

## 2. Requisitos no funcionales

| ID | Requisito | Verificación |
|---|---|---|
| RNF-01 | Funciona en las dos últimas versiones de Chrome, Edge, Firefox y Safari, incluidos sus equivalentes móviles. Mínimos: Chrome 111, Firefox 128, Safari 16.4. | Pruebas E2E en tres motores |
| RNF-02 | Utilizable desde 360 px de ancho hasta pantallas de sala 1080p. | Pruebas por viewport |
| RNF-03 | Accesibilidad WCAG 2.2 nivel AA en los flujos principales. | Análisis automático y revisión manual |
| RNF-04 | El servidor corre en Windows, Linux y macOS sin cambios de código. | Guía de despliegue probada |
| RNF-05 | Configuración solo por variables de entorno; sin secretos en el repositorio. | Revisión |
| RNF-06 | Objetivo de respuesta p95: consulta de cupos de 7 días y creación de reserva bajo 500 ms, con 20 recursos y 10.000 reservas en LAN. | Prueba de carga simple |
| RNF-07 | Contraseñas con Argon2id; sesiones revocables; protección CSRF. | Pruebas de seguridad |
| RNF-08 | Cada instancia tiene base de datos, secretos, dirección y respaldos propios, y se despliega y actualiza con el mismo procedimiento. | Dos instancias en paralelo; actualizar una sin afectar la otra |
| RNF-09 | Respaldo y restauración documentados y probados. | Ensayo de restauración |
| RNF-10 | Registros estructurados sin contraseñas, tokens, cliente o asunto ni campos extra. | Revisión |
| RNF-11 | Las animaciones no retrasan ninguna acción y respetan la preferencia de movimiento reducido. | Pruebas de interfaz |

Las cifras de RNF-06 son objetivos de diseño, no mediciones.

## 3. Matriz de trazabilidad

| Requisito | Reglas | Endpoints (`/api/v1`) | Tablas | Pruebas |
|---|---|---|---|---|
| RF-01, RF-02 | DR-04, DR-43 | `/auth/*` | `users`, `sessions` | TC-AUTH |
| RF-03 | DR-02, DR-03, DR-42, DR-43 | `/users` | `users` | TC-SEC |
| RF-04 | DR-01, DR-07 | `/settings` | `company_settings` | TC-CAT |
| RF-05, RF-06 | DR-11, DR-41, DR-44 | `/calendars`, `/resources` | `calendars`, `resources`, `calendar_resources` | TC-CAT |
| RF-07 | DR-07, DR-13 | `/resources/{id}/availability` | `availability_rules` | TC-AVL |
| RF-08 | DR-35, DR-36 | `/availability-blocks` | `availability_blocks` | TC-AVL |
| RF-09 | DR-27 a DR-30 | `/calendars/{id}/fields` | `calendar_fields` | TC-FORM |
| RF-10 | DR-08, DR-09, DR-15, DR-35, DR-38, DR-44 | `/calendars/{id}/slots` | — (derivado) | TC-AVL, TC-DST |
| RF-11 | DR-11 a DR-20, DR-26, DR-38, DR-44 | `POST /bookings` | `bookings`, `booking_events` | TC-BOOK, TC-CONC |
| RF-12 | DR-36, DR-40, DR-41 | `GET /agenda` | `bookings` | TC-SEC, TC-UI |
| RF-18 | DR-40 | `GET /bookings` | `bookings` | TC-SEC |
| RF-13 | DR-23, DR-24, DR-37, DR-39, DR-49 | `PATCH /bookings/{id}` | `bookings`, `booking_events` | TC-BOOK, TC-CONC |
| RF-14, RF-15 | DR-18, DR-21, DR-23, DR-24, DR-39, DR-45 | `/bookings/{id}/cancel`, `/complete`, `/no-show` | `bookings`, `booking_events` | TC-BOOK |
| RF-16 | DR-22 | `/bookings/{id}/events` | `booking_events` | TC-BOOK |
| RF-17 | DR-40 | `/display` | `bookings` | TC-SEC |
| RF-19 | DR-01, DR-42 | CLI | `company_settings`, `users` | TC-CLI |
| RF-20, RF-21, RF-22 | DR-02 | `GET /auth/me` (permisos y versión) | — (contenido en el frontend) | TC-HELP |
| RF-23 | — | — | — (preferencia en el navegador) | TC-UI |
| RF-24 | DR-21, DR-45 | `/bookings/{id}/arrive`, `/start`, `/undo-step` | `bookings`, `booking_events` | TC-FLOW |
| RF-25 | DR-46 | `/calendar-templates`, `/calendars/from-template` | `calendars`, `calendar_fields`, `resources`, `availability_rules` | TC-CAT |
| RF-26 | DR-15, DR-38 | `/calendars/{id}/next-slots` | — (derivado) | TC-AVL |
| RF-27 | DR-32, DR-40 | `/bookings/{id}/calendar.ics` | `bookings` | TC-BOOK |
| RF-28 | DR-47, DR-48 | `/branding`, `/settings/branding` | `company_settings`, `brand_assets` | TC-BRAND |
| RF-29 | DR-36, DR-50 | `/dashboard` | `bookings`, `availability_rules`, `availability_blocks` | TC-REP |
| RF-30 | DR-02, DR-50 | `/reports/summary`, `/reports/report.xlsx`, `/reports/bookings.csv` | `bookings`, `availability_rules`, `availability_blocks` | TC-REP |
| RF-31 | DR-43, DR-51 | `/roles` | `custom_roles`, `users` | TC-SEC |
| RF-32 | DR-52, DR-53 | `/settings/security` | `company_settings`, `login_locks` | TC-SEC |
| RF-33 | DR-43, DR-52 | `/auth/sessions`, `/sessions` | `sessions` | TC-SEC |
| RF-34 | DR-54 | `/activity` | `audit_events` | TC-SEC |
| RF-35 | DR-01 | `/calendar-defaults` | `company_settings` | TC-CAT |

Reglas que no dependen de un solo requisito:

| Regla | Dónde se verifica |
|---|---|
| DR-05 | Tipos de columna en `06`; TC-DST |
| DR-06 | Restricción de exclusión; TC-CONC (intervalos adyacentes) |
| DR-10 | TC-DST y TC-BOOK (cambio de margen sin efecto en reservas existentes) |
| DR-25, DR-31, DR-33 | Exclusiones: revisión de alcance, sin prueba automática |
| DR-34 | RNF-01 y RNF-04 |

La fase en que se construye cada requisito está en `12`.
