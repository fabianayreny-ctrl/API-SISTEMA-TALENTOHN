# Documentación técnica de TalentoHn

La documentación interactiva de los endpoints se encuentra en **`/docs`** (Swagger UI) y **`/redoc`**. La API no agrega pantallas administrativas nuevas en el frontend por esta documentación; Swagger sirve para explorar y probar las rutas según el rol y el token requerido.

## Módulos documentados

1. Autenticación: registro, login e identidad.
2. Candidatos: perfil, fotografía, experiencia, formación, habilidades, documentos y CV PDF.
3. Empresas: perfil, logo, candidatos visibles y consulta del currículum.
4. Vacantes: publicación, búsqueda, detalle, vacantes propias y cierre.
5. Postulaciones: aplicar, revisar solicitudes, cambiar estado, historial y estadísticas.
6. Notificaciones: bandeja y marcado de lectura.
7. Catálogos: categorías.
8. Administración: resumen, usuarios, empresas, candidatos, vacantes y estado de cuentas.
9. Sistema: estado de la API.

## Documentos

- [Mapa de módulos y endpoints](MODULOS_API.md)
- [Flujo de postulaciones y estados](FLUJO_POSTULACIONES.md)
- [Eventos y correos automáticos](NOTIFICACIONES_Y_CORREOS.md)
- [Flujo general del sistema](FLUJO_DEL_SISTEMA.md)
- [Mejoras incorporadas](MEJORAS_TALENTOHN.md)
- [Plantillas de correo](PLANTILLAS_CORREO.md)

## Inicio local

```powershell
python -m uvicorn app.main:app --reload
```

Abrir `http://127.0.0.1:8000/docs`.
