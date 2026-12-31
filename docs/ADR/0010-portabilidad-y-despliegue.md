# ADR-0010 — Diseño portable para servidor o contenedor futuros

- **Estado:** Aceptado
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

El MVP se ejecuta en un equipo local, pero el producto podría venderse, con una instancia por cliente (ADR-0001) en un servidor o contenedor. ADR-0006 excluye esas tecnologías del MVP, no de su evolución.

## Decisión

1. Backend sin estado en memoria ni en disco.
2. Configuración únicamente por variables de entorno.
3. Registros a la salida estándar y endpoints de salud.
4. Migraciones como paso explícito de publicación.
5. Dependencias bloqueadas, compatibles con Linux y con licencias revisadas.
6. Un mismo artefacto versionado sirve a todas las instancias.
7. No se escriben archivos de contenedor ni de nube hasta que se vayan a usar.

## Alternativas consideradas

- **Contenedores desde el inicio:** fuera del alcance acordado.
- **Optimizar solo para Windows:** obligaría a rehacer trabajo al publicar.

## Consecuencias

- **Positivas:** publicar será un trabajo de empaquetado y operación, no de reescritura.
- **Negativas:** exige cuidar la portabilidad aunque hoy haya un solo equipo.
