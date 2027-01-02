# 05 — System Architecture (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `ADR/0006`, `ADR/0008`, `ADR/0010`

## 1. Vista general

```mermaid
flowchart LR
    subgraph Clientes
        A[Computador]
        B[Tablet o teléfono]
        C[Pantalla de sala]
    end
    subgraph Servidor
        W[Frontend compilado]
        API[API FastAPI]
        DB[(PostgreSQL)]
    end
    A & B & C -->|HTTPS, mismo origen| W
    A & B & C -->|/api/v1| API
    API --> DB
```

**Monolito modular**: un backend, una base de datos y una aplicación web. Frontend y API se sirven desde el mismo origen, así no se necesita CORS. Cada cliente tiene su propia copia de este conjunto.

## 2. Stack

| Capa | Tecnología |
|---|---|
| Backend | Python 3.12+, FastAPI, Pydantic 2 |
| Persistencia | SQLAlchemy 2 (síncrono), psycopg 3, Alembic |
| Base de datos | PostgreSQL 16+ con `btree_gist` |
| Zonas horarias | `zoneinfo` + paquete `tzdata` |
| Imágenes | Pillow (validar y volver a codificar logos) |
| Planillas | XlsxWriter (solo escribe; BSD) |
| Frontend | React, TypeScript 5.9, Vite, Tailwind CSS 4 |
| Datos en frontend | TanStack Query, React Router |
| Tipografía | Figtree (SIL OFL 1.1), servida por la propia aplicación |
| Pruebas | Pytest, Vitest, Testing Library, Playwright |
| Herramientas | Node 26 LTS, pip con entorno virtual |

Notas:

- **Acceso a datos síncrono:** es más simple y suficiente para la carga prevista; evita particularidades del bucle asíncrono en Windows.
- **`tzdata`:** Windows no trae la base IANA; sin el paquete, `zoneinfo` falla. Debe mantenerse actualizado en todos los sistemas donde se quiera controlar la versión.
- **TypeScript 5.9:** a enero de 2027, `openapi-typescript` exige la serie 5 y `typescript-eslint` no admite la 7. Se actualizará cuando ambas lo permitan.
- **Licencias:** preferir MIT, BSD y Apache; revisar cualquier copyleft antes de incorporarlo. La agenda se construye propia para no depender de vistas de recursos de pago en librerías de calendario.

## 3. Capas y módulos

```
api  ->  application  ->  domain
                |
          infrastructure
```

| Capa | Responsabilidad | Regla |
|---|---|---|
| `api` | HTTP, esquemas, sesión | Sin lógica de negocio |
| `application` | Casos de uso y transacciones | Una transacción por caso de uso |
| `domain` | Reglas, motor de cupos, estados, permisos | Sin FastAPI ni SQLAlchemy |
| `infrastructure` | Repositorios, reloj, hashing | Implementa lo que el dominio necesita |

Módulos: `identity`, `settings`, `catalog`, `availability`, `bookings`, `display`, `reports` (solo lectura).

```
backend/
  app/
    core/            configuración, errores, base de datos, seguridad
    modules/<modulo>/{api,application,domain,infrastructure}
    cli.py
  migrations/
  tests/
frontend/
  src/{app,features,shared}
  e2e/
docs/
```

## 4. Patrones

- **Un solo código para todos los clientes:** sin ramas ni condicionales por cliente; lo que varía es configuración y datos.
- **Motor de cupos puro:** recibe reglas, bloqueos, reservas y un reloj; devuelve cupos. Se prueba sin base de datos.
- **Reloj inyectado:** ninguna regla llama directamente a la hora del sistema.
- **Políticas de permiso:** los casos de uso piden permisos, no roles.
- **Errores de dominio:** excepciones con código estable, traducidas a HTTP en un solo lugar.
- **La base de datos como última defensa:** restricciones para lo que no puede fallar.
- **Ayuda como contenido versionado:** el manual son archivos Markdown en `frontend/src/features/help/content/`, incluidos en la compilación. No requiere tablas, gestor de contenidos ni servicios externos.
- **Plantillas de rubro como datos versionados:** archivos JSON en el backend, validados con los mismos esquemas que la API. Agregar un rubro no requiere programar reglas.
- **Marca como datos:** colores y opciones en `company_settings` e imágenes en `brand_assets`. Nada se escribe en disco y todo entra en el respaldo de la base.

- **Gráficos e iconos propios:** son SVG y HTML con los colores del tema. Evitan una librería pesada y cada gráfico tiene su tabla equivalente.
- **Indicadores calculados en la base:** los reportes agrupan con SQL y nunca cargan las reservas una a una; solo la exportación las recorre, con un máximo de 50.000.

No se crean interfaces, eventos ni adaptadores sin un uso actual.

### Velocidad

- Cada pantalla se descarga al abrirla; las que la persona puede usar se adelantan cuando la primera ya está lista. Los archivos compilados llevan una huella en el nombre y el navegador los conserva.
- Las respuestas de más de 1 KB viajan comprimidas.
- Los listados van por páginas y los catálogos largos tienen buscador. La agenda de la semana muestra 25 reservas por día y enlaza al día completo.
- La vista ya cargada se conserva mientras llega la nueva. Si la espera es breve no se muestra ningún aviso; si no, una línea superior o un esqueleto.

Mediciones de referencia en un equipo de desarrollo, con 50.000 reservas en un año y 20 recursos: panel de inicio 32 ms, reporte de 30 días 28 ms, reporte de un año 152 ms, CSV de 50.000 filas 0,7 s y Excel 3,6 s. No incluyen la red. La prueba de carga formal (RNF-06) está en F7.

## 5. Preparación para crecer

- El backend no guarda estado en memoria ni archivos: las sesiones están en PostgreSQL, por lo que admite varios procesos.
- Toda configuración entra por variables de entorno.
- Registros a la salida estándar.
- `GET /health/live` y `GET /health/ready`.
- La API está versionada (`/api/v1`).
- Una futura notificación o integración reaccionará a `booking_events`, sin cambiar las reglas.

## 6. Configuración

| Variable | Uso | Por defecto |
|---|---|---|
| `APP_ENV` | `development` o `production` | `production` |
| `DATABASE_URL` | Conexión a PostgreSQL | obligatoria |
| `SECRET_KEY` | HMAC de CSRF; mínimo 32 caracteres | obligatoria |
| `PUBLIC_ORIGIN` | Origen permitido | obligatoria |
| `SESSION_COOKIE_SECURE` | Cookie solo por HTTPS | `true` |
| `SESSION_TTL_HOURS` | Duración de sesión | `12` |
| `SESSION_IDLE_MINUTES` | Inactividad | `120` |
| `DISPLAY_SESSION_TTL_DAYS` | Sesión de pantalla | `30` |
| `DEFAULT_TIMEZONE` | Zona inicial | `America/Santiago` |
| `LOG_LEVEL` | Nivel de registro | `INFO` |
| `FRONTEND_DIST_DIR` | Carpeta del frontend compilado que sirve la API | sin valor |
| `TEST_DATABASE_URL` | Base de datos de las pruebas (su nombre termina en `_test`) | solo desarrollo |

El servidor no inicia con valores inválidos, ni en producción con `SESSION_COOKIE_SECURE=false`. Las opciones de la línea de comandos son `python -m app.cli init` y `python -m app.cli recover-admin`.

Los tipos del frontend se generan desde la API: `python ../scripts/export_openapi.py` en `backend` y luego `npm run api:types` en `frontend`. Una prueba avisa si el contrato exportado quedó atrasado.
