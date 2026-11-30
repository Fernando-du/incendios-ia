import React from "react";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const colorPorRiesgo = (riesgo) => {
  if (riesgo === "ALTO") return "#dc2626";
  if (riesgo === "MEDIO") return "#f59e0b";
  return "#16a34a";
};

export default function MapaInteractivo({
  estaciones,
  seleccionActual,
  onSeleccion,
}) {
  const centroValparaiso = [-33.0472, -71.6127];

  return (
    <div style={{ textAlign: "left", width: "100%" }}>
      <div
        style={{
          height: "clamp(300px, 55vh, 440px)",
          width: "100%",
          borderRadius: "8px",
          overflow: "hidden",
          border: "1px solid #d1d5db",
          boxSizing: "border-box",
        }}
      >
        <MapContainer
          center={centroValparaiso}
          zoom={9}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Marcadores de las 17 estaciones meteorológicas oficiales */}
          {estaciones.map((est) => {
            const estaSeleccionada =
              seleccionActual?.estacionCercana === est.zona ||
              seleccionActual?.localidad === est.zona;

            return (
              <CircleMarker
                key={est.id}
                center={[est.latitud, est.longitud]}
                radius={estaSeleccionada ? 11 : 8}
                pathOptions={{
                  color: estaSeleccionada ? "#1d4ed8" : "#111827",
                  weight: estaSeleccionada ? 3 : 1.5,
                  fillColor: colorPorRiesgo(est.riesgo_real),
                  fillOpacity: 0.9,
                }}
                eventHandlers={{
                  click: () => {
                    onSeleccion({
                      tipo: "estacion",
                      localidad: est.zona,
                      estacionCercana: est.zona,
                      distanciaKm: 0,
                      temperatura: est.temperatura,
                      humedad: est.humedad,
                      viento: est.viento,
                    });
                  },
                }}
              >
                <Popup>
                  <strong>Estación: {est.zona}</strong>
                  <br />
                  Temp: {est.temperatura} °C | Hum: {est.humedad} %
                  <br />
                  Viento: {est.viento} m/s
                  <br />
                  Riesgo base: <strong>{est.riesgo_real}</strong>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      {/* Leyenda responsive */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px 18px",
          marginTop: "12px",
          fontSize: "0.85rem",
          color: "#4b5563",
        }}
      >
        <span>
          <strong style={{ color: "#16a34a" }}>●</strong> Estación Riesgo Bajo
        </span>
        <span>
          <strong style={{ color: "#f59e0b" }}>●</strong> Estación Riesgo Medio
        </span>
        <span>
          <strong style={{ color: "#dc2626" }}>●</strong> Estación Riesgo Alto
        </span>
        <span>Haz clic en un círculo para seleccionar la estación</span>
      </div>

      {/* Enlace al repositorio GitHub */}
      <div style={{ marginTop: "14px", wordBreak: "break-all" }}>
        <a
          href="https://github.com/Fernando-du/incendios-ia"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: "#1d4ed8",
            fontWeight: "700",
            fontSize: "0.88rem",
            textDecoration: "none",
          }}
        >
          https://github.com/Fernando-du/incendios-ia
        </a>
      </div>
    </div>
  );
}