# Plantillas y eventos de correo

El servicio `app/services/email_service.py` contiene:
- `enviar_correo()`: integración transaccional con Brevo.
- `plantilla_correo()`: plantilla base compatible con mensajes sencillos.
- `plantilla_evento()`: plantilla visual con saludo, mensaje y datos dinámicos.

La plantilla usa la identidad TalentoHn, estructura adaptable para correo móvil, jerarquía visual, bloque de detalles y pie de notificación. Los valores variables se escapan para evitar que texto del usuario se interprete como HTML.

## Eventos conectados
- Bienvenida al registrarse.
- Confirmación de publicación de vacante.
- Confirmación de postulación al candidato.
- Aviso de nueva postulación a la empresa.
- Aviso al candidato cuando una empresa consulta su CV (máximo una vez por empresa/candidato cada 24 horas).
- Actualización de estado al candidato.

Consulta [NOTIFICACIONES_Y_CORREOS.md](NOTIFICACIONES_Y_CORREOS.md) para configuración y comportamiento.
