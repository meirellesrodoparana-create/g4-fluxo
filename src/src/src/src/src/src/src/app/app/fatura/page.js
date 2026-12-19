"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

export default function AnaliseFatura() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [projetos, setProjetos] = useState([]);
  const [projetoId, setProjetoId] = useState("");
  const [faturas, setFaturas] = useState([]);
  const [arquivo, setArquivo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function carregar() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }
    const { data: perfilRow } = await supabase.from("usuarios").select("id, nome, tipo").eq("id", session.user.id).single();
    setPerfil(perfilRow);
    const { data: projetosData } = await supabase.from("projetos").select("id, codigo, nome, cliente_nome").order("criado_em", { ascending: false });
    setProjetos(projetosData || []);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function carregarFaturas(pid) {
    setProjetoId(pid);
    if (!pid) {
      setFaturas([]);
      return;
    }
    const { data } = await supabase.from("faturas").select("*").eq("projeto_id", pid).order("criado_em", { ascending: false });
    setFaturas(data || []);
  }

  async function enviarFatura(e) {
    e.preventDefault();
    if (!arquivo || !projetoId) {
      setErro("Selecione o projeto e o arquivo da fatura.");
      return;
    }
    setEnviando(true);
    setErro("");

    const path = `${projetoId}/${Date.now()}_${arquivo.name}`;
    const { error: errUpload } = await supabase.storage.from("faturas").upload(path, arquivo);
    if (errUpload) {
      setErro("Erro ao enviar arquivo: " + errUpload.message);
      setEnviando(false);
      return;
    }

    const { data: novaFatura, error: errInsert } = await supabase
      .from("faturas")
      .insert({
        projeto_id: projetoId,
        arquivo_nome: arquivo.name,
        arquivo_path: path,
        enviado_por: perfil.id,
        status_analise: "pendente",
      })
      .select()
      .single();

    if (errInsert) {
      setErro("Erro ao registrar fatura: " + errInsert.message);
      setEnviando(false);
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    const resp = await supabase.functions.invoke("g4-analise-fatura", {
      body: { fatura_id: novaFatura.id },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    setEnviando(false);
    setArquivo(null);
    if (resp.error || resp.data?.error) {
      setErro(resp.data?.error || resp.error.message);
    }
    carregarFaturas(projetoId);
  }

  if (carregando) return <main className="min-h-screen flex items-center justify-center">Carregando...</main>;

  return (
    <AppShell perfil={perfil} active="/app/fatura">
      <div className="px-6 py-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="display font-bold leading-tight">Análise de Fatura</div>
        <div className="text-[10px] tracking-widest" style={{ color: "var(--muted)" }}>CONSUMO, GERAÇÃO E CRÉDITOS POR IA</div>
      </div>

      <div className="p-6 max-w-3xl space-y-6">
        {erro && (
          <div className="card p-4" style={{ borderColor: "#ff6b6b" }}>
            <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
          </div>
        )}

        <div className="card p-5">
          <h2 className="font-semibold text-sm mb-3">Enviar fatura</h2>
          <form onSubmit={enviarFatura} className="space-y-3">
            <div>
              <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>Projeto</label>
              <select
                value={projetoId}
                onChange={(e) => carregarFaturas(e.target.value)}
                className="w-full p-2 rounded-lg border bg-transparent text-sm"
                style={{ borderColor: "var(--border)", color: "var(--text)" }}
              >
                <option value="" style={{ color: "#000" }}>Selecionar projeto...</option>
                {projetos.map((p) => (
                  <option key={p.id} value={p.id} style={{ color: "#000" }}>
                    #{p.codigo} — {p.cliente_nome || p.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>
                Foto ou imagem da fatura (JPG/PNG)
              </label>
              <input type="file" accept="image/*" onChange={(e) => setArquivo(e.target.files[0])} className="text-xs" />
            </div>
            <button type="submit" disabled={enviando} className="btn-accent px-4 py-2 rounded-lg text-sm font-semibold">
              {enviando ? "Analisando..." : "Enviar e analisar"}
            </button>
          </form>
        </div>

        {projetoId && (
          <div className="card p-5">
            <h2 className="font-semibold text-sm mb-3">Faturas analisadas</h2>
            {faturas.length === 0 && <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma fatura enviada para este projeto ainda.</p>}
            <div className="space-y-3">
              {faturas.map((f) => (
                <div key={f.id} className="p-3 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{f.arquivo_nome}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase"
                      style={{
                        background: f.status_analise === "processado" ? "rgba(255,209,0,0.18)" : f.status_analise === "erro" ? "rgba(255,107,107,0.18)" : "rgba(185,204,224,0.18)",
                        color: f.status_analise === "processado" ? "var(--accent)" : f.status_analise === "erro" ? "#ff6b6b" : "var(--muted)",
                      }}
                    >
                      {f.status_analise}
                    </span>
                  </div>
                  {f.status_analise === "processado" && (
                    <div className="grid grid-cols-2 gap-2 text-xs" style={{ color: "var(--muted)" }}>
                      <div>Consumo: <b style={{ color: "var(--text)" }}>{f.consumo_kwh ?? "—"} kWh</b></div>
                      <div>Geração: <b style={{ color: "var(--text)" }}>{f.geracao_kwh ?? "—"} kWh</b></div>
                      <div>Créditos recebidos: <b style={{ color: "var(--text)" }}>{f.creditos_recebidos_kwh ?? "—"} kWh</b></div>
                      <div>Créditos usados: <b style={{ color: "var(--text)" }}>{f.creditos_utilizados_kwh ?? "—"} kWh</b></div>
                      <div>Saldo de créditos: <b style={{ color: "var(--text)" }}>{f.saldo_creditos_kwh ?? "—"} kWh</b></div>
                      <div>Valor da fatura: <b style={{ color: "var(--text)" }}>R$ {f.valor_fatura ?? "—"}</b></div>
                    </div>
                  )}
                  {f.status_analise === "erro" && (
                    <p className="text-xs" style={{ color: "#ff6b6b" }}>{f.erro_mensagem}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
