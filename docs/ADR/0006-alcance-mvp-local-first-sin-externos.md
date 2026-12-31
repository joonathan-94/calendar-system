# ADR-0006 — Aplicación web multiplataforma autoalojada (on-premise) y exclusión de servicios externos en el MVP

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-30 (revisado 2026-12-31)
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Calendar System es una aplicación web responsive, concebida para ser utilizada desde cualquier navegador moderno, sistema operativo y dispositivo (PC, notebook, tablet, móvil y pantallas/TV de sala). El entorno de desarrollo actual es Windows, y la ejecución inicial del MVP será local/on-premise (sin infraestructura cloud, sin Docker/Kubernetes y sin servicios de pago o notificaciones externas).

Es necesario distinguir claramente entre:
- **El host de ejecución inicial:** una máquina local (Windows durante desarrollo/pruebas, portable a Linux/macOS on-premise sin cambios de código).
- **Los clientes:** cualquier dispositivo con navegador en la red local o entorno donde se despliegue el servidor.

El diseño debe evitar dependencias de sistema operativo o de terceros que impidan una eventual adopción futura en PyMEs o entornos corporativos.

## Decisión

1. **Aplicación web multiplataforma:**
   - Backend Python + FastAPI y frontend React + Vite + Tailwind CSS.
   - Toda la interacción del usuario ocurre vía navegador web; no hay componentes nativos atados a Windows ni a un escritorio específico.
   - La interfaz es responsive y adaptable a escritorio, tablet, móvil y vistas de sala/TV.

2. **Ejecución inicial autoalojada (on-premise/local) sin servicios externos:**
   - Durante el MVP, el servidor (API + PostgreSQL + frontend servido/compilado) se ejecuta en una máquina local o dentro de una red local (LAN).
   - El código debe ser portable entre Windows, Linux y macOS sin modificaciones específicas de plataforma (rutas, scripts y configuración por variables de entorno).
   - Se permite exponer el servidor en la red local para acceso desde otros dispositivos (PC de recepción, tablets, móviles, TV de sala), con HTTPS y cuidando la configuración de host, cookies y red.

3. **Exclusiones explícitas del MVP:**
   - **Infraestructura cloud:** sin AWS, Azure, GCP ni servicios gestionados externos.
   - **Contenedores y orquestación:** sin Docker, Docker Compose ni Kubernetes en esta etapa.
   - **Notificaciones externas:** sin SMTP/correo, SMS, WhatsApp, push ni webhooks a terceros.
   - **Pagos, cobros y facturación:** sin pasarelas de pago, suscripciones, multas ni reembolsos.
   - **Recurrencia de reservas:** fuera del MVP (solo plantillas semanales de disponibilidad).

4. **Preparación para evolución futura sin sobreingeniería:**
   - Configuración basada en variables de entorno (12-factor básico), sin credenciales ni rutas hardcodeadas.
   - Dominio desacoplado de efectos externos: los casos de uso no invocan SDKs de correo o pago; futuras integraciones se añaden como adaptadores/eventos sin reescribir reglas de negocio.
   - Estados de reserva acotados (`confirmed`, `cancelled`, `completed`, `no_show`), sin estados de pago; un módulo futuro de pagos se modela aparte.
   - Sesión persistida en PostgreSQL y cookie `HttpOnly` compatible con despliegue en LAN, proxy inverso HTTPS o contenedor futuro.

## Alternativas consideradas

- **Asumir una app de escritorio o exclusiva de Windows:** descartado; contradice el enfoque web responsive y multiplataforma.
- **Incluir Docker Compose o SMTP desde el inicio:** descartado por restricción de alcance y nulo valor en MVP local.
- **Acoplar el dominio a notificaciones/pagos futuros:** descartado; encarecería el mantenimiento y la evolución.
- **Crear adaptadores vacíos especulativos:** descartado por YAGNI.

## Consecuencias

- **Positivas:**
  - Acceso desde cualquier dispositivo/navegador dentro de la red local sin descargar ni instalar nada.
  - Núcleo portable a Linux/macOS o a un futuro despliegue contenedor/cloud sin reescribir la aplicación.
  - MVP reproducible offline y sin costos operativos.
- **Negativas / Trade-offs:**
  - La configuración de red local (nombre o IP, certificado HTTPS y cookies) debe documentarse bien para acceso desde tablets, móviles y TVs.
  - Sin notificaciones automáticas: la operación depende de la interfaz y del refresco periódico en dashboards/TV.
  - El arranque inicial en Windows es manual (PostgreSQL local + entorno Python + build frontend), aunque portable.