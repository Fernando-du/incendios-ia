import React, { useState } from "react";

const MAX_NOMBRE = 40;

export default function AuthUsuario({ onAuthExitosa }) {
  const [modo, setModo] = useState("login"); // "login" | "registro"
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);

  const manejarSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const correoNormalizado = correo.trim().toLowerCase();
    const esDominioAdmin = correoNormalizado.endsWith("@incendiosia.com");

    // 1. Bloquear registro con el dominio reservado @incendiosia.com
    if (modo === "registro" && esDominioAdmin) {
      setError(
        "El dominio @incendiosia.com está reservado para administradores y no se puede registrar."
      );
      return;
    }

    // 2. Inicio de sesión directo para administradores
    if (modo === "login" && esDominioAdmin) {
      if (password !== "12345678") {
        setError("Contraseña de administrador incorrecta.");
        return;
      }

      const prefijo = correoNormalizado.split("@")[0] || "Administrador";
      const nombreAdmin = prefijo.charAt(0).toUpperCase() + prefijo.slice(1);

      onAuthExitosa({
        token: "admin-token-incendiosia",
        usuario: {
          nombre: nombreAdmin,
          email: correoNormalizado,
          correo: correoNormalizado,
          rol: "admin",
        },
      });
      return;
    }

    setCargando(true);

    const endpoint =
      modo === "login" ? "/api/v1/auth/login" : "/api/v1/auth/registro";

    const payload =
      modo === "login"
        ? { correo: correoNormalizado, password }
        : { nombre, correo: correoNormalizado, password };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || "No se pudo completar la solicitud.");
      }

      onAuthExitosa(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        boxSizing: "border-box",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          backgroundColor: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "10px",
          padding: "clamp(20px, 5vw, 32px)",
          boxSizing: "border-box",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.06)",
        }}
      >
        <h2
          style={{
            margin: "0 0 8px 0",
            color: "#111827",
            textAlign: "center",
            fontSize: "clamp(1.25rem, 4vw, 1.5rem)",
          }}
        >
          {modo === "login" ? "Iniciar Sesión" : "Crear Cuenta"}
        </h2>
        <p
          style={{
            margin: "0 0 24px 0",
            color: "#6b7280",
            textAlign: "center",
            fontSize: "0.92rem",
          }}
        >
          Sistema Predictivo de Incendios - Valparaíso
        </p>

        <form onSubmit={manejarSubmit}>
          {modo === "registro" && (
            <div style={{ marginBottom: "16px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "6px",
                }}
              >
                <label style={{ ...labelStyle, marginBottom: 0 }}>
                  Nombre completo
                </label>
                <span style={{ fontSize: "0.78rem", color: "#6b7280" }}>
                  {nombre.length}/{MAX_NOMBRE}
                </span>
              </div>
              <input
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
                minLength={2}
                maxLength={MAX_NOMBRE}
                placeholder="Ej: Fernando Díaz"
                style={inputStyle}
              />
            </div>
          )}

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>Correo electrónico</label>
            <input
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
              placeholder="usuario@ejemplo.com"
              style={inputStyle}
            />
          </div>

          <div style={{ marginBottom: "20px" }}>
            <label style={labelStyle}>Contraseña</label>
            <div style={{ position: "relative" }}>
              <input
                type={mostrarPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                style={{ ...inputStyle, paddingRight: "80px" }}
              />
              <button
                type="button"
                onClick={() => setMostrarPassword((prev) => !prev)}
                style={{
                  position: "absolute",
                  right: "8px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  color: "#4b5563",
                  fontSize: "0.82rem",
                  fontWeight: "600",
                  cursor: "pointer",
                  padding: "4px 6px",
                }}
              >
                {mostrarPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            <p
              style={{
                margin: "6px 0 0 0",
                fontSize: "0.78rem",
                color: "#6b7280",
                lineHeight: "1.35",
              }}
            >
              Mínimo 8 caracteres. Acepta letras, números y caracteres
              especiales (ej. !@#$%&*).
            </p>
          </div>

          {error && (
            <p
              style={{
                color: "#dc2626",
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "6px",
                padding: "10px",
                fontSize: "0.88rem",
                marginBottom: "16px",
                textAlign: "center",
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cargando}
            style={{
              width: "100%",
              padding: "12px",
              backgroundColor: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: "6px",
              fontSize: "1rem",
              fontWeight: "600",
              cursor: cargando ? "not-allowed" : "pointer",
            }}
          >
            {cargando
              ? "Procesando..."
              : modo === "login"
              ? "Ingresar"
              : "Registrarse"}
          </button>
        </form>

        <div
          style={{ marginTop: "20px", textAlign: "center", fontSize: "0.9rem" }}
        >
          {modo === "login" ? (
            <span style={{ color: "#4b5563" }}>
              ¿No tienes cuenta?{" "}
              <button
                type="button"
                onClick={() => {
                  setModo("registro");
                  setError(null);
                }}
                style={linkButtonStyle}
              >
                Regístrate aquí
              </button>
            </span>
          ) : (
            <span style={{ color: "#4b5563" }}>
              ¿Ya tienes cuenta?{" "}
              <button
                type="button"
                onClick={() => {
                  setModo("login");
                  setError(null);
                }}
                style={linkButtonStyle}
              >
                Inicia sesión
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: "block",
  fontSize: "0.88rem",
  fontWeight: "600",
  color: "#374151",
  marginBottom: "6px",
};

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: "6px",
  border: "1px solid #d1d5db",
  fontSize: "0.95rem",
  boxSizing: "border-box",
};

const linkButtonStyle = {
  background: "none",
  border: "none",
  color: "#dc2626",
  fontWeight: "600",
  cursor: "pointer",
  padding: 0,
  textDecoration: "underline",
};