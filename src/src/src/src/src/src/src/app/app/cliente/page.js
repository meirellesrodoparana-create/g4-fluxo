"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

export default function MeuProjetoCliente() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [etapas, setEtapas] = useState([]);
  const [projeto, setProjeto] = useState(null);
  const [eventos, setEventos] = useState([]);
  const [anexos, setAnexos] = useState([]);
  const [faturas, setFaturas] = useState([]);
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function carregar() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }
    const { data: perfilRow } = await supabase
      .from("usuarios")
      .select("id, nome, email, tipo")
      .eq("id", session.user.id)
      .single();
    if (perfilRow?.tipo !== "cliente") {
      router.push("/app");
      return;
    }
    setPerfil(perfilRow);

    const { data: projetoData, error: errProjeto } = await supabase.from("projetos").select("*").single();
    if (errProjeto || !projetoData) {
      setErro("Nenhum projeto vinculado ao seu acesso ainda. Entre em contato com a G4 Engenharia.");
      setCarregando(false);
      return;
    }
    setProjeto(projetoData);

    const [{ data: etapasData }, { data: eventosData }, { data: anexosData }, { data: faturasData }] = await Promise.all([
      supabase.from("etapas").select("*").order("ordem"),
      supabase.from("timeline_eventos").select("*").eq("projeto_id", projetoData.id).order("criado_em", { ascending: true }),
      supabase.from("anexos").select("*").eq("projeto_id", projetoData.id).order("criado_em", { ascending: false }),
      supabase.from("faturas").select("*").eq("projeto_id", projetoData.id).order("criado_em", { ascending: false }),
    ]);
    setEtapas(etapasData || []);
    setEventos(eventosData || []);
    setAnexos(anexosData || []);
    setFaturas(faturasData || []);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function abrirAnexo(a) {
    const { data, error } = await supabase.storage
      .from("anexos-projetos")
      .createSignedUrl(a.storage_path, 60);
    if (error) {
      setErro("Não foi possível abrir o anexo: " + error.message);
      return;
    }
    window.open(data.signedUrl, "_blank");
  }

  function iconeAnexo(nome) {
    const ext = (nome.split(".").pop() || "").toLowerCase();
    if (["pdf"].includes(ext)) return "📄";
    if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "🖼️";
    if (["xls", "xlsx", "csv"].includes(ext)) return "📊";
    if (["doc", "docx"].includes(ext)) return "📝";
    return "📎";
  }

  async function enviarMensagem(e) {
    e.preventDefault();
    if (!msg.trim() || !projeto) return;
    setEnviando(true);
    const { error } = await supabase.from("timeline_eventos").insert({
      projeto_id: projeto.id,
      tipo: "mensagem",
      autor: perfil.nome,
      autor_tipo: "cliente",
      texto: msg.trim(),
    });
    setEnviando(false);
    if (error) { setErro(error.message); return; }
    setMsg("");
    carregar();
  }

  if (carregando) return <main className="min-h-screen flex items-center justify-center">Carregando...</main>;

  if (!projeto) {
    return (
      <AppShell perfil={perfil} active="/app/cliente">
        <div className="p-6 max-w-2xl mx-auto">
          <div className="card p-5">
            <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
          </div>
        </div>
      </AppShell>
    );
  }

  const etapaAtual = etapas.find((e) => e.id === projeto.status_id);
  const indiceAtual = etapas.findIndex((e) => e.id === projeto.status_id);

  return (
    <AppShell perfil={perfil} active="/app/cliente">
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div className="card p-5">
          <h1 className="font-bold text-xl mb-1">{projeto.nome}</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>Projeto #{projeto.codigo}</p>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold mb-4 text-sm">Andamento do projeto</h2>
          <div className="space-y-2">
            {etapas.map((et, i) => (
              <div key={et.id} className="flex items-center gap-3 text-sm">
                <span
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ background: i <= indiceAtual ? "var(--accent)" : "var(--border)" }}
                />
                <span style={{ fontWeight: et.id === projeto.status_id ? 700 : 400, color: et.id === projeto.status_id ? "var(--accent)" : "var(--text)" }}>
                  {et.nome}
                </span>
                {et.id === projeto.status_id && (
                  <span className="text-xs px-2 py-0.5 rounded-full border ml-auto" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>
                    etapa atual
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {faturas.length > 0 && (
          <div className="card p-5">
            <h2 className="font-semibold mb-3 text-sm">Faturas de energia analisadas</h2>
            <div className="space-y-2">
              {faturas.map((f) => (
                <div key={f.id} className="text-sm p-3 rounded-lg" style={{ background: "var(--bg2)" }}>
                  <div className="flex justify-between">
                    <span className="font-medium">{f.mes_referencia || f.arquivo_nome}</span>
                    <span className="text-xs" style={{ color: "var(--muted)" }}>{f.status_analise}</span>
                  </div>
                  {f.status_analise === "processado" && (
                    <div className="grid grid-cols-2 gap-1 text-xs mt-2" style={{ color: "var(--muted)" }}>
                      <span>Consumo: {f.consumo_kwh ?? "—"} kWh</span>
                      <span>Geração: {f.geracao_kwh ?? "—"} kWh</span>
                      <span>Créditos recebidos: {f.creditos_recebidos_kwh ?? "—"} kWh</span>
                      <span>Saldo de créditos: {f.saldo_creditos_kwh ?? "—"} kWh</span>
                      <span>Valor: R$ {f.valor_fatura ?? "—"}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {anexos.length > 0 && (
          <div className="card p-5">
            <h2 className="font-semibold mb-3 text-sm">Documentos</h2>
            <div className="space-y-2">
              {anexos.map((a) => (
                <div key={a.id} className="attach-row">
                  <span className="attach-ico">{iconeAnexo(a.nome)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="attach-name">{a.nome}</p>
                    <p className="attach-sub">{new Date(a.criado_em).toLocaleDateString("pt-BR")}</p>
                  </div>
                  <button type="button" onClick={() => abrirAnexo(a)} className="btn-ghost px-3 py-1.5 rounded-lg text-xs">
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="card p-5">
          <h2 className="font-semibold mb-3 text-sm">Fale com a G4</h2>
          <div className="space-y-3 max-h-72 overflow-y-auto mb-4">
            {eventos.map((ev) => (
              <div
                key={ev.id}
                className="text-sm p-3 rounded-lg max-w-md"
                style={{ background: "var(--bg2)", marginLeft: ev.autor_tipo === "cliente" ? "auto" : 0 }}
              >
                <div className="flex justify-between text-xs mb-1" style={{ color: "var(--muted)" }}>
                  <span>{ev.autor}</span>
                  <span>{new Date(ev.criado_em).toLocaleString("pt-BR")}</span>
                </div>
                <p>{ev.texto}</p>
              </div>
            ))}
            {eventos.length === 0 && <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma mensagem ainda.</p>}
          </div>
          <form onSubmit={enviarMensagem} className="flex gap-2">
            <input
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Escrever mensagem..."
              className="flex-1 p-2 rounded-lg border bg-transparent text-sm"
              style={{ borderColor: "var(--border)" }}
            />
            <button disabled={enviando} className="btn-accent px-4 py-2 rounded-lg text-sm font-semibold">Enviar</button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
