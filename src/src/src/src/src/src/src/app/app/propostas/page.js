"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

const STATUS_LABEL = {
  rascunho: "Rascunho",
  enviada: "Enviada",
  aprovada: "Aprovada",
  recusada: "Recusada",
};

const STATUS_COR = {
  rascunho: "#9ca3af",
  enviada: "#60a5fa",
  aprovada: "#4ade80",
  recusada: "#f87171",
};

export default function Propostas() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [lista, setLista] = useState([]);

  useEffect(() => {
    async function carregar() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }
      const { data } = await supabase
        .from("propostas")
        .select("id, cliente_nome, tipo_sistema, kwp, preco_total, status, criado_em")
        .order("criado_em", { ascending: false });
      setLista(data || []);
      setCarregando(false);
    }
    carregar();
  }, [router]);

  return (
    <AppShell>
      <main style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Propostas</h1>
          <Link
            href="/app/propostas/novo"
            className="px-4 py-2 rounded-lg text-sm font-semibold"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            + Nova proposta
          </Link>
        </div>

        {carregando ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Carregando...
          </p>
        ) : lista.length === 0 ? (
          <div className="card p-6 text-sm" style={{ color: "var(--muted)" }}>
            Nenhuma proposta ainda. Clique em "Nova proposta" para comecar.
          </div>
        ) : (
          <div className="card" style={{ overflow: "hidden" }}>
            {lista.map((p) => (
              <Link
                key={p.id}
                href={"/app/propostas/" + p.id}
                className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: "1px solid var(--border)" }}
              >
                <div>
                  <p className="font-semibold text-sm">{p.cliente_nome}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {p.tipo_sistema} {p.kwp ? "- " + p.kwp + " kWp" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold">
                    {p.preco_total
                      ? "R$ " + Number(p.preco_total).toLocaleString("pt-BR")
                      : "-"}
                  </span>
                  <span
                    className="text-xs px-2 py-1 rounded-full font-semibold"
                    style={{
                      background: STATUS_COR[p.status] || "#9ca3af",
                      color: "#0a0a0a",
                    }}
                  >
                    {STATUS_LABEL[p.status] || p.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </AppShell>
  );
}
