"use client";
import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

const ANEXOS_BASICOS = [
  { tipo: "anexo_fatura", label: "Última fatura de energia", obrigatorio: true },
  { tipo: "anexo_documento", label: "Documento do titular (RG/CNH)", obrigatorio: true },
  { tipo: "anexo_padrao", label: "Foto do padrão de entrada", obrigatorio: true },
  { tipo: "anexo_lista_materiais", label: "Lista de materiais", obrigatorio: true },
  { tipo: "anexo_procuracao", label: "Procuração assinada", obrigatorio: false },
  { tipo: "anexo_inversor", label: "Datasheet do inversor", obrigatorio: false },
  { tipo: "anexo_modulo", label: "Datasheet do módulo", obrigatorio: false },
];

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const DISTRIBUIDORAS = [
  "EDP São Paulo",
  "EDP Espírito Santo",
  "Equatorial CEEE (Rio Grande do Sul)",
  "Equatorial Goiás",
  "Equatorial Pará (Celpa)",
  "Equatorial Maranhão (Cemar)",
  "Equatorial Piauí (Cepisa)",
  "Equatorial Alagoas (Ceal)",
  "CPFL Paulista",
  "CPFL Piratininga",
  "CPFL Santa Cruz",
  "CPFL RGE (Rio Grande do Sul)",
  "Copel Distribuição (Paraná)",
  "Celesc Distribuição (Santa Catarina)",
  "Neoenergia Coelba (Bahia)",
  "Neoenergia Pernambuco (Celpe)",
  "Neoenergia Cosern (Rio Grande do Norte)",
  "Neoenergia Brasília",
  "Neoenergia Elektro (São Paulo/Mato Grosso do Sul)",
  "Cemig Distribuição (Minas Gerais)",
  "Enel São Paulo",
  "Enel Rio de Janeiro",
  "Enel Ceará",
  "Enel Goiás",
  "Light (Rio de Janeiro)",
  "Energisa Minas Gerais",
  "Energisa Mato Grosso",
  "Energisa Mato Grosso do Sul",
  "Energisa Sergipe",
  "Energisa Paraíba",
  "Energisa Borborema",
  "Energisa Tocantins",
  "Energisa Rondônia",
  "Energisa Acre",
  "Energisa Sul-Sudeste",
  "Outra",
];

