"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import TesoreriaTopbar from "../_components/TesoreriaTopbar";

type Perfil = {
    id: string;
    nombre: string | null;
    rol: string;
    activo: boolean;
};

type Usuario = {
    id: string;
    nombre: string;
    rol: string;
    activo: boolean;
};

type Obligacion = {
    id: string;
    usuario_id: string;
    tipo: string; // aporte | multa | evento
    periodo: string; // YYYY-MM-DD
    valor: number;
    estado: string; // pendiente | pagado
    descripcion?: string | null;
    created_at?: string | null;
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

function ymFromPeriodo(periodo: string) {
    return String(periodo || "").slice(0, 7);
}

function safeEstado(e?: string | null) {
    const x = (e ?? "pendiente").toLowerCase();
    return x === "pagado" ? "pagado" : "pendiente";
}

function nowYYYYMM() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

function lastNMonthsFrom(ym: string, n: number) {
    // ym: "2026-03"
    const out: string[] = [];
    const [yy, mm] = ym.split("-");
    const d = new Date(Number(yy), Number(mm) - 1, 1);
    for (let i = 0; i < n; i++) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        out.unshift(`${y}-${m}`);
        d.setMonth(d.getMonth() - 1);
    }
    return out;
}

export default function DashboardTesoreroPage() {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");

    const [perfil, setPerfil] = useState<Perfil | null>(null);
    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [items, setItems] = useState<Obligacion[]>([]);

    const [mesSel, setMesSel] = useState<string>(() => nowYYYYMM());

    async function salir() {
        await supabase.auth.signOut();
        router.replace("/login");
    }

    async function cargar() {
        setLoading(true);
        setErrorMsg("");

        try {
            // 1) Debe estar logueado
            const { data: auth } = await supabase.auth.getUser();
            if (!auth.user) {
                router.replace("/login");
                return;
            }

            // 2) Perfil (para asegurar rol tesorero)
            const p = await supabase
                .from("usuarios")
                .select("id,nombre,rol,activo")
                .eq("id", auth.user.id)
                .maybeSingle();

            // logs útiles si algo falla
            console.log("AUTH USER:", auth.user);
            console.log("PERFIL DB:", p.data, p.error);

            if (p.error) throw p.error;
            if (!p.data) throw new Error("No existe tu perfil en usuarios (RLS o registro faltante).");

            const perfilDb = p.data as Perfil;

            if (!perfilDb.activo) {
                throw new Error("Tu usuario está inactivo. Contacta al administrador.");
            }

            if (String(perfilDb.rol || "").toLowerCase().trim() !== "tesorero") {
                // Solo redirige si realmente no es tesorero
                router.replace("/app/miembro");
                return;
            }

            setPerfil(perfilDb);

            // 3) Usuarios activos (para nombres)
            const u = await supabase
                .from("usuarios")
                .select("id,nombre,rol,activo")
                .eq("activo", true)
                .order("nombre", { ascending: true });

            if (u.error) throw u.error;
            setUsuarios((u.data ?? []) as Usuario[]);

            // 4) Obligaciones (carga amplia; si crece mucho, luego optimizamos)
            const o = await supabase
                .from("obligaciones")
                .select("id,usuario_id,tipo,periodo,valor,estado,descripcion,created_at")
                .order("periodo", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(2000);

            if (o.error) throw o.error;
            setItems((o.data ?? []) as Obligacion[]);
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error cargando dashboard");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const usuariosMap = useMemo(() => {
        const m = new Map<string, Usuario>();
        usuarios.forEach((u) => m.set(u.id, u));
        return m;
    }, [usuarios]);

    // KPIs generales
    const totalPendiente = useMemo(() => {
        return items
            .filter((o) => safeEstado(o.estado) !== "pagado")
            .reduce((sum, o) => sum + Number(o.valor ?? 0), 0);
    }, [items]);

    const totalPagadoMes = useMemo(() => {
        return items
            .filter((o) => ymFromPeriodo(o.periodo) === mesSel && safeEstado(o.estado) === "pagado")
            .reduce((sum, o) => sum + Number(o.valor ?? 0), 0);
    }, [items, mesSel]);

    const totalPendienteMes = useMemo(() => {
        return items
            .filter((o) => ymFromPeriodo(o.periodo) === mesSel && safeEstado(o.estado) !== "pagado")
            .reduce((sum, o) => sum + Number(o.valor ?? 0), 0);
    }, [items, mesSel]);

    // Recaudo por tipo (pagado) - mes seleccionado
    const pagadoPorTipoMes = useMemo(() => {
        const base = { aporte: 0, multa: 0, evento: 0, otro: 0 };
        for (const o of items) {
            if (ymFromPeriodo(o.periodo) !== mesSel) continue;
            if (safeEstado(o.estado) !== "pagado") continue;

            const t = (o.tipo ?? "otro").toLowerCase();
            const key = t === "aporte" || t === "multa" || t === "evento" ? t : "otro";
            // @ts-ignore
            base[key] += Number(o.valor ?? 0);
        }
        return base;
    }, [items, mesSel]);

    // Top morosos (pendiente total por usuario) — global
    const topMorosos = useMemo(() => {
        const map = new Map<
            string,
            { usuario_id: string; nombre: string; total: number; cantidad: number }
        >();

        for (const o of items) {
            if (safeEstado(o.estado) === "pagado") continue;

            const u = usuariosMap.get(o.usuario_id);
            const nombre = u?.nombre ?? o.usuario_id;

            const prev =
                map.get(o.usuario_id) ?? { usuario_id: o.usuario_id, nombre, total: 0, cantidad: 0 };

            prev.total += Number(o.valor ?? 0);
            prev.cantidad += 1;
            map.set(o.usuario_id, prev);
        }

        return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 5);
    }, [items, usuariosMap]);

    // Evolución 6 meses (tomando como “mes actual” el mes seleccionado)
    const meses = useMemo(() => lastNMonthsFrom(mesSel, 6), [mesSel]);

    const serie6m = useMemo(() => {
        return meses.map((ym) => {
            let pagado = 0;
            let pendiente = 0;

            for (const o of items) {
                if (ymFromPeriodo(o.periodo) !== ym) continue;
                if (safeEstado(o.estado) === "pagado") pagado += Number(o.valor ?? 0);
                else pendiente += Number(o.valor ?? 0);
            }

            return { ym, pagado, pendiente };
        });
    }, [items, meses]);

    const maxBar = useMemo(() => {
        return Math.max(1, ...serie6m.map((x) => Math.max(x.pagado, x.pendiente)));
    }, [serie6m]);

    return (
        <div style={s.page}>
            <div style={s.bgGlow} />

            {/* Topbar del tesorero */}
            <TesoreriaTopbar subtitle="Panel Tesorería" />

            <main style={s.container}>
                <div style={s.pageTitle}>Dashboard 💰</div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <div style={{ ...s.kpiLabel, marginBottom: 0 }}>Mes</div>
                        <input
                            style={{ ...s.input, width: 120 }}
                            value={mesSel}
                            onChange={(e) => setMesSel(e.target.value)}
                            placeholder="2026-03"
                        />
                        <button onClick={cargar} style={s.btnReload}>
                            ↻ Recargar
                        </button>
                        
                    </div>
                </div>

                {loading && (
                    <div style={s.cardMain}>
                        <div style={s.small}>Cargando...</div>
                    </div>
                )}

                {!!errorMsg && <div style={s.err}>{errorMsg}</div>}

                {!loading && !errorMsg && perfil && (
                    <>
                        {/* KPIs */}
                        <div style={s.grid3}>
                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Deuda total pendiente</div>
                                <div style={s.kpiValue}>{moneyCOP(totalPendiente)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Recaudado ({mesSel})</div>
                                <div style={s.kpiValue}>{moneyCOP(totalPagadoMes)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Pendiente ({mesSel})</div>
                                <div style={s.kpiValue}>{moneyCOP(totalPendienteMes)}</div>
                            </div>
                        </div>

                        {/* Recaudo por tipo */}
                        <div style={s.cardMain}>
                            <div style={s.cardTop}>
                                <div style={s.sectionTitle}>Recaudo por tipo (pagado en {mesSel})</div>
                            </div>

                            <div style={s.grid4}>
                                <TipoBox title="Aporte" value={pagadoPorTipoMes.aporte} />
                                <TipoBox title="Multa" value={pagadoPorTipoMes.multa} />
                                <TipoBox title="Evento" value={pagadoPorTipoMes.evento} />
                                <TipoBox title="Otro" value={pagadoPorTipoMes.otro} />
                            </div>

                            <div style={s.footerHint}>
                                * Se calcula con obligaciones del <b>mes seleccionado</b> cuyo estado es <b>pagado</b>.
                            </div>
                        </div>

                        {/* Top morosos + evolución */}
                        <div style={s.grid2}>
                            <div style={s.cardMain}>
                                <div style={s.cardTop}>
                                    <div style={s.sectionTitle}>Top 5 morosos</div>
                                </div>

                                {topMorosos.length === 0 ? (
                                    <div style={s.small}>No hay morosos 🎉</div>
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
                                                {topMorosos.map((r) => (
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
                            </div>

                            <div style={s.cardMain}>
                                <div style={s.cardTop}>
                                    <div style={s.sectionTitle}>Evolución (últimos 6 meses)</div>
                                </div>

                                <div style={{ display: "grid", gap: 10 }}>
                                    {serie6m.map((m) => (
                                        <div key={m.ym} style={s.rowChart}>
                                            <div style={s.rowChartLabel}>{m.ym}</div>

                                            <div style={s.rowBars}>
                                                <div style={s.barBlock}>
                                                    <div style={s.barLegend}>Pagado</div>
                                                    <div style={s.barBg}>
                                                        <div
                                                            style={{
                                                                ...s.barFillOk,
                                                                width: `${(m.pagado / maxBar) * 100}%`,
                                                            }}
                                                        />
                                                    </div>
                                                    <div style={s.barValue}>{moneyCOP(m.pagado)}</div>
                                                </div>

                                                <div style={s.barBlock}>
                                                    <div style={s.barLegend}>Pendiente</div>
                                                    <div style={s.barBg}>
                                                        <div
                                                            style={{
                                                                ...s.barFillPend,
                                                                width: `${(m.pendiente / maxBar) * 100}%`,
                                                            }}
                                                        />
                                                    </div>
                                                    <div style={s.barValue}>{moneyCOP(m.pendiente)}</div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div style={s.footerHint}>
                                    * Toma obligaciones agrupadas por <b>periodo</b> (YYYY-MM).
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}

function TipoBox({ title, value }: { title: string; value: number }) {
    return (
        <div style={s.tipoBox}>
            <div style={s.kpiLabel}>{title}</div>
            <div style={{ ...s.kpiValue, fontSize: 20 }}>{moneyCOP(value)}</div>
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

    btnReload: {
        background: "rgba(31,122,58,.25)",
        border: "1px solid rgba(31,122,58,.65)",
        color: "white",
        padding: "12px 14px",
        borderRadius: 12,
        fontWeight: 900,
        cursor: "pointer",
    },

    input: {
        height: 42,
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,.12)",
        padding: "0 12px",
        background: "rgba(0,0,0,.25)",
        color: "white",
        outline: "none",
    },

    container: {
        position: "relative",
        zIndex: 2,
        maxWidth: 1200,
        margin: "0 auto",
        padding: "18px 18px 40px",
    },

    pageTitle: { fontSize: 26, fontWeight: 900, marginBottom: 10 },

    link: {
        display: "inline-block",
        color: "white",
        opacity: 0.9,
        textDecoration: "none",
        border: "1px solid rgba(255,255,255,.14)",
        background: "rgba(0,0,0,.20)",
        padding: "10px 12px",
        borderRadius: 12,
        fontWeight: 800,
    },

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

    grid3: {
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        marginBottom: 16,
    },

    grid2: {
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
    },

    grid4: {
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    },

    kpiCard: {
        borderRadius: 18,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.28)",
        padding: 16,
    },

    tipoBox: {
        borderRadius: 16,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.22)",
        padding: 14,
    },

    kpiLabel: { fontSize: 13, opacity: 0.75, marginBottom: 8 },
    kpiValue: { fontSize: 28, fontWeight: 900 },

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
        minWidth: 540,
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

    rowChart: {
        border: "1px solid rgba(255,255,255,.10)",
        borderRadius: 16,
        padding: 12,
        background: "rgba(0,0,0,.22)",
    },
    rowChartLabel: { fontWeight: 900, marginBottom: 10, opacity: 0.9 },

    rowBars: { display: "grid", gap: 10 },
    barBlock: {
        display: "grid",
        gridTemplateColumns: "80px 1fr 130px",
        gap: 10,
        alignItems: "center",
    },
    barLegend: { opacity: 0.8, fontSize: 12, fontWeight: 800 },
    barBg: {
        height: 12,
        borderRadius: 999,
        background: "rgba(255,255,255,.08)",
        border: "1px solid rgba(255,255,255,.10)",
        overflow: "hidden",
    },
    barFillOk: {
        height: "100%",
        borderRadius: 999,
        background: "linear-gradient(90deg, rgba(31,122,58,.9), rgba(31,122,58,.35))",
    },
    barFillPend: {
        height: "100%",
        borderRadius: 999,
        background: "linear-gradient(90deg, #f3d37a, #d9b34d)",
    },
    barValue: { textAlign: "right", fontWeight: 900, fontSize: 12, opacity: 0.95 },

    footerHint: { marginTop: 10, opacity: 0.65, fontSize: 12 },
    small: { fontSize: 12, opacity: 0.75 },
};