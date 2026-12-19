import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const TITULOS = { memorial: "Memorial Descritivo (rascunho)", procuracao: "Procuracao (rascunho)" };

export async function POST(req) {
  const { projeto_id, tipo } = await req.json().catch(() => ({}));
  if (!projeto_id || !TITULOS[tipo]) {
    return NextResponse.json({ erro: "informe projeto_id e tipo (memorial|procuracao)" }, { status: 400 });
  }

  const chave = process.env.ANTHROPIC_API_KEY;
  if (!chave) {
    return NextResponse.json(
      { erro: "ANTHROPIC_API_KEY nao configurada no Vercel — adicione para habilitar a geracao por IA" },
      { status: 422 }
    );
  }

  const { data: projeto, error: erroProjeto } = await supabaseAdmin
    .from("projetos")
    .select("id, codigo, nome, cliente_nome, cliente_cpf, dados_projeto, condicoes")
    .eq("id", projeto_id)
    .single();
  if (erroProjeto || !projeto) return NextResponse.json({ erro: "projeto nao encontrado" }, { status: 404 });

  const { data: proposta } = await supabaseAdmin
    .from("propostas")
    .select("kwp, equipamentos, cliente_endereco")
    .eq("projeto_id", projeto_id)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Dados fixos do responsavel tecnico/procurador (sempre o mesmo outorgado nas procuracoes da G4).
  // Ver claude/HANDOFF-projetos-fv.md secao 1 — mantido em sincronia manualmente.
  const OUTORGADO_FIXO = {
    nome: "Tarick Meirelles Vidal",
    titulo: "Técnico em Eletrotécnica (nunca Engenheiro/CREA)",
    registro: "CFT 03032063060 (CRT-07)",
    cpf: "030.320.630-60",
    email: "equalizaenergia@gmail.com",
  };

  const dados = {
    codigo: projeto.codigo,
    cliente_nome: projeto.cliente_nome,
    cliente_cpf: projeto.cliente_cpf,
    endereco: proposta?.cliente_endereco || null,
    kwp: proposta?.kwp || projeto.dados_projeto?.kwp || null,
    equipamentos: proposta?.equipamentos || null,
    distribuidora: projeto.dados_projeto?.concessionaria || null,
    integrador: projeto.dados_projeto?.integrador || null,
    outorgado: tipo === "procuracao" ? OUTORGADO_FIXO : undefined,
    dados_projeto: projeto.dados_projeto,
    condicoes: projeto.condicoes,
  };

  const instrucao =
    tipo === "memorial"
      ? "Redija um RASCUNHO de memorial descritivo tecnico de microgeracao solar fotovoltaica em portugues, formato markdown, com secoes: Identificacao do titular, Dados da unidade consumidora, Sistema fotovoltaico proposto (modulos, inversor, potencia), Esquema de ligacao e protecoes (descricao textual, sem desenho), Verificacoes eletricas basicas, Observacoes finais. Use APENAS os dados fornecidos; onde faltar informacao, escreva literalmente [PENDENTE: <o que falta>]. Nao invente numero de ART/TRT, datas ou responsavel tecnico."
      : "Redija um RASCUNHO de procuracao para protocolo de projeto de microgeracao solar junto a distribuidora de energia, em portugues, formato markdown. O outorgante e o titular do projeto (cliente_nome/cliente_cpf). O outorgado e EXATAMENTE a pessoa em dados.outorgado (nome, titulo, registro, CPF, e-mail) — use esses dados fornecidos, nunca escreva [PENDENTE] para o outorgado. Cite tambem o integrador responsavel (dados.integrador) quando presente. Onde faltar informacao do titular ou da distribuidora, escreva [PENDENTE: <o que falta>].";

  let textoGerado;
  try {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": chave,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 2000,
        system:
          "Voce e um assistente de redacao tecnica para uma empresa de engenharia eletrica. Isto e um RASCUNHO para revisao humana — nunca e um documento final, nunca assina, nunca emite ART/TRT. Seja direto, tecnico e conciso.",
        messages: [{ role: "user", content: `${instrucao}\n\nDados do projeto (JSON):\n${JSON.stringify(dados, null, 2)}` }],
      }),
    });
    const corpo = await resp.json();
    if (!resp.ok) return NextResponse.json({ erro: corpo?.error?.message || `anthropic_${resp.status}` }, { status: 502 });
    textoGerado = corpo?.content?.[0]?.text || "";
  } catch (e) {
    return NextResponse.json({ erro: String(e?.message || e) }, { status: 502 });
  }

  const cabecalho = `# ${TITULOS[tipo]} — Projeto #${projeto.codigo}\n\n> Documento gerado por IA em ${new Date().toLocaleString("pt-BR")}. Rascunho para revisao do responsavel tecnico — nao usar sem conferencia e assinatura.\n\n---\n\n`;
  const conteudo = cabecalho + textoGerado;
  const nomeArquivo = `${tipo}_ia_${Date.now()}.md`;
  const caminho = `publico/${projeto_id}/${nomeArquivo}`;

  const { error: erroUpload } = await supabaseAdmin.storage
    .from("anexos-projetos")
    .upload(caminho, Buffer.from(conteudo, "utf-8"), { contentType: "text/markdown", upsert: true });
  if (erroUpload) return NextResponse.json({ erro: erroUpload.message }, { status: 500 });

  const { data: anexo, error: erroAnexo } = await supabaseAdmin
    .from("anexos")
    .insert({
      projeto_id,
      nome: nomeArquivo,
      tamanho: Buffer.byteLength(conteudo, "utf-8"),
      storage_path: caminho,
      enviado_por: "IA",
      gerado_por_ia: true,
    })
    .select()
    .single();
  if (erroAnexo) return NextResponse.json({ erro: erroAnexo.message }, { status: 500 });

  await supabaseAdmin.from("timeline_eventos").insert({
    projeto_id,
    tipo: "mensagem",
    autor: "Suporte G4",
    autor_tipo: "interno",
    texto:
      tipo === "procuracao"
        ? `Olá! Geramos automaticamente o rascunho da procuração deste projeto (anexo "${nomeArquivo}"). É um rascunho — confira os dados e aguarde a assinatura do cliente antes de protocolar.`
        : `Documento gerado por IA: ${TITULOS[tipo]} — anexado para revisao.`,
    lida: false,
  });

  return NextResponse.json({ ok: true, anexo });
}
