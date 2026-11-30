
import os
import json
import html
import urllib.request
import urllib.error
from pathlib import Path
from dotenv import load_dotenv

# Cargar el .env desde la carpeta principal del proyecto
RUTA_ENV = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=RUTA_ENV)


def enviar_correo(destinatario: str, asunto: str, contenido_html: str):
    """Envía correos por Brevo y registra el resultado en la terminal."""

    api_key = os.getenv("BREVO_API_KEY")
    remitente = os.getenv("BREVO_SENDER_EMAIL")
    nombre = os.getenv("BREVO_SENDER_NAME", "TalentoHn")

    print(f"\n[EMAIL] Preparando envío: {asunto}")

    if not api_key or not remitente:
        print("[EMAIL] ERROR: faltan las variables de Brevo en .env")
        print(f"[EMAIL] Archivo .env encontrado: {RUTA_ENV.exists()}")
        return {
            "enviado": False,
            "modo": "demo",
            "mensaje": "Faltan BREVO_API_KEY o BREVO_SENDER_EMAIL."
        }

    payload = {
        "sender": {
            "name": nombre,
            "email": remitente
        },
        "to": [{"email": destinatario}],
        "subject": asunto,
        "htmlContent": contenido_html
    }

    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json"
        },
        method="POST"
    )

    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            respuesta = response.read().decode("utf-8", errors="replace")
            datos = {}

            if respuesta:
                try:
                    datos = json.loads(respuesta)
                except json.JSONDecodeError:
                    pass

            message_id = datos.get("messageId")

            print(f"[EMAIL] Brevo aceptó el correo. HTTP {response.status}")
            if message_id:
                print(f"[EMAIL] Identificador: {message_id}")

            return {
                "enviado": True,
                "estado": response.status,
                "message_id": message_id,
                "mensaje": "Brevo aceptó la solicitud de envío."
            }

    except urllib.error.HTTPError as exc:
        detalle = exc.read().decode("utf-8", errors="replace")[:500]
        print(f"[EMAIL] Brevo rechazó el envío. HTTP {exc.code}")
        print(f"[EMAIL] Detalle: {detalle}")

        return {
            "enviado": False,
            "estado": exc.code,
            "mensaje": "Brevo rechazó el envío."
        }

    except Exception as exc:
        print(f"[EMAIL] Error de conexión: {type(exc).__name__}")
        return {
            "enviado": False,
            "mensaje": "No se pudo conectar con Brevo."
        }


def plantilla_correo(titulo: str, mensaje: str):
    titulo_seguro = html.escape(str(titulo))
    mensaje_seguro = html.escape(str(mensaje)).replace("\n", "<br>")

    return f"""
    <!doctype html>
    <html lang="es">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
    </head>
    <body style="margin:0;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#263445">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
             style="background:#f4f7fb;padding:28px 12px">
        <tr><td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
                 style="max-width:620px;background:#ffffff;border-radius:18px;overflow:hidden">
            <tr><td style="background:#173b63;padding:26px 32px;color:#ffffff">
              <div style="font-size:25px;font-weight:700">
                Talento<span style="color:#f3c969">Hn</span>
              </div>
              <div style="font-size:13px;color:#dce8f5;margin-top:6px">
                Conectamos talento con oportunidades
              </div>
            </td></tr>
            <tr><td style="padding:32px">
              <h1 style="font-size:23px;line-height:1.3;margin:0 0 16px;color:#173b63">
                {titulo_seguro}
              </h1>
              <p style="font-size:15px;line-height:1.75;margin:0;color:#526174">
                {mensaje_seguro}
              </p>
            </td></tr>
            <tr><td style="padding:18px 32px;background:#f8fafc;color:#788697;font-size:12px;line-height:1.6">
              Este correo es una notificación automática de TalentoHn.
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
    """


def plantilla_evento(
    titulo: str,
    saludo: str,
    mensaje: str,
    detalles=None,
    boton_texto=None,
    boton_url=None
):
    titulo_seguro = html.escape(str(titulo))
    saludo_seguro = html.escape(str(saludo))
    mensaje_seguro = html.escape(str(mensaje)).replace("\n", "<br>")

    filas = ""

    for etiqueta, valor in (detalles or {}).items():
        filas += (
            '<tr>'
            '<td style="padding:9px 12px;color:#718096;font-size:13px;border-bottom:1px solid #e8edf3">'
            + html.escape(str(etiqueta)) +
            '</td>'
            '<td style="padding:9px 12px;color:#263445;font-size:13px;font-weight:700;border-bottom:1px solid #e8edf3">'
            + html.escape(str(valor)) +
            '</td></tr>'
        )

    bloque = ""

    if filas:
        bloque = (
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
            'style="margin:22px 0;background:#f7f9fc;border:1px solid #e8edf3;border-radius:12px">'
            + filas +
            '</table>'
        )

    boton = ""

    if boton_texto and boton_url:
        url = html.escape(str(boton_url), quote=True)
        boton = (
            '<p style="margin:26px 0 4px">'
            '<a href="' + url + '" '
            'style="display:inline-block;background:#173b63;color:#ffffff;text-decoration:none;'
            'padding:13px 20px;border-radius:9px;font-weight:700;font-size:14px">'
            + html.escape(str(boton_texto)) +
            '</a></p>'
        )

    return f"""
    <!doctype html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
    </head>
    <body style="margin:0;background:#f2f6fa;font-family:Arial,Helvetica,sans-serif;color:#263445">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
             style="padding:28px 12px;background:#f2f6fa">
        <tr><td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
                 style="max-width:620px;background:#fff;border-radius:18px;overflow:hidden">
            <tr><td style="padding:25px 30px;background:#173b63;color:#fff">
              <div style="font-size:25px;font-weight:700">
                Talento<span style="color:#f3c969">Hn</span>
              </div>
              <div style="font-size:13px;color:#dce8f5;margin-top:5px">
                Conectamos talento con oportunidades
              </div>
            </td></tr>
            <tr><td style="padding:30px">
              <div style="font-size:13px;color:#b17d19;font-weight:700;letter-spacing:1px;text-transform:uppercase">
                Notificación de actividad
              </div>
              <h1 style="font-size:24px;line-height:1.3;color:#173b63;margin:10px 0 18px">
                {titulo_seguro}
              </h1>
              <p style="font-size:15px;line-height:1.6;margin:0 0 12px">
                Hola, {saludo_seguro}.
              </p>
              <p style="font-size:15px;line-height:1.75;color:#526174;margin:0">
                {mensaje_seguro}
              </p>
              {bloque}
              {boton}
            </td></tr>
            <tr><td style="padding:18px 30px;background:#f8fafc;color:#7b8795;font-size:12px;line-height:1.6">
              Correo automático de TalentoHn. Recibes este mensaje porque ocurrió una actividad relacionada con tu cuenta.
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
    """
