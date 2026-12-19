"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

const btn = {
  padding: "8px 12px",
  borderRadius: 8,
  fontSize: 12,
  fontWeight: 600,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text)",
  cursor: "pointer",
};
const btnPrimario = { ...btn, background: "var(--accent)", color: "var(--bg)", border: "none" };

export default function IntegradorDetalheClient({ id }) {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [projeto, setProjeto] = useState(null);
  const [etapaAtual, setEtapaAtual] = useState(null);
  const [anexos, setAnexos] = useState([]);
  const [cobrancas, setCobrancas] = useState([]);
  const [notificacoes, setNotificacoes] = useState([]);
  const [acao, setAcao] = useState("");
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");

  async function carregar() {
    const { data: p, error: e1 } = await supabase
      .from("projetos")
      .select("id, codigo, nome, cliente_nome, status_id, condicoes, etapas:status_id (id, nome, cor, campos)")
      .eq("id", id)
      .single();
    if (e1) { setErro(e1.message); setCarregando(false); return; }
    setProjeto(p);
    setEtapaAtual(p?.etapas || null);

    const [{ data: anx }, { data: cob }, { data: notif }] = await Promise.all([
      supabase.from("anexos").select("*").eq("projeto_id", id).order("criado_em", { ascending: false }),
      supabase.from("cobrancas").select("*").eq("projeto_id", id).order("criado_em", { ascending: false }),
      supabase.from("notificacoes").select("*").eq("projeto_id", id).order("criado_em", { ascending: false }),
    ]);
    setAnexos(anx || []);
    setCobrancas(cob || []);
    setNotificacoes(notif || []);
    setCarregando(false);
  }

  useEffect(() => { carregar(); }, [id]);

  async function abrirAnexo(a) {
    const { data, error } = await supabase.storage.from("anexos-projetos").createSignedUrl(a.storage_path, 3600);
    if (error) { setErro(error.message); return; }
    window.open(data.signedUrl, "_blank");
  }

  async function gerarDocumento(tipo) {
    setAcao(`doc_${tipo}`); setAviso(""); setErro("");
    const resp = await fetch("/api/gerar-documento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projeto_id: id, tipo }),
    });
    const corpo = await resp.json().catch(() => ({}));
    setAcao("");
    if (!resp.ok || corpo.erro) { setErro(corpo.erro || "falha ao gerar documento"); return; }
    setAviso("Documento gerado. Revise antes de usar — e um rascunho da IA.");
    carregar();
  }

  async function gerarCobranca() {
    setAcao("cobranca"); setAviso(""); setErro("");
    const resp = await fetch("/api/cobranca", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projeto_id: id }),
    });
    const corpo = await resp.json().catch(() => ({}));
    setAcao("");
    if (!resp.ok || corpo.erro) { setErro(corpo.erro || "falha ao gerar cobranca"); return; }
    if (corpo.cobranca?.stripe_checkout_url) window.open(corpo.cobranca.stripe_checkout_url, "_blank");
    else if (corpo.aviso) setAviso(corpo.aviso);
    carregar();
  }

  async function reenviarNotificacao() {
    setAcao("notificar"); setAviso(""); setErro("");
    const resp = await fetch("/api/notificar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projeto_id: id }),
    });
    const corpo = await resp.json().catch(() => ({}));
    setAcao("");
    if (!resp.ok || corpo.erro) { setErro(corpo.erro || "falha ao notificar"); return; }
    setAviso(corpo.ok ? "Notificacao enviada." : corpo.aviso || "Nao foi possivel enviar.");
    carregar();
  }

  if (carregando) return <AppShell><main style={{ padding: 24 }}>Carregando...</main></AppShell>;
  if (!projeto) return <AppShell><main style={{ padding: 24 }}>Projeto nao encontrado.</main></AppShell>;

  const camposEtapa = etapaAtual?.campos || [];
  const condicoesEtapa = projeto.condicoes?.[etapaAtual?.id] || {};
  const pendencias = camposEtapa.filter((c) => !condicoesEtapa[c.id]);

  return (
    <AppShell>
      <main style={{ padding: 24, maxWidth: 820, margin: "0 auto" }}>
        <Link href="/app/integrador" className="text-xs" style={{ color: "var(--muted)" }}>← Voltar</Link>
        <h1 className="text-2xl font-bold mt-2 mb-1">#{projeto.codigo} — {projeto.cliente_nome || projeto.nome}</h1>
        <span
          className="text-[11px] px-2 py-0.5 rounded-full font-semibold inline-block mb-6"
          style={{ background: etapaAtual?.cor || "#7c9eff", color: "#0b0b0b" }}
        >
          {etapaAtual?.nome || projeto.status_id}
        </span>

        {erro && <p className="text-sm mb-4" style={{ color: "#f87171" }}>{erro}</p>}
        {aviso && <p className="text-sm mb-4" style={{ color: "var(--accent)" }}>{aviso}</p>}

        {pendencias.length > 0 && (
          <div className="card p-4 mb-6">
            <h2 className="font-semibold text-sm mb-2">Pendencias desta etapa</h2>
            <ul className="text-xs space-y-1" style={{ color: "var(--muted)" }}>
              {pendencias.map((c) => <li key={c.id}>• {c.label}</li>)}
            </ul>
          </div>
        )}

        <div className="card p-4 mb-6">
          <h2 className="font-semibold text-sm mb-3">Documentos</h2>
          <div className="flex gap-2 mb-3 flex-wrap">
            <button style={btn} disabled={acao === "doc_memorial"} onClick={() => gerarDocumento("memorial")}>
              {acao === "doc_memorial" ? "Gerando..." : "Gerar memorial (IA)"}
            </button>
            <button style={btn} disabled={acao === "doc_procuracao"} onClick={() => gerarDocumento("procuracao")}>
              {acao === "doc_procuracao" ? "Gerando..." : "Gerar procuracao (IA)"}
            </button>
          </div>
          <div className="space-y-1">
            {anexos.length === 0 && <div className="text-xs" style={{ color: "var(--muted)" }}>Nenhum anexo ainda.</div>}
            {anexos.map((a) => (
              <button key={a.id} onClick={() => abrirAnexo(a)} className="text-xs flex items-center gap-2 w-full text-left" style={{ color: "var(--text)" }}>
                <span>{a.gerado_por_ia ? "🤖" : "📎"}</span>
                <span>{a.nome}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm">Cobrancas</h2>
            <button style={btnPrimario} disabled={acao === "cobranca"} onClick={gerarCobranca}>
              {acao === "cobranca" ? "Gerando..." : "Gerar cobranca"}
            </button>
          </div>
          <div className="space-y-1">
            {cobrancas.length === 0 && <div className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma cobranca ainda.</div>}
            {cobrancas.map((c) => (
              <div key={c.id} className="text-xs flex items-center justify-between">
                <span>R$ {Number(c.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} ({c.kwp} kWp)</span>
                <span style={{ color: c.status === "pago" ? "var(--accent)" : c.status === "erro" ? "#f87171" : "var(--muted)" }}>
                  {c.status}
                </span>
                {c.stripe_checkout_url && c.status === "pendente" && (
                  <a href={c.stripe_checkout_url} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>pagar</a>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm">Notificacoes</h2>
            <button style={btn} disabled={acao === "notificar"} onClick={reenviarNotificacao}>
              {acao === "notificar" ? "Enviando..." : "Reenviar no WhatsApp"}
            </button>
          </div>
          <div className="space-y-1">
            {notificacoes.length === 0 && <div className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma notificacao ainda.</div>}
            {notificacoes.map((n) => (
              <div key={n.id} className="text-xs flex justify-between" style={{ color: "var(--muted)" }}>
                <span>{n.mensagem}</span>
                <span>{n.status}</span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </AppShell>
  );
}
