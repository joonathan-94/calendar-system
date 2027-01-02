# ADR-0005 — Formularios configurables acotados mediante definición declarativa y `JSONB`

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-30 (revisado 2026-12-31)
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Calendar System debe adaptarse a distintos rubros (clínicas veterinarias, centros médicos, logística en andenes, recintos deportivos, secretaría/agendas ejecutivas) sin modificar el código fuente. Cada tipo de agendamiento o calendario necesita capturar información específica del contexto (por ejemplo, patente de camión, nombre de mascota, RUT de paciente, número de cancha), además de los campos núcleo de toda reserva: calendario, recurso, inicio, bloques y cliente o asunto.

El alcance del MVP acota los campos adicionales a un máximo de **10 campos extra** por configuración, con tipos simples y sin lógica condicional compleja, evitando convertirse en un motor de formularios genérico o un esquema EAV.

## Decisión

1. **Campos núcleo fuera de `JSONB`:**
   - `calendar_id`, `resource_id`, `subject`, `start_at` y `end_at` (y metadatos estructurales como estado y solicitante) residen en columnas relacionales tipadas.
   - Ningún campo núcleo se almacena dentro del bloque dinámico.

2. **Definición declarativa del formulario:**
   - Cada calendario/tipo de agendamiento define su esquema de campos extra en la tabla `calendar_fields`, un registro por campo; las opciones de `select` se guardan en `JSONB`.
   - Cada campo se describe con metadatos mínimos: `key` (identificador estable), `label`, `type`, `required` (booleano), `position`, `options` (solo `select`), `show_in_summary` y `visible_on_display` (desactivado por defecto).

3. **Tipos permitidos (lista cerrada en MVP):**
   - `text` (cadena corta)
   - `number` (entero o decimal acotado)
   - `select` (lista estática de opciones)
   - `boolean`
   - `date` (fecha calendario sin hora)
   - Se excluyen en MVP: archivos/adjuntos, arrays, objetos anidados, geolocalización, firmas y campos con dependencias condicionales complejas.

4. **Tope y validación:**
   - Máximo **10 campos extra activos** por calendario (validado al crear/actualizar la definición).
   - El backend valida los datos enviados en cada reserva contra la definición vigente usando **Pydantic** (modelo dinámico o validador específico derivado del esquema).
   - Los valores extra de cada reserva se almacenan en una columna `extra_data` de tipo `JSONB` en la tabla de reservas.

5. **Integridad y evolución del esquema:**
   - La clave (`key`) y el tipo de un campo son inmutables; para renombrar etiquetas se cambia `label` sin romper datos históricos.
   - Los campos se desactivan y nunca se eliminan; las reservas históricas conservan sus valores previos en `extra_data` (también al editarlas); las nuevas reservas ya no lo solicitan.
   - El backend rechaza claves desconocidas no declaradas en el esquema vigente (validación estricta).

6. **Renderizado en frontend:**
   - React renderiza el formulario dinámicamente a partir de la definición recibida por API, mapeando cada tipo permitido a un componente controlado de Tailwind/UI.

## Alternativas consideradas

- **Modelo EAV (Entity-Attribute-Value) con tablas auxiliares:** descartado por sobreingeniería, consultas más complejas y peor tipado para un máximo de 10 campos.
- **Columnas físicas dinámicas (DDL por cliente/formulario):** descartado; generaría migraciones inmanejables, rompería Alembic y complicaría el despliegue local.
- **JSON Schema completo con validaciones avanzadas y UI generativa:** descartado para el MVP; incrementa complejidad en frontend y backend sin necesidad real para los rubros objetivo.
- **Almacenar todo (incluidos inicio/fin/recurso) en un solo `JSONB`:** descartado; perdería integridad relacional, restricciones GiST y consultas eficientes.

## Consecuencias

- **Positivas:**
  - Adaptabilidad por rubro sin tocar código ni ejecutar migraciones por cada cambio de formulario.
  - Esquema de reservas limpio, con columnas núcleo relacionales y extensión acotada en `JSONB`.
  - Validación estricta en backend y renderizado directo en frontend.
- **Negativas / Trade-offs:**
  - PostgreSQL no impone restricciones relacionales profundas sobre el contenido de `extra_data`; la integridad depende de la validación Pydantic en backend y pruebas automatizadas.
  - Consultas analíticas sobre campos extra requieren operadores `JSONB` (y eventuales índices GIN si hiciera falta más adelante).
  - Cambios de definición deben gestionarse con cuidado para no invalidar reservas históricas ni romper el contrato con el frontend.

## Notas

- **2027-01-02 (aclaración, no cambia la decisión):** las opciones de `select` siguen la misma regla que los campos: se desactivan, no se eliminan. Cada opción guarda `is_active`.
