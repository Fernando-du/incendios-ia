import { useState, useEffect } from "react";
import MapaInteractivo from "./components/MapaInteractivo";
import DashboardPredictor from "./components/DashboardPredictor";
import AuthUsuario from "./components/AuthUsuario";
import PanelAdmin from "./components/PanelAdmin";
import "./App.css";

function App() {
  const [estaciones, setEstaciones] = useState([]);
  const [seleccionActual, setSeleccionActual] = useState(null);
  const [pestanaActiva, setPestanaActiva] = useState("admin");
  const [usuario, setUsuario] = useState(() => {
    const guardado = localStorage.getItem("usuario_incendios");
    return guardado ? JSON.parse(guardado) : null;
  });

  const esAdmin =
    usuario?.rol === "admin" ||
    usuario?.email?.toLowerCase().endsWith("@incendiosia.com");

  useEffect(() => {
    if (!usuario) return;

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
  }, [usuario]);

  const manejarAuthExitosa = (data) => {
    localStorage.setItem("token_incendios", data.token);
    localStorage.setItem("usuario_incendios", JSON.stringify(data.usuario));
    setUsuario(data.usuario);
    if (
      data.usuario?.rol === "admin" ||
      data.usuario?.email?.toLowerCase().endsWith("@incendiosia.com")
    ) {
      setPestanaActiva("admin");
    } else {
      setPestanaActiva("mapa");
    }
  };

  const cerrarSesion = () => {
    localStorage.removeItem("token_incendios");
    localStorage.removeItem("usuario_incendios");
    setUsuario(null);
  };

  if (!usuario) {
    return <AuthUsuario onAuthExitosa={manejarAuthExitosa} />;
  }

  return (
    <div
      style={{
        maxWidth: "1180px",
        margin: "0 auto",
        padding: "clamp(14px, 3vw, 24px)",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#1f2937",
        boxSizing: "border-box",
      }}
    >
      {/* Barra superior */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "16px",
          paddingBottom: "14px",
          marginBottom: "24px",
          borderBottom: "1px solid #e5e7eb",
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "left",
            fontSize: "clamp(0.88rem, 2.2vw, 0.96rem)",
            color: "#374151",
            wordBreak: "break-word",
            lineHeight: "1.35",
          }}
        >
          Hola, <strong>{usuario.nombre}</strong>
          {esAdmin && (
            <span
              style={{
                marginLeft: "8px",
                padding: "2px 8px",
                backgroundColor: "#111827",
                color: "#ffffff",
                borderRadius: "4px",
                fontSize: "0.75rem",
                fontWeight: "700",
                verticalAlign: "middle",
              }}
            >
              ADMIN
            </span>
          )}
        </div>

        <button
          onClick={cerrarSesion}
          style={{
            flexShrink: 0,
            whiteSpace: "nowrap",
            padding: "8px 14px",
            backgroundColor: "#dc2626",
            color: "#ffffff",
            border: "none",
            borderRadius: "6px",
            fontWeight: "600",
            cursor: "pointer",
            fontSize: "0.88rem",
          }}
        >
          Cerrar sesión
        </button>
      </div>

      {/* Título principal */}
      <header style={{ textAlign: "left", marginBottom: "22px" }}>
        <h1
          style={{
            color: "#b91c1c",
            margin: "0 0 10px 0",
            fontSize: "clamp(1.5rem, 4vw, 2.25rem)",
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
            width: "100%",
            maxWidth: "820px",
            backgroundColor: "#b91c1c",
            marginBottom: "14px",
          }}
        />
        <p
          style={{
            color: "#4b5563",
            fontSize: "clamp(0.92rem, 2.2vw, 1.05rem)",
            margin: 0,
          }}
        >
          {esAdmin && pestanaActiva === "admin"
            ? "Panel de control regional: ranking de probabilidades por localidad, simulador de escenarios extremos y exportación de reportes."
            : "Selecciona una estación meteorológica oficial o marca un punto en el mapa para evaluar el peligro de ignición con Machine Learning."}
        </p>
      </header>

      {/* Pestañas exclusivas para Administrador */}
      {esAdmin && (
        <div
          style={{
            display: "flex",
            gap: "10px",
            marginBottom: "24px",
            borderBottom: "1px solid #e5e7eb",
            paddingBottom: "12px",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={() => setPestanaActiva("admin")}
            style={tabStyle(pestanaActiva === "admin")}
          >
            Panel de Administrador
          </button>
          <button
            onClick={() => setPestanaActiva("mapa")}
            style={tabStyle(pestanaActiva === "mapa")}
          >
            Vista Mapa y Predictor
          </button>
        </div>
      )}

      {/* Contenido según pestaña */}
      {esAdmin && pestanaActiva === "admin" ? (
        <PanelAdmin estaciones={estaciones} />
      ) : (
        <main
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >
          <section>
            <h2
              style={{
                borderBottom: "1px solid #e5e7eb",
                paddingBottom: "10px",
                marginBottom: "16px",
                fontSize: "1.2rem",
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

          <section>
            <h2
              style={{
                borderBottom: "1px solid #e5e7eb",
                paddingBottom: "10px",
                marginBottom: "16px",
                fontSize: "1.2rem",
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
      )}
    </div>
  );
}

const tabStyle = (activa) => ({
  padding: "9px 18px",
  borderRadius: "6px",
  border: activa ? "1px solid #b91c1c" : "1px solid #d1d5db",
  backgroundColor: activa ? "#b91c1c" : "#ffffff",
  color: activa ? "#ffffff" : "#374151",
  fontWeight: "600",
  cursor: "pointer",
  fontSize: "0.92rem",
});

export default App;