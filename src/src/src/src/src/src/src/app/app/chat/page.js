"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

export default function ChatGeral() {
  const router = useRouter();
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [conversas, setConversas] = useState([]);
  const [selecionado, setSelecionado] = useState(null);
  const [eventos, setEventos] = useState([]);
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
      .select("id, nome, tipo, empresa_id")
      .eq("id", session.user.id)
      .single();
    setPerfil(perfilRow);

    const { data: projetos, error: errProjetos } = await supabase
      .from("projetos")
      .select("id, codigo, nome, cliente_nome")
      .order("criado_em", { ascending: false });
    if (errProjetos) {
      setErro(errProjetos.message);
      setCarregando(false);
      return;
    }

    const { data: eventosTodos } = await supabase
      .from("timeline_eventos")
      .select("projeto_id, texto, autor, autor_tipo, lida, criado_em")
      .order("criado_em", { ascending: false });

    const porProjeto = new Map();
    for (const ev of eventosTodos || []) {
      if (!porProjeto.has(ev.projeto_id)) porProjeto.set(ev.projeto_id, []);
      porProjeto.get(ev.projeto_id).push(ev);
    }

    const lista = (projetos || [])
      .map((p) => {
        const evs = porProjeto.get(p.id) || [];
        const ultima = evs[0];
        const naoLidas = evs.filter((e) => e.autor_tipo === "cliente" && !e.lida).length;
        return { ...p, ultima, naoLidas };
      })
      .filter((c) => c.ultima)
      .sort((a, b) => new Date(b.ultima.criado_em) - new Date(a.ultima.criado_em));

    setConversas(lista);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function abrir(projetoId) {
    setSelecionado(projetoId);
    const { data } = await supabase
      .from("timeline_eventos")
      .select("*")
      .eq("projeto_id", projetoId)
      .order("criado_em", { ascending: true });
    setEventos(data || []);
    await supabase
      .from("timeline_eventos")
      .update({ lida: true })
      .eq("projeto_id", projetoId)
      .eq("autor_tipo", "cliente")
      .eq("lida", false);
    carregar();
  }

  async function enviar(e) {
    e.preventDefault();
    if (!msg.trim() || !selecionado) return;
    setEnviando(true);
    const { error } = await supabase.from("timeline_eventos").insert({
      projeto_id: selecionado,
      tipo: "mensagem",
      autor: perfil.nome,
      autor_tipo: "interno",
      texto: msg.trim(),
    });
    setEnviando(false);
    if (error) {
      setErro(error.message);
      return;
    }
    setMsg("");
    abrir(selecionado);
  }

  if (carregando) return <main className="min-h-screen flex items-center justify-center">Carregando...</main>;

  const conversaAtual = conversas.find((c) => c.id === selecionado);

  return (
    <AppShell perfil={perfil} active="/app/chat">
      <div className="px-6 py-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="display font-bold leading-tight">Chat</div>
        <div className="text-[10px] tracking-widest" style={{ color: "var(--muted)" }}>TODAS AS CONVERSAS DOS PROJETOS</div>
      </div>

      {erro && (
        <div className="card m-4 p-4" style={{ borderColor: "#ff6b6b" }}>
          <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
        </div>
      )}

      <div className="flex" style={{ height: "calc(100vh - 64px)" }}>
        <div className="w-80 flex-shrink-0 border-r overflow-y-auto" style={{ borderColor: "var(--border)" }}>
          {conversas.length === 0 && (
            <p className="text-xs p-4" style={{ color: "var(--muted)" }}>Nenhuma conversa ainda.</p>
          )}
          {conversas.map((c) => (
            <button
              key={c.id}
              onClick={() => abrir(c.id)}
              className="w-full text-left p-3 border-b flex flex-col gap-1"
              style={{ borderColor: "var(--border)", background: selecionado === c.id ? "var(--bg2)" : "transparent" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{c.cliente_nome || c.nome}</span>
                {c.naoLidas > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "var(--accent)", color: "var(--bg)" }}>
                    {c.naoLidas}
                  </span>
                )}
              </div>
              <span className="text-xs truncate" style={{ color: "var(--muted)" }}>{c.ultima?.texto}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 flex flex-col">
          {!conversaAtual ? (
            <div className="flex-1 flex items-center justify-center text-sm" style={{ color: "var(--muted)" }}>
              Selecione uma conversa
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                <div>
                  <div className="font-semibold text-sm">{conversaAtual.cliente_nome || conversaAtual.nome}</div>
                  <div className="text-xs" style={{ color: "var(--muted)" }}>#{conversaAtual.codigo}</div>
                </div>
                <a href={`/app/projeto/${conversaAtual.id}`} className="text-xs" style={{ color: "var(--accent)" }}>
                  Ver projeto →
                </a>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {eventos.map((ev) => (
                  <div key={ev.id} className="text-sm p-3 rounded-lg max-w-md" style={{ background: "var(--bg2)", marginLeft: ev.autor_tipo === "cliente" ? 0 : "auto" }}>
                    <div className="flex justify-between text-xs mb-1" style={{ color: "var(--muted)" }}>
                      <span>{ev.autor} ({ev.autor_tipo})</span>
                      <span>{new Date(ev.criado_em).toLocaleString("pt-BR")}</span>
                    </div>
                    <p>{ev.texto}</p>
                  </div>
                ))}
                {eventos.length === 0 && <p className="text-xs" style={{ color: "var(--muted)" }}>Sem mensagens ainda.</p>}
              </div>
              <form onSubmit={enviar} className="p-3 border-t flex gap-2" style={{ borderColor: "var(--border)" }}>
                <input
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  placeholder="Escrever mensagem..."
                  className="flex-1 p-2 rounded-lg border bg-transparent text-sm"
                  style={{ borderColor: "var(--border)" }}
                />
                <button disabled={enviando} className="btn-accent px-4 py-2 rounded-lg text-sm font-semibold">
                  Enviar
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
