# 02 — Glossary and Domain Rules (`Calendar System`)

- **Proyecto:** Calendar System (*Professional Calendar & Scheduling Platform*)
- **Autor:** Jonathan Esteban Castro Iriarte
- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `01_PRODUCT_AND_SCOPE.md`, `ADR/`

## 1. Propósito

Definir el lenguaje ubicuo del dominio y las reglas de negocio del MVP. Es el contrato conceptual entre producto, backend, frontend y pruebas. Cuando otro documento contradiga una regla `DR`, prevalece este y el otro se corrige.

## 2. Glosario

| Término | Definición | Notas |
|---|---|---|
| **Empresa** (`Company`) | Cliente dueño de la instancia y de todos sus datos. | Una por instancia. |
| **Instancia** (`Instance`) | Una copia del sistema funcionando en un servidor: aplicación, base de datos, secretos, dirección y respaldos. | Dedicada a una empresa. |
| **Desplegar** (`Deploy`) | Publicar el sistema en un servidor para usarlo desde el navegador. | Los usuarios no instalan nada. |
| **Versión en uso** | Número que identifica qué código está funcionando en una instancia. | Ej. `v1.2.0`. |
| **Usuario** (`User`) | Identidad autenticable (persona o pantalla), con un rol. | Existe solo en su instancia. |
| **Rol** (`Role`) | `admin`, `supervisor`, `operator`, `requester`, `viewer`. | Permisos en `04_ROLES_AND_SECURITY.md`. |
| **Solicitante** (`Requester`) | Usuario autenticado que crea una reserva. | No existe auto-reserva anónima. |
| **Cliente final** (`Customer`) | Persona, mascota, vehículo o entidad atendida. | Son datos de la reserva, no cuentas. |
| **Calendario** (`Calendar`) | Tipo de agendamiento: define color, duración de bloque, paso de la grilla, margen, ventanas de cambio y formulario. | Ej. "Consulta veterinaria", "Recepción de carga". |
| **Recurso** (`Resource`) | Aquello que se ocupa: profesional, box, cancha, andén, sala. Tiene horario semanal y zona horaria. | Puede estar asociado a varios calendarios. |
| **Ubicación** (`Location`) | Bodega, sede o dirección de un recurso. | Texto opcional; no separa permisos ni agendas. |
| **Nombre del cliente o asunto** (`Subject Label`) | Cómo llama cada calendario a quien se agenda. | Ej. "Paciente", "Mascota", "Transportista". |
| **Asociación calendario-recurso** | Indica qué recursos atienden qué calendario. | Relación N:M. |
| **Bloque** (`Block`) | Unidad de duración de un calendario. | De 5 a 480 minutos, múltiplo de 5. |
| **Paso de la grilla** (`Slot Step`) | Cada cuántos minutos puede comenzar una reserva. | Por defecto, igual al bloque. |
| **Margen** (`Buffer`) | Tiempo de preparación o limpieza después de una reserva. | Ocupa el recurso, no es parte de la cita. |
| **Ventana de disponibilidad** (`Availability Rule`) | Tramo semanal en hora local en que un recurso atiende. | Las pausas son los huecos entre ventanas. |
| **Bloqueo** (`Availability Block`) | Rango de fechas sin atención, por días completos o por una franja horaria. | De un recurso o de toda la empresa. |
| **Cupo** (`Slot`) | Inicio posible calculado a partir de ventanas, bloqueos y reservas. | Derivado; no se persiste. |
| **Reserva** (`Booking`) | Ocupación de un recurso en un intervalo `[start_at, end_at)`. | |
| **Campos núcleo** | Datos estructurales: calendario, recurso, inicio, cantidad de bloques y cliente o asunto (el fin se deriva). | Columnas relacionales. |
| **Campos extra** | Datos configurables por calendario. | `JSONB` `extra_data`. |
| **Flujo del día** | Marcas de llegada e inicio de atención de una reserva confirmada. | No son estados nuevos. |
| **Plantilla de rubro** (`Template`) | Configuración inicial sugerida para un tipo de negocio. | Se copia; luego se edita libremente. |
| **Marca** (`Branding`) | Logo, icono, color y opciones de apariencia de la empresa. | La configura el `admin`. |
| **Ventana de cambio** | Anticipación mínima para cancelar o reprogramar. | Por calendario. |
| **Vista de sala** (`Display`) | Pantalla de solo lectura para el rol `viewer`. | Muestra solo lo autorizado. |
| **Ayuda** (`Help`) | Manual de usuario integrado en la aplicación. | Muestra los artículos que corresponden a los permisos del usuario. |

