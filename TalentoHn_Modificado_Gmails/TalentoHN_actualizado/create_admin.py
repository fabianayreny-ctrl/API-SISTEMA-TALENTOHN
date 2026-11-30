"""Crea o convierte una cuenta local en administrador de TalentoHn."""
from getpass import getpass
from app.database import conectar, inicializar_db
from pwdlib import PasswordHash
from email_validator import validate_email, EmailNotValidError

hash_password = PasswordHash.recommended()
inicializar_db()

correo = input("Correo del administrador: ").strip().lower()
try:
    correo = validate_email(correo, check_deliverability=False).normalized
except EmailNotValidError as exc:
    raise SystemExit(f"Correo no válido: {exc}")

clave = getpass("Contraseña (mínimo 12 caracteres): ")
confirmacion = getpass("Confirma la contraseña: ")
if len(clave) < 12:
    raise SystemExit("La contraseña debe tener al menos 12 caracteres.")
if clave != confirmacion:
    raise SystemExit("Las contraseñas no coinciden.")

with conectar() as db:
    existente = db.execute("SELECT usuario_id FROM usuarios WHERE correo=?", (correo,)).fetchone()
    if existente:
        db.execute("UPDATE usuarios SET password_hash=?, rol='admin', activo=1, correo_verificado=1 WHERE usuario_id=?",
                   (hash_password.hash(clave), existente["usuario_id"]))
        print("La cuenta existente ahora tiene rol de administrador.")
    else:
        db.execute("INSERT INTO usuarios(correo,password_hash,rol,activo,correo_verificado) VALUES(?,?,'admin',1,1)",
                   (correo, hash_password.hash(clave)))
        print("Cuenta administradora creada correctamente.")
print("Inicia sesión desde la página principal con ese correo y contraseña.")
