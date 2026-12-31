# ADR-0003 — Prevención de solapamientos mediante `btree_gist` y restricción de exclusión

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-30 (revisado 2026-12-31)
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Dos solicitudes concurrentes pueden intentar reservar el mismo recurso en intervalos solapados. Validar solo en la aplicación deja una ventana de carrera: ambas leen "disponible" e insertan. `SELECT ... FOR UPDATE` sobre filas existentes no impide inserciones cuando todavía no hay ninguna reserva en el rango.

## Decisión

1. Habilitar `btree_gist` mediante una migración Alembic.
2. Restringir el solapamiento de reservas **no canceladas** del mismo recurso:

   ```sql
   ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
   EXCLUDE USING gist (
     resource_id     WITH =,
     tstzrange(start_at, occupied_until, '[)') WITH &&
   ) WHERE (status <> 'cancelled');
   ```

   `occupied_until` es `end_at` más el margen de preparación vigente al reservar. Se guarda en la reserva para que un cambio de configuración no altere las existentes.
3. `completed` y `no_show` siguen ocupando el intervalo: representan tiempo ya usado o comprometido.
4. La violación `23P01` se traduce a HTTP `409` con código `BOOKING_TIME_CONFLICT`.
5. Ante interbloqueo (`40P01`) o fallo de serialización (`40001`), se reintenta una vez la transacción.
6. `SELECT ... FOR UPDATE` / `FOR SHARE` se usa para transiciones y para coordinar con cambios de configuración, no como mecanismo anti-solapamiento.

## Alternativas consideradas

- **Validar solo en la aplicación:** descartado por la condición de carrera.
- **Excluir solo `confirmed`:** descartado; al completar una reserva se podía crear otra sobre el mismo horario.
- **Aislamiento `SERIALIZABLE`:** descartado como mecanismo principal; exige reintentos generalizados y no deja la regla declarada en el esquema.
- **Tabla de cupos preasignados con unicidad:** descartado; rígido ante duraciones variables.

## Consecuencias

- **Positivas:** la garantía no depende del código de aplicación ni de la cantidad de procesos.
- **Negativas:** acopla el diseño a PostgreSQL; las pruebas requieren el motor real; no hay sobrecupo (capacidad mayor que 1 por recurso) sin rediseñar la restricción.
