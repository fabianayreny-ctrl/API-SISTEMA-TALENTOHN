# Notificaciones y correos automáticos

Los correos transaccionales se envían mediante Brevo. Las notificaciones internas se guardan en la tabla `notificaciones` y se consultan con `GET /notificaciones`.

## Eventos

| Evento | Destinatario | Notificación interna | Correo |
|---|---|---|---|
| Registro | Persona que crea la cuenta | — | Bienvenida |
| Publicación de vacante | Empresa | — | Confirmación de publicación |
| Nueva postulación | Empresa | Sí | Aviso de nueva persona postulante |
| Postulación recibida | Candidato | — | Confirmación de postulación |
| Consulta de CV | Candidato | Sí | Aviso de empresa que consultó el perfil |
| Cambio de estado | Candidato | Sí | Actualización de postulación |

## Configuración local

Copiar `.env.example` a `.env` y completar los datos privados:

```env
SECRET_KEY=una_clave_larga_y_aleatoria
BREVO_API_KEY=tu_clave_privada_de_brevo
BREVO_SENDER_EMAIL=correo-remitente-verificado@tudominio.com
BREVO_SENDER_NAME=TalentoHn
APP_BASE_URL=http://127.0.0.1:8000
```

No compartir ni subir `.env` a GitHub. La API key no debe copiarse en el código fuente ni enviarse por chat. En Brevo, el remitente/dominio debe estar validado para que los mensajes puedan entregarse.

Si faltan `BREVO_API_KEY` o `BREVO_SENDER_EMAIL`, el servicio funciona en modo demostración: escribe en la consola que se intentó enviar el correo, pero no entrega mensajes reales. La respuesta de envío indica `enviado: false`.

## Diseño y seguridad
- Plantillas HTML adaptables con identidad TalentoHn.
- Los valores dinámicos se escapan antes de insertarse en HTML.
- No se imprimen claves ni encabezados de autenticación en consola.
- Los correos son operativos y se envían por eventos del sistema, no como campañas publicitarias.
- Los fallos de correo no revierten una postulación o un cambio de estado ya guardado.
