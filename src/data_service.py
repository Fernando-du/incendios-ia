import csv
import math
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

BASE_DIR = Path(__file__).resolve().parents[1]
ESTACIONES_CSV = BASE_DIR / "models" / "estaciones_valparaiso_riesgo.csv"
CONAF_CSV = BASE_DIR / "models" / "conaf_valparaiso_historico.csv"
DATABASE_URL = os.getenv("DATABASE_URL")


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

        # Cargar automáticamente las 17 estaciones de Valparaíso si la tabla está vacía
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

        # Cargar automáticamente el historial de 90 días de CONAF Valparaíso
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


@asynccontextmanager
async def lifespan(app: FastAPI):
    inicializar_base_datos()
    yield


app = FastAPI(
    title="Microservicio de Datos - Región de Valparaíso",
    description="Provee estaciones meteorológicas reales e historial de incendios CONAF.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://127.0.0.1"],
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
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