## 3. Reglas de dominio

Los identificadores son estables: no se renumeran.

### 3.1 Instancia y acceso

- **DR-01 (Una instancia, una empresa):** cada instancia atiende a una sola empresa. No se comparten base de datos, sesiones ni secretos entre clientes.
- **DR-02 (Acceso):** solo opera un usuario activo cuyo rol incluya el permiso requerido.
- **DR-03 (Un rol):** cada usuario tiene exactamente un rol.
- **DR-04 (Autenticación):** todos los actores, incluidas las pantallas, se autentican. No hay acceso anónimo.
- **DR-42 (Último administrador):** la instancia conserva siempre al menos un `admin` activo.
- **DR-43 (Revocación):** cambiar el rol, desactivar un usuario o cambiar su contraseña cierra sus sesiones (al cambiar la propia contraseña se conserva la actual).
- **DR-51 (Roles propios):** además de los cinco roles del sistema, que no se modifican, el `admin` puede crear roles eligiendo permisos. Administrar usuarios y configurar la empresa no se pueden asignar: quedan solo para `admin`, de modo que nadie con un rol propio puede darse más permisos. Cada permiso trae los que necesita para funcionar. Un rol en uso no se elimina, y cambiar sus permisos cierra las sesiones de quienes lo tienen.
- **DR-52 (Reglas de seguridad):** el `admin` define el largo mínimo de contraseña, los intentos y minutos de bloqueo y la duración de las sesiones, siempre dentro de un mínimo y un máximo fijos (`04` §3). Se aplican de inmediato, también a las sesiones abiertas.
- **DR-53 (Bloqueo por origen):** los intentos fallidos bloquean la cuenta para el equipo que los hizo, no para todos. Solo si fallan desde muchos orígenes (cuatro veces el límite) se bloquea la cuenta completa. Un origen con 30 fallos en 15 minutos debe esperar.
- **DR-54 (Registro de actividad):** ingresos, fallos, bloqueos y cambios de usuarios, roles, sesiones y reglas quedan registrados con autor, dirección y momento, y se conservan 180 días. No se guardan contraseñas ni datos de reservas.

### 3.2 Tiempo y cambios de horario

- **DR-05 (UTC):** `start_at` y `end_at` se almacenan como `TIMESTAMPTZ`.
- **DR-06 (Intervalo semiabierto):** `[start_at, end_at)`. Terminar a las 10:00 y comenzar a las 10:00 no es solapamiento.
- **DR-07 (Hora local):** ventanas y bloqueos se interpretan en la zona IANA del recurso; si no define una, en la de la empresa.
- **DR-08 (Hora inexistente):** un inicio que no existe en la hora local no se ofrece. Un límite de ventana que no existe se desplaza al primer instante válido posterior.
- **DR-09 (Hora ambigua):** la hora local repetida se resuelve con `fold=0` (primera ocurrencia). Cada hora de pared se ofrece una sola vez.
- **DR-10 (Reservas inmóviles):** un cambio de horario o de configuración no modifica el horario ni el margen de reservas existentes. Si un país cambia sus reglas horarias, la hora local mostrada de una reserva futura puede variar y debe revisarse operativamente.

### 3.3 Recursos, bloques y disponibilidad

