import json
import os
from pathlib import Path

import joblib
import pandas as pd
import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator
from pydantic import BaseModel, Field


BASE_DIR = Path(__file__).resolve().parents[1]
MODEL_PATH = BASE_DIR / "models" / "modelo_riesgo_valparaiso.joblib"
META_PATH = BASE_DIR / "models" / "metadatos_modelo_valparaiso.json"
DATABASE_URL = os.getenv("DATABASE_URL")

app = FastAPI(
    title="API de Riesgo de Incendios Forestales - Valparaíso",
    description="Servicio de inferencia IA (SVC Lineal C=5.0) entrenado con datos reales EMAS / CONAF.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://127.0.0.1"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# Exponer métricas reales (/metrics): RPS y histogramas de latencia (P50, P95, P99)
Instrumentator(
    should_group_status_codes=False,
    excluded_handlers=["/metrics", "/health"],
).instrument(app).expose(app, endpoint="/metrics")

model = None
metadatos = {}


class DatosRiesgo(BaseModel):
    zona: str = Field(
        min_length=1,
        max_length=150,
        description="Nombre de la estación o coordenadas evaluadas en Valparaíso",
    )
    temperatura: float = Field(ge=-20, le=55, description="Temperatura media (°C)")
    humedad: float = Field(ge=0, le=100, description="Humedad relativa (%)")
    viento: float = Field(ge=0, le=100, description="Velocidad del viento (m/s)")


@app.on_event("startup")
def cargar_modelo():
    global model, metadatos

    if not MODEL_PATH.exists():
        raise RuntimeError(
            f"No se encontró el modelo: {MODEL_PATH}. "
            "Ejecuta primero el notebook entrenamiento_modelo.ipynb."
        )

    model = joblib.load(MODEL_PATH)

    if META_PATH.exists():
        with open(META_PATH, "r", encoding="utf-8") as f:
            metadatos = json.load(f)


@app.get("/health")
def health():
    return {
        "estado": "ok",
        "modelo_cargado": model is not None,
        "region": metadatos.get("region", "Valparaíso"),
    }


@app.post("/api/v1/riesgo")
def predecir_riesgo(datos: DatosRiesgo):
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="El modelo no está disponible.",
        )

    entrada = pd.DataFrame([{
        "TEMP_MED": datos.temperatura,
        "HUMEDAD_REL": datos.humedad,
        "VEL_VIENTO": datos.viento,
    }])

    try:
        riesgo = str(model.predict(entrada)[0])
        probabilidades = model.predict_proba(entrada)[0]
        clases = model.classes_

        probs_dict = {
            str(clase): round(float(probabilidad), 4)
            for clase, probabilidad in zip(clases, probabilidades)
        }

        nombre_modelo = "SVC Lineal C=5.0 (EMAS / CONAF Valparaíso)"

        if DATABASE_URL:
            try:
                with psycopg.connect(DATABASE_URL, connect_timeout=5) as conn:
                    conn.execute(
                        """
                        INSERT INTO predicciones (zona, riesgo, probabilidades, modelo)
                        VALUES (%s, %s, %s::jsonb, %s)
                        """,
                        (
                            datos.zona,
                            riesgo,
                            json.dumps(probs_dict),
                            nombre_modelo,
                        ),
                    )
            except psycopg.Error:
                pass

        return {
            "zona": datos.zona,
            "riesgo": riesgo,
            "probabilidades": probs_dict,
            "factores_considerados": {
                "TEMP_MED": datos.temperatura,
                "HUMEDAD_REL": datos.humedad,
                "VEL_VIENTO": datos.viento,
            },
            "modelo": nombre_modelo,
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"No se pudo generar la predicción: {error}",
        ) from error