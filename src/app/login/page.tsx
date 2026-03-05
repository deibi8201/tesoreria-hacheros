"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export default function LoginPage() {
  const router = useRouter();
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function ingresar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: correo,
      password,
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    // Tu app ya redirige según rol en /app (o donde lo tengas)
    router.replace("/app");
  }

  return (
    <div style={s.page}>
      <div style={s.bgGlow} />

      <div style={s.shell}>
        <div style={s.card}>
          {/* Header */}
          <div style={s.header}>
            <img src="/logo.png" alt="Hacheros" style={s.logo} />
            <div>
              <div style={s.title}>HACHEROS MOUNTAIN BIKE</div>
              <div style={s.subtitle}>Ingreso al panel</div>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={ingresar} style={{ marginTop: 18 }}>
            <label style={s.label}>Correo</label>
            <input
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="tucorreo@email.com"
              type="email"
              autoComplete="email"
              style={s.input}
            />

            <div style={{ height: 14 }} />

            <label style={s.label}>Contraseña</label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              type="password"
              autoComplete="current-password"
              style={s.input}
            />

            {error && (
              <div style={s.errorBox}>
                <b>Error:</b> {error}
              </div>
            )}

            <button type="submit" disabled={loading} style={s.btn}>
              {loading ? "Ingresando..." : "Ingresar"}
            </button>

            <div style={s.footerHint}>
              Si no puedes entrar, pídele al tesorero que revise tu usuario (activo/rol).
            </div>
          </form>
        </div>

        {/* Pie / marca */}
        <div style={s.brandLine}>
          <span style={{ opacity: 0.7 }}>Túquerres</span>
          <span style={s.dot} />
          <span style={{ opacity: 0.7 }}>Hacheros MTB</span>
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    background:
      "radial-gradient(1200px 600px at 20% 10%, rgba(47,122,58,.35), rgba(0,0,0,0) 55%), linear-gradient(180deg, #08110c, #050807)",
    color: "white",
    position: "relative",
    padding: 18,
  },

  bgGlow: {
    position: "absolute",
    inset: 0,
    background:
      "radial-gradient(900px 500px at 65% 40%, rgba(31,122,58,.22), rgba(0,0,0,0) 60%), radial-gradient(800px 500px at 10% 70%, rgba(30,77,43,.18), rgba(0,0,0,0) 55%)",
    pointerEvents: "none",
  },

  shell: {
    position: "relative",
    zIndex: 2,
    width: "100%",
    maxWidth: 520,
  },

  card: {
    borderRadius: 22,
    border: "1px solid rgba(255,255,255,.10)",
    background: "rgba(0,0,0,.45)",
    backdropFilter: "blur(14px)",
    boxShadow: "0 35px 80px rgba(0,0,0,.45)",
    padding: 22,
  },

  header: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    paddingBottom: 14,
    borderBottom: "2px solid rgba(31,122,58,.75)",
  },

  logo: {
    height: 82,
    width: 82,
    objectFit: "contain",
    filter: "drop-shadow(0 10px 18px rgba(0,0,0,.35))",
  },

  title: {
    fontWeight: 900,
    letterSpacing: 1,
    fontSize: 18,
  },

  subtitle: {
    opacity: 0.75,
    marginTop: 2,
    fontSize: 12,
  },

  label: {
    display: "block",
    fontSize: 12,
    opacity: 0.8,
    marginBottom: 8,
    fontWeight: 700,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },

  input: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,.12)",
    background: "rgba(255,255,255,.06)",
    color: "white",
    outline: "none",
    fontSize: 15,
  },

  errorBox: {
    marginTop: 14,
    padding: "10px 12px",
    borderRadius: 14,
    border: "1px solid rgba(198,40,40,.60)",
    background: "rgba(198,40,40,.10)",
    color: "#ffb3b3",
    fontWeight: 700,
  },

  btn: {
    marginTop: 16,
    width: "100%",
    padding: "12px 16px",
    borderRadius: 14,
    border: "1px solid rgba(255,255,255,.10)",
    background: "#b32626", // rojo del logo
    color: "white",
    fontWeight: 900,
    cursor: "pointer",
    boxShadow: "0 12px 28px rgba(0,0,0,.35)",
    letterSpacing: 0.3,
  },

  footerHint: {
    marginTop: 14,
    opacity: 0.65,
    fontSize: 12,
    lineHeight: 1.4,
  },

  brandLine: {
    marginTop: 14,
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    fontSize: 12,
  },

  dot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    background: "rgba(31,122,58,.9)",
    boxShadow: "0 0 0 3px rgba(31,122,58,.20)",
  },
};