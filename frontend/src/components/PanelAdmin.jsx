import React, { useState, useEffect, useMemo } from "react";
import {
  LOCALIDADES_VALPARAISO,
  buscarEstacionMasCercana,
} from "./MapaInteractivo";

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchConReintento = async (url, options, maxReintentos = 3) => {
  for (let intento = 0; intento <= maxReintentos; intento++) {
    const respuesta = await fetch(url, options);
    if (respuesta.status !== 503 || intento === maxReintentos) {
      return respuesta;
    }
    await esperar(500 * (intento + 1));
  }
};

export default function PanelAdmin({ estaciones }) {
  // Estado de la tabla principal (siempre fiel a los datos reales)
  const [resultados, setResultados] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);

  // Filtros de tabla
  const [busqueda, setBusqueda] = useState("");
  const [filtroRiesgo, setFiltroRiesgo] = useState("TODOS");

  // Estado independiente de la calculadora de escenarios extremos
  const [ciudadSimulada, setCiudadSimulada] = useState(
    LOCALIDADES_VALPARAISO[0]?.nombre || ""
  );
  const [esPersonalizado, setEsPersonalizado] = useState(false);
  const [simTemp, setSimTemp] = useState(15.78);
  const [simHumedad, setSimHumedad] = useState(54.02);
  const [simViento, setSimViento] = useState(1.62);
  const [calculandoSim, setCalculandoSim] = useState(false);
  const [errorSim, setErrorSim] = useState(null);
  const [resultadoSim, setResultadoSim] = useState(null);

  const sinEstaciones = !estaciones || estaciones.length === 0;

  const obtenerBaseLocalidad = (nombreCiudad) => {
    const loc =
      LOCALIDADES_VALPARAISO.find((l) => l.nombre === nombreCiudad) ||
      LOCALIDADES_VALPARAISO[0];

    if (!loc || sinEstaciones) {
      return {
        loc,
        estacion: "Respaldo",
        temperatura: 15.78,
        humedad: 54.02,
        viento: 1.62,
      };
    }

    const resEst = buscarEstacionMasCercana(loc.lat, loc.lng, estaciones);
    return {
      loc,
      estacion: resEst ? resEst.estacion.zona : "Respaldo",
      temperatura: resEst
        ? Number(Number(resEst.estacion.temperatura).toFixed(2))
        : 15.78,
      humedad: resEst
        ? Number(Number(resEst.estacion.humedad).toFixed(2))
        : 54.02,
      viento: resEst
        ? Number(Number(resEst.estacion.viento).toFixed(2))
        : 1.62,
    };
  };

  const cargarValoresLocalidad = (nombreCiudad) => {
    const base = obtenerBaseLocalidad(nombreCiudad);
    setCiudadSimulada(nombreCiudad);
    setEsPersonalizado(false);
    setSimTemp(base.temperatura);
    setSimHumedad(base.humedad);
    setSimViento(base.viento);
    setResultadoSim(null);
    setErrorSim(null);
  };

  // Rellenar sliders automáticamente cuando cargan las estaciones
  useEffect(() => {
    if (!sinEstaciones && ciudadSimulada) {
      cargarValoresLocalidad(ciudadSimulada);
    }
  }, [estaciones]);

  const evaluarTodasLasCiudades = async () => {
    if (sinEstaciones) return;

    setCargando(true);
    setError(null);
    setProgreso(0);

    const lista = [];
    const errores = [];
    const tamanoLote = 2;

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

            const temperatura = resEst
              ? Number(Number(resEst.estacion.temperatura).toFixed(2))
              : 15.78;
            const humedad = resEst
              ? Number(Number(resEst.estacion.humedad).toFixed(2))
              : 54.02;
            const viento = resEst
              ? Number(Number(resEst.estacion.viento).toFixed(2))
              : 1.62;
            const nombreEstacion = resEst ? resEst.estacion.zona : "Respaldo";
            const distanciaKm = resEst ? resEst.distanciaKm : 0;

            try {
              const respuesta = await fetchConReintento("/api/v1/riesgo", {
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

        if (i + tamanoLote < LOCALIDADES_VALPARAISO.length) {
          await esperar(250);
        }
      }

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
      evaluarTodasLasCiudades();
    }
  }, [estaciones]);

  // Calculadora de escenario extremo (no modifica la tabla principal)
  const calcularEscenario = async (
    temp = simTemp,
    hum = simHumedad,
    viento = simViento,
    nombreCiudad = ciudadSimulada
  ) => {
    if (sinEstaciones) return;

    const base = obtenerBaseLocalidad(nombreCiudad);
    if (!base.loc) return;

    setCalculandoSim(true);
    setErrorSim(null);

    try {
      const temperatura = Number(Number(temp).toFixed(2));
      const humedad = Number(Math.min(100, Math.max(0, hum)).toFixed(2));
      const vientoFinal = Number(Math.max(0, viento).toFixed(2));

      const respuesta = await fetchConReintento("/api/v1/riesgo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zona: base.loc.nombre,
          temperatura,
          humedad,
          viento: vientoFinal,
        }),
      });

      if (!respuesta.ok) {
        throw new Error(`HTTP ${respuesta.status}`);
      }

      const data = await respuesta.json();
      setResultadoSim({
        localidad: base.loc.nombre,
        estacion: base.estacion,
        baseTemp: base.temperatura,
        baseHum: base.humedad,
        baseViento: base.viento,
        temperatura,
        humedad,
        viento: vientoFinal,
        riesgo: data.riesgo,
        probAlto: (data.probabilidades?.ALTO || 0) * 100,
        probMedio: (data.probabilidades?.MEDIO || 0) * 100,
        probBajo: (data.probabilidades?.BAJO || 0) * 100,
      });
    } catch (err) {
      setErrorSim(`No se pudo calcular el escenario (${err.message}).`);
    } finally {
      setCalculandoSim(false);
    }
  };

  const aplicarOlaDeCalor = () => {
    const base = obtenerBaseLocalidad(ciudadSimulada);
    const nuevaTemp = Number(Math.min(50, base.temperatura + 6).toFixed(2));
    const nuevaHum = Number(Math.max(0, base.humedad - 15).toFixed(2));
    const nuevoViento = Number(Math.min(30, base.viento + 5).toFixed(2));

    setEsPersonalizado(true);
    setSimTemp(nuevaTemp);
    setSimHumedad(nuevaHum);
    setSimViento(nuevoViento);
    calcularEscenario(nuevaTemp, nuevaHum, nuevoViento, ciudadSimulada);
  };

  const restablecerSimulador = () => {
    setEsPersonalizado(true);
    setSimTemp(0);
    setSimHumedad(0);
    setSimViento(0);
    setResultadoSim(null);
    setErrorSim(null);
  };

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

  return (
    <div style={{ textAlign: "left" }}>
      {/* KPIs Regionales (siempre sobre datos reales) */}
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

      {/* Calculadora de Escenarios Extremos (independiente de la tabla) */}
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
            Simulador Regional de Escenarios Extremos (Calculadora)
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button
              onClick={restablecerSimulador}
              disabled={calculandoSim || sinEstaciones}
              style={{
                ...btnSecundarioStyle,
                cursor:
                  calculandoSim || sinEstaciones ? "not-allowed" : "pointer",
                opacity: calculandoSim || sinEstaciones ? 0.6 : 1,
              }}
            >
              Restablecer
            </button>
            <button
              onClick={aplicarOlaDeCalor}
              disabled={calculandoSim || sinEstaciones}
              style={{
                ...btnAlertaStyle,
                cursor:
                  calculandoSim || sinEstaciones ? "not-allowed" : "pointer",
                opacity: calculandoSim || sinEstaciones ? 0.6 : 1,
              }}
            >
              Simular Ola de Calor (+6°C / -15% Hum / +5 m/s)
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: "14px",
            alignItems: "end",
          }}
        >
          <div>
            <label style={labelStyle}>Localidad base</label>
            <select
              value={esPersonalizado ? "__EDITADO__" : ciudadSimulada}
              onChange={(e) => {
                if (e.target.value !== "__EDITADO__") {
                  cargarValoresLocalidad(e.target.value);
                }
              }}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                fontSize: "0.9rem",
              }}
            >
              {esPersonalizado && (
                <option value="__EDITADO__">
                  {ciudadSimulada} (editado)
                </option>
              )}
              {LOCALIDADES_VALPARAISO.map((loc) => (
                <option key={loc.nombre} value={loc.nombre}>
                  {loc.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>
              Temperatura: <strong>{simTemp} °C</strong>
            </label>
            <input
              type="range"
              min="-5"
              max="50"
              step="0.5"
              value={simTemp}
              onChange={(e) => {
                setSimTemp(Number(e.target.value));
                setEsPersonalizado(true);
              }}
              style={{ width: "100%" }}
            />
          </div>

          <div>
            <label style={labelStyle}>
              Humedad: <strong>{simHumedad} %</strong>
            </label>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={simHumedad}
              onChange={(e) => {
                setSimHumedad(Number(e.target.value));
                setEsPersonalizado(true);
              }}
              style={{ width: "100%" }}
            />
          </div>

          <div>
            <label style={labelStyle}>
              Viento: <strong>{simViento} m/s</strong>
            </label>
            <input
              type="range"
              min="0"
              max="30"
              step="0.5"
              value={simViento}
              onChange={(e) => {
                setSimViento(Number(e.target.value));
                setEsPersonalizado(true);
              }}
              style={{ width: "100%" }}
            />
          </div>

          <button
            onClick={() =>
              calcularEscenario(simTemp, simHumedad, simViento, ciudadSimulada)
            }
            disabled={calculandoSim || sinEstaciones}
            style={{
              padding: "9px 16px",
              backgroundColor: "#1d4ed8",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              fontWeight: "600",
              cursor:
                calculandoSim || sinEstaciones ? "not-allowed" : "pointer",
              opacity: calculandoSim || sinEstaciones ? 0.6 : 1,
            }}
          >
            {calculandoSim ? "Calculando..." : "Calcular Escenario"}
          </button>
        </div>

        {/* Resultado de la calculadora en esta misma sección */}
        {errorSim && (
          <p
            style={{
              color: "#dc2626",
              fontWeight: "600",
              marginTop: "12px",
              marginBottom: 0,
              fontSize: "0.9rem",
            }}
          >
            {errorSim}
          </p>
        )}

        {resultadoSim && (
          <div
            style={{
              marginTop: "14px",
              padding: "12px 14px",
              backgroundColor: "#ffffff",
              border: "1px solid #cbd5e1",
              borderRadius: "8px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div>
              <div style={{ fontWeight: "700", color: "#111827" }}>
                {resultadoSim.localidad}{" "}
                <span style={{ fontWeight: "400", color: "#6b7280" }}>
                  (Estación: {resultadoSim.estacion})
                </span>
              </div>
              <div
                style={{
                  fontSize: "0.86rem",
                  color: "#374151",
                  marginTop: "4px",
                }}
              >
                Temp: <strong>{resultadoSim.temperatura} °C</strong> (base{" "}
                {resultadoSim.baseTemp}) · Hum:{" "}
                <strong>{resultadoSim.humedad}%</strong> (base{" "}
                {resultadoSim.baseHum}%) · Viento:{" "}
                <strong>{resultadoSim.viento} m/s</strong> (base{" "}
                {resultadoSim.baseViento})
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
                flexWrap: "wrap",
              }}
            >
              <span style={badgeRiesgoStyle(resultadoSim.riesgo)}>
                Riesgo {resultadoSim.riesgo}
              </span>
              <span style={{ fontSize: "0.88rem", color: "#111827" }}>
                ALTO: <strong>{resultadoSim.probAlto.toFixed(1)}%</strong> ·
                MEDIO: <strong>{resultadoSim.probMedio.toFixed(1)}%</strong> ·
                BAJO: <strong>{resultadoSim.probBajo.toFixed(1)}%</strong>
              </span>
            </div>
          </div>
        )}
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
            onClick={evaluarTodasLasCiudades}
            disabled={cargando || sinEstaciones}
            style={{
              ...btnSecundarioStyle,
              padding: "8px 12px",
              cursor: cargando || sinEstaciones ? "not-allowed" : "pointer",
              opacity: cargando || sinEstaciones ? 0.6 : 1,
            }}
          >
            {cargando
              ? `Actualizando (${progreso}/${LOCALIDADES_VALPARAISO.length})...`
              : "Recargar tabla"}
          </button>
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

      {/* Tabla ordenada de mayor a menor probabilidad (fiel a datos reales) */}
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
                  style={{
                    padding: "24px",
                    textAlign: "center",
                    color: "#6b7280",
                  }}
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