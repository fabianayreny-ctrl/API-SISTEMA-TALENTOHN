# Mejoras incorporadas en TalentoHn

1. Documentación OpenAPI organizada por módulos y roles en `/docs`.
2. Registro de vistas de currículum por empresa, con deduplicación de avisos por 24 horas.
3. Correo al candidato cuando una empresa consulta su perfil.
4. Correo al candidato al enviar una postulación y al cambiar el estado.
5. Aviso interno y correo a la empresa al recibir una nueva postulación.
6. Confirmación por correo al publicar una vacante.
7. Historial de estados con comentario y fecha.
8. Resumen de postulaciones del candidato: postulado, CV visto, en proceso y finalista.
9. Reglas de transición para evitar cambios repetidos y proteger estados finales.
10. Plantillas HTML adaptables con contenido dinámico y escape de valores.

## Configuración
La API usa FastAPI + SQLite y Brevo para correo transaccional. Configura `.env` a partir de `.env.example`; nunca subas credenciales reales a repositorios públicos.

## Arranque
```powershell
python -m uvicorn app.main:app --reload
```
Swagger UI: `http://127.0.0.1:8000/docs`.
