# ADR-0008 — Monolito modular, mismo origen y frontend en TypeScript

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

El proyecto lo desarrolla una persona, debe desplegarse con facilidad y poder crecer o comercializarse.

## Decisión

1. Un monolito modular con capas `api`, `application`, `domain` e `infrastructure`.
2. Frontend y API en el mismo origen: proxy de Vite en desarrollo y un solo punto de entrada en producción. Sin CORS.
3. Frontend en TypeScript, con tipos derivados del esquema OpenAPI.
4. Acceso a datos síncrono con SQLAlchemy 2 y psycopg 3.
5. Vista de agenda propia, sin librerías que cobren por las vistas de recursos.

## Alternativas consideradas

- **Microservicios:** complejidad sin beneficio a esta escala.
- **Frontend y API en orígenes distintos:** obliga a configurar CORS y cookies entre sitios.
- **JavaScript sin tipos:** más errores en formularios dinámicos y contratos.
- **Backend asíncrono completo:** innecesario para la carga prevista.

## Consecuencias

- **Positivas:** un solo artefacto que desplegar y depurar; módulos separables si algún día hace falta.
- **Negativas:** los límites entre módulos dependen de disciplina; frontend y backend se publican juntos.
