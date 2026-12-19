"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";
import ProjetoClient, { CondicoesModal } from "./projeto/[id]/ProjetoClient";

function diasNaEtapa(data) {
  if (!data) return null;
  const ms = Date.now() - new Date(data).getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

function inicial(nome) {
  return (nome || "?").trim().charAt(0).toUpperCase();
}

export default function Pipeline() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [etapas, setEtapas] = useState([]);
  const [projetos, setProjetos] = useState([]);
  const [empresas, setEmpresas] = useState([]);
  const [funcionarios, setFuncionarios] = useState([]);
  const [pendentes, setPendentes] = useState(new Set());
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [filtroAtivos, setFiltroAtivos] = useState(false);
  const [filtroPendencias, setFiltroPendencias] = useState(false);
  const [filtroEmpresa, setFiltroEmpresa] = useState("");
  const [mostrarArquivados, setMostrarArquivados] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [drawerId, setDrawerId] = useState(null);
  const [condicoesPendentes, setCondicoesPendentes] = useState(null); // { projeto, etapa }

  async function carregarTudo(session) {
    const { data: perfilRow, error: errPerfil } = await supabase
      .from("usuarios")
      .select("id, nome, email, tipo, empresa_id, funcao, permissoes")
      .eq("id", session.user.id)
      .single();

    if (errPerfil) {
      setErro("Não foi possível carregar seu perfil: " + errPerfil.message);
      setCarregando(false);
      return;
    }
    if (perfilRow.tipo === "cliente") {
      router.push("/app/cliente");
      return;
    }
    setPerfil(perfilRow);

    const consultas = [
      supabase.from("etapas").select("*").order("ordem"),
      supabase
        .from("projetos")
        .select("id, codigo, nome, cliente_nome, cliente_email, status_id, empresa_id, responsavel_id, dados_projeto, arquivado, criado_em, entrou_etapa_em")
        .order("criado_em", { ascending: false }),
      supabase.from("timeline_eventos").select("projeto_id").eq("autor_tipo", "cliente").eq("lida", false),
      supabase.from("empresas").select("id, nome").eq("ativo", true).order("nome"),
    ];
    if (perfilRow.tipo === "admin") {
      consultas.push(supabase.from("usuarios").select("id, nome, tipo").eq("ativo", true).order("nome"));
    }

    const resultados = await Promise.all(consultas);
    const [{ data: etapasData, error: errEtapas }, { data: projetosData, error: errProjetos }, { data: naoLidas }, { data: empresasData }] = resultados;
    if (errEtapas) setErro((e) => e || "Erro ao carregar etapas: " + errEtapas.message);
    if (errProjetos) setErro((e) => e || "Erro ao carregar projetos: " + errProjetos.message);
    setEtapas(etapasData || []);
    setProjetos(projetosData || []);
    setPendentes(new Set((naoLidas || []).map((n) => n.projeto_id)));
    setEmpresas(empresasData || []);

    if (perfilRow.tipo === "admin") {
      setFuncionarios((resultados[4]?.data || []).filter((u) => u.tipo === "funcionario" || u.tipo === "admin"));
    }
    setCarregando(false);
  }

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }
      await carregarTudo(session);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function sair() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const podeMudarEtapa = perfil?.tipo === "admin" || perfil?.permissoes?.mudarEtapa;
  const podeCriarProjeto = perfil?.tipo === "admin" || perfil?.tipo === "empresa" || perfil?.permissoes?.criarProjeto;

  async function efetivarMovimento(projeto, novoStatusId, respostasCondicoes) {
    const etapaAnterior = etapas.find((et) => et.id === projeto.status_id)?.nome;
    const etapaNova = etapas.find((et) => et.id === novoStatusId)?.nome;
    const agora = new Date().toISOString();
    const novasCondicoes = respostasCondicoes
      ? { ...(projeto.condicoes || {}), [novoStatusId]: respostasCondicoes }
      : projeto.condicoes;

    setProjetos((lista) => lista.map((p) => (p.id === projeto.id ? { ...p, status_id: novoStatusId, entrou_etapa_em: agora } : p)));

    const { error: errUpdate } = await supabase
      .from("projetos")
      .update({ status_id: novoStatusId, entrou_etapa_em: agora, condicoes: novasCondicoes })
      .eq("id", projeto.id);

    if (errUpdate) {
      setErro("Erro ao mover projeto: " + errUpdate.message);
      setProjetos((lista) => lista.map((p) => (p.id === projeto.id ? { ...p, status_id: projeto.status_id } : p)));
      setCondicoesPendentes(null);
      return;
    }

    await supabase.from("timeline_eventos").insert({
      projeto_id: projeto.id,
      tipo: "mudanca_etapa",
      autor: perfil.nome,
      autor_tipo: "interno",
      texto: `Etapa alterada de "${etapaAnterior}" para "${etapaNova}"`,
      de_etapa: etapaAnterior,
      para_etapa: etapaNova,
    });

    if (projeto.cliente_email) {
      supabase.functions.invoke("g4-notificacoes", {
        body: {
          acao: "notificar_evento",
          destinatario: projeto.cliente_email,
          projetoNome: projeto.cliente_nome || projeto.nome,
          projetoCodigo: projeto.codigo,
          tipo: "mudanca_etapa",
          deEtapa: etapaAnterior,
          paraEtapa: etapaNova,
        },
      }).catch(() => {});
    }
    setCondicoesPendentes(null);
  }

  async function moverProjeto(e, novoStatusId) {
    e.preventDefault();
    if (!podeMudarEtapa) return;
    const projetoId = e.dataTransfer.getData("text/plain");
    const projeto = projetos.find((p) => p.id === projetoId);
    if (!projeto || projeto.status_id === novoStatusId) return;

    const etapaAlvo = etapas.find((et) => et.id === novoStatusId);
    const bypassAdmin = perfil?.tipo === "admin";
    if (etapaAlvo?.campos?.length && !bypassAdmin) {
      setCondicoesPendentes({ projeto, etapa: etapaAlvo });
      return;
    }
    efetivarMovimento(projeto, novoStatusId, null);
  }

  async function atribuirEmpresa(projetoId, novoEmpresaId) {
    const valor = novoEmpresaId || null;
    setProjetos((lista) => lista.map((p) => (p.id === projetoId ? { ...p, empresa_id: valor } : p)));
    const { error } = await supabase.from("projetos").update({ empresa_id: valor }).eq("id", projetoId);
    if (error) {
      setErro("Erro ao atribuir empresa: " + error.message);
      const { data } = await supabase.from("projetos").select("empresa_id").eq("id", projetoId).single();
      setProjetos((lista) => lista.map((p) => (p.id === projetoId ? { ...p, empresa_id: data?.empresa_id ?? null } : p)));
    }
  }

  const etapaFinalId = useMemo(() => {
    if (!etapas.length) return null;
    return etapas.reduce((max, e) => (e.ordem > max.ordem ? e : max), etapas[0]).id;
  }, [etapas]);

  const totalAtivos = useMemo(() => projetos.filter((p) => p.status_id !== etapaFinalId).length, [projetos, etapaFinalId]);
  const totalPendencias = pendentes.size;

  const projetosFiltrados = useMemo(() => {
    return projetos.filter((p) => {
      const texto = busca.trim().toLowerCase();
      const bateBusca =
        !texto ||
        p.nome?.toLowerCase().includes(texto) ||
        p.cliente_nome?.toLowerCase().includes(texto) ||
        String(p.codigo).includes(texto);
      const bateAtivos = !filtroAtivos || p.status_id !== etapaFinalId;
      const batePendencia = !filtroPendencias || pendentes.has(p.id);
      const bateEmpresa = !filtroEmpresa || p.empresa_id === filtroEmpresa;
      const bateArquivado = mostrarArquivados ? true : !p.arquivado;
      return bateBusca && bateAtivos && batePendencia && bateEmpresa && bateArquivado;
    });
  }, [projetos, busca, filtroAtivos, filtroPendencias, filtroEmpresa, mostrarArquivados, etapaFinalId, pendentes]);

  if (carregando) {
    return <main className="min-h-screen flex items-center justify-center">Carregando...</main>;
  }

  return (
    <AppShell perfil={perfil} active="/app">
      <div className="flex items-center justify-between px-6 py-3 border-b flex-wrap gap-3" style={{ borderColor: "var(--border)" }}>
        <div>
          <div className="display font-bold leading-tight">Pipeline</div>
          <div className="text-[10px] tracking-widest" style={{ color: "var(--muted)" }}>GESTÃO DE PROJETOS FV</div>
        </div>
        {podeCriarProjeto && (
          <button onClick={() => setModalAberto(true)} className="btn-accent px-4 py-2 rounded-lg text-sm font-semibold">
            + Novo Projeto
          </button>
        )}
      </div>

      <div className="p-6">
        {erro && (
          <div className="card p-4 mb-6" style={{ borderColor: "#ff6b6b" }}>
            <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
          </div>
        )}

        <div className="flex items-center gap-3 flex-wrap mb-5">
          <input
            placeholder="Buscar por nome, código ou CPF..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="px-3 py-2 rounded-lg border bg-transparent text-sm w-64"
            style={{ borderColor: "var(--border)" }}
          />
          <button
            onClick={() => setFiltroAtivos((v) => !v)}
            className="px-3 py-1.5 rounded-full text-sm border font-medium"
            style={{
              borderColor: filtroAtivos ? "var(--accent)" : "var(--border)",
              background: filtroAtivos ? "var(--bg2)" : "transparent",
              color: filtroAtivos ? "var(--accent)" : "var(--text)",
            }}
          >
            Projetos ativos {totalAtivos}
          </button>
          <button
            onClick={() => setFiltroPendencias((v) => !v)}
            className="px-3 py-1.5 rounded-full text-sm border font-medium"
            style={{
              borderColor: filtroPendencias ? "var(--accent)" : "var(--border)",
              background: filtroPendencias ? "var(--bg2)" : "transparent",
              color: filtroPendencias ? "var(--accent)" : "var(--text)",
            }}
          >
            Pendências {totalPendencias}
          </button>
          {empresas.length > 0 && (
            <select
              value={filtroEmpresa}
              onChange={(e) => setFiltroEmpresa(e.target.value)}
              className="px-3 py-2 rounded-lg border bg-transparent text-sm"
              style={{ borderColor: "var(--border)", color: "var(--text)" }}
            >
              <option value="" style={{ color: "#000" }}>Todas as empresas</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id} style={{ color: "#000" }}>{e.nome}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => setMostrarArquivados((v) => !v)}
            className="px-3 py-1.5 rounded-full text-sm border font-medium"
            style={{
              borderColor: mostrarArquivados ? "var(--accent)" : "var(--border)",
              background: mostrarArquivados ? "var(--bg2)" : "transparent",
              color: mostrarArquivados ? "var(--accent)" : "var(--text)",
            }}
          >
            {mostrarArquivados ? "Ocultar arquivados" : "Mostrar arquivados"}
          </button>
          {perfil?.tipo === "admin" && funcionarios.length > 0 && (
            <span className="text-xs ml-auto" style={{ color: "var(--muted)" }}>
              {projetosFiltrados.length} de {projetos.length} projeto(s)
            </span>
          )}
        </div>

        <div className="flex gap-4 overflow-x-auto pb-4 kanban-scroll">
          {etapas.map((etapa) => {
            const projetosEtapa = projetosFiltrados.filter((p) => p.status_id === etapa.id);
            return (
              <div
                key={etapa.id}
                className="card p-4 min-w-[260px] flex-shrink-0"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => moverProjeto(e, etapa.id)}
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-sm flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full" style={{ background: etapa.cor }} />
                    {etapa.nome}
                  </h3>
                  <span
                    className="text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center"
                    style={{ background: "var(--bg)", color: "var(--muted)" }}
                  >
                    {projetosEtapa.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {projetosEtapa.map((p) => {
                    const dias = diasNaEtapa(p.entrou_etapa_em || p.criado_em);
                    const responsavel = funcionarios.find((f) => f.id === p.responsavel_id);
                    const nomeAvatar = responsavel?.nome || perfil?.nome;
                    const atrasado = etapa.prazo_dias && dias !== null && dias > etapa.prazo_dias;
                    const empresaAtual = empresas.find((e) => e.id === p.empresa_id);
                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDrawerId(p.id)}
                        onKeyDown={(e) => { if (e.key === "Enter") setDrawerId(p.id); }}
                        draggable={podeMudarEtapa}
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
                        className="block w-full text-left p-3 rounded-lg border text-sm hover:opacity-80 transition-opacity"
                        style={{
                          borderColor: atrasado ? "#ff6b6b" : "var(--border)",
                          background: "var(--bg)",
                          cursor: podeMudarEtapa ? "grab" : "pointer",
                          opacity: p.arquivado ? 0.5 : 1,
                        }}
                      >
                        {p.arquivado && (
                          <div className="text-[10px] font-bold uppercase mb-1" style={{ color: "var(--muted)" }}>
                            📦 Arquivado
                          </div>
                        )}
                        {atrasado && (
                          <div className="text-[10px] font-bold uppercase mb-1" style={{ color: "#ff6b6b" }}>
                            Em atraso
                          </div>
                        )}
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold uppercase text-xs">{p.cliente_nome || p.nome}</span>
                          <span className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>#{p.codigo}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mb-2">
                          {p.dados_projeto?.potencia_kwp && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "rgba(11,101,181,0.25)", color: "var(--muted)" }}>
                              ⚡ {p.dados_projeto.potencia_kwp} kWp
                            </span>
                          )}
                          {p.dados_projeto?.concessionaria && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "var(--bg2)", color: "var(--muted)" }}>
                              {p.dados_projeto.concessionaria}
                            </span>
                          )}
                          {pendentes.has(p.id) && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "rgba(255,209,0,0.18)", color: "var(--accent)" }}>
                              💬 nova mensagem
                            </span>
                          )}
                        </div>
                        {perfil?.tipo === "admin" && empresas.length > 0 && (
                          <div className="mb-2" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                            <select
                              value={p.empresa_id || ""}
                              draggable={false}
                              onDragStart={(e) => e.stopPropagation()}
                              onChange={(e) => atribuirEmpresa(p.id, e.target.value)}
                              className="w-full p-1.5 rounded-lg border bg-transparent text-[11px]"
                              style={{ borderColor: "var(--border)", color: empresaAtual ? "var(--text)" : "var(--muted)" }}
                            >
                              <option value="" style={{ color: "#000" }}>Sem empresa integradora</option>
                              {empresas.map((e) => (
                                <option key={e.id} value={e.id} style={{ color: "#000" }}>🏢 {e.nome}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                            {dias !== null ? `${dias} dia(s) na etapa` : "—"}
                          </span>
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border"
                            style={{ borderColor: "var(--border)", background: "var(--bg2)" }}
                          >
                            {inicial(nomeAvatar)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {projetosEtapa.length === 0 && (
                    <p className="text-xs" style={{ color: "var(--muted)" }}>Sem projetos</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {modalAberto && (
        <NovoProjetoModal
          perfil={perfil}
          etapas={etapas}
          empresas={empresas}
          funcionarios={funcionarios}
          onClose={() => setModalAberto(false)}
          onCriado={async () => {
            setModalAberto(false);
            const { data: { session } } = await supabase.auth.getSession();
            if (session) await carregarTudo(session);
          }}
        />
      )}

      {drawerId && (
        <ProjetoClient
          id={drawerId}
          onClose={async () => {
            setDrawerId(null);
            const { data: { session } } = await supabase.auth.getSession();
            if (session) await carregarTudo(session);
          }}
        />
      )}

      {condicoesPendentes && (
        <CondicoesModal
          etapa={condicoesPendentes.etapa}
          valoresIniciais={condicoesPendentes.projeto.condicoes?.[condicoesPendentes.etapa.id] || {}}
          onCancelar={() => setCondicoesPendentes(null)}
          onConfirmar={(valores) => efetivarMudancaEtapa(condicoesPendentes.projeto, condicoesPendentes.etapa.id, valores)}
        />
      )}
    </AppShell>
  );
}

function NovoProjetoModal({ perfil, etapas, empresas, funcionarios, onClose, onCriado }) {
  const [form, setForm] = useState({
    cliente_nome: "",
    cliente_cpf: "",
    cliente_telefone: "",
    cliente_email: "",
    concessionaria: "",
    potencia_kwp: "",
    empresa_id: perfil?.tipo === "empresa" ? perfil.empresa_id : "",
    responsavel_id: "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(e) {
    e.preventDefault();
    if (!form.cliente_nome) {
      setErro("Informe o nome do cliente.");
      return;
    }
    setSalvando(true);
    setErro("");

    const primeiraEtapa = etapas.find((et) => et.ordem === 1) || etapas[0];
    const { error } = await supabase.from("projetos").insert({
      nome: `${form.cliente_nome} — microgeração FV`,
      cliente_nome: form.cliente_nome,
      cliente_cpf: form.cliente_cpf || null,
      cliente_telefone: form.cliente_telefone || null,
      cliente_email: form.cliente_email || null,
      empresa_id: form.empresa_id || null,
      responsavel_id: form.responsavel_id || null,
      status_id: primeiraEtapa?.id,
      entrou_etapa_em: new Date().toISOString(),
      dados_projeto: {
        concessionaria: form.concessionaria || null,
        potencia_kwp: form.potencia_kwp ? Number(form.potencia_kwp) : null,
      },
    });

    setSalvando(false);
    if (error) {
      setErro(error.message);
      return;
    }
    onCriado();
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <h2 className="font-bold text-lg mb-4">Novo projeto</h2>
        {erro && <p className="text-sm mb-3" style={{ color: "#ff6b6b" }}>{erro}</p>}
        <form onSubmit={salvar} className="space-y-3">
          <div>
            <label className="text-sm block mb-1">Nome do cliente *</label>
            <input
              required
              className="w-full p-2 rounded-lg border bg-transparent text-sm"
              style={{ borderColor: "var(--border)" }}
              value={form.cliente_nome}
              onChange={(e) => setForm({ ...form, cliente_nome: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm block mb-1">CPF/CNPJ</label>
              <input
                className="w-full p-2 rounded-lg border bg-transparent text-sm"
                style={{ borderColor: "var(--border)" }}
                value={form.cliente_cpf}
                onChange={(e) => setForm({ ...form, cliente_cpf: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Telefone</label>
              <input
                className="w-full p-2 rounded-lg border bg-transparent text-sm"
                style={{ borderColor: "var(--border)" }}
                value={form.cliente_telefone}
                onChange={(e) => setForm({ ...form, cliente_telefone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="text-sm block mb-1">E-mail</label>
            <input
              type="email"
              className="w-full p-2 rounded-lg border bg-transparent text-sm"
              style={{ borderColor: "var(--border)" }}
              value={form.cliente_email}
              onChange={(e) => setForm({ ...form, cliente_email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm block mb-1">Concessionária / Distribuidora *</label>
              <input
                required
                className="w-full p-2 rounded-lg border bg-transparent text-sm"
                style={{ borderColor: "var(--border)" }}
                value={form.concessionaria}
                onChange={(e) => setForm({ ...form, concessionaria: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Potência (kWp) *</label>
              <input
                required
                type="number"
                step="0.01"
                className="w-full p-2 rounded-lg border bg-transparent text-sm"
                style={{ borderColor: "var(--border)" }}
                value={form.potencia_kwp}
                onChange={(e) => setForm({ ...form, potencia_kwp: e.target.value })}
              />
            </div>
          </div>

          {perfil?.tipo === "admin" && (
            <>
              <div>
                <label className="text-sm block mb-1">Empresa (integradora)</label>
                <select
                  value={form.empresa_id}
                  onChange={(e) => setForm({ ...form, empresa_id: e.target.value })}
                  className="w-full p-2 rounded-lg border bg-transparent text-sm"
                  style={{ borderColor: "var(--border)", color: "var(--text)" }}
                >
                  <option value="" style={{ color: "#000" }}>Nenhuma</option>
                  {empresas.map((e) => (
                    <option key={e.id} value={e.id} style={{ color: "#000" }}>{e.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm block mb-1">Responsável técnico</label>
                <select
                  value={form.responsavel_id}
                  onChange={(e) => setForm({ ...form, responsavel_id: e.target.value })}
                  className="w-full p-2 rounded-lg border bg-transparent text-sm"
                  style={{ borderColor: "var(--border)", color: "var(--text)" }}
                >
                  <option value="" style={{ color: "#000" }}>Sem responsável</option>
                  {funcionarios.map((f) => (
                    <option key={f.id} value={f.id} style={{ color: "#000" }}>{f.nome}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>
              Cancelar
            </button>
            <button type="submit" disabled={salvando} className="flex-1 btn-accent py-2 rounded-lg text-sm font-semibold">
              {salvando ? "Salvando..." : "Criar projeto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
