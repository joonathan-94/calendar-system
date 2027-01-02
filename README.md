# Calendar System

**Professional Calendar & Scheduling Platform**

Aplicación web para agendar y atender reservas, medir el uso de cada recurso y mostrar la jornada en una pantalla. Se adapta a distintos rubros por configuración, sin cambiar el código.

![Calendar System: agenda y reservas para su empresa, con la agenda del día por recurso](docs/images/social-preview.png)

- **Nunca dos reservas en el mismo horario:** lo garantiza la base de datos, aunque dos personas confirmen a la vez.
- **Sin instalación para quien la usa:** basta un navegador moderno, en computador, tableta, teléfono o televisor.
- **Autoalojada:** cada empresa tiene su propia instancia y su propia base de datos, sin depender de servicios externos.

## Para quién sirve

| Rubro | Qué se reserva | Ejemplo |
|---|---|---|
| Logística | Andenes y rampas | Recepción de mercadería y retiro de carga en los mismos andenes |
| Salud | Box y profesionales | Consultas, controles y exámenes |
| Servicios | Puestos y especialistas | Peluquería, taller mecánico, veterinaria |
| Deporte y recintos | Canchas y salas | Arriendo por bloques de una hora |
| Oficinas | Salas y agendas | Reuniones y atención de público |

Incluye 14 plantillas que dejan un rubro configurado en pocos pasos.

## Qué hace

### Agendar sin errores

- Encuentra el próximo cupo disponible entre todos los recursos.
- Respeta horarios, pausas, feriados, márgenes de preparación, zonas horarias y cambios de hora.
- Cada calendario tiene su propio formulario: patente, especie, orden de compra o lo que se necesite.

### Operar el día

![Agenda del día con una columna por recurso](docs/images/agenda.png)

![Panel de inicio con el estado del día, las próximas reservas y la ocupación de cada recurso](docs/images/inicio.png)

- Agenda por día y semana, con una columna por recurso.
- Llegada, atención y término de cada reserva, con historial de cambios.
- Búsqueda por nombre o por cualquier dato del formulario.
- Vista de sala para un televisor, que oculta los datos personales de fábrica.

![Pantalla de sala con las reservas de ahora y las próximas](docs/images/sala.png)

### Medir y decidir

![Reporte de un mes con indicadores, reservas por día y horas de mayor demanda](docs/images/reportes.png)

- Ocupación, inasistencias, cancelaciones y espera, comparadas con el período anterior.
- Horas de mayor demanda y uso de cada recurso y calendario.
- Descarga en Excel o CSV, e impresión.

### Hacerla propia

| Tema claro | Tema oscuro |
|---|---|
| ![Pantalla de ingreso en tema claro](docs/images/ingreso-claro.png) | ![Pantalla de ingreso en tema oscuro](docs/images/ingreso-oscuro.png) |

- Logo, color y mensaje de la empresa, con contraste legible en ambos temas.
- Cada persona puede agrandar la letra, usar colores cálidos que cansan menos la vista o subir el contraste.
- Cinco roles listos y roles propios a medida, con permisos que también valida el servidor.
- Cuentas con filtros por rol y estado, último ingreso y desbloqueo.
- Reglas de seguridad ajustables, sesiones abiertas a la vista y registro de actividad.
- Manual integrado en español: cada persona ve solo lo que puede hacer.

## Detrás de la interfaz

| Problema | Cómo se resuelve |
|---|---|
| Dos personas toman el mismo cupo a la vez | Restricción de exclusión de PostgreSQL; una prueba lanza 20 solicitudes simultáneas y exige un solo éxito |
| Dos personas editan la misma reserva | Cada reserva lleva su versión: la segunda recibe un aviso y ve qué cambió |
| El reloj se adelanta o se atrasa | Instantes en UTC y cálculo de cupos en la hora local de cada recurso, probado con los cambios de hora de Chile |
| Muchos datos | Indicadores calculados en la base, listados por páginas y pantallas que se descargan al abrirlas |
| Datos personales | Fuera de los registros y ocultos en la pantalla de sala |
| Accesibilidad | Uso completo con teclado y contraste AA en ambos temas, con análisis automático |

Con 50.000 reservas en un equipo de desarrollo, el servidor calcula el panel de inicio en 32 ms y un reporte de un año en 152 ms. Cada decisión importante está explicada en [docs/ADR](docs/ADR/).

## Estado del proyecto

En desarrollo. Todas las funciones del MVP están construidas. **Falta la preparación para instalarlo en una empresa**: HTTPS, respaldo y guía de despliegue. Por ahora se usa en un solo equipo.

| Fase | Contenido | Estado |
|---|---|---|
| F0 | Documentación base | Terminada |
| F1 | Esqueleto: servidor, web, base de datos, temas y pruebas | Terminada |
| F2 | Acceso, usuarios, permisos y marca de la empresa | Terminada |
| F3 | Calendarios, recursos, horarios y plantillas de rubro | Terminada |
| F4 | Bloqueos y cálculo de cupos | Terminada |
| F5 | Reservas y flujo del día | Terminada |
| F6 | Agenda y vista de sala | Terminada |
| Revisión | Rediseño, panel de inicio, reportes y velocidad | Terminada |
| F7 | HTTPS, respaldo y guía de despliegue | Pendiente |

El detalle, y lo que queda fuera por ahora, está en el [plan](docs/12_ROADMAP_AND_RISKS.md) y en el [alcance](docs/01_PRODUCT_AND_SCOPE.md).

## Tecnología

