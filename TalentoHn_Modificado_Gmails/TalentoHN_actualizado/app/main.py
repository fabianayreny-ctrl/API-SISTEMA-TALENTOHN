from pathlib import Path
from datetime import datetime, timedelta, timezone
import os, secrets, hashlib, shutil
import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.utils import simpleSplit, ImageReader
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from app.database import conectar, inicializar_db
from app.services.email_service import enviar_correo, plantilla_correo, plantilla_evento

load_dotenv()
BASE = Path(__file__).resolve().parent.parent
UPLOADS = BASE / "uploads"
UPLOADS.mkdir(exist_ok=True)
SECRET = os.getenv("SECRET_KEY")
if not SECRET or SECRET.startswith("CAMBIA_"):
    SECRET = "DESARROLLO-SOLO-CAMBIA-ESTA-CLAVE-ANTES-DE-PUBLICAR"
ALGORITHM = "HS256"
hash_password = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)

OPENAPI_TAGS = [
    {"name": "Autenticación", "description": "Registro, inicio de sesión e identidad de la cuenta."},
    {"name": "Candidatos", "description": "Perfil profesional, currículum, experiencia, formación, habilidades y documentos."},
    {"name": "Empresas", "description": "Perfil empresarial, consulta de candidatos y gestión de vacantes propias."},
    {"name": "Vacantes", "description": "Publicación, búsqueda, detalle y cierre de oportunidades laborales."},
    {"name": "Postulaciones", "description": "Envío de solicitudes, seguimiento, historial y cambios de estado."},
    {"name": "Notificaciones", "description": "Bandeja de notificaciones internas y confirmación de lectura."},
    {"name": "Catálogos", "description": "Datos de referencia utilizados por los formularios."},
    {"name": "Administración", "description": "Consultas y operaciones reservadas al rol administrador."},
    {"name": "Sistema", "description": "Estado general y diagnóstico básico de la API."}
]

app = FastAPI(
    title="TalentoHn | API de Bolsa de Empleo",
    version="2.0.0",
    description="API REST de TalentoHn. Incluye autenticación por roles, candidatos, empresas, vacantes, postulaciones, historial, notificaciones y administración.",
    openapi_tags=OPENAPI_TAGS,
    contact={"name": "Soporte TalentoHn"}
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
app.mount("/uploads", StaticFiles(directory=UPLOADS), name="uploads")

@app.on_event("startup")
def startup():
    inicializar_db()
    # Migración compatible con bases de datos creadas antes del registro de vistas de CV.
    with conn() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS vistas_cv (
                vista_id INTEGER PRIMARY KEY AUTOINCREMENT,
                candidato_id INTEGER NOT NULL REFERENCES candidatos(candidato_id) ON DELETE CASCADE,
                empresa_id INTEGER NOT NULL REFERENCES empresas(empresa_id) ON DELETE CASCADE,
                visto_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS idx_vistas_cv_candidato ON vistas_cv(candidato_id, visto_en)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_vistas_cv_empresa ON vistas_cv(empresa_id, candidato_id, visto_en)")

def conn():
    return conectar()

def crear_token(usuario):
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": str(usuario["usuario_id"]), "rol": usuario["rol"],
                       "iat": now, "exp": now + timedelta(hours=2)}, SECRET, algorithm=ALGORITHM)

