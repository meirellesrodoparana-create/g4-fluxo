"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

function diasNaEtapa(data) {
  if (!data) return null;
  const ms = Date.now() - new Date(data).getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

export default function PortalIntegrador() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [projetos, setProjetos] = useState([]);
  const [cobrancasPendentes, setCobrancasPendentes] = useState([]);
  const [notificacoes, setNotificacoes] = useState([]);
  const [erro, setErro] = useState("");

  useEffect(() => {
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push("/login"); return; }
      const { data: perfilRow } = await supabase
        .from("usuarios")
        .select("id, tipo, empresa_id")
        .eq("id", session.user.id)
        .single();
      setPerfil(perfilRow || null);
      if (perfilRow?.tipo !== "empresa" || !perfilRow?.empresa_id) {
        setCarregando(false);
        return;
      }
      const { data: ps, error: e1 } = await supabase
        .from("projetos")
        .select("id, codigo, nome, cliente_nome, status_id, entrou_etapa_em, arquivado, etapas:status_id (nome, cor, prazo_dias)")
        .eq("empresa_id", perfilRow.empresa_id)
        .eq("arquivado", false)
        .order("criado_em", { ascending: false });
      if (e1) setErro(e1.message);
      setProjetos(ps || []);

      const idsProjetos = (ps || []).map((p) => p.id);
      if (idsProjetos.length) {
        const [{ data: cob }, { data: notif }] = await Promise.all([
          supabase.from("cobrancas").select("*").in("projeto_id", idsProjetos).eq("status", "pendente"),
          supabase.from("notificacoes").select("*").in("projeto_id", idsProjetos).order("criado_em", { ascending: false }).limit(15),
        ]);
        setCobrancasPendentes(cob || []);
        setNotificacoes(notif || []);
      }
      setCarregando(false);
    }
    carregar();
  }, [router]);

  if (carregando) return <AppShell><main style={{ padding: 24 }}>Carregando...</main></AppShell>;

  if (perfil?.tipo !== "empresa") {
    return (
      <AppShell>
        <main style={{ padding: 24, maxWidth: 640, margin: "0 auto" }}>
          <h1 className="text-2xl font-bold mb-4">Portal do Integrador</h1>
          <div className="card p-6 text-sm" style={{ color: "var(--muted)" }}>
            Esta area e exclusiva para contas de integrador (empresa parceira).
          </div>
        </main>
      </AppShell>
    );
  }

  const cobrancaPorProjeto = {};
  cobrancasPendentes.forEach((c) => { cobrancaPorProjeto[c.projeto_id] = c; });

  return (
    <AppShell>
      <main style={{ padding: 24, maxWidth: 820, margin: "0 auto" }}>
        <h1 className="text-2xl font-bold mb-1">Portal do Integrador</h1>
        <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
          Acompanhe seus projetos, pendencias, documentos e cobrancas.
        </p>
        {erro && <p className="text-sm mb-4" style={{ color: "#f87171" }}>{erro}</p>}

        <div className="space-y-3 mb-8">
          {projetos.length === 0 && (
            <div className="card p-6 text-sm" style={{ color: "var(--muted)" }}>Nenhum projeto ainda.</div>
          )}
          {projetos.map((p) => {
            const dias = diasNaEtapa(p.entrou_etapa_em);
            const prazo = p.etapas?.prazo_dias;
            const atraso = prazo != null && dias != null && dias > prazo;
            const cob = cobrancaPorProjeto[p.id];
            return (
              <Link key={p.id} href={`/app/integrador/${p.id}`} className="card p-4 flex items-center justify-between" style={{ display: "flex" }}>
                <div>
                  <div className="font-semibold text-sm">#{p.codigo} — {p.cliente_nome || p.nome}</div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span
                      className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                      style={{ background: p.etapas?.cor || "#7c9eff", color: "#0b0b0b" }}
                    >
                      {p.etapas?.nome || p.status_id}
                    </span>
                    {atraso && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={{ background: "#f87171", color: "#1a0000" }}>
                        Em atraso ({dias}d)
                      </span>
                    )}
                    {cob && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={{ background: "#fbbf24", color: "#1a0000" }}>
                        Cobranca pendente: R$ {Number(cob.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    )}
                  </div>
                </div>
                <span style={{ color: "var(--muted)" }}>›</span>
              </Link>
            );
          })}
        </div>

        <h2 className="font-semibold text-sm mb-2">Notificacoes recentes</h2>
        <div className="card p-4 space-y-2">
          {notificacoes.length === 0 && <div className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma notificacao enviada ainda.</div>}
          {notificacoes.map((n) => (
            <div key={n.id} className="text-xs flex justify-between" style={{ color: "var(--muted)" }}>
              <span>{n.mensagem}</span>
              <span style={{ color: n.status === "enviado" ? "var(--accent)" : "#f87171" }}>{n.status}</span>
            </div>
          ))}
        </div>
      </main>
    </AppShell>
  );
}
