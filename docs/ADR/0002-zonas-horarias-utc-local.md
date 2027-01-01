# ADR-0002 — Reservas en UTC y disponibilidad en hora local con zona IANA

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-30 (revisado 2026-12-31)
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

El sistema debe gestionar reservas, horarios de atención y disponibilidad en un entorno local-first, con zona horaria por defecto `America/Santiago` y posibilidad de configurarla por empresa o recurso. Chile aplica cambios de horario (DST), lo que introduce horas inexistentes o ambiguas dos veces al año. Si las reglas de disponibilidad se almacenaran en UTC, los cambios de horario desplazarían la grilla local (por ejemplo, una apertura a las 09:00 pasaría a las 08:00 o 10:00 UTC según la época del año).

## Decisión

1. **Reservas y eventos absolutos en UTC:**
   - Las reservas se almacenan en PostgreSQL con `TIMESTAMPTZ` (instantes absolutos normalizados a UTC por el motor).
   - Los rangos de ocupación se modelan como intervalos semiabiertos: `[start_at, end_at)` para la cita y `[start_at, occupied_until)` para el recurso, incluido el margen.
   - La validación de solapamientos y las restricciones de exclusión operan sobre esos instantes UTC.

2. **Disponibilidad en hora local + zona IANA:**
   - La empresa (y opcionalmente cada recurso) guarda una zona horaria IANA (por defecto `America/Santiago`).
   - Las plantillas/reglas semanales de disponibilidad pertenecen al recurso y almacenan día de la semana y minutos locales desde la medianoche (0 a 1440), interpretados en la zona IANA del recurso o de la empresa.
   - La generación de cupos (slots) convierte dinámicamente las reglas locales a instantes UTC para el rango solicitado, usando `zoneinfo` con el paquete `tzdata` (Windows no incluye la base IANA).

3. **Reglas explícitas para cambios de horario (DST):**
   - **Hora inexistente (spring forward):** los cupos que caen en el salto se omiten/invalidan.
   - **Hora ambigua (fall back):** se resuelve de forma determinista (primera ocurrencia, `fold=0`) para evitar duplicar cupos.
   - **Duración:** `end_at = inicio en UTC + bloques × duración`; no se convierte la hora local final, para que un bloque dure lo mismo en una transición.
   - Las reservas ya creadas apuntan a instantes UTC concretos, por lo que no se desplazan ni duplican al cambiar el horario.

4. **Contrato de API:**
   - Las entradas y salidas usan ISO-8601 con offset explícito (por ejemplo `2026-05-11T09:00:00-04:00` o `...Z`).
   - El backend normaliza a UTC en el límite de entrada y devuelve zona/offset cuando el cliente lo requiera para visualización.

## Alternativas consideradas

- **Almacenar disponibilidad y reservas en hora local sin zona:** descartado; rompe DST, dificulta auditoría y comparaciones entre zonas.
- **Almacenar disponibilidad directamente en UTC:** descartado; las reglas semanales se desfasan con el cambio de horario.
- **Guardar solo offsets fijos (`-03:00`, `-04:00`):** descartado; los offsets cambian por normativa y no representan reglas históricas/futuras como lo hace una zona IANA.

## Consecuencias

- **Positivas:**
  - Comparaciones de concurrencia y solapamiento no ambiguas al operar en UTC.
  - Calendarios locales correctos incluso en semanas con cambio de hora.
  - Base sólida para futuras vistas multi-zona o empresas con sucursales en distintas regiones.
- **Negativas / Trade-offs:**
  - Requiere capa de conversión consistente en backend y pruebas específicas en fechas de transición DST de `America/Santiago`.
  - El frontend debe renderizar siempre según la zona del recurso y no asumir la del navegador.

## Notas

- **2027-01-01 (aclaración, no cambia la decisión):** el ejemplo del contexto es impreciso. Las 09:00 de `America/Santiago` equivalen a las 12:00 UTC en horario de verano (−03:00) y a las 13:00 UTC en horario de invierno (−04:00). Una regla fijada en UTC haría que la apertura local se moviera una hora.
