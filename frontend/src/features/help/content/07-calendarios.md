---
titulo: Calendarios
permiso: catalog.manage
pantallas: /admin/calendarios
---

Un calendario es un tipo de reserva: una consulta, una hora de cancha o una descarga de camión. Define cuánto dura y qué reglas tiene.

## Crear un calendario

1. Presione **Nuevo calendario**.
2. Escriba el **Nombre del calendario** y elija un **Color** para reconocerlo.
3. Indique la **Duración del bloque (minutos)**. Por ejemplo, 30.
4. Si una reserva puede durar más, aumente el **Máximo de bloques por reserva**. Con bloques de 30 y un máximo de 2, se puede reservar media hora o una hora.
5. Marque los **Recursos que lo atienden**.
6. Presione **Crear calendario**.

## Margen entre reservas

El **Margen entre reservas (minutos)** deja tiempo para limpiar o preparar. Al cambiarlo, la aplicación ajusta sola **Ofrecer un inicio cada (minutos)** para no dejar huecos.

Ejemplo: con bloques de 60 y un margen de 15, los inicios son a las 09:00, 10:15 y 11:30.

## Reglas

- **Anticipación para cambiar o cancelar (horas)**: con 24, una reserva se puede mover hasta el día anterior.
- **Anticipación mínima para reservar (horas)**: evita reservas de último minuto. Con 0 no hay mínimo.
- **Plazo máximo para reservar (días)**: hasta cuántos días hacia adelante se puede reservar.

## Dejar de usar un calendario

1. Presione **Editar** junto al calendario.
2. Desmarque **Calendario activo** y presione **Guardar**. No se borra, para conservar su historial.

## Problemas frecuentes

- «Ese valor ya está en uso»: ya existe un calendario con ese nombre, aunque tenga otras mayúsculas.
- «La anticipación mínima es mayor que el plazo máximo»: baje la anticipación mínima o aumente el plazo.
- No aparecen recursos para marcar: créelos primero en [Recursos](recursos).
