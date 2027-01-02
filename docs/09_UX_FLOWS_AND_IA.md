# 09 — UX Flows and Information Architecture (`Calendar System`)

- **Versión:** 1.0 (base del MVP)
- **Dependencias:** `03`, `04`

## 1. Principios

- Diseño **mobile first**; la misma aplicación se adapta, no hay versiones separadas.
- Agendar en la menor cantidad de pasos posible.
- Se muestra solo lo que el rol puede hacer (el servidor igualmente lo valida).
- Nada depende de pasar el cursor por encima ni de arrastrar.
- Cada pantalla tiene un título, una acción principal y su contenido en tarjetas. Un formulario largo se abre en su propia vista, no debajo de la lista.

## 2. Mapa de pantallas

| Ruta | Contenido | Roles |
|---|---|---|
| `/login` | Ingreso y cambio obligatorio de contraseña | todos |
| `/cuenta` | Datos propios, cambio voluntario de contraseña y tema | todos |
| `/estado` | Comprobación del servicio | público |
| `/inicio` | Estado del día, pendientes y primeros pasos | admin, supervisor, operator |
| `/agenda` | Vista día y semana con filtros | admin, supervisor, operator |
| `/reservas` | Lista y búsqueda; para `requester`, "Mis reservas" | todos salvo viewer |
| `/reservas/nueva` | Asistente de reserva | todos salvo viewer |
| `/reservas/afectadas` | Confirmadas que quedaron sin atención por un cambio | admin, supervisor, operator |
| `/reservas/:id` | Detalle, acciones, historial | según permiso |
| `/reportes` | Indicadores de un período y su descarga | admin, supervisor |
| `/admin/calendarios` | Plantillas, color, reglas, recursos asociados, formulario | admin |
| `/admin/recursos` | Recursos y horarios | admin; horarios también supervisor |
| `/admin/bloqueos` | Feriados y ausencias | admin, supervisor |
| `/admin/usuarios` | Usuarios: crear, filtrar, desbloquear | admin |
| `/admin/roles` | Roles propios y sus permisos | admin |
| `/admin/seguridad` | Reglas de acceso y sesiones abiertas | admin |
| `/admin/actividad` | Registro de actividad | admin |
| `/admin/empresa` | Nombre, zona horaria y apariencia (ver §8) | admin |
| `/pantalla` | Vista de sala | viewer y quienes tengan `display.read` |
| `/ayuda` | Manual de usuario (ver §6) | todos; antes de ingresar, solo ayuda de acceso |

Lo elegido en una pantalla (vista, filtros, página, elemento abierto) queda en la dirección: se puede volver atrás, recargar y compartir.

### Navegación

- **Menú lateral** desde 768 px, con dos grupos: trabajo diario y configuración. Se achica hasta quedar solo con iconos, y el navegador recuerda la elección. Achicado, el nombre aparece al apuntar o enfocar cada icono. Hasta 1280 px parte achicado.
- **En teléfono**, el botón **Abrir menú** muestra las mismas opciones en un cajón.
- **Menú de la persona**, en la esquina: mi cuenta, cambiar contraseña, tema y cerrar sesión. Está en el mismo lugar en todas las pantallas.
- La pantalla de inicio depende de los permisos: `/inicio` con `bookings.read_all`, `/reservas` con `bookings.read_own` y `/pantalla` para `viewer`.

## 3. Flujos

### Comenzar el día

**Inicio** muestra cuántas reservas hay, quién espera, quién está en atención y qué sigue. Se actualiza cada minuto. Avisa si quedaron reservas afectadas o de días anteriores sin cerrar, con el enlace para resolverlas. Mientras falte un recurso con horario o un calendario, muestra los **Primeros pasos**.

### Revisar y descargar un reporte

1. Elegir el período (7, 30 o 90 días, mes, año, próximos días o fechas propias) y, si se quiere, un calendario o recurso.
2. Leer los indicadores, cada uno comparado con el período anterior de igual largo, y los gráficos por día, hora, recurso y calendario.
3. **Descargar Excel**, **Descargar CSV** o **Imprimir o PDF**. La hoja impresa indica la empresa, el período y los filtros.

Cada gráfico se recorre con el cursor, al tocar o con las flechas del teclado, y se puede ver como tabla.

### Crear reserva

1. Elegir calendario.
2. Elegir recurso (o "cualquiera") y cantidad de bloques.
3. Elegir cupo: los próximos disponibles aparecen primero; también se puede elegir otra fecha.
4. Indicar cliente o asunto y completar los campos extra.
5. Confirmar y ver el resumen, con **Copiar confirmación** y **Agregar a mi calendario** (`.ics`).

