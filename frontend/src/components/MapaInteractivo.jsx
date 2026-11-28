import React from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  CircleMarker,
  Popup,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// Reparar resolución de íconos por defecto de Leaflet en Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function ClickHandler({ onLocationSelected }) {
  useMapEvents({
    click(e) {
      onLocationSelected({
        tipo: "pin",
        zona: `Punto Valparaíso (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`,
        latitud: e.latlng.lat,
        longitud: e.latlng.lng,
      });
    },
  });
  return null;
}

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
  // Centro regional de Valparaíso
  const centroValparaiso = [-33.0472, -71.6127];

  return (
    <div>
      <div
        style={{
          height: "440px",
          width: "100%",
          borderRadius: "8px",
          overflow: "hidden",
          border: "1px solid #d1d5db",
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
          <ClickHandler onLocationSelected={onSeleccion} />

          {/* Marcadores de las 17 estaciones meteorológicas oficiales de Valparaíso */}
          {estaciones.map((est) => (
            <CircleMarker
              key={est.id}
              center={[est.latitud, est.longitud]}
              radius={8}
              pathOptions={{
                color: "#111827",
                weight: 1.5,
                fillColor: colorPorRiesgo(est.riesgo_real),
                fillOpacity: 0.9,
              }}
              eventHandlers={{
                click: () => {
                  onSeleccion({
                    tipo: "estacion",
                    ...est,
                  });
                },
              }}
            >
              <Popup>
                <strong>{est.zona}</strong>
                <br />
                Temp: {est.temperatura} °C | Hum: {est.humedad} %
                <br />
                Viento: {est.viento} m/s
                <br />
                Riesgo base: <strong>{est.riesgo_real}</strong>
              </Popup>
            </CircleMarker>
          ))}

          {/* Pin personalizado al hacer clic libre en el mapa */}
          {seleccionActual && seleccionActual.tipo === "pin" && (
            <Marker position={[seleccionActual.latitud, seleccionActual.longitud]}>
              <Popup>
                <strong>{seleccionActual.zona}</strong>
                <br />
                Ajusta las variables meteorológicas en el panel derecho.
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      <div
        style={{
          display: "flex",
          gap: "16px",
          marginTop: "10px",
          fontSize: "0.85rem",
          color: "#4b5563",
          flexWrap: "wrap",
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
        <span>Clic en el mapa para fijar pin manual</span>
      </div>
    </div>
  );
}