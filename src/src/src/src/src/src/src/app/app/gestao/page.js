"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

export default function Gestao() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [aba, setAba] = useState("empresas");
  const [empresas, setEmpresas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [projetos, setProjetos] = useState([]);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [modalEmpresa, setModalEmpresa] = useState(false);
  const [modalUsuario, setModalUsuario] = useState(false);
  const [presetUsuario, setPresetUsuario] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [modalPermissoes, setModalPermissoes] = useState(null);

  async function carregar() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }
    const { data: perfilRow } = await supabase
      .from("usuarios")
      .select("id, nome, tipo")
      .eq("id", session.user.id)
      .single();
    if (perfilRow?.tipo !== "admin") {
      router.push("/app");
      return;
    }
    setPerfil(perfilRow);

    const [{ data: empresasData }, { data: usuariosData }, { data: etapasData }, { data: projetosData }] = await Promise.all([
      supabase.from("empresas").select("*").order("criado_em", { ascending: false }),
      supabase.from("usuarios").select("*").order("criado_em", { ascending: false }),
      supabase.from("etapas").select("*").order("ordem"),
      supabase.from("projetos").select("id, codigo, cliente_nome"),
    ]);
    setEmpresas(empresasData || []);
    setUsuarios(usuariosData || []);
    setEtapas(etapasData || []);
    setProjetos(projetosData || []);
    setCarregando(false);
  }

  async function salvarPermissoes(usuarioId, permissoes) {
    const { error } = await supabase.from("usuarios").update({ permissoes }).eq("id", usuarioId);
    if (error) { setErro(error.message); return; }
    setModalPermissoes(null);
    setOk("Permissões atualizadas.");
    carregar();
  }

  async function salvarPrazo(etapaId, valor) {
    const prazo_dias = valor === "" ? null : Number(valor);
    const { error } = await supabase.from("etapas").update({ prazo_dias }).eq("id", etapaId);
    if (error) setErro(error.message);
    else {
      setOk("Prazo atualizado.");
      carregar();
    }
  }

  async function salvarCampos(etapaId, campos) {
    const { error } = await supabase.from("etapas").update({ campos }).eq("id", etapaId);
    if (error) setErro(error.message);
    else {
      setOk("Condições da etapa atualizadas.");
      carregar();
    }
  }

  async function criarAcessoCliente(dados) {
    setSalvando(true);
    setErro("");
    const { data: { session } } = await supabase.auth.getSession();
    const resp = await supabase.functions.invoke("g4-notificacoes", {
      body: { acao: "criar_usuario", ...dados, tipo: "cliente", appUrl: typeof window !== "undefined" ? window.location.origin : "" },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setSalvando(false);
    if (resp.error) { setErro(resp.error.message || "Erro ao criar acesso."); return; }
    if (resp.data?.error) { setErro(resp.data.error); return; }
    setModalUsuario(false);
    setPresetUsuario(null);
    setOk("Acesso do cliente criado e e-mail enviado.");
    carregar();
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function salvarEmpresa(dados) {
    setSalvando(true);
    const { error } = await supabase.from("empresas").insert(dados);
    setSalvando(false);
    if (error) {
      setErro(error.message);
      return;
    }
    setModalEmpresa(false);
    setOk("Empresa cadastrada.");
    carregar();
  }

  async function alternarAtivoEmpresa(empresa) {
    const { error } = await supabase.from("empresas").update({ ativo: !empresa.ativo }).eq("id", empresa.id);
    if (error) setErro(error.message);
    else carregar();
  }

  async function criarUsuario(dados) {
    setSalvando(true);
    setErro("");
    const { data: { session } } = await supabase.auth.getSession();
    const resp = await supabase.functions.invoke("g4-notificacoes", {
      body: {
        acao: "criar_usuario",
        ...dados,
        appUrl: typeof window !== "undefined" ? window.location.origin : "",
      },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setSalvando(false);
    if (resp.error) {
      setErro(resp.error.message || "Erro ao criar usuário.");
      return;
    }
    if (resp.data?.error) {
      setErro(resp.data.error);
      return;
    }
    setModalUsuario(false);
    setPresetUsuario(null);
    setOk("Usuário criado e e-mail de acesso enviado.");
    carregar();
  }

  function abrirCriarAcesso(empresa) {
    setPresetUsuario({ empresaId: empresa.id, nomeSugerido: empresa.nome });
    setModalUsuario(true);
  }

  function temAcesso(empresaId) {
    return usuarios.some((u) => u.empresa_id === empresaId && u.tipo === "empresa");
  }

  if (carregando) return <main className="min-h-screen flex items-center justify-center">Carregando...</main>;

  return (
    <AppShell perfil={perfil} active="/app/gestao">
      <div className="p-6 max-w-5xl mx-auto">
        <h1 className="display font-bold text-xl mb-4" style={{ color: "var(--accent)" }}>Gestão</h1>
        {erro && (
          <div className="card p-4 mb-4" style={{ borderColor: "#ff6b6b" }}>
            <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
          </div>
        )}
        {ok && (
          <div className="card p-4 mb-4" style={{ borderColor: "var(--accent)" }}>
            <p className="text-sm" style={{ color: "var(--accent)" }}>{ok}</p>
          </div>
        )}

        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setAba("empresas")}
            className="px-4 py-2 rounded-lg text-sm border"
            style={{ borderColor: "var(--border)", background: aba === "empresas" ? "var(--bg2)" : "transparent" }}
          >
            Empresas ({empresas.length})
          </button>
          <button
            onClick={() => setAba("usuarios")}
            className="px-4 py-2 rounded-lg text-sm border"
            style={{ borderColor: "var(--border)", background: aba === "usuarios" ? "var(--bg2)" : "transparent" }}
          >
            Usuários ({usuarios.length})
          </button>
          <button
            onClick={() => setAba("clientes")}
            className="px-4 py-2 rounded-lg text-sm border"
            style={{ borderColor: "var(--border)", background: aba === "clientes" ? "var(--bg2)" : "transparent" }}
          >
            Clientes
          </button>
          <button
            onClick={() => setAba("etapas")}
            className="px-4 py-2 rounded-lg text-sm border"
            style={{ borderColor: "var(--border)", background: aba === "etapas" ? "var(--bg2)" : "transparent" }}
          >
            Prazos por etapa
          </button>
        </div>

        {aba === "empresas" && (
          <div className="card p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-sm">Empresas integradoras</h2>
              <button onClick={() => setModalEmpresa(true)} className="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold">
                + Nova empresa
              </button>
            </div>
            <div className="space-y-2">
              {empresas.map((e) => (
                <div key={e.id} className="flex items-center justify-between p-3 rounded-lg text-sm" style={{ background: "var(--bg2)" }}>
                  <div>
                    <div className="font-medium">{e.nome}</div>
                    <div className="text-xs" style={{ color: "var(--muted)" }}>
                      {e.cnpj || "sem CNPJ"} · limite {e.limite_projetos ?? "∞"} projetos · {e.limite_potencia_kwp ?? "∞"} kWp
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {temAcesso(e.id) ? (
                      <span className="text-xs px-3 py-1 rounded-full border" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>
                        Acesso criado
                      </span>
                    ) : (
                      <button
                        onClick={() => abrirCriarAcesso(e)}
                        className="btn-accent text-xs px-3 py-1.5 rounded-full font-semibold"
                      >
                        Criar acesso
                      </button>
                    )}
                    <button
                      onClick={() => alternarAtivoEmpresa(e)}
                      className="text-xs px-3 py-1 rounded-full border"
                      style={{ borderColor: e.ativo ? "var(--accent)" : "var(--border)", color: e.ativo ? "var(--accent)" : "var(--muted)" }}
                    >
                      {e.ativo ? "Ativa" : "Inativa"}
                    </button>
                  </div>
                </div>
              ))}
              {empresas.length === 0 && <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhuma empresa cadastrada.</p>}
            </div>
          </div>
        )}

        {aba === "usuarios" && (
          <div className="card p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-sm">Usuários</h2>
              <button onClick={() => setModalUsuario(true)} className="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold">
                + Novo usuário
              </button>
            </div>
            <div className="space-y-2">
              {usuarios.map((u) => (
                <div key={u.id} className="flex items-center justify-between p-3 rounded-lg text-sm" style={{ background: "var(--bg2)" }}>
                  <div>
                    <div className="font-medium">{u.nome}</div>
                    <div className="text-xs" style={{ color: "var(--muted)" }}>{u.email} · {u.tipo}{u.funcao ? ` · ${u.funcao}` : ""}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-3 py-1 rounded-full border" style={{ borderColor: u.ativo ? "var(--accent)" : "var(--border)", color: u.ativo ? "var(--accent)" : "var(--muted)" }}>
                      {u.ativo ? "Ativo" : "Inativo"}
                    </span>
                    {u.id !== perfil?.id && (
                      <button onClick={() => setModalPermissoes(u)} className="btn-ghost text-xs px-3 py-1.5 rounded-full">
                        Permissões
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {usuarios.length === 0 && <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhum usuário cadastrado.</p>}
            </div>
          </div>
        )}

        {aba === "clientes" && (
          <div className="card p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-sm">Acessos de clientes</h2>
              <button onClick={() => { setPresetUsuario({ cliente: true }); setModalUsuario(true); }} className="btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold">
                + Criar acesso do cliente
              </button>
            </div>
            <div className="space-y-2">
              {usuarios.filter((u) => u.tipo === "cliente").map((u) => {
                const proj = projetos.find((p) => p.id === u.projeto_id);
                return (
                  <div key={u.id} className="flex items-center justify-between p-3 rounded-lg text-sm" style={{ background: "var(--bg2)" }}>
                    <div>
                      <div className="font-medium">{u.nome}</div>
                      <div className="text-xs" style={{ color: "var(--muted)" }}>
                        {u.email} · projeto: {proj ? `${proj.codigo} - ${proj.cliente_nome}` : "nenhum"}
                      </div>
                    </div>
                  </div>
                );
              })}
              {usuarios.filter((u) => u.tipo === "cliente").length === 0 && (
                <p className="text-xs" style={{ color: "var(--muted)" }}>Nenhum acesso de cliente criado ainda.</p>
              )}
            </div>
          </div>
        )}

        {aba === "etapas" && (
          <div className="card p-5">
            <h2 className="font-semibold text-sm mb-4">Prazo por etapa (dias)</h2>
            <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
              Projetos que ficarem na etapa por mais dias que o prazo configurado aparecem marcados como &quot;Em atraso&quot; no pipeline.
            </p>
            <div className="space-y-2">
              {etapas.map((et) => (
                <div key={et.id} className="p-3 rounded-lg text-sm" style={{ background: "var(--bg2)" }}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{et.nome}</span>
                    <input
                      type="number"
                      min="0"
                      defaultValue={et.prazo_dias ?? ""}
                      placeholder="sem prazo"
                      className="w-28 p-1.5 rounded-lg border bg-transparent text-sm text-right"
                      style={{ borderColor: "var(--border)" }}
                      onBlur={(e) => { if (e.target.value !== String(et.prazo_dias ?? "")) salvarPrazo(et.id, e.target.value); }}
                    />
                  </div>
                  <EditorCampos etapa={et} onSalvar={(campos) => salvarCampos(et.id, campos)} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {modalEmpresa && (
        <ModalEmpresa onClose={() => setModalEmpresa(false)} onSalvar={salvarEmpresa} salvando={salvando} />
      )}
      {modalUsuario && (
        <ModalUsuario
          empresas={empresas}
          projetos={projetos}
          preset={presetUsuario}
          onClose={() => { setModalUsuario(false); setPresetUsuario(null); }}
          onSalvar={presetUsuario?.cliente ? criarAcessoCliente : criarUsuario}
          salvando={salvando}
        />
      )}
      {modalPermissoes && (
        <ModalPermissoes
          usuario={modalPermissoes}
          onClose={() => setModalPermissoes(null)}
          onSalvar={(permissoes) => salvarPermissoes(modalPermissoes.id, permissoes)}
        />
      )}
    </AppShell>
  );
}

const PERMISSOES_DISPONIVEIS = [
  { chave: "mudarEtapa", label: "Mover projetos entre etapas" },
  { chave: "criarProjeto", label: "Criar novos projetos" },
];

function ModalPermissoes({ usuario, onClose, onSalvar }) {
  const [permissoes, setPermissoes] = useState(usuario.permissoes || {});
  function alternar(chave) {
    setPermissoes((p) => ({ ...p, [chave]: !p[chave] }));
  }
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="card p-6 w-full max-w-md">
        <h2 className="font-bold text-lg mb-1">Permissões de {usuario.nome}</h2>
        <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
          {usuario.tipo === "admin" ? "Administradores já têm acesso completo ao sistema." : "Marque o que este usuário pode fazer, além do acesso padrão."}
        </p>
        {usuario.tipo === "admin" ? (
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>Fechar</button>
          </div>
        ) : (
          <>
            <div className="space-y-2 mb-4">
              {PERMISSOES_DISPONIVEIS.map((p) => (
                <label key={p.chave} className="flex items-center gap-2 p-3 rounded-lg text-sm cursor-pointer" style={{ background: "var(--bg2)" }}>
                  <input type="checkbox" checked={Boolean(permissoes[p.chave])} onChange={() => alternar(p.chave)} />
                  {p.label}
                </label>
              ))}
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>Cancelar</button>
              <button type="button" onClick={() => onSalvar(permissoes)} className="flex-1 btn-accent py-2 rounded-lg text-sm font-semibold">Salvar</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ModalEmpresa({ onClose, onSalvar, salvando }) {
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [limiteProjetos, setLimiteProjetos] = useState("");
  const [limitePotencia, setLimitePotencia] = useState("");

  function submit(e) {
    e.preventDefault();
    if (!nome) return;
    onSalvar({
      nome,
      cnpj: cnpj || null,
      limite_projetos: limiteProjetos ? Number(limiteProjetos) : null,
      limite_potencia_kwp: limitePotencia ? Number(limitePotencia) : null,
      ativo: true,
    });
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="card p-6 w-full max-w-md">
        <h2 className="font-bold text-lg mb-4">Nova empresa</h2>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-sm block mb-1">Nome *</label>
            <input required className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div>
            <label className="text-sm block mb-1">CNPJ</label>
            <input className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={cnpj} onChange={(e) => setCnpj(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm block mb-1">Limite projetos</label>
              <input type="number" className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={limiteProjetos} onChange={(e) => setLimiteProjetos(e.target.value)} />
            </div>
            <div>
              <label className="text-sm block mb-1">Limite kWp</label>
              <input type="number" className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={limitePotencia} onChange={(e) => setLimitePotencia(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>Cancelar</button>
            <button type="submit" disabled={salvando} className="flex-1 btn-accent py-2 rounded-lg text-sm font-semibold">{salvando ? "Salvando..." : "Criar"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ModalUsuario({ empresas, projetos, preset, onClose, onSalvar, salvando }) {
  const travado = Boolean(preset && !preset.cliente);
  const ehCliente = Boolean(preset?.cliente);
  const [nome, setNome] = useState(preset?.nomeSugerido || "");
  const [email, setEmail] = useState("");
  const [tipo, setTipo] = useState(travado ? "empresa" : ehCliente ? "cliente" : "funcionario");
  const [empresaId, setEmpresaId] = useState(preset?.empresaId || "");
  const [projetoId, setProjetoId] = useState("");
  const [funcao, setFuncao] = useState("");

  function submit(e) {
    e.preventDefault();
    if (!nome || !email) return;
    if (ehCliente) {
      if (!projetoId) return;
      onSalvar({ nome, email, tipo: "cliente", projeto_id: projetoId, permissoes: {} });
      return;
    }
    onSalvar({
      nome,
      email,
      tipo,
      empresa_id: tipo === "empresa" ? empresaId || null : null,
      funcao: funcao || null,
      permissoes: {},
    });
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="card p-6 w-full max-w-md">
        <h2 className="font-bold text-lg mb-1">{travado ? "Criar acesso da empresa" : ehCliente ? "Criar acesso do cliente" : "Novo usuário"}</h2>
        {travado && (
          <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
            Este acesso é da empresa <strong>{preset.nomeSugerido}</strong> — ela poderá entrar no sistema e incluir projetos.
          </p>
        )}
        {ehCliente && (
          <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
            O cliente poderá entrar e acompanhar apenas o projeto selecionado abaixo.
          </p>
        )}
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="text-sm block mb-1">Nome do responsável/contato *</label>
            <input required className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div>
            <label className="text-sm block mb-1">E-mail *</label>
            <input required type="email" className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {!travado && !ehCliente && (
            <div>
              <label className="text-sm block mb-1">Tipo</label>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)", color: "var(--text)" }}>
                <option value="funcionario" style={{ color: "#000" }}>Funcionário (interno)</option>
                <option value="empresa" style={{ color: "#000" }}>Empresa (integradora)</option>
                <option value="admin" style={{ color: "#000" }}>Admin</option>
              </select>
            </div>
          )}
          {ehCliente && (
            <div>
              <label className="text-sm block mb-1">Projeto *</label>
              <select required value={projetoId} onChange={(e) => setProjetoId(e.target.value)} className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)", color: "var(--text)" }}>
                <option value="" style={{ color: "#000" }}>Selecionar...</option>
                {projetos.map((p) => (
                  <option key={p.id} value={p.id} style={{ color: "#000" }}>{p.codigo} - {p.cliente_nome}</option>
                ))}
              </select>
            </div>
          )}
          {tipo === "empresa" && !travado && (
            <div>
              <label className="text-sm block mb-1">Empresa vinculada</label>
              <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)", color: "var(--text)" }}>
                <option value="" style={{ color: "#000" }}>Selecionar...</option>
                {empresas.map((e) => (
                  <option key={e.id} value={e.id} style={{ color: "#000" }}>{e.nome}</option>
                ))}
              </select>
            </div>
          )}
          {!ehCliente && (
            <div>
              <label className="text-sm block mb-1">Função/cargo</label>
              <input className="w-full p-2 rounded-lg border bg-transparent text-sm" style={{ borderColor: "var(--border)" }} value={funcao} onChange={(e) => setFuncao(e.target.value)} />
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm" style={{ borderColor: "var(--border)" }}>Cancelar</button>
            <button type="submit" disabled={salvando} className="flex-1 btn-accent py-2 rounded-lg text-sm font-semibold">{salvando ? "Salvando..." : "Criar"}</button>
            </div>
        </form>
      </div>
    </div>
  );
}

// shortcut: tipos de campo duplicam TIPOS_CAMPO de app/projeto/[id]/ProjetoClient.js;
// mantidos em sincronia manualmente para não acoplar esta página àquele componente de cliente.
const TIPOS_CAMPO_CONDICAO = { texto: "Texto", data: "Data", simnao: "Sim/Não", arquivo: "Arquivo" };

function EditorCampos({ etapa, onSalvar }) {
  const [aberto, setAberto] = useState(false);
  const [campos, setCampos] = useState(etapa.campos || []);
  const [salvando, setSalvando] = useState(false);

  function adicionar() {
    setCampos((c) => [...c, { id: `campo_${Date.now()}`, label: "", tipo: "texto" }]);
  }
  function atualizar(id, patch) {
    setCampos((c) => c.map((campo) => (campo.id === id ? { ...campo, ...patch } : campo)));
  }
  function remover(id) {
    setCampos((c) => c.filter((campo) => campo.id !== id));
  }
  async function salvar() {
    setSalvando(true);
    await onSalvar(campos.filter((c) => c.label.trim()));
    setSalvando(false);
    setAberto(false);
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="text-xs mt-2"
        style={{ color: "var(--muted)" }}
      >
        {etapa.campos?.length ? `${etapa.campos.length} condição(ões) para avançar — editar` : "+ Adicionar condições para avançar"}
      </button>
    );
  }

  return (
    <div className="mt-3 pt-3 space-y-2" style={{ borderTop: "1px solid var(--border)" }}>
      {campos.map((c) => (
        <div key={c.id} className="flex gap-2 items-center">
          <input
            placeholder="Nome do campo"
            className="flex-1 p-1.5 rounded-lg border bg-transparent text-xs"
            style={{ borderColor: "var(--border)" }}
            value={c.label}
            onChange={(e) => atualizar(c.id, { label: e.target.value })}
          />
          <select
            className="p-1.5 rounded-lg border bg-transparent text-xs"
            style={{ borderColor: "var(--border)" }}
            value={c.tipo}
            onChange={(e) => atualizar(c.id, { tipo: e.target.value })}
          >
            {Object.entries(TIPOS_CAMPO_CONDICAO).map(([valor, label]) => (
              <option key={valor} value={valor} style={{ color: "#000" }}>{label}</option>
            ))}
          </select>
          <button type="button" onClick={() => remover(c.id)} className="text-xs px-2" style={{ color: "#f87171" }}>
            Remover
          </button>
        </div>
      ))}
      <div className="flex gap-3 pt-1">
        <button type="button" onClick={adicionar} className="text-xs" style={{ color: "var(--muted)" }}>
          + Campo
        </button>
        <div className="flex-1" />
        <button type="button" onClick={() => setAberto(false)} className="text-xs px-3 py-1 rounded-lg border" style={{ borderColor: "var(--border)" }}>
          Cancelar
        </button>
        <button type="button" onClick={salvar} disabled={salvando} className="text-xs px-3 py-1 rounded-lg btn-accent font-semibold">
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  );
}