Si el cupo se ocupó entretanto: mensaje claro, cupos actualizados y **los datos ya escritos se conservan**.

### Reprogramar

Desde el detalle: nueva fecha y cupo, resumen "antes / después", confirmar. Ante `BOOKING_VERSION_CONFLICT`, recargar y mostrar qué cambió.

### Editar

Desde el detalle, mientras la reserva esté confirmada: cliente o asunto y campos extra, sin elegir cupo otra vez (DR-49).

### Cancelar

Confirmación con motivo opcional. Si la ventana cerró, el botón explica por qué; `admin` y `supervisor` ven un aviso de excepción.

### Resolver reservas afectadas

Al crear un bloqueo, o cambiar un horario, un recurso o la zona horaria, un aviso indica cuántas reservas quedaron sin atención y enlaza a la lista. Mientras quede alguna, **Reservas** muestra el aviso. Cada una se resuelve cambiando su horario o cancelándola.

### Ver la agenda

Se elige día o semana, fecha, calendario y recurso; lo elegido queda en la dirección, así que se puede volver atrás. Se actualiza cada minuto.

- El día en columnas muestra el horario de cada recurso, sus bloqueos y la hora actual en su zona. Presionar una reserva abre su tarjeta, con el siguiente paso.
- La escala se adapta para que la reserva más corta mida al menos 44 px.
- En la semana, cada día muestra hasta 25 reservas y enlaza al día completo.
- Con un calendario elegido, lo que otros calendarios ocupan se ve con borde punteado.
- No hay arrastrar y soltar: mover una reserva exige confirmar el cambio en su detalle.

### Flujo del día

En la agenda y en el detalle, un botón principal muestra el siguiente paso: **Llegó → Iniciar atención → Terminar**. En el detalle, **Deshacer** está disponible mientras la reserva siga confirmada; en la agenda, durante unos segundos (terminar es definitivo y pide confirmación). El cupo en curso se identifica como **Atender ahora** para quien llega sin cita.

### Configurar un rubro

1. Elegir una plantilla, agrupadas por familia, o comenzar en blanco.
2. Revisar qué incluye: duración, margen, formulario y horario sugerido.
3. Nombrar el calendario, marcar los recursos existentes que se comparten y escribir los nuevos, con su ubicación.
4. Crear. Todo queda editable.

Si ya existen recursos con los nombres sugeridos, aparecen marcados, para no duplicar un mismo andén o box. El formulario de cada calendario se edita aparte y se guarda completo.

### Bloquear fechas

1. Elegir toda la empresa o algunos recursos; para cerrar una bodega se marcan todos sus andenes.
2. Indicar las fechas y, si es solo una parte del día, las horas.
3. Crear. La lista muestra los bloqueos vigentes y próximos, y cada uno se quita con confirmación.

### Vista de sala

Lo que falta por atender hoy en letra grande, en dos grupos: **Ahora** y **Próximas**. Muestra la hora actual destacada y el avance de cada reserva (llegó, en atención), con refresco cada 30 segundos y sin controles de escritura. Si pierde conexión, conserva los datos, muestra la hora de la última actualización y reintenta.

- No muestra inasistencias ni cancelaciones: la ve cualquiera.
- Es el inicio de las cuentas `viewer`. En **Opciones** se elige calendario, recurso, fondo claro y pantalla completa; lo elegido queda en la dirección, para guardarla como página de inicio del televisor.
- En 1080p caben unas 12 reservas. Junto a cada grupo se indica cuántas hay, y las demás suben a medida que avanza el día.

## 4. Adaptación por dispositivo

| Ancho | Agenda |
|---|---|
| menor a 768 px | día como lista por hora, con tira de días y filtros plegables; semana resumida (tres por día) |
| 768–1279 px | día con columnas por recurso; semana en dos o tres columnas según el espacio |
| 1280 px o más | día con columnas por recurso; semana en siete columnas |
| Pantalla de sala | alto contraste y tipografía ampliada |
| Televisor 4K sin escalado (desde 3008 px) | toda la aplicación crece en proporción al ancho, como en 1080p |

Televisores antiguos pueden no tener un navegador compatible (ver RNF-01); en ese caso se conecta un equipo o dispositivo con un navegador actual.

## 5. Accesibilidad y presentación

