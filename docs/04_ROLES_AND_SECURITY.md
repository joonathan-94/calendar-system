# 04 — Roles and Security (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `02`, `ADR/0001`, `ADR/0004`

## 1. Modelo de autorización

Cada usuario tiene un rol. El código no pregunta por roles sino por **permisos**; la correspondencia de los roles del sistema vive en un único módulo y la de los roles propios, en la base. Así se puede agregar un rol sin tocar los casos de uso.

## 2. Matriz de permisos

| Permiso | admin | supervisor | operator | requester | viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| `settings.manage` (datos y marca de la empresa) | ✔ | | | | |
| `users.manage` | ✔ | | | | |
| `catalog.manage` (calendarios, recursos, campos, plantillas) | ✔ | | | | |
| `availability.manage` (horarios y bloqueos) | ✔ | ✔ | | | |
| `catalog.read` | ✔ | ✔ | ✔ | ✔ | |
| `slots.read` | ✔ | ✔ | ✔ | ✔ | |
| `bookings.create` | ✔ | ✔ | ✔ | ✔ | |
| `bookings.read_all` (incluye leer bloqueos) | ✔ | ✔ | ✔ | | |
| `bookings.read_own` | ✔ | ✔ | ✔ | ✔ | |
| `bookings.change_all` (editar, reprogramar, cancelar) | ✔ | ✔ | ✔ | | |
| `bookings.change_own` | ✔ | ✔ | ✔ | ✔ | |
| `bookings.override_window` | ✔ | ✔ | | | |
| `bookings.close` (flujo del día, completar, inasistencia) | ✔ | ✔ | ✔ | | |
| `bookings.history` | ✔ | ✔ | ✔ | | |
| `display.read` | ✔ | ✔ | ✔ | | ✔ |
| `reports.read` (reportes y su exportación) | ✔ | ✔ | | | |

"Propia" significa creada por el usuario (`requested_by_user_id`).

### Roles propios (DR-51)

El `admin` puede crear roles eligiendo permisos de la matriz, salvo `settings.manage` y `users.manage`. Los cinco roles del sistema no se modifican.

Al marcar un permiso se agregan los que necesita, y el servidor lo exige aunque la petición no venga de la interfaz:

| Si incluye | Se agrega |
|---|---|
| Gestionar recursos y horarios | ver calendarios y la agenda completa |
| Crear reservas | ver horarios disponibles y las propias |
| Cambiar cualquier reserva | ver todas y cambiar las propias |
| Saltarse plazos | cambiar cualquier reserva |
| Flujo del día, historial o reportes | ver todas las reservas |

La sesión larga de pantalla es solo para el rol `viewer` del sistema, no para un rol propio.

## 3. Autenticación y sesiones

Base en `ADR/0004`.

