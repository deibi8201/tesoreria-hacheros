"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Perfil = {
    id: string;
    nombre: string | null;
    rol: string;
    activo: boolean;
};

type Obligacion = {
    id: string;
    tipo: string;
    descripcion: string | null;
    valor: number;
    periodo: string; // YYYY-MM-DD
    estado: string | null;
    created_at: string | null;
};

function moneyCOP(n: number) {
    try {
        return new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            maximumFractionDigits: 0,
        }).format(n);
    } catch {
        return `$${n}`;
    }
}

function tipoLabel(tipo: string) {
    if (tipo === "aporte") return "Cuota mensual";
    if (tipo === "multa") return "Multa";
    if (tipo === "evento") return "Evento";
    return tipo;
}

function estadoLabel(estado: string | null) {
    const e = (estado ?? "pendiente").toLowerCase();
    if (e === "pagado") return "pagado";
    return "pendiente";
}

export default function MiembroPage() {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>("");

    const [perfil, setPerfil] = useState<Perfil | null>(null);
    const [items, setItems] = useState<Obligacion[]>([]);

    async function salir() {
        await supabase.auth.signOut();
        router.replace("/login");
    }

    async function recargar() {
        setLoading(true);
        setError("");

        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) {
            router.replace("/login");
            return;
        }

        // Perfil
        const p = await supabase
            .from("usuarios")
            .select("id,nombre,rol,activo")
            .eq("id", auth.user.id)
            .maybeSingle();

        if (p.error) {
            setError("Error leyendo perfil: " + p.error.message);
            setLoading(false);
            return;
        }
        if (!p.data) {
            setError("No existe tu perfil en usuarios.");
            setLoading(false);
            return;
        }

        const perfilDb = p.data as Perfil;

        if (!perfilDb.activo) {
            setError("Tu usuario está inactivo. Contacta al tesorero.");
            setPerfil(perfilDb);
            setLoading(false);
            return;
        }

        // Si un tesorero entra aquí por error
        if (perfilDb.rol === "tesorero") {
            router.replace("/app/tesorero/dashboard");
            return;
        }

        setPerfil(perfilDb);

        // Mis obligaciones (RLS debe filtrar solo las suyas)
        const o = await supabase
            .from("obligaciones")
            .select("id,tipo,descripcion,valor,periodo,estado,created_at")
            .order("periodo", { ascending: false })
            .order("created_at", { ascending: false });

        if (o.error) {
            setError("Error leyendo obligaciones: " + o.error.message);
            setLoading(false);
            return;
        }

        setItems((o.data ?? []) as Obligacion[]);
        setLoading(false);
    }

    useEffect(() => {
        recargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const pendientes = useMemo(
        () => items.filter((o) => estadoLabel(o.estado) !== "pagado"),
        [items]
    );

    const totalPendiente = useMemo(
        () => pendientes.reduce((sum, o) => sum + Number(o.valor ?? 0), 0),
        [pendientes]
    );

    return (
        <div style={s.page}>
            {/* Fondo decorativo */}
            <div style={s.bgGlow} />

            {/* HEADER */}
            <header style={s.header}>
                <div style={s.brand}>
                    <img src="/logo.png" alt="Hacheros" style={s.logo} />
                    <div>
                        <div style={s.title}>HACHEROS MOUNTAIN BIKE</div>
                        <div style={s.subTitle}>Panel del miembro</div>
                    </div>
                </div>

                <div style={s.headerActions}>
                    <button onClick={salir} style={s.btnSalir}>
                        ⎋ Salir
                    </button>
                </div>
            </header>

            {/* CONTENIDO */}
            <main style={s.container}>
                {/* Errores / loading */}
                {loading && (
                    <div style={s.cardGlass}>
                        <div style={s.muted}>Cargando...</div>
                    </div>
                )}

                {!!error && (
                    <div style={{ ...s.cardGlass, borderColor: "rgba(198,40,40,.6)" }}>
                        <div style={{ color: "#ff6b6b", fontWeight: 800 }}>{error}</div>
                        <div style={{ marginTop: 10 }}>
                            <button onClick={recargar} style={s.btnReload}>
                                ↻ Reintentar
                            </button>
                        </div>
                    </div>
                )}

                {!loading && !error && perfil && (
                    <div style={s.cardMain}>
                        {/* Encabezado tarjeta */}
                        <div style={s.cardTop}>
                            <div>
                                <div style={s.cardBigTitle}>$ Mi deuda</div>
                                <div style={s.cardEmail}>
                                    {perfil.nombre ?? "Miembro"} • {perfil.id}
                                </div>
                            </div>

                            <button onClick={recargar} style={s.btnReload}>
                                ↻ Recargar
                            </button>
                        </div>

                        {/* Total */}
                        <div style={s.totalRow}>
                            <div style={s.totalPill}>
                                <span style={s.totalIcon}>$</span>
                                <span style={{ fontWeight: 800 }}>
                                    Total pendiente: {moneyCOP(totalPendiente)}
                                </span>
                            </div>
                        </div>

                        {/* Tabla pendientes */}
                        <div style={{ marginTop: 18 }}>
                            <div style={s.sectionTitle}>Obligaciones pendientes</div>

                            <div style={s.tableWrap}>
                                <table style={s.table}>
                                    <thead>
                                        <tr>
                                            <th style={s.th}>Tipo</th>
                                            <th style={s.th}>Periodo</th>
                                            <th style={s.th}>Valor</th>
                                            <th style={s.th}>Descripción</th>
                                            <th style={s.th}>Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pendientes.length === 0 ? (
                                            <tr>
                                                <td style={s.td} colSpan={5}>
                                                    <span style={s.okEmpty}>No tienes pendientes ✅</span>
                                                </td>
                                            </tr>
                                        ) : (
                                            pendientes.map((o) => (
                                                <tr key={o.id} style={s.tr}>
                                                    <td style={s.td}>
                                                        <div style={s.tipoMain}>{tipoLabel(o.tipo)}</div>
                                                        <div style={s.tipoSub}>
                                                            {o.descripcion ? o.descripcion : "—"}
                                                        </div>
                                                    </td>
                                                    <td style={s.tdMono}>{o.periodo}</td>
                                                    <td style={s.tdMono}>{moneyCOP(Number(o.valor ?? 0))}</td>
                                                    <td style={s.td}>{o.descripcion ?? "—"}</td>
                                                    <td style={s.td}>
                                                        <span style={s.badgePendiente}>pendiente</span>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div style={s.footerHint}>
                                * Los pagos los marca el tesorero. Si ya pagaste, avísale para que lo
                                registre.
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}

/** 🎨 ESTILOS (inspirados en tu imagen) */
const s: Record<string, React.CSSProperties> = {
    page: {
        minHeight: "100vh",
        background: "radial-gradient(1200px 600px at 20% 10%, rgba(47,122,58,.35), rgba(0,0,0,0) 55%), linear-gradient(180deg, #08110c, #050807)",
        color: "white",
        position: "relative",
    },

    bgGlow: {
        position: "absolute",
        inset: 0,
        background:
            "radial-gradient(900px 500px at 65% 40%, rgba(31,122,58,.22), rgba(0,0,0,0) 60%), radial-gradient(800px 500px at 10% 70%, rgba(30,77,43,.18), rgba(0,0,0,0) 55%)",
        pointerEvents: "none",
    },

    header: {
        position: "relative",
        zIndex: 2,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "18px 26px",
        borderBottom: "2px solid rgba(31,122,58,.75)",
        background: "linear-gradient(90deg, rgba(0,0,0,.40), rgba(0,0,0,.15))",
        backdropFilter: "blur(10px)",
    },

    brand: { display: "flex", alignItems: "center", gap: 16 },

    logo: {
        height: 90,
        width: 90,
        objectFit: "contain",
        filter: "drop-shadow(0 10px 18px rgba(0,0,0,.35))",
    },

    title: { fontWeight: 900, letterSpacing: 1, fontSize: 22 },

    subTitle: { opacity: 0.7, marginTop: 2, fontSize: 12 },

    headerActions: { display: "flex", gap: 10, alignItems: "center" },

    btnSalir: {
        background: "#b32626",
        border: "1px solid rgba(255,255,255,.10)",
        color: "white",
        padding: "12px 16px",
        borderRadius: 12,
        fontWeight: 800,
        cursor: "pointer",
        boxShadow: "0 10px 22px rgba(0,0,0,.35)",
    },

    container: {
        position: "relative",
        zIndex: 2,
        maxWidth: 1100,
        margin: "0 auto",
        padding: "26px 18px",
    },

    cardGlass: {
        borderRadius: 18,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.35)",
        backdropFilter: "blur(12px)",
        padding: 18,
        boxShadow: "0 25px 60px rgba(0,0,0,.35)",
    },

    cardMain: {
        borderRadius: 22,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.40)",
        backdropFilter: "blur(14px)",
        padding: 22,
        boxShadow: "0 35px 80px rgba(0,0,0,.45)",
    },

    cardTop: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 14,
        flexWrap: "wrap",
    },

    cardBigTitle: { fontSize: 44, fontWeight: 900, letterSpacing: 0.2 },

    cardEmail: { opacity: 0.65, marginTop: 6 },

    btnReload: {
        background: "rgba(31,122,58,.25)",
        border: "1px solid rgba(31,122,58,.65)",
        color: "white",
        padding: "10px 14px",
        borderRadius: 12,
        fontWeight: 800,
        cursor: "pointer",
    },

    totalRow: { marginTop: 16 },

    totalPill: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "14px 16px",
        borderRadius: 14,
        background: "linear-gradient(90deg, rgba(31,122,58,.22), rgba(31,122,58,.06))",
        border: "1px solid rgba(31,122,58,.55)",
    },

    totalIcon: {
        display: "inline-flex",
        width: 28,
        height: 28,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 10,
        background: "rgba(255,255,255,.08)",
        border: "1px solid rgba(255,255,255,.12)",
        fontWeight: 900,
    },

    sectionTitle: { marginTop: 18, fontSize: 20, fontWeight: 900, opacity: 0.95 },

    tableWrap: {
        marginTop: 12,
        overflowX: "auto",
        borderRadius: 16,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.25)",
    },

    table: {
        width: "100%",
        borderCollapse: "separate",
        borderSpacing: 0,
        minWidth: 900,
    },

    th: {
        textAlign: "left",
        padding: "14px 14px",
        fontSize: 13,
        letterSpacing: 0.4,
        textTransform: "uppercase",
        opacity: 0.85,
        borderBottom: "1px solid rgba(255,255,255,.10)",
        background:
            "linear-gradient(180deg, rgba(31,122,58,.20), rgba(0,0,0,0))",
    },

    tr: {
        borderBottom: "1px solid rgba(255,255,255,.08)",
    },

    td: {
        padding: "14px 14px",
        borderBottom: "1px solid rgba(255,255,255,.08)",
        verticalAlign: "top",
    },

    tdMono: {
        padding: "14px 14px",
        borderBottom: "1px solid rgba(255,255,255,.08)",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        opacity: 0.95,
    },

    tipoMain: { fontWeight: 900, fontSize: 16 },
    tipoSub: { marginTop: 6, opacity: 0.65, fontSize: 13 },

    badgePendiente: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "6px 12px",
        borderRadius: 12,
        background: "linear-gradient(180deg, #f3d37a, #d9b34d)",
        color: "#1a1406",
        fontWeight: 900,
        textTransform: "lowercase",
        border: "1px solid rgba(0,0,0,.15)",
    },

    okEmpty: {
        display: "inline-flex",
        padding: "8px 12px",
        borderRadius: 14,
        background: "rgba(31,122,58,.20)",
        border: "1px solid rgba(31,122,58,.55)",
        fontWeight: 800,
        opacity: 0.95,
    },

    footerHint: {
        marginTop: 12,
        opacity: 0.65,
        fontSize: 12,
    },

    muted: { opacity: 0.75 },
};