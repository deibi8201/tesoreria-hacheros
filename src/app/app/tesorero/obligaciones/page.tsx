"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import TesoreriaTopbar from "../_components/TesoreriaTopbar";

type Usuario = {
    id: string;
    nombre: string;
    rol: string;
    activo: boolean;
};

type Obligacion = {
    id: string;
    usuario_id: string;
    tipo: string;
    periodo: string; // YYYY-MM-DD
    valor: number;
    estado: string; // pendiente | pagado
    descripcion?: string | null;
    created_at?: string;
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

function yyyymmNow() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

function toPeriodo(yyyymm: string) {
    return `${yyyymm}-01`;
}

function tipoLabel(tipo: string) {
    if (tipo === "aporte") return "Aporte mensual";
    if (tipo === "multa") return "Multa";
    if (tipo === "evento") return "Evento";
    return tipo;
}

export default function Page() {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string>("");

    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [items, setItems] = useState<Obligacion[]>([]);

    // Form
    const [mes, setMes] = useState<string>(yyyymmNow());
    const [usuarioId, setUsuarioId] = useState<string>("");
    const [tipo, setTipo] = useState<string>("aporte");
    const [valor, setValor] = useState<string>("0");
    const [descripcion, setDescripcion] = useState<string>("");

    /** ✅ SALIR (NO usar logout) */
    async function salir() {
        try {
            await supabase.auth.signOut();
        } finally {
            router.replace("/login");
        }
    }

    /** Cargar usuarios + obligaciones */
    async function cargarTodo() {
        setErrorMsg("");
        setLoading(true);

        try {
            // Si no hay sesión -> login
            const { data: auth } = await supabase.auth.getUser();
            if (!auth.user) {
                router.replace("/login");
                return;
            }

            // Usuarios activos
            const { data: uData, error: uErr } = await supabase
                .from("usuarios")
                .select("id,nombre,rol,activo")
                .eq("activo", true)
                .order("nombre", { ascending: true });

            if (uErr) throw uErr;

            const activos = (uData ?? []) as Usuario[];
            setUsuarios(activos);

            // Default usuario
            if (!usuarioId && activos.length > 0) {
                setUsuarioId(activos[0].id);
            }

            // Últimas obligaciones
            const o = await supabase
                .from("obligaciones")
                .select("id,usuario_id,tipo,periodo,valor,estado,descripcion,created_at")
                .eq("estado", "pendiente") // solo pendientes
                .order("periodo", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(2000);

            if (o.error) throw o.error;

            setItems((o.data ?? []) as Obligacion[]);
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error cargando datos");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        cargarTodo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const usuariosMap = useMemo(() => {
        const m = new Map<string, Usuario>();
        usuarios.forEach((u) => m.set(u.id, u));
        return m;
    }, [usuarios]);

    /** ✅ RESUMEN: deuda por miembro (pendiente) */
    const deudaPorMiembro = useMemo(() => {
        const pendientes = items.filter((o) => (o.estado ?? "pendiente") !== "pagado");

        const map = new Map<
            string,
            { usuario_id: string; nombre: string; total: number; cantidad: number }
        >();

        for (const o of pendientes) {
            const u = usuariosMap.get(o.usuario_id);
            const nombre = u?.nombre ?? o.usuario_id;

            const prev =
                map.get(o.usuario_id) ?? {
                    usuario_id: o.usuario_id,
                    nombre,
                    total: 0,
                    cantidad: 0,
                };

            prev.total += Number(o.valor ?? 0);
            prev.cantidad += 1;
            map.set(o.usuario_id, prev);
        }

        return Array.from(map.values()).sort((a, b) => b.total - a.total);
    }, [items, usuariosMap]);

    async function crearObligacion() {
        setErrorMsg("");
        try {
            if (!usuarioId) throw new Error("Selecciona un miembro");
            const v = Number(valor);
            if (Number.isNaN(v) || v <= 0) throw new Error("Valor inválido");

            const payload = {
                usuario_id: usuarioId,
                tipo,
                valor: v,
                estado: "pendiente",
                descripcion: descripcion.trim() ? descripcion.trim() : null,
                periodo: toPeriodo(mes),
            };

            const { error } = await supabase.from("obligaciones").insert(payload);
            if (error) throw error;

            await cargarTodo();
            setValor("0");
            setDescripcion("");
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error creando obligación");
        }
    }

    async function marcarComoPagado(id: string) {
        setErrorMsg("");
        try {
            const { error } = await supabase
                .from("obligaciones")
                .update({ estado: "pagado" })
                .eq("id", id);

            if (error) throw error;

            // refresco local rápido
            setItems((prev) => prev.map((o) => (o.id === id ? { ...o, estado: "pagado" } : o)));
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error marcando como pagado");
        }
    }

    return (
        
        <div style={s.page}>
            <div style={s.bgGlow} />

            <TesoreriaTopbar subtitle="Panel Tesorería" />

            <main style={s.container}>
                
                <div style={s.pageTitle}>Obligaciones 📌</div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
                    <Link href="/app/tesorero/dashboard" style={s.link}>
                        ← Ir a Dashboard
                    </Link>

                    <Link href="/app" style={s.link}>
                        Volver al inicio
                    </Link>
                </div>

                {/* RESUMEN DEUDA */}
                <div style={s.cardMain}>
                    <div style={s.cardTop}>
                        <div style={s.sectionTitle}>Deuda por miembro (pendiente)</div>
                        <button style={s.btnReload} onClick={cargarTodo}>
                            ↻ Recargar
                        </button>
                    </div>

                    {loading ? (
                        <div style={s.small}>Cargando...</div>
                    ) : deudaPorMiembro.length === 0 ? (
                        <div style={s.small}>No hay deudas pendientes 🎉</div>
                    ) : (
                        <div style={s.tableWrap}>
                            <table style={s.table}>
                                <thead>
                                    <tr>
                                        <th style={s.th}>Miembro</th>
                                        <th style={s.th}>Pendientes</th>
                                        <th style={s.th}>Total debe</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deudaPorMiembro.map((r) => (
                                        <tr key={r.usuario_id}>
                                            <td style={s.td}>{r.nombre}</td>
                                            <td style={s.tdMono}>{r.cantidad}</td>
                                            <td style={{ ...s.tdMono, fontWeight: 900 }}>{moneyCOP(r.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div style={s.footerHint}>
                        * Se calcula sumando obligaciones con estado distinto de <b>pagado</b>.
                    </div>
                </div>

                {/* FORM CREAR */}
                <div style={s.cardMain}>
                    <div style={s.sectionTitle}>Crear obligación</div>

                    <div style={s.formRow}>
                        <div style={s.field}>
                            <div style={s.label}>Miembro</div>
                            <select style={s.input} value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
                                {usuarios.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.nombre} ({u.rol})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div style={s.field}>
                            <div style={s.label}>Mes (YYYY-MM)</div>
                            <input style={s.input} value={mes} onChange={(e) => setMes(e.target.value)} placeholder="2026-02" />
                        </div>

                        <div style={s.field}>
                            <div style={s.label}>Tipo</div>
                            <select style={s.input} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                                <option value="aporte">Aporte mensual</option>
                                <option value="multa">Multa</option>
                                <option value="evento">Evento</option>
                            </select>
                        </div>

                        <div style={s.field}>
                            <div style={s.label}>Valor</div>
                            <input style={s.input} value={valor} onChange={(e) => setValor(e.target.value)} inputMode="numeric" />
                        </div>

                        <button style={s.btnPrimary} onClick={crearObligacion}>
                            Crear
                        </button>
                    </div>

                    <div style={{ marginTop: 12 }}>
                        <div style={s.label}>Descripción (opcional)</div>
                        <input
                            style={{ ...s.input, width: "100%" }}
                            value={descripcion}
                            onChange={(e) => setDescripcion(e.target.value)}
                            placeholder="Ej: Multa por retraso / Evento ruta domingo..."
                        />
                    </div>
                </div>

                {/* LISTA */}
                <div style={s.cardMain}>
                    <div style={s.cardTop}>
                        <div style={s.sectionTitle}>Últimas obligaciones</div>
                        <button style={s.btnReload} onClick={cargarTodo}>
                            ↻ Recargar
                        </button>
                    </div>

                    <div style={s.tableWrap}>
                        <table style={s.table}>
                            <thead>
                                <tr>
                                    <th style={s.th}>Miembro</th>
                                    <th style={s.th}>Tipo</th>
                                    <th style={s.th}>Periodo</th>
                                    <th style={s.th}>Valor</th>
                                    <th style={s.th}>Estado</th>
                                    <th style={s.th}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td style={s.td} colSpan={6}>
                                            <span style={s.muted}>No hay obligaciones todavía.</span>
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((o) => {
                                        const u = usuariosMap.get(o.usuario_id);
                                        const miembro = u?.nombre ?? o.usuario_id;
                                        const esPagado = (o.estado ?? "pendiente") === "pagado";

                                        return (
                                            <tr key={o.id}>
                                                <td style={s.td}>{miembro}</td>
                                                <td style={s.td}>{tipoLabel(o.tipo)}</td>
                                                <td style={s.tdMono}>{String(o.periodo).slice(0, 10)}</td>
                                                <td style={s.tdMono}>{moneyCOP(Number(o.valor ?? 0))}</td>
                                                <td style={s.td}>
                                                    {esPagado ? <span style={s.badgeOk}>pagado</span> : <span style={s.badgePendiente}>pendiente</span>}
                                                </td>
                                                <td style={s.td}>
                                                    {!esPagado ? (
                                                        <button style={s.btnGhost} onClick={() => marcarComoPagado(o.id)}>
                                                            Marcar como pagado
                                                        </button>
                                                    ) : (
                                                        <span style={s.small}>Pagado ✅</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </main>
        </div>
    );
}

/** 🎨 Estilo club (verde/negro + glass) */
const s: Record<string, CSSProperties> = {
    page: {
        minHeight: "100vh",
        background:
            "radial-gradient(1200px 600px at 20% 10%, rgba(47,122,58,.35), rgba(0,0,0,0) 55%), linear-gradient(180deg, #08110c, #050807)",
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
        height: 54,
        width: 54,
        objectFit: "contain",
        filter: "drop-shadow(0 10px 18px rgba(0,0,0,.35))",
        borderRadius: 12,
        background: "rgba(255,255,255,.06)",
        border: "1px solid rgba(255,255,255,.10)",
        padding: 6,
    },
    title: { fontWeight: 900, letterSpacing: 1, fontSize: 20 },
    subTitle: { opacity: 0.7, marginTop: 2, fontSize: 12 },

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
        padding: "22px 18px 40px",
    },

    pageTitle: { fontSize: 26, fontWeight: 900, marginBottom: 10 },
    link: { display: "inline-block", marginBottom: 16, color: "white", opacity: 0.9 },

    err: {
        color: "#ff6b6b",
        marginBottom: 14,
        fontWeight: 800,
        background: "rgba(198,40,40,.12)",
        border: "1px solid rgba(198,40,40,.45)",
        padding: 12,
        borderRadius: 14,
    },

    cardMain: {
        borderRadius: 22,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.40)",
        backdropFilter: "blur(14px)",
        padding: 18,
        boxShadow: "0 35px 80px rgba(0,0,0,.45)",
        marginBottom: 16,
    },

    cardTop: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
        marginBottom: 12,
    },

    sectionTitle: { fontSize: 18, fontWeight: 900, opacity: 0.95 },

    formRow: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" },
    field: { display: "flex", flexDirection: "column", gap: 6, minWidth: 210 },
    label: { fontSize: 13, opacity: 0.75 },

    input: {
        height: 42,
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,.12)",
        padding: "0 12px",
        background: "rgba(0,0,0,.25)",
        color: "white",
        outline: "none",
    },

    btnPrimary: {
        height: 44,
        borderRadius: 12,
        border: "1px solid rgba(31,122,58,.75)",
        background: "linear-gradient(180deg, rgba(31,122,58,.65), rgba(31,122,58,.35))",
        color: "white",
        padding: "0 18px",
        fontWeight: 900,
        cursor: "pointer",
    },

    btnGhost: {
        height: 38,
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,.18)",
        background: "rgba(0,0,0,.20)",
        color: "white",
        padding: "0 12px",
        cursor: "pointer",
        fontWeight: 800,
    },

    btnReload: {
        background: "rgba(31,122,58,.25)",
        border: "1px solid rgba(31,122,58,.65)",
        color: "white",
        padding: "10px 14px",
        borderRadius: 12,
        fontWeight: 900,
        cursor: "pointer",
    },

    tableWrap: {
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
        fontSize: 12,
        letterSpacing: 0.4,
        textTransform: "uppercase",
        opacity: 0.85,
        borderBottom: "1px solid rgba(255,255,255,.10)",
        background: "linear-gradient(180deg, rgba(31,122,58,.20), rgba(0,0,0,0))",
        whiteSpace: "nowrap",
    },
    td: {
        padding: "14px 14px",
        borderBottom: "1px solid rgba(255,255,255,.08)",
        verticalAlign: "top",
        whiteSpace: "nowrap",
    },
    tdMono: {
        padding: "14px 14px",
        borderBottom: "1px solid rgba(255,255,255,.08)",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        whiteSpace: "nowrap",
    },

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
    badgeOk: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "6px 12px",
        borderRadius: 12,
        background: "rgba(31,122,58,.30)",
        border: "1px solid rgba(31,122,58,.65)",
        color: "white",
        fontWeight: 900,
        textTransform: "lowercase",
    },

    footerHint: { marginTop: 10, opacity: 0.65, fontSize: 12 },
    muted: { opacity: 0.65 },
    small: { fontSize: 12, opacity: 0.75 },
};