"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Props = {
    subtitle?: string;
};

export default function TesoreriaTopbar({ subtitle = "Panel Tesorería" }: Props) {
    const pathname = usePathname();
    const router = useRouter();

    async function salir() {
        await supabase.auth.signOut();
        router.replace("/login");
    }

    const isActive = (href: string) =>
        pathname === href || pathname.startsWith(href + "/");

    return (
        <div style={s.wrap}>
            <header style={s.header}>
                <div style={s.brand}>
                    <img src="/logo.png" alt="Hacheros" style={s.logo} />
                    <div>
                        <div style={s.title}>HACHEROS MOUNTAIN BIKE</div>
                        <div style={s.subTitle}>{subtitle}</div>
                    </div>
                </div>

                <div style={s.actions}>
                    <Link
                        href="/app/tesorero/dashboard"
                        style={isActive("/app/tesorero/dashboard") ? s.navBtnActive : s.navBtn}
                    >
                        📊 Dashboard
                    </Link>

                    <Link
                        href="/app/tesorero/obligaciones"
                        style={isActive("/app/tesorero/obligaciones") ? s.navBtnActive : s.navBtn}
                    >
                        📌 Obligaciones
                    </Link>

                    <Link
                        href="/app/tesorero/reportes"
                        style={isActive("/app/tesorero/reportes") ? s.navBtnActive : s.navBtn}
                    >
                        📈 Reportes
                    </Link>

                    <button onClick={salir} style={s.btnSalir}>
                        ⛔ Salir
                    </button>
                </div>
            </header>
        </div>
    );
}

const s: Record<string, React.CSSProperties> = {
    wrap: {
        position: "sticky",
        top: 0,
        zIndex: 50,
    },

    header: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 14,
        padding: "16px 22px",
        borderBottom: "2px solid rgba(31,122,58,.75)",
        background: "linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.20))",
        backdropFilter: "blur(10px)",
    },

    brand: { display: "flex", alignItems: "center", gap: 14 },

    logo: {
        height: 48,
        width: 48,
        objectFit: "contain",
        filter: "drop-shadow(0 10px 18px rgba(0,0,0,.35))",
        borderRadius: 12,
        background: "rgba(255,255,255,.06)",
        border: "1px solid rgba(255,255,255,.10)",
        padding: 6,
    },

    title: { fontWeight: 900, letterSpacing: 1, fontSize: 18 },
    subTitle: { opacity: 0.7, marginTop: 2, fontSize: 12 },

    actions: {
        display: "flex",
        gap: 10,
        alignItems: "center",
        flexWrap: "wrap",
        justifyContent: "flex-end",
    },

    navBtn: {
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(255,255,255,.14)",
        background: "rgba(0,0,0,.18)",
        color: "white",
        textDecoration: "none",
        fontWeight: 900,
        opacity: 0.9,
    },

    navBtnActive: {
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "10px 12px",
        borderRadius: 12,
        border: "1px solid rgba(31,122,58,.75)",
        background: "linear-gradient(180deg, rgba(31,122,58,.55), rgba(31,122,58,.25))",
        color: "white",
        textDecoration: "none",
        fontWeight: 900,
        opacity: 1,
        boxShadow: "0 10px 22px rgba(0,0,0,.25)",
    },

    btnSalir: {
        background: "#b32626",
        border: "1px solid rgba(255,255,255,.10)",
        color: "white",
        padding: "10px 14px",
        borderRadius: 12,
        fontWeight: 900,
        cursor: "pointer",
        boxShadow: "0 10px 22px rgba(0,0,0,.35)",
    },
};