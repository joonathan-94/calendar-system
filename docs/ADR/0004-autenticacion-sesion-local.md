# ADR-0004 — Autenticación local mediante sesión opaca, cookie `HttpOnly` y persistencia en PostgreSQL

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-30 (revisado 2026-12-31)
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

El MVP opera en un entorno local-first (Windows + FastAPI + PostgreSQL) sin proveedores externos de identidad (OAuth/OIDC) ni servicios cloud. Cada instancia atiende a una empresa (ADR-0001) y distingue roles (administrador, supervisor, operador/profesional, solicitante interno y `viewer` para pantallas/TV de sala).

Se requiere un mecanismo de autenticación seguro, auditable y con capacidad de revocación inmediata (logout, desactivación de usuario, cambio de contraseña o cierre de sesiones en pantallas compartidas), evitando almacenar credenciales o tokens vulnerables a XSS en el navegador.

## Decisión

1. **Sesión opaca en servidor:**
   - Al iniciar sesión, el backend genera un token aleatorio criptográficamente seguro (por ejemplo, 256 bits vía `secrets.token_urlsafe(32)`).
   - El cliente recibe únicamente el token en una cookie `HttpOnly`, `SameSite=Lax` y `Path=/`. La bandera `Secure` se habilita en entornos con HTTPS y se configura condicionalmente para desarrollo local sobre HTTP (`localhost`).
   - En base de datos **no** se almacena el token en texto plano, sino su hash (`SHA-256`, suficiente para un token aleatorio de 256 bits) para reducir el impacto ante una fuga de la tabla `sessions`.

2. **Persistencia y ciclo de vida de sesiones (`sessions`):**
   - Tabla `sessions` con campos mínimos: `id` (UUID), `user_id`, `token_hash` (único), `created_at`, `expires_at`, `revoked_at`, `last_seen_at`, `ip_address`, `user_agent`.
   - Expiración absoluta de 12 horas y por inactividad de 2 horas, configurables. Los usuarios `viewer` usan una sesión de pantalla de 30 días sin expiración por inactividad.
   - Revocación inmediata mediante `revoked_at` en logout, cambio/reseteo de contraseña, cambio de rol, desactivación del usuario o acción administrativa.
   - Limpieza periódica de sesiones expiradas/revocadas (tarea local al iniciar o al ejecutar operaciones de mantenimiento).

3. **Contraseñas y usuarios:**
   - Almacenamiento con función de derivación lenta y resistente a GPU (Argon2id).
   - Nunca se almacenan contraseñas en texto plano ni se devuelven hashes en respuestas de API.

4. **Autorización:**
   - En cada petición protegida se verifica que el usuario esté activo y que su rol incluya el permiso requerido.

5. **Protección CSRF y manejo en frontend:**
   - Al usar cookies para autenticación, los endpoints de escritura exigen protección CSRF mediante verificación de `Origin` y una cabecera `X-CSRF-Token` derivada por HMAC del identificador de sesión, junto con `SameSite=Lax`.
   - El frontend (React + Vite) consume la API desde el mismo origen y nunca manipula el token de sesión desde JavaScript.

6. **Pantallas / TV de sala (`viewer`):**
   - Utilizan el mismo mecanismo de sesión con un usuario de rol `viewer` (solo lectura) y permisos restringidos exclusivamente a endpoints de consulta/dashboard/calendario; no requieren un esquema de autenticación anónimo separado en el MVP.

7. **Cuentas:** el `admin` restablece contraseñas; si ningún `admin` puede ingresar, se usa la línea de comandos. Cinco intentos fallidos bloquean la cuenta 15 minutos.
8. **Cookie en producción:** `__Host-cs_session`, sin atributo `Domain`, para que instancias en subdominios distintos no la compartan.

## Alternativas consideradas

- **JWT en `localStorage`:** descartado por alta exposición a XSS y dificultad de revocación inmediata.
- **JWT en cookie `HttpOnly` (stateless):** descartado como mecanismo principal; aunque reduce consultas a BD, la revocación inmediata requiere listas negras o versionado de tokens, perdiendo la simplicidad esperada en un entorno local donde PostgreSQL es rápido y cercano.
- **HTTP Basic Auth:** descartado por mala UX, falta de logout real y gestión pobre de sesiones.
- **OAuth/OIDC o servicios externos (Auth0, Keycloak, etc.):** descartado por restricción local-first y ausencia de dependencias cloud/servicios externos.

## Consecuencias

- **Positivas:**
  - Revocación inmediata y auditoría de sesiones activas.
  - Resistente a robo de token por XSS al no ser accesible desde JavaScript.
  - Modelo alineado con local-first y despliegue dedicado por empresa sin dependencias externas.
- **Negativas / Trade-offs:**
  - Cada request autenticado requiere consulta a `sessions` (y al usuario), costo despreciable en local pero a considerar si crece.
  - Requiere implementar correctamente CSRF y transición de cookies `Secure` entre HTTP local y HTTPS en producción.
  - Necesita disciplina en limpieza de sesiones y en invalidación al cambiar contraseña/desactivar usuarios.