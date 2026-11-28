import React, { useState, useEffect } from "react";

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

  // Actualizar automáticamente los 3 valores tanto al elegir estación como al fijar pin
  useEffect(() => {
    if (!seleccionActual) return;
    setResultado(null);
    setError(null);

    if (
      seleccionActual.tipo === "estacion" ||
      seleccionActual.tipo === "pin"
    ) {
      setDatos({
        viento: seleccionActual.viento,
        humedad: seleccionActual.humedad,
        temperatura: seleccionActual.temperatura,
      });
    }
  }, [seleccionActual]);

  const manejarCambioSelect = (e) => {
    const nombreZona = e.target.value;
    if (!nombreZona) {
      onSeleccionEstacion(null);
      return;
    }
    const encontrada = estaciones.find((item) => item.zona === nombreZona);
    if (encontrada) {
      onSeleccionEstacion({
        tipo: "estacion",
        ...encontrada,
      });
    }
  };

  const manejarCambioInput = (e) => {
    setDatos({
      ...datos,
      [e.target.name]: parseFloat(e.target.value) || 0,
    });
  };

  const zonaFinal = seleccionActual ? seleccionActual.zona : "";

  const evaluarRiesgo = async () => {
    if (!zonaFinal) {
      setError(
        "Selecciona una estación de Valparaíso o haz clic en el mapa."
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
          zona: zonaFinal,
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
        padding: "20px",
        border: "1px solid #d1d5db",
        borderRadius: "8px",
        backgroundColor: "#f9fafb",
        textAlign: "left",
      }}
    >
      <h3
        style={{
          marginTop: 0,
          marginBottom: "14px",
          color: "#111827",
          textAlign: "center",
          fontSize: "1.2rem",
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
          Cargar Estación Meteorológica (Región de Valparaíso):
        </label>
        <select
          value={seleccionActual ? seleccionActual.zona : ""}
          onChange={manejarCambioSelect}
          style={{
            width: "100%",
            padding: "9px",
            borderRadius: "6px",
            border: "1px solid #cbd5e1",
            backgroundColor: "white",
            fontSize: "0.95rem",
          }}
        >
          <option value="">
            {estaciones.length > 0
              ? "-- Selecciona una estación oficial (17 disponibles) --"
              : "-- Cargando estaciones de Valparaíso... --"}
          </option>
          {estaciones.map((est) => (
            <option key={est.id} value={est.zona}>
              {est.zona} ({est.temperatura}°C | {est.humedad}% HR | {est.viento}{" "}
              m/s)
            </option>
          ))}
        </select>
      </div>

      <p
        style={{
          fontSize: "0.95rem",
          marginBottom: "16px",
          textAlign: "center",
        }}
      >
        <strong>Zona a Evaluar:</strong>{" "}
        {zonaFinal
          ? seleccionActual.tipo === "pin"
            ? `${zonaFinal} (más cercana a ${seleccionActual.distanciaKm.toFixed(1)} km)`
            : zonaFinal
          : "Ninguna (selecciona estación o haz clic en el mapa)"}
      </p>

      {/* Inputs apilados verticalmente con nombres completos */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          marginBottom: "20px",
          maxWidth: "230px",
        }}
      >
        <div>
          <label style={labelInputStyle}>Velocidad del viento en m/s</label>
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
          <label style={labelInputStyle}>Humedad relativa en %</label>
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
          <label style={labelInputStyle}>Temperatura media en °C</label>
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
          cursor: "pointer",
          width: "100%",
          fontWeight: "600",
          fontSize: "1rem",
        }}
      >
        {cargando ? "Evaluando..." : "Calcular Riesgo"}
      </button>

      {error && (
        <p style={{ color: "#dc2626", marginTop: "14px", fontWeight: "500" }}>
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
            }}
          >
            <li>
              BAJO: {((resultado.probabilidades.BAJO || 0) * 100).toFixed(1)}%
            </li>
            <li>
              MEDIO: {((resultado.probabilidades.MEDIO || 0) * 100).toFixed(1)}%
            </li>
            <li>
              ALTO: {((resultado.probabilidades.ALTO || 0) * 100).toFixed(1)}%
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
  fontSize: "0.85rem",
  fontWeight: "600",
  marginBottom: "4px",
  color: "#374151",
};

const inputStyle = {
  width: "100%",
  padding: "8px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  boxSizing: "border-box",
  fontSize: "0.95rem",
};