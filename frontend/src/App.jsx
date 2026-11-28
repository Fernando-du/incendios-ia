import { useState, useEffect } from "react";
import MapaInteractivo from "./components/MapaInteractivo";
import DashboardPredictor from "./components/DashboardPredictor";
import "./App.css";

function App() {
  const [estaciones, setEstaciones] = useState([]);
  const [historicoConaf, setHistoricoConaf] = useState([]);
  const [seleccionActual, setSeleccionActual] = useState(null);

  useEffect(() => {
    const cargarDatosRegionales = async () => {
      try {
        const [resEst, resConaf] = await Promise.all([
          fetch("/api/v1/observaciones/ultimas"),
          fetch("/api/v1/conaf/historico"),
        ]);

        if (resEst.ok) {
          const dataEst = await resEst.json();
          setEstaciones(dataEst);
        }
        if (resConaf.ok) {
          const dataConaf = await resConaf.json();
          setHistoricoConaf(dataConaf);
        }
      } catch (err) {
        console.error("Error cargando datos de Valparaíso:", err);
      }
    };

    cargarDatosRegionales();
  }, []);

  const ultimoRegistroConaf =
    historicoConaf.length > 0 ? historicoConaf[historicoConaf.length - 1] : null;

  return (
    <div
      style={{
        maxWidth: "1240px",
        margin: "0 auto",
        padding: "24px 20px",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#1f2937",
      }}
    >
      <header style={{ textAlign: "center", marginBottom: "28px" }}>
        <h1
          style={{
            color: "#b91c1c",
            margin: "0 0 10px 0",
            fontSize: "2.1rem",
            lineHeight: "1.2",
            fontWeight: "700",
          }}
        >
          Sistema Predictivo de Incendios Forestales — Región de Valparaíso
        </h1>
        <p style={{ color: "#4b5563", fontSize: "1.05rem", margin: 0 }}>
          Selecciona una estación meteorológica oficial o marca un punto en el mapa
          para evaluar el peligro de ignición con Machine Learning.
        </p>
      </header>

      {/* Indicadores oficiales CONAF Valparaíso */}
      {ultimoRegistroConaf && (
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "16px",
            marginBottom: "28px",
          }}
        >
          <div style={cardKpiStyle}>
            <span style={kpiLabelStyle}>Estaciones Monitoreadas</span>
            <strong style={kpiValueStyle}>{estaciones.length} EMAS</strong>
            <small style={{ color: "#6b7280" }}>Región de Valparaíso</small>
          </div>
          <div style={cardKpiStyle}>
            <span style={kpiLabelStyle}>Incendios Acumulados (Temporada)</span>
            <strong style={kpiValueStyle}>{ultimoRegistroConaf.nro_inc_act}</strong>
            <small style={{ color: "#6b7280" }}>
              Anterior: {ultimoRegistroConaf.nro_inc_ant} | Prom. Quinquenal:{" "}
              {ultimoRegistroConaf.nro_inc_prom_quint}
            </small>
          </div>
          <div style={cardKpiStyle}>
            <span style={kpiLabelStyle}>Superficie Afectada Acumulada</span>
            <strong style={kpiValueStyle}>
              {ultimoRegistroConaf.sup_afec_act.toFixed(2)} ha
            </strong>
            <small style={{ color: "#6b7280" }}>
              Corte oficial: {ultimoRegistroConaf.fecha}
            </small>
          </div>
        </section>
      )}

      <main
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
          gap: "28px",
          alignItems: "start",
        }}
      >
        {/* Columna Izquierda: Mapa Interactivo */}
        <section>
          <h2
            style={{
              borderBottom: "2px solid #e5e7eb",
              paddingBottom: "10px",
              marginBottom: "16px",
              fontSize: "1.25rem",
            }}
          >
            1. Ubicación Geográfica (Valparaíso)
          </h2>
          <MapaInteractivo
            estaciones={estaciones}
            seleccionActual={seleccionActual}
            onSeleccion={setSeleccionActual}
          />
        </section>

        {/* Columna Derecha: Calculadora Meteorológica y Resultados */}
        <section>
          <h2
            style={{
              borderBottom: "2px solid #e5e7eb",
              paddingBottom: "10px",
              marginBottom: "16px",
              fontSize: "1.25rem",
            }}
          >
            2. Evaluación Meteorológica de Riesgo
          </h2>
          <DashboardPredictor
            estaciones={estaciones}
            seleccionActual={seleccionActual}
            onSeleccionEstacion={setSeleccionActual}
          />
        </section>
      </main>
    </div>
  );
}

const cardKpiStyle = {
  backgroundColor: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  padding: "14px 18px",
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const kpiLabelStyle = {
  fontSize: "0.85rem",
  color: "#6b7280",
  fontWeight: "600",
};

const kpiValueStyle = {
  fontSize: "1.5rem",
  color: "#111827",
};

export default App;