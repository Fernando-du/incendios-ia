import React, { useState, useEffect } from "react";
import {
  LOCALIDADES_VALPARAISO,
  buscarEstacionMasCercana,
} from "./MapaInteractivo";

export default function DashboardPredictor({
  estaciones,
  seleccionActual,
  onSeleccionEstacion,
}) {
  const [datos, setDatos] = useState({
    viento: 1.62,
    humedad: 54.02,
    temperatura: 15.78,
  });

  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  // Actualizar variables meteorológicas cada vez que cambia la ciudad/pueblo en el mapa o el menú
  useEffect(() => {
    if (!seleccionActual) return;
    setResultado(null);
    setError(null);

    if (
      seleccionActual.viento !== undefined &&
      seleccionActual.humedad !== undefined &&
      seleccionActual.temperatura !== undefined
    ) {
      setDatos({
        viento: Number(seleccionActual.viento),
        humedad: Number(seleccionActual.humedad),
        temperatura: Number(seleccionActual.temperatura),
      });
    }
  }, [
    seleccionActual?.localidad,
    seleccionActual?.estacionCercana,
    seleccionActual?.viento,
    seleccionActual?.humedad,
    seleccionActual?.temperatura,
  ]);

  const manejarCambioSelect = (e) => {
    const nombreLocalidad = e.target.value;
    if (!nombreLocalidad) {
      onSeleccionEstacion(null);
      return;
    }

    const loc = LOCALIDADES_VALPARAISO.find(
      (item) => item.nombre === nombreLocalidad
    );
    if (!loc) return;

    const resultadoEstacion = buscarEstacionMasCercana(
      loc.lat,
      loc.lng,
      estaciones
    );

    if (resultadoEstacion) {
      onSeleccionEstacion({
        tipo: "localidad",
        localidad: loc.nombre,
        estacionCercana: resultadoEstacion.estacion.zona,
        distanciaKm: resultadoEstacion.distanciaKm,
        temperatura: resultadoEstacion.estacion.temperatura,
        humedad: resultadoEstacion.estacion.humedad,
        viento: resultadoEstacion.estacion.viento,
        pinLatitud: loc.lat,
        pinLongitud: loc.lng,
      });
    } else {
      onSeleccionEstacion({
        tipo: "localidad",
        localidad: loc.nombre,
        estacionCercana: "Valores manuales / respaldo",
        distanciaKm: 0,
        temperatura: 15.78,
        humedad: 54.02,
        viento: 1.62,
        pinLatitud: loc.lat,
        pinLongitud: loc.lng,
      });
    }
  };

  const manejarCambioInput = (e) => {
    setDatos({
      ...datos,
      [e.target.name]: parseFloat(e.target.value) || 0,
    });
  };

  const zonaFinal = seleccionActual ? seleccionActual.localidad : "";

  const evaluarRiesgo = async () => {
    if (!zonaFinal) {
      setError(
        "Selecciona una ciudad/pueblo de Valparaíso o haz clic en el mapa."
      );
      return;
    }

    setCargando(true);
    setError(null);
    setResultado(null);

    try {
      const respuesta = await fetch("/api/v1/riesgo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zona: `${zonaFinal} (Est. ${seleccionActual.estacionCercana})`,
          temperatura: datos.temperatura,
          humedad: datos.humedad,
          viento: datos.viento,
        }),
      });

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(data.detail || "Error al conectar con la API de Riesgo");
      }

      setResultado(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      style={{
        padding: "clamp(14px, 3vw, 22px)",
        border: "1px solid #d1d5db",
        borderRadius: "8px",
        backgroundColor: "#f9fafb",
        textAlign: "left",
        boxSizing: "border-box",
        width: "100%",
      }}
    >
      <h3
        style={{
          marginTop: 0,
          marginBottom: "14px",
          color: "#111827",
          textAlign: "center",
          fontSize: "clamp(1.05rem, 2.5vw, 1.2rem)",
        }}
      >
        Calculadora Meteorológica de Peligro
      </h3>

      <div style={{ marginBottom: "16px", textAlign: "center" }}>
        <label
          style={{
            display: "block",
            fontWeight: "600",
            marginBottom: "6px",
            fontSize: "0.92rem",
          }}
        >
          Seleccionar Ciudad o Pueblo (Región de Valparaíso):
        </label>
        <select
          value={seleccionActual ? seleccionActual.localidad : ""}
          onChange={manejarCambioSelect}
          style={{
            width: "100%",
            padding: "10px",
            borderRadius: "6px",
            border: "1px solid #cbd5e1",
            backgroundColor: "white",
            fontSize: "0.95rem",
            boxSizing: "border-box",
          }}
        >
          <option value="">
            -- Selecciona una ciudad o pueblo ({LOCALIDADES_VALPARAISO.length}{" "}
            disponibles) --
          </option>
          {[...LOCALIDADES_VALPARAISO]
            .sort((a, b) => a.nombre.localeCompare(b.nombre))
            .map((loc) => (
              <option key={loc.nombre} value={loc.nombre}>
                {loc.nombre}
              </option>
            ))}
        </select>
      </div>

      <div
        style={{
          fontSize: "0.95rem",
          marginBottom: "16px",
          textAlign: "center",
          wordBreak: "break-word",
        }}
      >
        <p style={{ margin: "0 0 4px 0" }}>
          <strong>Zona a Evaluar:</strong>{" "}
          {zonaFinal || "Ninguna (selecciona localidad o haz clic en el mapa)"}
        </p>
        {seleccionActual && (
          <small style={{ color: "#4b5563" }}>
            Datos meteorológicos de estación cercana:{" "}
            <strong>{seleccionActual.estacionCercana}</strong> (
            {seleccionActual.distanciaKm.toFixed(1)} km)
          </small>
        )}
      </div>

      {/* Inputs en grilla responsive */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "12px",
          marginBottom: "20px",
          width: "100%",
        }}
      >
        <div>
          <label style={labelInputStyle}>Velocidad del viento (m/s)</label>
          <input
            type="number"
            step="0.01"
            name="viento"
            value={datos.viento}
            onChange={manejarCambioInput}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelInputStyle}>Humedad relativa (%)</label>
          <input
            type="number"
            step="0.01"
            name="humedad"
            value={datos.humedad}
            onChange={manejarCambioInput}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelInputStyle}>Temperatura media (°C)</label>
          <input
            type="number"
            step="0.01"
            name="temperatura"
            value={datos.temperatura}
            onChange={manejarCambioInput}
            style={inputStyle}
          />
        </div>
      </div>

      <button
        onClick={evaluarRiesgo}
        disabled={cargando}
        style={{
          padding: "11px 20px",
          backgroundColor: "#1d4ed8",
          color: "white",
          border: "none",
          borderRadius: "6px",
          cursor: cargando ? "not-allowed" : "pointer",
          width: "100%",
          fontWeight: "600",
          fontSize: "1rem",
        }}
      >
        {cargando ? "Evaluando..." : "Calcular Riesgo"}
      </button>

      {error && (
        <p
          style={{
            color: "#dc2626",
            marginTop: "14px",
            fontWeight: "500",
            fontSize: "0.9rem",
            textAlign: "center",
          }}
        >
          {error}
        </p>
      )}

      {resultado && (
        <div
          style={{
            marginTop: "20px",
            padding: "16px",
            backgroundColor: "white",
            borderRadius: "6px",
            border: "1px solid #e5e7eb",
            borderLeft: `6px solid ${
              resultado.riesgo === "ALTO"
                ? "#dc2626"
                : resultado.riesgo === "MEDIO"
                ? "#f59e0b"
                : "#16a34a"
            }`,
            textAlign: "center",
          }}
        >
          <h4 style={{ margin: "0 0 10px 0", fontSize: "1.15rem" }}>
            Nivel de Riesgo: {resultado.riesgo}
          </h4>
          <p style={{ margin: "5px 0", fontSize: "0.95rem" }}>
            <strong>Probabilidades estimadas:</strong>
          </p>
          <ul
            style={{
              margin: "6px 0 14px 0",
              padding: 0,
              listStyle: "none",
              display: "flex",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: "14px",
              fontSize: "0.92rem",
            }}
          >
            <li>
              <strong>BAJO:</strong>{" "}
              {((resultado.probabilidades.BAJO || 0) * 100).toFixed(1)}%
            </li>
            <li>
              <strong>MEDIO:</strong>{" "}
              {((resultado.probabilidades.MEDIO || 0) * 100).toFixed(1)}%
            </li>
            <li>
              <strong>ALTO:</strong>{" "}
              {((resultado.probabilidades.ALTO || 0) * 100).toFixed(1)}%
            </li>
          </ul>
          <small style={{ color: "#6b7280" }}>Modelo: {resultado.modelo}</small>
        </div>
      )}
    </div>
  );
}

const labelInputStyle = {
  display: "block",
  fontSize: "0.84rem",
  fontWeight: "600",
  marginBottom: "4px",
  color: "#374151",
};

const inputStyle = {
  width: "100%",
  padding: "9px 10px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  boxSizing: "border-box",
  fontSize: "0.95rem",
  backgroundColor: "#ffffff",
};