- WCAG 2.2 AA: contraste, foco visible, navegación por teclado, etiquetas en formularios, errores anunciados.
- El estado nunca se comunica solo con color.
- Cada pantalla tiene su propio título en la pestaña. El detalle de una reserva dice «Reserva», sin el nombre del cliente.
- Un enlace **Saltar al contenido** evita recorrer el menú con el teclado. Si al cambiar de pantalla se pierde el foco, pasa al contenido.
- Sin desplazamiento horizontal desde 320 px.
- Objetivos de al menos 44 px al tocar. Con mouse, 40 px: cabe más información y supera el mínimo de WCAG 2.2 (24 px).
- Temas y animaciones: ver §7.
- Textos en español, centralizados para poder traducirlos. Formatos con `Intl` (`es-CL`).
- La zona horaria se muestra cuando difiere de la del dispositivo.
- Todo estado tiene vista de carga, vacío y error. Una carga breve no muestra aviso, para que la pantalla no parpadee.
- Al guardar, un mensaje breve confirma qué se hizo. Salir de un formulario con cambios pide confirmación.

## 6. Ayuda y manual de usuario

### Acceso

- Botón **Ayuda** siempre en el mismo lugar: al pie del menú lateral o, en teléfono, en la cabecera (`?` con texto accesible).
- Abre el artículo de la pantalla actual, con acceso al índice completo. En teléfono ocupa toda la pantalla; en pantallas anchas, un panel lateral que permite seguir usando la página. En ningún caso se pierde lo ya escrito en un formulario.
- En la pantalla de ingreso explica cómo acceder y a quién pedir un restablecimiento.
- En la vista de sala es un botón discreto.

### Contenido por permiso

Cada artículo declara el permiso que requiere y las pantallas a las que corresponde. Se muestran los permitidos al usuario; si cambia su rol, cambia el manual. Al pie se indica la versión en uso.

| Artículos | Permiso | Quiénes los ven |
|---|---|---|
| Ingreso y servicio no disponible | ninguno | todos, también antes de ingresar |
| Cuenta, contraseña y tema; zonas horarias; estados de una reserva | sesión iniciada | todos |
| Crear una reserva | `bookings.create` | admin, supervisor, operator, requester |
| Ver, cambiar o cancelar una reserva; ventana de cambio | `bookings.read_own` | admin, supervisor, operator, requester |
| Panel de inicio; agenda, filtros y búsqueda | `bookings.read_all` | admin, supervisor, operator |
| Reportes y su descarga | `reports.read` | admin, supervisor |
| Flujo del día, completar, inasistencia e historial | `bookings.close` | admin, supervisor, operator |
| Cambios fuera de la ventana | `bookings.override_window` | admin, supervisor |
| Horarios, pausas y bloqueos | `availability.manage` | admin, supervisor |
| Reservas afectadas por un cambio | `bookings.read_all` | admin, supervisor, operator |
| Plantillas, calendarios, recursos y campos extra | `catalog.manage` | admin |
| Usuarios y roles | `users.manage` | admin |
| Datos y apariencia de la empresa | `settings.manage` | admin |
| Vista de sala | `display.read` | admin, supervisor, operator, viewer |

### Formato de cada artículo

1. Para qué sirve.
2. Pasos numerados, con los mismos nombres que muestra la interfaz.
3. Problemas frecuentes y qué hacer ante cada mensaje de error.

Lenguaje sencillo, sin términos técnicos. Si se usan capturas, con datos ficticios. El filtrado por permiso es para claridad, no una medida de seguridad: el manual no contiene información sensible.

## 7. Sistema visual, temas y movimiento

### Temas

- Tres opciones: **claro**, **oscuro** y **sistema**. La elección se guarda en el navegador. Quien no ha elegido ve el tema inicial definido por la empresa (de fábrica, el del sistema).
- Los colores se definen como **variables semánticas** (fondo, superficie, borde, texto, texto secundario, acento y estados). Los componentes no usan colores fijos.
- El tema se aplica antes de pintar la página, con un script propio en archivo aparte (compatible con la política de seguridad de contenido), para evitar destellos.

| Aspecto | Claro | Oscuro |
|---|---|---|
| Fondo | gris muy suave; tarjetas blancas | gris azulado profundo, nunca negro puro |
| Elevación | sombras suaves | superficies progresivamente más claras |
| Acento y estados | tonos saturados | tonos menos saturados, recalibrados para contraste |
| Líneas de la agenda | grises tenues | bordes translúcidos |
| Texto | gris casi negro | blanco atenuado |

Tipografía: **Figtree**, en un solo archivo que entrega la propia aplicación; no se consulta ningún servicio externo.

El ingreso tiene dos partes desde 1024 px: el formulario y un panel con una jornada de ejemplo, teñido con el color de la empresa. En pantallas menores queda solo el formulario.

