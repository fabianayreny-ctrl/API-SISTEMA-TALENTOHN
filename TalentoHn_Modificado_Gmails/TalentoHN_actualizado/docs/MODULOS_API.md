# Mapa de módulos de la API

Base local: `http://127.0.0.1:8000`

Los endpoints aparecen agrupados en Swagger UI (`/docs`) por las etiquetas indicadas. Las rutas protegidas requieren `Authorization: Bearer <token>`.

## Autenticación
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| POST | `/auth/registro` | Público | Crear cuenta candidato/empresa |
| POST | `/auth/login` | Público | Iniciar sesión y obtener JWT |
| GET | `/auth/yo` | Usuario autenticado | Consultar identidad y rol |

## Candidatos
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| POST | `/candidatos/perfil` | Candidato | Crear perfil |
| GET | `/candidatos/mi-perfil` | Candidato | Consultar perfil propio |
| PUT | `/candidatos/mi-perfil` | Candidato | Actualizar perfil |
| POST | `/candidatos/foto` | Candidato | Subir fotografía |
| POST / GET | `/candidatos/experiencias` | Candidato | Crear/listar experiencia |
| POST / GET | `/candidatos/formacion` | Candidato | Crear/listar formación |
| POST / GET | `/candidatos/habilidades` | Candidato | Agregar/listar habilidades |
| POST / GET | `/candidatos/documentos` | Candidato | Subir/listar documentos |
| GET | `/candidatos/mi-cv.pdf` | Candidato | Generar y descargar CV PDF |

## Empresas
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| POST | `/empresas/perfil` | Empresa | Crear perfil empresarial |
| GET | `/empresas/mi-perfil` | Empresa | Consultar perfil propio |
| PUT | `/empresas/mi-perfil` | Empresa | Actualizar perfil propio |
| GET | `/empresas/publicas/{empresa_id}` | Público | Consultar ficha pública y vacantes |
| POST | `/empresas/logo` | Empresa | Subir logo |
| GET | `/empresas/candidatos` | Empresa | Buscar perfiles con visibilidad permitida |
| GET | `/empresas/candidatos/{cid}` | Empresa | Consultar CV; registra vista y puede avisar al candidato |
| GET | `/empresas/mis-vacantes` | Empresa | Listar vacantes propias |

## Vacantes
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| POST | `/vacantes` | Empresa | Publicar vacante |
| GET | `/vacantes` | Público | Buscar vacantes con filtros |
| GET | `/vacantes/{vacante_id}` | Público | Ver detalle de vacante publicada |
| DELETE | `/vacantes/{vacante_id}` | Empresa propietaria/admin | Cerrar vacante |

## Postulaciones
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| POST | `/vacantes/{vacante_id}/postular` | Candidato | Crear postulación, registrar historial y notificar |
| GET | `/candidatos/mis-postulaciones` | Candidato | Ver solicitudes e historial de cambios |
| GET | `/candidatos/estadisticas-postulaciones` | Candidato | Contadores de postulaciones, vistas, proceso y finalistas |
| GET | `/empresas/postulaciones` | Empresa | Ver postulaciones a vacantes propias |
| PUT | `/empresas/postulaciones/{postulacion_id}/estado` | Empresa propietaria | Cambiar estado y notificar al candidato |

## Notificaciones
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| GET | `/notificaciones` | Usuario autenticado | Consultar notificaciones propias |
| PUT | `/notificaciones/{nid}/leida` | Propietario de la notificación | Marcar como leída |

## Catálogos
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| GET | `/categorias` | Público | Listar categorías |

## Administración
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| GET | `/admin/resumen` | Admin | Indicadores generales |
| GET | `/admin/usuarios` | Admin | Listar cuentas |
| GET | `/admin/empresas` | Admin | Listar empresas |
| GET | `/admin/candidatos` | Admin | Listar candidatos |
| GET | `/admin/vacantes` | Admin | Listar vacantes |
| DELETE | `/admin/usuarios/{usuario_id}` | Admin | Eliminar cuenta no administrativa |
| DELETE | `/admin/empresas/{empresa_id}` | Admin | Eliminar empresa |
| PUT | `/admin/usuarios/{usuario_id}/estado` | Admin | Activar/desactivar cuenta |

## Sistema
| Método | Ruta | Acceso | Función |
|---|---|---|---|
| GET | `/` | Público | Estado y enlaces básicos de la API |
| GET | `/docs` | Público | Swagger UI |
| GET | `/redoc` | Público | ReDoc |
