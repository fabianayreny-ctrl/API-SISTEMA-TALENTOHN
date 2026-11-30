# Flujo general del sistema TalentoHn

## 1. Visitante
Consulta información pública, categorías y vacantes publicadas. Para postularse o administrar información debe iniciar sesión.

## 2. Candidato
Se registra, inicia sesión y completa su perfil. Puede administrar fotografía, experiencia, formación, habilidades y documentos, generar su CV PDF, configurar la visibilidad, buscar vacantes y postularse. Desde Mis postulaciones consulta estado, historial y estadísticas. Recibe notificaciones/correos al postularse, cuando una empresa consulta su CV y cuando cambia el estado de su solicitud.

## 3. Empresa
Se registra y completa su perfil empresarial. Publica vacantes, consulta solicitudes de sus propias vacantes y busca candidatos respetando la visibilidad seleccionada. Al abrir un CV se registra la vista; el candidato recibe un aviso con límite de repetición de 24 horas por empresa y perfil. La empresa cambia estados y puede agregar un comentario para la persona postulante.

## 4. Administrador
Puede consultar indicadores, usuarios, empresas, candidatos y vacantes, eliminar cuentas/empresas y activar o desactivar cuentas. Las rutas administrativas requieren rol `admin`.

## 5. Base de datos
`usuarios` identifica cuentas y roles. `candidatos` y `empresas` amplían la información de cada tipo de usuario. `vacantes` pertenece a una empresa. `postulaciones` relaciona candidato y vacante. `historial_postulacion` conserva cambios. `notificaciones` almacena avisos internos. `vistas_cv` registra consultas de currículum.

## 6. Seguridad y privacidad
Las contraseñas se almacenan con Argon2 y las sesiones usan JWT. Los endpoints privados verifican rol y propiedad de los registros. La visibilidad del CV se comprueba antes de entregar el detalle. Los documentos se almacenan en `uploads/`; las credenciales de Brevo deben permanecer en `.env`.
