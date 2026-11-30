import React, { useState, useEffect, useMemo } from "react";
import {
  LOCALIDADES_VALPARAISO,
  buscarEstacionMasCercana,
} from "./MapaInteractivo";

export default function PanelAdmin({ estaciones }) {
  const [resultados, setResultados] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);

  // Filtros de tabla
  const [busqueda, setBusqueda] = useState("");
  const [filtroRiesgo, setFiltroRiesgo] = useState("TODOS");

  // Simulador de escenario extremo (ajustes globales)
  const [ajusteTemp, setAjusteTemp] = useState(0);
  const [ajusteHumedad, setAjusteHumedad] = useState(0);
  const [ajusteViento, setAjusteViento] = useState(0);

  const sinEstaciones = !estaciones || estaciones.length === 0;

  const evaluarTodasLasCiudades = async (
    dTemp = ajusteTemp,
    dHum = ajusteHumedad,
    dViento = ajusteViento
  ) => {
    if (sinEstaciones) return;

    setCargando(true);
    setError(null);
    setProgreso(0);

    const lista = [];
    const errores = [];
    const tamanoLote = 4;

    try {
      for (let i = 0; i < LOCALIDADES_VALPARAISO.length; i += tamanoLote) {
        const lote = LOCALIDADES_VALPARAISO.slice(i, i + tamanoLote);

        const resultadosLote = await Promise.all(
          lote.map(async (loc) => {
            const resEst = buscarEstacionMasCercana(
              loc.lat,
              loc.lng,
              estaciones
            );

            const baseTemp = resEst ? Number(resEst.estacion.temperatura) : 15.78;
            const baseHum = resEst ? Number(resEst.estacion.humedad) : 54.02;
            const baseViento = resEst ? Number(resEst.estacion.viento) : 1.62;
            const nombreEstacion = resEst ? resEst.estacion.zona : "Respaldo";
            const distanciaKm = resEst ? resEst.distanciaKm : 0;

            const temperatura = Number((baseTemp + dTemp).toFixed(2));
            const humedad = Number(
              Math.min(100, Math.max(0, baseHum + dHum)).toFixed(2)
            );
            const viento = Number(Math.max(0, baseViento + dViento).toFixed(2));

            try {
              const respuesta = await fetch("/api/v1/riesgo", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  zona: loc.nombre,
                  temperatura,
                  humedad,
                  viento,
                }),
              });

              if (!respuesta.ok) {
                const detalle = await respuesta.text();
                errores.push(
                  `${loc.nombre} (HTTP ${respuesta.status}: ${detalle.slice(
                    0,
                    80
                  )})`
                );
                return null;
              }

              const data = await respuesta.json();
              return {
                localidad: loc.nombre,
                estacion: nombreEstacion,
                distanciaKm,
                temperatura,
                humedad,
                viento,
                riesgo: data.riesgo,
                probAlto: (data.probabilidades?.ALTO || 0) * 100,
                probMedio: (data.probabilidades?.MEDIO || 0) * 100,
                probBajo: (data.probabilidades?.BAJO || 0) * 100,
              };
            } catch (e) {
              errores.push(`${loc.nombre} (${e.message})`);
              return null;
            }
          })
        );

        resultadosLote.forEach((item) => {
          if (item) lista.push(item);
        });

        setProgreso(
          Math.min(i + tamanoLote, LOCALIDADES_VALPARAISO.length)
        );
      }

      // Ordenar de probabilidad ALTO más alta a más baja (desempate por MEDIO)
      lista.sort((a, b) => {
        if (b.probAlto !== a.probAlto) return b.probAlto - a.probAlto;
        return b.probMedio - a.probMedio;
      });

      setResultados(lista);
      setUltimaActualizacion(new Date().toLocaleTimeString("es-CL"));

      if (errores.length > 0) {
        setError(
          `Algunas localidades fallaron (${errores.length}): ${errores[0]}`
        );
      }
    } catch (err) {
      setError(
        err.message || "No se pudo completar la evaluación masiva de la región."
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (estaciones && estaciones.length > 0) {
      evaluarTodasLasCiudades(0, 0, 0);
    }
  }, [estaciones]);

  const kpis = useMemo(() => {
    const alto = resultados.filter((r) => r.riesgo === "ALTO").length;
    const medio = resultados.filter((r) => r.riesgo === "MEDIO").length;
    const bajo = resultados.filter((r) => r.riesgo === "BAJO").length;
    const masCritica = resultados[0] || null;
    return { alto, medio, bajo, masCritica };
  }, [resultados]);

  const resultadosFiltrados = useMemo(() => {
    return resultados.filter((item) => {
      const coincideRiesgo =
        filtroRiesgo === "TODOS" || item.riesgo === filtroRiesgo;
      const texto = busqueda.trim().toLowerCase();
      const coincideTexto =
        !texto ||
        item.localidad.toLowerCase().includes(texto) ||
        item.estacion.toLowerCase().includes(texto);
      return coincideRiesgo && coincideTexto;
    });
  }, [resultados, filtroRiesgo, busqueda]);

  const exportarCSV = () => {
    if (resultadosFiltrados.length === 0) return;

    const encabezados = [
      "Ranking",
      "Localidad",
      "Estacion Cercana",
      "Temperatura (C)",
      "Humedad (%)",
      "Viento (m/s)",
      "Nivel Riesgo",
      "Prob. ALTO (%)",
      "Prob. MEDIO (%)",
      "Prob. BAJO (%)",
    ];

    const filas = resultadosFiltrados.map((r, idx) => [
      idx + 1,
      `"${r.localidad}"`,
      `"${r.estacion}"`,
      r.temperatura,
      r.humedad,
      r.viento,
      r.riesgo,
      r.probAlto.toFixed(1),
      r.probMedio.toFixed(1),
      r.probBajo.toFixed(1),
    ]);

    const contenido = [
      encabezados.join(","),
      ...filas.map((f) => f.join(",")),
    ].join("\n");

    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `reporte_riesgo_valparaiso_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const aplicarEscenarioRapido = (t, h, v) => {
    setAjusteTemp(t);
    setAjusteHumedad(h);
    setAjusteViento(v);
    evaluarTodasLasCiudades(t, h, v);
  };

  const restablecerValores = () => {
    setAjusteTemp(0);
    setAjusteHumedad(0);
    setAjusteViento(0);
    evaluarTodasLasCiudades(0, 0, 0);
  };

  return (
    <div style={{ textAlign: "left" }}>
      {/* KPIs Regionales */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "14px",
          marginBottom: "22px",
        }}
      >
        <div style={cardKpiStyle("#dc2626")}>
          <span style={kpiLabelStyle}>Ciudades Riesgo ALTO</span>
          <strong style={{ fontSize: "1.8rem", color: "#dc2626" }}>
            {kpis.alto}
          </strong>
        </div>
        <div style={cardKpiStyle("#f59e0b")}>
          <span style={kpiLabelStyle}>Ciudades Riesgo MEDIO</span>
          <strong style={{ fontSize: "1.8rem", color: "#d97706" }}>
            {kpis.medio}
          </strong>
        </div>
        <div style={cardKpiStyle("#16a34a")}>
          <span style={kpiLabelStyle}>Ciudades Riesgo BAJO</span>
          <strong style={{ fontSize: "1.8rem", color: "#16a34a" }}>
            {kpis.bajo}
          </strong>
        </div>
        <div style={cardKpiStyle("#1d4ed8")}>
          <span style={kpiLabelStyle}>Zona Más Crítica</span>
          <strong style={{ fontSize: "1.15rem", color: "#111827" }}>
            {kpis.masCritica
              ? `${kpis.masCritica.localidad} (${kpis.masCritica.probAlto.toFixed(
                  1
                )}%)`
              : "—"}
          </strong>
        </div>
      </div>

      {/* Simulador de Escenarios Extremos */}
      <div
        style={{
          padding: "16px",
          backgroundColor: "#f9fafb",
          border: "1px solid #d1d5db",
          borderRadius: "8px",
          marginBottom: "22px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "12px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "1.05rem", color: "#111827" }}>
            Simulador Regional de Escenarios Extremos
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button
              onClick={restablecerValores}
              disabled={cargando || sinEstaciones}
              style={{
                ...btnSecundarioStyle,
                cursor: cargando || sinEstaciones ? "not-allowed" : "pointer",
                opacity: cargando || sinEstaciones ? 0.6 : 1,
              }}
            >
              Restablecer valores
            </button>
            <button
              onClick={() => aplicarEscenarioRapido(6, -15, 5)}
              disabled={cargando || sinEstaciones}
              style={{
                ...btnAlertaStyle,
                cursor: cargando || sinEstaciones ? "not-allowed" : "pointer",
                opacity: cargando || sinEstaciones ? 0.6 : 1,
              }}
            >
              Simular Ola de Calor (+6°C / -15% Hum / +5 m/s)
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "14px",
            alignItems: "end",
          }}
        >
          <div>
            <label style={labelStyle}>
              Ajuste Temperatura:{" "}
              <strong>{ajusteTemp > 0 ? `+${ajusteTemp}` : ajusteTemp} °C</strong>
            </label>
            <input
              type="range"
              min="-10"
              max="15"
              step="1"
              value={ajusteTemp}
              onChange={(e) => setAjusteTemp(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>
          <div>
            <label style={labelStyle}>
              Ajuste Humedad:{" "}
              <strong>
                {ajusteHumedad > 0 ? `+${ajusteHumedad}` : ajusteHumedad} %
              </strong>
            </label>
            <input
              type="range"
              min="-40"
              max="30"
              step="5"
              value={ajusteHumedad}
              onChange={(e) => setAjusteHumedad(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>
          <div>
            <label style={labelStyle}>
              Ajuste Viento:{" "}
              <strong>
                {ajusteViento > 0 ? `+${ajusteViento}` : ajusteViento} m/s
              </strong>
            </label>
            <input
              type="range"
              min="-5"
              max="15"
              step="1"
              value={ajusteViento}
              onChange={(e) => setAjusteViento(Number(e.target.value))}
              style={{ width: "100%" }}
            />
          </div>
          <button
            onClick={() =>
              evaluarTodasLasCiudades(ajusteTemp, ajusteHumedad, ajusteViento)
            }
            disabled={cargando || sinEstaciones}
            style={{
              padding: "9px 16px",
              backgroundColor: "#1d4ed8",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              fontWeight: "600",
              cursor: cargando || sinEstaciones ? "not-allowed" : "pointer",
              opacity: cargando || sinEstaciones ? 0.6 : 1,
            }}
          >
            {cargando
              ? `Evaluando (${progreso}/${LOCALIDADES_VALPARAISO.length})...`
              : "Recalcular Región"}
          </button>
        </div>
      </div>

      {/* Barra de herramientas de la tabla */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "14px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", flex: 1 }}>
          <input
            type="text"
            placeholder="Buscar ciudad o estación..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              minWidth: "200px",
              flex: "1 1 220px",
              fontSize: "0.92rem",
            }}
          />
          <select
            value={filtroRiesgo}
            onChange={(e) => setFiltroRiesgo(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              fontSize: "0.92rem",
            }}
          >
            <option value="TODOS">
              Todos los niveles ({resultados.length})
            </option>
            <option value="ALTO">Solo ALTO ({kpis.alto})</option>
            <option value="MEDIO">Solo MEDIO ({kpis.medio})</option>
            <option value="BAJO">Solo BAJO ({kpis.bajo})</option>
          </select>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {ultimaActualizacion && (
            <small style={{ color: "#6b7280" }}>
              Actualizado: {ultimaActualizacion}
            </small>
          )}
          <button
            onClick={exportarCSV}
            disabled={resultadosFiltrados.length === 0}
            style={{
              ...btnExportarStyle,
              cursor:
                resultadosFiltrados.length === 0 ? "not-allowed" : "pointer",
              opacity: resultadosFiltrados.length === 0 ? 0.6 : 1,
            }}
          >
            Exportar CSV
          </button>
        </div>
      </div>

      {sinEstaciones && (
        <p
          style={{
            color: "#b45309",
            backgroundColor: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "6px",
            padding: "10px 14px",
            fontWeight: "600",
            marginBottom: "12px",
            fontSize: "0.9rem",
          }}
        >
          Esperando datos de estaciones meteorológicas desde
          /api/v1/observaciones/ultimas...
        </p>
      )}

      {error && (
        <p style={{ color: "#dc2626", fontWeight: "600", marginBottom: "12px" }}>
          {error}
        </p>
      )}

      {/* Tabla ordenada de mayor a menor probabilidad */}
      <div
        style={{
          overflowX: "auto",
          border: "1px solid #d1d5db",
          borderRadius: "8px",
          backgroundColor: "#ffffff",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "0.9rem",
            minWidth: "740px",
          }}
        >
          <thead>
            <tr style={{ backgroundColor: "#f3f4f6", color: "#111827" }}>
              <th style={thStyle}>#</th>
              <th style={thStyle}>Ciudad / Pueblo</th>
              <th style={thStyle}>Estación Base</th>
              <th style={thStyle}>Temp (°C)</th>
              <th style={thStyle}>Hum (%)</th>
              <th style={thStyle}>Viento (m/s)</th>
              <th style={thStyle}>Nivel</th>
              <th style={thStyle}>Prob. ALTO ↓</th>
              <th style={thStyle}>Prob. MEDIO</th>
              <th style={thStyle}>Prob. BAJO</th>
            </tr>
          </thead>
          <tbody>
            {sinEstaciones ? (
              <tr>
                <td
                  colSpan="10"
                  style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}
                >
                  Cargando estaciones meteorológicas de Valparaíso...
                </td>
              </tr>
            ) : cargando && resultados.length === 0 ? (
              <tr>
                <td
                  colSpan="10"
                  style={{ padding: "24px", textAlign: "center" }}
                >
                  Evaluando localidades de Valparaíso ({progreso}/
                  {LOCALIDADES_VALPARAISO.length})...
                </td>
              </tr>
            ) : resultadosFiltrados.length === 0 ? (
              <tr>
                <td
                  colSpan="10"
                  style={{ padding: "24px", textAlign: "center" }}
                >
                  No hay localidades que coincidan con el filtro.
                </td>
              </tr>
            ) : (
              resultadosFiltrados.map((item, index) => (
                <tr
                  key={item.localidad}
                  style={{
                    borderTop: "1px solid #e5e7eb",
                    backgroundColor: index % 2 === 0 ? "#ffffff" : "#f9fafb",
                  }}
                >
                  <td style={tdStyle}>{index + 1}</td>
                  <td style={{ ...tdStyle, fontWeight: "600" }}>
                    {item.localidad}
                  </td>
                  <td style={{ ...tdStyle, color: "#4b5563" }}>
                    {item.estacion}
                  </td>
                  <td style={tdStyle}>{item.temperatura}</td>
                  <td style={tdStyle}>{item.humedad}</td>
                  <td style={tdStyle}>{item.viento}</td>
                  <td style={tdStyle}>
                    <span style={badgeRiesgoStyle(item.riesgo)}>
                      {item.riesgo}
                    </span>
                  </td>
                  <td
                    style={{
                      ...tdStyle,
                      fontWeight: "700",
                      color: item.probAlto >= 50 ? "#dc2626" : "#111827",
                    }}
                  >
                    {item.probAlto.toFixed(1)}%
                  </td>
                  <td style={tdStyle}>{item.probMedio.toFixed(1)}%</td>
                  <td style={tdStyle}>{item.probBajo.toFixed(1)}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const cardKpiStyle = (colorBorde) => ({
  padding: "14px 16px",
  backgroundColor: "#ffffff",
  border: "1px solid #e5e7eb",
  borderLeft: `5px solid ${colorBorde}`,
  borderRadius: "8px",
  display: "flex",
  flexDirection: "column",
  gap: "4px",
});

const kpiLabelStyle = {
  fontSize: "0.82rem",
  color: "#4b5563",
  fontWeight: "600",
};

const labelStyle = {
  display: "block",
  fontSize: "0.85rem",
  color: "#374151",
  marginBottom: "4px",
};

const thStyle = {
  padding: "11px 12px",
  textAlign: "left",
  fontWeight: "700",
  borderBottom: "1px solid #d1d5db",
  whiteSpace: "nowrap",
};

const tdStyle = {
  padding: "10px 12px",
  whiteSpace: "nowrap",
};

const badgeRiesgoStyle = (riesgo) => ({
  display: "inline-block",
  padding: "3px 9px",
  borderRadius: "999px",
  fontSize: "0.78rem",
  fontWeight: "700",
  color: "#ffffff",
  backgroundColor:
    riesgo === "ALTO"
      ? "#dc2626"
      : riesgo === "MEDIO"
      ? "#f59e0b"
      : "#16a34a",
});

const btnSecundarioStyle = {
  padding: "6px 12px",
  backgroundColor: "#e5e7eb",
  color: "#111827",
  border: "none",
  borderRadius: "6px",
  fontSize: "0.82rem",
  fontWeight: "600",
  cursor: "pointer",
};

const btnAlertaStyle = {
  padding: "6px 12px",
  backgroundColor: "#fef2f2",
  color: "#b91c1c",
  border: "1px solid #fca5a5",
  borderRadius: "6px",
  fontSize: "0.82rem",
  fontWeight: "600",
  cursor: "pointer",
};

const btnExportarStyle = {
  padding: "8px 14px",
  backgroundColor: "#16a34a",
  color: "#ffffff",
  border: "none",
  borderRadius: "6px",
  fontSize: "0.88rem",
  fontWeight: "600",
  cursor: "pointer",
};