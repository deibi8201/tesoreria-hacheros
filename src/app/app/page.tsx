"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type Perfil = {
    id: string;
    nombre: string | null;
    rol: string;
    activo: boolean;
};

export default function AppHome() {
    const router = useRouter();
    const [perfil, setPerfil] = useState<Perfil | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        async function run() {
            setError(null);

            // 1) Sesión
            const { data: auth } = await supabase.auth.getUser();
            const user = auth.user;

            if (!user) {
                router.replace("/login");
                return;
            }

            // 2) Intentar leer perfil
            const p1 = await supabase
                .from("usuarios")
                .select("id, nombre, rol, activo")
                .eq("id", user.id)
                .maybeSingle();

            if (p1.error) {
                setError("Error consultando perfil: " + p1.error.message);
                setLoading(false);
                return;
            }

            // 3) Si no existe, crear perfil (auto-perfil)
            if (!p1.data) {
                const ins = await supabase.from("usuarios").insert({
                    id: user.id,
                    nombre: user.email ?? "usuario",
                    rol: "miembro",
                    activo: true,
                });

                if (ins.error) {
                    setError("No se pudo crear perfil: " + ins.error.message);
                    setLoading(false);
                    return;
                }
            }

            // 4) Leer perfil definitivo
            const p2 = await supabase
                .from("usuarios")
                .select("id, nombre, rol, activo")
                .eq("id", user.id)
                .single();

            if (p2.error) {
                setError("Error cargando perfil: " + p2.error.message);
                setLoading(false);
                return;
            }

            const perfilFinal = p2.data as Perfil;

            if (!perfilFinal.activo) {
                setError("Tu usuario está inactivo. Contacta al tesorero.");
                setPerfil(perfilFinal);
                setLoading(false);
                return;
            }

            setPerfil(perfilFinal);
            setLoading(false);

            // 5) Redirección por rol
            if (perfilFinal.rol === "tesorero") {
                router.replace("/app/tesorero/obligaciones");
            } else {
                router.replace("/app/miembro");
            }
        }

        run();
    }, [router]);

    async function salir() {
        await supabase.auth.signOut();
        router.replace("/login");
    }

    return (
        <div style={{ padding: 40 }}>
            <h1>Panel del Club 🚴‍♂️</h1>

            {loading && <p>Cargando...</p>}

            {error && (
                <p style={{ color: "crimson" }}>
                    <b>{error}</b>
                </p>
            )}

            {!loading && perfil && (
                <>
                    <p>Bienvenido: {perfil.nombre ?? "Usuario"}</p>
                    <p>Rol: {perfil.rol}</p>
                    <button onClick={salir}>Salir</button>
                </>
            )}
        </div>
    );
}