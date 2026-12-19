"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AppShell from "@/components/AppShell";

const HSP_MEDIO = 4.5;
const PERFORMANCE_SISTEMA = 0.8;
const GERACAO_POR_KWP_MES = HSP_MEDIO * 30 * PERFORMANCE_SISTEMA;
const TARIFA_PADRAO = 0.85;

const campoCls = "w-full p-2.5 rounded-lg border text-sm";
const campoStyle = { borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)" };

function Campo({ label, ...props }) {
  return (
    <label className="block text-xs mb-1" style={{ color: "var(--muted)" }}>
      {label}
      <input className={campoCls} style={{ ...campoStyle, marginTop: 4 }} {...props} />
    </label>
  );
}

export default function NovaProposta() {
  const router = useRouter();
  const [perfil, setPerfil] = useState(null);
  const [modulos, setModulos] = useState([]);
  const [inversores, setInversores] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const [form, setForm] = useState({
    clienteNome: "",
    clienteTelefone: "",
    clienteEmail: "",
    clienteEndereco: "",
    tipoSistema: "on-grid",
    valorConta: "",
    consumoKwh: "",
    tarifa: String(TARIFA_PADRAO),
    kwpManual: "",
    moduloId: "",
    inversorId: "",
    precoEquipamentos: "",
    precoInstalacao: "",
    observacoes: "",
  });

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

      const { data: eq } = await supabase
        .from("equipamentos")
        .select("id, tipo, fabricante, modelo, potencia")
        .order("potencia", { ascending: true });
      setModulos((eq || []).filter((e) => e.tipo === "modulo"));
      setInversores((eq || []).filter((e) => e.tipo === "inversor"));
    }
    carregar();
  }, [router]);

  function set(campo) {
    return (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));
  }

  const tarifaNum = Number(form.tarifa) || TARIFA_PADRAO;
  const consumoCalculado =
    form.tipoSistema === "on-grid"
      ? form.consumoKwh
        ? Number(form.consumoKwh) || 0
        : (Number(form.valorConta) || 0) / tarifaNum
      : Number(form.consumoKwh) || 0;

  const kwpCalculado =
    form.tipoSistema === "on-grid"
      ? Math.round((consumoCalculado / GERACAO_POR_KWP_MES) * 100) / 100
      : Number(form.kwpManual) || 0;

  const moduloEscolhido = modulos.find((m) => m.id === form.moduloId);
  const qtdModulos =
    moduloEscolhido && moduloEscolhido.potencia
      ? Math.ceil((kwpCalculado * 1000) / Number(moduloEscolhido.potencia))
      : 0;

  const economiaMensal = Math.round(consumoCalculado * tarifaNum * 0.85);
  const precoTotal = (Number(form.precoEquipamentos) || 0) + (Number(form.precoInstalacao) || 0);
  const paybackMeses =
    economiaMensal > 0 && precoTotal > 0 ? Math.round(precoTotal / economiaMensal) : null;

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    if (!form.clienteNome.trim()) {
      setErro("Informe o nome do cliente.");
      return;
    }
    setSalvando(true);

    const inversorEscolhido = inversores.find((i) => i.id === form.inversorId);
    const equipamentosSelecionados = [];
    if (moduloEscolhido) {
      equipamentosSelecionados.push({
        tipo: "modulo",
        fabricante: moduloEscolhido.fabricante,
        modelo: moduloEscolhido.modelo,
        potencia: moduloEscolhido.potencia,
        quantidade: qtdModulos,
      });
    }
    if (inversorEscolhido) {
      equipamentosSelecionados.push({
        tipo: "inversor",
        fabricante: inversorEscolhido.fabricante,
        modelo: inversorEscolhido.modelo,
        potencia: inversorEscolhido.potencia,
        quantidade: 1,
      });
    }

    const { data, error } = await supabase
      .from("propostas")
      .insert({
        empresa_id: perfil?.empresa_id || null,
        cliente_nome: form.clienteNome,
        cliente_telefone: form.clienteTelefone || null,
        cliente_email: form.clienteEmail || null,
        cliente_endereco: form.clienteEndereco || null,
        tipo_sistema: form.tipoSistema,
        consumo_kwh_mes: Math.round(consumoCalculado) || null,
        valor_conta: Number(form.valorConta) || null,
        tarifa: tarifaNum,
        kwp: kwpCalculado || null,
        geracao_estimada_kwh_mes: kwpCalculado ? Math.round(kwpCalculado * GERACAO_POR_KWP_MES) : null,
        economia_mensal: economiaMensal || null,
        payback_meses: paybackMeses,
        equipamentos: equipamentosSelecionados,
        preco_equipamentos: Number(form.precoEquipamentos) || null,
        preco_instalacao: Number(form.precoInstalacao) || null,
        preco_total: precoTotal || null,
        observacoes: form.observacoes || null,
        criado_por: perfil?.id || null,
      })
      .select("id")
      .single();

    setSalvando(false);
    if (error) {
      setErro(error.message);
      return;
    }
    router.push("/app/propostas/" + data.id);
  }

  return (
    <AppShell>
      <main style={{ padding: 24, maxWidth: 720, margin: "0 auto" }}>
        <h1 className="text-2xl font-bold mb-6">Nova proposta</h1>

        <form onSubmit={salvar} className="space-y-5">
          <div className="card p-6 space-y-3">
            <h2 className="font-semibold text-sm">1. Dados do cliente</h2>
            <Campo label="Nome" value={form.clienteNome} onChange={set("clienteNome")} required />
            <div className="grid md:grid-cols-2 gap-3">
              <Campo label="Telefone" value={form.clienteTelefone} onChange={set("clienteTelefone")} />
              <Campo label="E-mail" value={form.clienteEmail} onChange={set("clienteEmail")} />
            </div>
            <Campo label="Endereco" value={form.clienteEndereco} onChange={set("clienteEndereco")} />
          </div>

          <div className="card p-6 space-y-3">
            <h2 className="font-semibold text-sm">2. Tipo de sistema e consumo</h2>
            <div className="flex gap-2 text-sm">
              {["on-grid", "off-grid", "bombeamento"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, tipoSistema: t }))}
                  className="flex-1 py-2 rounded-lg font-semibold"
                  style={{
                    background: form.tipoSistema === t ? "var(--accent)" : "var(--bg)",
                    color: form.tipoSistema === t ? "var(--bg)" : "var(--muted)",
                    border: "1px solid var(--border)",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>

            {form.tipoSistema === "on-grid" ? (
              <div className="grid md:grid-cols-2 gap-3">
                <Campo
                  label="Valor da conta (R$)"
                  type="number"
                  value={form.valorConta}
                  onChange={set("valorConta")}
                />
                <Campo
                  label="Ou consumo (kWh/mes)"
                  type="number"
                  value={form.consumoKwh}
                  onChange={set("consumoKwh")}
                />
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                <Campo
                  label="Consumo critico (kWh/mes)"
                  type="number"
                  value={form.consumoKwh}
                  onChange={set("consumoKwh")}
                />
                <Campo
                  label="kWp do sistema (dimensione na calculadora dedicada)"
                  type="number"
                  value={form.kwpManual}
                  onChange={set("kwpManual")}
                />
              </div>
            )}
            <Campo
              label="Tarifa (R$/kWh)"
              type="number"
              step="0.01"
              value={form.tarifa}
              onChange={set("tarifa")}
            />
          </div>

          <div className="card p-6 space-y-3">
            <h2 className="font-semibold text-sm">3. Equipamentos</h2>
            <div className="grid md:grid-cols-2 gap-3">
              <label className="block text-xs" style={{ color: "var(--muted)" }}>
                Modulo
                <select
                  className={campoCls}
                  style={{ ...campoStyle, marginTop: 4 }}
                  value={form.moduloId}
                  onChange={set("moduloId")}
                >
                  <option value="">Selecione</option>
                  {modulos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fabricante} {m.modelo} ({m.potencia} W)
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs" style={{ color: "var(--muted)" }}>
                Inversor
                <select
                  className={campoCls}
                  style={{ ...campoStyle, marginTop: 4 }}
                  value={form.inversorId}
                  onChange={set("inversorId")}
                >
                  <option value="">Selecione</option>
                  {inversores.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.fabricante} {i.modelo} ({i.potencia} kW)
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {moduloEscolhido && (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Quantidade estimada de modulos: {qtdModulos}
              </p>
            )}
          </div>

          <div className="card p-6 space-y-3">
            <h2 className="font-semibold text-sm">4. Precificacao</h2>
            <div className="grid md:grid-cols-2 gap-3">
              <Campo
                label="Preco dos equipamentos (R$)"
                type="number"
                value={form.precoEquipamentos}
                onChange={set("precoEquipamentos")}
              />
              <Campo
                label="Preco de instalacao / mao de obra (R$)"
                type="number"
                value={form.precoInstalacao}
                onChange={set("precoInstalacao")}
              />
            </div>
            <label className="block text-xs" style={{ color: "var(--muted)" }}>
              Observacoes
              <textarea
                className={campoCls}
                style={{ ...campoStyle, marginTop: 4, minHeight: 80 }}
                value={form.observacoes}
                onChange={set("observacoes")}
              />
            </label>
          </div>

          <div className="card p-6">
            <h2 className="font-semibold text-sm mb-3">Resumo</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <p className="text-lg font-bold" style={{ color: "var(--accent)" }}>
                  {kwpCalculado || 0} kWp
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  potencia
                </p>
              </div>
              <div>
                <p className="text-lg font-bold" style={{ color: "var(--accent)" }}>
                  R$ {economiaMensal}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  economia/mes
                </p>
              </div>
              <div>
                <p className="text-lg font-bold" style={{ color: "var(--accent)" }}>
                  R$ {precoTotal || 0}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  investimento
                </p>
              </div>
              <div>
                <p className="text-lg font-bold" style={{ color: "var(--accent)" }}>
                  {paybackMeses ? paybackMeses + " m" : "-"}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  payback
                </p>
              </div>
            </div>
          </div>

          {erro && (
            <p className="text-sm" style={{ color: "#f87171" }}>
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={salvando}
            className="w-full py-3 rounded-lg font-semibold"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            {salvando ? "Salvando..." : "Gerar proposta"}
          </button>
        </form>
      </main>
    </AppShell>
  );
}
