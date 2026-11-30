# TalentoHn — Bolsa de Empleo

Proyecto académico de bolsa de empleo con **FastAPI + SQLite + HTML/CSS/JavaScript**.

## Qué incluye
- Sitio público promocional y listado de vacantes.
- Registro e inicio de sesión para candidatos y empresas.
- Contraseñas protegidas con Argon2 y sesiones JWT.
- Perfil de candidato, foto, experiencia, formación, habilidades y documentos.
- Generación de CV en PDF.
- Perfil de empresa y publicación/cierre de vacantes.
- Postulaciones, cambio de estados, historial, estadísticas y registro de vistas de CV.
- Correos transaccionales: bienvenida, publicación, postulación, consulta de CV y cambios de estado.
- Plantillas de correo y conexión opcional con Brevo.
- Roles y validación de propiedad de los registros.
- Base de datos relacional con tablas de usuarios, perfiles, vacantes, postulaciones, notificaciones e historial.

## Requisitos
Python 3.10 o superior. Se recomienda Python 3.12 o 3.13. Con Python 3.14, algunas dependencias pueden variar según disponibilidad.

## Instalación en Windows PowerShell

1. Extrae el ZIP.
2. Abre PowerShell dentro de la carpeta `Bolsa_de_Empleo_Completa`.
3. Crea y activa el entorno virtual:

```powershell
py -m venv venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

4. Instala dependencias:

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

5. Copia la configuración:

```powershell
Copy-Item .env.example .env
```

6. Genera una clave privada para `.env`:

```powershell
$clave = python -c "import secrets; print(secrets.token_urlsafe(48))"
(Get-Content .env) -replace '^SECRET_KEY=.*$', "SECRET_KEY=$clave" | Set-Content -Encoding ASCII .env
```

7. Inicia la API:

```powershell
python -m uvicorn app.main:app --reload
```

8. Abre la documentación interactiva: http://127.0.0.1:8000/docs

9. Abre el sitio público `frontend/index.html` en el navegador. Para evitar restricciones del navegador, puedes servirlo en otro terminal:

```powershell
python -m http.server 5500 --directory frontend
```

Luego visita http://127.0.0.1:5500

La base `bolsa_empleo.db` se crea automáticamente al iniciar la API.

## Documentación de módulos\nSwagger agrupa todos los módulos en `http://127.0.0.1:8000/docs`. La guía escrita está en `docs/README.md`, con el mapa de endpoints, flujo de estados y eventos de correo.\n\n## Flujo de uso de prueba

### Candidato
1. `POST /auth/registro` con rol `candidato`.
2. `POST /auth/login`; copia `access_token`.
3. Pulsa **Authorize** en Swagger y pega el token.
4. `POST /candidatos/perfil`.
5. Agrega experiencia, formación, habilidades y documentos.
6. Explora `GET /vacantes`.
7. Postúlate con `POST /vacantes/{vacante_id}/postular`.
8. Consulta `GET /candidatos/mis-postulaciones` y `GET /candidatos/estadisticas-postulaciones`.
9. Descarga `GET /candidatos/mi-cv.pdf`.

### Empresa
1. Registra un usuario con rol `empresa`.
2. Inicia sesión y autoriza el token.
3. Crea el perfil con `POST /empresas/perfil`.
4. Publica una vacante con `POST /vacantes`.
5. Revisa `GET /empresas/postulaciones`; al consultar un CV se registra la visita y se avisa al candidato.
6. Cambia el estado con `PUT /empresas/postulaciones/{postulacion_id}/estado`; el candidato recibe notificación y correo.

## Correos con Brevo
La integración con Brevo se activa cuando se configuran las credenciales. Si faltan, funciona en modo demostración: registra el intento en la consola y no envía un correo real. Las plantillas HTML usan la identidad TalentoHn.

Para activar el envío:
- Configura una cuenta de Brevo con autorización para enviar correos.
- Verifica el remitente/dominio en Brevo.
- Agrega `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` y opcionalmente `BREVO_SENDER_NAME` en `.env`.
- Reinicia el servidor.

No compartas la API key ni la subas a GitHub. Si la cuenta del proveedor exige mayoría de edad, debe ser creada y administrada por un adulto responsable.

## Publicidad y publicación
La página inicial contiene el texto promocional, beneficios, vacantes recientes y llamado a registro. Antes de publicarla en internet:
- Cambia el nombre y datos de marca si lo deseas.
- Añade aviso de privacidad, términos, contacto y política de tratamiento de datos.
- Usa HTTPS y un dominio propio.
- Sustituye CORS abierto por los dominios exactos del sitio.
- Configura almacenamiento privado para CV/documentos y controles de descarga.
- Revisa seguridad, accesibilidad y protección de datos con el docente o responsable técnico.

## Crear administrador
Por seguridad, el registro público no permite crear usuarios `admin`. Desde la carpeta raíz del proyecto ejecuta:

```powershell
python create_admin.py
```

El programa solicita correo y contraseña sin escribir la contraseña en el código. Si el correo ya existe, convierte esa cuenta en administradora y actualiza su contraseña. Al iniciar sesión desde `index.html`, la cuenta administradora se dirige a `admin.html`.

El panel administrativo consulta `/admin/resumen`, `/admin/candidatos`, `/admin/empresas`, `/admin/usuarios` y `/admin/vacantes`. Permite eliminar cuentas de candidatos y empresas, además de eliminar empresas con sus vacantes y postulaciones asociadas. No permite borrar la propia cuenta administradora.

**Importante:** antes de ejecutar `create_admin.py`, haz una copia de `bolsa_empleo.db`.

## Importante
Este ZIP es una base funcional de proyecto académico/MVP, no un servicio listo para operar públicamente con datos reales. Antes de producción hacen falta pruebas, controles adicionales de seguridad, verificación real de correo, recuperación de contraseña con tokens de un solo uso, revisión de privacidad, límites de archivos, registro de auditoría, copias de seguridad y despliegue seguro.

## Paneles por tipo de usuario
- `frontend/empresa.html`: perfil empresarial, logo, publicación y administración de vacantes, postulaciones y búsqueda de candidatos.
- `frontend/candidato.html`: datos personales, fotografía, CV, experiencia, formación, habilidades, búsqueda de vacantes y postulaciones.
- Al iniciar sesión, cada rol es enviado automáticamente a su panel; el administrador conserva `admin.html`.

Los candidatos solo aparecen en la búsqueda empresarial si seleccionan la opción de visibilidad para empresas registradas.
