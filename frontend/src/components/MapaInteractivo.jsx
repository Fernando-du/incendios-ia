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

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Distancia geodésica (Haversine) en kilómetros entre dos coordenadas WGS84
function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function ClickHandler({ estaciones, onLocationSelected }) {
  useMapEvents({
    click(e) {
      if (!estaciones || estaciones.length === 0) return;

      // Encontrar la estación oficial de Valparaíso más cercana al clic
      let masCercana = estaciones[0];
      let menorDistancia = calcularDistanciaKm(
        e.latlng.lat,
        e.latlng.lng,
        estaciones[0].latitud,
        estaciones[0].longitud
      );

      for (let i = 1; i < estaciones.length; i++) {
        const dist = calcularDistanciaKm(
          e.latlng.lat,
          e.latlng.lng,
          estaciones[i].latitud,
          estaciones[i].longitud
        );
        if (dist < menorDistancia) {
          menorDistancia = dist;
          masCercana = estaciones[i];
        }
      }

      onLocationSelected({
        tipo: "pin",
        ...masCercana,
        pinLatitud: e.latlng.lat,
        pinLongitud: e.latlng.lng,
        distanciaKm: menorDistancia,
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
  const centroValparaiso = [-33.0472, -71.6127];

  return (
    <div style={{ textAlign: "left" }}>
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
          <ClickHandler
            estaciones={estaciones}
            onLocationSelected={onSeleccion}
          />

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

          {/* Pin manual redirigido a la estación oficial más cercana */}
          {seleccionActual && seleccionActual.tipo === "pin" && (
            <Marker
              position={[
                seleccionActual.pinLatitud,
                seleccionActual.pinLongitud,
              ]}
            >
              <Popup>
                <strong>Punto marcado:</strong> (
                {seleccionActual.pinLatitud.toFixed(4)},{" "}
                {seleccionActual.pinLongitud.toFixed(4)})
                <br />
                <strong>Estación asignada:</strong> {seleccionActual.zona} (a{" "}
                {seleccionActual.distanciaKm.toFixed(1)} km)
                <br />
                Temp: {seleccionActual.temperatura} °C | Hum:{" "}
                {seleccionActual.humedad} % | Viento: {seleccionActual.viento}{" "}
                m/s
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      {/* Leyenda en dos filas */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "max-content 1fr",
          rowGap: "10px",
          columnGap: "16px",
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
        <span>Clic en el mapa para asignar estación más cercana</span>
      </div>

      {/* Enlace al repositorio GitHub */}
      <div style={{ marginTop: "16px" }}>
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