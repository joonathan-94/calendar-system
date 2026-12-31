# Calendar System

**Professional Calendar & Scheduling Platform**

Aplicación web para gestionar disponibilidad, recursos y reservas, adaptable a distintos rubros por configuración: clínicas, logística, recintos deportivos o agendas ejecutivas. Cada empresa tiene su propio despliegue, con su base de datos.

Se usa desde un navegador moderno en Windows, macOS, Linux, Android o iOS. El servidor es autoalojado y portable entre sistemas operativos.

## Funciones previstas para el MVP

- Una instancia dedicada por empresa, con usuarios y roles.
- Calendarios, recursos, horarios semanales y bloqueos por días u horas.
- Reservas sin solapamientos, con zonas horarias y cambios de hora.
- Formularios configurables por calendario.
- Plantillas por rubro para comenzar rápido y búsqueda del próximo cupo disponible.
- Flujo del día: llegada, atención y término, visibles en la vista de sala.
- Logo, color y apariencia configurables por cada empresa.
- Interfaz responsive, con tema claro y oscuro y vista de sala.
- Ayuda integrada con manual de usuario según el rol.

## Stack previsto

| Componente | Tecnología |
|---|---|
| Backend | Python, FastAPI, Pydantic |
| Persistencia | PostgreSQL, SQLAlchemy, Alembic |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Pruebas | Pytest, Vitest, Playwright |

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

## Estado

Planificación documentada. El desarrollo de funciones comienza con la fase F1 del [plan](docs/12_ROADMAP_AND_RISKS.md).

## Autor

**Jonathan Esteban Castro Iriarte**

Proyecto personal de ingeniería de software y portafolio profesional. Todos los derechos reservados.