- **DR-11 (Un recurso):** cada reserva usa exactamente un recurso, que debe estar asociado y activo en el calendario elegido.
- **DR-41 (Recurso compartido):** un recurso puede atender varios calendarios. El solapamiento se controla sobre el recurso, sin importar el calendario.
- **DR-12 (Intervalo continuo):** una reserva no contiene pausas internas.
- **DR-13 (Pausas):** las pausas son los huecos entre ventanas de un mismo día. Las ventanas de un recurso no se superponen ni se tocan; dos tramos contiguos se registran como uno.
- **DR-14 (Duración):** `end_at = start_at + bloques × duración de bloque`, en tiempo real transcurrido. `1 ≤ bloques ≤ máximo del calendario`.
- **DR-15 (Cupo válido):** al crear o reprogramar, el inicio coincide con la grilla (inicio de ventana más múltiplos del paso), el intervalo completo cabe en una sola ventana y no toca un bloqueo. Una reserva no cruza la medianoche local.
- **DR-35 (Bloqueos):** un bloqueo cubre un rango de fechas locales, inclusive, para un recurso o para toda la empresa. Abarca días completos o una misma franja horaria en cada día del rango. Al crearlo se pueden elegir varios recursos: queda un bloqueo independiente por cada uno.
- **DR-44 (Margen):** al crear o reprogramar se guarda `occupied_until = end_at + margen`. El margen impide otra reserva del recurso, puede extenderse más allá de la ventana o de un bloqueo y no se muestra como parte de la cita.
- **DR-36 (Sin cancelación automática):** crear un bloqueo, cambiar un horario o desactivar un recurso no cancela reservas. El sistema informa las afectadas para gestionarlas manualmente.

### 3.4 Concurrencia

- **DR-16 (Sin solapamiento):** dos reservas no canceladas del mismo recurso no pueden solaparse, considerando el margen: se compara `[start_at, occupied_until)`.
- **DR-17 (Garantía en base de datos):** DR-16 se aplica con una restricción de exclusión GiST, no solo en la aplicación.
- **DR-18 (Liberación de cupo):** solo `cancelled` libera el intervalo. `completed` y `no_show` lo siguen ocupando.
- **DR-39 (Versión):** toda modificación de una reserva indica la versión que el usuario vio; si cambió, se rechaza.

### 3.5 Ciclo de vida

- **DR-19 (Estados):** `confirmed`, `cancelled`, `completed`, `no_show`. Sin estados pendientes ni financieros.
- **DR-20 (Nacimiento):** toda reserva válida nace `confirmed`.
- **DR-21 (Transiciones):** desde `confirmed` a `cancelled`, `completed` o `no_show`. Los demás estados son terminales. `completed` se registra a partir de `start_at` o si la atención ya comenzó. `no_show` se registra a partir de `start_at`, sin llegada marcada y si el calendario lo permite.
- **DR-22 (Auditoría):** toda creación, modificación y cambio de estado registra un evento con actor, instante y valores anteriores.
- **DR-37 (Reprogramación):** se modifica la misma reserva (inicio, bloques o recurso del mismo calendario) de forma atómica y se audita. Cambiar de calendario requiere cancelar y crear.
- **DR-49 (Edición sin mover):** mientras la reserva esté `confirmed`, quien puede cambiarla puede editar el cliente o asunto y los campos extra. No cambia el cupo, por lo que no aplica la ventana de cambio. Exige versión (DR-39) y queda auditada. Una reserva en estado terminal no se edita.
- **DR-45 (Flujo del día):** en calendarios que lo activan, una reserva `confirmed` puede marcar llegada (el día local de la reserva) y luego inicio de atención; iniciar sin llegada registra ambas. Las marcas no cambian el estado, se pueden deshacer, de la última a la primera, mientras siga `confirmed` y quedan auditadas; un inicio que también registró la llegada se deshace completo. Con la atención iniciada no se reprograma ni cancela; reprogramar borra la llegada.
- **DR-38 (Anticipación):** no se crean ni mueven reservas al pasado. Excepción: `admin`, `supervisor` y `operator` pueden tomar el cupo en curso mientras no termine su primer bloque. La anticipación mínima y el horizonte máximo del calendario aplican a `operator` y `requester`. El horizonte se cuenta en días locales del recurso e incluye el último.

### 3.6 Cancelación y reprogramación

- **DR-23 (Ventana):** `operator` y `requester` pueden cancelar o reprogramar solo hasta `start_at − ventana de cambio`.
- **DR-24 (Excepción):** `admin` y `supervisor` pueden hacerlo fuera de la ventana; el evento queda marcado.
- **DR-25 (Sin dinero):** no hay multas, cobros ni reembolsos.