- Se ingresa con un **nombre de usuario** (por ejemplo, `tony.soprano`), sin relación con un correo: de 3 a 40 letras sin tilde o números, separados por punto, guion o guion bajo. No distingue mayúsculas. El sistema no guarda correos.
- Contraseñas con **Argon2id**. Largo mínimo 12 (la empresa puede exigir más), sin reglas de composición; se rechazan las contraseñas más comunes.
- Token de sesión de 256 bits; en la base se guarda su SHA-256.
- Cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` activado salvo en desarrollo. En producción se llama `__Host-cs_session`, sin atributo `Domain`, para que no se comparta entre subdominios.
- Duración: 12 horas, con cierre por 2 horas de inactividad (valores iniciales; ver la tabla).
- **Sesión de pantalla:** 30 días, sin cierre por inactividad, solo para usuarios `viewer`.
- Cada persona ve sus sesiones abiertas y puede cerrarlas; el `admin`, las de todos.
- Cambiar la contraseña, el rol o desactivar un usuario revoca sus sesiones (DR-43), igual que cambiar los permisos de su rol propio.
- 5 intentos fallidos desde un mismo origen bloquean la cuenta para ese origen durante 15 minutos; 20 desde varios orígenes, la cuenta completa (DR-53). La respuesta es la misma para usuario inexistente, contraseña errada o cuenta bloqueada. Los errores al escribir la contraseña actual para cambiarla cuentan como intentos. El `admin` ve las cuentas bloqueadas y puede desbloquearlas.
- Un origen con 30 intentos fallidos en 15 minutos recibe `429` hasta que pase la ventana. Detrás de un proxy, el servidor debe recibir la dirección real del cliente.

### Reglas que la empresa puede ajustar (DR-52)

| Regla | Inicial | Mínimo | Máximo |
|---|:-:|:-:|:-:|
| Largo mínimo de contraseña | 12 | 12 | 64 |
| Intentos antes de bloquear | 5 | 3 | 10 |
| Minutos de bloqueo | 15 | 5 | 1440 |
| Minutos de inactividad | 120 | 5 | 480 |
| Horas de una sesión | 12 | 1 | 24 |
| Días de una sesión de pantalla | 30 | 1 | 90 |

### Alta y recuperación sin correo

1. La empresa y su primer `admin` se crean por línea de comandos al desplegar.
2. El `admin` crea usuarios con un rol y una contraseña temporal que debe cambiarse al primer ingreso. El sistema la genera y la muestra una sola vez.
3. El `admin` restablece contraseñas, con otra temporal, y desactiva usuarios. Los usuarios no se eliminan.
4. Si ningún `admin` puede ingresar, se recupera el acceso por línea de comandos en el servidor.

## 4. Protecciones de la aplicación

| Riesgo | Control |
|---|---|
| Acceso a reservas ajenas | Permiso y propiedad verificados en cada caso de uso; respuesta `404` ante lo que no se puede ver. |
| Cruce entre clientes | Instancias separadas: base, usuario de base de datos, `SECRET_KEY`, dirección y cookie propios. |
| CSRF | Frontend y API en el mismo origen; verificación de `Origin` y cabecera `X-CSRF-Token` en toda escritura. El token es un HMAC del identificador de sesión y se entrega en `GET /auth/me`. |
| XSS | Escape de React, sin HTML crudo, `Content-Security-Policy` restrictiva. |
| Inyección SQL | Consultas parametrizadas con SQLAlchemy. |
| Archivos de marca | Solo PNG, JPEG o WebP, verificados por contenido; máximo 512 KB y 2048 px por lado. Se vuelven a codificar, lo que elimina metadatos. SVG no se acepta porque puede contener código. |
| Asignación masiva | Esquemas Pydantic que rechazan atributos no declarados. |
| Cabeceras | `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'` y `X-Frame-Options`, `Permissions-Policy` sin cámara, micrófono ni ubicación, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy`; HSTS cuando hay HTTPS. |
| Adivinación de contraseñas | Argon2id, bloqueo por cuenta y origen, freno por origen y registro de actividad. |
| Secretos | Variables de entorno; `.env` fuera del repositorio. |
| Dependencias | Versiones fijadas y auditoría (`pip-audit`, `npm audit`). |

## 5. Red local y HTTPS

Con HTTP en una red local, las contraseñas, la cookie y los datos viajan sin cifrar. HTTP se acepta **solo** en `localhost` durante el desarrollo. Para cualquier uso desde otros dispositivos se requiere HTTPS (ver `DEPLOYMENT_ARCHITECTURE.md`).

## 6. Datos personales

El cliente o asunto y los campos extra pueden contener datos personales, incluso de salud.

- Recolectar solo lo necesario; en la vista de sala quedan ocultos por defecto.
- El texto de confirmación y el `.ics` incluyen solo empresa, asunto, recurso y horario, nunca campos extra.
- La marca es pública, porque se muestra antes de ingresar: no debe contener datos internos.
- No escribir sus valores en registros ni en mensajes de error.
- Un reporte descargado contiene esos datos y sale del control del sistema. Solo lo obtiene quien tiene `reports.read`, y cada descarga queda en los registros con el usuario y la cantidad de filas, sin su contenido.
- Un texto que comienza como fórmula (`=`, `+`, `-`, `@`) se exporta de modo que la planilla no lo ejecute.
- Usar datos ficticios en desarrollo, pruebas y capturas de portafolio.
- **Antes de vender o usar con datos reales:** revisar la legislación chilena de protección de datos (Ley 19.628 y su reforma, Ley 21.719) con asesoría legal. Según una fuente secundaria ([Cuatrecasas](https://www.cuatrecasas.com/es/latam/propiedad-intelectual/art/ley-posterga-proteccion-datos-personales), consultada el 1 de enero de 2027), la Ley 21.855, publicada el 23 de noviembre de 2026, aplazó la entrada en vigencia de la reforma al 15 de octubre de 2027; debe confirmarse en la fuente oficial. El MVP no incluye herramientas para atender solicitudes de una persona sobre sus datos, ni anonimización.
