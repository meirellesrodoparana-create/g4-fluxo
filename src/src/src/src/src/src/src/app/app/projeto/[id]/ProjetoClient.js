"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

const TIPOS_CAMPO = { texto: "Texto", data: "Data", simnao: "Sim/Não", arquivo: "Arquivo" };
const ABAS = [
  { id: "chat", label: "💬 Chat" },
  { id: "dados", label: "Dados do Projeto" },
  { id: "anexos", label: "Anexos" },
  { id: "historico", label: "Histórico" },
];

function iniciais(nome) {
  if (!nome) return "?";
  const partes = nome.trim().split(/\s+/);
  return (partes[0]?.[0] || "") + (partes[1]?.[0] || "");
}

export default function ProjetoClient({ id, onClose }) {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [etapas, setEtapas] = useState([]);
  const [funcionarios, setFuncionarios] = useState([]);
  const [projeto, setProjeto] = useState(null);
  const [eventos, setEventos] = useState([]);
  const [anexos, setAnexos] = useState([]);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState("chat");
  const [ladoChat, setLadoChat] = useState("interno");
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviandoAnexo, setEnviandoAnexo] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [campos, setCampos] = useState({});
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [etapaSelecionada, setEtapaSelecionada] = useState("");
  const [modalCondicoes, setModalCondicoes] = useState(null); // { etapa, valores }
  const fimChatRef = useRef(null);

  async function carregar() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }
    const { data: perfilRow } = await supabase
      .from("usuarios")
      .select("id, nome, email, tipo, empresa_id, permissoes")
      .eq("id", session.user.id)
      .single();
    setPerfil(perfilRow);
    if (perfilRow?.tipo === "empresa") setLadoChat("cliente");

    const consultas = [
      supabase.from("etapas").select("*").order("ordem"),
      supabase.from("projetos").select("*").eq("id", id).single(),
      supabase.from("timeline_eventos").select("*").eq("projeto_id", id).order("criado_em", { ascending: true }),
      supabase.from("anexos").select("*").eq("projeto_id", id).order("criado_em", { ascending: false }),
    ];
    if (perfilRow?.tipo === "admin") {
      consultas.push(supabase.from("usuarios").select("id, nome, tipo").eq("ativo", true).order("nome"));
    }
    const [{ data: etapasData }, { data: projetoData, error: errProjeto }, { data: eventosData }, { data: anexosData }, usuariosRes] =
      await Promise.all(consultas);

    if (errProjeto) {
      setErro("Não foi possível carregar o projeto: " + errProjeto.message);
      setCarregando(false);
      return;
    }
    setEtapas(etapasData || []);
    setProjeto(projetoData);
    setEventos(eventosData || []);
    setAnexos(anexosData || []);
    setEtapaSelecionada(projetoData?.status_id || "");
    setCampos({
      responsavel_id: projetoData?.responsavel_id || "",
      cliente_cpf: projetoData?.cliente_cpf || "",
      cliente_telefone: projetoData?.cliente_telefone || "",
      cliente_email: projetoData?.cliente_email || "",
      ...(projetoData?.dados_projeto || {}),
    });
    if (usuariosRes) {
      setFuncionarios((usuariosRes.data || []).filter((u) => u.tipo === "funcionario" || u.tipo === "admin"));
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (aba === "chat") fimChatRef.current?.scrollIntoView({ block: "nearest" });
  }, [eventos, aba]);

  const podeMudarEtapa = perfil?.tipo === "admin" || perfil?.permissoes?.mudarEtapa;
  const etapaAtual = etapas.find((e) => e.id === projeto?.status_id);

  async function arquivarProjeto() {
    const novoValor = !projeto.arquivado;
    if (!window.confirm(novoValor ? "Arquivar este projeto?" : "Desarquivar este projeto?")) return;
    const { error } = await supabase.from("projetos").update({ arquivado: novoValor }).eq("id", id);
    if (error) { setErro(error.message); return; }
    setProjeto((p) => ({ ...p, arquivado: novoValor }));
  }

  async function excluirProjeto() {
    if (!window.confirm(`Excluir definitivamente o projeto #${projeto.codigo}? Essa ação não pode ser desfeita.`)) return;
    const { error } = await supabase.from("projetos").delete().eq("id", id);
    if (error) { setErro(error.message); return; }
    if (onClose) onClose();
    else router.push("/app");
  }
  const mostrarToggleChat = perfil?.tipo !== "empresa";

  async function efetivarMudancaEtapa(novoId, respostasCondicoes) {
    const etapaAnterior = etapaAtual?.nome;
    const etapaNova = etapas.find((e) => e.id === novoId)?.nome;
    const novasCondicoes = respostasCondicoes
      ? { ...(projeto.condicoes || {}), [novoId]: respostasCondicoes }
      : projeto.condicoes;

    const { error } = await supabase
      .from("projetos")
      .update({ status_id: novoId, entrou_etapa_em: new Date().toISOString(), condicoes: novasCondicoes })
      .eq("id", id);
    if (error) {
      setErro(error.message);
      return;
    }
    await supabase.from("timeline_eventos").insert({
      projeto_id: id,
      tipo: "mudanca_etapa",
      autor: perfil.nome,
      autor_tipo: "interno",
      texto: `Etapa alterada de "${etapaAnterior}" para "${etapaNova}"`,
      de_etapa: etapaAnterior,
      para_etapa: etapaNova,
    });
    setModalCondicoes(null);
    carregar();
  }

  function tentarMudarEtapa() {
    if (!podeMudarEtapa || !etapaSelecionada || etapaSelecionada === projeto.status_id) return;
    const etapa = etapas.find((e) => e.id === etapaSelecionada);
    const bypassAdmin = perfil?.tipo === "admin";
    if (etapa?.campos?.length && !bypassAdmin) {
      const valoresAtuais = projeto.condicoes?.[etapa.id] || {};
      setModalCondicoes({ etapa, valores: valoresAtuais });
      return;
    }
    efetivarMudancaEtapa(etapaSelecionada, null);
  }

  async function enviarMensagem(e) {
    e.preventDefault();
    if (!msg.trim()) return;
    setEnviando(true);
    const { error } = await supabase.from("timeline_eventos").insert({
      projeto_id: id,
      tipo: "mensagem",
      autor: ladoChat === "cliente" ? projeto.cliente_nome || perfil.nome : perfil.nome,
      autor_tipo: ladoChat,
      texto: msg.trim(),
    });
    setEnviando(false);
    if (error) {
      setErro(error.message);
      return;
    }
    setMsg("");
    carregar();
  }

  async function salvarDados(e) {
    e.preventDefault();
    setSalvandoDados(true);
    const { responsavel_id, cliente_cpf, cliente_telefone, cliente_email, ...resto } = campos;
    const { error } = await supabase
      .from("projetos")
      .update({
        responsavel_id: responsavel_id || null,
        cliente_cpf: cliente_cpf || null,
        cliente_telefone: cliente_telefone || null,
        cliente_email: cliente_email || null,
        dados_projeto: resto,
      })
      .eq("id", id);
    setSalvandoDados(false);
    if (error) setErro(error.message);
    else carregar();
  }

  async function enviarAnexo(file) {
    if (!file) return;
    setEnviandoAnexo(true);
    setErro("");
    try {
      const path = `interno/${id}/${Date.now()}_${file.name}`;
      const { error: errUpload } = await supabase.storage
        .from("anexos-projetos")
        .upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (errUpload) throw errUpload;

      const { error: errInsert } = await supabase.from("anexos").insert({
        projeto_id: id,
        nome: file.name,
        tamanho: file.size,
        storage_path: path,
        enviado_por: perfil?.nome || "—",
      });
      if (errInsert) throw errInsert;

      await supabase.from("timeline_eventos").insert({
        projeto_id: id,
        tipo: "mensagem",
        autor: perfil.nome,
        autor_tipo: ladoChat,
        texto: `Anexo enviado: ${file.name}`,
      });
      await carregar();
    } catch (err) {
      setErro("Não foi possível enviar o anexo: " + (err.message || String(err)));
    }
    setEnviandoAnexo(false);
  }

  async function abrirAnexo(a) {
    const { data, error } = await supabase.storage.from("anexos-projetos").createSignedUrl(a.storage_path, 60);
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

  function tamanhoFormatado(bytes) {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  const corpo = (
    <>
      {carregando ? (
        <div className="p-6 text-sm" style={{ color: "var(--muted)" }}>Carregando...</div>
      ) : !projeto ? (
        <div className="p-6 text-sm" style={{ color: "#ff6b6b" }}>{erro || "Projeto não encontrado."}</div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3 p-5 border-b" style={{ borderColor: "var(--border)" }}>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-bold text-lg truncate">{(projeto.cliente_nome || projeto.nome || "").toUpperCase()}</h1>
                <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>#{projeto.codigo}</span>
                {etapaAtual && (
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: "var(--bg2)", color: etapaAtual.cor || "var(--accent)" }}
                  >
                    {etapaAtual.nome}
                  </span>
                )}
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                {projeto.cliente_telefone || "—"} · {projeto.cliente_email || "—"}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {perfil?.tipo === "admin" && (
                <>
                  <button onClick={arquivarProjeto} className="btn-ghost px-3 py-1.5 rounded-lg text-xs" title={projeto.arquivado ? "Desarquivar" : "Arquivar"}>
                    {projeto.arquivado ? "📦 Desarquivar" : "📦 Arquivar"}
                  </button>
                  <button onClick={excluirProjeto} className="btn-ghost px-3 py-1.5 rounded-lg text-xs" style={{ color: "#ff6b6b" }} title="Excluir projeto">
                    🗑 Excluir
                  </button>
                </>
              )}
              {onClose ? (
                <button onClick={onClose} className="btn-ghost w-8 h-8 rounded-lg flex items-center justify-center" aria-label="Fechar">
                  ✕
                </button>
              ) : null}
            </div>
          </div>

          {podeMudarEtapa && (
            <div className="flex items-center gap-2 px-5 py-3 border-b flex-wrap" style={{ borderColor: "var(--border)" }}>
              <select
                value={etapaSelecionada}
                onChange={(e) => setEtapaSelecionada(e.target.value)}
                className="p-2 rounded-lg border bg-transparent text-sm flex-1 min-w-[180px]"
                style={{ borderColor: "var(--border)", color: "var(--text)" }}
              >
                {etapas.map((et) => (
                  <option key={et.id} value={et.id} style={{ color: "#000" }}>{et.nome}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={tentarMudarEtapa}
                disabled={etapaSelecionada === projeto.status_id}
                className="btn-accent px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-40"
              >
                Mudar de etapa
              </button>
            </div>
          )}

          <div className="flex border-b" style={{ borderColor: "var(--border)" }}>
            {ABAS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAba(a.id)}
                className="flex-1 py-3 text-xs font-semibold"
                style={{
                  color: aba === a.id ? "var(--accent)" : "var(--muted)",
                  borderBottom: aba === a.id ? "2px solid var(--accent)" : "2px solid transparent",
                }}
              >
                {a.label}
              </button>
            ))}
          </div>

          {erro && (
            <div className="mx-5 mt-4 card p-3" style={{ borderColor: "#ff6b6b" }}>
              <p className="text-xs" style={{ color: "#ff6b6b" }}>{erro}</p>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5">
            {aba === "chat" && (
              <div className="flex flex-col h-full -m-5">
                <div
                  className="flex items-center justify-between px-5 py-3 border-b"
                  style={{ borderColor: "var(--border)", background: "var(--bg2)" }}
                >
                  <div>
                    <p className="text-sm font-bold" style={{ color: "var(--accent)" }}>
                      💬 Conversa do projeto
                    </p>
                    <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                      {ladoChat === "cliente" ? "Visível para o cliente" : "Conversa interna da equipe"}
                    </p>
                  </div>
                  {mostrarToggleChat && (
                    <div className="flex gap-1 p-1 rounded-lg w-fit" style={{ background: "var(--bg)" }}>
                      {["interno", "cliente"].map((v) => (
                        <button
                          key={v}
                          onClick={() => setLadoChat(v)}
                          className="px-3 py-1 rounded-md text-xs font-semibold capitalize"
                          style={{
                            background: ladoChat === v ? "var(--accent)" : "transparent",
                            color: ladoChat === v ? "#1a1300" : "var(--muted)",
                          }}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto px-5 py-4">
                  {eventos.length === 0 && (
                    <p className="text-xs text-center py-8" style={{ color: "var(--muted)" }}>
                      Sem mensagens ainda. Escreva abaixo para iniciar a conversa.
                    </p>
                  )}
                  {eventos.map((ev) =>
                    ev.tipo === "mudanca_etapa" ? (
                      <div key={ev.id} className="text-center">
                        <span className="text-[11px] px-3 py-1 rounded-full" style={{ background: "var(--bg2)", color: "var(--muted)" }}>
                          📋 Projeto passou de &quot;{ev.de_etapa}&quot; para &quot;{ev.para_etapa}&quot; · {new Date(ev.criado_em).toLocaleDateString("pt-BR")}
                        </span>
                      </div>
                    ) : (
                      <div
                        key={ev.id}
                        className={`flex gap-2 items-end ${ev.autor_tipo === "cliente" ? "justify-end" : "justify-start"}`}
                      >
                        {ev.autor_tipo !== "cliente" && (
                          <div
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                            style={{ background: "var(--border)", color: "var(--text)" }}
                          >
                            {iniciais(ev.autor)}
                          </div>
                        )}
                        <div
                          className="max-w-[75%] p-3 rounded-xl text-sm shadow-sm"
                          style={{
                            background: ev.autor_tipo === "cliente" ? "var(--accent)" : "var(--bg2)",
                            color: ev.autor_tipo === "cliente" ? "#1a1300" : "var(--text)",
                          }}
                        >
                          <div className="text-[10px] font-semibold mb-0.5 opacity-70">
                            {ev.autor} · {new Date(ev.criado_em).toLocaleString("pt-BR")}
                          </div>
                          <p>{ev.texto}</p>
                        </div>
                      </div>
                    )
                  )}
                  <div ref={fimChatRef} />
                </div>

                <form
                  onSubmit={enviarMensagem}
                  className="flex gap-2 px-5 py-3 border-t"
                  style={{ borderColor: "var(--border)", background: "var(--bg2)" }}
                >
                  <label
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer border"
                    style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                    title="Anexar arquivo"
                  >
                    📎
                    <input
                      type="file"
                      className="hidden"
                      disabled={enviandoAnexo}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) enviarAnexo(file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <input
                    value={msg}
                    onChange={(e) => setMsg(e.target.value)}
                    placeholder="Escrever mensagem..."
                    className="flex-1 px-4 py-2 rounded-full border bg-transparent text-sm"
                    style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                  />
                  <button
                    type="submit"
                    disabled={enviando}
                    className="btn-accent px-4 py-2 rounded-full text-sm font-semibold shrink-0"
                  >
                    {enviando ? "..." : "Enviar"}
                  </button>
                </form>
              </div>
            )}

            {aba === "dados" && (
              <form onSubmit={salvarDados} className="grid grid-cols-2 gap-3">
                {perfil?.tipo === "admin" && (
                  <div className="col-span-2">
                    <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>Responsável</label>
                    <select
                      value={campos.responsavel_id || ""}
                      onChange={(e) => setCampos({ ...campos, responsavel_id: e.target.value })}
                      className="w-full p-2 rounded-lg border bg-transparent text-sm"
                      style={{ borderColor: "var(--border)", color: "var(--text)" }}
                    >
                      <option value="" style={{ color: "#000" }}>Sem responsável</option>
                      {funcionarios.map((f) => (
                        <option key={f.id} value={f.id} style={{ color: "#000" }}>{f.nome}</option>
                      ))}
                    </select>
                  </div>
                )}
                <Campo label="CPF/CNPJ" valor={campos.cliente_cpf} onChange={(v) => setCampos({ ...campos, cliente_cpf: v })} />
                <Campo label="Telefone" valor={campos.cliente_telefone} onChange={(v) => setCampos({ ...campos, cliente_telefone: v })} />
                <Campo label="E-mail" valor={campos.cliente_email} onChange={(v) => setCampos({ ...campos, cliente_email: v })} />
                <Campo label="Unidade consumidora (UC)" valor={campos.uc} onChange={(v) => setCampos({ ...campos, uc: v })} />
                <Campo span2 label="Endereço" valor={campos.endereco} onChange={(v) => setCampos({ ...campos, endereco: v })} />
                <Campo label="Município/UF" valor={campos.municipio_uf} onChange={(v) => setCampos({ ...campos, municipio_uf: v })} />
                <Campo label="Potência (kWp)" tipo="number" valor={campos.potencia_kwp} onChange={(v) => setCampos({ ...campos, potencia_kwp: v })} />
                <Campo label="Disjuntor" valor={campos.disjuntor} onChange={(v) => setCampos({ ...campos, disjuntor: v })} />
                <Campo label="Tipo de ligação" valor={campos.tipo_ligacao} onChange={(v) => setCampos({ ...campos, tipo_ligacao: v })} />
                <Campo label="Inversor" valor={campos.inversor} onChange={(v) => setCampos({ ...campos, inversor: v })} />
                <Campo label="Módulos" valor={campos.modulos} onChange={(v) => setCampos({ ...campos, modulos: v })} />
                <div className="col-span-2">
                  <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>Observações</label>
                  <textarea
                    rows={3}
                    className="w-full p-2 rounded-lg border bg-transparent text-sm"
                    style={{ borderColor: "var(--border)" }}
                    value={campos.observacoes || ""}
                    onChange={(e) => setCampos({ ...campos, observacoes: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <button type="submit" disabled={salvandoDados} className="btn-accent px-4 py-1.5 rounded-lg text-xs font-semibold">
                    {salvandoDados ? "Salvando..." : "Salvar dados"}
                  </button>
                </div>
              </form>
            )}

            {aba === "anexos" && (
              <div>
                <label
                  className="dropzone block mb-3"
                  onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                  onDragLeave={() => setArrastando(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setArrastando(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) enviarAnexo(file);
                  }}
                >
                  <span>{enviandoAnexo ? "Enviando anexo..." : "Clique ou arraste um arquivo aqui para anexar ao projeto"}</span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={enviandoAnexo}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) enviarAnexo(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                {anexos.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhum anexo enviado.</p>
                ) : (
                  <div className="space-y-2">
                    {anexos.map((a) => (
                      <div key={a.id} className="attach-row">
                        <span className="attach-ico">{iconeAnexo(a.nome)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="attach-name">{a.nome}</p>
                          <p className="attach-sub">
                            {tamanhoFormatado(a.tamanho)} · {a.enviado_por} · {new Date(a.criado_em).toLocaleDateString("pt-BR")}
                          </p>
                        </div>
                        <button type="button" onClick={() => abrirAnexo(a)} className="btn-ghost px-3 py-1.5 rounded-lg text-xs">
                          Abrir
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {aba === "historico" && (
              <div className="space-y-2">
                {eventos.filter((e) => e.tipo === "mudanca_etapa").length === 0 && (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma mudança de etapa ainda.</p>
                )}
                {eventos
                  .filter((e) => e.tipo === "mudanca_etapa")
                  .map((ev) => (
                    <div key={ev.id} className="text-center">
                      <span className="text-[11px] px-3 py-1 rounded-full inline-block" style={{ background: "var(--bg2)", color: "var(--muted)" }}>
                        📋 &quot;{ev.de_etapa}&quot; → &quot;{ev.para_etapa}&quot; · {ev.autor} · {new Date(ev.criado_em).toLocaleString("pt-BR")}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </>
      )}

      {modalCondicoes && (
        <CondicoesModal
          etapa={modalCondicoes.etapa}
          valoresIniciais={modalCondicoes.valores}
          onCancelar={() => setModalCondicoes(null)}
          onConfirmar={(valores) => efetivarMudancaEtapa(modalCondicoes.etapa.id, valores)}
        />
      )}
    </>
  );

  if (onClose) {
    return (
      <div className="fixed inset-0 z-50 flex justify-end">
        <div className="absolute inset-0 bg-black/60" onClick={onClose} />
        <div
          className="relative w-full sm:w-[560px] h-full flex flex-col"
          style={{ background: "var(--bg)", borderLeft: "1px solid var(--border)" }}
        >
          {corpo}
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen flex flex-col">
      <div className="max-w-2xl w-full mx-auto flex-1 flex flex-col">{corpo}</div>
    </main>
  );
}

function Campo({ label, valor, onChange, tipo = "text", span2 }) {
  return (
    <div className={span2 ? "col-span-2" : ""}>
      <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>{label}</label>
      <input
        type={tipo}
        step={tipo === "number" ? "0.01" : undefined}
        className="w-full p-2 rounded-lg border bg-transparent text-sm"
        style={{ borderColor: "var(--border)" }}
        value={valor ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function CondicoesModal({ etapa, valoresIniciais, onCancelar, onConfirmar }) {
  const [valores, setValores] = useState(valoresIniciais || {});
  const total = etapa.campos.length;
  const preenchidos = etapa.campos.filter((c) => {
    const v = valores[c.id];
    return v !== undefined && v !== null && v !== "";
  }).length;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-[60]">
      <div className="card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <h2 className="font-bold text-lg mb-1">Preencher condições</h2>
        <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
          Campos obrigatórios para avançar para &quot;{etapa.nome}&quot; · {preenchidos}/{total} preenchidos
        </p>
        <div className="space-y-3">
          {etapa.campos.map((c) => (
            <div key={c.id}>
              <label className="text-xs block mb-1" style={{ color: "var(--muted)" }}>{c.label}</label>
              {c.tipo === "simnao" ? (
                <select
                  value={valores[c.id] ?? ""}
                  onChange={(e) => setValores({ ...valores, [c.id]: e.target.value })}
                  className="w-full p-2 rounded-lg border bg-transparent text-sm"
                  style={{ borderColor: "var(--border)", color: "var(--text)" }}
                >
                  <option value="" style={{ color: "#000" }}>Selecionar...</option>
                  <option value="sim" style={{ color: "#000" }}>Sim</option>
                  <option value="nao" style={{ color: "#000" }}>Não</option>
                </select>
              ) : (
                <input
                  type={c.tipo === "data" ? "date" : "text"}
                  className="w-full p-2 rounded-lg border bg-transparent text-sm"
                  style={{ borderColor: "var(--border)" }}
                  value={valores[c.id] ?? ""}
                  onChange={(e) => setValores({ ...valores, [c.id]: e.target.value })}
                  placeholder={c.tipo === "arquivo" ? "Registre o nome do arquivo anexado em Anexos" : ""}
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-3 pt-4">
          <button type="button" onClick={onCancelar} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirmar(valores)}
            disabled={preenchidos < total}
            className="flex-1 btn-accent py-2 rounded-lg text-sm font-semibold disabled:opacity-40"
          >
            Confirmar mudança
          </button>
        </div>
      </div>
    </div>
  );
}

export { TIPOS_CAMPO };