### 3.7 Formularios

- **DR-26 (Núcleo):** toda reserva exige calendario, recurso, inicio, cantidad de bloques y cliente o asunto (1 a 120 caracteres).
- **DR-27 (Tope):** máximo 10 campos extra activos por calendario.
- **DR-28 (Tipos):** `text`, `number`, `select`, `boolean`, `date`. Un `boolean` obligatorio exige responder que sí.
- **DR-29 (Estabilidad):** `key` y `type` de un campo son inmutables. Se rechazan claves no declaradas.
- **DR-30 (Histórico):** los campos se desactivan, nunca se borran. Lo mismo vale para las opciones de una lista. Sus valores se conservan, incluso al editar la reserva.
- **DR-46 (Plantillas):** aplicar una plantilla crea registros normales y editables. Puede usar recursos existentes, que conservan su horario, o crear nuevos con el horario sugerido. Cambiar la plantilla en una versión posterior no altera lo ya creado.

### 3.8 Visibilidad

- **DR-40 (Mínimo necesario):** `viewer` recibe horario, recurso, estado y avance del día; el cliente o asunto y los campos extra solo si están marcados como visibles en pantalla (desactivados por defecto). `requester` ve el detalle de sus propias reservas y, de las ajenas, solo que el cupo está ocupado.

### 3.9 Marca de la empresa

- **DR-47 (Marca configurable):** el `admin` define la apariencia desde la web, sin volver a desplegar. Sin configuración se usa la apariencia base, y siempre se puede restaurar.
- **DR-48 (Legibilidad):** el color elegido se adapta a cada tema para cumplir el contraste AA. Los colores de estado no cambian con la marca.

### 3.10 Indicadores

- **DR-50 (Ocupación y tasas):** la **ocupación** es el tiempo reservado, sin las canceladas, sobre el tiempo de atención menos los bloqueos. Usa el horario vigente: si cambió, los períodos anteriores se calculan con el nuevo. Puede superar el 100 % si hubo reservas fuera de ese horario. La **inasistencia** se mide sobre las reservas cerradas (completadas y no asistidas) y la **cancelación**, sobre todas. Cada reserva cuenta en el día local de su recurso.

### 3.11 Exclusiones

- **DR-31:** sin series recurrentes de reservas.
- **DR-32:** sin notificaciones externas. Copiar la confirmación y descargar el `.ics` son acciones manuales del usuario.
- **DR-33:** sin pagos ni suscripciones.
- **DR-34:** aplicación web utilizable desde navegadores modernos en cualquier sistema operativo; el código del servidor no depende de uno en particular.

## 4. Máquina de estados

| Estado actual | Acción | Destino | Condición |
|---|---|---|---|
| — | Crear | `confirmed` | DR-11 a DR-17, DR-26, DR-38, DR-44 |
| `confirmed` | Reprogramar | `confirmed` | DR-15, DR-23/24, DR-37, DR-39 |
| `confirmed` | Editar asunto o campos extra | `confirmed` | DR-39, DR-49 |
| `confirmed` | Marcar llegada o inicio, o deshacer | `confirmed` | DR-39, DR-45 |
| `confirmed` | Cancelar | `cancelled` | DR-23/24, DR-39, DR-45 |
| `confirmed` | Completar | `completed` | DR-21, DR-39 |
| `confirmed` | Registrar inasistencia | `no_show` | DR-21, DR-39 |

## 5. Casos de cambio de horario (`America/Santiago`)

Fechas de referencia según la base IANA vigente al redactar este documento:

- **Adelanto, 6 de septiembre de 2026 (de 00:00 a 01:00):** la franja 00:00–00:59 no existe. Una ventana que comienza a las 00:00 ofrece su primer cupo a las 01:00.
- **Retroceso, noche del 4 de abril de 2026 (de 24:00 a 23:00):** la franja 23:00–23:59 ocurre dos veces. El cupo de las 23:00 se ofrece una vez, en la primera ocurrencia, y un bloque de 60 minutos dura 60 minutos reales.
- **Reserva existente:** conserva sus instantes UTC.
