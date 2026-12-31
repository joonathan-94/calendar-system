# ADR-0007 — Recursos compartidos entre calendarios y disponibilidad en el recurso

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Un mismo profesional, box o sala puede atender varios tipos de agendamiento. Si cada calendario tuviera sus propios recursos, la misma persona existiría dos veces y podría quedar reservada dos veces a la misma hora. Además se necesita bloquear feriados y ausencias, que una plantilla semanal no expresa.

## Decisión

1. Los recursos se asocian a calendarios en una relación N:M (`calendar_resources`).
2. El **calendario** define qué se agenda: bloque, máximo de bloques, paso, margen, ventanas de cambio y formulario.
3. El **recurso** define cuándo está disponible: horario semanal y zona horaria.
4. Las pausas son los huecos entre ventanas; no hay entidad de pausa.
5. Los bloqueos son rangos de fechas locales, por días completos o por una franja horaria diaria, para un recurso o para toda la empresa.
6. Ningún cambio de disponibilidad cancela reservas existentes.

## Alternativas consideradas

- **Un recurso por calendario (1:N):** descartado por el riesgo de doble reserva entre calendarios.
- **Horario por cada par calendario-recurso:** descartado para el MVP; multiplica la configuración.

## Consecuencias

- **Positivas:** el solapamiento se controla en un solo punto; el horario se mantiene una vez.
- **Negativas:** un recurso no puede tener horarios distintos según el calendario.
