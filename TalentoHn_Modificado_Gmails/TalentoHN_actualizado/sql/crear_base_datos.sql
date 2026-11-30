PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
 usuario_id INTEGER PRIMARY KEY AUTOINCREMENT,
 correo TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 rol TEXT NOT NULL CHECK(rol IN ('admin','candidato','empresa')),
 activo INTEGER NOT NULL DEFAULT 1,
 correo_verificado INTEGER NOT NULL DEFAULT 0,
 creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS empresas (
 empresa_id INTEGER PRIMARY KEY AUTOINCREMENT,
 nombre TEXT NOT NULL,
 descripcion TEXT,
 sector TEXT,
 telefono TEXT,
 sitio_web TEXT,
 direccion TEXT,
 logo TEXT,
 creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS empresa_usuario (
 empresa_usuario_id INTEGER PRIMARY KEY AUTOINCREMENT,
 empresa_id INTEGER NOT NULL REFERENCES empresas(empresa_id) ON DELETE CASCADE,
 usuario_id INTEGER NOT NULL UNIQUE REFERENCES usuarios(usuario_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS candidatos (
 candidato_id INTEGER PRIMARY KEY AUTOINCREMENT,
 usuario_id INTEGER NOT NULL UNIQUE REFERENCES usuarios(usuario_id) ON DELETE CASCADE,
 nombres TEXT NOT NULL,
 apellidos TEXT NOT NULL,
 documento TEXT,
 fecha_nacimiento TEXT,
 telefono TEXT,
 direccion TEXT,
 foto_perfil TEXT,
 resumen_profesional TEXT,
 visibilidad_cv TEXT NOT NULL DEFAULT 'solo_postulaciones'
   CHECK(visibilidad_cv IN ('solo_postulaciones','empresas_registradas')),
 perfil_completado INTEGER NOT NULL DEFAULT 0,
 creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categorias (
 categoria_id INTEGER PRIMARY KEY AUTOINCREMENT,
 nombre TEXT NOT NULL UNIQUE,
 descripcion TEXT
);
CREATE TABLE IF NOT EXISTS vacantes (
 vacante_id INTEGER PRIMARY KEY AUTOINCREMENT,
 empresa_id INTEGER NOT NULL REFERENCES empresas(empresa_id) ON DELETE CASCADE,
 categoria_id INTEGER REFERENCES categorias(categoria_id) ON DELETE SET NULL,
 titulo TEXT NOT NULL,
 descripcion TEXT NOT NULL,
 requisitos TEXT,
 ubicacion TEXT,
 modalidad TEXT DEFAULT 'presencial' CHECK(modalidad IN ('presencial','remoto','hibrido')),
 tipo_empleo TEXT DEFAULT 'tiempo_completo',
 salario_min REAL,
 salario_max REAL,
 fecha_cierre TEXT,
 estado TEXT NOT NULL DEFAULT 'publicada' CHECK(estado IN ('borrador','publicada','cerrada')),
 creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS postulaciones (
 postulacion_id INTEGER PRIMARY KEY AUTOINCREMENT,
 vacante_id INTEGER NOT NULL REFERENCES vacantes(vacante_id) ON DELETE CASCADE,
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 carta_presentacion TEXT,
 estado TEXT NOT NULL DEFAULT 'recibida'
   CHECK(estado IN ('recibida','en_revision','preseleccionada','rechazada','contratada')),
 fecha_postulacion TEXT DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(vacante_id,candidato_id)
);

CREATE TABLE IF NOT EXISTS habilidades (
 habilidad_id INTEGER PRIMARY KEY AUTOINCREMENT,
 nombre TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS candidato_habilidad (
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 habilidad_id INTEGER NOT NULL REFERENCES habilidades(habilidad_id) ON DELETE CASCADE,
 nivel TEXT DEFAULT 'basico',
 PRIMARY KEY(candidato_id,habilidad_id)
);
CREATE TABLE IF NOT EXISTS vacante_habilidad (
 vacante_id INTEGER NOT NULL REFERENCES vacantes(vacante_id) ON DELETE CASCADE,
 habilidad_id INTEGER NOT NULL REFERENCES habilidades(habilidad_id) ON DELETE CASCADE,
 PRIMARY KEY(vacante_id,habilidad_id)
);

CREATE TABLE IF NOT EXISTS experiencias_laborales (
 experiencia_id INTEGER PRIMARY KEY AUTOINCREMENT,
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 empresa TEXT NOT NULL,
 cargo TEXT NOT NULL,
 fecha_inicio TEXT NOT NULL,
 fecha_fin TEXT,
 descripcion TEXT
);
CREATE TABLE IF NOT EXISTS formacion_academica (
 formacion_id INTEGER PRIMARY KEY AUTOINCREMENT,
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 institucion TEXT NOT NULL,
 titulo TEXT NOT NULL,
 fecha_inicio TEXT NOT NULL,
 fecha_fin TEXT,
 estado TEXT NOT NULL CHECK(estado IN ('en_curso','finalizada','incompleta'))
);
CREATE TABLE IF NOT EXISTS documentos_candidato (
 documento_id INTEGER PRIMARY KEY AUTOINCREMENT,
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 nombre TEXT NOT NULL,
 ruta_archivo TEXT NOT NULL,
 tipo TEXT,
 subido_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS historial_postulacion (
 historial_id INTEGER PRIMARY KEY AUTOINCREMENT,
 postulacion_id INTEGER NOT NULL REFERENCES postulaciones(postulacion_id) ON DELETE CASCADE,
 estado_anterior TEXT,
 estado_nuevo TEXT NOT NULL,
 comentario TEXT,
 cambiado_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notificaciones (
 notificacion_id INTEGER PRIMARY KEY AUTOINCREMENT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(usuario_id) ON DELETE CASCADE,
 titulo TEXT NOT NULL,
 mensaje TEXT NOT NULL,
 leida INTEGER NOT NULL DEFAULT 0,
 creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tokens_seguridad (
 token_id INTEGER PRIMARY KEY AUTOINCREMENT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(usuario_id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL,
 tipo TEXT NOT NULL,
 expira_en TEXT NOT NULL,
 usado INTEGER NOT NULL DEFAULT 0,
 creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vistas_cv (
 vista_id INTEGER PRIMARY KEY AUTOINCREMENT,
 candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
 empresa_id INTEGER NOT NULL REFERENCES empresas(empresa_id) ON DELETE CASCADE,
 visto_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_vistas_cv_candidato ON vistas_cv(candidato_id, visto_en);
CREATE INDEX IF NOT EXISTS idx_vistas_cv_empresa ON vistas_cv(empresa_id, candidato_id, visto_en);

INSERT OR IGNORE INTO categorias(nombre,descripcion) VALUES
 ('Tecnología','Desarrollo, soporte, sistemas y tecnología'),
 ('Administración','Administración y gestión'),
 ('Atención al cliente','Servicio y atención al cliente'),
 ('Ventas','Ventas y comercio'),
 ('Diseño','Diseño gráfico y creatividad'),
 ('Contabilidad','Finanzas y contabilidad');