def actual(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Inicia sesión para continuar.")
    try:
        data = jwt.decode(credentials.credentials, SECRET, algorithms=[ALGORITHM])
        with conn() as db:
            u = db.execute("SELECT * FROM usuarios WHERE usuario_id=? AND activo=1",
                           (int(data["sub"]),)).fetchone()
        if not u or u["rol"] != data.get("rol"):
            raise HTTPException(401, "Sesión inválida.")
        return dict(u)
    except jwt.PyJWTError:
        raise HTTPException(401, "Token inválido o vencido.")

def roles(*permitidos):
    def check(u=Depends(actual)):
        if u["rol"] not in permitidos:
            raise HTTPException(403, "No tienes permisos para esta acción.")
        return u
    return check

def candidato_id(usuario_id):
    with conn() as db:
        row = db.execute("SELECT candidato_id FROM candidatos WHERE usuario_id=?", (usuario_id,)).fetchone()
    if not row: raise HTTPException(404, "Completa primero tu perfil de candidato.")
    return row["candidato_id"]

def empresa_id(usuario_id):
    with conn() as db:
        row = db.execute("""SELECT e.empresa_id FROM empresas e
            JOIN empresa_usuario eu ON eu.empresa_id=e.empresa_id WHERE eu.usuario_id=?""",
            (usuario_id,)).fetchone()
    if not row: raise HTTPException(404, "Completa primero tu perfil de empresa.")
    return row["empresa_id"]

class Registro(BaseModel):
    correo: EmailStr
    password: str = Field(min_length=8, max_length=128)
    rol: str = Field(pattern="^(candidato|empresa)$")

class Login(BaseModel):
    correo: EmailStr
    password: str

class PerfilCandidato(BaseModel):
    nombres: str = Field(min_length=2, max_length=100)
    apellidos: str = Field(min_length=2, max_length=100)
    documento: str | None = None
    fecha_nacimiento: str | None = None
    telefono: str | None = None
    direccion: str | None = None
    resumen_profesional: str | None = None
    visibilidad_cv: str = "solo_postulaciones"

class PerfilEmpresa(BaseModel):
    nombre: str = Field(min_length=2, max_length=160)
    descripcion: str | None = None
    sector: str | None = None
    telefono: str | None = None
    sitio_web: str | None = None
    direccion: str | None = None

class Vacante(BaseModel):
    titulo: str = Field(min_length=3, max_length=160)
    descripcion: str = Field(min_length=10)
    requisitos: str | None = None
    ubicacion: str | None = None
    modalidad: str = "presencial"
    tipo_empleo: str = "tiempo_completo"
    salario_min: float | None = None
    salario_max: float | None = None
    fecha_cierre: str | None = None
    categoria_id: int | None = None

class Postular(BaseModel):
    carta_presentacion: str | None = None

class EstadoPostulacion(BaseModel):
    estado: str = Field(pattern="^(en_revision|preseleccionada|rechazada|contratada)$")
    comentario: str | None = None

class Experiencia(BaseModel):
    empresa: str
    cargo: str
    fecha_inicio: str
    fecha_fin: str | None = None
    descripcion: str | None = None

class Formacion(BaseModel):
    institucion: str
    titulo: str
    fecha_inicio: str
    fecha_fin: str | None = None
    estado: str = Field(pattern="^(en_curso|finalizada|incompleta)$")

class Habilidad(BaseModel):
    nombre: str = Field(min_length=2, max_length=80)
    nivel: str = "basico"

def registrar_notificacion(db, usuario_id, titulo, mensaje):
    db.execute(
        "INSERT INTO notificaciones(usuario_id,titulo,mensaje) VALUES(?,?,?)",
        (usuario_id, titulo, mensaje)
    )


def nombre_candidato(db, cid):
    row = db.execute(
        "SELECT nombres, apellidos FROM candidatos WHERE candidato_id=?", (cid,)
    ).fetchone()
    return f"{row['nombres']} {row['apellidos']}" if row else "Candidato"


def enviar_evento(destinatario, asunto, titulo, saludo, mensaje, detalles=None):
    if destinatario:
        return enviar_correo(
            destinatario,
            asunto,
            plantilla_evento(titulo, saludo, mensaje, detalles=detalles)
        )
    return {"enviado": False, "mensaje": "No se encontró correo destinatario."}


@app.get("/", tags=["Sistema"])
def inicio():
    return {"mensaje":"API de Bolsa de Empleo activa","documentacion":"/docs","sitio_web":"/"}

@app.post("/auth/registro", status_code=201, tags=["Autenticación"])
def registro(data: Registro):
    with conn() as db:
        if db.execute("SELECT 1 FROM usuarios WHERE correo=?", (data.correo,)).fetchone():
            raise HTTPException(409, "Ese correo ya está registrado.")
        cur = db.execute("INSERT INTO usuarios(correo,password_hash,rol) VALUES(?,?,?)",
                         (data.correo, hash_password.hash(data.password), data.rol))
        uid = cur.lastrowid
    enviar_correo(data.correo, "Bienvenida/o a Bolsa de Empleo",
                  plantilla_correo("¡Tu cuenta está creada!", "Ya puedes iniciar sesión y completar tu perfil."))
    return {"mensaje":"Cuenta creada correctamente. Completa tu perfil para comenzar.","usuario_id":uid}

@app.post("/auth/login", tags=["Autenticación"])
def login(data: Login):
    with conn() as db:
        u = db.execute("SELECT * FROM usuarios WHERE correo=? AND activo=1", (data.correo,)).fetchone()
    if not u or not hash_password.verify(data.password, u["password_hash"]):
        raise HTTPException(401, "Correo o contraseña incorrectos.")
    return {"access_token":crear_token(dict(u)), "token_type":"bearer",
            "usuario":{"usuario_id":u["usuario_id"],"correo":u["correo"],"rol":u["rol"]}}

@app.get("/auth/yo", tags=["Autenticación"])
def yo(u=Depends(actual)):
    return {"usuario_id":u["usuario_id"],"correo":u["correo"],"rol":u["rol"]}

@app.post("/candidatos/perfil", status_code=201, tags=["Candidatos"])
def crear_perfil_candidato(data: PerfilCandidato, u=Depends(roles("candidato"))):
    if data.visibilidad_cv not in ("solo_postulaciones","empresas_registradas"):
        raise HTTPException(422,"Visibilidad no válida.")
    with conn() as db:
        if db.execute("SELECT 1 FROM candidatos WHERE usuario_id=?", (u["usuario_id"],)).fetchone():
            raise HTTPException(409,"Ya existe un perfil.")
        cur=db.execute("""INSERT INTO candidatos(usuario_id,nombres,apellidos,documento,fecha_nacimiento,
        telefono,direccion,resumen_profesional,visibilidad_cv) VALUES(?,?,?,?,?,?,?,?,?)""",
        (u["usuario_id"],data.nombres,data.apellidos,data.documento,data.fecha_nacimiento,data.telefono,
         data.direccion,data.resumen_profesional,data.visibilidad_cv))
        db.execute("UPDATE candidatos SET perfil_completado=1 WHERE candidato_id=?", (cur.lastrowid,))
    return {"mensaje":"Perfil creado.","candidato_id":cur.lastrowid}

@app.get("/candidatos/mi-perfil", tags=["Candidatos"])
def mi_perfil(u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        row=db.execute("SELECT * FROM candidatos WHERE candidato_id=?",(cid,)).fetchone()
    return dict(row)

@app.put("/candidatos/mi-perfil", tags=["Candidatos"])
def actualizar_perfil(data: PerfilCandidato, u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        db.execute("""UPDATE candidatos SET nombres=?,apellidos=?,documento=?,fecha_nacimiento=?,
        telefono=?,direccion=?,resumen_profesional=?,visibilidad_cv=?,perfil_completado=1
        WHERE candidato_id=?""",(data.nombres,data.apellidos,data.documento,data.fecha_nacimiento,
        data.telefono,data.direccion,data.resumen_profesional,data.visibilidad_cv,cid))
    return {"mensaje":"Perfil actualizado."}

@app.post("/candidatos/foto", tags=["Candidatos"])
def subir_foto(file: UploadFile=File(...), u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    ext=Path(file.filename or "").suffix.lower()
    if ext not in (".png",".jpg",".jpeg",".webp"): raise HTTPException(400,"Usa una imagen PNG, JPG o WEBP.")
    dest=UPLOADS/f"candidato_{cid}_foto{ext}"
    with dest.open("wb") as out: shutil.copyfileobj(file.file,out)
    with conn() as db: db.execute("UPDATE candidatos SET foto_perfil=? WHERE candidato_id=?",(str(dest.relative_to(BASE)),cid))
    return {"mensaje":"Fotografía guardada."}

@app.post("/candidatos/experiencias", status_code=201, tags=["Candidatos"])
def agregar_experiencia(data: Experiencia, u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        cur=db.execute("""INSERT INTO experiencias_laborales(candidato_id,empresa,cargo,fecha_inicio,fecha_fin,descripcion)
        VALUES(?,?,?,?,?,?)""",(cid,data.empresa,data.cargo,data.fecha_inicio,data.fecha_fin,data.descripcion))
    return {"mensaje":"Experiencia agregada.","experiencia_id":cur.lastrowid}

@app.get("/candidatos/experiencias", tags=["Candidatos"])
def listar_experiencias(u=Depends(roles("candidato"))):
    with conn() as db: rows=db.execute("SELECT * FROM experiencias_laborales WHERE candidato_id=?",(candidato_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]

@app.post("/candidatos/formacion", status_code=201, tags=["Candidatos"])
def agregar_formacion(data: Formacion, u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        cur=db.execute("""INSERT INTO formacion_academica(candidato_id,institucion,titulo,fecha_inicio,fecha_fin,estado)
        VALUES(?,?,?,?,?,?)""",(cid,data.institucion,data.titulo,data.fecha_inicio,data.fecha_fin,data.estado))
    return {"mensaje":"Formación agregada.","formacion_id":cur.lastrowid}

@app.get("/candidatos/formacion", tags=["Candidatos"])
def listar_formacion(u=Depends(roles("candidato"))):
    with conn() as db: rows=db.execute("SELECT * FROM formacion_academica WHERE candidato_id=?",(candidato_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]

@app.post("/candidatos/habilidades", status_code=201, tags=["Candidatos"])
def agregar_habilidad(data: Habilidad, u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        db.execute("INSERT OR IGNORE INTO habilidades(nombre) VALUES(?)",(data.nombre.strip(),))
        hid=db.execute("SELECT habilidad_id FROM habilidades WHERE nombre=?",(data.nombre.strip(),)).fetchone()["habilidad_id"]
        db.execute("INSERT OR REPLACE INTO candidato_habilidad(candidato_id,habilidad_id,nivel) VALUES(?,?,?)",(cid,hid,data.nivel))
    return {"mensaje":"Habilidad agregada."}

@app.get("/candidatos/habilidades", tags=["Candidatos"])
def listar_habilidades(u=Depends(roles("candidato"))):
    with conn() as db:
        rows=db.execute("""SELECT h.habilidad_id,h.nombre,ch.nivel FROM habilidades h
        JOIN candidato_habilidad ch ON ch.habilidad_id=h.habilidad_id WHERE ch.candidato_id=?""",(candidato_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]

@app.post("/candidatos/documentos", status_code=201, tags=["Candidatos"])
def subir_documento(nombre: str=Form(...), file: UploadFile=File(...), u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    ext=Path(file.filename or "").suffix.lower()
    if ext not in (".pdf",".doc",".docx"): raise HTTPException(400,"Solo se permiten PDF, DOC o DOCX.")
    dest=UPLOADS/f"candidato_{cid}_{secrets.token_hex(5)}{ext}"
    with dest.open("wb") as out: shutil.copyfileobj(file.file,out)
    with conn() as db:
        cur=db.execute("INSERT INTO documentos_candidato(candidato_id,nombre,ruta_archivo,tipo) VALUES(?,?,?,?)",
                       (cid,nombre,str(dest.relative_to(BASE)),ext))
    return {"mensaje":"Documento subido.","documento_id":cur.lastrowid}

@app.get("/candidatos/documentos", tags=["Candidatos"])
def listar_documentos(u=Depends(roles("candidato"))):
    with conn() as db: rows=db.execute("SELECT documento_id,nombre,tipo,subido_en FROM documentos_candidato WHERE candidato_id=?",(candidato_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]


@app.get("/candidatos/mi-cv.pdf", tags=["Candidatos"])
def descargar_cv(u=Depends(roles("candidato"))):
    cid = candidato_id(u["usuario_id"])

    with conn() as db:
        c = db.execute("""
            SELECT c.*, u.correo
            FROM candidatos c
            JOIN usuarios u ON u.usuario_id = c.usuario_id
            WHERE c.candidato_id = ?
        """, (cid,)).fetchone()

        exp = db.execute("""
            SELECT * FROM experiencias_laborales
            WHERE candidato_id = ?
            ORDER BY fecha_inicio DESC
        """, (cid,)).fetchall()

        edu = db.execute("""
            SELECT * FROM formacion_academica
            WHERE candidato_id = ?
            ORDER BY fecha_inicio DESC
        """, (cid,)).fetchall()

        skills = db.execute("""
            SELECT h.nombre, ch.nivel
            FROM habilidades h
            JOIN candidato_habilidad ch
                ON h.habilidad_id = ch.habilidad_id
            WHERE ch.candidato_id = ?
        """, (cid,)).fetchall()

    if not c:
        raise HTTPException(404, "No se encontró el perfil del candidato.")

    path = UPLOADS / f"cv_candidato_{cid}.pdf"

    pdf = canvas.Canvas(str(path), pagesize=letter)
    pdf.setTitle("Currículum Vitae - TalentoHn")

    ANCHO, ALTO = letter

    CHOCOLATE = colors.HexColor("#38291F")
    CHOCOLATE_CLARO = colors.HexColor("#594332")
    MOSTAZA = colors.HexColor("#E5AD36")
    CREMA = colors.HexColor("#FFF8E8")
    BLANCO = colors.white
    TEXTO = colors.HexColor("#40352E")
    MUTED = colors.HexColor("#827568")
    LINEA = colors.HexColor("#EDE3D2")

    MARGEN = 42
    COLUMNA_X = 225
    ANCHO_CONTENIDO = ANCHO - COLUMNA_X - 42
    LIMITE_INFERIOR = 65

    nombre = f"{c['nombres']} {c['apellidos']}"

    def texto_envuelto(texto, x, y, ancho, fuente="Helvetica",
                       tamano=9, interlineado=13, color=TEXTO):

        if not texto:
            return y

        pdf.setFont(fuente, tamano)
        pdf.setFillColor(color)

        lineas = simpleSplit(
            str(texto),
            fuente,
            tamano,
            ancho
        )

        for linea in lineas:
            pdf.drawString(x, y, linea)
            y -= interlineado

        return y

    def encabezado_seccion(titulo, y):
        pdf.setFillColor(CHOCOLATE)
        pdf.setFont("Helvetica-Bold", 12)
        pdf.drawString(COLUMNA_X, y, titulo.upper())

        pdf.setStrokeColor(MOSTAZA)
        pdf.setLineWidth(2)
        pdf.line(
            COLUMNA_X,
            y - 7,
            COLUMNA_X + ANCHO_CONTENIDO,
            y - 7
        )

        return y - 25

    def nueva_pagina():
        pdf.setFillColor(CREMA)
        pdf.rect(0, 0, ANCHO, ALTO, fill=1, stroke=0)

        # Encabezado oscuro
        pdf.setFillColor(CHOCOLATE)
        pdf.rect(0, ALTO - 155, ANCHO, 155, fill=1, stroke=0)

        # Franja mostaza
        pdf.setFillColor(MOSTAZA)
        pdf.rect(0, ALTO - 160, ANCHO, 5, fill=1, stroke=0)

        # Nombre
        pdf.setFillColor(BLANCO)
        pdf.setFont("Helvetica-Bold", 21)

        nombre_lineas = simpleSplit(
            nombre,
            "Helvetica-Bold",
            21,
            350
        )

        y_nombre = ALTO - 68

        for linea in nombre_lineas[:2]:
            pdf.drawString(MARGEN, y_nombre, linea)
            y_nombre -= 27

        pdf.setFillColor(MOSTAZA)
        pdf.setFont("Helvetica-Bold", 9)
        pdf.drawString(
            MARGEN,
            y_nombre - 8,
            "CURRÍCULUM VITAE | TALENTOHN"
        )

        # Fotografía
        foto = c["foto_perfil"]

        if foto:
            try:
                ruta_foto = Path(str(foto))

                if not ruta_foto.is_absolute():
                    ruta_foto = BASE / ruta_foto

                if ruta_foto.exists():
                    imagen = ImageReader(str(ruta_foto))
                    ancho_img, alto_img = imagen.getSize()

                    cuadro = 88
                    escala = min(
                        cuadro / ancho_img,
                        cuadro / alto_img
                    )

                    ancho_final = ancho_img * escala
                    alto_final = alto_img * escala

                    x_img = 478 + (cuadro - ancho_final) / 2
                    y_img = ALTO - 132 + (cuadro - alto_final) / 2

                    pdf.setFillColor(BLANCO)
                    pdf.roundRect(
                        474,
                        ALTO - 137,
                        96,
                        96,
                        8,
                        fill=1,
                        stroke=0
                    )

                    pdf.drawImage(
                        imagen,
                        x_img,
                        y_img,
                        width=ancho_final,
                        height=alto_final,
                        preserveAspectRatio=True,
                        mask="auto"
                    )

            except Exception:
                pass

        # Columna lateral
        pdf.setFillColor(CHOCOLATE_CLARO)
        pdf.roundRect(
            35, 55, 165, ALTO - 235, 8,
            fill=1, stroke=0
        )

        x_lateral = 50
        ancho_lateral = 135
        y_lateral = ALTO - 195

        pdf.setFillColor(MOSTAZA)
        pdf.setFont("Helvetica-Bold", 10)
        pdf.drawString(x_lateral, y_lateral, "CONTACTO")

        y_lateral -= 23

        datos_contacto = [
            ("TELÉFONO", c["telefono"]),
            ("CORREO", c["correo"]),
            ("DIRECCIÓN", c["direccion"]),
            ("DOCUMENTO", c["documento"])
        ]

        for titulo, valor in datos_contacto:
            if valor:
                pdf.setFillColor(MOSTAZA)
                pdf.setFont("Helvetica-Bold", 7)
                pdf.drawString(x_lateral, y_lateral, titulo)
                y_lateral -= 12

                y_lateral = texto_envuelto(
                    valor,
                    x_lateral,
                    y_lateral,
                    ancho_lateral,
                    "Helvetica",
                    8,
                    11,
                    BLANCO
                )

                y_lateral -= 13

        # Pie de página
        pdf.setStrokeColor(LINEA)
        pdf.setLineWidth(0.5)
        pdf.line(35, 43, ANCHO - 35, 43)

        pdf.setFillColor(MUTED)
        pdf.setFont("Helvetica", 7)
        pdf.drawString(
            42,
            29,
            "TalentoHn | Perfil profesional"
        )

        pdf.drawRightString(
            ANCHO - 42,
            29,
            "Currículum Vitae"
        )

        return ALTO - 195

    # Primera página
    y = nueva_pagina()

    def comprobar_espacio(altura):
        nonlocal y

        if y - altura < LIMITE_INFERIOR:
            pdf.showPage()
            y = nueva_pagina()

    def agregar_seccion(titulo):
        nonlocal y

        comprobar_espacio(45)
        y = encabezado_seccion(titulo, y)

    def agregar_texto(texto, tamano=9, interlineado=13):
        nonlocal y

        if not texto:
            return

        lineas = simpleSplit(
            str(texto),
            "Helvetica",
            tamano,
            ANCHO_CONTENIDO
        )

        for linea in lineas:
            comprobar_espacio(interlineado + 3)

            pdf.setFillColor(TEXTO)
            pdf.setFont("Helvetica", tamano)
            pdf.drawString(COLUMNA_X, y, linea)

            y -= interlineado

    # PERFIL PROFESIONAL
    if c["resumen_profesional"]:
        agregar_seccion("Perfil profesional")

        agregar_texto(
            c["resumen_profesional"],
            9,
            14
        )

        y -= 20

    # EXPERIENCIA LABORAL
    if exp:
        agregar_seccion("Experiencia laboral")

        for item in exp:
            comprobar_espacio(65)

            pdf.setFillColor(CHOCOLATE)
            pdf.setFont("Helvetica-Bold", 10)

            pdf.drawString(
                COLUMNA_X,
                y,
                str(item["cargo"] or "Cargo")
            )

            y -= 16

            pdf.setFillColor(MUTED)
            pdf.setFont("Helvetica-Bold", 8)

            pdf.drawString(
                COLUMNA_X,
                y,
                str(item["empresa"] or "Empresa")
            )

            y -= 13

            periodo = (
                f"{item['fecha_inicio'] or ''} - "
                f"{item['fecha_fin'] or 'Actualidad'}"
            )

            pdf.setFont("Helvetica-Oblique", 8)
            pdf.drawString(COLUMNA_X, y, periodo)

            y -= 15

            if item["descripcion"]:
                agregar_texto(
                    item["descripcion"],
                    8,
                    12
                )

            y -= 17

    # FORMACIÓN ACADÉMICA
    if edu:
        agregar_seccion("Formación académica")

        for item in edu:
            comprobar_espacio(55)

            pdf.setFillColor(CHOCOLATE)
            pdf.setFont("Helvetica-Bold", 10)

            pdf.drawString(
                COLUMNA_X,
                y,
                str(item["titulo"] or "Estudios")
            )

            y -= 15

            pdf.setFillColor(MUTED)
            pdf.setFont("Helvetica", 9)

            pdf.drawString(
                COLUMNA_X,
                y,
                str(item["institucion"] or "Institución")
            )

            y -= 14

            periodo = (
                f"{item['fecha_inicio'] or ''} - "
                f"{item['fecha_fin'] or item['estado'] or ''}"
            )

            pdf.setFont("Helvetica-Oblique", 8)
            pdf.drawString(COLUMNA_X, y, periodo)

            y -= 23

    # HABILIDADES
    if skills:
        agregar_seccion("Habilidades")

        for item in skills:
            comprobar_espacio(25)

            pdf.setFillColor(CHOCOLATE)
            pdf.setFont("Helvetica-Bold", 9)

            pdf.drawString(
                COLUMNA_X,
                y,
                str(item["nombre"])
            )

            pdf.setFillColor(MUTED)
            pdf.setFont("Helvetica", 8)

            pdf.drawRightString(
                COLUMNA_X + ANCHO_CONTENIDO,
                y,
                str(item["nivel"] or "").capitalize()
            )

            y -= 19

    pdf.save()

    return FileResponse(
        path,
        media_type="application/pdf",
        filename="mi_cv.pdf"
    )


@app.post("/empresas/perfil", status_code=201, tags=["Empresas"])
def crear_perfil_empresa(data: PerfilEmpresa, u=Depends(roles("empresa"))):
    with conn() as db:
        if db.execute("SELECT 1 FROM empresa_usuario WHERE usuario_id=?",(u["usuario_id"],)).fetchone():
            raise HTTPException(409,"Ya existe un perfil empresarial.")
        cur=db.execute("INSERT INTO empresas(nombre,descripcion,sector,telefono,sitio_web,direccion) VALUES(?,?,?,?,?,?)",
                       (data.nombre,data.descripcion,data.sector,data.telefono,data.sitio_web,data.direccion))
        db.execute("INSERT INTO empresa_usuario(empresa_id,usuario_id) VALUES(?,?)",(cur.lastrowid,u["usuario_id"]))
    return {"mensaje":"Perfil empresarial creado.","empresa_id":cur.lastrowid}

@app.get("/empresas/mi-perfil", tags=["Empresas"])
def mi_empresa(u=Depends(roles("empresa"))):
    eid=empresa_id(u["usuario_id"])
    with conn() as db: row=db.execute("SELECT * FROM empresas WHERE empresa_id=?",(eid,)).fetchone()
    return dict(row)

@app.get("/empresas/publicas/{empresa_id}", tags=["Empresas"])
def perfil_publico_empresa(empresa_id: int):

    with conn() as db:

        empresa = db.execute("""
            SELECT
                empresa_id,
                nombre,
                descripcion,
                sector,
                telefono,
                sitio_web,
                direccion,
                logo,
                creado_en
            FROM empresas
            WHERE empresa_id = ?
        """, (empresa_id,)).fetchone()

        if not empresa:
            raise HTTPException(404, "Empresa no encontrada.")

        vacantes = db.execute("""
            SELECT
                vacante_id,
                titulo,
                descripcion,
                requisitos,
                ubicacion,
                modalidad,
                tipo_empleo,
                salario_min,
                salario_max,
                fecha_cierre,
                creado_en
            FROM vacantes
            WHERE empresa_id = ?
            AND estado = 'publicada'
            ORDER BY creado_en DESC
        """, (empresa_id,)).fetchall()

    return {
        "empresa": dict(empresa),
        "vacantes": [dict(v) for v in vacantes]
    }

@app.post("/empresas/logo", tags=["Empresas"])
def subir_logo_empresa(file: UploadFile=File(...), u=Depends(roles("empresa"))):
    eid=empresa_id(u["usuario_id"])
    ext=Path(file.filename or "").suffix.lower()
    if ext not in (".png",".jpg",".jpeg",".webp"):
        raise HTTPException(400,"Usa una imagen PNG, JPG o WEBP.")
    dest=UPLOADS/f"empresa_{eid}_logo{ext}"
    with dest.open("wb") as out: shutil.copyfileobj(file.file,out)
    ruta=str(dest.relative_to(BASE)).replace('\\','/')
    with conn() as db: db.execute("UPDATE empresas SET logo=? WHERE empresa_id=?",(ruta,eid))
    return {"mensaje":"Logo guardado.","logo":"/uploads/"+dest.name}

@app.get("/empresas/candidatos", tags=["Empresas"])
def buscar_candidatos(q: str | None=None, ubicacion: str | None=None, u=Depends(roles("empresa"))):
    sql="""SELECT c.candidato_id,c.nombres,c.apellidos,c.telefono,c.direccion,c.resumen_profesional,c.foto_perfil,
           (SELECT GROUP_CONCAT(DISTINCT el.cargo) FROM experiencias_laborales el WHERE el.candidato_id=c.candidato_id) AS experiencias,
           (SELECT GROUP_CONCAT(DISTINCT h.nombre) FROM candidato_habilidad ch JOIN habilidades h ON h.habilidad_id=ch.habilidad_id WHERE ch.candidato_id=c.candidato_id) AS habilidades
           FROM candidatos c WHERE c.perfil_completado=1 AND c.visibilidad_cv='empresas_registradas'"""
    params=[]
    if q:
        sql+=" AND (c.nombres LIKE ? OR c.apellidos LIKE ? OR c.resumen_profesional LIKE ? OR EXISTS(SELECT 1 FROM experiencias_laborales el WHERE el.candidato_id=c.candidato_id AND el.cargo LIKE ?) OR EXISTS(SELECT 1 FROM habilidades h JOIN candidato_habilidad ch ON ch.habilidad_id=h.habilidad_id WHERE ch.candidato_id=c.candidato_id AND h.nombre LIKE ?))"
        params += [f"%{q}%"]*5
    if ubicacion:
        sql+=" AND c.direccion LIKE ?"; params.append(f"%{ubicacion}%")
    sql+=" ORDER BY c.creado_en DESC"
    with conn() as db: rows=db.execute(sql,params).fetchall()
    return [dict(r) for r in rows]

@app.get("/empresas/candidatos/{cid}", tags=["Empresas"])
def detalle_candidato_empresa(cid:int,u=Depends(roles("empresa"))):
    eid = empresa_id(u["usuario_id"])
    with conn() as db:
        c=db.execute("""SELECT c.candidato_id,c.usuario_id,c.nombres,c.apellidos,c.telefono,c.direccion,
            c.foto_perfil,c.resumen_profesional,c.visibilidad_cv
            FROM candidatos c WHERE c.candidato_id=? AND c.perfil_completado=1""",(cid,)).fetchone()
        if not c:
            raise HTTPException(404,"Perfil no disponible.")
        # El candidato puede restringir su CV a empresas donde ya se postuló.
        tiene_postulacion = db.execute(
            """SELECT 1 FROM postulaciones p JOIN vacantes v ON v.vacante_id=p.vacante_id
            WHERE p.candidato_id=? AND v.empresa_id=? LIMIT 1""", (cid,eid)
        ).fetchone()
        if c["visibilidad_cv"] != "empresas_registradas" and not tiene_postulacion:
            raise HTTPException(403,"Este candidato solo permite consultas a empresas donde se ha postulado.")
        exp=db.execute("SELECT empresa,cargo,fecha_inicio,fecha_fin,descripcion FROM experiencias_laborales WHERE candidato_id=? ORDER BY fecha_inicio DESC",(cid,)).fetchall()
        edu=db.execute("SELECT institucion,titulo,fecha_inicio,fecha_fin,estado FROM formacion_academica WHERE candidato_id=? ORDER BY fecha_inicio DESC",(cid,)).fetchall()
        hab=db.execute("SELECT h.nombre,ch.nivel FROM habilidades h JOIN candidato_habilidad ch ON ch.habilidad_id=h.habilidad_id WHERE ch.candidato_id=?",(cid,)).fetchall()
        # Una consulta de la misma empresa al mismo CV genera como máximo un aviso cada 24 horas.
        reciente = db.execute(
            """SELECT vista_id FROM vistas_cv WHERE candidato_id=? AND empresa_id=?
            AND visto_en >= datetime('now','-1 day') LIMIT 1""", (cid,eid)
        ).fetchone()
        if not reciente:
            db.execute("INSERT INTO vistas_cv(candidato_id,empresa_id) VALUES(?,?)",(cid,eid))
            registrar_notificacion(
                db, c["usuario_id"], "Tu currículum fue consultado",
                f"La empresa {u['correo']} consultó tu perfil profesional en TalentoHn."
            )
            candidato_correo = db.execute(
                "SELECT correo FROM usuarios WHERE usuario_id=?", (c["usuario_id"],)
            ).fetchone()["correo"]
            empresa_nombre = db.execute(
                "SELECT nombre FROM empresas WHERE empresa_id=?", (eid,)
            ).fetchone()["nombre"]
        else:
            candidato_correo = None
            empresa_nombre = None
    if candidato_correo:
        enviar_evento(
            candidato_correo,
            "Una empresa consultó tu perfil | TalentoHn",
            "¡Tu perfil ha recibido una visita!",
            c["nombres"],
            f"{empresa_nombre} consultó tu currículum en TalentoHn. Mantén tu información actualizada para mostrar tu experiencia y habilidades.",
            {"Empresa": empresa_nombre, "Actividad": "Consulta de currículum"}
        )
    return {"perfil":dict(c),"experiencias":[dict(x) for x in exp],
            "formacion":[dict(x) for x in edu],"habilidades":[dict(x) for x in hab]}

@app.post("/vacantes", status_code=201, tags=["Vacantes"])
def crear_vacante(data: Vacante, u=Depends(roles("empresa","admin"))):
    eid=empresa_id(u["usuario_id"]) if u["rol"]=="empresa" else None
    if u["rol"]=="admin":
        raise HTTPException(400,"El administrador debe usar la gestión administrativa desde el panel.")
    if data.modalidad not in ("presencial","remoto","hibrido"): raise HTTPException(422,"Modalidad no válida.")
    if data.salario_min is not None and data.salario_max is not None and data.salario_min>data.salario_max:
        raise HTTPException(422,"El salario mínimo no puede superar el máximo.")
    with conn() as db:
        cur=db.execute("""INSERT INTO vacantes(empresa_id,categoria_id,titulo,descripcion,requisitos,ubicacion,
        modalidad,tipo_empleo,salario_min,salario_max,fecha_cierre,estado)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,'publicada')""",
        (eid,data.categoria_id,data.titulo,data.descripcion,data.requisitos,data.ubicacion,data.modalidad,
         data.tipo_empleo,data.salario_min,data.salario_max,data.fecha_cierre))
        vacante_id = cur.lastrowid
        empresa = db.execute(
            "SELECT e.nombre,u.correo FROM empresas e JOIN empresa_usuario eu ON eu.empresa_id=e.empresa_id "
            "JOIN usuarios u ON u.usuario_id=eu.usuario_id WHERE e.empresa_id=?", (eid,)
        ).fetchone()
    enviar_evento(
        empresa["correo"] if empresa else u["correo"],
        "Tu vacante ya está publicada | TalentoHn",
        "¡Tu vacante está publicada!",
        empresa["nombre"] if empresa else "equipo",
        "La oportunidad ya aparece en TalentoHn y puede recibir postulaciones.",
        {"Vacante": data.titulo, "Estado": "Publicada"}
    )
    return {"mensaje":"Vacante publicada y confirmación enviada.","vacante_id":vacante_id}


@app.get("/vacantes", tags=["Vacantes"])
def listar_vacantes(
    q: str | None = None,
    modalidad: str | None = None,
    categoria_id: int | None = None,
    ubicacion: str | None = None,
    tipo_empleo: str | None = None,
    salario_min: float | None = None,
    salario_max: float | None = None
):
    sql = """
    SELECT
        v.*,
        e.nombre AS empresa_nombre,
        e.logo AS empresa_logo,
        c.nombre AS categoria
    FROM vacantes v
    JOIN empresas e
        ON e.empresa_id = v.empresa_id
    LEFT JOIN categorias c
        ON c.categoria_id = v.categoria_id
    WHERE v.estado = 'publicada'
"""

    params = []

    if q:
        sql += """
            AND (
                v.titulo LIKE ?
                OR v.descripcion LIKE ?
                OR e.nombre LIKE ?
            )
        """
        params += [f"%{q}%"] * 3

    if modalidad:
        sql += " AND v.modalidad = ?"
        params.append(modalidad)

    if categoria_id:
        sql += " AND v.categoria_id = ?"
        params.append(categoria_id)

    if ubicacion:
        sql += " AND v.ubicacion LIKE ?"
        params.append(f"%{ubicacion}%")

    if tipo_empleo:
        sql += " AND v.tipo_empleo = ?"
        params.append(tipo_empleo)

    if salario_min is not None:
        sql += " AND (v.salario_max IS NULL OR v.salario_max >= ?)"
        params.append(salario_min)

    if salario_max is not None:
        sql += " AND (v.salario_min IS NULL OR v.salario_min <= ?)"
        params.append(salario_max)

    sql += " ORDER BY v.creado_en DESC"

    with conn() as db:
        rows = db.execute(sql, params).fetchall()

    return [dict(x) for x in rows]



@app.get("/vacantes/{vacante_id}", tags=["Vacantes"])
def detalle_vacante(vacante_id: int):
    with conn() as db:
        row = db.execute("""
            SELECT
                v.*,
                e.empresa_id,
                e.nombre AS empresa_nombre,
                e.logo AS empresa_logo,
                e.descripcion AS empresa_descripcion,
                e.sector AS empresa_sector,
                e.telefono AS empresa_telefono,
                e.sitio_web AS empresa_sitio_web,
                e.direccion AS empresa_direccion
            FROM vacantes v
            JOIN empresas e
                ON e.empresa_id = v.empresa_id
            WHERE v.vacante_id = ?
            AND v.estado = 'publicada'
        """, (vacante_id,)).fetchone()

    if not row:
        raise HTTPException(404, "Vacante no encontrada.")

    return dict(row)



@app.get("/empresas/mis-vacantes", tags=["Empresas"])
def mis_vacantes(u=Depends(roles("empresa"))):
    with conn() as db: rows=db.execute("SELECT * FROM vacantes WHERE empresa_id=? ORDER BY creado_en DESC",(empresa_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]

@app.delete("/vacantes/{vacante_id}", tags=["Vacantes"])
def cerrar_vacante(vacante_id: int,u=Depends(roles("empresa","admin"))):
    with conn() as db:
        row=db.execute("SELECT * FROM vacantes WHERE vacante_id=?",(vacante_id,)).fetchone()
        if not row: raise HTTPException(404,"Vacante no encontrada.")
        if u["rol"]=="empresa" and row["empresa_id"]!=empresa_id(u["usuario_id"]): raise HTTPException(403,"No puedes modificar esta vacante.")
        db.execute("UPDATE vacantes SET estado='cerrada' WHERE vacante_id=?",(vacante_id,))
    return {"mensaje":"Vacante cerrada."}

@app.post("/vacantes/{vacante_id}/postular", status_code=201, tags=["Postulaciones"])
def postular(vacante_id: int,data: Postular,u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        v=db.execute("""SELECT v.*,e.nombre AS empresa_nombre,eu.usuario_id AS empresa_usuario_id,
            eu.usuario_id AS cuenta_empresa,u2.correo AS correo_empresa
            FROM vacantes v JOIN empresas e ON e.empresa_id=v.empresa_id
            LEFT JOIN empresa_usuario eu ON eu.empresa_id=e.empresa_id
            LEFT JOIN usuarios u2 ON u2.usuario_id=eu.usuario_id
            WHERE v.vacante_id=? AND v.estado='publicada'""",(vacante_id,)).fetchone()
        if not v:
            raise HTTPException(404,"La vacante no está disponible.")
        try:
            cur=db.execute(
                "INSERT INTO postulaciones(vacante_id,candidato_id,carta_presentacion) VALUES(?,?,?)",
                (vacante_id,cid,data.carta_presentacion)
            )
        except Exception:
            raise HTTPException(409,"Ya te postulaste a esta vacante.")
        postulacion_id=cur.lastrowid
        db.execute(
            "INSERT INTO historial_postulacion(postulacion_id,estado_nuevo,comentario) VALUES(?,'recibida','Postulación enviada')",
            (postulacion_id,)
        )
        if v["empresa_usuario_id"]:
            registrar_notificacion(
                db,v["empresa_usuario_id"],"Nueva postulación",
                f"Una persona se postuló a tu vacante: {v['titulo']}."
            )
        candidato = db.execute("SELECT nombres,apellidos FROM candidatos WHERE candidato_id=?",(cid,)).fetchone()
    enviar_evento(
        u["correo"],"Confirmación de postulación | TalentoHn",
        "¡Tu postulación fue recibida!",
        candidato["nombres"],
        "Tu solicitud se registró correctamente. Puedes consultar los cambios de estado desde la sección Mis postulaciones.",
        {"Vacante":v["titulo"],"Empresa":v["empresa_nombre"],"Estado":"Recibida"}
    )
    if v["correo_empresa"]:
        enviar_evento(
            v["correo_empresa"],"Nueva persona postulante | TalentoHn",
            "¡Tienes una nueva persona postulante!",
            v["empresa_nombre"],
            f"{candidato['nombres']} {candidato['apellidos']} se postuló a una de tus vacantes. Entra a tu panel para revisar su perfil y gestionar la solicitud.",
            {"Vacante":v["titulo"],"Estado":"Nueva postulación"}
        )
    return {"mensaje":"Postulación enviada correctamente.","postulacion_id":postulacion_id}


@app.get("/candidatos/mis-postulaciones", tags=["Postulaciones"])
def mis_postulaciones(u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        rows=db.execute("""SELECT p.*,v.titulo,e.nombre AS empresa,e.logo AS empresa_logo,
            v.ubicacion,v.modalidad,v.tipo_empleo
            FROM postulaciones p JOIN vacantes v ON v.vacante_id=p.vacante_id
            JOIN empresas e ON e.empresa_id=v.empresa_id
            WHERE p.candidato_id=? ORDER BY p.fecha_postulacion DESC""",(cid,)).fetchall()
        resultado=[]
        for row in rows:
            item=dict(row)
            hist=db.execute("""SELECT estado_anterior,estado_nuevo,comentario,cambiado_en
                FROM historial_postulacion WHERE postulacion_id=? ORDER BY cambiado_en DESC,historial_id DESC""",
                (row["postulacion_id"],)).fetchall()
            item["historial"]=[dict(h) for h in hist]
            resultado.append(item)
    return resultado


@app.get("/candidatos/estadisticas-postulaciones", tags=["Postulaciones"])
def estadisticas_postulaciones(u=Depends(roles("candidato"))):
    cid=candidato_id(u["usuario_id"])
    with conn() as db:
        total=db.execute("SELECT COUNT(*) FROM postulaciones WHERE candidato_id=?",(cid,)).fetchone()[0]
        proceso=db.execute(
            "SELECT COUNT(*) FROM postulaciones WHERE candidato_id=? AND estado IN ('recibida','en_revision')",(cid,)
        ).fetchone()[0]
        finalistas=db.execute(
            "SELECT COUNT(*) FROM postulaciones WHERE candidato_id=? AND estado='preseleccionada'",(cid,)
        ).fetchone()[0]
        vistas=db.execute("SELECT COUNT(*) FROM vistas_cv WHERE candidato_id=?",(cid,)).fetchone()[0]
    return {"postulado":total,"cv_visto":vistas,"en_proceso":proceso,"finalista":finalistas}


@app.get("/empresas/postulaciones", tags=["Postulaciones"])
def postulaciones_empresa(u=Depends(roles("empresa"))):
    with conn() as db:
        rows=db.execute("""SELECT p.*,v.titulo,c.nombres,c.apellidos,c.telefono,c.resumen_profesional
        FROM postulaciones p JOIN vacantes v ON v.vacante_id=p.vacante_id
        JOIN candidatos c ON c.candidato_id=p.candidato_id WHERE v.empresa_id=?
        ORDER BY p.fecha_postulacion DESC""",(empresa_id(u["usuario_id"]),)).fetchall()
    return [dict(x) for x in rows]

@app.put("/empresas/postulaciones/{postulacion_id}/estado", tags=["Postulaciones"])
def cambiar_estado(postulacion_id:int,data:EstadoPostulacion,u=Depends(roles("empresa"))):
    estados_validos={"en_revision","preseleccionada","rechazada","contratada"}
    if data.estado not in estados_validos:
        raise HTTPException(422,"Estado no válido.")
    with conn() as db:
        row=db.execute("""SELECT p.*,v.empresa_id,v.titulo,c.usuario_id,
            c.nombres,c.apellidos,usuarios.correo
            FROM postulaciones p JOIN vacantes v ON v.vacante_id=p.vacante_id
            JOIN candidatos c ON c.candidato_id=p.candidato_id
            JOIN usuarios ON usuarios.usuario_id=c.usuario_id
            WHERE p.postulacion_id=?""",(postulacion_id,)).fetchone()
        if not row:
            raise HTTPException(404,"Postulación no encontrada.")
        if row["empresa_id"]!=empresa_id(u["usuario_id"]):
            raise HTTPException(403,"No puedes gestionar esta postulación.")
        old=row["estado"]
        if old == data.estado:
            return {"mensaje":"La postulación ya se encuentra en ese estado.","estado":old}
        if old in ("contratada","rechazada"):
            raise HTTPException(409,"Esta postulación ya fue finalizada y no admite más cambios.")
        db.execute("UPDATE postulaciones SET estado=? WHERE postulacion_id=?",(data.estado,postulacion_id))
        db.execute(
            "INSERT INTO historial_postulacion(postulacion_id,estado_anterior,estado_nuevo,comentario) VALUES(?,?,?,?)",
            (postulacion_id,old,data.estado,data.comentario)
        )
        textos={
            "en_revision":"La empresa comenzó a revisar tu postulación.",
            "preseleccionada":"¡Tu perfil fue preseleccionado! La empresa desea continuar evaluando tu candidatura.",
            "rechazada":"La empresa ha cerrado tu proceso para esta vacante. Gracias por utilizar TalentoHn.",
            "contratada":"¡Felicidades! La empresa marcó tu postulación como contratada."
        }
        registrar_notificacion(
            db,row["usuario_id"],"Actualización de postulación",
            f"Tu postulación para {row['titulo']} cambió a: {data.estado.replace('_',' ')}."
        )
        correo=row["correo"]
        nombre=f"{row['nombres']} {row['apellidos']}"
        titulo_vacante=row["titulo"]
    enviar_evento(
        correo,"Actualización de tu postulación | TalentoHn",
        "Hay una actualización sobre tu postulación",
        nombre,textos[data.estado],
        {"Vacante":titulo_vacante,"Estado":data.estado.replace("_"," ").title(),
         "Comentario":data.comentario or "Sin comentario adicional"}
    )
    return {"mensaje":"Estado actualizado y candidato notificado.","estado":data.estado}


@app.get("/categorias", tags=["Catálogos"])
def categorias():
    with conn() as db: rows=db.execute("SELECT * FROM categorias ORDER BY nombre").fetchall()
    return [dict(x) for x in rows]

@app.get("/notificaciones", tags=["Notificaciones"])
def notificaciones(u=Depends(actual)):
    with conn() as db: rows=db.execute("SELECT * FROM notificaciones WHERE usuario_id=? ORDER BY creado_en DESC",(u["usuario_id"],)).fetchall()
    return [dict(x) for x in rows]

@app.put("/notificaciones/{nid}/leida", tags=["Notificaciones"])
def marcar_leida(nid:int,u=Depends(actual)):
    with conn() as db:
        cur=db.execute("UPDATE notificaciones SET leida=1 WHERE notificacion_id=? AND usuario_id=?",(nid,u["usuario_id"]))
        if cur.rowcount==0: raise HTTPException(404,"Notificación no encontrada.")
    return {"mensaje":"Notificación marcada como leída."}

@app.get("/admin/resumen", tags=["Administración"])
def admin_resumen(u=Depends(roles("admin"))):
    with conn() as db:
        return {table:db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                for table in ["usuarios","candidatos","empresas","vacantes","postulaciones"]}

@app.get("/admin/usuarios", tags=["Administración"])
def admin_usuarios(u=Depends(roles("admin"))):
    with conn() as db:
        rows=db.execute("SELECT usuario_id,correo,rol,activo,correo_verificado,creado_en FROM usuarios ORDER BY creado_en DESC").fetchall()
    return [dict(x) for x in rows]

@app.get("/admin/empresas", tags=["Administración"])
def admin_empresas(u=Depends(roles("admin"))):
    with conn() as db:
        rows=db.execute("""SELECT e.empresa_id,e.nombre,e.sector,e.telefono,e.direccion,e.creado_en,
            u.usuario_id,u.correo,u.activo,
            (SELECT COUNT(*) FROM vacantes v WHERE v.empresa_id=e.empresa_id) AS total_vacantes
            FROM empresas e LEFT JOIN empresa_usuario eu ON eu.empresa_id=e.empresa_id
            LEFT JOIN usuarios u ON u.usuario_id=eu.usuario_id ORDER BY e.creado_en DESC""").fetchall()
    return [dict(x) for x in rows]

@app.get("/admin/candidatos", tags=["Administración"])
def admin_candidatos(u=Depends(roles("admin"))):
    with conn() as db:
        rows=db.execute("""SELECT c.candidato_id,c.nombres,c.apellidos,c.telefono,c.perfil_completado,
            c.creado_en,u.usuario_id,u.correo,u.activo,
            (SELECT COUNT(*) FROM postulaciones p WHERE p.candidato_id=c.candidato_id) AS total_postulaciones
            FROM candidatos c JOIN usuarios u ON u.usuario_id=c.usuario_id ORDER BY c.creado_en DESC""").fetchall()
    return [dict(x) for x in rows]

@app.get("/admin/vacantes", tags=["Administración"])
def admin_vacantes(u=Depends(roles("admin"))):
    with conn() as db:
        rows=db.execute("""SELECT v.*,e.nombre AS empresa_nombre,
            (SELECT COUNT(*) FROM postulaciones p WHERE p.vacante_id=v.vacante_id) AS total_postulaciones
            FROM vacantes v JOIN empresas e ON e.empresa_id=v.empresa_id ORDER BY v.creado_en DESC""").fetchall()
    return [dict(x) for x in rows]

@app.delete("/admin/usuarios/{usuario_id}", tags=["Administración"])
def admin_eliminar_usuario(usuario_id:int,u=Depends(roles("admin"))):
    if usuario_id == u["usuario_id"]:
        raise HTTPException(400,"No puedes eliminar tu propia cuenta de administrador.")
    with conn() as db:
        row=db.execute("SELECT usuario_id,rol FROM usuarios WHERE usuario_id=?",(usuario_id,)).fetchone()
        if not row: raise HTTPException(404,"Usuario no encontrado.")
        if row["rol"] == "admin": raise HTTPException(403,"No se permite eliminar otra cuenta administradora desde este panel.")
        if row["rol"] == "empresa":
            db.execute("DELETE FROM empresas WHERE empresa_id IN (SELECT empresa_id FROM empresa_usuario WHERE usuario_id=?)",(usuario_id,))
        db.execute("DELETE FROM usuarios WHERE usuario_id=?",(usuario_id,))
    return {"mensaje":"Cuenta eliminada correctamente."}

@app.delete("/admin/empresas/{empresa_id}", tags=["Administración"])
def admin_eliminar_empresa(empresa_id:int,u=Depends(roles("admin"))):
    with conn() as db:
        row=db.execute("SELECT empresa_id FROM empresas WHERE empresa_id=?",(empresa_id,)).fetchone()
        if not row: raise HTTPException(404,"Empresa no encontrada.")
        # Eliminar también la cuenta asociada y sus vacantes/postulaciones.
        db.execute("DELETE FROM usuarios WHERE usuario_id IN (SELECT usuario_id FROM empresa_usuario WHERE empresa_id=?)",(empresa_id,))
        db.execute("DELETE FROM empresas WHERE empresa_id=?",(empresa_id,))
    return {"mensaje":"Empresa, vacantes y postulaciones asociadas eliminadas."}

@app.put("/admin/usuarios/{usuario_id}/estado", tags=["Administración"])
def admin_cambiar_estado_usuario(usuario_id:int,activo:bool,u=Depends(roles("admin"))):
    if usuario_id == u["usuario_id"]:
        raise HTTPException(400,"No puedes desactivar tu propia cuenta.")
    with conn() as db:
        cur=db.execute("UPDATE usuarios SET activo=? WHERE usuario_id=? AND rol!='admin'",(1 if activo else 0,usuario_id))
        if cur.rowcount == 0: raise HTTPException(404,"Usuario no encontrado o no modificable.")
    return {"mensaje":"Estado de usuario actualizado."}
