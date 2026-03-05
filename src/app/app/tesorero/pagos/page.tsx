"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type Pago = {
    id: string;
    usuario_id: string;
    valor: number;
    fecha_pago: string;
    metodo: string | null;
    referencia: string | null;
    mes?: string | null;
    created_at?: string | null;
};

export default function PagosPage() {
    const router = useRouter();
    const [items, setItems] = useState<Pago[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        async function load() {
            const { data: auth } = await supabase.auth.getUser();
            if (!auth.user) {
                router.replace("/login");
                return;
            }

            const { data, error } = await supabase
                .from("pagos")
                .select("*")
                .order("fecha_pago", { ascending: false });

            if (error) setError(error.message);
            else setItems((data ?? []) as Pago[]);

            setLoading(false);
        }

        load();
    }, [router]);

    return (
        <div style={{ padding: 40 }}>
            <h1>Pagos 💰</h1>

            <div style={{ margin: "16px 0", display: "flex", gap: 10 }}>
                <button onClick={() => router.push("/app/tesorero/dashboard")}>← Volver</button>
            </div>

            {loading && <p>Cargando...</p>}
            {error && <p style={{ color: "crimson" }}>Error: {error}</p>}

            {!loading && !error && (
                <div style={{ overflowX: "auto" }}>
                    <table style={{ borderCollapse: "collapse", minWidth: 980 }}>
                        <thead>
                            <tr>
                                <th style={th}>Usuario ID</th>
                                <th style={th}>Valor</th>
                                <th style={th}>Fecha</th>
                                <th style={th}>Método</th>
                                <th style={th}>Referencia</th>
                                <th style={th}>Mes</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((p) => (
                                <tr key={p.id}>
                                    <td style={td}>{p.usuario_id}</td>
                                    <td style={td}>{p.valor}</td>
                                    <td style={td}>{p.fecha_pago}</td>
                                    <td style={td}>{p.metodo ?? "-"}</td>
                                    <td style={td}>{p.referencia ?? "-"}</td>
                                    <td style={td}>{p.mes ?? "-"}</td>
                                </tr>
                            ))}
                            {items.length === 0 && (
                                <tr>
                                    <td style={td} colSpan={6}>
                                        No hay pagos.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            <p style={{ marginTop: 18, opacity: 0.8 }}>
                *Luego agregamos: registrar pago, adjuntar comprobante, filtrar por mes, etc.
            </p>
        </div>
    );
}

const th: React.CSSProperties = {
    textAlign: "left",
    padding: 10,
    borderBottom: "1px solid #ddd",
};

const td: React.CSSProperties = {
    padding: 10,
    borderBottom: "1px solid #eee",
};