| Componente | Herramientas |
|---|---|
| Servidor | Python, FastAPI, Pydantic |
| Base de datos | PostgreSQL, SQLAlchemy, Alembic |
| Web | React, TypeScript, Vite, Tailwind CSS |
| Pruebas | Pytest, Vitest, Playwright |

```
backend/    API, migraciones y sus pruebas
frontend/   aplicación web y pruebas de navegador
scripts/    comprobaciones del proyecto
docs/       documentación y decisiones de arquitectura
```

## Puesta en marcha

Los comandos son para Git Bash, Linux y macOS, y parten desde la raíz del proyecto.

### 1. Requisitos

- Python 3.12 o superior
- Node 26
- PostgreSQL 16 o superior

### 2. Base de datos

Crea el usuario de la aplicación y dos bases de su propiedad: una para desarrollar y otra para las pruebas. El primer comando pide la contraseña nueva de ese usuario; usa solo letras y números, porque irá dentro de una dirección.

```bash
createuser -U postgres -P calendar_system
createdb -U postgres -O calendar_system calendar_system
createdb -U postgres -O calendar_system calendar_system_test
```

### 3. Servidor

```bash
cd backend
python -m venv .venv
source .venv/Scripts/activate      # Linux y macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
```

Abre `backend/.env` y completa dos cosas. Ese archivo no se sube al repositorio.

- Reemplaza `CONTRASENA` las dos veces que aparece.
- En `SECRET_KEY`, pega el resultado de `python -c "import secrets; print(secrets.token_urlsafe(48))"`.

Prepara la base y crea la empresa con su primer administrador. El segundo comando pregunta los datos:

```bash
alembic upgrade head
python -m app.cli init
```

Inicia el servidor:

```bash
uvicorn app.main:create_app --factory --reload
```

### 4. Web

En otra terminal:

```bash
cd frontend
npm ci
npm run dev
```

Abre <http://localhost:5173> e ingresa con el nombre de usuario y la contraseña del administrador. La pantalla de inicio te guía en los primeros pasos. Usa `localhost`, no `127.0.0.1`: la dirección debe coincidir con `PUBLIC_ORIGIN`.

### Al descargar cambios

En `backend`, con el entorno activado, y luego en `frontend`:

```bash
pip install -r requirements-dev.txt
alembic upgrade head
```

```bash
npm ci
```

### Si algo falla

| Síntoma | Qué revisar |
|---|---|
| "El servicio no está disponible" | Que el servidor y PostgreSQL estén encendidos, la contraseña en `backend/.env` y haber ejecutado `alembic upgrade head` |
| "No se pudo validar la solicitud" al ingresar | Que la dirección del navegador sea igual a `PUBLIC_ORIGIN` en `backend/.env` |
| Ningún administrador puede ingresar | Ejecutar `python -m app.cli recover-admin` en `backend` |
| PowerShell dice que la ejecución de scripts está deshabilitada | Escribir `npm.cmd` en lugar de `npm`, o usar Git Bash |
| No sabes si el servidor responde | Abrir <http://localhost:5173/estado> |
| `Falta TEST_DATABASE_URL` al probar | Que `CONTRASENA` esté reemplazada también en esa línea |
| Playwright no encuentra el navegador | Ejecutar `npx playwright install` en `frontend` |

## Pruebas y calidad

La primera vez, descarga los navegadores de prueba:

```bash
cd frontend
npx playwright install
```

Después, desde la raíz, un solo comando ejecuta formato, análisis, tipos y todas las pruebas:

```bash
python scripts/check.py
```

Son más de 500 pruebas. Las del servidor usan PostgreSQL real y las de navegador se ejecutan en Chromium, Firefox y WebKit, con tamaños de escritorio y teléfono emulado.

## Documentación

| Documento | Contenido |
|---|---|
| [01 Producto y alcance](docs/01_PRODUCT_AND_SCOPE.md) | Visión, alcance y exclusiones |
| [02 Glosario y reglas](docs/02_GLOSSARY_AND_DOMAIN_RULES.md) | Lenguaje y reglas de dominio |
| [03 Requisitos](docs/03_REQUIREMENTS_AND_TRACEABILITY.md) | Requisitos y trazabilidad |
| [04 Roles y seguridad](docs/04_ROLES_AND_SECURITY.md) | Permisos y protecciones |
| [05 Arquitectura](docs/05_SYSTEM_ARCHITECTURE.md) | Capas, módulos y configuración |
| [06 Modelo de datos](docs/06_DATA_MODEL_AND_DICTIONARY.md) | Tablas e índices |
| [07 Disponibilidad y concurrencia](docs/07_AVAILABILITY_AND_CONCURRENCY.md) | Cupos y transacciones |
| [08 API y errores](docs/08_API_AND_ERRORS.md) | Contratos |
| [09 Experiencia de usuario](docs/09_UX_FLOWS_AND_IA.md) | Pantallas y flujos |
| [10 Pruebas](docs/10_TEST_STRATEGY.md) | Estrategia y casos críticos |
| [11 Ingeniería y Git](docs/11_ENGINEERING_AND_GIT.md) | Forma de trabajo |
| [12 Plan y riesgos](docs/12_ROADMAP_AND_RISKS.md) | Fases y riesgos |
| [13 Mercado](docs/13_MARKET_BENCHMARK.md) | Productos similares y posicionamiento |
| [Despliegue](docs/DEPLOYMENT_ARCHITECTURE.md) | De equipo local a servidor |
| [Decisiones (ADR)](docs/ADR/) | Decisiones de arquitectura |

## Autor

**Jonathan Esteban Castro Iriarte**

Proyecto personal de ingeniería de software y portafolio profesional. Todos los derechos reservados.
