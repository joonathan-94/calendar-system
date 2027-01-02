# Deployment Architecture (`Calendar System`)

- **Versión:** 1.0
- **Estado:** orientación; solo las etapas 1 y 2 pertenecen al MVP.

## 1. Modelo: una instancia por empresa

```
Cliente A: su dirección -> aplicación -> base de datos A
Cliente B: su dirección -> aplicación -> base de datos B
```

Cada instancia tiene base de datos, usuario de base de datos, `SECRET_KEY`, dirección y respaldos propios. Todas ejecutan el mismo código publicado.

Lo recomendado es un servidor (físico o virtual) por cliente. Si varios comparten uno, cada instancia mantiene proceso, base, usuario y subdominio separados, y cada usuario de base de datos accede solo a la suya; el aislamiento es menor, porque una falla o intrusión en el servidor afecta a todas.

## 2. Etapas

| Etapa | Forma | Alcance |
|---|---|---|
| 1. Desarrollo | Vite con proxy a la API en `localhost` | MVP |
| 2. Red local | Frontend compilado y API detrás de un proxy HTTPS | MVP |
| 3. Contenedor | Imagen de la aplicación + PostgreSQL | posterior |
| 4. Servidor o nube | Proxy HTTPS, respaldos, monitoreo | posterior |

El código es el mismo en las cuatro; cambian la configuración y el empaquetado.

## 3. Red local

```
Navegadores --HTTPS--> Proxy (p. ej. Caddy) --> Uvicorn (API + frontend) --> PostgreSQL
```

- **Recomendado:** un dominio con certificado público, también para uso en red local. Así los usuarios solo abren la dirección, sin configurar nada.
- **Alternativa sin dominio:** un certificado de una autoridad local, que hay que marcar como confiable en cada dispositivo; algunos televisores no lo permiten.
- `PUBLIC_ORIGIN` coincide exactamente con la dirección que escriben los usuarios.
- PostgreSQL escucha solo en la máquina local.
- El firewall abre únicamente el puerto HTTPS.
- Se recomienda dirección IP fija o nombre estable en la red.

## 4. Desplegar una instancia nueva

1. Crear el usuario de base de datos y una base de su propiedad, para que las migraciones puedan habilitar `btree_gist`.
2. Definir las variables de entorno.
3. Desplegar una versión etiquetada y ejecutar las migraciones.
4. Inicializar la empresa y el primer `admin` por línea de comandos.
5. Configurar HTTPS y el respaldo.
6. Verificar `/health/ready` y anotar cliente, dirección y versión en un inventario privado, fuera del repositorio.

## 5. Actualizar una instancia

1. Preparar la versión etiquetada: dependencias desde las listas de versiones fijas y frontend ya compilado, el mismo para todas las instancias (ADR-0010).
2. Detener la aplicación, para que no entren datos después del respaldo.
3. Respaldar la base de datos.
4. Ejecutar `alembic upgrade head` como paso separado, no al arrancar la aplicación.
5. Iniciar y verificar `/health/ready`.

Se actualiza un cliente a la vez. Si falla, se restaura el respaldo y la versión anterior.

## 6. Respaldo

- `pg_dump` diario por instancia, con copia fuera del equipo y retención definida.
- Restauración ensayada periódicamente.
- Las variables de entorno y secretos se respaldan aparte, de forma protegida.

## 7. Condiciones que el código debe cumplir desde ya

- Sin rutas, nombres de máquina ni credenciales fijas.
- Sin estado en disco local ni en memoria del proceso.
- Registros a la salida estándar.
- Dependencias con versiones fijas y compatibles con Linux (la lista de Python se comprueba en Linux antes de desplegar allí).
- Sin funciones exclusivas de un sistema operativo.

Para la etapa 3 bastará agregar un `Dockerfile` por etapas y un archivo de composición. Antes de la etapa 4 se revisan los puntos previos a la venta de `12`.
