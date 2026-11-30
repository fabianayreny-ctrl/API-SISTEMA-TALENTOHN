import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "bolsa_empleo.db"
SCHEMA_PATH = BASE_DIR / "sql" / "crear_base_datos.sql"

def conectar():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db

def inicializar_db():
    with conectar() as db:
        db.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
