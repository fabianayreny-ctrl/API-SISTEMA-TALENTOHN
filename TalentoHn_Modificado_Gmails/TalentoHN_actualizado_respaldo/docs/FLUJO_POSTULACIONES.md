# Flujo de postulaciones y estados

## Estados

| Código | Etiqueta para mostrar | Significado |
|---|---|---|
| `recibida` | Postulado | La solicitud se guardó correctamente |
| `en_revision` | En revisión | La empresa comenzó a evaluar el perfil |
| `preseleccionada` | Finalista | La empresa desea continuar con la candidatura |
| `rechazada` | No seleccionada | La empresa cerró el proceso sin seleccionar al candidato |
| `contratada` | Contratada | La empresa marcó la candidatura como contratada |

`recibida` se asigna automáticamente. La empresa puede pasarla a `en_revision`, `preseleccionada`, `rechazada` o `contratada`. Los estados `rechazada` y `contratada` son finales para evitar cambios contradictorios desde el panel.

## Al postularse
1. La API comprueba que la vacante exista y esté publicada.
2. La restricción única `(vacante_id, candidato_id)` evita postulaciones duplicadas.
3. Guarda la postulación con estado `recibida`.
4. Guarda el primer movimiento en `historial_postulacion`.
5. Crea una notificación interna para la empresa.
6. Envía correo de confirmación al candidato y aviso de nueva postulación a la empresa, si Brevo está configurado.

## Al cambiar el estado
1. La API verifica que la postulación pertenezca a una vacante de la empresa autenticada.
2. Evita guardar el mismo estado dos veces y bloquea cambios después de un estado final.
3. Actualiza `postulaciones.estado`.
4. Inserta el movimiento anterior/nuevo, comentario y fecha en `historial_postulacion`.
5. Crea una notificación interna y envía correo al candidato.

## Resumen del candidato
`GET /candidatos/estadisticas-postulaciones` entrega:
- `postulado`: cantidad de solicitudes enviadas.
- `cv_visto`: consultas de CV registradas.
- `en_proceso`: solicitudes recibidas o en revisión.
- `finalista`: solicitudes preseleccionadas.

## Vistas del CV
Al abrir `GET /empresas/candidatos/{cid}`, la API registra la consulta. La misma empresa genera como máximo una vista/notificación por candidato en una ventana de 24 horas. Esto reduce correos repetidos por recargar o volver a abrir el perfil. Las vistas se almacenan en `vistas_cv`.
