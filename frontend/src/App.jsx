import { useState, useEffect } from "react";
import MapaInteractivo from "./components/MapaInteractivo";
import DashboardPredictor from "./components/DashboardPredictor";
import "./App.css";

function App() {
  const [estaciones, setEstaciones] = useState([]);
  const [seleccionActual, setSeleccionActual] = useState(null);

  useEffect(() => {
    const cargarEstaciones = async () => {
      try {
        const resEst = await fetch("/api/v1/observaciones/ultimas");
        if (resEst.ok) {
          const dataEst = await resEst.json();
          setEstaciones(dataEst);
        }
      } catch (err) {
        console.error("Error cargando estaciones de Valparaíso:", err);
      }
    };

    cargarEstaciones();
  }, []);

  return (
    <div
      style={{
        maxWidth: "1180px",
        margin: "0 auto",
        padding: "24px 20px",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#1f2937",
      }}
    >
      <header style={{ textAlign: "left", marginBottom: "28px" }}>
        <h1
          style={{
            color: "#b91c1c",
            margin: "0 0 10px 0",
            fontSize: "2.25rem",
            lineHeight: "1.15",
            fontWeight: "700",
          }}
        >
          Sistema Predictivo de Incendios Forestales
          <br />
          Región de Valparaíso
        </h1>
        <div
          style={{
            height: "4px",
            width: "75%",
            maxWidth: "820px",
            backgroundColor: "#b91c1c",
            marginBottom: "16px",
          }}
        />
        <p style={{ color: "#4b5563", fontSize: "1.05rem", margin: 0 }}>
          Selecciona una estación meteorológica oficial o marca un punto en el
          mapa para evaluar el peligro de ignición con Machine Learning.
        </p>
      </header>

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
              borderBottom: "1px solid #e5e7eb",
              paddingBottom: "10px",
              marginBottom: "16px",
              fontSize: "1.25rem",
              fontWeight: "600",
              textAlign: "left",
            }}
          >
            Ubicación Geográfica (Valparaíso)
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
              borderBottom: "1px solid #e5e7eb",
              paddingBottom: "10px",
              marginBottom: "16px",
              fontSize: "1.25rem",
              fontWeight: "600",
              textAlign: "left",
            }}
          >
            Evaluación Meteorológica de Riesgo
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

export default App;