# ADR-0009 — Reprogramación en la misma reserva, historial y control de versión

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Reprogramar como "cancelar y crear" pierde la identidad de la reserva y complica la auditoría. Dos personas pueden además editar la misma reserva a la vez.

## Decisión

1. Reprogramar actualiza la misma fila en una transacción; la restricción de exclusión valida el nuevo intervalo.
2. Cada cambio inserta un registro en `booking_events` con actor, instante y valores anteriores.
3. `bookings.version` aumenta en cada cambio; el cliente envía la versión que vio.
4. Cambiar de calendario requiere cancelar y crear, porque cambian las reglas y el formulario.
5. La llegada y el inicio de atención son **marcas de tiempo** sobre una reserva `confirmed`, no estados nuevos. Así la máquina de estados y la restricción de exclusión no cambian, y los calendarios que no usan el flujo lo desactivan.

## Alternativas consideradas

- **Cancelar y crear enlazando ambas:** más filas y consultas para el mismo resultado.
- **Última escritura gana:** pierde cambios sin avisar.
- **Event sourcing:** desproporcionado.
- **Estados `arrived` e `in_progress`:** multiplican transiciones que no todos los rubros necesitan.

## Consecuencias

- **Positivas:** identidad estable, historial simple y base para futuras notificaciones.
- **Negativas:** el historial debe escribirse en todos los casos de uso que modifican reservas.
