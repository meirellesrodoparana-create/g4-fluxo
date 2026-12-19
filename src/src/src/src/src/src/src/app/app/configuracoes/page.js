"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

export default function Configuracoes() {
  const router = useRouter();
  const fileRef = useRef(null);
  const [perfil, setPerfil] = useState(null);
  const [empresa, setEmpresa] = useState(null);
  const [nomeFantasia, setNomeFantasia] = useState("");
  const [corPrimaria, setCorPrimaria] = useState("#22c55e");
  const [whatsapp, setWhatsapp] = useState("");
  const [notificacoesAtivas, setNotificacoesAtivas] = useState(true);
  const [etapas, setEtapas] = useState([]);
  const [planoTipo, setPlanoTipo] = useState("");
  const [planoValorKwp, setPlanoValorKwp] = useState("");
  const [planoValorKw, setPlanoValorKw] = useState("");
  const [planoValorFixo, setPlanoValorFixo] = useState("");
  const [planoEtapaGatilho, setPlanoEtapaGatilho] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgCobranca, setMsgCobranca] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    async function carregar() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/login");
        return;
      }
      const { data: perfilRow } = await supabase
        .from("usuarios")
        .select("id, tipo, empresa_id")
        .eq("id", session.user.id)
        .single();
      setPerfil(perfilRow || null);
      if (perfilRow?.empresa_id) {
        const { data: empresaRow } = await supabase
          .from("empresas")
          .select("id, nome, nome_fantasia, logo_url, cor_primaria, whatsapp_contato, whatsapp_notificacoes_ativo, plano_cobranca")
          .eq("id", perfilRow.empresa_id)
          .single();
        setEmpresa(empresaRow || null);
        setNomeFantasia(empresaRow?.nome_fantasia || "");
        setCorPrimaria(empresaRow?.cor_primaria || "#22c55e");
        setWhatsapp(empresaRow?.whatsapp_contato || "");
        setNotificacoesAtivas(empresaRow?.whatsapp_notificacoes_ativo ?? true);
        const plano = empresaRow?.plano_cobranca || {};
        setPlanoTipo(plano.tipo || "");
        setPlanoValorKwp(plano.valor_kwp ?? "");
        setPlanoValorKw(plano.valor_kw ?? "");
        setPlanoValorFixo(plano.valor_fixo ?? "");
        setPlanoEtapaGatilho(plano.etapa_gatilho || "");
      }
      const { data: etapasRows } = await supabase.from("etapas").select("id, nome").order("ordem");
      setEtapas(etapasRows || []);
    }
    carregar();
  }, [router]);

  async function salvarCobranca(e) {
    e.preventDefault();
    if (!empresa?.id) return;
    setErro("");
    setMsgCobranca("");
    const plano_cobranca = planoTipo
      ? {
          tipo: planoTipo,
          valor_kwp: planoValorKwp ? Number(planoValorKwp) : undefined,
          valor_kw: planoValorKw ? Number(planoValorKw) : undefined,
          valor_fixo: planoValorFixo ? Number(planoValorFixo) : undefined,
          etapa_gatilho: planoEtapaGatilho || undefined,
        }
      : {};
    const { error } = await supabase
      .from("empresas")
      .update({ plano_cobranca, whatsapp_notificacoes_ativo: notificacoesAtivas })
      .eq("id", empresa.id);
    if (error) { setErro(error.message); return; }
    setMsgCobranca("Cobranca automatica e notificacoes salvas.");
  }

  async function enviarLogo(e) {
    const arquivo = e.target.files && e.target.files[0];
    if (!arquivo || !empresa?.id) return;
    setEnviando(true);
    setErro("");
    const extensao = arquivo.name.split(".").pop();
    const caminho = empresa.id + "/logo." + extensao;
    const { error: erroUpload } = await supabase.storage
      .from("logos")
      .upload(caminho, arquivo, { upsert: true, cacheControl: "3600" });
    if (erroUpload) {
      setErro(erroUpload.message);
      setEnviando(false);
      return;
    }
    const { data: pub } = supabase.storage.from("logos").getPublicUrl(caminho);
    const logoUrl = pub.publicUrl + "?v=" + Date.now();
    await supabase.from("empresas").update({ logo_url: logoUrl }).eq("id", empresa.id);
    setEmpresa((e2) => ({ ...e2, logo_url: logoUrl }));
    setEnviando(false);
    setMsg("Logo atualizada.");
  }

  async function salvar(e) {
    e.preventDefault();
    if (!empresa?.id) return;
    setErro("");
    setMsg("");
    const { error } = await supabase
      .from("empresas")
      .update({
        nome_fantasia: nomeFantasia || null,
        cor_primaria: corPrimaria,
        whatsapp_contato: whatsapp || null,
      })
      .eq("id", empresa.id);
    if (error) {
      setErro(error.message);
      return;
    }
    setMsg("Preferencias salvas. Atualize a pagina para ver a nova cor no menu.");
  }

  if (!perfil) {
    return (
      <AppShell>
        <main style={{ padding: 24 }}>Carregando...</main>
      </AppShell>
    );
  }

  if (!empresa) {
    return (
      <AppShell>
        <main style={{ padding: 24, maxWidth: 640, margin: "0 auto" }}>
          <h1 className="text-2xl font-bold mb-4">Configuracoes</h1>
          <div className="card p-6 text-sm" style={{ color: "var(--muted)" }}>
            Sua conta nao esta vinculada a uma empresa, entao nao ha personalizacao de marca
            disponivel.
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main style={{ padding: 24, maxWidth: 640, margin: "0 auto" }}>
        <h1 className="text-2xl font-bold mb-6">Configuracoes do ambiente</h1>

        <div className="card p-6 space-y-4 mb-6">
          <h2 className="font-semibold text-sm">Marca</h2>
          <div className="flex items-center gap-4">
            {empresa.logo_url ? (
              <img
                src={empresa.logo_url}
                alt="logo"
                style={{ height: 48, objectFit: "contain" }}
              />
            ) : (
              <div
                className="flex items-center justify-center text-xs"
                style={{
                  width: 80,
                  height: 48,
                  border: "1px dashed var(--border)",
                  borderRadius: 8,
                  color: "var(--muted)",
                }}
              >
                sem logo
              </div>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={enviando}
              className="text-xs px-3 py-2 rounded-lg font-semibold"
              style={{ border: "1px solid var(--border)" }}
            >
              {enviando ? "Enviando..." : "Trocar logo"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={enviarLogo}
              style={{ display: "none" }}
            />
          </div>

          <form onSubmit={salvar} className="space-y-3">
            <label className="block text-xs" style={{ color: "var(--muted)" }}>
              Nome exibido no menu
              <input
                className="w-full p-2.5 rounded-lg border text-sm"
                style={{
                  borderColor: "var(--border)",
                  background: "var(--bg)",
                  color: "var(--text)",
                  marginTop: 4,
                }}
                value={nomeFantasia}
                onChange={(e) => setNomeFantasia(e.target.value)}
                placeholder={empresa.nome}
              />
            </label>

            <label className="block text-xs" style={{ color: "var(--muted)" }}>
              Cor principal
              <input
                type="color"
                value={corPrimaria}
                onChange={(e) => setCorPrimaria(e.target.value)}
                style={{ marginTop: 4, width: 60, height: 36, border: "none", background: "none" }}
              />
            </label>

            <label className="block text-xs" style={{ color: "var(--muted)" }}>
              WhatsApp de contato (exibido nas propostas)
              <input
                className="w-full p-2.5 rounded-lg border text-sm"
                style={{
                  borderColor: "var(--border)",
                  background: "var(--bg)",
                  color: "var(--text)",
                  marginTop: 4,
                }}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </label>

            {erro && (
              <p className="text-sm" style={{ color: "#f87171" }}>
                {erro}
              </p>
            )}
            {msg && (
              <p className="text-sm" style={{ color: "var(--accent)" }}>
                {msg}
              </p>
            )}

            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold"
              style={{ background: "var(--accent)", color: "var(--bg)" }}
            >
              Salvar
            </button>
          </form>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="font-semibold text-sm">Notificacoes e cobranca automatica</h2>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Ao mudar de etapa, o sistema avisa automaticamente este WhatsApp de contato. A cobranca
            e gerada quando o projeto entra na etapa escolhida abaixo, com base na potencia (kWp) do
            projeto.
          </p>

          <form onSubmit={salvarCobranca} className="space-y-3">
            <label className="flex items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
              <input
                type="checkbox"
                checked={notificacoesAtivas}
                onChange={(e) => setNotificacoesAtivas(e.target.checked)}
              />
              Enviar notificacao automatica no WhatsApp a cada mudanca de etapa
            </label>

            <label className="block text-xs" style={{ color: "var(--muted)" }}>
              Tipo de cobranca automatica
              <select
                className="w-full p-2.5 rounded-lg border text-sm"
                style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)", marginTop: 4 }}
                value={planoTipo}
                onChange={(e) => setPlanoTipo(e.target.value)}
              >
                <option value="">Nenhuma (nao cobrar automaticamente)</option>
                <option value="kwp">Por kWp</option>
                <option value="kw">Por kW</option>
                <option value="fixo_mais_kw">Valor fixo + por kW</option>
              </select>
            </label>

            {planoTipo && (
              <>
                {(planoTipo === "kwp" || planoTipo === "kw") && (
                  <label className="block text-xs" style={{ color: "var(--muted)" }}>
                    Valor por {planoTipo === "kwp" ? "kWp" : "kW"} (R$)
                    <input
                      type="number" step="0.01" min="0"
                      className="w-full p-2.5 rounded-lg border text-sm"
                      style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)", marginTop: 4 }}
                      value={planoTipo === "kwp" ? planoValorKwp : planoValorKw}
                      onChange={(e) => (planoTipo === "kwp" ? setPlanoValorKwp(e.target.value) : setPlanoValorKw(e.target.value))}
                    />
                  </label>
                )}
                {planoTipo === "fixo_mais_kw" && (
                  <>
                    <label className="block text-xs" style={{ color: "var(--muted)" }}>
                      Valor fixo (R$)
                      <input
                        type="number" step="0.01" min="0"
                        className="w-full p-2.5 rounded-lg border text-sm"
                        style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)", marginTop: 4 }}
                        value={planoValorFixo}
                        onChange={(e) => setPlanoValorFixo(e.target.value)}
                      />
                    </label>
                    <label className="block text-xs" style={{ color: "var(--muted)" }}>
                      + Valor por kW (R$)
                      <input
                        type="number" step="0.01" min="0"
                        className="w-full p-2.5 rounded-lg border text-sm"
                        style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)", marginTop: 4 }}
                        value={planoValorKw}
                        onChange={(e) => setPlanoValorKw(e.target.value)}
                      />
                    </label>
                  </>
                )}
                <label className="block text-xs" style={{ color: "var(--muted)" }}>
                  Cobrar quando o projeto entrar na etapa
                  <select
                    className="w-full p-2.5 rounded-lg border text-sm"
                    style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)", marginTop: 4 }}
                    value={planoEtapaGatilho}
                    onChange={(e) => setPlanoEtapaGatilho(e.target.value)}
                  >
                    <option value="">Selecione a etapa</option>
                    {etapas.map((et) => (
                      <option key={et.id} value={et.id}>{et.nome}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {msgCobranca && (
              <p className="text-sm" style={{ color: "var(--accent)" }}>{msgCobranca}</p>
            )}

            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold"
              style={{ background: "var(--accent)", color: "var(--bg)" }}
            >
              Salvar
            </button>
          </form>
        </div>
      </main>
    </AppShell>
  );
}