La vista de sala usa alto contraste, oscuro por defecto, y desplaza su contenido unos píxeles cada 5 minutos para reducir marcas en la pantalla.

### Lectura y colores

Un botón siempre visible, también antes de ingresar, abre tres ajustes personales que se guardan en el navegador. Lo normal es lo predeterminado.

| Ajuste | Opciones | Efecto |
|---|---|---|
| Tamaño de letra | Normal, Grande (115 %), Muy grande (130 %) | Cambia el tamaño base: crecen juntos letra, controles, espacios y las tarjetas de la agenda |
| Colores | Estándar, Cálidos | Fondos color papel y menos azul, en tema claro y oscuro |
| Contraste | Normal, Alto | Texto y bordes más marcados |

La paleta estándar no usa blanco ni negro puros. La marca y los colores de estado no cambian con estos ajustes. El zoom del navegador sigue funcionando y se puede sumar.

### Estados de reserva

Cada estado tiene color, icono y texto: **confirmada** (azul), **completada** (verde azulado), **inasistencia** (naranja), **cancelada** (neutro, texto tachado). Los cuatro colores se distinguen también con daltonismo y son los mismos en los reportes. Los avances **llegó** y **en atención** se muestran con icono y texto sobre la reserva confirmada.

Para que los colores no compitan: la marca se usa en botones, enlaces y selección; el calendario, en una franja lateral de la tarjeta; el estado, en su icono y etiqueta.

### Cambio de tema

Revelado circular desde el botón, de unos 300 ms, con la API View Transitions. Es una mejora progresiva: en navegadores sin soporte (anteriores a Chrome 111, Safari 18 o Firefox 144) o con movimiento reducido, el cambio es inmediato.

### Movimiento

| Duración | Uso |
|---|---|
| 120 ms | respuesta al tocar o pulsar, estados de foco |
| 200 a 260 ms | menús, diálogos, avisos, cambio de pantalla |
| 300 ms | panel de ayuda, cambio de tema |
| 420 ms | barras de un gráfico al aparecer |

| Momento | Animación |
|---|---|
| Cambiar de día o semana | deslizamiento corto en la dirección elegida |
| Abrir panel o diálogo | entrada lateral o aparición con leve escala |
| Cambiar de pantalla | el contenido aparece y sube unos píxeles |
| Achicar o expandir el menú | el ancho cambia de forma continua |
| Abrir un panel de indicadores | los bloques entran uno tras otro y las barras crecen desde su base |
| Ingreso | las horas del día de ejemplo se ocupan una a una |
| Ir de una reserva a la agenda | resaltado breve de esa reserva |
| Cargar la agenda o las reservas | esqueletos con la forma del contenido |
| Asistente de reserva | transición entre pasos que indica avance o retroceso |
| Avanzar en el flujo del día | el icono y la etiqueta nuevos aparecen con un fundido |
| Refresco de la sala | fundido suave solo de lo que cambió |

Reglas:

- Cada animación comunica algo (origen, dirección o cambio); no hay adornos en bucle. Las excepciones son los indicadores de espera, que duran lo que dura la espera.
- Se animan `transform` y `opacity`, salvo el ancho del menú; nunca se bloquea la interacción.
- Con `prefers-reduced-motion` se eliminan desplazamientos, escalas y revelados; quedan los fundidos.
- Nada parpadea.
- Primero CSS; una librería de animación (con licencia permisiva) solo si CSS no alcanza.

## 8. Apariencia de la empresa

En `/admin/empresa`, sección **Apariencia**, el `admin` configura:

| Opción | Detalle |
|---|---|
| Logo | Uno para tema claro y otro opcional para oscuro. Sin logo se muestra el nombre. |
| Icono | El de la pestaña del navegador. |
| Color principal | Colores sugeridos o uno propio. |
| Tema inicial | Claro, oscuro o el del sistema; cada persona puede cambiarlo. |
| Mensaje de ingreso | Texto breve en la pantalla de inicio de sesión. |
| Logo en la vista de sala | Mostrar u ocultar. |

- **Vista previa en vivo** con cabecera, botones, una reserva y el ingreso, en ambos temas a la vez. Nada cambia para los demás hasta **Guardar**.
- **Color siempre legible:** a partir del color elegido se calculan las variantes de cada tema (botón, texto, fondo suave) ajustando la luminosidad hasta cumplir AA. Si el tono visible difiere del elegido, se avisa.
- **Restaurar** vuelve a la apariencia base, con confirmación.
- La marca se guarda también en el navegador para aplicarla antes de pintar, sin destellos.
