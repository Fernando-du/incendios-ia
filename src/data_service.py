import csv
import json
import math
import os
import re
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt
import jwt
import pika
import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parents[1]
ESTACIONES_CSV = BASE_DIR / "models" / "estaciones_valparaiso_riesgo.csv"
CONAF_CSV = BASE_DIR / "models" / "conaf_valparaiso_historico.csv"
DATABASE_URL = os.getenv("DATABASE_URL")
JWT_SECRET = os.getenv("JWT_SECRET", "clave_desarrollo_local_valparaiso")
JWT_ALGORITHM = "HS256"
RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://admin:adminpassword@rabbitmq:5672/")
QUEUE_NAME = "eventos_riesgo_incendios"


def validar_rango(nombre: str, valor: float) -> None:
    rangos = {
        "temperatura": (-20, 55),
        "humedad": (0, 100),
        "viento": (0, 100),
    }

    if not math.isfinite(valor):
        raise ValueError(f"{nombre}: el valor debe ser finito.")

    minimo, maximo = rangos[nombre]
    if not minimo <= valor <= maximo:
        raise ValueError(f"{nombre}: valor fuera de rango ({minimo} a {maximo}).")


def inicializar_base_datos():
    if not DATABASE_URL:
        raise RuntimeError("Falta DATABASE_URL en las variables de entorno.")

    with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS estaciones_valparaiso (
                ema_ia_id INTEGER PRIMARY KEY,
                zona TEXT NOT NULL,
                latitud DOUBLE PRECISION NOT NULL,
                longitud DOUBLE PRECISION NOT NULL,
                temperatura DOUBLE PRECISION NOT NULL,
                humedad DOUBLE PRECISION NOT NULL,
                viento DOUBLE PRECISION NOT NULL,
                indice_peligro DOUBLE PRECISION NOT NULL,
                riesgo_real TEXT NOT NULL,
                fecha_observacion TEXT NOT NULL
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS conaf_valparaiso (
                fecha DATE PRIMARY KEY,
                nro_inc_act INTEGER NOT NULL,
                nro_inc_ant INTEGER NOT NULL,
                nro_inc_prom_quint DOUBLE PRECISION NOT NULL,
                inc_nuevos_dia INTEGER NOT NULL,
                sup_afec_act DOUBLE PRECISION NOT NULL,
                sup_nueva_dia DOUBLE PRECISION NOT NULL
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS predicciones (
                id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                zona TEXT NOT NULL,
                riesgo TEXT NOT NULL CHECK (riesgo IN ('BAJO', 'MEDIO', 'ALTO')),
                probabilidades JSONB NOT NULL,
                modelo TEXT NOT NULL,
                fecha_prediccion TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS usuarios (
                id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                nombre TEXT NOT NULL,
                correo TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        total_est = conn.execute("SELECT COUNT(*) FROM estaciones_valparaiso").fetchone()[0]
        if total_est == 0 and ESTACIONES_CSV.exists():
            with open(ESTACIONES_CSV, "r", encoding="utf-8-sig") as f:
                lector = csv.DictReader(f)
                filas_est = [
                    (
                        int(row["ema_ia_id"]),
                        row["ema_c_nombre"].strip(),
                        float(row["ema_f_latitudwgs84"]),
                        float(row["ema_f_longitudwgs84"]),
                        float(row["TEMP_MED"]),
                        float(row["HUMEDAD_REL"]),
                        float(row["VEL_VIENTO"]),
                        float(row["indice_peligro"]),
                        row["riesgo"].strip(),
                        row["rtd_dt_marcatiempo"].strip(),
                    )
                    for row in lector
                ]
            with conn.cursor() as cur:
                cur.executemany(
                    """
                    INSERT INTO estaciones_valparaiso (
                        ema_ia_id, zona, latitud, longitud,
                        temperatura, humedad, viento,
                        indice_peligro, riesgo_real, fecha_observacion
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (ema_ia_id) DO NOTHING
                    """,
                    filas_est,
                )

        total_conaf = conn.execute("SELECT COUNT(*) FROM conaf_valparaiso").fetchone()[0]
        if total_conaf == 0 and CONAF_CSV.exists():
            with open(CONAF_CSV, "r", encoding="utf-8-sig") as f:
                lector = csv.DictReader(f)
                filas_conaf = [
                    (
                        row["fecha"].strip(),
                        int(float(row["nro_inc_act"])),
                        int(float(row["nro_inc_ant"])),
                        float(row["nro_inc_prom_quint"]),
                        int(float(row["inc_nuevos_dia"])),
                        float(row["sup_afec_act"]),
                        float(row["sup_nueva_dia"]),
                    )
                    for row in lector
                ]
            with conn.cursor() as cur:
                cur.executemany(
                    """
                    INSERT INTO conaf_valparaiso (
                        fecha, nro_inc_act, nro_inc_ant, nro_inc_prom_quint,
                        inc_nuevos_dia, sup_afec_act, sup_nueva_dia
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (fecha) DO NOTHING
                    """,
                    filas_conaf,
                )


def _procesar_mensaje_riesgo(ch, method, properties, body):
    try:
        evento = json.loads(body.decode("utf-8"))
        if DATABASE_URL:
            with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
                conn.execute(
                    """
                    INSERT INTO predicciones (zona, riesgo, probabilidades, modelo)
                    VALUES (%s, %s, %s::jsonb, %s)
                    """,
                    (
                        evento["zona"],
                        evento["riesgo"],
                        json.dumps(evento["probabilidades"]),
                        evento["modelo"],
                    ),
                )
        print(f"[RabbitMQ Consumer] Predicción persistida desde cola: zona={evento.get('zona')} riesgo={evento.get('riesgo')}")
        ch.basic_ack(delivery_tag=method.delivery_tag)
    except Exception as exc:
        print(f"[RabbitMQ Consumer] Error procesando mensaje: {exc}")
        ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)


def _consumidor_rabbitmq():
    while True:
        try:
            params = pika.URLParameters(RABBITMQ_URL)
            connection = pika.BlockingConnection(params)
            channel = connection.channel()
            channel.queue_declare(queue=QUEUE_NAME, durable=True)
            channel.basic_qos(prefetch_count=1)
            channel.basic_consume(
                queue=QUEUE_NAME,
                on_message_callback=_procesar_mensaje_riesgo,
            )
            print(f"[RabbitMQ Consumer] Escuchando cola '{QUEUE_NAME}'...")
            channel.start_consuming()
        except Exception as exc:
            print(f"[RabbitMQ Consumer] Reconectando en 5s ({exc})...")
            time.sleep(5)


@asynccontextmanager
async def lifespan(app: FastAPI):
    inicializar_base_datos()
    hilo_consumidor = threading.Thread(target=_consumidor_rabbitmq, daemon=True)
    hilo_consumidor.start()
    yield


app = FastAPI(
    title="Microservicio de Datos - Región de Valparaíso",
    description="Provee estaciones meteorológicas reales e historial de incendios CONAF.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://localhost:8081", "http://127.0.0.1"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

Instrumentator(
    should_group_status_codes=False,
    excluded_handlers=["/metrics", "/health"],
).instrument(app).expose(app, endpoint="/metrics")


@app.get("/health")
def health():
    return {"estado": "ok", "servicio": "datos-valparaiso"}


@app.get("/api/v1/observaciones/ultimas")
def obtener_estaciones_valparaiso():
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL no configurada.")

    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
            filas = conn.execute(
                """
                SELECT
                    ema_ia_id, zona, latitud, longitud,
                    temperatura, humedad, viento,
                    indice_peligro, riesgo_real, fecha_observacion
                FROM estaciones_valparaiso
                ORDER BY zona ASC
                """
            ).fetchall()

        return [
            {
                "id": f[0],
                "zona": f[1],
                "latitud": f[2],
                "longitud": f[3],
                "temperatura": f[4],
                "humedad": f[5],
                "viento": f[6],
                "indice_peligro": f[7],
                "riesgo_real": f[8],
                "fecha_observacion": f[9],
            }
            for f in filas
        ]
    except psycopg.Error as error:
        raise HTTPException(
            status_code=503,
            detail="Error al consultar estaciones de Valparaíso en PostgreSQL.",
        ) from error


@app.get("/api/v1/conaf/historico")
def obtener_historico_conaf():
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL no configurada.")

    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
            filas = conn.execute(
                """
                SELECT
                    fecha, nro_inc_act, nro_inc_ant, nro_inc_prom_quint,
                    inc_nuevos_dia, sup_afec_act, sup_nueva_dia
                FROM conaf_valparaiso
                ORDER BY fecha ASC
                """
            ).fetchall()

        return [
            {
                "fecha": f[0].isoformat(),
                "nro_inc_act": f[1],
                "nro_inc_ant": f[2],
                "nro_inc_prom_quint": f[3],
                "inc_nuevos_dia": f[4],
                "sup_afec_act": f[5],
                "sup_nueva_dia": f[6],
            }
            for f in filas
        ]
    except psycopg.Error as error:
        raise HTTPException(
            status_code=503,
            detail="Error al consultar historial CONAF en PostgreSQL.",
        ) from error


class RegistroRequest(BaseModel):
    nombre: str
    correo: str
    password: str


class LoginRequest(BaseModel):
    correo: str
    password: str


def crear_token_jwt(usuario_id: int, nombre: str, correo: str) -> str:
    payload = {
        "sub": str(usuario_id),
        "nombre": nombre,
        "correo": correo,
        "exp": datetime.now(timezone.utc) + timedelta(hours=24),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


@app.post("/api/v1/auth/registro", status_code=201)
def registrar_usuario(datos: RegistroRequest):
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL no configurada.")

    nombre = datos.nombre.strip()
    correo = datos.correo.strip().lower()
    password = datos.password

    if len(nombre) < 2 or len(nombre) > 40:
        raise HTTPException(
            status_code=400,
            detail="El nombre debe tener entre 2 y 40 caracteres.",
        )
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", correo):
        raise HTTPException(status_code=400, detail="Ingresa un correo electrónico válido.")
    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="La contraseña debe tener al menos 8 caracteres.",
        )

    password_hash = bcrypt.hashpw(
        password.encode("utf-8"), bcrypt.gensalt()
    ).decode("utf-8")

    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
            fila = conn.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash)
                VALUES (%s, %s, %s)
                RETURNING id, nombre, correo
                """,
                (nombre, correo, password_hash),
            ).fetchone()
    except psycopg.errors.UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="No se pudo completar el registro. Verifica tus datos.",
        )
    except psycopg.Error as error:
        raise HTTPException(
            status_code=503,
            detail="Error al registrar el usuario en la base de datos.",
        ) from error

    token = crear_token_jwt(fila[0], fila[1], fila[2])
    return {
        "mensaje": "Usuario registrado correctamente.",
        "token": token,
        "usuario": {"id": fila[0], "nombre": fila[1], "correo": fila[2]},
    }


@app.post("/api/v1/auth/login")
def iniciar_sesion(datos: LoginRequest):
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL no configurada.")

    correo = datos.correo.strip().lower()
    password = datos.password
    error_generico = "Credenciales incorrectas. Verifica tu correo o contraseña."

    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
            fila = conn.execute(
                """
                SELECT id, nombre, correo, password_hash
                FROM usuarios
                WHERE correo = %s
                """,
                (correo,),
            ).fetchone()
    except psycopg.Error as error:
        raise HTTPException(
            status_code=503,
            detail="Error al verificar credenciales.",
        ) from error

    if not fila:
        raise HTTPException(status_code=401, detail=error_generico)

    password_valido = bcrypt.checkpw(
        password.encode("utf-8"),
        fila[3].encode("utf-8"),
    )

    if not password_valido:
        raise HTTPException(status_code=401, detail=error_generico)

    token = crear_token_jwt(fila[0], fila[1], fila[2])
    return {
        "mensaje": "Inicio de sesión exitoso.",
        "token": token,
        "usuario": {"id": fila[0], "nombre": fila[1], "correo": fila[2]},
    }