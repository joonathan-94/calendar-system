# 10 — Test Strategy (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `03`, `07`

## 1. Niveles

| Nivel | Alcance | Herramienta |
|---|---|---|
| Unitarias | Dominio: cupos, estados, permisos, validación | Pytest |
| Integración | API y repositorios sobre **PostgreSQL real** | Pytest |
| Frontend | Componentes y formularios dinámicos | Vitest, Testing Library |
| Extremo a extremo | Flujos críticos | Playwright |

No se usa SQLite: las exclusiones, `timestamptz` y `JSONB` deben probarse sobre el motor real. El reloj se inyecta; ninguna prueba depende de la fecha de ejecución.

## 2. Casos obligatorios

### Concurrencia (`TC-CONC`)
Con conexiones separadas y sincronizadas, confirmando transacciones de verdad:

1. 20 creaciones simultáneas del mismo cupo: exactamente 1 éxito y 19 `409`.
2. Intervalos parcialmente solapados: 1 éxito.
3. Intervalos adyacentes: ambos éxitos.
4. Mismo recurso desde dos calendarios: 1 éxito.
5. Dos reprogramaciones de la misma versión: 1 éxito.
6. Una reserva dentro del margen de otra: se rechaza, también si llegan a la vez desde calendarios con márgenes distintos.
7. Dos personas marcan llegada con la misma versión: 1 éxito.
8. Creación simultánea con un bloqueo: o se rechaza, o aparece como afectada.

### Cambio de horario (`TC-DST`)
`America/Santiago`, 6 de septiembre de 2026 (adelanto) y noche del 4 de abril de 2026 (retroceso):

1. No se ofrecen horas inexistentes.
2. No hay horas de pared duplicadas.
3. La duración real siempre es `bloques × bloque`.
4. Una reserva creada antes conserva sus instantes.

La prueba verifica primero que la versión en uso de `tzdata` tenga esas transiciones.

### Seguridad y permisos (`TC-SEC`, `TC-AUTH`)
- Un `requester` que usa identificadores de reservas ajenas recibe `404`.
- Un cambio de rol o una desactivación cierra las sesiones.
- Un rol propio puede exactamente lo que marca, nunca administrar usuarios ni la empresa; cambiar sus permisos cierra las sesiones, y no se elimina si está en uso.
- Un usuario bloqueado aparece en el filtro y vuelve a ingresar al desbloquearlo.
- Las reglas no bajan de sus mínimos y se aplican a las sesiones abiertas; un tercero no puede dejar fuera a una persona desde otro equipo; muchos fallos desde un origen se frenan; nadie ve ni cierra sesiones ajenas sin permiso; el registro no guarda contraseñas.
- Matriz de `04` recorrida de forma parametrizada: en F2, cada rol contra cada permiso; después, cada fase agrega sus endpoints.
- La búsqueda y la agenda respetan lo que cada persona puede ver.
- `viewer` nunca recibe el asunto ni campos no marcados, tampoco por otros endpoints; `requester` no ve detalles ajenos.
- CSRF, sesión expirada o revocada, bloqueo por intentos.
- DR-42: no se desactiva al último `admin`, tampoco con dos desactivaciones simultáneas.

### Reservas y formularios (`TC-BOOK`, `TC-FORM`, `TC-AVL`, `TC-CAT`, `TC-CLI`)
- Transiciones válidas e inválidas; ventana de cambio en el límite exacto.
- Edición de asunto y campos extra: permitida fuera de la ventana de cambio, rechazada en estados terminales o con versión antigua.
- Cupo ya ocupado por una reserva confirmada: `409`, no `422`.
- `completed` y `no_show` siguen ocupando; `cancelled` libera.
- Paso y margen: grilla resultante, margen que excede la ventana y cambio de margen sin efecto en reservas existentes.
- Bloqueos por horas en el límite exacto y en días de cambio de horario.
- Cupo en curso: permitido al personal hasta terminar el primer bloque; nunca a `requester`.
- Próximo cupo: coincide con el primero del listado y respeta el horizonte.
- `.ics` válido, en UTC y sin campos extra.
- Cada plantilla de rubro crea un calendario que permite reservar.
- Tipos, obligatorios, claves desconocidas, 11.º campo, edición con campos desactivados.
- Migraciones: subir desde cero, bajar un paso y volver a subir; desde la primera versión publicada, actualizar una base con datos de la versión anterior.
- `TC-CLI`: inicializar una instancia ya inicializada se rechaza.

### Ayuda (`TC-HELP`)
- Cada rol ve exactamente los artículos de sus permisos, y cambian al cambiar el rol.
- Toda pantalla tiene un artículo asociado y no hay enlaces internos rotos.
- El botón funciona con teclado y en teléfono, y cerrar la ayuda conserva el formulario.

### Flujo del día (`TC-FLOW`)
- Orden de pasos, deshacer, marca solo el día de la reserva y rechazo si el calendario no lo usa.
- Con la atención iniciada no se cancela ni reprograma; con llegada no hay inasistencia.

### Inicio y reportes (`TC-REP`)
- Ocupación, inasistencia y cancelación según DR-50, también con bloqueos, recursos inactivos y cambio de hora.
- Cada reserva cuenta en el día local de su recurso; el período anterior tiene el mismo largo.
- Solo `admin` y `supervisor` ven y descargan reportes. La descarga queda registrada sin datos personales.
- Un texto con forma de fórmula no se ejecuta al abrir la planilla; más de 50.000 filas se rechazan.
- Cada gráfico se lee con el teclado y como tabla, en ambos temas.

### Marca (`TC-BRAND`)
- Colores extremos (blanco, negro, amarillo) cumplen AA en ambos temas.
- Se rechazan SVG, archivos con extensión falsa, dañados o demasiado grandes.
- Solo `admin` la modifica; `GET /branding` no expone otros datos.
- Restaurar devuelve la apariencia base, y los colores de estado nunca cambian.

### Interfaz (`TC-UI`)
- El tema elegido persiste y no hay destello del tema contrario al cargar.
- Con movimiento reducido no hay desplazamientos ni revelados.
- Sin soporte de View Transitions, el tema cambia igualmente.
- El contraste AA se verifica en ambos temas.
- Vista de sala: sin conexión conserva los datos, avisa y se recupera sola; en 1080p se lee sin desplazarla.
- Menú: se achica y recuerda la elección; en teléfono abre como cajón, se cierra con Escape y devuelve el foco.
- Agenda: cada reserva aparece en el día local de su recurso, y un recurso compartido no parece libre al filtrar por calendario.

### E2E
Ingreso, inicio, crear, reprogramar, cancelar, agenda, flujo del día, reportes y vista de sala en Chromium, Firefox y WebKit, con tamaños de escritorio y teléfono. El tamaño de teléfono se emula. **Limitación conocida:** WebKit aproxima Safari pero no lo reemplaza, y por ahora no se prueba en dispositivos reales.

## 3. Criterio de aceptación

- Todas las pruebas pasan antes de fusionar.
- Cada regla `DR` verificable tiene al menos una prueba que la referencia.
- Cobertura orientativa del dominio: 90 %. No sustituye los casos anteriores.
- Datos de prueba ficticios.
