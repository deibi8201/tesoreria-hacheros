"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import TesoreriaTopbar from "../_components/TesoreriaTopbar";
import * as XLSX from "xlsx";

type Usuario = {
    id: string;
    nombre: string | null;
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
    created_at?: string | null;
};

type Pago = {
    id: string;
    usuario_id: string;
    fecha: string; // YYYY-MM-DD
    valor: number;
    metodo?: string | null;
    nota?: string | null;
    created_at?: string | null;
};

type Gasto = {
    id: string;
    fecha: string; // YYYY-MM-DD
    valor: number;
    concepto: string;
    detalle?: string | null;
    created_at?: string | null;
};

type ConfigClub = {
    id: string;
    banco_inicial: number | null;
    efectivo_inicial: number | null;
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

function safeNum(x: any) {
    const n = Number(x ?? 0);
    return Number.isFinite(n) ? n : 0;
}

function safeEstado(e?: string | null) {
    const x = (e ?? "pendiente").toLowerCase();
    return x === "pagado" ? "pagado" : "pendiente";
}

export default function ReportesTesoreroPage() {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");

    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [obligaciones, setObligaciones] = useState<Obligacion[]>([]);
    const [pagos, setPagos] = useState<Pago[]>([]);
    const [gastos, setGastos] = useState<Gasto[]>([]);
    const [config, setConfig] = useState<ConfigClub | null>(null);

    // Inputs de dinero inicial
    const [bancoInicialInp, setBancoInicialInp] = useState<string>("0");
    const [efectivoInicialInp, setEfectivoInicialInp] = useState<string>("0");
    const [guardandoInicial, setGuardandoInicial] = useState(false);

    async function salir() {
        await supabase.auth.signOut();
        router.replace("/login");
    }

    async function cargarTodo() {
        setLoading(true);
        setErrorMsg("");

        try {
            const { data: auth } = await supabase.auth.getUser();
            if (!auth.user) {
                router.replace("/login");
                return;
            }

            // usuarios (para mostrar nombre)
            const u = await supabase
                .from("usuarios")
                .select("id,nombre,rol,activo")
                .order("nombre", { ascending: true });

            if (u.error) throw u.error;
            setUsuarios((u.data ?? []) as Usuario[]);

            // config club (1 fila)
            const c = await supabase
                .from("configuracion")
                .select("id,banco_inicial,efectivo_inicial,created_at")
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();

            if (c.error) throw c.error;
            setConfig((c.data ?? null) as any);

            const bancoIni = safeNum(c.data?.banco_inicial);
            const efectivoIni = safeNum(c.data?.efectivo_inicial);
            setBancoInicialInp(String(bancoIni));
            setEfectivoInicialInp(String(efectivoIni));

            // obligaciones
            const o = await supabase
                .from("obligaciones")
                .select("id,usuario_id,tipo,periodo,valor,estado,descripcion,created_at")
                .order("periodo", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(5000);

            if (o.error) throw o.error;
            setObligaciones((o.data ?? []) as Obligacion[]);

            // pagos (si existe tabla)
            const p = await supabase
                .from("pagos")
                .select("id,usuario_id,fecha,valor,metodo,nota,created_at")
                .order("fecha", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(5000);

            // Si tu tabla pagos todavía no está o tiene columnas diferentes, puedes comentar esto
            if (p.error) {
                // no tronamos toda la página, solo lo mostramos
                console.warn("Pagos:", p.error.message);
                setPagos([]);
            } else {
                setPagos((p.data ?? []) as Pago[]);
            }

            // gastos (si existe tabla)
            const g = await supabase
                .from("gastos")
                .select("id,fecha,valor,concepto,detalle,created_at")
                .order("fecha", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(5000);

            if (g.error) {
                console.warn("Gastos:", g.error.message);
                setGastos([]);
            } else {
                setGastos((g.data ?? []) as Gasto[]);
            }
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error cargando reportes");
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

    const bancoInicial = safeNum(config?.banco_inicial);
    const efectivoInicial = safeNum(config?.efectivo_inicial);

    const totalPendiente = useMemo(() => {
        return obligaciones
            .filter((o) => safeEstado(o.estado) !== "pagado")
            .reduce((sum, o) => sum + safeNum(o.valor), 0);
    }, [obligaciones]);

    const totalPagado = useMemo(() => {
        return obligaciones
            .filter((o) => safeEstado(o.estado) === "pagado")
            .reduce((sum, o) => sum + safeNum(o.valor), 0);
    }, [obligaciones]);

    const totalPagos = useMemo(() => pagos.reduce((s, p) => s + safeNum(p.valor), 0), [pagos]);
    const totalGastos = useMemo(() => gastos.reduce((s, g) => s + safeNum(g.valor), 0), [gastos]);

    // saldo: inicial + pagos - gastos (lo que entra de miembros es efectivo, pero aquí sumamos pagos como entrada general)
    const saldo = useMemo(() => {
        return bancoInicial + efectivoInicial + totalPagos - totalGastos;
    }, [bancoInicial, efectivoInicial, totalPagos, totalGastos]);

    const deudaPorMiembro = useMemo(() => {
        const map = new Map<string, { usuario_id: string; nombre: string; total: number; cantidad: number }>();

        for (const o of obligaciones) {
            if (safeEstado(o.estado) === "pagado") continue;
            const u = usuariosMap.get(o.usuario_id);
            const nombre = (u?.nombre && u.nombre.trim()) ? u.nombre : o.usuario_id;

            const prev = map.get(o.usuario_id) ?? { usuario_id: o.usuario_id, nombre, total: 0, cantidad: 0 };
            prev.total += safeNum(o.valor);
            prev.cantidad += 1;
            map.set(o.usuario_id, prev);
        }

        return Array.from(map.values()).sort((a, b) => b.total - a.total);
    }, [obligaciones, usuariosMap]);

    async function guardarInicial() {
        setErrorMsg("");
        setGuardandoInicial(true);

        try {
            const b = Number(bancoInicialInp);
            const e = Number(efectivoInicialInp);

            if (!Number.isFinite(b) || b < 0) throw new Error("Banco inicial inválido");
            if (!Number.isFinite(e) || e < 0) throw new Error("Efectivo inicial inválido");

            // upsert (una sola fila). Si ya existe config, actualiza por id. Si no, crea.
            if (config?.id) {
                const { error } = await supabase
                    .from("configuracion_club")
                    .update({ banco_inicial: b, efectivo_inicial: e })
                    .eq("id", config.id);

                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from("configuracion_club")
                    .insert({ banco_inicial: b, efectivo_inicial: e });

                if (error) throw error;
            }

            await cargarTodo();
            alert("✅ Dinero inicial guardado");
        } catch (e: any) {
            setErrorMsg(e?.message ?? "Error guardando dinero inicial");
        } finally {
            setGuardandoInicial(false);
        }
    }

    function descargarExcel() {
        // Hoja 1: Resumen
        const resumenRows = [
            { item: "Banco inicial", valor: bancoInicial },
            { item: "Efectivo inicial", valor: efectivoInicial },
            { item: "Total pagos", valor: totalPagos },
            { item: "Total gastos", valor: totalGastos },
            { item: "Saldo (inicial + pagos - gastos)", valor: saldo },
            { item: "Total pendiente (obligaciones)", valor: totalPendiente },
            { item: "Total pagado (obligaciones)", valor: totalPagado },
        ].map((r) => ({ ...r, valor_cop: moneyCOP(r.valor) }));

        const wsResumen = XLSX.utils.json_to_sheet(resumenRows);

        // Hoja 2: Deuda por miembro
        const deudaRows = deudaPorMiembro.map((d) => ({
            miembro: d.nombre,
            usuario_id: d.usuario_id,
            pendientes: d.cantidad,
            total_debe: d.total,
            total_debe_cop: moneyCOP(d.total),
        }));
        const wsDeuda = XLSX.utils.json_to_sheet(deudaRows);

        // Hoja 3: Obligaciones
        const obligRows = obligaciones.map((o) => ({
            miembro: (usuariosMap.get(o.usuario_id)?.nombre ?? o.usuario_id),
            usuario_id: o.usuario_id,
            tipo: o.tipo,
            periodo: String(o.periodo).slice(0, 10),
            valor: safeNum(o.valor),
            valor_cop: moneyCOP(safeNum(o.valor)),
            estado: safeEstado(o.estado),
            descripcion: o.descripcion ?? "",
            created_at: o.created_at ?? "",
        }));
        const wsOblig = XLSX.utils.json_to_sheet(obligRows);

        // Hoja 4: Pagos
        const pagosRows = pagos.map((p) => ({
            miembro: (usuariosMap.get(p.usuario_id)?.nombre ?? p.usuario_id),
            usuario_id: p.usuario_id,
            fecha: String(p.fecha).slice(0, 10),
            valor: safeNum(p.valor),
            valor_cop: moneyCOP(safeNum(p.valor)),
            metodo: p.metodo ?? "",
            nota: p.nota ?? "",
            created_at: p.created_at ?? "",
        }));
        const wsPagos = XLSX.utils.json_to_sheet(pagosRows);

        // Hoja 5: Gastos
        const gastosRows = gastos.map((g) => ({
            fecha: String(g.fecha).slice(0, 10),
            concepto: g.concepto,
            valor: safeNum(g.valor),
            valor_cop: moneyCOP(safeNum(g.valor)),
            detalle: g.detalle ?? "",
            created_at: g.created_at ?? "",
        }));
        const wsGastos = XLSX.utils.json_to_sheet(gastosRows);

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");
        XLSX.utils.book_append_sheet(wb, wsDeuda, "Deuda por miembro");
        XLSX.utils.book_append_sheet(wb, wsOblig, "Obligaciones");
        XLSX.utils.book_append_sheet(wb, wsPagos, "Pagos");
        XLSX.utils.book_append_sheet(wb, wsGastos, "Gastos");

        XLSX.writeFile(wb, `reporte-tesoreria.xlsx`);
    }

    return (
        <div style={s.page}>
            <div style={s.bgGlow} />
            <TesoreriaTopbar subtitle="Panel Tesorería" />

            <main style={s.container}>
                <div style={s.pageTitle}>Reportes 📊</div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                    <Link href="/app/tesorero/dashboard" style={s.link}>← Volver a Dashboard</Link>

                    <button style={s.btnPrimary} onClick={descargarExcel}>
                        📥 Descargar Excel
                    </button>

                    <button style={s.btnReload} onClick={cargarTodo}>
                        ↻ Recargar datos
                    </button>

                    <button style={s.btnSalir} onClick={salir}>
                        ⛔ Salir
                    </button>
                </div>

                {!!errorMsg && <div style={s.err}>{errorMsg}</div>}
                {loading && <div style={s.cardMain}><div style={s.small}>Cargando...</div></div>}

                {!loading && (
                    <>
                        {/* FORM DINERO INICIAL (ESTO ES LO QUE SE TE BORRÓ) */}
                        <div style={s.cardMain}>
                            <div style={s.sectionTitle}>Dinero inicial (entrega de tesorero anterior)</div>

                            <div style={s.formRow}>
                                <div style={s.field}>
                                    <div style={s.label}>Banco inicial</div>
                                    <input
                                        style={s.input}
                                        value={bancoInicialInp}
                                        onChange={(e) => setBancoInicialInp(e.target.value)}
                                        inputMode="numeric"
                                        placeholder="0"
                                    />
                                </div>

                                <div style={s.field}>
                                    <div style={s.label}>Efectivo inicial</div>
                                    <input
                                        style={s.input}
                                        value={efectivoInicialInp}
                                        onChange={(e) => setEfectivoInicialInp(e.target.value)}
                                        inputMode="numeric"
                                        placeholder="0"
                                    />
                                </div>

                                <button
                                    style={{ ...s.btnPrimary, opacity: guardandoInicial ? 0.6 : 1 }}
                                    onClick={guardarInicial}
                                    disabled={guardandoInicial}
                                >
                                    💾 {guardandoInicial ? "Guardando..." : "Guardar inicial"}
                                </button>
                            </div>

                            <div style={s.footerHint}>
                                * Esto no es por mes: es el dinero con el que se inició al recibir la tesorería.
                            </div>
                        </div>

                        {/* KPIS */}
                        <div style={s.grid4}>
                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Banco inicial</div>
                                <div style={s.kpiValue}>{moneyCOP(bancoInicial)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Efectivo inicial</div>
                                <div style={s.kpiValue}>{moneyCOP(efectivoInicial)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Saldo (inicial + pagos - gastos)</div>
                                <div style={s.kpiValue}>{moneyCOP(saldo)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Total pendiente (obligaciones)</div>
                                <div style={s.kpiValue}>{moneyCOP(totalPendiente)}</div>
                            </div>
                        </div>

                        <div style={s.grid2}>
                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Total pagado (obligaciones)</div>
                                <div style={s.kpiValue}>{moneyCOP(totalPagado)}</div>
                            </div>

                            <div style={s.kpiCard}>
                                <div style={s.kpiLabel}>Filas para Excel</div>
                                <div style={{ fontWeight: 900, fontSize: 18, lineHeight: 1.6 }}>
                                    Obligaciones: {obligaciones.length}<br />
                                    Pagos: {pagos.length}<br />
                                    Gastos: {gastos.length}
                                </div>
                            </div>
                        </div>

                        <div style={s.footerHint}>
                            * El Excel se genera con 5 pestañas: Resumen, Deuda por miembro, Obligaciones, Pagos, Gastos.
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}

/** 🎨 estilos */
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

    container: {
        position: "relative",
        zIndex: 2,
        maxWidth: 1200,
        margin: "0 auto",
        padding: "22px 18px 40px",
    },

    pageTitle: { fontSize: 30, fontWeight: 900, marginBottom: 10 },

    link: {
        display: "inline-block",
        color: "white",
        opacity: 0.92,
        textDecoration: "none",
        border: "1px solid rgba(255,255,255,.14)",
        background: "rgba(0,0,0,.20)",
        padding: "12px 14px",
        borderRadius: 14,
        fontWeight: 900,
    },

    btnPrimary: {
        height: 46,
        borderRadius: 14,
        border: "1px solid rgba(31,122,58,.75)",
        background: "linear-gradient(180deg, rgba(31,122,58,.65), rgba(31,122,58,.35))",
        color: "white",
        padding: "0 16px",
        fontWeight: 900,
        cursor: "pointer",
    },

    btnReload: {
        height: 46,
        borderRadius: 14,
        border: "1px solid rgba(31,122,58,.65)",
        background: "rgba(31,122,58,.22)",
        color: "white",
        padding: "0 16px",
        fontWeight: 900,
        cursor: "pointer",
    },

    btnSalir: {
        height: 46,
        borderRadius: 14,
        background: "#b32626",
        border: "1px solid rgba(255,255,255,.10)",
        color: "white",
        padding: "0 16px",
        fontWeight: 900,
        cursor: "pointer",
    },

    err: {
        color: "#ff6b6b",
        marginBottom: 14,
        fontWeight: 900,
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

    sectionTitle: { fontSize: 18, fontWeight: 900, opacity: 0.95, marginBottom: 12 },

    formRow: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" },
    field: { display: "flex", flexDirection: "column", gap: 6, minWidth: 240 },
    label: { fontSize: 13, opacity: 0.75 },

    input: {
        height: 44,
        borderRadius: 14,
        border: "1px solid rgba(255,255,255,.12)",
        padding: "0 12px",
        background: "rgba(0,0,0,.25)",
        color: "white",
        outline: "none",
    },

    grid4: {
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        marginBottom: 12,
    },

    grid2: {
        display: "grid",
        gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
        marginBottom: 12,
    },

    kpiCard: {
        borderRadius: 22,
        border: "1px solid rgba(255,255,255,.10)",
        background: "rgba(0,0,0,.30)",
        padding: 18,
        boxShadow: "0 18px 50px rgba(0,0,0,.30)",
    },

    kpiLabel: { fontSize: 14, opacity: 0.72, marginBottom: 10 },
    kpiValue: { fontSize: 34, fontWeight: 900 },

    footerHint: { marginTop: 6, opacity: 0.65, fontSize: 12 },
    small: { fontSize: 12, opacity: 0.75 },
};