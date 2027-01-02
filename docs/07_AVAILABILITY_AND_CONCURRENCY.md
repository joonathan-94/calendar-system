# 07 — Availability and Concurrency (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `02`, `06`, `ADR/0002`, `ADR/0003`, `ADR/0009`

## 1. Generación de cupos

**Entrada:** calendario, recurso (opcional), rango de fechas locales (máximo 31 días), cantidad de bloques.

Por cada recurso activo asociado y cada fecha:

1. Reunir los bloqueos del recurso y de la empresa, y convertirlos a intervalos UTC.
2. Para cada ventana del día de la semana, convertir sus límites a UTC.
3. Recorrer las **horas de pared** `inicio_ventana + k × paso`, menores que el fin de la ventana.
4. Descartar las horas inexistentes (DR-08).
5. Convertir con `fold=0` (DR-09) y calcular `fin = inicio_utc + bloques × bloque`.
6. Descartar si `fin` supera el fin de la ventana en UTC.
7. Descartar si `[inicio, fin)` se solapa con un bloqueo.
8. Descartar si `[inicio, fin + margen)` se solapa con el `[start_at, occupied_until)` de una reserva no cancelada.
9. Descartar los pasados y, según el rol, los que incumplen anticipación u horizonte. Para el personal se conserva el cupo en curso hasta que termine su primer bloque, aunque haya anticipación mínima (DR-38).

### Paso y margen

Con bloque de 60 minutos y margen de 15, una grilla cada 60 deja huecos inútiles: la reserva de 09:00 ocupa hasta las 10:15 y el siguiente cupo sería a las 11:00. Con paso de 75 minutos los cupos son 09:00, 10:15 y 11:30. Al configurar un margen, la interfaz sugiere `paso = bloque + margen`.

### Próximo cupo disponible

Usa el mismo motor: calcula los cupos de cada recurso a medida que se necesitan, desde la fecha pedida y dentro del horizonte del calendario, los mezcla por hora y se detiene en los 5 primeros. El horizonte acota la búsqueda también para `admin` y `supervisor`. Si coinciden en hora, ordena por nombre del recurso.

### Conversión de límites

| Caso | Resultado |
|---|---|
| Minuto 1440 | 00:00 del día siguiente |
| Hora inexistente | primer instante válido posterior |
| Hora ambigua | primera ocurrencia |

`zoneinfo` no lanza error ante una hora inexistente: se detecta convirtiendo a UTC y de vuelta, y comparando la hora de pared.

La respuesta incluye instantes con offset. El frontend los muestra en la zona del recurso y nunca calcula cupos.

## 2. Validación al reservar

La creación y la reprogramación usan **la misma función** que genera los cupos: el inicio solicitado debe ser uno de los cupos válidos para esos bloques. Así no hay dos implementaciones de la regla.

Cuando el inicio no es válido, la función indica el motivo:

| Motivo | Respuesta |
|---|---|
| Solo lo impide otra reserva o su margen (paso 8) | `409 BOOKING_TIME_CONFLICT`, igual que si lo detecta la restricción de exclusión |
| Pasado, anticipación u horizonte (paso 9) | `422 BOOKING_OUT_OF_RANGE` |
| Fuera de la grilla o de la ventana, hora inexistente o bloqueo | `422 BOOKING_SLOT_UNAVAILABLE` |

Así, quien pierde una carrera recibe el mismo código llegue antes o después de que se confirme la otra reserva.

## 3. Transacción de creación

Aislamiento `READ COMMITTED`.

1. Bloquear calendario y recurso con `FOR SHARE`.
2. Validar asociación, asunto, campos extra y cupo.
3. Insertar reserva, con `blocks` y `occupied_until` calculado, y evento `created`.
4. Confirmar. La restricción de exclusión decide las carreras.

Los cambios de configuración (reglas, horarios, bloqueos, desactivaciones) toman esas filas con `FOR UPDATE`. Un bloqueo de toda la empresa toma todos sus recursos en orden de `id`. Cambiar la zona horaria de la empresa toma del mismo modo los recursos que la heredan. Así una reserva no se valida contra un horario que está cambiando.

## 4. Reprogramación y cambios de estado

1. Bloquear en orden fijo: calendario, recursos involucrados (por `id`) y reserva (`FOR UPDATE`).
2. Comparar la versión enviada (DR-39).
3. Validar permisos, ventana de cambio, estado y, si cambia el intervalo o recurso, el cupo (ignorando la propia reserva).
4. Actualizar, incrementar `version`, registrar evento.

Al reprogramar, `end_at` y `occupied_until` se recalculan con la duración de bloque y el margen vigentes del calendario. Editar solo el asunto o los campos extra (DR-49) no recalcula nada ni revisa la ventana de cambio.

Las marcas del flujo del día siguen los mismos pasos, sin recalcular el cupo. Dos personas que marcan a la vez no se pisan: la segunda recibe `BOOKING_VERSION_CONFLICT`.

Si la actualización viola la exclusión, la transacción se revierte y la reserva original queda intacta.

## 5. Errores de base de datos

| Situación | Manejo |
|---|---|
| `23P01` en `bookings_no_overlap` | `409 BOOKING_TIME_CONFLICT` |
| `23P01` en ventanas de disponibilidad | `409 AVAILABILITY_RULE_OVERLAP` |
| `40P01` (interbloqueo) o `40001` | un reintento de la transacción completa; si persiste, `409 CONCURRENCY_CONFLICT` |
| `23505` | `409 DUPLICATE_VALUE` |

Las inserciones concurrentes contra una restricción de exclusión pueden producir interbloqueos; por eso se reintenta.

Un doble clic o un reintento de red no duplica reservas: la segunda petición choca con la exclusión. El cliente, ante un `409`, vuelve a pedir los cupos.

**Último administrador (DR-42):** antes de desactivar a un `admin` o cambiar su rol se bloquean con `FOR UPDATE` las filas de los `admin` activos, en orden de `id`, y luego se cuentan. Sin ese bloqueo, dos desactivaciones simultáneas podrían dejar la instancia sin administrador.

## 6. Cambios que afectan reservas existentes

Al crear un bloqueo, modificar un horario, desactivar un recurso o cambiar la zona horaria de la empresa o de un recurso, la respuesta incluye en `affected` **cuántas** reservas confirmadas futuras dejó fuera ese cambio. No se cancelan (DR-36).

La lista completa se consulta en `GET /bookings/affected`. Se calcula en el momento y no se guarda: una reserva desaparece al moverla o cancelarla, o si se quita el bloqueo. Así nadie la pierde de vista al cerrar el aviso, y la agenda puede destacarlas.

- Una reserva está afectada si su recurso está inactivo, si no cabe completa en una ventana o si toca un bloqueo.
- No se exige la grilla: cambiar el paso o la duración del bloque no deja mal a una reserva (DR-10).
- El conteo compara antes y después dentro de la misma transacción, con los recursos bloqueados. Una reserva simultánea se rechaza o se cuenta.
