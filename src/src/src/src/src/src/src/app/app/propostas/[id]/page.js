"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

const STATUS_LABEL = {
  rascunho: "Rascunho",
  enviada: "Enviada",
  aprovada: "Aprovada",
  recusada: "Recusada",
};

function Barra({ label, valor, max, cor }) {
  const pct = max > 0 ? Math.min(100, Math.round((valor / max) * 100)) : 0;
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs mb-1" style={{ color: "var(--muted)" }}>
        <span>{label}</span>
        <span>R$ {Number(valor).toLocaleString("pt-BR")}</span>
      </div>
      <div
        style={{
          background: "var(--bg)",
          borderRadius: 6,
          height: 14,
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ width: pct + "%", background: cor, height: "100%", borderRadius: 6 }} />
      </div>
    </div>
  );
}

export default function PropostaDetalhe({ params }) {
  const router = useRouter();
  const [proposta, setProposta] = useState(null);
  const [empresa, setEmpresa] = useState(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function carregar() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }
      const { data: p } = await supabase
        .from("propostas")
        .select("*")
        .eq("id", params.id)
        .single();
      setProposta(p || null);
      if (p?.empresa_id) {
        const { data: e } = await supabase
          .from("empresas")
          .select("nome_fantasia, logo_url, cor_primaria, whatsapp_contato")
          .eq("id", p.empresa_id)
          .single();
        setEmpresa(e || null);
      }
      setCarregando(false);
    }
    carregar();
  }, [params.id, router]);

  async function mudarStatus(novo) {
    await supabase
      .from("propostas")
      .update({ status: novo, atualizado_em: new Date().toISOString() })
      .eq("id", params.id);
    setProposta((p) => ({ ...p, status: novo }));
  }

  if (carregando) {
    return <main style={{ padding: 40 }}>Carregando...</main>;
  }
  if (!proposta) {
    return <main style={{ padding: 40 }}>Proposta nao encontrada.</main>;
  }

  const corAccent = empresa?.cor_primaria || "#22c55e";
  const nomeExibido = empresa?.nome_fantasia || "G4 Fluxo";
  const contaAtual =
    Number(proposta.valor_conta) ||
    Number(proposta.consumo_kwh_mes || 0) * Number(proposta.tarifa || 0.85) ||
    0;
  const contaDepois = Math.max(0, contaAtual - Number(proposta.economia_mensal || 0));
  const maxBarra = Math.max(contaAtual, contaDepois, 1);

  return (
    <div style={{ "--accent": corAccent, minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <div
        className="no-print flex items-center justify-between"
        style={{ padding: 16, borderBottom: "1px solid var(--border)" }}
      >
        <button
          onClick={() => router.push("/app/propostas")}
          className="text-sm"
          style={{ color: "var(--muted)" }}
        >
          {"←"} Voltar
        </button>
        <div className="flex items-center gap-2">
          {["rascunho", "enviada", "aprovada", "recusada"].map((s) => (
            <button
              key={s}
              onClick={() => mudarStatus(s)}
              className="text-xs px-3 py-1.5 rounded-full font-semibold"
              style={{
                background: proposta.status === s ? "var(--accent)" : "transparent",
                color: proposta.status === s ? "var(--bg)" : "var(--muted)",
                border: "1px solid var(--border)",
              }}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
          <button
            onClick={() => window.print()}
            className="text-xs px-3 py-1.5 rounded-full font-semibold"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            Imprimir / PDF
          </button>
        </div>
      </div>

      <main style={{ padding: 32, maxWidth: 820, margin: "0 auto" }}>
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            {empresa?.logo_url && (
              <img
                src={empresa.logo_url}
                alt={nomeExibido}
                style={{ height: 48, objectFit: "contain" }}
              />
            )}
            <div>
              <p className="font-bold text-xl">{nomeExibido}</p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Proposta de energia solar
              </p>
            </div>
          </div>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            {new Date(proposta.criado_em).toLocaleDateString("pt-BR")}
          </p>
        </div>

        <div className="card p-6 mb-6">
          <h2 className="font-semibold text-sm mb-2">Cliente</h2>
          <p className="text-sm">{proposta.cliente_nome}</p>
          {proposta.cliente_endereco && (
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              {proposta.cliente_endereco}
            </p>
          )}
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            {proposta.cliente_telefone}
            {proposta.cliente_email ? " - " + proposta.cliente_email : ""}
          </p>
        </div>

        <div className="card p-6 mb-6">
          <h2 className="font-semibold text-sm mb-4">Sistema proposto ({proposta.tipo_sistema})</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center mb-4">
            <div>
              <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>
                {proposta.kwp || "-"} kWp
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                potencia instalada
              </p>
            </div>
            <div>
              <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>
                {proposta.geracao_estimada_kwh_mes || "-"} kWh
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                geracao/mes
              </p>
            </div>
            <div>
              <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>
                R$ {proposta.economia_mensal || 0}
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                economia/mes
              </p>
            </div>
            <div>
              <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>
                {proposta.payback_meses ? proposta.payback_meses + " meses" : "-"}
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                retorno do investimento
              </p>
            </div>
          </div>

          <Barra label="Conta atual (sem solar)" valor={contaAtual} max={maxBarra} cor="#f87171" />
          <Barra label="Conta estimada (com solar)" valor={contaDepois} max={maxBarra} cor={corAccent} />
        </div>

        {Array.isArray(proposta.equipamentos) && proposta.equipamentos.length > 0 && (
          <div className="card p-6 mb-6">
            <h2 className="font-semibold text-sm mb-3">Equipamentos</h2>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ color: "var(--muted)", textAlign: "left" }}>
                  <th className="pb-2">Item</th>
                  <th className="pb-2">Modelo</th>
                  <th className="pb-2">Potencia</th>
                  <th className="pb-2">Qtd</th>
                </tr>
              </thead>
              <tbody>
                {proposta.equipamentos.map((eq, i) => (
                  <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                    <td className="py-2" style={{ textTransform: "capitalize" }}>
                      {eq.tipo}
                    </td>
                    <td className="py-2">
                      {eq.fabricante} {eq.modelo}
                    </td>
                    <td className="py-2">
                      {eq.potencia} {eq.tipo === "modulo" ? "W" : "kW"}
                    </td>
                    <td className="py-2">{eq.quantidade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="card p-6 mb-6">
          <h2 className="font-semibold text-sm mb-3">Investimento</h2>
          <div className="flex justify-between text-sm mb-1">
            <span style={{ color: "var(--muted)" }}>Equipamentos</span>
            <span>R$ {Number(proposta.preco_equipamentos || 0).toLocaleString("pt-BR")}</span>
          </div>
          <div className="flex justify-between text-sm mb-1">
            <span style={{ color: "var(--muted)" }}>Instalacao / mao de obra</span>
            <span>R$ {Number(proposta.preco_instalacao || 0).toLocaleString("pt-BR")}</span>
          </div>
          <div
            className="flex justify-between text-base font-bold pt-2"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <span>Total</span>
            <span style={{ color: "var(--accent)" }}>
              R$ {Number(proposta.preco_total || 0).toLocaleString("pt-BR")}
            </span>
          </div>
        </div>

        {proposta.observacoes && (
          <div className="card p-6 mb-6">
            <h2 className="font-semibold text-sm mb-2">Observacoes</h2>
            <p className="text-sm" style={{ whiteSpace: "pre-wrap" }}>
              {proposta.observacoes}
            </p>
          </div>
        )}

        <p className="text-xs text-center" style={{ color: "var(--muted)" }}>
          Proposta valida por 15 dias. Valores sujeitos a confirmacao tecnica em visita.
          {empresa?.whatsapp_contato ? " Contato: " + empresa.whatsapp_contato : ""}
        </p>
      </main>

      <style jsx global>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
        }
      `}</style>
    </div>
  );
}
