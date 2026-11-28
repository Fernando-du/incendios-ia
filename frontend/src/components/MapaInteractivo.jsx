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

// Catálogo de comunas, ciudades y pueblos de la Región de Valparaíso
export const LOCALIDADES_VALPARAISO = [
  { nombre: "Valparaíso", lat: -33.0472, lng: -71.6127 },
  { nombre: "Viña del Mar", lat: -33.0245, lng: -71.5518 },
  { nombre: "Concón", lat: -32.9248, lng: -71.5196 },
  { nombre: "Quintero", lat: -32.7833, lng: -71.5333 },
  { nombre: "Puchuncaví", lat: -32.7258, lng: -71.4150 },
  { nombre: "Quilpué", lat: -33.0475, lng: -71.4425 },
  { nombre: "Villa Alemana", lat: -33.0422, lng: -71.3733 },
  { nombre: "Limache", lat: -33.0167, lng: -71.2667 },
  { nombre: "Olmué", lat: -32.9953, lng: -71.1861 },
  { nombre: "Casablanca", lat: -33.3208, lng: -71.4075 },
  { nombre: "Algarrobo", lat: -33.3667, lng: -71.6667 },
  { nombre: "El Quisco", lat: -33.3983, lng: -71.6967 },
  { nombre: "El Tabo", lat: -33.4556, lng: -71.6653 },
  { nombre: "Cartagena", lat: -33.5539, lng: -71.6075 },
  { nombre: "San Antonio", lat: -33.5933, lng: -71.6217 },
  { nombre: "Santo Domingo", lat: -33.6361, lng: -71.6289 },
  { nombre: "Quillota", lat: -32.8833, lng: -71.2500 },
  { nombre: "La Cruz", lat: -32.8267, lng: -71.2267 },
  { nombre: "La Calera", lat: -32.7833, lng: -71.2000 },
  { nombre: "Hijuelas", lat: -32.8000, lng: -71.1667 },
  { nombre: "Nogales", lat: -32.7333, lng: -71.2000 },
  { nombre: "Llay-Llay", lat: -32.8414, lng: -70.9564 },
  { nombre: "Catemu", lat: -32.7806, lng: -70.9644 },
  { nombre: "Panquehue", lat: -32.7667, lng: -70.8333 },
  { nombre: "San Felipe", lat: -32.7500, lng: -70.7250 },
  { nombre: "Santa María", lat: -32.7467, lng: -70.6583 },
  { nombre: "Putaendo", lat: -32.6264, lng: -70.7167 },
  { nombre: "Los Andes", lat: -32.8333, lng: -70.6000 },
  { nombre: "San Esteban", lat: -32.8000, lng: -70.5833 },
  { nombre: "Calle Larga", lat: -32.8583, lng: -70.6250 },
  { nombre: "Rinconada", lat: -32.8389, lng: -70.6889 },
  { nombre: "La Ligua", lat: -32.4500, lng: -71.2333 },
  { nombre: "Cabildo", lat: -32.4250, lng: -71.0667 },
  { nombre: "Papudo", lat: -32.5083, lng: -71.4458 },
  { nombre: "Zapallar", lat: -32.5536, lng: -71.4592 },
  { nombre: "Petorca", lat: -32.2500, lng: -70.9333 },
];

export function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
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

export function buscarEstacionMasCercana(lat, lng, estaciones) {
  if (!estaciones || estaciones.length === 0) return null;
  let masCercana = estaciones[0];
  let menorDist = calcularDistanciaKm(
    lat,
    lng,
    estaciones[0].latitud,
    estaciones[0].longitud
  );

  for (let i = 1; i < estaciones.length; i++) {
    const d = calcularDistanciaKm(
      lat,
      lng,
      estaciones[i].latitud,
      estaciones[i].longitud
    );
    if (d < menorDist) {
      menorDist = d;
      masCercana = estaciones[i];
    }
  }
  return { estacion: masCercana, distanciaKm: menorDist };
}

function buscarLocalidadMasCercana(lat, lng) {
  let masCercana = LOCALIDADES_VALPARAISO[0];
  let menorDist = calcularDistanciaKm(
    lat,
    lng,
    LOCALIDADES_VALPARAISO[0].lat,
    LOCALIDADES_VALPARAISO[0].lng
  );

  for (let i = 1; i < LOCALIDADES_VALPARAISO.length; i++) {
    const d = calcularDistanciaKm(
      lat,
      lng,
      LOCALIDADES_VALPARAISO[i].lat,
      LOCALIDADES_VALPARAISO[i].lng
    );
    if (d < menorDist) {
      menorDist = d;
      masCercana = LOCALIDADES_VALPARAISO[i];
    }
  }
  return masCercana;
}

function ClickHandler({ estaciones, onLocationSelected }) {
  useMapEvents({
    click(e) {
      const localidad = buscarLocalidadMasCercana(e.latlng.lat, e.latlng.lng);
      const resultadoEstacion = buscarEstacionMasCercana(
        e.latlng.lat,
        e.latlng.lng,
        estaciones
      );

      if (resultadoEstacion) {
        onLocationSelected({
          tipo: "localidad",
          localidad: localidad.nombre,
          estacionCercana: resultadoEstacion.estacion.zona,
          distanciaKm: resultadoEstacion.distanciaKm,
          temperatura: resultadoEstacion.estacion.temperatura,
          humedad: resultadoEstacion.estacion.humedad,
          viento: resultadoEstacion.estacion.viento,
          pinLatitud: e.latlng.lat,
          pinLongitud: e.latlng.lng,
        });
      } else {
        // Respaldo inmediato si la API de estaciones aún está respondiendo
        onLocationSelected({
          tipo: "localidad",
          localidad: localidad.nombre,
          estacionCercana: "Valores manuales / respaldo",
          distanciaKm: 0,
          temperatura: 15.78,
          humedad: 54.02,
          viento: 1.62,
          pinLatitud: e.latlng.lat,
          pinLongitud: e.latlng.lng,
        });
      }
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

          {/* Marcadores de las 17 estaciones meteorológicas oficiales */}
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
                  const localidad = buscarLocalidadMasCercana(
                    est.latitud,
                    est.longitud
                  );
                  onSeleccion({
                    tipo: "localidad",
                    localidad: localidad.nombre,
                    estacionCercana: est.zona,
                    distanciaKm: 0,
                    temperatura: est.temperatura,
                    humedad: est.humedad,
                    viento: est.viento,
                    pinLatitud: est.latitud,
                    pinLongitud: est.longitud,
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
          ))}

          {/* Pin en la ciudad/pueblo seleccionado */}
          {seleccionActual && seleccionActual.pinLatitud && (
            <Marker
              position={[
                seleccionActual.pinLatitud,
                seleccionActual.pinLongitud,
              ]}
            >
              <Popup>
                <strong>Localidad: {seleccionActual.localidad}</strong>
                <br />
                <strong>Estación meteorológica:</strong>{" "}
                {seleccionActual.estacionCercana} (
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
        <span>Clic en el mapa para fijar ciudad/pueblo</span>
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