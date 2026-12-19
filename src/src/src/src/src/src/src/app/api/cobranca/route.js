import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { calcularValorCobranca } from "@/lib/cobranca";
import { criarCheckoutStripe } from "@/lib/stripeApi";

export async function POST(req) {
  const { projeto_id } = await req.json().catch(() => ({}));
  if (!projeto_id) return NextResponse.json({ erro: "projeto_id obrigatorio" }, { status: 400 });

  const { data: projeto, error: erroProjeto } = await supabaseAdmin
    .from("projetos")
    .select("id, codigo, empresa_id, dados_projeto")
    .eq("id", projeto_id)
    .single();
  if (erroProjeto || !projeto) return NextResponse.json({ erro: "projeto nao encontrado" }, { status: 404 });

  const { data: pendenteExistente } = await supabaseAdmin
    .from("cobrancas")
    .select("*")
    .eq("projeto_id", projeto_id)
    .eq("status", "pendente")
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (pendenteExistente) return NextResponse.json({ ok: true, cobranca: pendenteExistente, reaproveitada: true });

  const { data: empresa } = await supabaseAdmin
    .from("empresas")
    .select("plano_cobranca, nome_fantasia, nome")
    .eq("id", projeto.empresa_id)
    .single();
  const plano = empresa?.plano_cobranca || {};

  const { data: proposta } = await supabaseAdmin
    .from("propostas")
    .select("kwp")
    .eq("projeto_id", projeto_id)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  const kwp = proposta?.kwp || projeto.dados_projeto?.kwp || null;

  const valor = calcularValorCobranca(plano, kwp);
  if (!valor) {
    return NextResponse.json(
      { erro: "plano de cobranca nao configurado ou potencia (kWp) do projeto desconhecida" },
      { status: 422 }
    );
  }

  const stripe = await criarCheckoutStripe({
    valorCentavos: Math.round(valor * 100),
    descricao: `Projeto #${projeto.codigo} — ${empresa?.nome_fantasia || empresa?.nome || "G4"} (${kwp} kWp)`,
    metadata: { projeto_id, codigo: projeto.codigo },
  });

  const { data: cobranca, error: erroInsert } = await supabaseAdmin
    .from("cobrancas")
    .insert({
      projeto_id,
      empresa_id: projeto.empresa_id,
      tipo_cobranca: plano.tipo,
      kwp,
      valor,
      status: stripe.ok ? "pendente" : "erro",
      stripe_checkout_url: stripe.url || null,
      stripe_session_id: stripe.sessionId || null,
      etapa_gatilho: plano.etapa_gatilho || null,
    })
    .select()
    .single();
  if (erroInsert) return NextResponse.json({ erro: erroInsert.message }, { status: 500 });

  if (!stripe.ok) {
    return NextResponse.json(
      { ok: false, cobranca, aviso: stripe.configurado ? stripe.erro : "STRIPE_SECRET_KEY nao configurada no Vercel" },
      { status: 200 }
    );
  }
  return NextResponse.json({ ok: true, cobranca });
}
