# Calendar System

**Professional Calendar & Scheduling Platform**

Aplicación web para gestionar disponibilidad, recursos y reservas. Se adapta a distintos rubros por configuración, sin cambiar el código: clínicas, andenes de carga, recintos deportivos o agendas ejecutivas.

- **Sin instalación para quien la usa:** basta un navegador moderno, en computador, tableta o teléfono.
- **Autoalojada:** cada empresa tiene su propia instancia y su propia base de datos.
- **Portable:** el servidor está pensado para Windows, Linux y macOS.

| Tema claro | Tema oscuro |
|---|---|
| ![Pantalla de ingreso en tema claro](docs/images/ingreso-claro.png) | ![Pantalla de ingreso en tema oscuro](docs/images/ingreso-oscuro.png) |

![Agenda del día con una columna por andén](docs/images/agenda.png)

![Pantalla de sala con las reservas de hoy](docs/images/sala.png)

## Estado del proyecto

En desarrollo. Hoy se puede crear la empresa, ingresar, administrar usuarios y roles, personalizar la apariencia con logo y color, consultar la ayuda integrada, configurar calendarios, recursos, horarios y formularios a partir de 14 plantillas de rubro, registrar bloqueos, crear, buscar, cambiar, atender y cerrar reservas, ver la agenda por día y semana, y mostrar las reservas de hoy en la pantalla de una sala. **Falta la preparación para instalarlo en una empresa**: HTTPS, respaldo y guía de despliegue.

| Fase | Contenido | Estado |
|---|---|---|
| F0 | Documentación base | Terminada |
| F1 | Esqueleto: servidor, web, base de datos, temas y pruebas | Terminada |
| F2 | Acceso, usuarios, permisos y marca de la empresa | Terminada |
| F3 | Calendarios, recursos, horarios y plantillas de rubro | Terminada |
| F4 | Bloqueos y cálculo de cupos | Terminada |
| F5 | Reservas y flujo del día | Terminada |
| F6 | Agenda y vista de sala | Terminada |
| F7 | HTTPS, respaldo y guía de despliegue | Pendiente |

El detalle está en el [plan](docs/12_ROADMAP_AND_RISKS.md).

## Qué ofrecerá el MVP

**Agendar**
- Reservas sin solapamientos, garantizadas por la base de datos.
- Búsqueda del próximo cupo disponible.
- Zonas horarias y cambios de hora resueltos correctamente.

**Operar el día**
- Agenda por día y semana, con una columna por recurso.
- Búsqueda por nombre o por cualquier dato del formulario.
- Llegada, atención y término de cada reserva.
- Vista de sala para mostrar la agenda en una pantalla.

**Configurar**
- Calendarios, recursos, horarios semanales y bloqueos.
- Plantillas por rubro y campos propios en cada formulario.
- Usuarios con roles, y logo y color de la empresa.

**Usar**
- Interfaz en español, con tema claro y oscuro.
- Manual de usuario integrado, según los permisos de cada persona.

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

Abre <http://localhost:5173> e ingresa con el nombre de usuario y la contraseña del administrador. Usa `localhost`, no `127.0.0.1`: la dirección debe coincidir con `PUBLIC_ORIGIN`.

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

Las pruebas del servidor usan PostgreSQL real y las de navegador se ejecutan en Chromium, Firefox y WebKit, con tamaños de escritorio y teléfono emulado.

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