export default function Portal() {
  const [jaCadastrado, setJaCadastrado] = useState(null); // null = ainda não escolheu
  const [dados, setDados] = useState({
    cliente_nome: "",
    cliente_cpf: "",
    cliente_telefone: "",
    cliente_email: "",
    potencia_kwp: "",
    distribuidora: "",
    integrador_nome: "",
    integrador_cnpj: "",
    integrador_contato: "",
  });
  const [arquivos, setArquivos] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState("");

  async function enviar(e) {
    e.preventDefault();
    setErro("");

    const faltando = ANEXOS_BASICOS.filter((a) => a.obrigatorio && !arquivos[a.tipo]);
    if (faltando.length) {
      setErro("Faltam anexos obrigatórios: " + faltando.map((a) => a.label).join(", "));
      return;
    }

    setEnviando(true);
    try {
      const arquivosPayload = await Promise.all(
        Object.entries(arquivos).map(async ([tipo, file]) => ({
          tipo,
          nome: file.name,
          contentType: file.type,
          base64: await fileToBase64(file),
        }))
      );

      const { data, error } = await supabase.functions.invoke("g4-portal-publico", {
        body: { acao: "enviar_projeto", ...dados, arquivos: arquivosPayload },
      });

      if (error || data?.error) {
        setErro(data?.error || error.message);
        setEnviando(false);
        return;
      }

      setResultado(data);
    } catch (err) {
      setErro("Erro ao enviar: " + err.message);
    }
    setEnviando(false);
  }

  if (resultado) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center">
          <h1 className="font-bold text-xl mb-2" style={{ color: "var(--accent)" }}>Projeto enviado!</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Código: <span className="font-mono">{resultado.codigo}</span>. Nossa equipe vai analisar e entrar em
            contato em breve.
          </p>
        </div>
      </main>
    );
  }

  if (jaCadastrado === null) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="card p-8 max-w-md w-full text-center">
          <h1 className="display font-bold text-xl mb-4" style={{ color: "var(--accent)" }}>
            Enviar projeto
          </h1>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
            Você já é um cliente cadastrado na plataforma?
          </p>
          <div className="space-y-3">
            <Link href="/login" className="btn-accent w-full py-2.5 rounded-lg font-semibold block">
              Sim, já sou cadastrado (fazer login)
            </Link>
            <button
              onClick={() => setJaCadastrado(false)}
              className="btn-ghost w-full py-2.5 rounded-lg font-semibold"
            >
              Não, é meu primeiro envio
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6">
      <div className="max-w-xl mx-auto">
        <h1 className="display font-bold text-2xl mb-1" style={{ color: "var(--accent)" }}>
          Envie seu projeto
        </h1>
        <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
          Preencha os dados do integrador e do cliente a ser homologado, e anexe os documentos.
        </p>

        {erro && (
          <div className="card p-4 mb-4" style={{ borderColor: "#ff6b6b" }}>
            <p className="text-sm" style={{ color: "#ff6b6b" }}>{erro}</p>
          </div>
        )}

        <form onSubmit={enviar} className="card p-6 space-y-4">
          <p className="text-sm font-semibold" style={{ color: "var(--accent)" }}>Dados do integrador</p>
          <div>
            <label className="text-sm block mb-1">Empresa / integrador responsável *</label>
            <input
              required
              className="w-full p-2 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--border)" }}
              value={dados.integrador_nome}
              onChange={(e) => setDados({ ...dados, integrador_nome: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm block mb-1">CNPJ</label>
              <input
                className="w-full p-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--border)" }}
                value={dados.integrador_cnpj}
                onChange={(e) => setDados({ ...dados, integrador_cnpj: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Contato (telefone/e-mail)</label>
              <input
                className="w-full p-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--border)" }}
                value={dados.integrador_contato}
                onChange={(e) => setDados({ ...dados, integrador_contato: e.target.value })}
              />
            </div>
          </div>

          <p className="text-sm font-semibold pt-2" style={{ color: "var(--accent)" }}>Dados do cliente a ser homologado</p>
          <div>
            <label className="text-sm block mb-1">Nome completo *</label>
            <input
              required
              className="w-full p-2 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--border)" }}
              value={dados.cliente_nome}
              onChange={(e) => setDados({ ...dados, cliente_nome: e.target.value })}
            />
          </div>
          <div>
            <label className="text-sm block mb-1">CPF *</label>
            <input
              required
              className="w-full p-2 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--border)" }}
              value={dados.cliente_cpf}
              onChange={(e) => setDados({ ...dados, cliente_cpf: e.target.value })}
            />
          </div>
          <div>
            <label className="text-sm block mb-1">Telefone</label>
            <input
              className="w-full p-2 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--border)" }}
              value={dados.cliente_telefone}
              onChange={(e) => setDados({ ...dados, cliente_telefone: e.target.value })}
            />
          </div>
          <div>
            <label className="text-sm block mb-1">E-mail</label>
            <input
              type="email"
              className="w-full p-2 rounded-lg border bg-transparent"
              style={{ borderColor: "var(--border)" }}
              value={dados.cliente_email}
              onChange={(e) => setDados({ ...dados, cliente_email: e.target.value })}
            />
          </div>

          <p className="text-sm font-semibold pt-2" style={{ color: "var(--accent)" }}>Dados técnicos do projeto</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm block mb-1">Potência (kWp) *</label>
              <input
                required
                type="number"
                step="0.01"
                className="w-full p-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--border)" }}
                value={dados.potencia_kwp}
                onChange={(e) => setDados({ ...dados, potencia_kwp: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Distribuidora *</label>
              <select
                required
                className="w-full p-2 rounded-lg border bg-transparent"
                style={{ borderColor: "var(--border)" }}
                value={dados.distribuidora}
                onChange={(e) => setDados({ ...dados, distribuidora: e.target.value })}
              >
                <option value="">Selecione...</option>
                {DISTRIBUIDORAS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            <p className="text-sm font-semibold mb-3 mt-3">Anexos</p>
            <div className="space-y-2">
              {ANEXOS_BASICOS.map((a) => {
                const arquivo = arquivos[a.tipo];
                return (
                  <label key={a.tipo} className="attach-row cursor-pointer">
                    <span className="attach-ico">{arquivo ? "✅" : "📎"}</span>
                    <div className="flex-1 min-w-0">
                      <p className="attach-name">
                        {a.label} {a.obrigatorio && "*"}
                      </p>
                      <p className="attach-sub">
                        {arquivo ? arquivo.name : "Nenhum arquivo selecionado"}
                      </p>
                    </div>
                    <span className="btn-ghost px-3 py-1.5 rounded-lg text-xs">
                      {arquivo ? "Trocar" : "Escolher"}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => setArquivos((prev) => ({ ...prev, [a.tipo]: e.target.files[0] }))}
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <button type="submit" disabled={enviando} className="btn-accent w-full py-2.5 rounded-lg font-semibold">
            {enviando ? "Enviando..." : "Enviar projeto"}
          </button>
        </form>
      </div>
    </main>
  );
}
